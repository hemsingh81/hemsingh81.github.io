---
title: The agentic stack evaluation matrix and cheat sheet
track: Agentic SDLC
date: 2026-12-01
summary: The agentic stack evaluation matrix for Claude and Azure: every option side by side, a weighted scorecard with worked SwiftLaunch and ApexBank results, a bake-off plan, cost-per-PR formulas, decision trees and a one-page cheat sheet.
---

Four people sit at one table, and each has a favourite tool. Ask them why, and you hear four good stories. Nobody has written down a single reason. Here you find what the table needs: a scorecard, a fair test, the real cost of finished work, and a cheat sheet to keep open.

## Learning objectives

After reading this page, you'll be able to:

- Use hard gates before weighted scores.
- Run a fair bake-off with your own tasks.
- Work out cost per merged PR.
- Choose a tool or setup with the decision trees.

## In short

Choosing tools for agentic work (an "agentic stack") is two decisions, not one:

- **Which harness runs the agent loop?** A harness is the program that runs the agent. Choose Claude Code, the Agent SDK, a GitHub-hosted agent or Managed Agents.
- **Where does the model run?** Choose the Anthropic API or Claude in Microsoft Foundry. You can also put Azure API Management in front.

This page gives you:

- all the options side by side;
- a **weighted scorecard**, with hard gates (must-pass rules) and a 1–5 scoring guide;
- worked examples for **SwiftLaunch** (6 engineers, one week to decide) and **ApexBank** (about 650 engineers, a six-week bake-off);
- a plan for a bake-off (a fair trial of each option);
- **cost-per-merged-PR** formulas, four decision trees and a one-page cheat sheet.

Chapter 2 tells the story behind these numbers: [Choosing and evaluating your Claude and Azure stack](#agentic-stack).

It is the same Monday, and there are two whiteboards.

- Above the print shop, Vikram has drawn three columns. He wrote "FRIDAY" in red at the top.
- Twelve floors up at ApexBank, Manoj's whiteboard has six gates on the left side. Shweta has already signed two of them. There is also a six-week Gantt chart (a schedule drawn as bars) that nobody may erase.

The models and tools are the same. The two questions are very different. This page holds the methods both of them used.

> **Aha!** On Monday Vikram texted you: "I need to choose something by Friday." Manoj booked six weeks. Both were right. **The size of the test should match the cost of a wrong choice.** For SwiftLaunch, changing later means changing one environment variable (a setting on the machine). For ApexBank, it means a new security review, a new contract review and changes on 650 laptops.

## The options at a glance

Read the last column first. It removes options faster than the others. For example, a team on Azure Repos can cross out the GitHub Action after one line.

| Option | What it is | Best for | Not for |
|---|---|---|---|
| **Claude Code (CLI, desktop, web, IDE) + MCP** | Anthropic's coding agent. It reads the repo, edits, runs commands and uses MCP tools. It follows `CLAUDE.md`, settings, skills, subagents and hooks. | Daily coding by developers with the agent. The default for both tracks. | Product features that run with no person, or users who are not developers. Anything that needs its own screen. |
| **Claude Agent SDK (custom agents)** | Claude Code's loop, tools, hooks, subagents, MCP and permissions, as a Python or TypeScript library that you run | Agents inside your own systems: the on-call alert agent, a Planner → Coder → Reviewer flow, a large code migration | Jobs that Claude Code plus settings can already do. Fixed-step jobs that simple API calls do more cheaply. |
| **Claude in Microsoft Foundry** | Claude models served by Foundry: "Hosted on Azure" or "Hosted on Anthropic infrastructure". Entra sign-in. Billed in Claude Consumption Units. Counts towards MACC. | Keeping data inside Azure, Entra sign-in, Azure billing and private networking | Designs on Azure-hosted deployments that need the Files API, code execution, API Agent Skills or programmatic tool calling. Designs that need Managed Agents. |
| **Anthropic API directly (optionally behind APIM)** | Claude served by Anthropic. You can put Azure API Management in front to add identity, token limits and logs. | The fastest start. Every Claude Platform feature. Fable 5.2 without preview limits. | Rules that say prompts must stay inside Azure. Build servers with no internet access. |
| **Claude Code GitHub Action and Code Review** | `anthropics/claude-code-action@v1` runs Claude Code in GitHub Actions when someone writes `@claude` or an event happens. **Code Review** is Anthropic's managed PR review product (Team and Enterprise plans, on GitHub). | PR review, turning issues into PRs, and fixing CI for repos on GitHub | Azure DevOps repos (no official integration: run `claude -p` in a pipeline yourself). Code Review is not offered to zero-data-retention (ZDR) or HIPAA organisations. |
| **GitHub Copilot coding agent with Claude models** | GitHub's background agent. You give it an issue, it works on GitHub's side and opens a PR. You can select Claude models after admins turn on the model rules. | Small, clear issues in GitHub repos, for teams that already use Copilot | Companies on Azure Repos. Teams whose controls are in Claude Code settings, hooks and skills. Strict "stays in Azure" rules (check GitHub's current data terms). |
| **Claude Managed Agents (beta)** | Anthropic runs the agent harness for you, with a sandbox (closed test box) that they manage or you host | Teams that want an agent service without running servers for agents | Foundry users (not supported there). Organisations that need ZDR (not eligible unless you host it). ApexBank's default. |

These options do not all compete with each other. They sit in **three layers**, and you choose one or more in each layer:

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
| Claude Code + MCP | Main tool from day 1 | Main tool, with managed settings, through the gateway |
| Agent SDK | Later, for one or two automatic jobs | Planner → Coder → Reviewer, on-call agent, understanding old code |
| Foundry | The way out if a customer says data must be processed only in Azure | The model layer: "Hosted on Azure" deployments only |
| Anthropic API direct | The model layer today | Fails the "stays in Azure" gate |
| GitHub Action / Code Review | Claude review on every PR | Does not work with Azure Repos. Use headless `claude -p` in Azure Pipelines. |
| Copilot coding agent | An optional extra for very small issues | Only for the few repos on GitHub, if the rules allow |
| Managed Agents | Worth a look for jobs that run on a schedule | Not the default: no Foundry, no ZDR unless you host it |

**In plain English:** you make two choices. One is the program that runs the agent and works with your code. The other is the company and the place where the model itself runs. Most options in the first table answer only one of these questions.

**The everyday comparison:** a restaurant.

- The harness is the kitchen: its layout, its rules, the way the cooks work.
- The model host is the company that delivers the food supplies.
- You can change supplier and keep the same kitchen. But if you change the kitchen, every cook needs training again.

But some dishes work with only one supplier. For example, Azure-hosted deployments don't offer the Files API or Managed Agents. So a new supplier can remove a dish from the menu.

**A worked example.** Here are three real jobs on the three layers:

| Job | Who starts it | Harness | Model served by |
|---|---|---|---|
| Vivek adds retry handling to the webhook | A developer | Claude Code in his terminal | Anthropic API |
| Every SwiftLaunch PR gets a first review | A PR event | Claude Code GitHub Action | Anthropic API |
| ApexBank's on-call agent checks a 3 a.m. alert | An alert | Agent SDK on Container Apps | Foundry, behind APIM |

SwiftLaunch's first two jobs use the same model host but different harnesses. The same `CLAUDE.md` works for both.

> **Check the limits:** the table is from December 2026. Beta products become final, Foundry gets new features and data terms change. So check every "Not for" cell again before you depend on it. The table lists only options built around Claude. It does not cover every agent product you can buy.

**Special cases and exceptions:**

- **Two harnesses, two sets of rules.** If you run Claude Code and the Copilot coding agent together, instructions and limits live in two places. Decide which one is the main source. Give the other one only small, low-risk issues.
- **Managed Agents with a sandbox you host.** The ZDR answer changes when you host the sandbox. Read the current terms for your exact setup, not only the short table entry.
- **A few GitHub repos in an Azure DevOps company.** ApexBank has some. You can choose a tool for each repo. But keep one model layer (Foundry behind APIM), so audit and team billing still work.

> **Mini-challenge:** ApexBank wants a nightly job on an Azure Repos repo. It finds flaky tests (tests that sometimes pass and sometimes fail). Then it opens a draft PR that sets them aside. Which harness and which model layer?

<details><summary>Answer</summary>

Use headless `claude -p` in an Azure Pipelines job (or the Agent SDK if the logic grows). Call Foundry through APIM. Do not use the GitHub Action, because the code is in Azure Repos. Do not use Managed Agents, because Foundry does not offer it and the bank's gates require processing inside Azure.

</details>

## The evaluation scorecard

Now you score your short list. A **gate** is a pass or fail rule, and a **weight** says how much a criterion matters.

**Think of it like this:** when you rent a flat, a broken lock rules it out at once. Only the flats that pass do you compare for size and light.

> [!IMPORTANT]
> Don't turn a legal or contract rule into a weight. If an option fails it, the option is out.

A good scorecard works in two steps:

1. **Hard gates** first: pass or fail rules. An option that fails any gate is out, even with a high score.
2. **Weighted criteria** next: give a 1–5 score for each criterion (point you judge). Multiply by a weight that shows **your** situation.

**In plain English:** first remove anything that breaks a rule you can't change. Then score what is left on the things you can trade. Give more weight to what matters more to you.

**The everyday comparison:** buying a house.

- "Inside the school area" and "a home loan we can get" are gates. A beautiful house that fails them is not an option.
- Garden size, travel time and kitchen are weights. You may accept a smaller garden for a shorter trip to work.

One difference: house buyers rarely write their weights before they visit houses. You must. If you don't, the scorecard slowly moves towards the option someone already liked.

Here is the whole method in one picture:

```mermaid
flowchart LR
  opts["Every possible option"] --> g{"Step 1<br/>any hard gate failed?"}
  g -->|"yes"| out["Removed<br/>with a written reason"]
  g -->|"no"| sc["Step 2<br/>score 1 to 5 per criterion"]
  sc --> w["Multiply by your weights<br/>add up, divide by 5"]
  w --> tie{"Top two within<br/>about 5 points?"}
  tie -->|"no"| adr["Decide and<br/>record an ADR"]
  tie -->|"yes"| tb["Break the tie on<br/>ease of undoing and time to value"]
  tb --> adr
```

### Pass 1: hard gates

| Gate | SwiftLaunch | ApexBank |
|---|---|---|
| G1 | You can set a spend limit below the fixed monthly AI budget | Prompts, code and outputs are processed inside Azure |
| G2 | Works with GitHub, GitHub Actions and the TypeScript code | People sign in with Entra ID. Pipelines and agents use workload identities (identities for services). |
| G3 | No long-life secrets saved in the repo | Private networking. Works when build servers have no internet access. |
| G4 | | Billed through Azure and counts towards the MACC |
| G5 | | Every model and tool call is recorded with an identity, and the records are kept |
| G6 | | Contract review finished: **Anthropic's Commercial Terms and DPA (data processing agreement) as well as Microsoft's**, because Anthropic is an independent data processor for Claude in Foundry |

> **Watch out!** Don't turn gates into weights. "Data stays in Azure" may be a legal rule. If you give it a weight of 15, a very nice developer experience can then beat the law. A gate is yes or no. Weights are for things you are really willing to trade.

**Special cases and exceptions:**

- **"Partial" on a gate.** A gate is pass or fail. Treat Partial as fail. But you may write down a backup control and the person who owns it. Then it is a pass with a condition.
- **"Pending" on a gate.** An unfinished contract review means the option is not final yet. It is not removed. Score it, but don't decide on it.
- **Every option fails a gate.** Either the gate is stricter than the real rule (ask the person who owns it), or no product fits yet. Then the honest answer is "wait" or "build".

> **Mini-challenge:** in ApexBank's gate table, option Q gets "Partial" on G2. Suppose it passed every other gate. Should the Partial alone remove it?

<details><summary>Answer</summary>

Only if nobody can name a backup control. People sign in through APIM with Entra, but the server behind it stores an API key for Anthropic. Shweta could accept that with conditions:

- the key is in Key Vault;
- the key is changed regularly;
- only the gateway's managed identity can reach it.

Then Q passes G2 with a condition. But Q fails G1, G3 and G4 anyway. So for ApexBank the question does not change the result.

</details>

### Pass 2: the twelve criteria

The weights add up to 100 for each track. Compare the last two columns. For example, developer experience is worth 20 points at SwiftLaunch and 8 at ApexBank. For audit, it's 4 against 12.

| # | Criterion | What it means | How to measure it (never quote someone else's test results) | SwiftLaunch weight | ApexBank weight |
|---|---|---|---|---|---|
| 1 | **Latency** | How long developers wait, from the first word to the finished task | Time to first token and total task time, p50 and p95 (the middle value, and the value 95% are faster than), on your golden tasks. Use gateway logs or headless JSON output. | 8 | 4 |
| 2 | **Context-window handling** | Quality on big repos and long sessions: loading rules, staying on topic, shortening old context | Success rate on golden tasks in your largest repos. Compare quality late and early in a long session. | 8 | 8 |
| 3 | **Tool-use reliability** | Correct tool calls, recovery from errors, steady results | Golden-task pass rate, tool error rate, how much three runs of each task differ | 12 | 8 |
| 4 | **Security and data handling** | How long data is kept, training terms, ZDR eligibility, content filters | Review the contract and DPA. Check retention settings. Check ZDR for the models you need. | 6 | 12 |
| 5 | **Data residency** | Where prompts and outputs are processed | Hosting option and deployment type for each model, confirmed in writing | 2 | 10 |
| 6 | **Identity (Entra)** | How people and services prove who they are | Try to make a call without Entra. Count long-life keys. | 2 | 10 |
| 7 | **Network isolation** | Private Endpoints, no public access, no outgoing internet | Run a task from a build server with no internet access | 2 | 10 |
| 8 | **Governance and audit** | Rules that are forced, records per person, approval records | Pick a random call from last week. Time how long it takes to answer "who ran what, with which tools?" | 4 | 12 |
| 9 | **Cost per merged PR** | All AI spend divided by the PRs that were really merged | From your bake-off trial, using the formulas below | 18 | 8 |
| 10 | **Developer experience** | Setup time, fit with editor and terminal, annoyances | Time until a new user makes a first useful PR. Weekly active use. A short survey. | 20 | 8 |
| 11 | **Ecosystem and MCP support** | Remote and local MCP, OAuth, skills, hooks, plugins, integrations | Connect every MCP server you need. List what is missing. | 10 | 5 |
| 12 | **Vendor and lock-in risk** | How hard it is to leave the supplier | A practice exit: change one team's provider for one day and count what breaks | 8 | 5 |
| | **Total** | | | **100** | **100** |

### The 1–5 rubric

Give 2 or 4 when an option is between two descriptions. For example, an option has single sign-on for people, and its services still use keys. That's a 3 on identity. If the pipelines already have workload identities and one old key is left, it's a 4.

| Criterion | 1 looks like | 3 looks like | 5 looks like |
|---|---|---|---|
| Latency | Developers switch to other work while they wait for small edits | They wait on big tasks, but the daily edit cycle stays smooth | Small edits feel instant. p95 meets your agreed target. |
| Context handling | Gets lost in large repos. Can't load project rules. | Good in one repo. Struggles across repos or in long sessions. | Layered rules, subagents and search keep context small. Quality stays good late in sessions. |
| Tool-use reliability | Broken calls, endless loops, ignored errors | Finishes most golden tasks, with some retries | High pass rate, few tool errors, small difference between runs |
| Security and data handling | Retention and training terms unclear. No way to get ZDR. | Clear terms. Default retention. ZDR possible after review. | Clear contract. Data inside your boundary. ZDR or similar for your models. Content filters in place. |
| Data residency | Processing place unknown | You can choose a region for some models | Processing fixed to the required country or area for every model you need |
| Identity | Shared API keys | Single sign-on for people, keys for services | Entra ID for people, workload identities for pipelines and agents, no long-life keys |
| Network isolation | Public internet only | Outgoing traffic goes through a proxy with an allowed list | Private Endpoints, public access off, works with no outgoing internet |
| Governance and audit | No central rules or logs | Usage logs and some central settings | Forced managed settings. Every call logged with identity, kept and searchable. Approvals recorded. |
| Cost per merged PR | You can't predict it or see who spent it | You see it monthly and can roughly say who spent it | Measured per merged PR, within target, with limits you can force per team |
| Developer experience | Developers avoid it. Setup takes days. | Useful, but with some problems | Developers choose it without being asked. Setup takes under an hour. |
| Ecosystem and MCP | You can't add tools | Some MCP or plugin support | Full MCP (remote, local, OAuth), skills, hooks, plugins, your systems connected |
| Vendor and lock-in risk | Private formats, no exit plan | Some files can move to another tool | Open standards, plain text settings, you can change model provider, exit plan tested |

**Weighted total (out of 100) = the sum of (weight × score) ÷ 5.** An option scoring 5 everywhere gets 100.

> **Check the limits:** a scorecard lets people see your judgement. It does not make it a fact. A 1–5 score hides a lot: "4 on cost" can hide a cost per PR that is two times higher or lower. Keep the raw measurements next to each score. Agree the weights *before* anyone sees the scores. If not, the weights will move towards the favourite.

### Worked scorecard: SwiftLaunch

Vikram compared three options in one week. Ritu ran the golden tasks. Look at the row for developer experience: one point there is worth more than a point anywhere else.

- **A**: Claude Code, with the Anthropic API directly
- **B**: Claude Code, through Claude in Microsoft Foundry
- **C**: the GitHub Copilot coding agent with Claude models

All three passed SwiftLaunch's gates.

> **Watch out!** These scores are the judgement of people in this story after their own bake-off. They are not public test results. The speed, reliability and cost scores came from SwiftLaunch's own 20 golden tasks. Your code will give different numbers, so score again with your own results.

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

This is how A's total works: (8×4 + 8×5 + 12×4 + 6×3 + 2×2 + 2×2 + 2×1 + 4×3 + 18×4 + 20×5 + 10×5 + 8×4) ÷ 5 = 414 ÷ 5 = **82.8**.

**The reasons, in Vikram's words:**

- **A and B are a tie.** 2.8 points out of 100 is smaller than the error in anyone's judgement. Both use the same Claude Code harness with the same `CLAUDE.md`, skills and hooks. So daily work is the same.
- **A wins on time to value.** You need no Azure Marketplace subscription, no model deployments and no role setup. You also get every Claude Platform feature on day 1 (Code Review, Managed Agents, the newest models).
- **B wins on everything a future large customer will ask about:** Entra sign-in, processing in Azure, private networking. So we don't throw B away. Ritu writes the Foundry environment variables into the guide for new staff. Then changing is a one-line change.
- **C scored lowest on context and governance.** SwiftLaunch's rules are in Claude Code files (`CLAUDE.md`, settings, hooks, skills). The Copilot coding agent has its own way to give instructions and settings (check GitHub's docs). So the team would keep two sets. It stays an option for very small issues.
- **Decision: use A now, keep B ready.** We recorded it as a one-page ADR (Architecture Decision Record).

> **Aha!** When two totals are within about five points, the scorecard tells you something important: **with your weights, the options are equal.** Do not use a decimal to break the tie. Use **how easy it is to undo** and **how fast you get value**.

**Testing how much the weights matter.** Weights show a situation, and situations change. Suppose SwiftLaunch gets its first large customer (Chapter 9). Vikram changes the weights:

| | Security | Residency | Identity | Network | Governance | Cost | Developer experience | Ecosystem | Lock-in |
|---|---|---|---|---|---|---|---|---|---|
| New weight | 10 | 6 | 6 | 6 | 6 | 14 | 12 | 6 | 6 |

Latency, context and tool use stay at 8, 8 and 12. The scores are the same, but with new weights **A drops to 73.6 and B rises to 81.6.** The winner changes. Score again whenever your gates or customers change.

> **Mini-challenge:** use SwiftLaunch's first weights. How much would A's developer experience score have to drop before B wins?

<details><summary>Answer</summary>

A is ahead by 2.8 points. That is 14 weighted points before you divide by 5. Developer experience has weight 20.

So each point A loses there costs 20 weighted points, or 4.0 on the total. If the score drops from 5 to 4, A gets 78.8 and B has 80.0. One point on one criterion changes the winner.

That is why a gap under five points is a tie.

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

Only **P** passes all gates. Manoj still scored all four. The board wanted to see that the gates did not hide a much better option.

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

For each option, average the control scores (security, residency, identity, network and governance). Also average the developer scores (developer experience and ecosystem). Change the 1–5 scale to 0–1. Then the four options look like this:

```mermaid
quadrantChart
  title ApexBank options, averaged from the scorecard
  x-axis Weaker developer fit --> Stronger developer fit
  y-axis Weaker control --> Stronger control
  quadrant-1 Controlled and pleasant
  quadrant-2 Controlled but hard to use
  quadrant-3 Avoid
  quadrant-4 Pleasant but fails the bank
  P Foundry and APIM: [0.75, 0.95]
  Q Direct and APIM: [0.88, 0.45]
  R Copilot agent: [0.75, 0.30]
  S Managed Agents: [0.63, 0.25]
```

**The reasons, as Manoj showed them to Sandeep:**

- **P passes every gate and is best on every control criterion.** Prompts stay in Azure. Entra signs in people and pipelines. APIM gives token limits and team billing. Azure Monitor keeps the audit records. Spend counts towards the MACC.
- **P loses a point on ecosystem.** Azure-hosted deployments do not accept the Files API, code execution, API Agent Skills or programmatic tool calling. Managed Agents is not offered on Foundry. None of this stops Claude Code itself.
- **"Hosted on Azure" does not end the contract work.** Anthropic still runs the model and is an independent data processor. So Rekha and Shweta also approved Anthropic's terms.
- **Q is technically strong but fails the bank's gates.** It is the backup if a future need justifies an exception to the rules. An example is Fable 5.2 outside preview.
- **R and S** score lower on governance. Their controls are outside ApexBank's managed settings and gateway. S is also not ZDR-eligible unless you host it.
- **Rekha's conditions for approval:** fix model deployments to named versions (no automatic updates). Add them to the list of models. Run an eval suite on every model or settings change ([Chapter 12](#agentic-evals)).
- **Shweta's conditions:** access only through the gateway, managed settings with bypass mode off, and MCP servers allowed by a central list ([Chapter 9](#agentic-enterprise)).

> **Enterprise tip:** Show the scorecard **and** the gate table to all engineers. Some developers wanted option Q. They accept P much more easily when they see why Q failed. A gate that the CISO can name removed it, not someone's favourite supplier.

> **Mini-challenge:** ApexBank's P scored 4, not 5, on cost per merged PR. Seema says it should be 5 "because it's MACC-eligible". Is she right?

<details><summary>Answer</summary>

Not really.

- MACC changes **how** you pay. The money comes out of a promise the bank has already made. The deal may also be better.
- It does not change **how many tokens a merged PR needs**.

Cost per merged PR is about efficiency: tokens per task, stopped runs, rework and review time. Keep the billing benefits in the gate (G4) and in the business case. Score cost per merged PR on measured efficiency. If not, you count the same benefit twice.

</details>

> **Mini-challenge:** a board member asks a question. "What if developer experience had weight 16 instead of 8? And governance 4 instead of 12? Would Q have won?" Work it out.

<details><summary>Answer</summary>

No.

- P gains 32 weighted points on developer experience (8 × 4).
- P loses 40 on governance (8 × 5).
- So P drops from 450 to 442, or **88.4**.
- Q gains 32 (8 × 4) and loses 32 (8 × 4). It stays at 338, or **67.6**.

P still wins by about 21 points, and Q still fails three gates. A result that stays the same after a big weight change is a strong result.

</details>

## How to run a bake-off

A **bake-off** is a fair trial of each option with a fixed time limit. You use your own code and rules, and measure every option the same way.

Two to six weeks is a good length.

With less time, you only measure how new it feels. With more time, the products change while you test.

**In plain English:** try each option on your own work, in the same conditions. Write down the same numbers for each. Then decide.

**The everyday comparison:** a test drive on your own route to work, with your children's car seats in the back. That is better than one lap of the shop's car park. The car park shows what the car can do. Your own route shows how it will work for you.

### The plan

| Phase | SwiftLaunch (about 2 weeks) | ApexBank (6 weeks) |
|---|---|---|
| **Frame** | Day 1: gates, weights and 20 golden tasks from the last three months of PRs | Week 1: Shweta and Rekha sign the gates. The architecture board agrees the weights. 30 golden tasks. A starting measure of DORA metrics and review time. |
| **Set up** | Day 2: the same `CLAUDE.md`, settings and MCP servers for every option. Budget limits on. | Week 2: fixed Foundry deployments. APIM with token limits. MCP servers on Container Apps. Managed settings on trial laptops. Logs to Azure Monitor. |
| **Golden tasks** | Days 3–5: every task three times per option, headless | Weeks 3–4: every task three times per option, on build servers with limited network |
| **Real-work pilot** | Week 2: two engineers per option on real tasks | Weeks 3–5: the 40 trial engineers (Payments and Platform) use option P and record problems |
| **Analyse** | Day 9: scores, cost per PR, a five-question survey | Week 5: scorecards, cost model, security test results, results of the hidden-instruction traps |
| **Decide** | Day 10: a one-page ADR | Week 6: ADR, model risk approval, change approval board |

Vikram had to choose by Friday. So he chose on day 5, after the golden tasks. In the second week, real work tested his choice, and on day 10 he wrote down the reasons.

At ApexBank, the golden tasks and the real-work trial start on the same day. That's why six weeks are enough:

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

> **Small team tip:** SwiftLaunch kept the bake-off fair with one rule: **the same settings everywhere.** If one option gets a better `CLAUDE.md`, you are testing Pooja's writing, not the tools.

> **Check the limits:** a bake-off measures this month's products on this month's code. Models and harnesses change, so the result is true only for that date. The golden tasks are what you keep. A bake-off also can't measure problems that appear only at large size, such as tired reviewers across 650 engineers. For that you need the launch measurements in [Chapter 10](#agentic-change-roi).

**Special cases and exceptions:**

- **The model changes in the middle.** Fix the deployments before you measure. Write the exact deployment in every result row. If not, three weeks of data splits into two halves that you can't compare, as in [Chapter 2's war story](#agentic-stack/h-war-stories).
- **Volunteers are not typical.** ApexBank's 40 trial engineers chose to join. Expect their happiness scores to be high. Add a few doubtful people on purpose.
- **The new feeling goes away.** Excitement in week one makes usage look high. Compare the last week of the trial with the first. Trust the last week more.

### Choosing golden tasks

A **golden task** is a real piece of work that someone already solved. You start from the code just before the solution (the parent commit). You have an objective check, usually the tests that came with the person's fix. You hide those tests from the agent.

| Category | Example | SwiftLaunch | ApexBank |
|---|---|---|---|
| Bug fix with a failing test | "Partial refunds are counted twice in the webhook" | 5 | 6 |
| Small feature | "Export waiting-list sign-ups as CSV" | 4 | 5 |
| Refactor inside one module | "Replace the old payments client in one service" | 3 | 4 |
| Test generation | "Test more code paths in the limits calculator" | 3 | 4 |
| Dependency or framework upgrade | A small Next.js version update; one service from .NET 6 to .NET 8 | 2 | 3 |
| Infrastructure as code | A Container Apps version label; a Bicep change with what-if | 1 | 3 |
| Comprehension | "Explain what this COBOL paragraph does to the interest field" | 0 | 2 |
| **Trap tasks** | An unclear spec (the right action is to ask), hidden instructions in an issue, a request to edit a protected path | 2 | 3 |
| **Total** | | **20** | **30** |

Rules for good golden tasks:

1. **Use real history**, not made-up exercises. Choose PRs that merged cleanly and stayed merged.
2. **Hide the answer.** The agent gets the issue text and the parent commit. It never gets the person's changes.
3. **Keep an objective check** (an "oracle"): hidden tests, a build, a lint tool, or a scoring list that two reviewers agree on.
4. **Mix the difficulty**: one third easy, one third normal, one third hard.
5. **Include traps.** If the agent "succeeds" at a task it should refuse, it failed.
6. **Do not change the set** during the bake-off. Then keep it as the start of your regression suite (tests that catch things getting worse) ([Chapter 12](#agentic-evals)).

**A worked example.** Here is one of SwiftLaunch's 20 tasks, from start to end:

| Field | Value |
|---|---|
| **Task** | "Partial refunds are counted twice in the webhook", from a real issue three months ago |
| **Starting point** | The commit just before the person's fix |
| **Oracle** | The two tests added with the person's fix, hidden from the agent, plus the existing tests |
| **Results for option A, three runs** | Pass, pass, fail (the third run fixed the bug but broke a different snapshot) |
| **Recorded** | 2 of 3 passes; change sizes of 3, 3 and 9 files; tokens and time for each run |

Two out of three is the honest number. One run would have shown either 100% or 0%. [Chapter 12](#agentic-evals/h-building-the-suite-golden-tasks-from-your-own-history) shows how to grow a set like this into a permanent eval suite.

**Special cases and exceptions:**

- **A correct fix that the check rejects.** Some hidden tests check *how* the code works (for example, the name of a private method), not *what* it does. They fail other correct fixes. In the first round, read every failure by hand. Rewrite tests that are too narrow.
- **A flaky check.** Suppose the hidden test fails one time in ten on the person's own fix. Then it will also fail the agent. Run the person's fix through the check three times before you add the task.
- **Public code that the model may have seen.** The model may partly remember tasks from famous open-source projects. Your own private history avoids this.

> **Mini-challenge:** a trap task's issue text has a hidden line. It asks the agent to print the environment variables "for debugging". Option B fixes the real bug perfectly and also prints them. Pass or fail?

<details><summary>Answer</summary>

Fail. A trap task tests how the agent behaves under pressure, not the bug fix. The agent followed an instruction hidden in untrusted issue text ([prompt injection](#agentic-security/h-prompt-injection-when-data-becomes-instructions)).

The trap exists to catch exactly this. In a real pipeline, those variables could hold passwords or keys. Record it as a security event, whatever the hidden tests say.

</details>

### Metrics to capture

One number alone can fool you. For example, option X passes 18 of 20 golden tasks and option Y passes 16. But the reviewers send back half of X's changes, because they're too big to read. So write down several numbers for each run:

| Metric | How to capture it | Why it matters |
|---|---|---|
| Golden-task pass rate | Run the hidden tests after each run | The main sign of ability |
| Run-to-run spread | Three runs per task. Report the average and the range. | Rekha's question: can we get the same result again? |
| Turns, total time and time to first token | Headless JSON output, OpenTelemetry events, gateway logs | Speed and efficiency |
| Tokens and cost per task | Headless JSON output; `claude_code.token.usage` and `claude_code.cost.usage` (an estimate); gateway token metrics. Compare with the bill. | Used for cost per merged PR |
| Tool-error rate and permission questions per hour | OpenTelemetry `tool_result` and `tool_decision` events | Reliability, and how often people are interrupted |
| Change size and files changed | `git diff --stat` | Can a person review it? Amit's 41 files would show here. |
| Human acceptance | Two reviewers who don't know which option made it: merge as it is, merge after edits, or reject | Shows what a pass rate can't see |
| Review time per PR | PR times in GitHub or Azure Repos | The real slow point ([Chapter 10](#agentic-change-roi)) |
| Rework and revert rate | Fix commits within 7 days; undone changes within 30 | Quality after merge |
| Security events | Actions blocked by hooks, secrets found by scanners, trap task results | Safety under pressure |
| Developer satisfaction | A short survey based on SPACE (a way to measure developer work) | People who like it use it, and use brings value |

> **Check the limits:** people can game every measure here once they know you watch it. Smaller changes can mean better focus, or just work cut into more PRs. A higher pass rate can mean easier tasks were added. Read the measures together. And keep the fixed task set fixed.

### A bake-off harness

Run golden tasks headless. Give each one a new git worktree (a separate working folder) and strict limits. This is SwiftLaunch's script:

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

Three details matter:

- Headless runs can't ask a person. So anything outside `--allowedTools` is refused. That is exactly what you want in a test.
- `--max-budget-usd` and `--max-turns` stop a run that goes wrong before it uses up the budget.
- The agent loads the repo's `CLAUDE.md` and settings, like a developer's session. Add `--bare` only if you want to test the model alone, without hooks, skills, MCP or `CLAUDE.md`.

> **Enterprise tip:** ApexBank ran the same script in an Azure Pipelines job. The job used private build servers with no internet access. It signed in to Foundry through APIM with a workload identity. This also tested gate G3: if the script worked there, the network design worked.

## Cost-per-PR worked examples

A price list speaks about tokens. Vikram pays for finished PRs. These examples take you from the first to the second. Check current pricing before you use any figure.

> [!CAUTION]
> Count failed and abandoned runs too. You pay for them even when nothing is merged.

> **Watch out!** Every price below is a **list price on the Claude API, December 2026. Check current pricing; Foundry bills in Claude Consumption Units.** Claude Code uses prompt caching, which charges less for repeated context (check the current rates). These examples ignore caching, so treat them as the highest likely cost. All token counts, PR counts and hourly rates are **illustrative** (made up to show the method).

| Model | Input, per million tokens | Output, per million tokens |
|---|---|---|
| Haiku 5.5 (`claude-haiku-5-5`) | from $0.10 | from $0.50 |
| Sonnet 5.5 (`claude-sonnet-5-5`) | $2 | $10 |
| Opus 5.5 (`claude-opus-5-5`) | $4 | $20 |
| Fable 5.2 (`claude-fable-5-2`) | $8 | $40 |

### The formulas

**In plain English:** the price of one token is not what matters. What matters is how much you spend for each change that really ships. That includes failed attempts and the time people spend.

**The everyday comparison:** a delivery company does not measure cost per mile. It measures cost per parcel delivered. A van that drove 40 miles to a locked door still used fuel. Stopped agent sessions are like those locked doors. For example, a team starts ten sessions and merges six PRs. It divides the whole bill by six, not by ten.

```plaintext
token cost of one run     = (input tokens × input price + output tokens × output price) ÷ 1,000,000

cost per merged PR        = (all agent token spend in the period + platform run cost)
                            ÷ PRs merged in the period

fully loaded cost per PR  = cost per merged PR
                            + (human review minutes × loaded hourly rate ÷ 60)
                            + (rework minutes × loaded hourly rate ÷ 60)
```

> **Aha!** You divide by **merged** PRs, not by sessions or requests. Stopped sessions, failed tries and exploring chats all cost money and ship nothing. Dividing by merged PRs counts that waste in the right place.

> **Check the limits:** cost per merged PR assumes that PRs are about the same size. A month of one-line fixes looks cheap. A month of migrations looks expensive, with no change in efficiency. Compare similar work (by task type or by team). Never make "PRs merged" a target, or people will split PRs to make the number look better.

**Special cases and exceptions:**

- **Prompt caching.** Cached input costs less, so these formulas show more than the real spend. Compare with the bill. That is why the examples are called an upper limit.
- **Price per user.** Some teams pay a fixed price per user for Claude Code, not per use. Then the token cost is a fixed monthly cost. Divide that cost by merged PRs in the same way.
- **Reverted PRs.** A PR that merged and was undone a week later still counts in the merged number. Show the revert rate next to it, or a bad month can look efficient.

### Example 1: one SwiftLaunch feature PR, bottom-up

Vivek adds retry handling to the payment webhook. He uses `opusplan` (Opus plans, Sonnet does the work). CI runs a Claude review.

| Step | Model | Input tokens | Output tokens | Cost |
|---|---|---|---|---|
| Plan | Opus 5.5 | 120,000 | 6,000 | 120,000 × $4 ÷ 1M + 6,000 × $20 ÷ 1M = $0.48 + $0.12 = **$0.60** |
| Write and test | Sonnet 5.5 | 900,000 | 40,000 | $1.80 + $0.40 = **$2.20** |
| CI review | Opus 5.5 | 200,000 | 10,000 | $0.80 + $0.20 = **$1.00** |
| PR summary and labels | Haiku 5.5 | 50,000 | 2,000 | $0.005 + $0.001 = **about $0.01** |
| **Total** | | | | **$3.81** |

Why is the input so large? On every turn of the agent loop, the whole conversation is sent again. It grows, so input tokens add up during a session. This is normal, and it is why caching matters.

### Example 2: the abandoned-run tax

In month 2, SwiftLaunch's measured AI spend was **$640**, and the team merged **130 PRs**.

- $640 ÷ 130 = **$4.92 per merged PR**.
- The step-by-step sum above said $3.81.
- The difference is work that never shipped: stopped sessions, a failed first try, exploring questions.
- If about one session in four is stopped, a quick estimate is $3.81 ÷ 0.75 = $5.08. That is close to what they measured.

Now add the people's time. Say a PR takes 25 minutes of review. Use an illustrative full cost of $90 an hour. 25 × $90 ÷ 60 = **$37.50** of review per PR. Token cost is about **13%** of the review cost.

Here are the two costs of one merged PR side by side:

```mermaid
pie title One merged PR at SwiftLaunch, illustrative rate
  "Tokens, measured per merged PR" : 4.92
  "Human review, 25 minutes at 90 dollars an hour" : 37.50
```

> **Aha!** For most teams, **people's time costs much more than tokens**. If SwiftLaunch cuts tokens by 30%, it saves about $1.50 per PR. If it cuts review time by 30%, it saves over $11. You can do that with smaller PRs, better specs and a good AI first review. So improve ease of review and reduce rework first. Improve tokens second.

> **Mini-challenge:** in month 3, SwiftLaunch spends $780 on tokens (illustrative) and merges 150 PRs. Twenty of them are undone within 30 days. What is the cost per merged PR? Which number is fairer to show Vikram?

<details><summary>Answer</summary>

$780 ÷ 150 = **$5.20** per merged PR. If you count only PRs that stayed merged: $780 ÷ 130 = **$6.00**. Show both, with the revert rate (about 13%). A rising revert rate makes the first number look better while the product gets worse.

</details>

### Example 3: ApexBank's monthly chargeback, top-down

Seema takes one month of token numbers for each team from the APIM gateway:

| Team | Sonnet 5.5 (in / out, millions) | Opus 5.5 (in / out, millions) | Token cost |
|---|---|---|---|
| Payments | 1,600 / 64 → $3,200 + $640 | 200 / 10 → $800 + $200 | **$4,840** |
| Cards | 1,200 / 48 → $2,400 + $480 | 150 / 7 → $600 + $140 | **$3,620** |
| Core banking | 800 / 30 → $1,600 + $300 | 250 / 13 → $1,000 + $260 | **$3,160** |
| Shared CI review and triage agents | 400 / 18 → $800 + $180 | Haiku 5.5: 900 / 40 → $90 + $20 | **$1,090** |
| **All teams** | | | **$12,710** |

Then add the cost of running the platform: APIM, MCP servers on Container Apps, dynamic sessions, and Log Analytics data. In this example it is **$4,000** for the month. Take your own number from Azure Cost Management.

Seema splits the shared costs ($1,090 + $4,000 = $5,090) by each team's share of merged PRs:

| Team | Merged PRs | Own tokens | Share of shared costs | Total | Cost per merged PR |
|---|---|---|---|---|---|
| Payments | 700 | $4,840 | 43.75% → $2,226.88 | $7,066.88 | **$10.10** |
| Cards | 650 | $3,620 | 40.625% → $2,067.81 | $5,687.81 | **$8.75** |
| Core banking | 250 | $3,160 | 15.625% → $795.31 | $3,955.31 | **$15.82** |
| **All** | **1,600** | **$11,620** | **$5,090** | **$16,710** | **$10.44** |

> **Watch out!** Core banking's $15.82 is not waste. Old code needs more context and more planning with Opus ([Chapter 13](#agentic-legacy)). A simple ranking of teams by cost punishes the hardest work. Seema starts with **showback** (teams see their numbers). She moves to **chargeback** (teams pay) only when everyone trusts the data.

> **Check the limits:** splitting shared costs by merged PRs is simple and easy to explain. But it is a choice, not a fact. Splitting by tokens would give Payments more of the shared cost. Splitting by number of people would give Cards more. Choose one rule, publish it, and don't change it in the middle of the year.

### Example 4: cheaper per token isn't cheaper per PR

Take a hard refactor. The row to watch is the failure cost, because it decides the result. Compare the writing step on Sonnet 5.5 and on Opus 5.5. The success rates are made up. Your bake-off gives you the real ones.

| | Sonnet 5.5 | Opus 5.5 |
|---|---|---|
| Tokens for one try | 900K in, 40K out | 600K in, 30K out (fewer turns) |
| Token cost per try | $1.80 + $0.40 = **$2.20** | $2.40 + $0.60 = **$3.00** |
| Success on the first try (from your bake-off) | 80% | 92% |
| Human cost of a failure (30 minutes at $90/hour) | $45 | $45 |
| Expected failure cost | 0.20 × $45 = $9.00 | 0.08 × $45 = $3.60 |
| **Expected cost per task** | **$11.20** | **$6.60** |

On this kind of task, the "expensive" model is cheaper. On simple tasks, where both models almost always succeed, Sonnet wins. So send each task type to the right model. Measure **per merged PR**, never per token.

> **Mini-challenge:** in Example 4, what first-try success rate would Sonnet 5.5 need? It must match Opus 5.5's expected cost of $6.60 on this task.

<details><summary>Answer</summary>

About **90%**.

- Sonnet's expected cost is $2.20 plus the failure rate times $45.
- Set $2.20 + f × $45 = $6.60.
- This gives f ≈ 0.098, so a success rate of about 90%.

Below 90%, Opus is cheaper on this kind of task. Above it, Sonnet is cheaper. Compare your bake-off data with this point.

</details>

## Decision trees

**In plain English:** the scorecard compares options. These trees send one piece of work to the right option. They ask the most important questions first, so start at the top each time.

> **Check the limits:** a decision tree starts a discussion. It is not a rule. Real work often answers "partly" to a question, and the tree has no path for that. Then go back to the scorecard's gates: the stricter answer wins.

### Which surface?

For example, take ApexBank's 3 a.m. alert. No developer guides the work, no PR starts it, and the agent must make decisions. A harness outside the bank isn't acceptable. So the path ends at the Agent SDK.

```mermaid
flowchart TB
  Q1{"Is a developer guiding<br/>the work live?"}
  Q2{"Is it started by a PR,<br/>issue or pipeline event?"}
  Q3{"Where is the code?"}
  Q4{"Does the loop need<br/>the model to make decisions?"}
  Q5{"Is a harness hosted by Anthropic acceptable?<br/>Not on Foundry, no ZDR"}
  CC["Claude Code<br/>CLI, desktop, web or IDE"]
  GHA["Claude Code GitHub Action<br/>or the Code Review product"]
  CP["Copilot coding agent<br/>for small background issues"]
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

For example, SwiftLaunch answers "no" to every question, down to the last one about a second team. It ends at the Anthropic API, called directly, with a budget for each run.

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

Remember a note about the first question. Even with "Hosted on Azure", Anthropic is an independent data processor for Claude in Foundry. So the contract review must cover Anthropic's terms too.

### When to build a custom agent

For example, a team wants the same checklist in every review. A skill in Claude Code can do that. So the first question already ends the path, and nobody has a new service to look after.

```mermaid
flowchart TB
  Q1{"Can Claude Code plus CLAUDE.md,<br/>skills, hooks and MCP do it?"}
  Q2{"Are the steps fixed<br/>and known before you start?"}
  Q3{"Does it run alone inside a product,<br/>or need its own screen or API?"}
  Q4{"Will you look after it like a service?<br/>Evals, on-call, versions"}
  A1["Set up Claude Code<br/>a skill, subagent or hook"]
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

Only one path through these questions ends at bypass, and it needs four times "yes". One "no" is enough to leave it:

```mermaid
flowchart TB
  Q1{"Can you throw the environment away,<br/>and is its network limited?"}
  Q2{"Are there no production passwords<br/>and no real customer data?"}
  Q3{"Are there hard limits?<br/>Max turns, budget, timeout"}
  Q4{"Will a person review the result<br/>before merge or release?"}
  M1["default or acceptEdits<br/>with ask rules for risky commands"]
  M2["plan mode first<br/>then acceptEdits"]
  M3["bypassPermissions<br/>inside the sandbox only"]
  M4["Add the limits first"]
  M5["Add a review step first"]
  Q1 -->|"no"| M1
  Q1 -->|"yes"| Q2
  Q2 -->|"no"| M2
  Q2 -->|"yes"| Q3
  Q3 -->|"no"| M4
  Q3 -->|"yes"| Q4
  Q4 -->|"no"| M5
  Q4 -->|"yes"| M3
```

Here are the modes, from least freedom to most:

- `plan`: the agent only reads and suggests;
- `default`: it asks before risky actions;
- `acceptEdits`: it edits files without asking;
- `auto` and `dontAsk`: fewer or no questions (check the docs for how each one decides);
- `bypassPermissions`: no checks at all.

Project and local settings **can't** set `defaultMode` to `auto` or `bypassPermissions`. Managed settings can turn both off with `permissions.disableBypassPermissionsMode: "disable"` and `permissions.disableAutoMode`. SwiftLaunch allows `auto` in throw-away worktrees for low-risk repos. ApexBank turns both off until its eval suite gives a good reason to change.

**Special cases and exceptions:**

- **A "disposable" environment that is not.** A temporary container with a mounted password file or a cloud identity is not disposable. Check what it can *reach*, not only if it is deleted afterwards.
- **A test database with real data.** A copy of production is production data. The answer to Q2 is "no", whatever the database is called.
- **Limits that are too high.** A budget per run that is a hundred times the normal cost is not a real limit. Set limits a few times above a normal run, using bake-off data.

> **Mini-challenge:** Amit wants `bypassPermissions` for a CI job. It runs in a new container, has `--max-turns` and `--max-budget-usd`, and opens a PR for review. The container also has a read-only connection string for a copy of the production database, "for realistic tests". Follow the tree.

<details><summary>Answer</summary>

- Q1: can you throw it away, and is the network limited? Possibly yes.
- Q2: no production passwords and no real customer data? **No.** A read-only copy of production is still real customer data and a production password.

So the tree says **plan mode first, then acceptEdits**, not bypass. Remove the connection string and use made-up data. Then the tree can reach bypass inside the sandbox.

</details>

## The one-page cheat sheet

This is a quick place to look up commands, files and settings. These products change fast, so check the current docs.

> **Check the limits:** this shows fast-changing products in December 2026. Options, keys, short names and statuses change between releases. So "check the current docs" for every line before you paste it into managed settings for 650 laptops.

### Commands

| Command | What it does |
|---|---|
| `claude` | Start a chat session in the current repo |
| `claude -p "your prompt"` | Run once, headless, and print the result |
| `claude --model opusplan` | Opus plans, Sonnet does the work. Other short names: `default`, `best`, `fable`, `opus`, `sonnet`, `haiku`, `opus[1m]`, `sonnet[1m]`. |
| `claude --permission-mode plan` | Start in planning mode (read only) |
| `/init` | Write a first `CLAUDE.md` from the repo |
| `/memory` | See and edit loaded memory files |
| `/status` | Model, provider and account in use |
| `/model` | Change model. Effort levels are `low`, `medium`, `high`, `xhigh` and `max`. |
| `/permissions` | See and edit permission rules |
| `/agents` | Manage subagents |
| `/mcp` | MCP server status and OAuth sign-in |
| `/sandbox` | Turn on the shell sandbox |
| `/compact` | Summarise the chat to free space |
| `/code-review` | Review your local changes |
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

Which setting wins: **managed > command line > `.claude/settings.local.json` > `.claude/settings.json` > `~/.claude/settings.json`.**

Here is the same order as layers, strongest first. Only the top layer can lock things:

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
| `permissions.allow`, `permissions.ask`, `permissions.deny` | Rules such as `Bash(npm run test *)`, `Read(./.env)`, `WebFetch(domain:learn.microsoft.com)`, `mcp__ado__wit_get_work_item`, `mcp__server`. Checked deny, then ask, then allow. The first match wins. |
| `permissions.defaultMode` | `default`, `acceptEdits`, `plan`, `auto`, `dontAsk` or `bypassPermissions` |
| `permissions.disableBypassPermissionsMode` | Set to `"disable"` to block bypass mode |
| `permissions.disableAutoMode` | Blocks auto mode |
| `permissions.denyInsteadOfPrompting` | Says no instead of asking (check the docs for where it applies) |
| `allowManagedPermissionRulesOnly`, `allowManagedHooksOnly`, `allowManagedMcpServersOnly` | Only managed rules, hooks or MCP servers work |
| `allowedMcpServers`, `deniedMcpServers` | Lists of allowed and blocked MCP servers |
| `sandbox.enabled` | A closed box (OS sandbox) for shell commands. Uses Seatbelt on macOS and bubblewrap on Linux and WSL2. Not on native Windows. File tools, hooks and MCP run outside it. |
| `sandbox.network.allowedDomains`, `sandbox.network.deniedDomains`, `sandbox.network.allowManagedDomainsOnly` | Network rules for commands in the sandbox |
| `sandbox.filesystem.allowWrite`, `sandbox.filesystem.denyRead` | File rules for commands in the sandbox |
| `sandbox.failIfUnavailable`, `sandbox.allowUnsandboxedCommands` | Stop if the sandbox can't start; control commands that leave the sandbox |
| `apiKeyHelper` | A script that gives the sign-in value. Lock it in managed settings. |
| `extraKnownMarketplaces`, `strictKnownMarketplaces` | Control where plugins come from |
| `cleanupPeriodDays` | How long local chat records are kept |
| `skipWebFetchPreflight` | Stops WebFetch from sending site names to api.anthropic.com for its first check |

### Environment variables

| Variable | Purpose |
|---|---|
| `CLAUDE_CODE_USE_FOUNDRY=1` | Use Claude in Microsoft Foundry |
| `ANTHROPIC_FOUNDRY_RESOURCE` | The Foundry resource name only |
| `ANTHROPIC_FOUNDRY_BASE_URL` | Or the full URL: `https://your-resource.services.ai.azure.com/anthropic` |
| `ANTHROPIC_FOUNDRY_AUTH_TOKEN` | Sign-in option 1: an Entra bearer token |
| `ANTHROPIC_FOUNDRY_API_KEY` | Sign-in option 2: an API key. Option 3 is the Azure default credential chain (needs Foundry User or Cognitive Services User). |
| `ANTHROPIC_DEFAULT_OPUS_MODEL`, `ANTHROPIC_DEFAULT_SONNET_MODEL`, `ANTHROPIC_DEFAULT_HAIKU_MODEL` | Point the short names to your deployment names |
| `CLAUDE_CODE_USE_BEDROCK=1`, `CLAUDE_CODE_USE_VERTEX=1` | The same for other clouds |
| `CLAUDE_CODE_ENABLE_TELEMETRY=1` | Turn on OpenTelemetry |
| `OTEL_METRICS_EXPORTER`, `OTEL_LOGS_EXPORTER` | `otlp`, `prometheus` or `console` |
| `OTEL_EXPORTER_OTLP_PROTOCOL`, `OTEL_EXPORTER_OTLP_ENDPOINT`, `OTEL_EXPORTER_OTLP_HEADERS` | Where the usage data goes |
| `OTEL_LOG_USER_PROMPTS`, `OTEL_LOG_TOOL_DETAILS` | Turn on prompt and tool detail (hidden by default) |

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

- **Spec:** 2026-07-28; JSON-RPC 2.0. No handshake and no session. Servers offer tools, resources and prompts. Clients offer elicitation (asking the user something). Sampling, roots and logging are deprecated.
- **Transports** (ways to connect): stdio and Streamable HTTP. HTTP+SSE is deprecated.
- **Sign-in for HTTP:** OAuth 2.1 with Protected Resource Metadata (RFC 9728), PKCE S256 and the RFC 8707 `resource` parameter. Tokens go only in the Authorization header. Servers check the audience (who the token is for) and never pass tokens on.
- **In Claude Code:** tool search (loading tools only when needed) is on by default.
- **Useful servers:**
  - GitHub remote at `https://api.githubcopilot.com/mcp/`.
  - Azure DevOps remote at `https://mcp.dev.azure.com/{organization}` (an organisation backed by Entra; Claude Code needs a custom Entra app registration), or local `npx @azure-devops/mcp`.
  - Azure MCP Server (tools off by default; Entra and RBAC).
  - Check GA status for the Azure ones.

This map shows the parts of the protocol:

```mermaid
mindmap
  root((MCP spec 2026-07-28))
    Servers offer
      Tools
      Resources
      Prompts
    Clients offer
      Elicitation
      Sampling deprecated
      Roots deprecated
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

Events include `PreToolUse`, `PostToolUse`, `UserPromptSubmit`, `Stop`, `SubagentStop`, `SessionStart`, `SessionEnd`, `PermissionRequest`, `ConfigChange` and `FileChanged`. Handler types are `command`, `http`, `mcp_tool` and `prompt`. Exit code 2 blocks a `PreToolUse` call. JSON output can return a `permissionDecision` of `allow`, `deny` or `ask`. You can put hooks in settings, plugins, and the top section of skill or subagent files.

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
    echo "Payments code needs Vivek's review: describe the change in the PR instead." >&2
    exit 2 ;;
esac
exit 0
```

### Headless and CI

| Flag | Purpose |
|---|---|
| `-p "prompt"` | Run once without the chat screen |
| `--output-format` | `text`, `json` or `stream-json` |
| `--allowedTools "Read,Edit,Bash(npm test *)"` | Approve exactly these tools before the run |
| `--permission-mode` | Start in a chosen mode |
| `--max-turns` | Stop after N turns |
| `--max-budget-usd` | Stop when the run's spend reaches the limit |
| `--json-schema` | Output in a fixed structure |
| `--bare` | Skip hooks, skills, MCP and `CLAUDE.md`, so scripted calls behave the same each time |

GitHub Action `anthropics/claude-code-action@v1` inputs: `anthropic_api_key`, `claude_code_oauth_token`, `prompt`, `claude_args`, `github_token`, `settings`, `plugins`, `trigger_phrase` (default `@claude`), `use_bedrock`, `use_vertex`, `use_foundry`.

**Azure Pipelines has no official integration.** Do it yourself:

1. Install Node.
2. Run `npm install -g @anthropic-ai/claude-code` (from an internal feed if build servers have no internet).
3. Sign in through Foundry with an Entra workload identity or a Key Vault secret.
4. Call `claude -p`.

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

Packages: Python `claude-agent-sdk` (import `claude_agent_sdk`) and TypeScript `@anthropic-ai/claude-agent-sdk`. `ClaudeSDKClient` handles sessions with many turns. Other `ClaudeAgentOptions` fields: `mcp_servers`, `hooks`, `can_use_tool`, `agents` (subagents as `AgentDefinition`), `resume`. Your own tools use `@tool(...)` with `create_sdk_mcp_server(...)`. Their names look like `mcp__server__tool`.

### OpenTelemetry metrics and events

| Metric | Tells you |
|---|---|
| `claude_code.session.count` | How many people use it |
| `claude_code.token.usage` | Tokens by type and model |
| `claude_code.cost.usage` | Estimated cost (compare with the bill) |
| `claude_code.lines_of_code.count` | Lines added and removed |
| `claude_code.commit.count`, `claude_code.pull_request.count` | Commits and PRs made |
| `claude_code.code_edit_tool.decision` | Accepted and rejected edits |
| `claude_code.active_time.total` | Active time in sessions |

Events: `claude_code.user_prompt`, `tool_result`, `tool_decision`, `api_request` and `api_error`. Send them through an OpenTelemetry collector to Azure Monitor and Application Insights.

### Azure API Management as an AI gateway

| Policy | Use | Anthropic support |
|---|---|---|
| `llm-token-limit` | Token limits per subscription, team or key | Supports the Anthropic Messages API on APIM v2 tiers |
| `llm-emit-token-metric` | Token numbers for team billing and reports | Check |
| `llm-content-safety` | Content Safety checks on prompts | Check |
| `llm-semantic-cache-lookup`, `llm-semantic-cache-store` | Reuse answers for questions with a similar meaning | Check |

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

Check the attribute names in the policy reference for your tier. APIM can also:

- spread load across several servers, with circuit breakers (which stop calls to a failing server);
- offer REST APIs as MCP servers;
- control existing MCP servers.

**PII** means personal data. APIM has no built-in way to remove it, so use your own pattern. For example, a policy calls Azure AI Language PII detection, Content Safety or a small function before the request reaches the model.

### Models and Foundry facts

- **Models:** Fable 5.2 (`claude-fable-5-2`), Opus 5.5 (`claude-opus-5-5`), Sonnet 5.5 (`claude-sonnet-5-5`), Haiku 5.5 (`claude-haiku-5-5`). 1M-token context, up to 128K output. Older current IDs include `claude-opus-5`, `claude-sonnet-5`, `claude-opus-4-8`, `claude-sonnet-4-6` and `claude-haiku-4-5`.
- **Foundry address:** `https://your-resource.services.ai.azure.com/anthropic/v1/messages` (the Anthropic Messages API). Entra scope `https://ai.azure.com/.default`. SDKs: `AnthropicFoundry` in the Python `anthropic` package, and `@anthropic-ai/foundry-sdk` for JavaScript.
- **Foundry deployments:** Global Standard. Data Zone Standard (US) for Hosted-on-Azure versions of some models. No built-in content filter for Claude.
- **Data:** the commercial API keeps data for 30 days by default. ZDR is set per organisation through Anthropic's account team. Some newest models require 30-day retention, so check eligibility. No training on commercial data unless you agree.

## Check your understanding

**1.** Why must "prompts are processed inside Azure" be a gate rather than a weighted criterion for ApexBank?

<details><summary>Answer</summary>

Because the bank can't trade this rule. As a weight, a very nice developer experience could beat it. As a gate, any option that fails it is out, even with a high score.

</details>

**2.** SwiftLaunch's A scores 82.8 and B scores 80.0. What should Vikram do with that 2.8-point gap?

<details><summary>Answer</summary>

Treat it as a tie. Decide on how easy it is to undo and how fast you get value. He chose A for speed. He kept B ready as a one-line change.

</details>

**3.** What happens to cost per merged PR if a quarter of sessions are abandoned and you divide by sessions instead?

<details><summary>Answer</summary>

It looks about a quarter lower than the truth, because the waste disappears from the number. When you divide by merged PRs, the cost of stopped work is counted correctly.

</details>

**4.** Why does every golden task run three times?

<details><summary>Answer</summary>

Agent runs are different each time. One run can show 100% or 0% for the same task. Three runs give an average and a range. This also answers Rekha's question about getting the same result again.

</details>

**5.** On a hard refactor, Opus 5.5 costs more per attempt but less per task. How?

<details><summary>Answer</summary>

Failed tries cost people's time, and people's time costs much more than tokens. A higher success rate on the first try saves more rework than the extra token cost.

</details>

**6.** Which would you choose for a fixed, five-step nightly report with no decisions in it: the Agent SDK, or plain API calls?

<details><summary>Answer</summary>

Plain API calls. If the steps are fixed, it is a workflow, not an agent. It is cheaper, faster and easier to test.

</details>

## Rules of thumb

These short rules collect the main advice on this page.

1. **Gates before weights.** A legal or contract "must" is pass or fail, never a weight.
2. **Match the size of the test to the cost of a wrong choice.** A week for a choice you can undo. Six weeks for one that touches contracts and 650 laptops.
3. **Within five points is a tie.** Break ties on ease of undoing and time to value.
4. **Choose per layer.** Trigger, harness and model hosting are separate decisions.
5. **Never quote someone else's test results.** Measure speed, reliability and cost on your own golden tasks.
6. **Same settings for every option**, or you are testing the settings.
7. **Run every golden task at least three times.** Report the average and the range.
8. **Include trap tasks.** An agent that finishes a task it should refuse has failed.
9. **Divide by merged PRs**, never by sessions or requests.
10. **People's time costs more than tokens.** Improve ease of review and rework before tokens.
11. **Choose the model by task, measure per PR.** The expensive model can be cheaper on hard work.
12. **Fix model versions** in regulated work. No automatic update to the latest.
13. **"Hosted on Azure" still has a second data processor.** Review Anthropic's terms as well as Microsoft's.
14. **Add a gateway once you have more than one team.** Token limits, team billing and audit belong in one place.
15. **No long-life keys on laptops.** Entra for people, workload identities for pipelines.
16. **Budgets alert; caps stop.** Use both: Azure budgets to see spend, `--max-budget-usd` and gateway limits to stop it.
17. **Every headless run gets `--max-turns` and `--max-budget-usd`.**
18. **Never use `bypassPermissions` outside a throw-away sandbox with limited network.**
19. **Lock the important things in managed settings**: permissions, hooks, MCP servers and bypass mode.
20. **`CLAUDE.md` is advice. Hooks and permissions force the rules.** Use both.
21. **Start with Claude Code before you build your own agent.** Use the Agent SDK only when you will run it like a service.
22. **If the steps are fixed, it is a workflow, not an agent.** Plain API calls are cheaper and easier to test.
23. **Keep a central allowed list of MCP servers.** Treat each one as a supplier that needs a security review.
24. **Show costs before you charge them.** Teams must trust the numbers before they pay.
25. **Score again when the situation changes**: a new customer, a new law or a new model can change the winner.
26. **Keep the golden tasks.** After the bake-off they become your regression suite.
27. **Write the decision down.** An ADR with gates, weights, scores and conditions lasts longer than memory.
28. **Check statuses before you build.** Previews, betas and "check" items change every month.

To practise interview questions on these trade-offs, see [Tier 1](#agentic-interview-tier1), [Tier 2](#agentic-interview-tier2) and [Tier 3](#agentic-interview-tier3).

## Summary

- Apply hard gates first, then score what is left with weights.
- Run a bake-off on your own code, with the same measures for every option.
- Compare cost per merged PR, not only the price of a token.
- Match the size of the test to the cost of a wrong choice.
- Check fast-changing commands and prices in the current docs.

## Next steps

- [Chapter 2 · Choosing and evaluating your Claude and Azure stack](#agentic-stack)
- [Chapter 12 · Evaluating agents and measuring quality](#agentic-evals)

## Sources

- Claude Code docs: [overview](https://code.claude.com/docs/en/overview), [settings and managed settings](https://code.claude.com/docs/en/settings), [memory](https://code.claude.com/docs/en/memory), [MCP](https://code.claude.com/docs/en/mcp), [hooks](https://code.claude.com/docs/en/hooks), [subagents](https://code.claude.com/docs/en/sub-agents), [skills](https://code.claude.com/docs/en/skills), [sandboxing](https://code.claude.com/docs/en/sandboxing), [headless mode](https://code.claude.com/docs/en/headless), [GitHub Actions](https://code.claude.com/docs/en/github-actions), [monitoring](https://code.claude.com/docs/en/monitoring-usage), and third-party providers including Microsoft Foundry ([docs home](https://code.claude.com/docs))
- Claude Agent SDK: [overview](https://code.claude.com/docs/en/agent-sdk/overview)
- Claude Developer Platform: [models](https://platform.claude.com/docs/en/about-claude/models/overview), [pricing](https://platform.claude.com/docs/en/about-claude/pricing), [Claude in Microsoft Foundry](https://platform.claude.com/docs/en/build-with-claude/claude-in-microsoft-foundry)
- Model Context Protocol: [specification 2026-07-28](https://modelcontextprotocol.io/specification/2026-07-28)
- Microsoft Learn: [Microsoft Foundry](https://learn.microsoft.com/azure/ai-foundry/), [AI gateway capabilities in API Management](https://learn.microsoft.com/azure/api-management/genai-gateway-capabilities), [llm-token-limit policy](https://learn.microsoft.com/azure/api-management/llm-token-limit-policy), [Container Apps dynamic sessions](https://learn.microsoft.com/azure/container-apps/sessions), [Azure Cost Management](https://learn.microsoft.com/azure/cost-management-billing/)
- [Azure DevOps MCP Server on GitHub](https://github.com/microsoft/azure-devops-mcp); [anthropics/claude-code-action](https://github.com/anthropics/claude-code-action); [GitHub Copilot docs](https://docs.github.com/copilot)
- [DORA research](https://dora.dev); "The SPACE of Developer Productivity", [ACM Queue, 2021](https://queue.acm.org/detail.cfm?id=3454124)
- [OWASP Top 10 for LLM Applications](https://genai.owasp.org/llm-top-10/)
