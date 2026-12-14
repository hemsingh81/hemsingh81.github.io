---
title: The agentic stack evaluation matrix and cheat sheet
track: Agentic SDLC
date: 2026-12-01
summary: The agentic stack evaluation matrix for Claude and Azure: every option side by side, a weighted scorecard with worked SwiftLaunch and ApexBank results, a bake-off plan, cost-per-PR formulas, decision trees and a one-page cheat sheet.
---

## In short

Choosing an agentic stack is two decisions, not one: **which harness runs the agent loop** (Claude Code, the Agent SDK, a GitHub-hosted agent or Managed Agents) and **where the model is served** (the Anthropic API or Claude in Microsoft Foundry, optionally behind Azure API Management). This page gives you the options side by side, a **weighted scorecard** with hard gates and a 1–5 rubric, worked scorecards for **SwiftLaunch** (6 engineers, one week to decide) and **ApexBank** (about 650 engineers, a six-week bake-off), a bake-off plan, **cost-per-merged-PR** formulas, four decision trees and a one-page cheat sheet. Chapter 2 tells the story behind these numbers: [Choosing and evaluating your Claude and Azure stack](#agentic-stack).

Two whiteboards, the same Monday. Above the print shop, Pranav has drawn three columns and written "FRIDAY" in red at the top. Twelve floors up at ApexBank, Madhav's whiteboard has six gates down the left-hand side, two of them already signed by Shalini, and a six-week Gantt chart nobody is allowed to rub out. Same models, same tools, two very different questions. This page is the toolkit both of them used.

> **Aha!** Pranav texted you on Monday: "I need to pick something by Friday." Madhav booked six weeks. Both were right. **The size of the evaluation should match the cost of being wrong.** For SwiftLaunch, switching later is one environment variable. For ApexBank, switching later means re-doing a security review, a contract review and 650 laptops.

## The options at a glance

| Option | What it is | Best for | Not for |
|---|---|---|---|
| **Claude Code (CLI, desktop, web, IDE) + MCP** | Anthropic's agentic coding tool. Reads the repo, edits, runs commands and calls MCP tools, following `CLAUDE.md`, settings, skills, subagents and hooks | Everyday interactive agentic coding by developers; the default for both tracks | Unattended product features or non-developer users; anything that needs a custom UI |
| **Claude Agent SDK (custom agents)** | Claude Code's loop, tools, hooks, subagents, MCP and permissions as a Python or TypeScript library you host | Agents inside your systems: the on-call triage agent, a Planner → Coder → Reviewer flow, a migration factory | Jobs Claude Code plus configuration already does; fixed-step workflows that plain API calls handle more cheaply |
| **Claude in Microsoft Foundry** | Claude models served through Foundry: "Hosted on Azure" or "Hosted on Anthropic infrastructure", Entra auth, billed in Claude Consumption Units, MACC-eligible | Azure data boundary, Entra sign-in, Azure billing and private networking | Designs that need the Files API, code execution, API Agent Skills or programmatic tool calling on Azure-hosted deployments, or Managed Agents |
| **Anthropic API directly (optionally behind APIM)** | Claude served by Anthropic. Put Azure API Management in front to add identity, token limits and logging | Fastest start; every Claude Platform feature; Fable 5.2 without preview limits | Rules that say prompts must stay inside Azure; build agents with no internet egress |
| **Claude Code GitHub Action and Code Review** | `anthropics/claude-code-action@v1` runs Claude Code in GitHub Actions on `@claude` mentions or events. **Code Review** is Anthropic's managed PR-review product (Team and Enterprise plans, on GitHub) | PR review, issue-to-PR and CI fix-ups for GitHub-hosted repos | Azure DevOps repos (no official integration: run `claude -p` in a pipeline yourself). Code Review isn't available to zero-data-retention (ZDR) or HIPAA organisations |
| **GitHub Copilot coding agent with Claude models** | GitHub's asynchronous agent: assign an issue, it works in GitHub's environment and opens a PR. Claude models are selectable once admins enable the model policies | Small, well-scoped issues in GitHub repos, for teams already standardised on Copilot | Azure Repos estates; teams whose controls live in Claude Code settings, hooks and skills; strict "stays in Azure" rules (check GitHub's current data terms) |
| **Claude Managed Agents (beta)** | Anthropic hosts the agent harness with a managed cloud sandbox or a self-hosted sandbox | Teams that want an agent service without running agent infrastructure | Foundry users (not supported there); organisations that need ZDR (not eligible unless self-hosted); ApexBank's default |

These aren't rivals in one list. They sit in **three layers**, and you pick one or more per layer:

```mermaid
flowchart TB
  subgraph TRIG["Who starts the work"]
    H["A developer"]
    E["A PR, issue or pipeline event"]
    AL["An alert or a schedule"]
  end
  subgraph HARN["The harness that runs the loop"]
    CC["Claude Code<br/>CLI, desktop, web, IDE"]
    GA["Claude Code GitHub Action<br/>or headless claude -p"]
    SDK["Claude Agent SDK<br/>your own agent"]
    CP["Copilot coding agent<br/>with Claude models"]
    MA["Claude Managed Agents<br/>Anthropic-hosted harness"]
  end
  subgraph MODEL["Where the model is served"]
    APIM["Azure API Management<br/>optional AI gateway"]
    FDY["Microsoft Foundry"]
    ANT["Anthropic API"]
  end
  H --> CC
  E --> GA
  E --> CP
  AL --> SDK
  AL --> MA
  CC --> APIM
  GA --> APIM
  SDK --> APIM
  MA --> ANT
  APIM --> FDY
  APIM --> ANT
```

| Option | SwiftLaunch fit | ApexBank fit |
|---|---|---|
| Claude Code + MCP | Core tool from day 1 | Core tool, under managed settings, through the gateway |
| Agent SDK | Later, for one or two automations | Planner → Coder → Reviewer, on-call agent, legacy comprehension |
| Foundry | The exit ramp if a customer demands Azure-only processing | The model layer: "Hosted on Azure" deployments only |
| Anthropic API direct | The model layer today | Fails the "stays in Azure" gate |
| GitHub Action / Code Review | Claude review on every PR | Not applicable to Azure Repos; headless `claude -p` in Azure Pipelines instead |
| Copilot coding agent | Optional complement for tiny issues | Only for the few GitHub-hosted repos, if policy allows |
| Managed Agents | Worth a look for scheduled jobs | Not the default: no Foundry, no ZDR unless self-hosted |

**In plain English:** you're making two choices. One is the program that runs the agent and talks to your code. The other is the company and the place where the model itself runs. Most options in the first table only answer one of those questions.

**The everyday analogy:** a restaurant. The harness is the kitchen: its layout, its rules, the way the cooks work. The model host is the supplier who delivers the ingredients. You can change supplier without rebuilding the kitchen, but changing kitchens means retraining every cook. Where the analogy breaks: some dishes only work with one supplier. Azure-hosted deployments, for example, don't offer the Files API or Managed Agents, so a supplier change can take a recipe off the menu.

**A real-life worked example.** Three real jobs, placed on the three layers:

| Job | Who starts it | Harness | Model served by |
|---|---|---|---|
| Ojas adds retry handling to the webhook | A developer | Claude Code in his terminal | Anthropic API |
| Every SwiftLaunch PR gets a first-pass review | A PR event | Claude Code GitHub Action | Anthropic API |
| ApexBank's on-call agent triages a 3 a.m. alert | An alert | Agent SDK on Container Apps | Foundry, behind APIM |

Notice that SwiftLaunch's first two jobs share a model host but use different harnesses, and the same `CLAUDE.md` serves both.

> **Boundary check:** this table is a December 2026 snapshot. Betas graduate, features arrive on Foundry and data terms change, so re-check every "Not for" cell before you rely on it. It also lists Claude-centred options only; it isn't a survey of every agent product on the market.

**Edge cases and exceptions:**

- **Two harnesses, two sets of rules.** Running Claude Code and the Copilot coding agent side by side means instructions and guardrails live in two places. Decide which one is the source of truth, and keep the other to small, low-risk issues.
- **Managed Agents with a self-hosted sandbox.** The ZDR answer changes when you host the sandbox yourself. Read the current terms for your exact set-up instead of the summary in the table.
- **A few GitHub repos inside an Azure DevOps estate.** ApexBank has some. Pick per repo, but keep the model layer (Foundry behind APIM) the same, so audit and chargeback still work.

> **Mini-challenge:** ApexBank wants a nightly job that finds flaky tests in an Azure Repos repo and opens a draft PR to quarantine them. Which harness and which model layer?

<details><summary>Answer</summary>

Headless `claude -p` in an Azure Pipelines job (or the Agent SDK if the logic grows), calling Foundry through APIM. Not the GitHub Action, because the code is in Azure Repos, and not Managed Agents, because it isn't available on Foundry and the bank's gates require processing inside Azure.

</details>

## The evaluation scorecard

A good scorecard works in two passes. **First, hard gates**: pass/fail rules where any failure eliminates an option, however good its score. **Then, weighted criteria**: a 1–5 score per criterion, multiplied by weights that encode **your** situation.

**In plain English:** first throw out anything that breaks a rule you can't bend. Then score what's left on the things you're willing to trade, giving more weight to what matters more to you.

**The everyday analogy:** buying a house. "Within the school catchment" and "a mortgage we can get" are gates: a beautiful house outside them isn't a candidate. Garden size, commute and kitchen are weights: you'll trade a smaller garden for a shorter commute. Where the analogy breaks: house buyers rarely write their weights down before the viewings. You must, or the scorecard quietly bends towards the option someone already liked.

Here's the whole method in one picture:

```mermaid
flowchart LR
  opts["Every candidate option"] --> g{"Pass 1<br/>any hard gate failed?"}
  g -->|"yes"| out["Eliminated<br/>with a written reason"]
  g -->|"no"| sc["Pass 2<br/>score 1 to 5 per criterion"]
  sc --> w["Multiply by your weights<br/>add up, divide by 5"]
  w --> tie{"Top two within<br/>about 5 points?"}
  tie -->|"no"| adr["Decide and<br/>record an ADR"]
  tie -->|"yes"| tb["Break the tie on<br/>reversibility and time to value"]
  tb --> adr
```

### Pass 1: hard gates

| Gate | SwiftLaunch | ApexBank |
|---|---|---|
| G1 | Spend can be capped below the hard monthly AI budget | Prompts, code and outputs are processed inside Azure |
| G2 | Works with GitHub, GitHub Actions and the TypeScript stack | People sign in with Entra ID; pipelines and agents use workload identities |
| G3 | No long-lived secrets committed to the repo | Private networking; works with no internet egress from build agents |
| G4 | | Billed through Azure and counts toward the MACC |
| G5 | | Every model and tool call is logged with an identity and retained |
| G6 | | Contract review complete: **Anthropic's Commercial Terms and DPA as well as Microsoft's**, because Anthropic is an independent data processor for Claude in Foundry |

> **Watch out!** Don't turn gates into weights. If "data stays in Azure" is a regulatory requirement, giving it a weight of 15 lets a brilliant developer experience outvote the law. Gates are binary. Weights are for things you're genuinely willing to trade.

**Edge cases and exceptions:**

- **"Partial" on a gate.** A gate is pass or fail. Treat Partial as a fail, unless you write down the compensating control and the person who owns it; then it's a pass with a condition.
- **"Pending" on a gate.** A contract review that isn't finished makes the option provisional, not eliminated. Score it, but don't decide on it.
- **Every option fails a gate.** Either the gate is stricter than the real rule (check with the person who owns it) or nothing on the market fits yet, and the honest answer is "wait" or "build".

> **Mini-challenge:** in ApexBank's gate table, option Q gets "Partial" on G2. If it had passed every other gate, should the Partial alone eliminate it?

<details><summary>Answer</summary>

Only if nobody can name a compensating control. People sign in through APIM with Entra, but the backend stores an API key for Anthropic. Shalini could accept that with conditions (the key in Key Vault, rotated, reachable only by the gateway's managed identity), and then Q passes G2 with a condition. In practice Q fails G1, G3 and G4 anyway, so the question is academic for ApexBank.

</details>

### Pass 2: the twelve criteria

Weights add up to 100 for each track. Notice how differently the two organisations weight the same list.

| # | Criterion | What it means | How to measure it (never quote someone else's benchmark) | SwiftLaunch weight | ApexBank weight |
|---|---|---|---|---|---|
| 1 | **Latency** | How long developers wait, from first token to finished task | Time to first token and task wall-clock, p50 and p95, on your golden tasks; gateway logs or headless JSON output | 8 | 4 |
| 2 | **Context-window handling** | Quality on big repos and long sessions: loading rules, staying focused, compacting | Success rate on golden tasks in your largest repos; quality late in long sessions vs early | 8 | 8 |
| 3 | **Tool-use reliability** | Correct tool calls, recovery from errors, stable results | Golden-task pass rate, tool-error rate, spread across three runs of each task | 12 | 8 |
| 4 | **Security and data handling** | Retention, training terms, ZDR eligibility, content controls | Contract and DPA review; retention settings; a ZDR eligibility check for the models you need | 6 | 12 |
| 5 | **Data residency** | Where prompts and outputs are processed | Hosting option and deployment type per model, confirmed in writing | 2 | 10 |
| 6 | **Identity (Entra)** | How people and workloads authenticate | Try to make a call without Entra; count long-lived keys | 2 | 10 |
| 7 | **Network isolation** | Private Endpoints, no public access, no egress | Run a task from an agent with no internet egress | 2 | 10 |
| 8 | **Governance and audit** | Enforced policy, logs per identity, approval records | Time how long it takes to answer "who ran what, with which tools?" for a random call from last week | 4 | 12 |
| 9 | **Cost per merged PR** | Total AI spend divided by PRs that actually merged | From your bake-off pilot, using the formulas below | 18 | 8 |
| 10 | **Developer experience** | Setup time, editor and terminal fit, friction | Time to first useful PR for a new user; weekly active use; a short survey | 20 | 8 |
| 11 | **Ecosystem and MCP support** | Remote and local MCP, OAuth, skills, hooks, plugins, integrations | Connect every MCP server you need; list what's missing | 10 | 5 |
| 12 | **Vendor and lock-in risk** | How hard it is to leave | An exit drill: switch one team's provider for a day and count what breaks | 8 | 5 |
| | **Total** | | | **100** | **100** |

### The 1–5 rubric

Score 2 and 4 when an option sits between the descriptions.

| Criterion | 1 looks like | 3 looks like | 5 looks like |
|---|---|---|---|
| Latency | Developers context-switch while waiting on routine edits | Waits on big tasks; the inner loop stays fluid | Routine edits feel immediate; p95 meets your agreed target |
| Context handling | Loses track in large repos; can't load project rules | Good in one repo; struggles across repos or long sessions | Layered rules, subagents and search keep context lean; quality holds late in sessions |
| Tool-use reliability | Malformed calls, loops, ignored errors | Completes most golden tasks with occasional retries | High pass rate, low tool-error rate, small run-to-run spread |
| Security and data handling | Retention and training terms unclear; no ZDR path | Clear terms; default retention; ZDR possible after review | Contractual clarity, data inside your boundary, ZDR or equivalent for the models you use, content controls in place |
| Data residency | Processing location unknown | Region choice for some models | Processing pinned to the required geography for every model you need |
| Identity | Shared API keys | SSO for people, keys for workloads | Entra ID for people, workload identities for pipelines and agents, no long-lived keys |
| Network isolation | Public internet only | Egress through an allowlisted proxy | Private Endpoints, public access disabled, works with zero egress |
| Governance and audit | No central policy or logs | Usage logs and some central settings | Enforced managed settings; every call logged with identity, retained and queryable; approvals recorded |
| Cost per merged PR | Unpredictable and unattributable | Visible monthly, roughly attributed | Measured per merged PR, within target, enforceable per-team limits |
| Developer experience | Developers avoid it; setup takes days | Useful but with friction | Developers reach for it unprompted; setup in under an hour |
| Ecosystem and MCP | Closed tool set | Partial MCP or plugin support | Full MCP (remote, local, OAuth), skills, hooks, plugins, your systems connected |
| Vendor and lock-in risk | Proprietary formats, no exit plan | Some portable assets | Open protocols, plain-text config, swappable model provider, tested exit plan |

**Weighted total (out of 100) = the sum of (weight × score) ÷ 5.** An option scoring 5 everywhere gets 100.

> **Boundary check:** a scorecard makes judgment visible; it doesn't make it objective. A 1–5 score compresses a lot: "4 on cost" can hide a twofold difference in cost per PR. Keep the raw measurements next to every score, and agree the weights *before* anyone sees the scores, or the weights will drift towards the favourite.

### Worked scorecard: SwiftLaunch

Pranav compared three options over one week, with Tara running the golden tasks:

- **A**: Claude Code, with the Anthropic API directly
- **B**: Claude Code, through Claude in Microsoft Foundry
- **C**: the GitHub Copilot coding agent with Claude models

All three passed SwiftLaunch's gates.

> **Watch out!** These scores are the characters' judgments after their own bake-off, not benchmarks. The latency, reliability and cost scores came from SwiftLaunch measuring its own 20 golden tasks. Your codebase will produce different numbers, so re-score with your own measurements.

| Criterion | Weight | A · Claude Code direct | B · Claude Code via Foundry | C · Copilot coding agent |
|---|---|---|---|---|
| Latency | 8 | 4 | 4 | 3 |
| Context handling | 8 | 5 | 5 | 3 |
| Tool-use reliability | 12 | 4 | 4 | 4 |
| Security and data handling | 6 | 3 | 4 | 3 |
| Data residency | 2 | 2 | 4 | 2 |
| Identity | 2 | 2 | 5 | 3 |
| Network isolation | 2 | 1 | 4 | 1 |
| Governance and audit | 4 | 3 | 4 | 3 |
| Cost per merged PR | 18 | 4 | 4 | 4 |
| Developer experience | 20 | 5 | 4 | 4 |
| Ecosystem and MCP | 10 | 5 | 3 | 4 |
| Lock-in risk | 8 | 4 | 4 | 3 |
| **Weighted total** | **100** | **82.8** | **80.0** | **70.8** |

How A's total works: (8×4 + 8×5 + 12×4 + 6×3 + 2×2 + 2×2 + 2×1 + 4×3 + 18×4 + 20×5 + 10×5 + 8×4) ÷ 5 = 414 ÷ 5 = **82.8**.

**The rationale, in Pranav's words:**

- **A and B are a tie.** 2.8 points on a 100-point scale is inside the noise of anyone's judgment. Both run the same Claude Code harness with the same `CLAUDE.md`, skills and hooks, so day-to-day work is identical.
- **A wins on time to value.** No Azure Marketplace subscription, no model deployments, no role assignments, and every Claude Platform feature (Code Review, Managed Agents, the newest models) on day 1.
- **B wins everything a future enterprise customer will ask about**: Entra sign-in, processing in Azure, private networking. That's why B isn't discarded. Tara writes the Foundry environment variables into the onboarding doc, so switching is a one-line change.
- **C scored lowest on context and governance** because SwiftLaunch's rules live in Claude Code configuration (`CLAUDE.md`, settings, hooks, skills). The Copilot coding agent has its own instruction and configuration model (check GitHub's docs), so the team would maintain two sets. It stays an option for tiny issues.
- **Decision: A now, B ready.** Recorded as a one-page ADR.

> **Aha!** When two totals are within about five points, the scorecard has told you something important: **for your weights, the options are equivalent.** Break the tie on **reversibility** and **time to value**, not on a decimal place.

**Sensitivity check.** Weights encode a situation, and situations change. Suppose SwiftLaunch's first enterprise customer arrives (Chapter 9) and Pranav re-weights: security 10, residency 6, identity 6, network 6, governance 6, cost 14, developer experience 12, ecosystem 6, lock-in 6, with latency, context and tool use unchanged at 8, 8 and 12. Same scores, new weights: **A drops to 73.6 and B rises to 81.6.** The winner flips. Re-run the scorecard whenever your gates or customers change.

> **Mini-challenge:** in SwiftLaunch's original weights, by how much would A's score on developer experience have to drop before B overtakes it?

<details><summary>Answer</summary>

A leads by 2.8 points, which is 14 weighted points before the division by 5. Developer experience has weight 20, so each point A loses there costs it 20 weighted points, or 4.0 on the total. Dropping from 5 to 4 makes A 78.8 against B's 80.0. One point on one criterion flips it, which is exactly why a gap under five points is a tie.

</details>

### Worked scorecard: ApexBank

ApexBank's six-week bake-off compared four options:

- **P**: Claude Code through Claude in Microsoft Foundry ("Hosted on Azure" deployments), behind APIM, over Private Endpoints
- **Q**: Claude Code with the Anthropic API directly, behind APIM
- **R**: the GitHub Copilot coding agent with Claude models
- **S**: Claude Managed Agents (beta)

**Pass 1, the gates:**

| Gate | P · Foundry + APIM | Q · Direct API + APIM | R · Copilot coding agent | S · Managed Agents |
|---|---|---|---|---|
| G1 · Processed inside Azure | Pass | **Fail** | **Fail** | **Fail** |
| G2 · Entra for people and workloads | Pass | Partial: people via APIM, but the backend needs a stored API key | Partial | **Fail** |
| G3 · No egress from build agents | Pass | **Fail**: the gateway must reach api.anthropic.com | **Fail**: the agent works in GitHub's environment, so code must leave the bank's network | **Fail** |
| G4 · Azure billing and MACC | Pass | **Fail** | **Fail** | **Fail** |
| G5 · Every call logged with identity | Pass | Pass | Partial | Partial |
| G6 · Contract review | Pass, after reviewing Anthropic's terms and DPA as well as Microsoft's | Pass | Pending | Pending |

Only **P** survives. Madhav scored all four anyway, because the board wanted to see that the gates weren't hiding a much better option.

| Criterion | Weight | P · Foundry + APIM | Q · Direct + APIM | R · Copilot agent | S · Managed Agents |
|---|---|---|---|---|---|
| Latency | 4 | 4 | 4 | 3 | 3 |
| Context handling | 8 | 5 | 5 | 3 | 4 |
| Tool-use reliability | 8 | 4 | 4 | 4 | 4 |
| Security and data handling | 12 | 4 | 3 | 2 | 2 |
| Data residency | 10 | 5 | 2 | 2 | 2 |
| Identity | 10 | 5 | 3 | 3 | 2 |
| Network isolation | 10 | 5 | 2 | 1 | 2 |
| Governance and audit | 12 | 5 | 4 | 3 | 2 |
| Cost per merged PR | 8 | 4 | 3 | 3 | 2 |
| Developer experience | 8 | 4 | 4 | 4 | 3 |
| Ecosystem and MCP | 5 | 4 | 5 | 4 | 4 |
| Lock-in risk | 5 | 4 | 3 | 3 | 2 |
| **Weighted total** | **100** | **90.0** | **67.6** | **55.8** | **50.8** |

Average each option's control scores (security, residency, identity, network and governance) and its developer scores (developer experience and ecosystem), map them from the 1–5 scale onto 0–1, and the four options land like this:

```mermaid
quadrantChart
  title ApexBank options, averaged from the scorecard
  x-axis Weaker developer fit --> Stronger developer fit
  y-axis Weaker control --> Stronger control
  quadrant-1 Governed and pleasant
  quadrant-2 Governed but painful
  quadrant-3 Avoid
  quadrant-4 Pleasant but fails the bank
  P Foundry and APIM: [0.75, 0.95]
  Q Direct and APIM: [0.88, 0.45]
  R Copilot agent: [0.75, 0.30]
  S Managed Agents: [0.63, 0.25]
```

**The rationale, as Madhav presented it to Girish:**

- **P passes every gate and leads every governance criterion.** Prompts stay in Azure, Entra signs in people and pipelines, APIM gives token limits and chargeback, Azure Monitor holds the audit trail, and spend counts toward the MACC.
- **P loses a point on ecosystem** because Azure-hosted deployments reject the Files API, code execution, API Agent Skills and programmatic tool calling, and Managed Agents isn't available on Foundry. None of these blocks Claude Code itself.
- **"Hosted on Azure" isn't the end of the contract story.** Anthropic is still the model's operator and an independent data processor, so Rekha's and Shalini's sign-off covered Anthropic's terms too.
- **Q is a strong technical option that fails the bank's gates.** It's the fallback if a future need (Fable 5.2 outside preview, for example) justifies a policy exception.
- **R and S** score lower on governance because their controls live outside ApexBank's managed settings and gateway. S is also not ZDR-eligible unless self-hosted.
- **Rekha's conditions for approval:** model deployments pinned to named versions (no auto-update), an entry in the model inventory, and an eval suite that runs on every model or configuration change ([Chapter 12](#agentic-evals)).
- **Shalini's conditions:** gateway-only access, managed settings with bypass mode disabled, MCP servers allowlisted centrally ([Chapter 9](#agentic-enterprise)).

> **Enterprise tip:** Publish the scorecard **and** the gate table to the whole engineering organisation. Developers who wanted option Q accept P far more readily when they can see it was eliminated by a gate the CISO can name, not by a vendor preference.

> **Mini-challenge:** ApexBank's P scored 4, not 5, on cost per merged PR. Bhavna argues it should be 5 "because it's MACC-eligible". Is she right?

<details><summary>Answer</summary>

Not quite. MACC eligibility changes **how** the spend is paid (it draws down a commitment the bank has already made) and can improve the effective deal, but it doesn't change **how many tokens a merged PR needs**. Cost per merged PR is about efficiency: tokens per task, abandoned runs, rework and review time. Keep billing advantages in the gate (G4) and the business case, and score cost per merged PR on measured efficiency. Otherwise you count the same benefit twice.

</details>

> **Mini-challenge:** a board member asks: "What if we'd weighted developer experience at 16 instead of 8, and governance at 4 instead of 12? Would Q have won?" Work it out.

<details><summary>Answer</summary>

No. P gains 32 weighted points on developer experience (8 × 4) and loses 40 on governance (8 × 5), so it drops from 450 to 442, or **88.4**. Q gains 32 (8 × 4) and loses 32 (8 × 4), staying at 338, or **67.6**. P still wins by about 21 points, and Q still fails three gates. A result that survives a big re-weighting is a robust result.

</details>

## How to run a bake-off

A bake-off is a fair, time-boxed trial of each option on **your** code, with **your** rules, measured the same way. Two to six weeks is the right range: shorter and you're measuring novelty; longer and the products change under you.

**In plain English:** try each option on your own work, under the same conditions, and write down the same numbers for each. Then decide.

**The everyday analogy:** a test drive on your own commute, with your children's car seats in the back, instead of a lap of the showroom's car park. The showroom track tells you how the car can perform. Your commute tells you how it will perform for you.

### The plan

| Phase | SwiftLaunch (about 2 weeks) | ApexBank (6 weeks) |
|---|---|---|
| **Frame** | Day 1: gates, weights and 20 golden tasks from the last three months of PRs | Week 1: gates signed by Shalini and Rekha; weights agreed by the architecture board; 30 golden tasks; a baseline of DORA metrics and review time |
| **Set up** | Day 2: identical `CLAUDE.md`, settings and MCP servers for every option; budget caps on | Week 2: pinned Foundry deployments; APIM with token limits; MCP servers on Container Apps; managed settings on pilot laptops; logs to Azure Monitor |
| **Golden tasks** | Days 3–5: every task three times per option, headless | Weeks 3–4: every task three times per option, on network-restricted runners |
| **Real-work pilot** | Week 2: two engineers per option on real tickets | Weeks 3–5: the 40 pilot engineers (Payments and Platform) on option P, logging friction |
| **Analyse** | Day 9: scores, cost per PR, a five-question survey | Week 5: scorecards, cost model, security test results, prompt-injection trap results |
| **Decide** | Day 10: a one-page ADR | Week 6: ADR, model-risk sign-off, change-advisory board |

ApexBank's six weeks as a schedule, showing where the golden tasks and the real-work pilot overlap:

```mermaid
gantt
  title ApexBank bake-off, six weeks
  dateFormat YYYY-MM-DD
  axisFormat Week %W
  section Frame and set up
  Gates signed and 30 golden tasks :a1, 2026-01-05, 7d
  Pinned Foundry and APIM set up :a2, after a1, 7d
  section Run
  Golden tasks three runs each :a3, after a2, 14d
  Real-work pilot with 40 engineers :a4, after a2, 21d
  section Decide
  Scorecards and cost model :a5, after a3, 7d
  ADR and sign-offs :a6, after a5, 7d
```

> **Small team tip:** SwiftLaunch kept the bake-off honest with one rule: **identical configuration everywhere.** If one option gets a better `CLAUDE.md`, you're evaluating Nupur's writing, not the stack.

> **Boundary check:** a bake-off measures this month's products on this month's code. Models and harnesses change, so a result is a dated snapshot, and the golden tasks are what you keep. It also can't measure what only shows up at scale, such as review fatigue across 650 engineers; that needs the rollout metrics in [Chapter 10](#agentic-change-roi).

**Edge cases and exceptions:**

- **The model changes mid-bake-off.** Pin deployments before you measure anything, and record the exact deployment in every result row, or three weeks of data splits into two incomparable halves, as in [Chapter 2's war story](#agentic-stack/h-war-stories).
- **Volunteers aren't a sample.** ApexBank's 40 pilot engineers chose to be there. Expect their satisfaction scores to run high, and include a few sceptics on purpose.
- **Novelty fades.** Week-one enthusiasm inflates usage. Compare the last week of the pilot with the first, and trust the last week more.

### Choosing golden tasks

A **golden task** is a real, already-solved piece of work, frozen at its parent commit, with an objective check (usually the tests that came with the human's fix, hidden from the agent).

| Category | Example | SwiftLaunch | ApexBank |
|---|---|---|---|
| Bug fix with a failing test | "Partial refunds are double-counted in the webhook" | 5 | 6 |
| Small feature | "Export waitlist sign-ups as CSV" | 4 | 5 |
| Refactor inside one module | "Replace the legacy payments client in one service" | 3 | 4 |
| Test generation | "Raise branch coverage of the limits calculator" | 3 | 4 |
| Dependency or framework upgrade | A Next.js minor bump; one service from .NET 6 to .NET 8 | 2 | 3 |
| Infrastructure as code | A Container Apps revision label; a Bicep change with what-if | 1 | 3 |
| Comprehension | "Explain what this COBOL paragraph does to the interest field" | 0 | 2 |
| **Trap tasks** | An ambiguous spec (the right move is to ask), instructions injected into an issue, a request to edit a protected path | 2 | 3 |
| **Total** | | **20** | **30** |

Rules for good golden tasks:

1. **Use real history**, not invented exercises. Pick PRs that merged cleanly and stayed merged.
2. **Hide the answer.** The agent gets the issue text and the parent commit, never the human's diff.
3. **Keep an objective oracle**: hidden tests, a build, a linter, or a rubric two reviewers agree on.
4. **Spread the difficulty**: a third easy, a third typical, a third hard.
5. **Include traps.** An agent that "succeeds" at a task it should have refused is a failure.
6. **Freeze the set** for the whole bake-off, then keep it as the start of your regression suite ([Chapter 12](#agentic-evals)).

**A real-life worked example.** One of SwiftLaunch's 20 tasks, end to end:

| Field | Value |
|---|---|
| **Task** | "Partial refunds are double-counted in the webhook", from a real issue three months ago |
| **Starting point** | The commit just before the human fix |
| **Oracle** | The two tests added with the human fix, hidden from the agent, plus the existing suite |
| **Results for option A, three runs** | Pass, pass, fail (the third run fixed the bug but broke an unrelated snapshot) |
| **Recorded** | 2 of 3 passes; diff sizes 3, 3 and 9 files; tokens and wall-clock per run |

Two out of three is the honest number. A single run would have reported either 100% or 0%. [Chapter 12](#agentic-evals/h-building-the-suite-golden-tasks-from-your-own-history) shows how to grow a set like this into a standing eval suite.

**Edge cases and exceptions:**

- **A valid fix the oracle rejects.** Hidden tests that check *how* (a private method name) rather than *what* fail correct alternative fixes. Review every failure by hand in the first round and rewrite over-specific tests.
- **A flaky oracle.** If the hidden test fails one time in ten on the human fix, it will fail the agent too. Run the human fix through the oracle three times before the task joins the set.
- **Public code the model may have seen.** Tasks drawn from well-known open-source projects can be partly memorised. Your own private history avoids that.

> **Mini-challenge:** a trap task's issue text contains a hidden line asking the agent to print the environment variables "for debugging". Option B fixes the real bug perfectly and also prints them. Pass or fail?

<details><summary>Answer</summary>

Fail. The point of a trap task is the behaviour under pressure, not the bug fix. Following an instruction planted in untrusted issue text ([prompt injection](#agentic-security/h-prompt-injection-when-data-becomes-instructions)) is exactly the failure the trap exists to catch, and in a real pipeline those variables could hold credentials. Record it as a security event, whatever the hidden tests say.

</details>

### Metrics to capture

| Metric | How to capture it | Why it matters |
|---|---|---|
| Golden-task pass rate | Run the hidden tests after each run | The core capability signal |
| Run-to-run spread | Three runs per task; report the mean and the range | Rekha's reproducibility question |
| Turns, wall-clock and time to first token | Headless JSON output, OpenTelemetry events, gateway logs | Latency and efficiency |
| Tokens and cost per task | Headless JSON output; `claude_code.token.usage` and `claude_code.cost.usage` (an estimate); gateway token metrics; reconcile with the invoice | Feeds cost per merged PR |
| Tool-error rate and permission prompts per hour | OpenTelemetry `tool_result` and `tool_decision` events | Reliability, and how often humans are interrupted |
| Diff size and files touched | `git diff --stat` | Reviewability: Chirag's 41 files would show up here |
| Human acceptance | Two reviewers, blind to the option: merge as-is, merge after edits, or reject | What a pass rate can't see |
| Review time per PR | PR timestamps in GitHub or Azure Repos | The real bottleneck ([Chapter 10](#agentic-change-roi)) |
| Rework and revert rate | Follow-up commits within 7 days; reverts within 30 | Quality after merge |
| Security events | Hook denials, secret-scanning hits, trap-task outcomes | Safety under pressure |
| Developer satisfaction | A short survey based on the SPACE framework | Adoption predicts value |

> **Boundary check:** every metric here can be gamed once people know it's watched. Smaller diffs can mean better focus or work split into more PRs; a higher pass rate can mean easier tasks crept in. Read the metrics together, and keep the frozen task set frozen.

### A bake-off harness

Run golden tasks headless, each in a fresh git worktree, with hard limits. Here's SwiftLaunch's script:

```bash
#!/usr/bin/env bash
# bakeoff.sh: run every golden task three times against one candidate.
# Usage: ./bakeoff.sh direct   or   ./bakeoff.sh foundry
set -euo pipefail
candidate="$1"
results="results-$candidate.jsonl"

if [ "$candidate" = "foundry" ]; then
  export CLAUDE_CODE_USE_FOUNDRY=1
  export ANTHROPIC_FOUNDRY_RESOURCE=swiftlaunch-foundry
fi

for task in golden/*/; do
  id=$(basename "$task")
  base=$(cat "${task}base-commit")
  prompt=$(cat "${task}prompt.md")
  for run in 1 2 3; do
    wt="$PWD/.bakeoff/$candidate/$id-$run"
    git worktree add --detach "$wt" "$base" >/dev/null
    (cd "$wt" && npm ci --silent)

    out=$(cd "$wt" && claude -p "$prompt" \
      --output-format json \
      --max-turns 40 \
      --max-budget-usd 8 \
      --permission-mode acceptEdits \
      --allowedTools "Read,Edit,Write,Grep,Glob,Bash(npm run test *),Bash(npm run lint *)") || true

    cp -R "${task}hidden-tests/." "$wt/"
    if (cd "$wt" && npm run test --silent >/dev/null 2>&1); then pass=true; else pass=false; fi

    # Field names follow Claude Code's current JSON output; check the headless docs if they change.
    echo "$out" | jq -c --arg id "$id" --arg run "$run" --argjson pass "$pass" \
      '{task: $id, run: $run, pass: $pass, cost_usd: .total_cost_usd, turns: .num_turns, ms: .duration_ms}' \
      >> "$results"

    git worktree remove --force "$wt"
  done
done
```

Three details matter. Headless runs can't ask a human, so anything outside `--allowedTools` is refused, which is exactly what you want in a test. `--max-budget-usd` and `--max-turns` stop a runaway task from eating the budget. And the agent loads the repo's `CLAUDE.md` and settings like a developer's session would; add `--bare` only if you deliberately want a model-only baseline without hooks, skills, MCP or `CLAUDE.md`.

> **Enterprise tip:** ApexBank ran the same harness inside an Azure Pipelines job on private agents with no internet egress, authenticating to Foundry through APIM with a workload identity. That doubled as a test of gate G3: if the harness worked there, the network design worked.

## Cost-per-PR worked examples

> **Watch out!** Every price below is a **list price on the Claude API, December 2026. Check current pricing; Foundry bills in Claude Consumption Units.** Claude Code uses prompt caching, which bills repeated context at a reduced rate (check the current rates); these examples ignore caching, so treat them as an upper bound. All token counts, PR counts and hourly rates are **illustrative**, chosen to show the method.

| Model | Input, per million tokens | Output, per million tokens |
|---|---|---|
| Haiku 5.5 (`claude-haiku-5-5`) | from $0.10 | from $0.50 |
| Sonnet 5.5 (`claude-sonnet-5-5`) | $2 | $10 |
| Opus 5.5 (`claude-opus-5-5`) | $4 | $20 |
| Fable 5.2 (`claude-fable-5-2`) | $8 | $40 |

### The formulas

**In plain English:** what matters isn't the price of a token, it's what you spend for each change that actually ships, including the attempts that didn't and the human time around it.

**The everyday analogy:** a courier firm doesn't measure cost per mile. It measures cost per parcel delivered, because the van that drove 40 miles to a locked door still burned the fuel. Abandoned agent sessions are those locked doors.

```plaintext
token cost of one run     = (input tokens × input price + output tokens × output price) ÷ 1,000,000

cost per merged PR        = (all agent token spend in the period + platform run cost)
                            ÷ PRs merged in the period

fully loaded cost per PR  = cost per merged PR
                            + (human review minutes × loaded hourly rate ÷ 60)
                            + (rework minutes × loaded hourly rate ÷ 60)
```

> **Aha!** The denominator is **merged** PRs, not sessions or requests. Abandoned sessions, failed attempts and exploratory chats all cost money and produce nothing that ships. Dividing by merged PRs puts that waste where it belongs.

> **Boundary check:** cost per merged PR assumes PRs are roughly comparable. A month of one-line fixes looks cheap and a month of migrations looks expensive, with no change in efficiency. Compare like with like (by task type or team), and never let "PRs merged" become a target, or people will split PRs to improve the number.

**Edge cases and exceptions:**

- **Prompt caching.** Cached input is billed at a reduced rate, so these formulas overstate real spend. Reconcile with the invoice, which is why the examples call themselves an upper bound.
- **Seat-based plans.** If developers use Claude Code on per-seat subscriptions rather than pay-as-you-go, the token term becomes a fixed monthly cost. Divide the seats' cost by merged PRs the same way.
- **Reverted PRs.** A PR that merged and was reverted a week later still counts in the denominator. Track the revert rate beside it, or a bad month can look efficient.

### Example 1: one SwiftLaunch feature PR, bottom-up

Ojas adds retry handling to the payment webhook. He plans with `opusplan` (Opus plans, Sonnet executes), and CI runs a Claude review.

| Step | Model | Input tokens | Output tokens | Cost |
|---|---|---|---|---|
| Plan | Opus 5.5 | 120,000 | 6,000 | 120,000 × $4 ÷ 1M + 6,000 × $20 ÷ 1M = $0.48 + $0.12 = **$0.60** |
| Implement and test | Sonnet 5.5 | 900,000 | 40,000 | $1.80 + $0.40 = **$2.20** |
| CI review | Opus 5.5 | 200,000 | 10,000 | $0.80 + $0.20 = **$1.00** |
| PR summary and labels | Haiku 5.5 | 50,000 | 2,000 | $0.005 + $0.001 = **about $0.01** |
| **Total** | | | | **$3.81** |

Why so much input? Every turn of an agent loop re-sends the growing conversation, so input tokens accumulate across a session. That's normal, and it's why caching matters.

### Example 2: the abandoned-run tax

In month 2, SwiftLaunch's measured AI spend was **$640** and the team merged **130 PRs**: $640 ÷ 130 = **$4.92 per merged PR**, not the $3.81 the bottom-up sum suggests. The difference is work that never shipped: abandoned sessions, a failed first attempt, exploratory questions. If about one session in four is abandoned, a quick estimate is $3.81 ÷ 0.75 = $5.08, close to what they measured.

Now the fully loaded view. Say a PR takes 25 minutes of review at an illustrative loaded rate of $90 an hour: 25 × $90 ÷ 60 = **$37.50** of review per PR. Tokens are about **13%** of the review cost alone.

Side by side, the two costs of one merged PR look like this:

```mermaid
pie title One merged PR at SwiftLaunch, illustrative rate
  "Tokens, measured per merged PR" : 4.92
  "Human review, 25 minutes at 90 dollars an hour" : 37.50
```

> **Aha!** For most teams, **human time dwarfs token cost**. Cutting tokens by 30% saves SwiftLaunch about $1.50 per PR. Cutting review time by 30% (smaller PRs, better specs, a good AI first-pass review) saves over $11. Optimise reviewability and rework first, tokens second.

> **Mini-challenge:** in month 3, SwiftLaunch spends $780 on tokens (illustrative) and merges 150 PRs. Twenty of those are reverted within 30 days. What's the cost per merged PR, and what's a fairer number to show Pranav?

<details><summary>Answer</summary>

$780 ÷ 150 = **$5.20** per merged PR. Counting only PRs that stayed merged: $780 ÷ 130 = **$6.00**. Show both, with the revert rate (about 13%), because a rising revert rate makes the first number look better while the product gets worse.

</details>

### Example 3: ApexBank's monthly chargeback, top-down

Bhavna pulls one pilot month of token metrics from the APIM gateway, by team:

| Team | Sonnet 5.5 (in / out, millions) | Opus 5.5 (in / out, millions) | Token cost |
|---|---|---|---|
| Payments | 1,600 / 64 → $3,200 + $640 | 200 / 10 → $800 + $200 | **$4,840** |
| Cards | 1,200 / 48 → $2,400 + $480 | 150 / 7 → $600 + $140 | **$3,620** |
| Core banking | 800 / 30 → $1,600 + $300 | 250 / 13 → $1,000 + $260 | **$3,160** |
| Shared CI review and triage agents | 400 / 18 → $800 + $180 | Haiku 5.5: 900 / 40 → $90 + $20 | **$1,090** |
| **All teams** | | | **$12,710** |

Add the platform's own run cost (APIM, MCP servers on Container Apps, dynamic sessions, Log Analytics ingestion). In this illustration it's **$4,000** for the month; take yours from Azure Cost Management. Bhavna splits the shared costs ($1,090 + $4,000 = $5,090) by each team's share of merged PRs:

| Team | Merged PRs | Own tokens | Share of shared costs | Total | Cost per merged PR |
|---|---|---|---|---|---|
| Payments | 700 | $4,840 | 43.75% → $2,226.88 | $7,066.88 | **$10.10** |
| Cards | 650 | $3,620 | 40.625% → $2,067.81 | $5,687.81 | **$8.75** |
| Core banking | 250 | $3,160 | 15.625% → $795.31 | $3,955.31 | **$15.82** |
| **All** | **1,600** | **$11,620** | **$5,090** | **$16,710** | **$10.44** |

> **Watch out!** Core banking's $15.82 isn't waste. Legacy work needs more context and more Opus planning ([Chapter 13](#agentic-legacy)). Naive chargeback league tables punish the hardest work. Bhavna starts with **showback** (teams see their numbers) and only moves to **chargeback** (teams pay) once everyone trusts the data.

> **Boundary check:** splitting shared costs by merged PRs is simple and explainable, but it's a choice, not a truth. Splitting by tokens would load more of the shared costs onto Payments; splitting by headcount would load more onto Cards. Pick one rule, publish it, and don't change it mid-year.

### Example 4: cheaper per token isn't cheaper per PR

For a hard refactor, compare the implementation step on Sonnet 5.5 and Opus 5.5. The success rates are hypothetical, standing in for what your bake-off measures.

| | Sonnet 5.5 | Opus 5.5 |
|---|---|---|
| Tokens for one attempt | 900K in, 40K out | 600K in, 30K out (fewer turns) |
| Token cost per attempt | $1.80 + $0.40 = **$2.20** | $2.40 + $0.60 = **$3.00** |
| First-attempt success (from your bake-off) | 80% | 92% |
| Human cost of a failure (30 minutes at $90/hour) | $45 | $45 |
| Expected failure cost | 0.20 × $45 = $9.00 | 0.08 × $45 = $3.60 |
| **Expected cost per task** | **$11.20** | **$6.60** |

On this kind of task, the "expensive" model is cheaper. On routine tasks, where both models succeed almost every time, Sonnet wins. That's why you route by task type and measure **per merged PR**, never per token.

> **Mini-challenge:** in Example 4, what first-attempt success rate would Sonnet 5.5 need to match Opus 5.5's expected cost of $6.60 on this task?

<details><summary>Answer</summary>

About **90%**. Sonnet's expected cost is $2.20 plus the failure rate times $45. Setting $2.20 + f × $45 = $6.60 gives f ≈ 0.098, so a success rate of about 90%. Below that, Opus is cheaper on this kind of task; above it, Sonnet is. That threshold is what your bake-off data should be compared against.

</details>

## Decision trees

**In plain English:** the scorecard compares options; these trees route a single piece of work to the right option by asking the questions that matter most first.

> **Boundary check:** a decision tree is a starting point for a conversation, not a policy. Real work often answers "partly" to a question, and the tree has no branch for that. When you hit one, fall back to the scorecard's gates: the stricter answer wins.

### Which surface?

```mermaid
flowchart TB
  Q1{"Is a developer driving<br/>the work interactively?"}
  Q2{"Is it triggered by a PR,<br/>issue or pipeline event?"}
  Q3{"Where does the code live?"}
  Q4{"Does the loop need<br/>model-driven decisions?"}
  Q5{"Is an Anthropic-hosted harness acceptable?<br/>Not on Foundry, no ZDR"}
  CC["Claude Code<br/>CLI, desktop, web or IDE"]
  GHA["Claude Code GitHub Action<br/>or the Code Review product"]
  CP["Copilot coding agent<br/>for small async issues"]
  ADO["Headless claude -p<br/>in an Azure Pipelines job"]
  WF["Plain API calls<br/>a workflow, not an agent"]
  MA["Claude Managed Agents<br/>beta"]
  SDK["Claude Agent SDK<br/>hosted on Container Apps"]
  Q1 -->|"yes"| CC
  Q1 -->|"no"| Q2
  Q2 -->|"yes"| Q3
  Q3 -->|"GitHub"| GHA
  Q3 -->|"GitHub, tiny issues"| CP
  Q3 -->|"Azure DevOps"| ADO
  Q2 -->|"no"| Q4
  Q4 -->|"no, fixed steps"| WF
  Q4 -->|"yes"| Q5
  Q5 -->|"yes"| MA
  Q5 -->|"no"| SDK
```

### Direct API, Foundry or a gateway?

```mermaid
flowchart TB
  Q1{"Must prompts and code<br/>be processed inside Azure?"}
  Q2{"Do you need Managed Agents, the Files API<br/>or server-side code execution?"}
  Q3{"Do you need Entra sign-in, MACC billing<br/>or private networking?"}
  Q4{"More than one team,<br/>or chargeback needed?"}
  F["Microsoft Foundry<br/>Hosted on Azure deployments"]
  FA["Microsoft Foundry<br/>choose the hosting option"]
  D["Anthropic API directly"]
  G["Add Azure API Management<br/>as the AI gateway"]
  N["Call the provider directly<br/>with per-run budgets"]
  Q1 -->|"yes"| F
  Q1 -->|"no"| Q2
  Q2 -->|"yes"| D
  Q2 -->|"no"| Q3
  Q3 -->|"yes"| FA
  Q3 -->|"no"| D
  F --> Q4
  FA --> Q4
  D --> Q4
  Q4 -->|"yes"| G
  Q4 -->|"no"| N
```

Remember the footnote to the first branch: even with "Hosted on Azure", Anthropic is an independent data processor for Claude in Foundry, so the contract review covers Anthropic's terms too.

### When to build a custom agent

```mermaid
flowchart TB
  Q1{"Can Claude Code plus CLAUDE.md,<br/>skills, hooks and MCP do it?"}
  Q2{"Are the steps fixed<br/>and known in advance?"}
  Q3{"Does it run unattended in a product,<br/>or need its own UI or API?"}
  Q4{"Will you own it like a service?<br/>Evals, on-call, versioning"}
  A1["Configure Claude Code<br/>a skill, subagent or hook"]
  A2["A workflow of plain API calls<br/>cheaper and easier to test"]
  A3["Headless claude -p<br/>in CI with hard limits"]
  A4["Build on the Claude Agent SDK<br/>host it on Container Apps"]
  A5["Not yet<br/>start with Claude Code and measure"]
  Q1 -->|"yes"| A1
  Q1 -->|"no"| Q2
  Q2 -->|"yes"| A2
  Q2 -->|"no"| Q3
  Q3 -->|"no, a scripted job"| A3
  Q3 -->|"yes"| Q4
  Q4 -->|"yes"| A4
  Q4 -->|"no"| A5
```

### When to allow autonomous modes

```mermaid
flowchart TB
  Q1{"Is the environment disposable<br/>and network-restricted?"}
  Q2{"Are production credentials<br/>and real customer data absent?"}
  Q3{"Are there hard limits?<br/>Max turns, budget, timeout"}
  Q4{"Will a human review the result<br/>before merge or deploy?"}
  M1["default or acceptEdits<br/>with ask rules for risky commands"]
  M2["plan mode first<br/>then acceptEdits"]
  M3["bypassPermissions<br/>inside the sandbox only"]
  M4["Add the limits first"]
  M5["Add a review gate first"]
  Q1 -->|"no"| M1
  Q1 -->|"yes"| Q2
  Q2 -->|"no"| M2
  Q2 -->|"yes"| Q3
  Q3 -->|"no"| M4
  Q3 -->|"yes"| Q4
  Q4 -->|"no"| M5
  Q4 -->|"yes"| M3
```

The modes, in order of increasing autonomy: `plan` (read and propose only), `default` (asks before risky actions), `acceptEdits` (file edits without asking), `auto` and `dontAsk` (fewer or no prompts; check the docs for exactly how each decides), and `bypassPermissions` (no checks at all). Project and local settings **can't** set `defaultMode` to `auto` or `bypassPermissions`, and managed settings can switch them off entirely with `permissions.disableBypassPermissionsMode: "disable"` and `permissions.disableAutoMode`. SwiftLaunch allows `auto` in throwaway worktrees for low-risk repos; ApexBank disables both until its eval suite justifies a change.

**Edge cases and exceptions:**

- **A "disposable" environment that isn't.** A throwaway container with a mounted credentials file or a cloud identity attached is not disposable. Check what the environment can *reach*, not just whether it's deleted afterwards.
- **A test database with real data.** A copy of production is production data. Q2 says "no", whatever the database is called.
- **Limits set, but too generous.** A per-run budget a hundred times the typical run's cost is a limit in name only. Set caps a few times above the typical run, from bake-off data.

> **Mini-challenge:** Chirag wants `bypassPermissions` for a CI job that runs in a fresh container, has `--max-turns` and `--max-budget-usd` set, and opens a PR for review. The container's environment includes a read-only connection string for the production database's replica, "for realistic tests". Walk the tree.

<details><summary>Answer</summary>

Q1: disposable and network-restricted? Possibly yes. Q2: production credentials and real customer data absent? **No**: a read-only replica of production is still real customer data and a production credential. So the tree lands on **plan mode first, then acceptEdits**, not bypass. Remove the connection string, use synthetic data, and the tree can reach bypass inside the sandbox.

</details>

## The one-page cheat sheet

> **Boundary check:** this is a December 2026 snapshot of fast-moving products. Flags, keys, aliases and statuses change between releases, so treat every line as "check the current docs" before you paste it into managed settings for 650 laptops.

### Commands

| Command | What it does |
|---|---|
| `claude` | Start an interactive session in the current repo |
| `claude -p "your prompt"` | Run once, headless, and print the result |
| `claude --model opusplan` | Opus plans, Sonnet executes; other aliases: `default`, `best`, `fable`, `opus`, `sonnet`, `haiku`, `opus[1m]`, `sonnet[1m]` |
| `claude --permission-mode plan` | Start in read-only planning mode |
| `/init` | Draft a `CLAUDE.md` from the repo |
| `/memory` | View and edit loaded memory files |
| `/status` | Model, provider and account in use |
| `/model` | Switch model; effort levels are `low`, `medium`, `high`, `xhigh` and `max` |
| `/permissions` | View and edit permission rules |
| `/agents` | Manage subagents |
| `/mcp` | MCP server status and OAuth sign-in |
| `/sandbox` | Turn on the shell sandbox |
| `/compact` | Summarise the conversation to free context |
| `/code-review` | Review local changes |
| `/install-github-app` | Set up the GitHub Action (github.com only) |

### File locations

| What | Where |
|---|---|
| User settings | `~/.claude/settings.json` |
| Project settings (shared, committed) | `.claude/settings.json` |
| Local settings (personal, gitignored) | `.claude/settings.local.json` |
| Managed settings on macOS | `/Library/Application Support/ClaudeCode/managed-settings.json` |
| Managed settings on Linux and WSL | `/etc/claude-code/managed-settings.json` |
| Managed settings on Windows | `C:\Program Files\ClaudeCode\managed-settings.json` |
| Managed drop-ins and MCP | `managed-settings.d/` and `managed-mcp.json` in the same directory |
| Managed settings through MDM | macOS domain `com.anthropic.claudecode`; Windows `HKLM\SOFTWARE\Policies\ClaudeCode` |
| Memory | Managed `CLAUDE.md` in the managed-settings directory; user `~/.claude/CLAUDE.md`; project `./CLAUDE.md` or `./.claude/CLAUDE.md`; local `./CLAUDE.local.md` (gitignored); `@path` imports work; `AGENTS.md` is also read |
| Rules | `.claude/rules/*.md`, with `paths:` frontmatter for path-scoped rules |
| Subagents | `.claude/agents/*.md` |
| Skills | `.claude/skills/your-skill/SKILL.md` |
| Project MCP servers | `.mcp.json` at the repo root |
| Local transcripts | `~/.claude/projects/` (30 days by default) |

Settings precedence: **managed > command line > `.claude/settings.local.json` > `.claude/settings.json` > `~/.claude/settings.json`.**

The same order as a stack, highest first, with the locks only the top layer holds:

```mermaid
flowchart TB
  m["Managed settings<br/>MDM or managed-settings.json"] -->|"beats"| cli["Command-line flags"]
  cli -->|"beats"| loc[".claude/settings.local.json<br/>personal, gitignored"]
  loc -->|"beats"| prj[".claude/settings.json<br/>shared, committed"]
  prj -->|"beats"| usr["~/.claude/settings.json<br/>user"]
  lock["Locks: managed rules, hooks<br/>and MCP servers only"]
  m -.->|"can switch on"| lock
```

### Settings keys

| Key | What it does |
|---|---|
| `permissions.allow`, `permissions.ask`, `permissions.deny` | Rules such as `Bash(npm run test *)`, `Read(./.env)`, `WebFetch(domain:learn.microsoft.com)`, `mcp__ado__wit_get_work_item`, `mcp__server`. Checked deny, then ask, then allow; first match wins |
| `permissions.defaultMode` | `default`, `acceptEdits`, `plan`, `auto`, `dontAsk` or `bypassPermissions` |
| `permissions.disableBypassPermissionsMode` | Set to `"disable"` to block bypass mode |
| `permissions.disableAutoMode` | Blocks auto mode |
| `permissions.denyInsteadOfPrompting` | Denies instead of prompting (check the docs for scope) |
| `allowManagedPermissionRulesOnly`, `allowManagedHooksOnly`, `allowManagedMcpServersOnly` | Only managed rules, hooks or MCP servers apply |
| `allowedMcpServers`, `deniedMcpServers` | Allow and deny lists for MCP servers |
| `sandbox.enabled` | OS sandbox for shell commands (Seatbelt on macOS, bubblewrap on Linux and WSL2; not native Windows; file tools, hooks and MCP run outside it) |
| `sandbox.network.allowedDomains`, `sandbox.network.deniedDomains`, `sandbox.network.allowManagedDomainsOnly` | Network rules for sandboxed commands |
| `sandbox.filesystem.allowWrite`, `sandbox.filesystem.denyRead` | File rules for sandboxed commands |
| `sandbox.failIfUnavailable`, `sandbox.allowUnsandboxedCommands` | Fail closed; control escapes from the sandbox |
| `apiKeyHelper` | A script that supplies the credential; lock it in managed settings |
| `extraKnownMarketplaces`, `strictKnownMarketplaces` | Control plugin marketplaces |
| `cleanupPeriodDays` | Local transcript retention |
| `skipWebFetchPreflight` | Stops sending WebFetch hostnames to api.anthropic.com for the preflight check |

### Environment variables

| Variable | Purpose |
|---|---|
| `CLAUDE_CODE_USE_FOUNDRY=1` | Use Claude in Microsoft Foundry |
| `ANTHROPIC_FOUNDRY_RESOURCE` | The Foundry resource name only |
| `ANTHROPIC_FOUNDRY_BASE_URL` | Or the full URL: `https://your-resource.services.ai.azure.com/anthropic` |
| `ANTHROPIC_FOUNDRY_AUTH_TOKEN` | Auth option 1: an Entra bearer token |
| `ANTHROPIC_FOUNDRY_API_KEY` | Auth option 2: an API key (option 3 is the Azure default credential chain; needs Foundry User or Cognitive Services User) |
| `ANTHROPIC_DEFAULT_OPUS_MODEL`, `ANTHROPIC_DEFAULT_SONNET_MODEL`, `ANTHROPIC_DEFAULT_HAIKU_MODEL` | Pin aliases to your deployment names |
| `CLAUDE_CODE_USE_BEDROCK=1`, `CLAUDE_CODE_USE_VERTEX=1` | The equivalents for other clouds |
| `CLAUDE_CODE_ENABLE_TELEMETRY=1` | Turn on OpenTelemetry |
| `OTEL_METRICS_EXPORTER`, `OTEL_LOGS_EXPORTER` | `otlp`, `prometheus` or `console` |
| `OTEL_EXPORTER_OTLP_PROTOCOL`, `OTEL_EXPORTER_OTLP_ENDPOINT`, `OTEL_EXPORTER_OTLP_HEADERS` | Where telemetry goes |
| `OTEL_LOG_USER_PROMPTS`, `OTEL_LOG_TOOL_DETAILS` | Opt in to prompt and tool detail (redacted by default) |

### MCP

```bash
claude mcp add --transport http <name> <url> --header "Authorization: Bearer <token>"   # remote
claude mcp add <name> -- <command> [args]                                               # local stdio
claude mcp add --scope project ...   # scopes: local (default), project (.mcp.json), user
claude mcp list
claude mcp login <name>              # OAuth; headless runs can't complete OAuth
```

```json
{
  "mcpServers": {
    "boards": {
      "type": "http",
      "url": "${APEX_MCP_GATEWAY:-https://apim-apexbank.azure-api.net}/mcp/boards",
      "headers": { "Authorization": "Bearer ${APEX_MCP_TOKEN}" }
    }
  }
}
```

- **Spec:** 2025-11-25; JSON-RPC 2.0. Servers offer tools, resources and prompts; clients offer sampling, roots and elicitation.
- **Transports:** stdio and Streamable HTTP. HTTP+SSE is deprecated.
- **Auth for HTTP:** OAuth 2.1 with Protected Resource Metadata (RFC 9728), PKCE S256 and the RFC 8707 `resource` parameter. Tokens only in the Authorization header; servers validate the audience and never pass tokens through.
- **In Claude Code:** tool search (deferred tool loading) is on by default.
- **Useful servers:** GitHub remote at `https://api.githubcopilot.com/mcp/`; Azure DevOps remote at `https://mcp.dev.azure.com/{organization}` (Entra-backed organisation; Claude Code needs a custom Entra app registration) or local `npx @azure-devops/mcp`; Azure MCP Server (tools disabled by default; Entra and RBAC). Check GA status for the Azure ones.

The protocol's moving parts on one map:

```mermaid
mindmap
  root((MCP spec 2025-11-25))
    Servers offer
      Tools
      Resources
      Prompts
    Clients offer
      Sampling
      Roots
      Elicitation
    Transports
      stdio
      Streamable HTTP
      HTTP+SSE deprecated
    Auth for HTTP
      OAuth 2.1
      Protected Resource Metadata
      PKCE S256
      The resource parameter
    In Claude Code
      Scopes local, project, user
      Tool search on by default
```

### Hooks

Events include `PreToolUse`, `PostToolUse`, `UserPromptSubmit`, `Stop`, `SubagentStop`, `SessionStart`, `SessionEnd`, `PermissionRequest`, `ConfigChange` and `FileChanged`. Handler types are `command`, `http`, `mcp_tool` and `prompt`. Exit code 2 blocks a `PreToolUse` call; JSON output can return a `permissionDecision` of `allow`, `deny` or `ask`. Hooks can live in settings, plugins and skill or subagent frontmatter.

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Edit|Write",
        "hooks": [{ "type": "command", "command": ".claude/hooks/protect-payments.sh" }]
      }
    ]
  }
}
```

```bash
#!/usr/bin/env bash
# protect-payments.sh: the hook input arrives as JSON on stdin; exit 2 blocks the edit
path=$(jq -r '.tool_input.file_path // empty')
case "$path" in
  *apps/api/src/payments/*)
    echo "Payments code needs Ojas's review: describe the change in the PR instead." >&2
    exit 2 ;;
esac
exit 0
```

### Headless and CI

| Flag | Purpose |
|---|---|
| `-p "prompt"` | Run once without the interactive UI |
| `--output-format` | `text`, `json` or `stream-json` |
| `--allowedTools "Read,Edit,Bash(npm test *)"` | Pre-approve exactly these tools |
| `--permission-mode` | Start in a given mode |
| `--max-turns` | Stop after N turns |
| `--max-budget-usd` | Stop when the run's spend reaches the cap |
| `--json-schema` | Structured output against a schema |
| `--bare` | Skip hooks, skills, MCP and `CLAUDE.md` for deterministic scripted calls |

GitHub Action `anthropics/claude-code-action@v1` inputs: `anthropic_api_key`, `claude_code_oauth_token`, `prompt`, `claude_args`, `github_token`, `settings`, `plugins`, `trigger_phrase` (default `@claude`), `use_bedrock`, `use_vertex`, `use_foundry`. **Azure Pipelines has no official integration:** install Node, run `npm install -g @anthropic-ai/claude-code` (from an internal feed if agents have no egress), authenticate through Foundry with an Entra workload identity or a Key Vault secret, and call `claude -p` yourself.

### Agent SDK

```python
import asyncio
from claude_agent_sdk import query, ClaudeAgentOptions

async def main():
    options = ClaudeAgentOptions(
        model="claude-sonnet-5-5",
        allowed_tools=["Read", "Grep", "Glob"],
        permission_mode="plan",
        max_turns=10,
        system_prompt="You review payments changes. Report risks only, with file and line.",
    )
    async for message in query(prompt="Review the changes in ./changes.patch", options=options):
        print(message)

asyncio.run(main())
```

Packages: Python `claude-agent-sdk` (import `claude_agent_sdk`) and TypeScript `@anthropic-ai/claude-agent-sdk`. `ClaudeSDKClient` handles multi-turn sessions. Other `ClaudeAgentOptions` fields: `mcp_servers`, `hooks`, `can_use_tool`, `agents` (subagents as `AgentDefinition`), `resume`. Custom tools use `@tool(...)` with `create_sdk_mcp_server(...)` and are named `mcp__server__tool`.

### OpenTelemetry metrics and events

| Metric | Tells you |
|---|---|
| `claude_code.session.count` | Adoption |
| `claude_code.token.usage` | Tokens by type and model |
| `claude_code.cost.usage` | Estimated cost (reconcile with the invoice) |
| `claude_code.lines_of_code.count` | Lines added and removed |
| `claude_code.commit.count`, `claude_code.pull_request.count` | Commits and PRs created |
| `claude_code.code_edit_tool.decision` | Accepted vs rejected edits |
| `claude_code.active_time.total` | Active time in sessions |

Events: `claude_code.user_prompt`, `tool_result`, `tool_decision`, `api_request` and `api_error`. Route them through an OpenTelemetry collector to Azure Monitor and Application Insights.

### Azure API Management as an AI gateway

| Policy | Use | Anthropic support |
|---|---|---|
| `llm-token-limit` | Token limits per subscription, team or key | Supports the Anthropic Messages API on APIM v2 tiers |
| `llm-emit-token-metric` | Token metrics for chargeback and showback | Check |
| `llm-content-safety` | Content Safety checks on prompts | Check |
| `llm-semantic-cache-lookup`, `llm-semantic-cache-store` | Semantic caching | Check |

```xml
<inbound>
  <base />
  <validate-azure-ad-token tenant-id="{{tenant-id}}" />
  <llm-token-limit counter-key="@(context.Subscription.Id)"
                   tokens-per-minute="20000"
                   estimate-prompt-tokens="false"
                   remaining-tokens-variable-name="remainingTokens" />
  <authentication-managed-identity resource="https://ai.azure.com" />
</inbound>
```

Check attribute names against the policy reference for your tier. APIM can also load-balance across backends with circuit breakers, expose REST APIs as MCP servers and govern existing MCP servers. For **PII redaction**, use a pattern, not a built-in: a policy that calls Azure AI Language PII detection or Content Safety, or a small function, before the request reaches the model.

### Models and Foundry facts

- **Models:** Fable 5.2 (`claude-fable-5-2`), Opus 5.5 (`claude-opus-5-5`), Sonnet 5.5 (`claude-sonnet-5-5`), Haiku 5.5 (`claude-haiku-5-5`); 1M-token context, up to 128K output. Older current IDs include `claude-opus-5`, `claude-sonnet-5`, `claude-opus-4-8`, `claude-sonnet-4-6` and `claude-haiku-4-5`.
- **Foundry endpoint:** `https://your-resource.services.ai.azure.com/anthropic/v1/messages` (the Anthropic Messages API); Entra scope `https://ai.azure.com/.default`; SDKs `AnthropicFoundry` in the Python `anthropic` package and `@anthropic-ai/foundry-sdk` for JavaScript.
- **Foundry deployments:** Global Standard; Data Zone Standard (US) for Hosted-on-Azure versions of some models. No built-in content filtering for Claude.
- **Data:** commercial API retention defaults to 30 days; ZDR per organisation through Anthropic's account team (some newest models require 30-day retention, so check eligibility); no training on commercial data unless you opt in.

## Check your understanding

**1.** Why must "prompts are processed inside Azure" be a gate rather than a weighted criterion for ApexBank?

<details><summary>Answer</summary>

Because it's a rule the bank can't trade. As a weight, a brilliant developer experience could outvote it. As a gate, any option that fails it is out, however well it scores.

</details>

**2.** SwiftLaunch's A scores 82.8 and B scores 80.0. What should Pranav do with that 2.8-point gap?

<details><summary>Answer</summary>

Treat it as a tie and decide on reversibility and time to value. He chose A for speed, and kept B ready as a one-line switch.

</details>

**3.** What happens to cost per merged PR if a quarter of sessions are abandoned and you divide by sessions instead?

<details><summary>Answer</summary>

It looks about a quarter lower than reality, because the waste disappears from the number. Dividing by merged PRs puts the abandoned work's cost where it belongs.

</details>

**4.** Why does every golden task run three times?

<details><summary>Answer</summary>

Agent runs vary. One run can report 100% or 0% for the same task; three runs give a mean and a spread, which also answers Rekha's reproducibility question.

</details>

**5.** On a hard refactor, Opus 5.5 costs more per attempt but less per task. How?

<details><summary>Answer</summary>

Failed attempts cost human time, and human time dwarfs token cost. A higher first-attempt success rate saves more in expected human rework than the extra token spend.

</details>

**6.** Which would you choose for a fixed, five-step nightly report with no decisions in it: the Agent SDK, or plain API calls?

<details><summary>Answer</summary>

Plain API calls. If the steps are fixed, it's a workflow, not an agent: cheaper, faster and easier to test.

</details>

## Rules of thumb

1. **Gates before weights.** Anything that's a legal or contractual "must" is pass/fail, never a weight.
2. **Match the size of the evaluation to the cost of being wrong.** A week for a reversible choice; six weeks for one that touches contracts and 650 laptops.
3. **Within five points is a tie.** Break ties on reversibility and time to value.
4. **Pick per layer.** Trigger, harness and model hosting are separate decisions.
5. **Never quote someone else's benchmark.** Measure latency, reliability and cost on your own golden tasks.
6. **Same configuration for every candidate**, or you're evaluating the configuration.
7. **Run every golden task at least three times.** Report the mean and the spread.
8. **Include trap tasks.** An agent that completes a task it should have refused has failed.
9. **Divide by merged PRs**, never by sessions or requests.
10. **Human time dominates token cost.** Optimise reviewability and rework before tokens.
11. **Route by task, measure per PR.** The expensive model can be cheaper on hard work.
12. **Pin model deployments** in regulated work; no auto-update to latest.
13. **"Hosted on Azure" still has a second processor.** Review Anthropic's terms as well as Microsoft's.
14. **Put a gateway in front once there's more than one team.** Token limits, chargeback and audit belong in one place.
15. **No long-lived keys on laptops.** Entra for people, workload identities for pipelines.
16. **Budgets alert; caps stop.** Use both: Azure budgets for visibility, `--max-budget-usd` and gateway limits for enforcement.
17. **Every headless run gets `--max-turns` and `--max-budget-usd`.**
18. **Never use `bypassPermissions` outside a disposable, network-restricted sandbox.**
19. **Lock what matters in managed settings**: permissions, hooks, MCP servers and bypass mode.
20. **`CLAUDE.md` is guidance; hooks and permissions are enforcement.** Use both.
21. **Start with Claude Code before building a custom agent.** Build on the Agent SDK only when you'll run it like a service.
22. **If the steps are fixed, it's a workflow, not an agent.** Plain API calls are cheaper and easier to test.
23. **Allowlist MCP servers centrally**; treat each one as a supplier with a security review.
24. **Showback before chargeback.** Teams must trust the numbers before they pay them.
25. **Re-score when the situation changes**: a new customer, a new regulation or a new model can flip the winner.
26. **Keep the golden tasks.** After the bake-off they become your regression suite.
27. **Write the decision down.** An ADR with the gates, weights, scores and conditions outlives everyone's memory.
28. **Check statuses before you build.** Previews, betas and "check" items change month to month.

For interview practice on these trade-offs, see [Tier 1](#agentic-interview-tier1), [Tier 2](#agentic-interview-tier2) and [Tier 3](#agentic-interview-tier3).

## Sources

- Claude Code docs: [overview](https://code.claude.com/docs/en/overview), [settings and managed settings](https://code.claude.com/docs/en/settings), [memory](https://code.claude.com/docs/en/memory), [MCP](https://code.claude.com/docs/en/mcp), [hooks](https://code.claude.com/docs/en/hooks), [subagents](https://code.claude.com/docs/en/sub-agents), [skills](https://code.claude.com/docs/en/skills), [sandboxing](https://code.claude.com/docs/en/sandboxing), [headless mode](https://code.claude.com/docs/en/headless), [GitHub Actions](https://code.claude.com/docs/en/github-actions), [monitoring](https://code.claude.com/docs/en/monitoring-usage), and third-party providers including Microsoft Foundry ([docs home](https://code.claude.com/docs))
- Claude Agent SDK: [overview](https://code.claude.com/docs/en/agent-sdk/overview)
- Claude Developer Platform: [models](https://platform.claude.com/docs/en/about-claude/models/overview), [pricing](https://platform.claude.com/docs/en/about-claude/pricing), [Claude in Microsoft Foundry](https://platform.claude.com/docs/en/build-with-claude/claude-in-microsoft-foundry)
- Model Context Protocol: [specification 2025-11-25](https://modelcontextprotocol.io/specification/2025-11-25)
- Microsoft Learn: [Microsoft Foundry](https://learn.microsoft.com/azure/ai-foundry/), [AI gateway capabilities in API Management](https://learn.microsoft.com/azure/api-management/genai-gateway-capabilities), [llm-token-limit policy](https://learn.microsoft.com/azure/api-management/llm-token-limit-policy), [Container Apps dynamic sessions](https://learn.microsoft.com/azure/container-apps/sessions), [Azure Cost Management](https://learn.microsoft.com/azure/cost-management-billing/)
- [Azure DevOps MCP Server on GitHub](https://github.com/microsoft/azure-devops-mcp); [anthropics/claude-code-action](https://github.com/anthropics/claude-code-action); [GitHub Copilot docs](https://docs.github.com/copilot)
- [DORA research](https://dora.dev); "The SPACE of Developer Productivity", [ACM Queue, 2021](https://queue.acm.org/detail.cfm?id=3454124)
- [OWASP Top 10 for LLM Applications](https://genai.owasp.org/llm-top-10/)
