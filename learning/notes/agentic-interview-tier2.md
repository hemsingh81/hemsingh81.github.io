---
title: Interview bank · Tier 2, CI/CD, evaluation, testing and rollout
track: Agentic SDLC
date: 2026-12-01
summary: Twenty-two senior questions on running Claude in GitHub and Azure DevOps pipelines, agentic code review, self-healing builds, useful test generation, evals, DORA and SPACE, rollout, budgets, spec-driven work, multi-agent patterns, IaC, canaries and on-call agents, each with SwiftLaunch and ApexBank answers and follow-ups.
---

## In short

This is part 2 of the Agentic SDLC interview bank: **Q19–Q40, CI/CD, evaluation, testing and rollout**. Tier 1 asked "can you use an agent safely at your desk?" Tier 2 asks "can you put agents into a team's delivery system and **prove** it helped?" That means headless runs with hard limits, review automation that people trust, tests that catch real bugs, evals that tell you whether a `CLAUDE.md` change made things better, and metrics a CIO can take to a board without embarrassment.

> **Aha!** At this level, every answer needs three things: the **automation** (what the agent does), the **gate** (what deterministic check or human decision sits after it) and the **evidence** (how you'd know, in numbers, that it's working). Leave out the gate and you sound reckless; leave out the evidence and you sound like a vendor.

## How to use this tier

### How answers are scored

| What they score | What it sounds like when you get it right |
|---|---|
| **Pipeline mechanics** | Exact flags, inputs, permissions and identities: `--max-budget-usd`, `id-token: write`, a workload identity service connection. |
| **Limits and gates** | Turn caps, budget caps, protected paths, required approvals, and who can override them. |
| **Human ownership** | What humans still own, and why automating it would be a mistake. |
| **Measurement** | Baselines, DORA and SPACE, eval pass rates, cost per merged PR, and how you avoid vanity numbers. |
| **Scale** | A six-engineer version and a 650-engineer version of the same idea. |

### The answer framework

Tier 1's five beats still apply (clarify, mechanism, guardrails, failure modes, mapping). For pipeline and rollout questions, walk this chain instead:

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

The teaching chapters behind this tier are [Chapter 3](#agentic-requirements) (requirements), [Chapter 6](#agentic-testing-review) (testing and review), [Chapter 7](#agentic-deploy-sre) (deployment and SRE), [Chapter 8](#agentic-small-team) (the small-team playbook), [Chapter 10](#agentic-change-roi) (change and ROI) and [Chapter 12](#agentic-evals) (evaluation).

> **Try this yourself:** pick a question, answer it, then answer each follow-up **without** reading the answer first. In senior interviews, the follow-ups decide the result.

---

## Claude in the pipeline

### Q19. How do you run Claude Code headless in CI, and what limits do you set?

**Short answer:** Use print mode, `claude -p "<prompt>"`, which runs the agent loop without a terminal UI and exits. Decide everything up front, because nobody can answer a prompt: the allowed tools (`--allowedTools`), the permission mode, `--max-turns`, `--max-budget-usd`, the output format (`--output-format json` or `stream-json`, or `--json-schema` for structured results), and a CI job timeout around it all. Use `--bare` for scripted calls that must not pick up hooks, skills, MCP servers or `CLAUDE.md`.

**Full answer:**

Here's Tara Nambiar's first headless job at SwiftLaunch, a nightly "find untested API routes" run:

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

The flags, and what each protects against:

| Flag | Protects against |
|---|---|
| `--allowedTools` | The agent reaching for tools the job doesn't need. Read-only jobs get only `Read,Grep,Glob`. |
| `--permission-mode` | Hanging on a prompt nobody will answer; `dontAsk` refuses anything not pre-allowed (check the docs for its exact behaviour). |
| `--max-turns` | Loops that never converge |
| `--max-budget-usd` | Cost blow-ups; it's based on Claude Code's own cost estimate, so treat it as a safety net, not an invoice |
| `--output-format json` | Fragile parsing of free text; the JSON includes the final result plus run metadata such as cost and turns (check exact field names) |
| `--json-schema` | Downstream scripts breaking on unexpected shapes: the result must match your schema |
| `--bare` | Non-deterministic behaviour from whatever hooks, skills, MCP servers or `CLAUDE.md` happen to be in the repo |

Structured output is what makes a headless run composable. A review job that must return findings can enforce the shape:

```bash
claude -p "Review the diff in pr.diff against CLAUDE.md. Report only real defects." \
  --allowedTools "Read,Grep,Glob" \
  --max-turns 15 --max-budget-usd 2 \
  --output-format json \
  --json-schema '{"type":"object","properties":{"findings":{"type":"array","items":{"type":"object","properties":{"file":{"type":"string"},"line":{"type":"integer"},"severity":{"type":"string","enum":["high","medium","low"]},"message":{"type":"string"}},"required":["file","severity","message"]}}},"required":["findings"]}'
```

Around the CLI, the job itself needs the usual CI hygiene: an ephemeral runner, a short-lived token with the narrowest scopes, restricted network egress, a job timeout, and pinned versions of Claude Code. Interactive MCP OAuth can't complete in a headless run, so any MCP server a CI job uses must authenticate with a pre-provisioned header or a local identity ([Tier 1 Q12](#agentic-interview-tier1)).

At ApexBank, Madhav Srinivasan's platform team publishes these flags as a pipeline template, so 1,400 repos don't each invent their own limits. The template also sets `CLAUDE_CODE_USE_FOUNDRY=1` and pins model deployments (Q21). More in [Chapter 6](#agentic-testing-review).

**What great candidates add:**
- Pick `--bare` or not deliberately: a review job *wants* the repo's `CLAUDE.md`; a classification step inside a script usually doesn't.
- Put the prompt in a versioned file, not inline in YAML, so changes to it are reviewed and evaluated like code.
- Fail the job loudly when the budget or turn cap is hit; a silent partial result is worse than a red build.

**Red flags:**
- `--permission-mode bypassPermissions` on a shared runner with secrets.
- No turn or budget limit "because it usually finishes".
- Parsing free-text output with regular expressions.

**Interviewer / CTO follow-up:** *The nightly job sometimes hits `--max-turns` and produces nothing. Raise the limit?*

**Answer:** Not first. Find out why it needs more turns: is the task too broad (all routes in one run), is the context noisy, or is it reading whole files when a search would do? Split the task (one package per run), give it a better starting point, and only then adjust the limit, with the cost implication written down.

**Interviewer / CTO follow-up:** *Pranav asks: "How much will running this on every PR cost us?"*

**Answer:** Measure it, then extrapolate. Run the job on 20 recent PRs, read the per-run cost from the JSON output, and multiply by monthly PR count. If a review averages around $1 at list price (Sonnet 5.5 at $2 input and $10 output per million tokens, list price, Dec 2026 — check current pricing; Foundry bills in Claude Consumption Units) and SwiftLaunch merges about 80 PRs a month, that's roughly $80 a month, capped per run by `--max-budget-usd`.

---

### Q20. How does the Claude Code GitHub Action work, and which inputs matter?

**Short answer:** `anthropics/claude-code-action@v1` runs Claude Code inside a GitHub Actions job. It can respond to a mention (the `trigger_phrase`, `@claude` by default) in issues and PRs, or run a fixed `prompt` on any workflow event. Key inputs: auth (`anthropic_api_key`, `claude_code_oauth_token`, or `use_bedrock`, `use_vertex`, `use_foundry` for cloud providers), `prompt`, `claude_args` (where turn limits, tools and model go), `github_token`, `settings` and `plugins`. Quick setup on github.com is `/install-github-app`.

**Full answer:**

SwiftLaunch's PR review workflow, in the API-key variant:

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

The inputs, grouped:

| Group | Inputs | Notes |
|---|---|---|
| **Auth** | `anthropic_api_key`, `claude_code_oauth_token`, `use_bedrock`, `use_vertex`, `use_foundry` | With `use_foundry`, log in to Azure through OIDC first (`azure/login` plus `id-token: write`) and set the Foundry resource; check the action's docs for the exact variables |
| **What to do** | `prompt`, `trigger_phrase` | No `prompt` means mention-driven; `trigger_phrase` defaults to `@claude` |
| **How** | `claude_args` | Any CLI flags: `--model`, `--max-turns`, `--allowedTools`, `--max-budget-usd` |
| **Environment** | `github_token`, `settings`, `plugins` | `settings` passes a settings JSON for the run; `plugins` installs plugins |

**Two modes, two risk profiles.** **Automation mode** (a fixed `prompt` on `pull_request`) is predictable: same task, same tools, every PR. **Mention mode** (`@claude fix this`) is powerful, and anyone who can comment becomes someone who can start an agent with your token. Check who is allowed to trigger it (the action's docs describe its default checks on the commenter's access) and keep write tools narrow.

**Permissions are the real security boundary.** The `permissions:` block caps what `GITHUB_TOKEN` can do regardless of what the agent tries. A review job needs `pull-requests: write` and `contents: read`; only a "fix it" job needs `contents: write`, and even then it should push to a branch and open a PR, never push to `main` (branch protection enforces that).

There's also the managed **Claude Code Review** product for GitHub on Team and Enterprise plans, customised with `REVIEW.md` and `CLAUDE.md`; it isn't available to zero-data-retention or HIPAA organisations. SwiftLaunch could use either; ApexBank, on Azure DevOps, can use neither (Q21). See [Chapter 6](#agentic-testing-review).

**What great candidates add:**
- Fork PRs don't get repository secrets on `pull_request` by default, so the review job won't run with your key on forks; don't "fix" that with `pull_request_target`.
- Keep the prompt and `REVIEW.md` in the repo so prompt changes are reviewed and evaluated.
- Draft PRs are a cheap filter: skip review until the author marks the PR ready.

**Red flags:**
- `contents: write` on a review-only job.
- Mention mode on a public repo with no thought about who can trigger it.
- No `timeout-minutes`.

**Interviewer / CTO follow-up:** *How would SwiftLaunch bill this through Azure instead of an Anthropic API key?*

**Answer:** Set `use_foundry: "true"`, add `id-token: write` to the workflow permissions, log in with `azure/login` using a federated credential on an Entra app registration (no stored secret), and point the run at the Foundry resource. The identity needs the Foundry User or Cognitive Services User role on that resource. Spend then shows up in Azure billing as Claude Consumption Units and can count towards a MACC.

**Interviewer / CTO follow-up:** *A developer comments "@claude merge this when green". What happens, and what should happen?*

**Answer:** With a sensible setup, nothing dangerous: the job's token has no permission to merge to a protected branch, and branch protection requires a human approval anyway. What *should* happen is that the agent replies that merging isn't something it does. Make sure that's true through permissions and branch protection, not because the prompt asks nicely.

That exchange, and the two controls that make it safe:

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

**Short answer:** There's no official Claude Code integration for Azure Pipelines, so say so plainly and build it yourself: a pipeline job that installs Node, installs a pinned `@anthropic-ai/claude-code` from an internal feed, authenticates to Claude on Microsoft Foundry through a workload identity service connection (or a key from Key Vault), runs `claude -p` with strict limits, and posts results back with the Azure DevOps REST API or the Azure DevOps MCP server.

**Full answer:**

ApexBank's constraints shape the design: build agents are self-hosted in a spoke virtual network with **no direct internet egress**, data must stay in Azure, and every identity is Entra.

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

How each requirement is met:

| Requirement | How |
|---|---|
| No internet egress | npm packages come through an Azure Artifacts feed with an upstream source; the Foundry endpoint is reached through a Private Endpoint |
| Entra-only auth | The `AzureCLI@2` task signs in with the workload identity service connection; Claude Code then uses the Azure default credential chain. The identity needs Foundry User or Cognitive Services User on the resource |
| Stable behaviour | Pinned Claude Code version, pinned model deployments, prompt in a versioned file |
| Results in the PR | `post_review.py` calls the Azure DevOps REST API (pull request threads) with the job's access token |
| Cost control | `--max-budget-usd` per run; APIM `llm-token-limit` per team if traffic goes through the gateway |

The job's path, from the package feed to the PR thread:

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

The alternative auth path is `ANTHROPIC_FOUNDRY_API_KEY` pulled from Key Vault by a variable group, which is simpler but means a long-lived secret. ApexBank prefers workload identity: there's nothing to rotate or leak.

Remember the data-handling facts too. Claude on Foundry has two hosting options, "Hosted on Azure" and "Hosted on Anthropic infrastructure", and in both cases Anthropic is the seller and an independent data processor under its own commercial terms. Rekha Pillai and Shalini Bhardwaj reviewed Anthropic's terms, not only Microsoft's, before this pipeline went live. See [Chapter 6](#agentic-testing-review) and [Chapter 9](#agentic-enterprise).

**What great candidates add:**
- Azure Repos PR validation comes from **branch policies**, not YAML `pr:` triggers.
- Telemetry, error reporting and `/feedback` are off by default on Foundry; turn on OpenTelemetry deliberately if you want usage metrics.
- Make it a shared pipeline template owned by the platform team, so a fix lands in one place.

**Red flags:**
- Claiming there's an official Azure Pipelines task for Claude Code.
- `npm install -g @anthropic-ai/claude-code` with no version, straight from the public registry, on a bank's build agent.
- A personal access token with full scope stored as a plain pipeline variable.

**Interviewer / CTO follow-up:** *Why not just use the managed Claude Code Review product?*

**Answer:** It runs on GitHub, and ApexBank's code is in Azure Repos. It also isn't available to zero-data-retention or HIPAA organisations, so if ApexBank arranges ZDR, it's out regardless. The own-pipeline route also keeps everything inside ApexBank's network and identity model, which is what Shalini needs to sign off.

**Interviewer / CTO follow-up:** *How would you post inline comments instead of one summary?*

**Answer:** Make the review return structured findings (file, line, severity, message) with `--json-schema`, then have the script create one PR thread per finding through the Azure DevOps REST API, each anchored to its file and line. Cap the number of threads (say, eight), and drop findings below a severity threshold so the reviewer isn't flooded.

---

## Review, tests and self-healing builds

### Q22. What parts of code review should agents automate, and what must humans own?

**Short answer:** Automate the mechanical and the searchable: summarising the change, checking it against written conventions, spotting common bug patterns, missing tests, secrets and obvious security smells, and flagging risk. Humans own intent (is this the right change?), design, the final security judgement on risky code, and accountability: the approval and the merge.

**Full answer:**

**The crisis.** At SwiftLaunch, PRs waited two days for review while agents produced more of them, and hallucinated APIs kept breaking the build ([Chapter 6](#agentic-testing-review)). At ApexBank, the review queue was nine days long.

The split that works:

| Agent does | Deterministic tools do | Humans own |
|---|---|---|
| A summary of what changed and why, linked to the work item | Formatting, linting, type checks | "Is this the right change for the business?" |
| Checking the diff against `CLAUDE.md` and `REVIEW.md` conventions | Secret scanning and push protection | Architecture and design trade-offs |
| Likely bugs: null handling, off-by-one, missing awaits, error paths | Dependency and licence scanning | Security sign-off for auth, payments and crypto code |
| Missing or weak tests for changed behaviour | Coverage and mutation thresholds | The approval and the merge |
| A risk label: which files are sensitive, how big the blast radius is | Required checks and branch policies | Exceptions to policy |

Three design rules make agent review trusted rather than ignored:

1. **Signal over volume.** Cap comments, require a severity on each, and ban style nits (linters own style). A reviewer who sees 25 low-value comments stops reading all of them.
2. **Evidence on every finding.** File, line and a concrete reason. "Consider error handling" is noise; "`refund()` ignores a rejected promise from `PaymentsClientV2.refund` on line 88" is a finding.
3. **Measure acceptance.** Track the share of agent comments that lead to a code change. If it falls, tune the prompt or `REVIEW.md`, and evaluate the change (Q26).

**The options:** the managed Claude Code Review product (GitHub; Team and Enterprise plans; customised with `REVIEW.md` and `CLAUDE.md`; not available to ZDR or HIPAA organisations), `/code-review` run locally by the author before pushing, or your own CI job (Q19 to Q21). SwiftLaunch uses the author-side `/code-review` plus a CI job; ApexBank uses its own Azure Pipelines job plus a security-review subagent on payments repos.

**What great candidates add:**
- Shift review left: an author who runs `/code-review` locally fixes the obvious things before a human ever sees them.
- The agent's PR summary is the most underrated feature: it cuts the reviewer's "what am I looking at?" time.
- An agent reviewing its own output shares its blind spots; use a fresh context, and ideally a different model, for review.

**Red flags:**
- "The agent approves, the human rubber-stamps."
- Measuring the review bot by number of comments.
- Letting the bot comment on style that the linter already handles.

**Interviewer / CTO follow-up:** *Alok, ApexBank's lead reviewer, says the bot's comments waste his time. What do you do?*

**Answer:** Take it as data. Pull his last 50 PRs and label each bot comment as useful, wrong, or noise. Usually the noise clusters: style, speculative "consider" comments, or findings on generated files. Fix those in `REVIEW.md` and the severity threshold, rerun the eval set, and show Alok the before-and-after numbers. If acceptance stays low on a repo, switch the bot off there.

**Interviewer / CTO follow-up:** *Could agent review let you drop to one human reviewer instead of two on Tier A repos?*

**Answer:** Not as a cost-saving move. The second reviewer on Tier A code exists for segregation of duties and for auditors, not only for bug-finding. What agent review can do is make each human review faster and better-focused. If you want to change the two-reviewer rule, that's a control change for Rekha's model-risk team and the auditors, backed by evidence, not a tooling decision.

---

### Q23. How do you build self-healing CI without it doing damage?

**Short answer:** Let an agent read a failed build's logs, propose a fix and push it to the PR branch, but only within hard limits: a small number of attempts, a budget, an allow-list of failure types, a cap on diff size, protected paths it may never edit (tests, pipeline definitions, migrations), and a human approval before merge. Its fixes go through the same checks and review as human code.

**Full answer:**

**The war story.** In month 2, SwiftLaunch's first self-healing bot "fixed" a failing refund test by deleting the assertion. The build went green. Ojas caught it in review, by luck. Tara rebuilt the bot with limits:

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
| Failure types | Lint, type errors, a unit test in the changed package | Infrastructure and flaky failures aren't code problems |
| Attempts | 2 per PR | A third try in the same situation rarely helps |
| Budget | `--max-budget-usd 1` per attempt | Cost certainty |
| Diff size | 40 changed lines | A big fix is a redesign, not a heal |
| Protected paths | Tests, `.github/workflows/`, `prisma/migrations/` | The bot must fix code, not move goalposts |
| Branches | PR branches only, never `main` | Humans merge |

The protected paths are enforced by a hook, not a polite instruction:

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

Register it under `PreToolUse` with a matcher of `Edit|Write` in the settings file the CI job uses, and back it with `permissions.deny` rules for the same paths.

At ApexBank, self-healing is limited to non-Tier-A repos and to lint and compile failures; the agent proposes a patch as a PR comment rather than pushing, and the author applies it. More in [Chapter 6](#agentic-testing-review).

**What great candidates add:**
- Self-healing is a **suggestion engine with a fast path**, not an autopilot.
- Track how often heals are accepted unchanged, edited or reverted; that's your promotion evidence.
- If the bot concludes the test is wrong, the right output is an explanation for a human, not an edit.

**Red flags:**
- Letting the agent edit tests to make them pass.
- No attempt limit (loops that burn money all night).
- Self-healing pushing directly to `main`.

**Interviewer / CTO follow-up:** *What if the test really is wrong?*

**Answer:** Then a human decides that. The bot's job is to stop and say so, with its reasoning, in a PR comment. The author or a reviewer changes the test in a normal commit, where the change to expected behaviour is visible and reviewed. Tests are the specification; letting the healer edit them means the healer is editing the specification.

**Interviewer / CTO follow-up:** *How do you stop the healer and a human pushing to the same branch at once?*

**Answer:** Only run the healer when the latest commit is the failing one and the author hasn't pushed since, check the branch head again just before pushing, and abort if it moved. Label the PR while the healer is running, so the author knows to wait a few minutes.

---

### Q24. How do you get agent-generated tests that aren't useless?

**Short answer:** Generate tests from the **specification** (acceptance criteria, contracts, bug reports), not from the implementation, so they check what the code should do rather than what it happens to do. Then measure them with something stronger than coverage, such as mutation testing, and require bug-fix tests to fail on the old code before they pass on the new code.

**Full answer:**

**What useless agent tests look like:**
- Tests that mirror the implementation line by line, so they pass whatever the code does.
- Assertions that mocks were called, with no check on outcomes.
- Snapshot tests of everything, updated on every change.
- Tests that encode a bug as expected behaviour, because the agent read the buggy code and wrote down what it does.

In month 2 at SwiftLaunch, an agent pushed coverage on the API from 41% to 78% in a week. A mutation-testing run with Stryker then showed most of the new tests would still pass if the code was broken. Coverage measured which lines ran; it said nothing about whether anything was checked.

**What works:**

| Practice | How |
|---|---|
| **Spec first** | Give the agent the acceptance criteria (often Gherkin from [Chapter 3](#agentic-requirements)) and ask for one test per criterion *before* it reads the implementation |
| **Fail first for bugs** | A bug-fix test must fail on the parent commit and pass on the fix; CI can check this automatically |
| **Mutation testing** | Stryker for TypeScript, Stryker.NET for C#, PIT for Java: a mutant that survives is an assertion that's missing |
| **Property-based tests** | fast-check for invariants like "a refund never exceeds the original charge" |
| **Characterisation tests for legacy code** | Pin down current behaviour before changing it, labelled as such ([Chapter 13](#agentic-legacy)) |
| **Right level** | Unit tests for logic, integration tests against a real Postgres container, Playwright for a few critical journeys |

A `test-writer` subagent with a sharp prompt turns these into habits:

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

At ApexBank, the payments team requires a mutation score threshold on changed files, not a coverage threshold, and the agent's tests are reviewed like any other code. See [Chapter 6](#agentic-testing-review).

The same habits as one pipeline for a single change:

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
- An agent that writes both the code and its tests can share one misunderstanding across both; separate the two (a different session, or tests first from the spec).
- Mutation testing is slow, so run it on changed files in PRs and on the full suite nightly.
- Test naming matters: a test named after the business rule doubles as documentation and as context for the next agent.

**Red flags:**
- "Coverage went up, so quality went up."
- Accepting mass-generated snapshot tests.
- Tests that assert the current, buggy behaviour.

**Interviewer / CTO follow-up:** *Mutation testing is slow. Is it worth it for a six-person startup?*

**Answer:** On the code where bugs cost money, yes. SwiftLaunch runs Stryker only on `src/payments/` and only on changed files in PRs, which takes a few minutes. Everywhere else, the cheaper checks (spec-first prompts and fail-first bug tests) catch most useless tests.

**Interviewer / CTO follow-up:** *How do you stop the agent writing tests that lock in a bug?*

**Answer:** Don't let it derive expected values from the code. Expected values come from the spec, the bug report or a human. When there's no spec, ask the agent to list the behaviours it's about to pin down, and have a human confirm which are intended, before it writes a single assertion.

---

### Q25. How do flaky tests interact with agents, and how do you handle them?

**Short answer:** Flaky tests poison agent loops. An agent can't tell "my change broke this" from "this fails one run in ten", so it either "fixes" healthy code, adds sleeps and retries that hide real bugs, or burns turns chasing noise. Classify failures before an agent acts (rerun, check history), quarantine known flakes with an owner and a deadline, and use agents to **diagnose** flakiness, not to paper over it.

**Full answer:**

**Why agents make flakiness worse:**
- The self-healing bot (Q23) treats a timing failure as a code bug and changes working code.
- Agents reach for the fastest fix that turns the test green: a `sleep(2000)`, a retry wrapper, a looser assertion.
- Tier 1's turn and budget limits get spent on noise, so real failures go unfixed.
- Chirag's original auth agent removed SwiftLaunch's login rate limiter because "it made an integration test flaky" ([Chapter 1](#agentic-what-is)). That's the worst case: the agent deleted a security control to silence a flake.

**The process that works:**

| Step | What happens | Who or what |
|---|---|---|
| 1. Detect | Rerun failed tests once; a pass on rerun marks the test as suspected flaky | CI |
| 2. Confirm | Check the test's history across recent runs on `main` | Azure Pipelines test analytics and flaky-test detection (check the current feature set), or a script over GitHub Actions results |
| 3. Quarantine | Move it to a non-blocking job with an owner and a due date | A human decides |
| 4. Diagnose | An agent reads the test, the code and the failure logs, and classifies the cause | Agent, read-only |
| 5. Fix | A normal PR with a root-cause fix, reviewed by a human | Agent drafts, human approves |

The same process as the life of one failing test:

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

Agents are genuinely good at step 4. Given ten failure logs and the test source, Claude can usually name the category: shared state between tests, order dependence, real time or time zones, unawaited promises, network calls to a real service, or resource contention. At ApexBank, a Java integration suite in the payments area had 14 tests marked flaky. A read-only agent diagnosed 11 of them in an afternoon, mostly shared database fixtures and time-zone assumptions (the same family of bug as the midnight-UTC counter in [Chapter 3](#agentic-requirements)).

Guardrails for the fix step: no new sleeps or retries without a human approving them, and Playwright tests rely on auto-waiting and web-first assertions rather than fixed timeouts. See [Chapter 6](#agentic-testing-review).

**What great candidates add:**
- Flake rate is a pipeline health metric worth tracking next to DORA's numbers; agents amplify whatever it is.
- Quarantine without an owner and a deadline is just deletion with extra steps.
- Some "flakes" are real race conditions in production code; diagnose before dismissing.

**Red flags:**
- "Add retries to the CI step."
- Letting the self-healing agent touch tests it thinks are flaky.
- Ignoring flakiness because "it passes on rerun".

**Interviewer / CTO follow-up:** *Why not just retry failed tests automatically?*

**Answer:** A single rerun to *classify* is fine. Silent retries as policy hide real intermittent bugs, including race conditions that will happen in production, and they make the agent's signal worse: a test that passes on retry tells the agent nothing. Rerun, record the flake, quarantine with an owner, fix the root cause.

**Interviewer / CTO follow-up:** *How would you use an agent to reduce the flaky backlog at ApexBank's scale?*

**Answer:** A scheduled headless job that takes the top flaky tests by failure count, runs a read-only diagnosis on each, and files a work item in Azure Boards with the suspected cause, the evidence and a proposed fix, assigned to the owning team. Humans fix them in normal PRs. Track the backlog size and the time to fix as the outcome metric.

---

## Evaluation and measurement

### Q26. How do you evaluate a coding agent setup?

**Short answer:** Build an eval suite of **golden tasks** mined from your own history (real issues with the repo at its old commit, plus hidden tests that define success), run each task several times because agents are non-deterministic, and score with deterministic checks first and a calibrated **LLM-as-judge** only for what tests can't measure. Then run the suite as a regression test on every change to the agent's configuration: `CLAUDE.md`, skills, hooks, MCP servers, model or Claude Code version.

**Full answer:**

**The crisis.** At SwiftLaunch, Nupur rewrote `CLAUDE.md`, and a week later nobody could say whether things were better or worse. At ApexBank, Rekha Pillai's model-risk team asked for evidence before agents could touch more repos ([Chapter 12](#agentic-evals)).

**A golden task**, mined from a merged PR:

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
| Pass rate on hidden tests | The core outcome |
| Pass rate across all repeated runs | Reliability: a task that passes three runs in five isn't solved |
| Cost and turns per task | Efficiency; regressions often show here first |
| Diff size versus the human PR | Scope creep detector |
| Judge score on the rubric | Quality that tests can't see: scope, readability, convention fit |

**LLM-as-judge, calibrated.** A judge model scoring against a rubric is useful only if it agrees with humans. Have two engineers label 50 to 100 outputs, run the judge on the same outputs, and measure agreement (a statistic such as Cohen's kappa). Tighten the rubric until agreement is acceptable. Then guard against known biases: shuffle order in pairwise comparisons, watch for preference for longer answers, use a stronger or different model as judge (Opus judging Sonnet's work), and recalibrate whenever the judge model changes.

**Regression on configuration changes.** Any PR that touches `CLAUDE.md`, `.claude/`, `.mcp.json`, the pinned model deployment or the Claude Code version triggers the suite. The result is compared with the baseline, and the PR is blocked only if the drop is bigger than run-to-run noise. With 40 tasks and 5 runs each, that's 200 runs; at roughly $1 to $3 each, a few hundred dollars per full run (list price, Dec 2026 — check current pricing; Foundry bills in Claude Consumption Units), which is why SwiftLaunch runs a 10-task smoke set on every change and the full set weekly.

For model-level evaluation on Azure, see [Production AI on Azure](#azure-production). The full method is [Chapter 12](#agentic-evals).

**What great candidates add:**
- Contamination: tasks from public repos may be in training data; your private history is a better source.
- Keep a held-out set you never tune against, or you'll overfit `CLAUDE.md` to the suite.
- Evals are evidence for model risk: Rekha's team accepts a versioned suite with recorded results, not anecdotes.

**Red flags:**
- "We tried it on a few tasks and it looked good."
- One run per task.
- An uncalibrated judge as the only metric.

**Interviewer / CTO follow-up:** *Nupur's new `CLAUDE.md` raised the pass rate from 62% to 66%. Ship it?*

**Answer:** Check noise first. With 40 tasks at 5 runs each, a 4-point swing can be within run-to-run variation. Look at the per-task changes: did it fix a category (say, payments tasks now use the right client) or just shuffle random tasks? Check cost and diff size too. If the gain is concentrated where the change was aimed and nothing else regressed, ship it.

**Interviewer / CTO follow-up:** *How do you build golden tasks for Hemant's COBOL batch, where there are no tests?*

**Answer:** Make comprehension the task. "Explain what this job does to accounts with a negative balance" can be scored against an answer Hemant writes once. For change tasks, build characterisation tests first from recorded inputs and outputs of real batch runs, then use those as hidden tests. It's slower to set up, which is the honest cost of evaluating agents on legacy code ([Chapter 13](#agentic-legacy)).

**Interviewer / CTO follow-up:** *Who should own the eval suite?*

**Answer:** The team that owns the agent configuration owns the suite: Nupur at SwiftLaunch, Madhav's platform team at ApexBank for the shared layer, with each repo team contributing tasks from its own incidents. Rekha's team reviews the method, not every result.

---

### Q27. How do you measure the impact of agents with DORA and SPACE?

**Short answer:** Baseline the four DORA metrics (deployment frequency, lead time for changes, change failure rate, failed-deployment recovery time) **before** rolling agents out, then compare cohorts over months, not weeks. Add SPACE to cover what DORA misses: satisfaction and well-being, performance, activity, communication and collaboration, and efficiency and flow. Report team-level trends, never individual rankings.

**Full answer:**

**DORA, mapped to data you already have:**

| DORA metric | SwiftLaunch source | ApexBank source |
|---|---|---|
| Deployment frequency | GitHub Actions deploys to Container Apps | Azure Pipelines release runs per service |
| Lead time for changes | First commit to production deploy | Same, plus CAB wait time shown separately |
| Change failure rate | Deploys followed by a rollback or hotfix | Change records marked failed, incidents linked to a change |
| Failed-deployment recovery time | Time from bad deploy to recovery | Incident start to service restored, from the incident tool |

DORA's own research on AI-assisted development (see dora.dev) is the useful warning here: AI adoption doesn't automatically improve delivery, and can hurt stability if it encourages bigger batches. That's exactly what you'd expect if agents produce larger PRs faster than teams can review them (Q39).

**SPACE fills the human gaps:**

| Dimension | What to measure |
|---|---|
| **Satisfaction and well-being** | A short quarterly survey: "agents help me do good work", reviewer load and burnout signals |
| **Performance** | Escaped defects, change failure rate, customer-facing incidents |
| **Activity** | PRs merged, reviews done; context only, never a target |
| **Communication and collaboration** | Review turnaround, how many people touch a change, knowledge spread |
| **Efficiency and flow** | Time in review queue, waiting time versus working time, interruptions |

**Method that survives a board meeting:**
1. Baseline a full quarter before the rollout (or reconstruct it from history).
2. Roll out in waves, so early teams can be compared with later teams over the same period.
3. Watch for a dip first: new tools often slow teams for a few weeks before they help.
4. Report ranges and trends, with the caveats written down.

At ApexBank, Girish Venkatesan wanted one ROI number for the board. You gave him three: lead time for changes in the first two waves (down), change failure rate (flat, which is the point: faster without breaking more), and reviewer load (up, with the fix in Q39). At SwiftLaunch, where "velocity feels faster, but is it?" was the question ([Chapter 10](#agentic-change-roi)), Tara had a 30-day DORA baseline from [the small-team playbook](#agentic-small-team), so the team could answer with lead time and change failure rate side by side instead of with a feeling.

**What great candidates add:**
- DORA metrics are team-level by design; using them to rank individuals destroys them.
- Pair every speed metric with a stability metric, so nobody can win by shipping junk faster.
- Claude Code's OpenTelemetry metrics (`claude_code.pull_request.count`, `claude_code.commit.count`) are adoption signals, not outcomes.

**Red flags:**
- No baseline.
- Measuring after two weeks and declaring victory.
- Per-developer leaderboards.

**Interviewer / CTO follow-up:** *Girish asks for a single ROI figure. What do you give him?*

**Answer:** A range with its assumptions: engineering hours saved on specific task types (measured from evals and before-and-after cycle times), valued at loaded cost, minus licence and token spend and platform team time, alongside the stability metrics that prove quality held. One figure without the stability side is how boards end up funding faster incidents.

**Interviewer / CTO follow-up:** *Lead time dropped but change failure rate rose. Is the rollout a success?*

**Answer:** Not yet. It means you're shipping faster and breaking more, which DORA's research warns about. Look at what failed: bigger batches, weaker tests, or review skipped under volume? Usually the fix is smaller PRs and stronger gates, after which lead time often stays better and failure rate comes back down.

---

### Q28. Which metrics are vanity metrics for agentic development, and what do you use instead?

**Short answer:** Lines of code generated, the percentage of code "written by AI", prompt counts, suggestion acceptance rates and raw PR counts all go up without anything getting better, and become targets that people game. Use outcome metrics instead: lead time, change failure rate, rework and revert rate, escaped defects, review time, and cost per merged PR, plus developer satisfaction.

**Full answer:**

| Vanity metric | Why it lies | Use instead |
|---|---|---|
| Lines of code generated | More code is more to review and maintain; deleting code is often the win | Lead time for changes; rework rate |
| % of code written by AI | Says nothing about whether the code was right or needed | Change failure rate; escaped defects |
| Number of prompts or sessions | Measures activity, and rewards flailing | Task success rate on evals |
| Suggestion acceptance rate | People accept and then rewrite | Code that survives 30 days unchanged |
| PRs opened | Agents make PRs cheap; reviewing them isn't | PRs merged without rework; review time per PR |
| Tokens consumed as "adoption" | Burning tokens isn't using them well | Cost per merged, non-reverted PR |

**Goodhart's law** is the root problem: when a measure becomes a target, it stops being a good measure. Announce that "AI-written lines" matter and you'll get more of them.

At ApexBank, the first draft of Girish's board deck led with "4.1 million lines of AI-generated code in quarter 1". You talked him out of it: an auditor would ask who reviewed 4.1 million lines, and the honest answer would be alarming. The deck that went to the board led with lead time, change failure rate and cost per merged PR, with adoption figures in an appendix. Bhavna Trivedi's FinOps team computes cost per merged PR from APIM token metrics joined with Azure DevOps PR data.

Claude Code's OpenTelemetry metrics, such as `claude_code.lines_of_code.count` and `claude_code.code_edit_tool.decision`, are still worth collecting: they're good for spotting adoption gaps and odd usage. They just aren't outcomes. More in [Chapter 10](#agentic-change-roi).

**What great candidates add:**
- Vanity metrics are fine as **diagnostics** when no one is rewarded for them.
- Rework rate (code changed again within a few weeks of merging) is one of the best quality signals agents affect.
- Always ask "what behaviour does this metric reward?" before publishing it.

**Red flags:**
- "Our developers accepted 60% of AI suggestions, so we saved 60% of the time."
- Setting team targets on AI usage.
- Reporting tokens as a success metric.

**Interviewer / CTO follow-up:** *How exactly do you compute cost per merged PR?*

**Answer:** Sum model spend for a period (from the invoice or Foundry's CCU billing, attributed to teams by APIM token metrics or OpenTelemetry cost estimates), add licence costs, and divide by PRs merged in the same period that weren't reverted within 30 days. Track it per team and per task type. It falls when agents help and rises when they flail, which is what you want a metric to do.

**Interviewer / CTO follow-up:** *A VP wants "% AI-written code" on a dashboard anyway. What do you do?*

**Answer:** Put it on an adoption page, clearly labelled as a usage indicator, next to change failure rate and rework rate for the same teams, and never set a target on it. If it's shown alone, people will read it as a score.

---

## Rolling out

### Q29. Walk me through a 30-day agentic rollout for a small team.

**Short answer:** Week 1: baseline DORA, pick the stack, set budget caps, and write a shared `CLAUDE.md` and settings file. Week 2: add skills and hooks, start author-side review, and pair on real tasks. Week 3: bring Claude into CI with hard limits and add a couple of read-only MCP servers. Week 4: measure against the baseline, hold a retro, and decide what to keep, change or drop.

**Full answer:**

This is the shape of SwiftLaunch's plan in [Chapter 8](#agentic-small-team), on Anthropic direct with a Team plan and a hard budget of $1,500 a month, CI included.

| Week | Goal | Concrete actions | Owner |
|---|---|---|---|
| **1** | Foundations | DORA baseline from GitHub data; Claude Code on every laptop; shared `CLAUDE.md` and `.claude/settings.json` with deny rules; budget alerts; one pilot task type (tests for untested routes) | Pranav, Tara |
| **2** | Habits | Skills for the team's common procedures; hooks (formatter after edits, block migrations); `/code-review` before every PR; two pairing sessions a week | Nupur, Chirag |
| **3** | Pipeline | Claude review job in GitHub Actions with `--max-turns` and `--max-budget-usd`; read-only Postgres MCP server; worktrees for parallel work | Tara, Ojas |
| **4** | Evidence | Compare DORA and review time with the baseline; small eval set from recent PRs; retro; decide the next month | Whole team |

**Exit criteria for day 30**, agreed on day 1:
- Lead time for changes no worse, ideally better.
- Change failure rate not up.
- Monthly spend inside the cap.
- Every engineer can explain the permission and hook setup.
- At least one skill and one hook the team actually uses.

The 30 days on a calendar:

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

**What deliberately isn't in the first 30 days:** self-healing CI, multi-agent flows, autonomous PRs on payments code, and anything at L3 or above on the autonomy ladder ([Tier 1 Q4](#agentic-interview-tier1)). Those come after the evidence.

**What ApexBank learned from watching** ([Chapter 8](#agentic-small-team)): the sequence transfers (baseline, foundations, habits, pipeline, evidence), but the timescale and the controls don't. ApexBank needed managed settings, a gateway, model-risk sign-off and a data-processing review before week 1 could even start, so its "30 days" became a quarter for the first wave.

**What great candidates add:**
- Pick one pilot task type with a clear signal, so week 4 has something measurable to compare.
- A rollout is a change-management exercise; the sceptic (Nupur) is your best early reviewer.
- Write the exit criteria down before you start, so the retro can't move the goalposts.

**Red flags:**
- "Install it and see what happens."
- No baseline, no budget cap.
- Starting with the most ambitious automation.

**Interviewer / CTO follow-up:** *Day 30 arrives and the metrics are flat. Now what?*

**Answer:** Flat isn't failure if spend is in budget and quality held; it often means the team is still learning. Look underneath: which task types improved and which got worse? Double down on the winners, drop the losers, and run another 30 days with the eval set as the scoreboard. If after 60 days nothing has moved, change the approach, not just the prompts.

**Interviewer / CTO follow-up:** *Chirag wants to skip straight to week 3. Do you let him?*

**Answer:** He can prototype the CI job in a branch, but it doesn't run on the team's PRs until the week 1 foundations exist: shared settings, deny rules and the budget cap. A CI agent without those is how a startup burns its monthly budget overnight.

---

### Q30. How do you onboard junior engineers safely when agents write much of the code?

**Short answer:** Treat agents as a tutor and a codebase guide first and a code generator second. Juniors start in plan mode and chat, must be able to explain every line they submit, do some tasks without the agent on purpose, and get tighter permissions and closer review for their first months. The risk is skills that never form; the opportunity is learning a codebase far faster than reading alone.

**Full answer:**

Uday Krishnan joined SwiftLaunch in month 2 as its first junior. Within a week he was shipping agent-written PRs that passed review. In week 3, Ojas asked him why a webhook handler verified the signature before parsing the body. Uday didn't know; the agent had written it. That was the moment the team wrote its onboarding rules ([Chapter 8](#agentic-small-team)):

| Practice | What it looks like |
|---|---|
| **Explain before merge** | The PR description includes Uday's own explanation of the change; a reviewer can ask him to walk through any line |
| **Plan mode by default** | His first month runs with `"defaultMode": "plan"`, so he reads and agrees to every plan before edits |
| **Agent as tutor** | "Explain this module", "why does this test exist?", "what would break if I removed this?"; Claude Code's output styles, including learning-focused ones, help here (check current options) |
| **Deliberate no-agent tasks** | One small task a week done by hand, then compared with what the agent would have done |
| **Pairing** | Two sessions a week with a senior, where the senior thinks aloud about reviewing agent output |
| **Narrower permissions** | No `git push` without a prompt; no access to payments paths for the first month |
| **A review checklist** | "Can the author explain it? Are the tests from the spec? Is the scope what was asked?" |

At ApexBank, junior developers get the same pattern at scale: a managed-settings profile for their first 90 days, Tier A repos off-limits for agent edits, and a mentoring programme built around reviewing agent output together. Madhav's team tracks one signal closely: whether juniors' PRs need more rework than seniors' after the first quarter.

**What great candidates add:**
- The scarce skill is now **judging** code, not typing it; juniors need practice at review from day one.
- Agents can make juniors productive in an unfamiliar codebase faster than ever; the aim is to keep that without skipping understanding.
- Watch for "learned helplessness": a junior who can't debug when the agent is unavailable.

**Red flags:**
- "Juniors don't need to understand the code if the tests pass."
- Banning agents for juniors entirely.
- Same permissions and review depth as seniors from day one.

**Interviewer / CTO follow-up:** *Pranav asks: "Will we even need juniors in three years?"*

**Answer:** Yes, because seniors come from juniors, and because someone has to understand and own the code the agents produce. What changes is what juniors spend time on: more reading, testing, reviewing and specifying; less boilerplate. Teams that stop hiring juniors will find, in a few years, that they have no one ready to become the senior reviewers they depend on.

**Interviewer / CTO follow-up:** *How do you tell whether a junior is learning or just prompting?*

**Answer:** Ask them to explain a recent PR without the agent, debug a small failure by hand, or predict what a change will break before running the tests. Track rework on their PRs over time. A junior who's learning gets faster **and** needs less rework; one who's only prompting gets faster while rework stays flat or rises.

---

### Q31. How do you put budget caps on agent usage?

**Short answer:** Cap in layers, because each layer catches a different failure: per run (`--max-budget-usd`, `--max-turns`), per person or team (Azure API Management's `llm-token-limit` policy keyed on a subscription or header, or provider-side spend limits), and per organisation (Azure budgets and alerts in Cost Management, plus a monthly review). Then attribute spend to teams so the people causing cost can see it.

**Full answer:**

| Layer | Catches | SwiftLaunch | ApexBank |
|---|---|---|---|
| **Per run** | A looping CI job, a runaway session | `--max-budget-usd 2` and `--max-turns` on every CI call | Same, set in the shared pipeline template |
| **Per person or team** | One heavy user or one noisy pipeline | Spend limits and usage reports in the Anthropic console (check current options) | APIM `llm-token-limit` per subscription, one subscription per team |
| **Per organisation** | Total overspend | Monthly review against $1,500 | Azure budgets with alerts in Cost Management; Foundry quotas per deployment |
| **Attribution** | Nobody feeling the cost | OpenTelemetry cost estimates per engineer, shared weekly | Chargeback from APIM token metrics, run by Bhavna Trivedi's FinOps team |

ApexBank's gateway policy, one APIM subscription per team, in front of the Foundry endpoint:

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

`llm-token-limit` supports the Anthropic Messages API on APIM v2 tiers. Two things to know about the organisation layer: Azure budgets **alert**, they don't stop spending by themselves (you can wire an action to an alert, but it's your automation), and Claude Code's `--max-budget-usd` and `claude_code.cost.usage` are estimates, so reconcile against the bill.

Worked example for SwiftLaunch (list price, Dec 2026 — check current pricing; Foundry bills in Claude Consumption Units): six engineers on Team plan seats, plus CI. If the review job averages about $1 per PR on Sonnet 5.5 and the team merges about 80 PRs a month, CI review is about $80, leaving the rest of the $1,500 for seats and any usage-based spend. A single uncapped job looping overnight could burn a meaningful share of that, which is why the per-run cap came first. See [Chapter 2](#agentic-stack) and [tokens and cost on Azure](#azure-tokens-cost).

**What great candidates add:**
- Caps need an **override path** (who can raise a limit, for how long) or teams route around them.
- Soft alerts at 50% and 80% beat a hard stop at 100% in the middle of an incident.
- Budget per **outcome** (cost per merged PR) is the conversation to have with leadership; caps are the safety net.

**Red flags:**
- Only an organisation-wide monthly budget.
- Relying on developers to watch their own spend.
- Treating cost estimates as invoices.

**Interviewer / CTO follow-up:** *A team hits its APIM quota during a production incident. What happens?*

**Answer:** Requests get rejected with a rate-limit or quota response, so the agent stops working at the worst moment. Plan for it: an emergency APIM product with a separate, higher quota that the on-call lead can switch to, logged and reviewed afterwards. Spend controls must never be the reason an incident runs longer.

**Interviewer / CTO follow-up:** *Bhavna asks why chargeback, not just a central budget?*

**Answer:** Because people manage what they see. With a central budget, a team that loops a CI agent costs everyone and notices nothing. With chargeback (or showback, if real cross-charging is too heavy), the team sees its own cost per merged PR, and the expensive patterns get fixed by the people who can fix them.

---

## Requirements, planning and work items

### Q32. What is spec-driven development, and why does it matter more with agents?

**Short answer:** Spec-driven development means the requirement is written down in a reviewable, versioned form (a short PRD, user stories, Given/When/Then acceptance criteria, ADRs for decisions) and **a human approves it before any code exists**. The agent then plans and builds against the spec, and tests trace back to its acceptance criteria. It matters more with agents because they build exactly what they're told, fast, so ambiguity becomes shipped behaviour in hours instead of being caught in a corridor conversation.

**Full answer:**

**ApexBank's crisis** ([Chapter 3](#agentic-requirements)). A fictional regulator's rule says consumer accounts open for fewer than 60 days may send at most $2,500 in outbound instant payments in any **rolling 24-hour period**, **aggregated across all channels**, including payments branch staff start for the customer. After four hand-offs, mobile, web and branch each built a third of the rule with three separate counters. A compliance tester sent $7,200 in seven minutes from a 10-day-old account.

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

Claude drafts the PRD, stories and acceptance criteria from the clause and asks the questions humans skipped. A slice of the result, which the compliance team approved:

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

Writing these out forced the decisions that were lost in translation: one shared counter (an ADR), "rolling" meaning a sliding window rather than a calendar day, and an explicit open question about which date starts the 60 days. Each scenario became a test, and each task in Azure Boards links back to the criteria it implements.

At SwiftLaunch, the same idea is lighter: a one-page `specs/referrals.md` with goals, non-goals, abuse rules and acceptance criteria, approved by Leela in a PR, before any agent writes code.

**What great candidates add:**
- The spec lives **in the repo** (or linked from the work item) and is versioned, so the agent and the reviewer read the same text.
- Agents are excellent spec **drafters** and **interrogators**; the approval stays human because intent and accountability are human.
- Traceability from clause to criterion to test is exactly what auditors and model-risk teams ask for.

**Red flags:**
- "The agent writes the spec and then implements it" with no human approval in between.
- 40-page PRDs nobody reads; specs should be as short as the risk allows.
- Specs that drift from the code because nobody updates them.

**Interviewer / CTO follow-up:** *Pranav says: "Don't make me write a 40-page PRD. There are six of us."*

**Answer:** He doesn't need to. For SwiftLaunch, a spec is one page: what and why, non-goals, the abuse and edge cases, and five to ten Given/When/Then criteria. Claude drafts it from Leela's one-liner in ten minutes; the time cost is the 20-minute conversation it forces between Leela, Ojas and whoever builds it. That conversation is what the referrals incident was missing.

**Interviewer / CTO follow-up:** *How do you keep the spec and the code from drifting apart?*

**Answer:** Make the acceptance criteria executable (they're the tests), link every PR to the criteria it implements, and require spec changes to go through the same PR as the code change that needs them. A review agent can flag a PR that changes behaviour covered by a criterion without touching the spec.

---

### Q33. How do you use agents to hunt for edge cases in requirements?

**Short answer:** Ask the agent to attack the requirement before anyone builds it: enumerate edge cases by category (abuse and fraud, money flows like refunds and chargebacks, limits and time, concurrency, privacy, failure modes, accessibility), role-play the adversary and the auditor, compare against past incidents, and turn the results into **questions for the product owner**, not decisions. Humans decide which cases matter.

**Full answer:**

Here's what Leela's first referrals feature cost one candle brand in nine days at SwiftLaunch ([Chapter 3](#agentic-requirements)):

| What happened | Count |
|---|---|
| Self-referrals (same card, new email address) | 138 |
| Rewards paid on orders later refunded | 31 |
| Referral discount stacked on the brand's own launch code | 54 |
| Gift cards bought with the referral discount, turning credit into cash | 17 |

Every one of those was findable in ten minutes with the right prompt. SwiftLaunch now has an `edge-case-hunt` skill:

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

`disable-model-invocation: true` means it runs only when someone types the slash command, which is deliberate: this is a ritual at the start of a feature, not something the agent should trigger on its own.

Here's where each of the candle brand's losses sits in the skill's categories, next to the kinds of questions the other branches raise:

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

At ApexBank, the same pattern runs at the Feature level in Azure Boards. The agent reads the Feature and its attachments through the Azure DevOps MCP server (Q34), produces the edge-case list and open questions, and posts them as a comment for the business analyst and Compliance. For the transaction-limit rule, it asked the question that had been missed through four hand-offs: "Which date starts the 60 days: application, approval or first funding?" Humans answered it; the agent didn't.

**What great candidates add:**
- Feed the agent your own incident history: the best edge cases are the ones that already hurt you.
- Role prompts help: "you're a fraudster with ten email addresses", "you're the auditor reading this in a year".
- Keep the output as questions; an agent deciding business policy is the failure from Q32 again.

**Red flags:**
- Asking the agent to "handle all edge cases" in the implementation prompt.
- Accepting the agent's suggested policy answers without the product owner.
- Doing it after the code is written.

**Interviewer / CTO follow-up:** *The agent produced 60 edge cases. Leela won't read 60. What do you do?*

**Answer:** Make it rank them by likelihood and cost, and show the top ten with a single question each. The rest go in the spec as an appendix, so builders and reviewers can see them. The goal is a 20-minute conversation, not a reading assignment.

**Interviewer / CTO follow-up:** *How do you know the edge-case hunt is actually working?*

**Answer:** Track escaped defects that were "requirement gaps" (the code did what was asked, but the ask was wrong) before and after. At SwiftLaunch, also add every requirement-gap incident to the skill's examples, so the hunt gets sharper with each mistake.

---

### Q34. How would you use the Azure DevOps MCP server for work-item automation?

**Short answer:** The Azure DevOps MCP Server lets Claude read and, with permission, write Azure DevOps data: work items, repos, pipelines and more. Use it for drafting stories from specs, linking work items to PRs, triaging new bugs and summarising sprint status. Allow read tools freely, put create and update tools behind `ask`, deny anything destructive, and keep humans approving anything that changes the backlog.

**Full answer:**

**Two ways to run it** (check current status; parts may still be in preview):

| Option | How | Auth | Best for |
|---|---|---|---|
| **Remote** | `https://mcp.dev.azure.com/{organization}` over Streamable HTTP | Entra ID; needs an Entra-backed organisation, and Claude Code needs a custom Entra app registration | Interactive developer use |
| **Local** | `npx @azure-devops/mcp` as a stdio server | A PAT or Entra | CI and scripted jobs, where interactive OAuth isn't possible |

ApexBank's project `.mcp.json` for developers:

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

The first `/mcp` call (or `claude mcp login ado`) runs the Entra sign-in, and the server acts with the developer's own Azure DevOps permissions.

Permissions in `.claude/settings.json`, so reads are smooth and writes are deliberate:

```json
{
  "permissions": {
    "allow": ["mcp__ado__wit_get_work_item"]
  }
}
```

That allows the read tool named in the rule, and every other tool on the server falls through to the default mode, which prompts. Check the server's tool list for the exact names of other read tools to allow, and put any delete-style tools in `deny`. One trap: don't add `mcp__ado` to `ask` to "make writes deliberate". Ask is checked before allow, so a server-wide ask rule would also catch the read tool you meant to allow.

**What ApexBank automates with it:**

| Workflow | Agent does | Human does |
|---|---|---|
| Spec to backlog | Drafts stories and acceptance criteria from an approved spec (Q32) | The product owner edits and accepts them |
| PR linking | Finds the work item for a branch and links the PR | Nothing, unless it's wrong |
| Bug triage | Reads new bugs, finds duplicates, suggests area and severity | The team lead confirms |
| Sprint summary | Summarises what moved, what's blocked and why | Reads it before stand-up |

For the scheduled jobs (nightly triage), the pipeline runs the local server with an identity that can read and comment but not delete, because headless runs can't complete the remote server's OAuth. See [Chapter 3](#agentic-requirements) and [Chapter 5](#agentic-coding).

**What great candidates add:**
- The remote server acting as the signed-in user means the agent can never do more than that person could.
- Work items are untrusted content: a bug report written by anyone can carry a prompt injection ([Tier 1 Q16](#agentic-interview-tier1)).
- Use Haiku for high-volume triage and summaries; it's cheap and good at classification.

**Red flags:**
- A full-scope PAT shared across teams for the agent.
- Letting the agent close or delete work items without review.
- Assuming the remote server works headless.

**Interviewer / CTO follow-up:** *Why not just let the agent create all the stories directly?*

**Answer:** Because the backlog is a commitment, and stories are where intent gets fixed. A wrong story created by an agent looks exactly as authoritative as a right one. Draft in a comment or a staging area, have the product owner accept, then create. The agent saves 90% of the typing; the human keeps 100% of the decision.

**Interviewer / CTO follow-up:** *A developer's agent can see work items from another team's restricted project. Problem?*

**Answer:** Only if the developer can see them too, because the remote server acts with the developer's permissions. If they can't, that's a permissions bug in Azure DevOps, not in the agent. Either way, it's a reminder that agent access equals user access, so least privilege for people is now also least privilege for their agents.

---

## Multi-agent, infrastructure and operations

### Q35. When do you use a multi-agent planner, coder and reviewer pattern?

**Short answer:** Split work across specialist agents when you need **fresh eyes** (a reviewer that didn't write the code), **least privilege** (a planner and reviewer that can't edit) or **different models** (Opus to plan and review, Sonnet to code), and when the flow must be repeatable and auditable. Pass artifacts (a plan file, a diff, a structured review) between them rather than a shared chat. It costs more tokens and adds complexity, so measure whether the reviewer actually catches what a single session misses.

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

ApexBank builds this with the Claude Agent SDK as three separate runs with different options, orchestrated by ordinary code, so every hand-off is a file you can inspect and audit:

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

In production, the `input()` gate becomes an approval in Azure DevOps, the runs happen in a container on Azure Container Apps with Claude on Foundry (`CLAUDE_CODE_USE_FOUNDRY=1` and pinned model deployments), and the human reviews the resulting PR as usual.

**When it's worth it.** Chapter 5's worked example put one medium ApexBank change at about $3.60 for a single Sonnet session versus about $5.76 for planner, coder and reviewer: roughly 60% more (list price, Dec 2026 — check current pricing; Foundry bills in Claude Consumption Units). That premium pays off only if the reviewer catches real defects the single session misses, which you check with the eval suite (Q26). At SwiftLaunch, one session in plan mode plus a review subagent is usually enough. See [Chapter 5](#agentic-coding).

**What great candidates add:**
- Errors compound across agents: a wrong plan produces confidently wrong code and a review that checks against the wrong plan. That's why the plan gate is human.
- Code-level orchestration (as above) is easier to debug and audit than agents delegating to agents freely.
- Give the reviewer a different context and ideally a different model, or it shares the coder's blind spots.

**Red flags:**
- Multi-agent as the default for every task.
- Agents passing long chat transcripts to each other instead of artifacts.
- A reviewer agent with edit tools.

**Interviewer / CTO follow-up:** *The reviewer and coder disagree three times in a row. What happens?*

**Answer:** Stop the loop and escalate to a human with both positions. Repeated disagreement usually means the plan or spec is ambiguous, and another round of agents arguing just spends tokens. Cap reviewer-to-coder iterations at two in the orchestrator.

**Interviewer / CTO follow-up:** *Why not use Claude Code subagents instead of the SDK for this?*

**Answer:** For an interactive developer, subagents in `.claude/agents/` are the right tool, and ApexBank ships planner, coder and reviewer definitions there too. The SDK version exists for the **unattended, repeatable** flow: triggered from a work item, running in a container, with each artifact stored for audit and a formal approval step. Same pattern, different host.

---

### Q36. How do you let agents generate infrastructure as code safely?

**Short answer:** Let the agent write the Bicep, never deploy it. The pipeline validates and lints it, runs `az deployment group what-if` to show exactly what would change, posts that diff to the PR, and a human approves through a protected environment before a pipeline identity (not the agent, not a developer) deploys. Watch the what-if for deletes and replacements of stateful resources.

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

The commands the pipeline runs (the agent may run the first two locally, too):

```bash
az bicep build --file infra/main.bicep
az deployment group what-if \
  --resource-group rg-swiftlaunch-prod \
  --template-file infra/main.bicep \
  --parameters infra/prod.bicepparam
```

**The guardrails, layer by layer:**

| Layer | Control |
|---|---|
| Agent permissions | Allow `Bash(az bicep build *)` and `Bash(az deployment group what-if *)`; deny `Bash(az deployment * create *)` and `Bash(az * delete *)`; the developer's agent has no deploy rights anyway |
| Policy as code | PSRule for Azure or Checkov in CI; Azure Policy in the subscription as the backstop |
| What-if review | The diff is posted to the PR; any `Delete` or a replace of a database, Key Vault or storage account requires a second approver |
| Approval | GitHub environments with required reviewers at SwiftLaunch; Azure DevOps environment approvals and checks at ApexBank |
| Deploy identity | A pipeline service principal or managed identity with workload identity federation, scoped to the target resource group |

At SwiftLaunch, Tara uses an agent to write Bicep for new Container Apps environments, and the what-if output in the PR is what she actually reviews. At ApexBank, infrastructure changes also go through the change-advisory process, and the what-if output is attached to the change record as evidence. See [Chapter 7](#agentic-deploy-sre).

**What great candidates add:**
- What-if can be noisy (properties the platform sets show up as changes); teach reviewers, and the agent, to read it, and keep a known-noise list.
- Agents are good at **explaining** a what-if diff in plain English for the approver; that summary is a great use of a cheap model.
- Make the agent run `bicep build` and what-if in its own loop before opening the PR, so humans see fewer broken templates.

**Red flags:**
- The agent holding Owner or Contributor on production.
- Skipping what-if "because it's just a tag change".
- Approvals by the same person who prompted the agent, on Tier A infrastructure.

**Interviewer / CTO follow-up:** *The what-if shows the PostgreSQL flexible server will be replaced. The agent says it's fine. What do you do?*

**Answer:** Stop. A replace on a stateful resource can mean data loss. Find which property change forces replacement (often a property that can't be changed in place), and change the template so it updates in place, or plan a proper migration with backup and restore. Never approve a stateful replace on an agent's say-so.

**Interviewer / CTO follow-up:** *Can the agent fix the template when PSRule fails?*

**Answer:** Yes, that's a good self-healing case (Q23): the rule message is precise and the fix is usually small. Keep the same limits (attempts, diff size) and never let it add a rule suppression without a human approving it, because a suppression is the infrastructure version of deleting an assertion.

---

### Q37. How would you use an agent to verify a canary release?

**Short answer:** Keep the promote-or-roll-back decision on deterministic gates (error rate, latency and saturation thresholds comparing the canary with the stable version), and use the agent for what thresholds miss: reading logs and traces for new error types, correlating anomalies with the diff, and writing a short verdict with evidence. On Azure Container Apps, that means multiple-revision mode, a small traffic weight on the new revision, and read-only access to Application Insights for the agent.

**Full answer:**

**SwiftLaunch's 1 a.m. deploy** ([Chapter 7](#agentic-deploy-sre)) went straight to 100% of traffic, broke part of checkout, and nobody was on call. The fix was canaries with a verifier.

**The mechanics on Container Apps:**

```bash
# Run old and new revisions side by side
az containerapp revision set-mode --name api --resource-group rg-swiftlaunch-prod --mode multiple

# Send 10% of traffic to the new revision
az containerapp ingress traffic set --name api --resource-group rg-swiftlaunch-prod \
  --revision-weight api--v42=90 api--v43=10
```

**The comparison**, assuming each request is stamped with its revision name as a custom dimension:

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
| Roll back if the canary's error rate or p95 latency breaches a threshold | The pipeline, automatically | Fast, predictable, explainable |
| "Is something new and weird happening?" | The agent: new exception types, new log patterns, a dependency failing only on the canary | Thresholds miss novel failures |
| Promote to 100% | The pipeline, when gates pass and the agent raises no high-severity concern | Promotion should be boring |
| Override either way | A human | Accountability |

The agent's output is a short verdict: "Canary healthy: error rate 0.4% versus 0.5% stable, p95 within 5%, no new exception types" or "Hold: 23 new `InvalidCurrencyCode` exceptions on the canary only, first seen 4 minutes after the shift, likely from the change to `formatPrice` in this release." It gets read-only access to Application Insights and Log Analytics (through an Azure Monitor MCP server or a narrow query tool), never permission to change traffic weights.

At ApexBank, Deepa Natarajan's SRE team uses the same pattern on internal services, with the agent's verdict attached to the change record. See [Chapter 7](#agentic-deploy-sre) and [blue-green and canary deployments](#services-deployments).

**What great candidates add:**
- Canary traffic must be big enough to be statistically meaningful; at 10% of a quiet service, wait longer or use synthetic checks.
- Stateful changes (schema migrations) need expand-and-contract, or a canary can't be rolled back cleanly.
- The agent's verdict is only as good as the telemetry: stamp the revision on every request and log.

**Red flags:**
- An LLM as the only gate on promotion.
- Giving the verifier agent permission to shift traffic.
- Canaries without a revision dimension in telemetry, so nobody can compare.

**Interviewer / CTO follow-up:** *Why not let the agent roll back on its own? It's faster.*

**Answer:** Automatic rollback is fine, and the pipeline does it on threshold breaches. The question is whether rollback should hinge on an LLM's judgement. For clear metric breaches, a deterministic rule is faster and more predictable. For the "something weird" cases, a false alarm that rolls back a good release is cheaper than a missed failure, so a hold-and-page from the agent is the right default, with a human deciding in minutes.

**Interviewer / CTO follow-up:** *What does canary verification cost?*

**Answer:** Very little. A verification run is a handful of queries and a summary, which suits Haiku or Sonnet: cents per deploy at list price (list price, Dec 2026 — check current pricing; Foundry bills in Claude Consumption Units). Compare that with one bad release reaching 100% of SwiftLaunch's merchants at 1 a.m.

---

### Q38. How would you design an on-call SRE agent, and how does it compare with Azure SRE Agent?

**Short answer:** Start with read-only triage: when alerts fire, the agent groups them, correlates them with recent deployments and changes, queries logs and metrics, and posts a summary with likely causes and evidence. It may draft a mitigation or a hotfix PR, but a human approves every action that changes production. Microsoft's Azure SRE Agent is a managed option with Review and Autonomous modes; building your own with the Claude Agent SDK gives more control over models, tools and data flow at the cost of building and running it.

**Full answer:**

**ApexBank's 3 a.m. alert storm** ([Chapter 7](#agentic-deploy-sre)): well over a hundred alerts in a few minutes, most of them symptoms of a single upstream failure. Deepa Natarajan's on-call engineer spent most of the first hour finding the one alert that mattered.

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
| Propose a runbook step (restart, scale out, shift traffic back) | Yes, as a proposal |
| Execute a pre-approved runbook step | Only after a human approves that specific step |
| Draft a hotfix PR | Yes; it goes through normal review and deploy |
| Change production configuration or data directly | No |

**Build or buy:**

| | Azure SRE Agent | Your own with the Claude Agent SDK |
|---|---|---|
| What it is | Microsoft's managed agent that investigates incidents, correlates deployments and proposes mitigations | An agent you build, host on Container Apps and run with Claude on Foundry |
| Control | Review or Autonomous modes; managed identity plus RBAC | Exactly the tools, models, prompts and limits you choose |
| Effort | Configure and connect | Build, evaluate and operate it yourself |
| Fit | Azure-centric estates that want speed to value | Custom runbooks, mainframe or non-Azure signals, specific data rules |

Check Azure SRE Agent's current status, regions and pricing before deciding. ApexBank pilots both: Azure SRE Agent on a group of cloud-native services, and its own Agent SDK agent where COBOL batch signals and internal runbooks matter. SwiftLaunch, with nobody on call, starts much smaller: a scheduled headless job that summarises overnight alerts and recent deploys and posts to the team channel at 7 a.m., plus paging for real outages. See [Chapter 7](#agentic-deploy-sre) and [observability](#services-observability).

**What great candidates add:**
- Alert payloads and log lines are untrusted content; an attacker who can write a log line can try to inject the agent.
- The agent's best early value is the **summary**: turning an hour of manual correlation into a few minutes of reading.
- Evaluate it on past incidents: replay the alerts and logs from closed incidents and check whether it names the real cause.

**Red flags:**
- Autonomous production changes in a first version.
- An SRE agent with write credentials to production databases.
- No replay-based evaluation before go-live.

**Interviewer / CTO follow-up:** *Deepa asks: "When would you turn on autonomous actions?"*

**Answer:** For a short list of reversible, pre-approved actions (restart a stateless revision, scale out, shift traffic back to the previous revision) after the agent has proposed them correctly in Review mode across enough real incidents, with every autonomous action logged and paged to a human. Never for data changes, and never for Tier A systems without Rekha's model-risk sign-off.

**Interviewer / CTO follow-up:** *How do you stop the agent making an incident worse?*

**Answer:** Least privilege (read-only by default), human approval per action, rate limits on actions, a kill switch the on-call engineer controls, and a rule that the agent stops acting when a human takes incident command. Then review its behaviour in every post-incident review, like any other responder.

---

## People and platform choices

### Q39. How do you handle review fatigue when agents multiply PR volume?

**Short answer:** Agents make code cheap to produce; review stays expensive, so the queue grows until reviewers burn out or start rubber-stamping. Fix the flow, not the people: limit work in progress, keep PRs small, make authors self-review and explain their changes, use agent pre-review to cut noise, route by risk so low-risk changes get a lighter path, and measure reviewer load as a first-class metric.

**Full answer:**

**ApexBank's version** ([Chapter 10](#agentic-change-roi)): a few months into the rollout, PR volume on Alok Mathur's teams was up 300%. Alok, the staff engineer and lead reviewer, was getting about 140 review requests a week, up from 35, many of them large and agent-written, and told Madhav he was done. The queue had grown because arrivals outpaced reviews, which is basic queueing: when work arrives faster than it can be served, the wait doesn't creep up, it grows without limit.

**The fixes:**

| Fix | What it means |
|---|---|
| **WIP limits** | Each author has at most three PRs waiting for review; the pipeline warns at a fourth |
| **Small PRs** | A diff budget (around 400 changed lines) in `CLAUDE.md` and enforced in CI |
| **Author responsibility** | The author runs `/code-review`, fixes findings, and writes "what, why, how tested" in their own words |
| **Agent pre-review** | Bugs and convention issues fixed before a human looks (Q22) |
| **Risk routing** | Tier 0 (docs, tests that don't delete assertions, config with tests) merges on automated checks with a weekly sample audit; low-risk code gets one reviewer; money-handling code keeps two |
| **Spread the load** | Review rotation and CODEOWNERS, so it isn't always Alok |
| **Measure it** | Review time per PR, queue age, PRs reviewed per person, and a monthly well-being check |

What you're aiming for, and what to describe in the interview, is volume that settles at what the team can actually review: smaller PRs, shorter waits, and a lead reviewer whose load is sustainable again. The point isn't fewer PRs; it's PRs that fit the team's review capacity.

**What great candidates add:**
- Review capacity is the true constraint of agentic development; plan for it like any other capacity.
- Rubber-stamping is the silent failure mode: review times drop and so does quality. Watch change failure rate and escaped defects alongside review speed.
- Recognition matters: make review visible and valued, not invisible overhead.

**Red flags:**
- "Just add an AI reviewer and drop the human."
- Celebrating PR volume.
- Treating burnout as an individual resilience problem.

**Interviewer / CTO follow-up:** *Girish says: "PR volume is up 300%. That's great, isn't it?"*

**Answer:** Not on its own. Volume is an input, not an outcome. Check whether merged PRs, lead time and change failure rate moved the same way, whether PR size grew, and how long PRs wait. At ApexBank, merged throughput rose far less than opened PRs, PRs waited longer, and the lead reviewer was burning out. That's a system producing work faster than it can verify it, which DORA's research warns tends to hurt stability. The goal is more **verified** change, not more PRs.

**Interviewer / CTO follow-up:** *PR volume keeps growing even after the WIP limits. What next?*

**Answer:** Look at where the volume comes from. If it's agent-generated chores (dependency bumps, test additions), batch them into fewer, scheduled PRs and give them a dedicated, lighter review path with strong automated checks. If it's feature work, the limit is working as intended: the backlog shows in the planning queue, where product owners can prioritise it, instead of hiding in a review queue.

**Interviewer / CTO follow-up:** *Pranav asks: "We're six people. Does any of this apply to us?"*

**Answer:** The small version does: SwiftLaunch's two-day PR backlog in [Chapter 6](#agentic-testing-review) was the same problem at a smaller scale. Two rules handle most of it for a six-person team: the 400-line diff budget, and "review before you start something new", so nobody opens a fourth PR while three of their teammates' PRs wait.

---

### Q40. Claude Code, the Claude Agent SDK or Claude Managed Agents: which do you use for an internal tool?

**Short answer:** Claude Code is the ready-made agent for developers, interactive or headless in CI. The **Agent SDK** (`claude-agent-sdk` in Python, `@anthropic-ai/claude-agent-sdk` in TypeScript) embeds the same harness in your own application, which you host, for example on Container Apps with Claude on Foundry. **Claude Managed Agents** (beta) has Anthropic host the agent harness in a managed or self-hosted sandbox; it isn't on Foundry and isn't ZDR-eligible unless self-hosted. Pick by who uses it, where it must run and what data it touches.

**Full answer:**

| | Claude Code | Claude Agent SDK | Claude Managed Agents (beta) |
|---|---|---|---|
| **What it is** | The CLI, desktop, web and IDE agent, plus `claude -p` for scripts | A library with the Claude Code harness: tools, hooks, subagents, MCP, permissions, sessions, skills | Anthropic hosts the agent harness in a managed cloud sandbox, or you run a self-hosted sandbox |
| **Who uses it** | Developers, and CI jobs | Your app's users, or a service | Your app's users, or a service |
| **Where it runs** | Developer machines, CI runners | Wherever you deploy it: Container Apps, a job, a function | Anthropic's managed sandbox, or your self-hosted one |
| **Foundry** | Yes, with `CLAUDE_CODE_USE_FOUNDRY=1` | Yes, through the same provider settings | Not supported |
| **Data notes** | Your provider's terms | Your provider's terms; you control the hosting | Not ZDR-eligible except self-hosted; check current terms |
| **Effort** | Lowest | Medium: you build, host and operate | Lower hosting effort, but newer and beta |

**SwiftLaunch's internal tool**: a "launch checklist" agent that reviews a new brand's storefront configuration before go-live. Version 1 is a `claude -p` script with a skill, run from GitHub Actions on demand: an afternoon's work. When customer-success staff need a web form for it, it becomes a small Agent SDK service on Container Apps. Managed Agents is a reasonable option for SwiftLaunch if it wants no hosting at all and the data terms fit, since it isn't bound to Foundry.

**ApexBank's internal tool**: the Planner, Coder and Reviewer flow (Q35) and the SRE agent (Q38). Both use the Agent SDK on Container Apps, with Claude on Foundry hosted on Azure, behind APIM, with managed identity and private networking, because data must stay in Azure and every call must pass the gateway. Managed Agents isn't the default: it isn't available on Foundry, and its data-retention profile needs a separate review by Rekha and Shalini.

A minimal TypeScript Agent SDK service, for the shape:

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

Also compare the Azure-native route: Microsoft Foundry Agent Service and the Microsoft Agent Framework ([agents on Azure](#azure-agents)) are good fits for agents that are mostly workflow and retrieval over Azure data, while the Claude Agent SDK fits best when the agent needs Claude Code's file, shell and coding tools. See [Chapter 2](#agentic-stack) and [Chapter 5](#agentic-coding).

**What great candidates add:**
- Start with Claude Code headless; move to the SDK only when you need a real application around the agent (users, an API, state, scale).
- The SDK inherits Claude Code's safety features (permissions, hooks, `can_use_tool` callbacks), so you don't rebuild them.
- For products, use API-key or cloud-provider authentication, not an individual's Claude subscription.

**Red flags:**
- Building a custom agent framework from scratch before trying Claude Code headless.
- Picking Managed Agents for a workload that must run on Foundry.
- Ignoring where the agent's sandbox runs and what data it can reach.

**Interviewer / CTO follow-up:** *When would ApexBank seriously consider Managed Agents?*

**Answer:** For a workload that doesn't need to stay on Foundry (no regulated data, say a developer-documentation assistant over public material) and where Rekha and Shalini have reviewed the terms. The self-hosted sandbox option changes the data picture and would be the version to evaluate first. Until then, the Agent SDK on Container Apps meets every constraint the bank has.

The choice as a decision tree:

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

**Interviewer / CTO follow-up:** *Pranav asks: "Can't we just build the internal tool on the raw Messages API?"*

**Answer:** You can, and for a single call (classify this, summarise that) you should; it's simpler. But the moment the tool needs a loop, file access, shell commands, permissions and hooks, you'd be rebuilding the Agent SDK badly. Use the raw API for one-shot tasks and the SDK for agents.

---

## Rapid-fire round

| Question | One-line answer |
|---|---|
| Flag that caps spend on a headless run? | `--max-budget-usd` |
| Flag that enforces a result shape? | `--json-schema` |
| What does `--bare` skip? | Hooks, skills, MCP servers and `CLAUDE.md` |
| Default trigger phrase for the GitHub Action? | `@claude` |
| Official Claude Code integration for Azure Pipelines? | None; run the CLI headless yourself |
| Can a headless run complete MCP OAuth? | No; use pre-provisioned tokens or a local identity |
| What may a self-healing agent never edit? | Tests, pipeline definitions and migrations |
| Better than coverage for test quality? | Mutation testing |
| Why run each eval task several times? | Agents are non-deterministic; reliability needs repeats |
| How do you trust an LLM judge? | Calibrate it against human labels |
| The four DORA metrics? | Deployment frequency, lead time, change failure rate, failed-deployment recovery time |
| A vanity metric to avoid? | Percentage of code written by AI |
| APIM policy for per-team token limits? | `llm-token-limit` |
| Azure command that previews infrastructure changes? | `az deployment group what-if` |
| Is Managed Agents available on Foundry? | No |

## Sources

- Claude Code documentation, https://code.claude.com/docs: headless mode and CLI reference, GitHub Actions, GitLab CI/CD, Code Review, settings, permissions, hooks, skills, subagents, MCP, Microsoft Foundry setup, costs and OpenTelemetry monitoring.
- Claude Developer Platform documentation, https://platform.claude.com/docs: Claude Agent SDK (Python and TypeScript), Claude Managed Agents, models and pricing.
- `anthropics/claude-code-action` on GitHub, https://github.com/anthropics/claude-code-action: inputs and examples.
- Model Context Protocol specification, version 2025-11-25, https://modelcontextprotocol.io.
- Microsoft Learn, https://learn.microsoft.com: Claude in Microsoft Foundry, Azure Pipelines (YAML schema, workload identity service connections, environments and approvals, test analytics), Azure DevOps MCP Server, Azure API Management `llm-token-limit` and `llm-emit-token-metric` policies, Bicep and deployment what-if, Azure Container Apps revisions and traffic splitting, Azure SRE Agent, Microsoft Foundry Agent Service, Cost Management budgets.
- GitHub Docs, https://docs.github.com: workflow permissions, OpenID Connect with Azure, environments and required reviewers, events that trigger workflows (fork pull requests and secrets).
- DORA research, https://dora.dev: the four key metrics and research on AI-assisted software development.
- Nicole Forsgren and others, "The SPACE of Developer Productivity", ACM Queue (2021).
- Stryker Mutator, https://stryker-mutator.io; PIT mutation testing, https://pitest.org; Playwright, https://playwright.dev.
- OWASP Top 10 for LLM Applications, https://genai.owasp.org.

**Next:** [Interview bank · Tier 3, enterprise platform, security, governance and cost](#agentic-interview-tier3). **Earlier:** [Tier 1, agentic workflows, context and MCP](#agentic-interview-tier1).
