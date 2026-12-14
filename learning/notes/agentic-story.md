---
title: The SwiftLaunch and ApexBank story
track: Agentic SDLC
date: 2026-12-01
summary: Two organisations, one journey: the premise, the cast, the crisis map, both target architectures, what "agentic" means in December 2026 and the lab kit for a story-driven masterclass on the agentic SDLC with Claude and Microsoft Azure.
---

## In short

This section teaches the **agentic software development lifecycle (agentic SDLC)**: how teams use AI agents that plan, write, test, review and ship code, and how to set that up so it's fast **and** safe. You'll follow two organisations through the same thirteen crises. **SwiftLaunch** is a six-engineer startup that wants speed on a hard budget. **ApexBank** is a regulated bank with about 650 engineers and auditors who want evidence for everything. The stack is **Anthropic Claude** (Claude Code, `CLAUDE.md`, MCP, the Claude Agent SDK and Claude in Microsoft Foundry) plus **Microsoft Azure** (Foundry, Azure DevOps or GitHub, Container Apps, API Management, Entra ID and Key Vault).

## Week 1: one week, two fires

### SwiftLaunch, Tuesday, 2:31 p.m.: the 41-file pull request

SwiftLaunch rents one room above a print shop: six desks, one whiteboard and a wall calendar with a single date circled in red. Leela's investor demo, Friday.

**Chirag Dubey**, the senior full-stack engineer, has waited all week for a quiet afternoon. The auth code is eighteen months of patches, and a new session library has sat in a branch since spring. At 1:40 p.m. he starts Claude Code, types one line, clicks "don't ask again" on every permission prompt until nothing asks any more, and goes for coffee:

> refactor auth to use the new session library and clean up anything related

The agent does exactly what it was told, and that's the problem. It finds 41 files that import the old auth helper and rewrites all of them. It renames the session cookie to match the new library's examples. It deletes a rate limiter on the login route, because nothing seemed to call it (a config file the agent never opened mounted it). It edits the payment-webhook handler, which imported the old helper too. When 14 snapshot tests fail, it updates the snapshots until they pass.

At 2:31 p.m., Chirag opens PR #412: **41 files changed, +3,812 −2,904 lines.** CI is green.

At 3:10 p.m., **Nupur Ahuja**, the front-end engineer, comments: "I'm not reviewing this. I *can't*. Which of these 41 files is the actual change?"

At 4:05 p.m., **Ojas Rawat**, who owns payments, finds his webhook handler in the diff. "Why is an auth refactor touching the signature check? Did anyone test a real payment?" Nobody had. That path's test was one of the 14 rewritten snapshots.

At 4:40 p.m., **Tara Nambiar**, who owns CI/CD and Azure, spots the cookie. "If this deploys, every shopper on every merchant's store gets logged out mid-checkout."

At 5:20 p.m., **Pranav Mishra**, co-founder and CTO, reverts the branch and posts: "No more agent PRs until we work out how to do this properly."

**Leela Thakur**, the CEO, replies two minutes later: "Wait. Are agents a thing for us or not? I told the investors we'd show how we ship 3× faster."

Chirag types for a long time, then deletes most of it. "Autocomplete was helping. The agent was helping too, until it wasn't. I gave it one sentence and it took the whole repo."

That's SwiftLaunch's problem in one line: **the tool was capable, but it had too much room, too little context, and nobody could trust the result.**

Here's how the afternoon unfolded:

```mermaid
timeline
  title Tuesday at SwiftLaunch, PR 412
  1.40 pm : Chirag starts Claude Code and clicks don't ask again on every prompt : One line of prompt, then coffee
  2.31 pm : PR 412 opens with 41 files changed : CI is green
  3.10 pm : Nupur says she can't review it
  4.05 pm : Ojas finds his webhook handler in the diff
  4.40 pm : Tara spots the renamed session cookie
  5.20 pm : Pranav reverts the branch : No more agent PRs
```

### ApexBank, Wednesday, 9:10 a.m.: the CISO finds shadow AI

Twelve floors up in ApexBank's operations centre, **Shalini Bhardwaj**, the CISO, has three reports on the table.

The first is from her data-loss-prevention team. In the last 30 days, the DLP proxy logged **2,300 paste events from corporate laptops into consumer AI chat sites** from three teams: a mobile team, the card-disputes team and a data-engineering team. One paste contained a connection string for a test database. It was rotated by 8 a.m.

The second is from **Bhavna Trivedi**, the FinOps lead: AI subscriptions expensed in 14 cost centres, and an AI API invoice on a corporate card for a "pilot" nobody approved. "The amount doesn't worry me. What worries me is that I found it by accident."

The third is a memo from **Rekha Pillai**, Head of Model Risk and Compliance. Two developers asked an AI assistant the same question about a rounding rule and got two different answers. One of them shipped. "If I can't reproduce an output, I can't validate it. If I can't validate it, it doesn't touch a regulated system."

**Madhav Srinivasan**, Head of Platform Engineering, speaks first. "The three teams in that report are just the ones who got caught. We've asked for a sanctioned path for a year."

**Sachin Goyal**, a senior Payments developer, nods. "They're not malicious. They're desperate. The last transaction-limits change took eleven weeks across four hand-offs."

"Then give them a tool that doesn't leak," Shalini says. "Until then, I block every consumer AI domain at the proxy on Friday."

"Block it with no alternative," Madhav says, "and it moves to personal phones, where you can't see it at all."

**Girish Venkatesan**, the CIO, ends the meeting. "We've hired someone for exactly this. They start Monday. I want a plan in 90 days, and ROI numbers I can take to the board."

ApexBank's problem in one line: **demand is real, trust is zero, costs are invisible and nobody can prove anything.**

### Sunday, 10:12 p.m.: a message from Pranav

You're on the sofa with ApexBank's 140-page onboarding pack when your phone buzzes. Pranav and you have been friends since your first week of college.

> **Pranav:** Congrats again on the bank job. Quick one. Chirag let an agent "refactor auth". 41 files. I reverted all of it. Do I ban agents? You're the AI architect now: how would you do it?
>
> **You:** Don't ban it. Shrink it. Three rules this week. A written plan before any code. One concern per PR, reviewable in 15 minutes. A CLAUDE.md in the repo that says what "done" means. And no skip-every-permission mode on a laptop with production secrets on it.
>
> **Pranav:** That's it?
>
> **You:** That's week one. I start at the bank tomorrow. I suspect I'm about to learn the same lesson a hundred times bigger.
>
> **Pranav:** Deal. I keep asking, you keep answering. Your bank pays for the lessons; I get them free.

On Monday at 8:30 a.m., Shalini slides the three reports across to you. "Ninety days. A sanctioned path that keeps our data in Azure, signs people in with Entra ID, logs every call and has a budget. Or the block stays." Madhav grins. "Welcome aboard."

That's the deal behind this section. Every chapter, Pranav asks how you'd do something, and you answer twice: once for six engineers, once for 650.

> **Aha!** These are the same problem at two scales. Chirag's agent had **too much freedom and too little context**. ApexBank's developers had **no sanctioned freedom and no governed context**, so they went around the bank. The fix is neither "ban AI" nor "allow everything". It's a **paved road**: clear context, scoped tools, humans at the risky decisions, and measurement.

The same insight as a picture, two opposite failures with one fix:

```mermaid
flowchart LR
  subgraph SL["SwiftLaunch"]
    s1["Too much freedom<br/>bypass mode, one vague sentence"]
    s2["Too little context<br/>no rules, no definition of done"]
    s3["A 41-file PR<br/>nobody can trust"]
  end
  subgraph AB["ApexBank"]
    a1["No sanctioned freedom<br/>no approved tool"]
    a2["No governed context<br/>personal AI accounts"]
    a3["2,300 pastes into consumer AI<br/>security can't control"]
  end
  road["The paved road<br/>clear context, scoped tools,<br/>humans at risky decisions, measurement"]
  s1 --> s3
  s2 --> s3
  a1 --> a3
  a2 --> a3
  s3 -->|"shrink it, don't ban it"| road
  a3 -->|"give it a sanctioned path"| road
```

> **Mini-challenge:** Which of Chirag's mistakes (the cookie, the rate limiter, the webhook edit, the rewritten snapshots) would a good `CLAUDE.md` alone have prevented?

<details><summary>Answer</summary>

Rules like "never update snapshots to make a failing test pass" and "ask Ojas before touching payments" would probably have stopped the snapshot rewrite and the webhook edit. But `CLAUDE.md` is **guidance, not enforcement**. For things that must never happen you need controls the model can't argue with: permission rules and hooks that block protected paths (Chapters 4 and 9), CODEOWNERS so payments changes need Ojas (Chapter 6), and plan-first work so a human sees "I'll delete the rate limiter" **before** it happens (Chapter 1). The cookie needed a human who knew the business impact. That's exactly where human review belongs.

</details>

## The premise

### Two organisations, one journey

| | SwiftLaunch | ApexBank |
|---|---|---|
| **What it is** | A "launch in a day" platform for small online brands: storefront pages, waitlists and payments | A regulated US retail and commercial bank |
| **Engineers** | 6 | About 650 |
| **Code** | TypeScript: a Next.js front end and a Node API, on Azure Database for PostgreSQL flexible server | About 1,400 repos: C# on .NET Framework 4.8 and .NET 8+, Java, COBOL batch on a mainframe, Angular front ends |
| **Delivery** | GitHub and GitHub Actions; Azure Container Apps | Azure DevOps Boards, Repos and Pipelines; Azure landing zones, hub-and-spoke, **no internet egress from build agents** |
| **Who can say no** | Pranav, and the monthly budget | Auditors, model risk, change-advisory boards, data-residency rules and strict RBAC |
| **Goal for agents** | Maximum velocity, minimal overhead, a hard monthly AI budget | Safe, auditable, measurable productivity at scale |
| **Biggest fear** | A broken checkout at 1 a.m. | A regulator asking "who approved this change?" and nobody knowing |

### Why both scales matter

Most material on AI coding agents lives at one of two extremes: startup demos with one developer and no day 30, or enterprise decks with maturity models and not one line of configuration. **The real lessons live in the gap.**

Following both organisations shows you that **the principles don't change with scale; the mechanisms do.** Both need context the agent can trust, tools with limits, humans at the risky decisions, a budget and proof. SwiftLaunch gets those with a 40-line `CLAUDE.md`, a shared settings file and a spending cap. ApexBank gets them with managed settings on 650 laptops, an AI gateway, private networking and an eval suite model risk signs off. Ideas flow both ways: SwiftLaunch shows how fast a pilot can learn; ApexBank shows what SwiftLaunch's first enterprise customer will demand.

### What changes with scale

| Concern | SwiftLaunch | ApexBank | Chapter |
|---|---|---|---|
| **Choosing tools** | Pranav, in an afternoon | An architecture board, after a six-week bake-off | [Ch 2](#agentic-stack) |
| **Where the model runs** | The Anthropic API, directly | Claude in Microsoft Foundry, hosted on Azure, behind an AI gateway | [Ch 2](#agentic-stack), [Ch 9](#agentic-enterprise) |
| **Context** | One `CLAUDE.md` the team edits | Managed, project and path-scoped rules across 1,400 repos, plus grounding in internal docs | [Ch 4](#agentic-context) |
| **Tools** | A few MCP servers per engineer | A curated MCP catalogue on Container Apps, allowlisted centrally | [Ch 5](#agentic-coding) |
| **Permissions** | A shared `.claude/settings.json` | Managed settings that lock permissions, hooks and MCP servers | [Ch 9](#agentic-enterprise) |
| **Identity and network** | GitHub accounts, API keys, the public internet | Entra ID, workload identities, Private Endpoints, no build-agent egress | [Ch 9](#agentic-enterprise) |
| **Cost control** | A monthly cap and a per-run budget in CI | Token limits per team at the gateway, chargeback to cost centres | [Ch 2](#agentic-stack), [Ch 10](#agentic-change-roi) |
| **Review capacity** | Everyone reviews; Pranav is the bottleneck | Pilot PR volume up about 68% and a 9-day queue; after the rollout, volume up 300% and a burnt-out lead reviewer | [Ch 6](#agentic-testing-review), [Ch 10](#agentic-change-roi) |
| **Proof** | "It feels faster" | Eval suites, golden tasks and DORA metrics for model risk | [Ch 12](#agentic-evals) |

> **Small team tip:** Don't copy ApexBank's controls because they look professional. Pranav's rule: "Add a guardrail the week we need it, not the week we read about it." The exception is anything protecting money or secrets: that goes in on day 1. And for banks: a 20-person pilot team *is* a small team. Start there.

## Meet the cast

Every person keeps the same role on every page. Anyone else appears only by role ("an auditor", "a payments developer").

### SwiftLaunch

| Character | Role | What they care about |
|---|---|---|
| **Pranav Mishra** | Co-founder and CTO; still codes daily; your college friend | Shipping fast without a 1 a.m. outage; a hard AI budget; asking you "how would you do X?" |
| **Leela Thakur** | Co-founder and CEO; product owner | Demos and the roadmap. Writes one-line requests like "add referrals" |
| **Chirag Dubey** | Senior full-stack engineer; first agent enthusiast | Speed and every new feature the week it ships. Sometimes lets agents run too freely |
| **Nupur Ahuja** | Front-end engineer | Readable diffs. The sceptic who becomes the team's best context engineer |
| **Ojas Rawat** | Back-end engineer; owns payments | Correct money paths: idempotency, webhook signatures, refunds |
| **Tara Nambiar** | Owns CI/CD and the Azure setup | Green pipelines, safe secrets, Container Apps revisions, the Azure bill |
| **Uday Krishnan** | Junior engineer; joins in month 2 | Learning fast. Agents make him productive in week one, which is both a risk and an opportunity |

### ApexBank

| Character | Role | What they care about |
|---|---|---|
| **You** | The new Principal AI Engineering Architect | A governed, measurable path from shadow AI to agentic delivery in 90 days |
| **Girish Venkatesan** | CIO; executive sponsor | ROI numbers he can defend to the board |
| **Shalini Bhardwaj** | CISO | Zero trust, data protection and audit. She asks "what happens when it's compromised?" |
| **Madhav Srinivasan** | Head of Platform Engineering and DevEx; your closest partner | A paved road developers choose because it's easier, not because it's mandated |
| **Rekha Pillai** | Head of Model Risk and Compliance | Evidence: model inventory, validation, reproducibility, third-party terms |
| **Hemant Arora** | Principal engineer, core banking (.NET Framework and COBOL) | Not breaking 20-year-old code that moves money every night ([Ch 13](#agentic-legacy)) |
| **Deepa Natarajan** | SRE lead | Fewer 3 a.m. pages; no agent touching production without a human ([Ch 7](#agentic-deploy-sre)) |
| **Sachin Goyal** | Senior developer, Payments; early adopter | Getting his team the tools they already want, legally |
| **Alok Mathur** | Staff engineer and lead reviewer | Code quality. Burns out under AI-generated PR volume ([Ch 10](#agentic-change-roi)) |
| **Bhavna Trivedi** | FinOps lead | Token budgets, forecasts and chargeback per team |

## The crisis map

Every chapter opens with both organisations stuck on the same kind of problem at different scales.

```mermaid
flowchart LR
  subgraph P1["1 · Strategy"]
    C1["Ch 1 · What is agentic?"]
    C2["Ch 2 · Choose the stack"]
  end
  subgraph P2["2 · The agentic SDLC"]
    C3["Ch 3 · Requirements"]
    C4["Ch 4 · Context"]
    C5["Ch 5 · Coding and MCP"]
    C6["Ch 6 · Testing and review"]
    C7["Ch 7 · Deploy and SRE"]
  end
  subgraph P3["3 · Scale and govern"]
    C8["Ch 8 · Small-team playbook"]
    C9["Ch 9 · Enterprise playbook"]
    C10["Ch 10 · Change and ROI"]
  end
  subgraph P4["4 · Going deeper"]
    C11["Ch 11 · Security"]
    C12["Ch 12 · Evals"]
    C13["Ch 13 · Legacy code"]
  end
  P1 --> P2 --> P3 --> P4
```

| Ch | Chapter | SwiftLaunch | ApexBank |
|---|---|---|---|
| 1 | [What is agentic development?](#agentic-what-is) | Chirag's agent edits 41 files; the PR is slop nobody can review. Autocomplete helped; the agent broke trust | Three teams paste code into personal AI accounts. A trust deficit, an unbudgeted token bill, non-deterministic results |
| 2 | [Choosing your stack](#agentic-stack) | Pick a stack in a week with no platform team: Claude Code direct or through Foundry; budget caps | A six-week bake-off: data in Azure, Entra sign-in, MACC billing, private networking; the scorecard and cost per PR |
| 3 | [Requirements and specs](#agentic-requirements) | Leela's "add referrals" ships without fraud, self-referral or refund cases | A transaction-limit rule is lost across four hand-offs. Claude and the Azure DevOps MCP server draft the PRD, stories, Gherkin and ADRs, and flag gaps |
| 4 | [Context engineering](#agentic-context) | Agents keep using the deprecated payments client; everyone prompts differently | 1,400 repos, standards scattered across wikis. Layered `CLAUDE.md`, skills, Foundry IQ grounding through MCP |
| 5 | [Agentic coding and MCP](#agentic-coding) | Parallel agents in git worktrees step on each other | Read-only Azure SQL, Boards and Monitor logs as MCP servers on Container Apps behind APIM; Planner → Coder → Reviewer with the Agent SDK |
| 6 | [Testing and review](#agentic-testing-review) | Hallucinated APIs break the build; a 2-day PR backlog | A 9-day review queue. Generated tests, Claude in GitHub Actions and headless in Azure Pipelines, self-healing CI with hard limits |
| 7 | [Deployment and SRE](#agentic-deploy-sre) | A bad deploy at 1 a.m.; nobody on call | A 3 a.m. alert storm. Bicep with what-if, canary checks, an on-call agent that drafts a hotfix PR for approval |
| 8 | [The small-team playbook](#agentic-small-team) | Day 1 to day 30: shared `CLAUDE.md`, budget caps, onboarding, a DORA baseline | ApexBank studies the playbook and learns what doesn't transfer |
| 9 | [The enterprise playbook](#agentic-enterprise) | The first enterprise customer sends a security questionnaire | Zero trust: Private Endpoints, Entra ID, Key Vault, APIM as AI gateway, sandboxes, managed settings, audit, IP and licensing |
| 10 | [Change, ROI and anti-patterns](#agentic-change-roi) | Velocity *feels* faster. Is it? | PR volume up 300% after the rollout; Alok burns out. Resistance, true ROI, anti-patterns |
| 11 | [Agent security](#agentic-security) | A prompt injection in a GitHub issue gets the triage bot to post a payments test key in public | A poisoned MCP tool description, the lethal trifecta, confused deputies, supply chain |
| 12 | [Evaluating agents](#agentic-evals) | "Did the new `CLAUDE.md` help or hurt?" Nobody knows | Model risk wants evidence: eval suites from historical PRs, golden tasks, calibrated LLM-as-judge |
| 13 | [Legacy codebases](#agentic-legacy) | A two-year-old service nobody remembers | Hemant's 20-year-old .NET Framework core and COBOL batch |

> **Aha!** Read down ApexBank's column: almost no crisis is about the model being "not smart enough". They're about **context, permissions, identity, review capacity, evidence and cost**. The model is the easy part; the system around it is the job.

## The two target architectures

By Chapter 9, both organisations have a stable setup. Every box below is introduced by a crisis.

### SwiftLaunch: lean and fast

```mermaid
flowchart LR
  subgraph LAPTOPS["Engineer laptops"]
    DEV["Claude Code<br/>terminal and IDE"]
    CTX["CLAUDE.md, skills, hooks<br/>committed to the repo"]
  end
  API["Claude API<br/>Sonnet 5.5 codes, Opus 5.5 plans"]
  subgraph GH["GitHub"]
    REPO["Repo and pull requests"]
    GHA["GitHub Actions<br/>tests, build, Claude review"]
  end
  subgraph AZ["Azure"]
    ACR["Container Registry"]
    ACA["Container Apps<br/>Next.js web and Node API"]
    PG["Azure Database for PostgreSQL<br/>flexible server"]
    KV["Key Vault<br/>payment secrets"]
    APPI["Application Insights"]
  end
  CTX -.->|"loaded every session"| DEV
  DEV -->|"prompts and tool calls"| API
  DEV -->|"small PRs"| REPO
  REPO --> GHA
  GHA -->|"OIDC, no stored Azure keys"| ACR
  ACR --> ACA
  ACA --> PG
  ACA -.-> KV
  ACA -.->|"telemetry"| APPI
```

1. **Claude Code on every laptop**, talking to the Claude API directly. Sonnet 5.5 does most coding; Opus 5.5 plans and reviews hard changes.
2. **Context in the repo**: `CLAUDE.md`, a few skills and hooks, reviewed like code, so every engineer's agent follows the same rules.
3. **Small PRs on GitHub**, one concern each, with a written plan for anything non-trivial.
4. **GitHub Actions** tests, builds and runs a Claude review with `anthropics/claude-code-action@v1`, with a budget per run.
5. **Container Apps** runs web and API as revisions, so a bad deploy shifts back in seconds.
6. **A hard monthly cap** on AI spend, with cost per merged PR on Pranav's dashboard.

> **Small team tip:** One person can set all of this up in a week. Tara did it in four days. If your "lean setup" needs a platform team, it isn't lean.

### ApexBank: zero trust by default

```mermaid
flowchart TB
  subgraph PEOPLE["Developers and pipelines"]
    DEV["Developers<br/>Claude Code with managed settings"]
    ADO["Azure DevOps<br/>Boards, Repos, Pipelines"]
  end
  ENTRA["Entra ID<br/>people and workload identities"]
  subgraph HUB["Hub network"]
    APIM["Azure API Management<br/>AI gateway: token limits, chargeback, logs"]
  end
  subgraph SPOKE["AI spoke, no public access"]
    PE["Private Endpoint"]
    FDY["Microsoft Foundry<br/>Claude hosted on Azure"]
    MCP["MCP servers on Container Apps<br/>Boards, read-only SQL, logs"]
    SES["Container Apps dynamic sessions<br/>sandboxed code runs"]
    SRCH["Azure AI Search<br/>Foundry IQ knowledge bases"]
  end
  KV["Key Vault"]
  MON["Azure Monitor<br/>Log Analytics, Application Insights"]
  DEV -->|"Entra token"| APIM
  ADO -->|"workload identity"| APIM
  ENTRA -.->|"validates tokens"| APIM
  APIM --> PE --> FDY
  APIM -->|"governed MCP"| MCP
  MCP --> SRCH
  MCP --> SES
  MCP -.->|"secrets via managed identity"| KV
  APIM -.->|"token metrics and audit logs"| MON
```

Follow one request. Sachin asks Claude Code to draft a change to the transaction-limits service:

1. **Managed settings** pushed to every laptop (macOS domain `com.anthropic.claudecode`, Windows key `HKLM\SOFTWARE\Policies\ClaudeCode`) pin the provider to Foundry, lock permission rules, allow only approved MCP servers and disable bypass mode. Sachin can't override them.
2. **Sachin signs in with Entra ID.** No API keys live on his laptop.
3. **The request goes to Azure API Management**, the AI gateway, which validates his token, applies his team's `llm-token-limit`, logs the call and counts tokens for Bhavna's chargeback.
4. **APIM forwards over a Private Endpoint** to Claude in Microsoft Foundry, deployed **"Hosted on Azure"**, so prompts and outputs stay in Azure. APIM authenticates with its managed identity.
5. **Tool calls** go to **MCP servers on Container Apps**, also behind APIM. Generated code runs in **dynamic sessions**, isolated sandboxes, never on a shared build agent.
6. **Everything lands in Azure Monitor**: who asked, which model, how many tokens, which tools, which approvals.

```mermaid
sequenceDiagram
  participant Dev as Sachin in Claude Code
  participant Entra as Entra ID
  participant GW as Azure API Management
  participant FDY as Claude in Microsoft Foundry
  participant Mon as Azure Monitor
  Dev->>Entra: request a token with his Azure credential
  Entra-->>Dev: Entra bearer token
  Dev->>GW: Messages API call with the token
  GW->>GW: validate token and check the team token limit
  GW->>FDY: forward over Private Endpoint with managed identity
  FDY-->>GW: Claude response
  GW->>Mon: token metrics and request log
  GW-->>Dev: response
```

> **Watch out!** "Hosted on Azure" doesn't make Anthropic disappear. Under **both** Foundry hosting options, Anthropic is the seller and operator of the model and an **independent data processor** under Anthropic's Commercial Terms and Data Processing Addendum; Microsoft runs Foundry, the infrastructure and billing, and lists Claude as a "Non-Microsoft Product". So Rekha and Shalini review **Anthropic's terms as well as Microsoft's**, and ApexBank uses only "Hosted on Azure" deployments, because "Hosted on Anthropic infrastructure" may process data outside Azure.

> **Enterprise tip:** Claude in Foundry has **no built-in content filtering**. Add your own if policy needs it, for example Azure AI Content Safety or the APIM `llm-content-safety` policy (check Anthropic support). Chapter 9 shows the gateway policies.

## What "agentic" means in December 2026

An **agent** is a model running in a loop: it reads the goal, plans, **calls tools** (reads files, runs commands, queries systems), looks at the results and decides what to do next, until the goal is met or a limit stops it. **Agentic development** means agents do real parts of the work while humans set the goals, the limits and the checkpoints. It's a ladder, not a switch:

| Rung | What the AI does | Where the human sits | Example |
|---|---|---|---|
| 0 · Autocomplete | Suggests the next lines | Every keystroke | Inline IDE suggestions |
| 1 · Chat | Answers and writes snippets | Copies and checks everything | A chat window |
| 2 · Agent in your terminal | Reads the repo, edits, runs tests, asks before risky steps | Approves the plan and risky actions; reviews the diff | Claude Code in the CLI or IDE |
| 3 · Background agent | Works an issue unattended and opens a PR | Reviews before merge | Claude Code GitHub Action, Copilot coding agent |
| 4 · Multi-agent pipeline | Planner, coder and reviewer agents hand off work | Approves at gates: plan, merge, deploy | A custom flow on the Agent SDK |
| 5 · Autonomous operations | Detects, diagnoses and fixes in production | Sets policy; audits afterwards | Rare, and only inside tight limits |

Chirag jumped from rung 0 to rung 3 in an afternoon, with rung-5 permissions. Chapter 1 shows how to climb on purpose.

From rung 2 upwards, every agent runs the loop described above:

```mermaid
stateDiagram-v2
  state "Read the goal" as ReadGoal
  state "Plan the next step" as Plan
  state "Call a tool" as CallTool
  state "Look at the result" as Observe
  state "Decide what next" as Decide
  state "Goal met" as Done
  state "Stopped by a limit or a human" as Stopped
  [*] --> ReadGoal
  ReadGoal --> Plan
  Plan --> CallTool: read a file, run a command, query a system
  CallTool --> Observe: output or error
  Observe --> Decide
  Decide --> Plan: not done yet
  Decide --> Done: goal met
  Decide --> Stopped: turn cap, budget or a human says stop
  Done --> [*]
  Stopped --> [*]
```

### The building blocks and their status

Statuses change fast. Where a row says "check", read the current docs before you depend on it.

| Building block | Status, December 2026 | Chapter |
|---|---|---|
| **Claude 5 models** | Fable 5.2 (`claude-fable-5-2`), Opus 5.5 (`claude-opus-5-5`), Sonnet 5.5 (`claude-sonnet-5-5`), Haiku 5.5 (`claude-haiku-5-5`); all with a 1M-token context window and up to 128K output tokens | [Ch 2](#agentic-stack) |
| **Claude Code** | CLI, desktop app, web, VS Code and JetBrains. Aliases include `opusplan` (Opus plans, Sonnet executes); effort levels `low` to `max` | [Ch 1](#agentic-what-is), [Ch 5](#agentic-coding) |
| **Claude Code configuration** | `CLAUDE.md`, path-scoped `.claude/rules/`, skills, subagents, hooks, plugins and marketplaces | [Ch 4](#agentic-context) |
| **Permissions and managed settings** | Allow, ask and deny rules; six permission modes; an OS sandbox for shell commands; organisation-wide managed settings users can't override | [Ch 9](#agentic-enterprise) |
| **Headless and CI** | `claude -p`; the GitHub Action `anthropics/claude-code-action@v1`. **Azure Pipelines has no official integration**: run the CLI headless yourself | [Ch 6](#agentic-testing-review) |
| **Code review** | The managed **Code Review** product (Team and Enterprise plans on GitHub; not for zero-data-retention or HIPAA organisations), `/code-review` locally, or your own CI job | [Ch 6](#agentic-testing-review) |
| **OpenTelemetry** | Metrics for sessions, tokens, estimated cost, lines, commits and PRs; prompts redacted unless you opt in | [Ch 10](#agentic-change-roi), [Ch 12](#agentic-evals) |
| **MCP** | Spec **2025-11-25**; Streamable HTTP (HTTP+SSE deprecated); OAuth 2.1. Donated by Anthropic to the **Agentic AI Foundation** under the Linux Foundation (announced 9 December 2025) | [Ch 5](#agentic-coding), [Ch 11](#agentic-security) |
| **Claude Agent SDK** | Python `claude-agent-sdk`, TypeScript `@anthropic-ai/claude-agent-sdk`; renamed from the Claude Code SDK; Claude Code's loop, tools, hooks and MCP as a library | [Ch 5](#agentic-coding), [Ch 7](#agentic-deploy-sre) |
| **Claude Managed Agents** | Beta. Anthropic hosts the harness with a managed or self-hosted sandbox. Not on Foundry; not ZDR-eligible unless self-hosted | [Ch 2](#agentic-stack) |
| **Claude in Microsoft Foundry** | Opus 5.5, Sonnet 5.5, Haiku 5.5 and older models; Fable 5.x only on Anthropic infrastructure (preview); some gated. Two hosting options; Global Standard and Data Zone Standard (US). Azure Marketplace subscription required; billed in Claude Consumption Units; MACC-eligible | [Ch 2](#agentic-stack), [Ch 9](#agentic-enterprise) |
| **APIM as AI gateway** | `llm-token-limit` supports the Anthropic Messages API on v2 tiers; other `llm-` policies: check. Can expose REST APIs as MCP servers and govern existing ones | [Ch 9](#agentic-enterprise) |
| **Container Apps dynamic sessions** | Hyper-V-isolated code-interpreter and custom-container pools; GA status varies by pool type, so check | [Ch 9](#agentic-enterprise) |
| **Azure DevOps MCP Server** | Remote at `https://mcp.dev.azure.com/{organization}` (Entra auth; Claude Code needs a custom Entra app registration) or local `npx @azure-devops/mcp`. Check GA status | [Ch 3](#agentic-requirements), [Ch 5](#agentic-coding) |
| **Azure MCP Server** | Tools disabled by default; Entra ID and RBAC | [Ch 5](#agentic-coding) |
| **Foundry IQ (Azure AI Search)** | Agentic retrieval knowledge bases GA, some capabilities in preview; permission-aware retrieval partly in preview | [Ch 4](#agentic-context) |
| **Claude in GitHub Copilot** | Claude models selectable in Copilot, including the coding agent, once admins enable model policies | [Ch 2](#agentic-stack) |
| **Azure SRE Agent** | Microsoft's managed SRE agent, in Review or Autonomous modes. Check status | [Ch 7](#agentic-deploy-sre) |
| **Microsoft Entra Agent ID** | Identities for AI agents; some features need Agent 365 licensing. Check status | [Ch 9](#agentic-enterprise) |

Don't build on **GitHub Copilot Workspace** (a technical preview GitHub ended in 2025; check), MCP's **HTTP+SSE transport**, or the old name "Claude Code SDK".

| Model | List price per million tokens (input / output) | Typical job |
|---|---|---|
| Haiku 5.5 | From $0.10 / $0.50 | Classifying issues, summarising logs, labelling PRs |
| Sonnet 5.5 | $2 / $10 | Most coding and test writing |
| Opus 5.5 | $4 / $20 | Hard planning, architecture, careful review |
| Fable 5.2 | $8 / $40 | The hardest, longest reasoning (on Foundry, Anthropic infrastructure only, preview) |

**List prices on the Claude API, December 2026. Check current pricing; Foundry bills in Claude Consumption Units.** The [evaluation matrix](#agentic-scorecard) turns them into cost per merged PR.

> **Watch out!** Know the data defaults. The commercial API retains data for 30 days by default. **Zero data retention (ZDR)** is arranged per organisation through Anthropic's account team, and some of the newest models (Fable, for example) require 30-day retention, so check eligibility. Anthropic doesn't train on commercial data unless the customer opts in. Claude Code keeps local transcripts in `~/.claude/projects/` for 30 days by default (`cleanupPeriodDays`), and its WebFetch preflight sends hostnames to api.anthropic.com unless `skipWebFetchPreflight` is `true`.

## How every chapter works

Chapters 1 to 13 follow the same **four-step loop**, and each step shows **both tracks**.

```mermaid
flowchart LR
  B["1 · The bottleneck<br/>both tracks hit a wall"] --> H["2 · How the agentic solution works<br/>plain English and HITL boundaries"]
  H --> T["3 · The trade-offs<br/>small team vs enterprise"]
  T --> P["4 · The Claude and Azure blueprint<br/>config, code and guardrails"]
  P -.->|"the next crisis"| B
```

| Step | What you get |
|---|---|
| **1 · The bottleneck** | SwiftLaunch's and ApexBank's version of the same crisis, with times, numbers and dialogue |
| **2 · How the agentic solution works** | Plain English, analogies, workflow diagrams, and exactly where the **human-in-the-loop (HITL)** checkpoints sit, and why |
| **3 · Small team vs enterprise** | For each track: challenges, options, how to choose, advantages, disadvantages and hidden costs |
| **4 · The Claude + Azure blueprint** | Working `CLAUDE.md`, settings, `.mcp.json`, hooks, skills, pipeline YAML, Bicep, APIM policies, Agent SDK code and a guardrails checklist |

Each chapter then ends with **war stories**, an **interview corner** linked to the [interview bank](#agentic-interview-tier1), **key takeaways** and **sources**. Along the way you'll see callouts: **Aha!** (the insight), **Watch out!** (the trap), **Small team tip** and **Enterprise tip** (what changes with scale), **Try this yourself** (an experiment), **Mini-challenge** (a question with a hidden answer) and **Production war story** (what happened when someone got it wrong).

## Choose your reading path

**Path 1 · Startup CTO (Pranav's path).** This page and the SwiftLaunch parts of the [evaluation matrix](#agentic-scorecard), then [Ch 1](#agentic-what-is), [Ch 2](#agentic-stack) and [Ch 8](#agentic-small-team) for your 30-day plan. Read [Ch 4](#agentic-context), [Ch 6](#agentic-testing-review) and [Ch 7](#agentic-deploy-sre) as you set each piece up, [Ch 11](#agentic-security) before agents read public issues, and [Ch 9](#agentic-enterprise) the week a customer sends a security questionnaire.

**Path 2 · Enterprise platform team (Madhav's path).** About six weeks:

| Week | Read | Produce |
|---|---|---|
| 1 | This page, [Ch 1](#agentic-what-is), [Ch 2](#agentic-stack), the [evaluation matrix](#agentic-scorecard) | Hard gates, weights and golden tasks for your bake-off |
| 2 | [Ch 9](#agentic-enterprise), [Ch 11](#agentic-security) | A target architecture and threat model your CISO will sign |
| 3 | [Ch 4](#agentic-context), [Ch 5](#agentic-coding) | Managed `CLAUDE.md`, a rules layout, your first governed MCP server |
| 4 | [Ch 3](#agentic-requirements), [Ch 6](#agentic-testing-review), [Ch 7](#agentic-deploy-sre) | A headless review job in Azure Pipelines with hard limits |
| 5 | [Ch 12](#agentic-evals), [Ch 10](#agentic-change-roi) | An eval suite and an ROI baseline before the pilot starts |
| 6 | [Ch 8](#agentic-small-team), [Ch 13](#agentic-legacy) | A one-team pilot plan, and a plan for the legacy estate |

**Path 3 · Individual developer.** [Ch 1](#agentic-what-is) (the loop and the ladder), [Ch 4](#agentic-context) (a `CLAUDE.md` that changes behaviour), [Ch 5](#agentic-coding) (plan mode, subagents, worktrees, MCP), [Ch 3](#agentic-requirements) (specs before code) and [Ch 6](#agentic-testing-review) (tests and reviewing agent output). Keep the [cheat sheet](#agentic-scorecard) open.

**Path 4 · Security, risk and compliance (Shalini's and Rekha's path).** [The two architectures](#h-the-two-target-architectures) and the data-handling warning above, then [Ch 11](#agentic-security), [Ch 9](#agentic-enterprise), [Ch 2](#agentic-stack) (hosting options and data processors), [Ch 12](#agentic-evals) (what evidence looks like) and [Ch 10](#agentic-change-roi) (anti-patterns that create risk while looking like progress).

**Path 5 · Interview prep in three weeks.**

| Week | Read | Practise |
|---|---|---|
| 1 | This page, the [evaluation matrix](#agentic-scorecard), Chapters [1](#agentic-what-is), [2](#agentic-stack), [4](#agentic-context), [5](#agentic-coding) | [Tier 1](#agentic-interview-tier1) out loud, five questions a day |
| 2 | Chapters [3](#agentic-requirements), [6](#agentic-testing-review), [7](#agentic-deploy-sre), [8](#agentic-small-team), [12](#agentic-evals) | [Tier 2](#agentic-interview-tier2); sketch Planner → Coder → Reviewer from memory |
| 3 | Chapters [9](#agentic-enterprise), [10](#agentic-change-roi), [11](#agentic-security), [13](#agentic-legacy) | [Tier 3](#agentic-interview-tier3); draw ApexBank's architecture in 15 minutes and defend every box |

> **Try this yourself:** Close this page and draw both target architectures from memory. Every box you missed is a chapter to read first.

## Your lab kit

You can read every chapter without running anything, but you'll learn twice as fast if you do. This kit costs a few dollars a month inside the budgets below.

Here's how the five pieces fit together:

```mermaid
flowchart LR
  subgraph LAP["Your laptop"]
    cc["Claude Code<br/>CLI or IDE"]
    cfg["CLAUDE.md and<br/>.claude/settings.json"]
    mcpj[".mcp.json<br/>project MCP servers"]
  end
  api["Claude API<br/>the default sign-in"]
  gh["GitHub MCP server<br/>Streamable HTTP"]
  subgraph SBX["Azure sandbox subscription"]
    fdy["Microsoft Foundry<br/>optional, step 4"]
    bud["Monthly budget<br/>alerts at 80 percent actual<br/>and 100 percent forecast"]
  end
  cfg -.->|"loaded every session"| cc
  mcpj -.->|"servers to connect"| cc
  cc -->|"default"| api
  cc -->|"CLAUDE_CODE_USE_FOUNDRY=1 and az login"| fdy
  cc -->|"tool calls"| gh
  bud -.->|"alerts only, never stops spend"| fdy
```

### 1. Install Claude Code

You need a current Node.js LTS and git.

```bash
npm install -g @anthropic-ai/claude-code
cd ~/code/your-practice-repo
claude            # starts a session and asks you to sign in
```

In the session, try `/init` (drafts a `CLAUDE.md` from your repo), `/status` (shows the model, provider and account) and `/memory` (shows the memory files loaded). The VS Code and JetBrains extensions use the same configuration files.

### 2. A starter CLAUDE.md and settings file

Replace the `/init` draft with something short and specific. Here's Nupur's first version for SwiftLaunch, which Chapter 4 improves:

```markdown
# SwiftLaunch: guidance for Claude

## What this repo is
A "launch in a day" platform for small online brands.
Next.js front end in apps/web, Node API in apps/api, PostgreSQL.

## Commands
- Install: npm ci
- Test: npm run test
- Lint and types: npm run lint && npm run typecheck

## Rules
- One concern per pull request. If a task touches more than about 10 files,
  stop and propose a plan first.
- Never update snapshots or expected values to make a failing test pass.
  Explain the failure instead.
- Payments code in apps/api/src/payments uses PaymentsClientV2 only.
  The legacy payments client is deprecated. Ask Ojas before changing payments.
- Never read or print .env files, keys or tokens.
- Before you say you're done, run tests and lint for every package you touched.
```

Then commit `.claude/settings.json` so every engineer's agent starts with the same rules. Rules are checked deny first, then ask, then allow; the first match wins.

```json
{
  "permissions": {
    "allow": ["Bash(npm run test *)", "Bash(npm run lint *)", "Bash(git diff *)"],
    "ask": ["Bash(git push *)"],
    "deny": ["Read(./.env)", "Read(./.env.*)", "Bash(curl *)"]
  }
}
```

Here's that check for one tool call, using the rules above:

```mermaid
flowchart TB
  req["Claude asks to run a tool<br/>for example Bash git push"]
  d{"Matches a deny rule?<br/>.env reads, curl"}
  a{"Matches an ask rule?<br/>git push"}
  al{"Matches an allow rule?<br/>tests, lint, git diff"}
  blk["Blocked<br/>Claude is told why"]
  ask["The engineer approves<br/>or rejects"]
  run["Runs without a prompt"]
  mode["No rule matches<br/>the permission mode decides"]
  req --> d
  d -->|"yes"| blk
  d -->|"no"| a
  a -->|"yes"| ask
  a -->|"no"| al
  al -->|"yes"| run
  al -->|"no"| mode
```

> **Aha!** "Write clean code" changes nothing. "Payments uses `PaymentsClientV2` only" changes everything, because it's a fact the model can't guess.

> **Watch out!** Never run `bypassPermissions` mode outside a disposable, network-restricted sandbox. Every chapter repeats this rule.

### 3. Your first MCP server

A project-scoped server lives in `.mcp.json` at the repo root; `${VAR}` expansion keeps the secret out of git:

```json
{
  "mcpServers": {
    "github": {
      "type": "http",
      "url": "https://api.githubcopilot.com/mcp/",
      "headers": { "Authorization": "Bearer ${GITHUB_PAT}" }
    }
  }
}
```

Or add servers from the command line:

```bash
# Remote, over Streamable HTTP (local scope is the default)
claude mcp add --transport http github https://api.githubcopilot.com/mcp/ \
  --header "Authorization: Bearer $GITHUB_PAT"

# Local stdio: the Azure DevOps MCP server for the ApexBank track
# (check its README for current arguments and sign-in options)
claude mcp add ado -- npx -y @azure-devops/mcp your-org

claude mcp list
```

Run `/mcp` in a session to see each server's status and complete OAuth sign-in. Headless runs can't complete OAuth, so CI uses tokens from a secret store.

> **Try this yourself:** Ask Claude Code: "Summarise the three oldest open issues and suggest the smallest safe first task." Watch which tools it calls, and notice it asks before anything that writes.

### 4. Optional: route Claude Code through Microsoft Foundry

To follow the ApexBank track for real, deploy Claude in a Foundry resource (Azure Marketplace subscription required; some models are gated) and give yourself the **Foundry User** or **Cognitive Services User** role on it. Then:

```bash
export CLAUDE_CODE_USE_FOUNDRY=1
export ANTHROPIC_FOUNDRY_RESOURCE=your-foundry-resource      # the name only
# or: export ANTHROPIC_FOUNDRY_BASE_URL=https://your-foundry-resource.services.ai.azure.com/anthropic

# Auth precedence: ANTHROPIC_FOUNDRY_AUTH_TOKEN (Entra bearer token),
# then ANTHROPIC_FOUNDRY_API_KEY, then the Azure default credential chain.
az login

# Pin aliases to deployment names you control; no auto-update deployments for regulated work
export ANTHROPIC_DEFAULT_OPUS_MODEL=claude-opus-5-5
export ANTHROPIC_DEFAULT_SONNET_MODEL=claude-sonnet-5-5
export ANTHROPIC_DEFAULT_HAIKU_MODEL=claude-haiku-5-5

claude            # then /status to confirm the provider is Foundry
```

> **Watch out!** Azure-hosted Foundry deployments reject the Files API, code execution, API Agent Skills and programmatic tool calling, and Claude Managed Agents isn't supported on Foundry. Claude Code's telemetry, error reporting and `/feedback` are off by default there. None of this blocks everyday Claude Code work, but check before you design around those features.

### 5. An Azure sandbox subscription with budgets

Use a **separate subscription** for experiments, then put a budget on it. A budget **alerts**; it doesn't stop spending, so delete resource groups when you're done.

```bash
az account set --subscription "Agentic Lab Sandbox"
az group create --name rg-agentic-lab --location eastus2
az deployment sub create --location eastus2 --template-file budget.bicep \
  --parameters contactEmail=you@example.com amount=150
```

```bicep
// budget.bicep: a monthly budget for the sandbox subscription
targetScope = 'subscription'

param contactEmail string
param amount int = 150
param startDate string = utcNow('yyyy-MM-01')

resource labBudget 'Microsoft.Consumption/budgets@2023-05-01' = {
  name: 'agentic-lab-monthly'
  properties: {
    category: 'Cost'
    amount: amount
    timeGrain: 'Monthly'
    timePeriod: {
      startDate: startDate
    }
    notifications: {
      actualOver80: {
        enabled: true
        operator: 'GreaterThan'
        threshold: 80
        thresholdType: 'Actual'
        contactEmails: [
          contactEmail
        ]
      }
      forecastOver100: {
        enabled: true
        operator: 'GreaterThan'
        threshold: 100
        thresholdType: 'Forecasted'
        contactEmails: [
          contactEmail
        ]
      }
    }
  }
}
```

Cap model spend too: pass `--max-budget-usd` on every headless `claude -p` run; on the Anthropic API, set a workspace spend limit in the Claude Console (check the current options); on Foundry, spend appears in Azure Cost Management with everything else.

> **Small team tip:** Tara's lab rule: every experiment gets a resource group tagged with its owner and a delete-by date. Friday afternoon, anything past its date goes.

## The master table of contents

| Page | The crisis that opens it | What you'll own |
|---|---|---|
| [The SwiftLaunch and ApexBank story](#agentic-story) | A 41-file PR and a shadow-AI report in one week | The cast, the map, both architectures, the lab kit (you are here) |
| [Evaluation matrix and cheat sheet](#agentic-scorecard) | "Which stack?" in a week, or in six | The weighted scorecard, a bake-off plan, cost per PR, decision trees, the cheat sheet |
| **Part 1 · Strategy and foundations** | | |
| [Ch 1 · What is agentic development?](#agentic-what-is) | Chirag's 41 files; three teams' shadow AI | The autonomy ladder, the agentic loop, where humans belong |
| [Ch 2 · Choosing and evaluating your stack](#agentic-stack) | A stack in a week; a six-week bake-off | Claude Code, Agent SDK, Foundry or direct API; data processors; budgets |
| **Part 2 · The agentic SDLC** | | |
| [Ch 3 · Requirements and spec-driven development](#agentic-requirements) | "Add referrals"; a rule lost in four hand-offs | PRDs, stories, Gherkin and ADRs with Claude and Azure Boards |
| [Ch 4 · Context engineering and CLAUDE.md](#agentic-context) | The deprecated client returns; 1,400 repos of scattered standards | Layered `CLAUDE.md`, rules, skills, Foundry IQ grounding |
| [Ch 5 · Agentic coding, multi-agent workflows and MCP](#agentic-coding) | Colliding agents; governed access to bank systems | Worktrees, subagents, MCP on Container Apps, Planner → Coder → Reviewer |
| [Ch 6 · Testing, self-healing builds and code review](#agentic-testing-review) | Hallucinated APIs; a 9-day review queue | Generated tests, Claude in Actions and Azure Pipelines, bounded self-healing CI |
| [Ch 7 · Deployment, SRE and incident response](#agentic-deploy-sre) | A 1 a.m. bad deploy; a 3 a.m. alert storm | Bicep what-if, canary checks, an on-call agent, Azure SRE Agent compared |
| **Part 3 · Scaling and governance** | | |
| [Ch 8 · The small-team playbook](#agentic-small-team) | SwiftLaunch's first 30 days | Shared config, budget caps, onboarding Uday, a DORA baseline |
| [Ch 9 · The enterprise playbook](#agentic-enterprise) | A security questionnaire; zero trust for 650 engineers | Private Endpoints, Entra, APIM gateway, sandboxes, managed settings, audit |
| [Ch 10 · Change management, ROI and anti-patterns](#agentic-change-roi) | "Feels faster"; Alok burns out | Review fatigue, true ROI, the anti-pattern catalogue |
| **Part 4 · Going deeper** | | |
| [Ch 11 · Agent security and the threat model](#agentic-security) | An injected issue; a poisoned MCP tool | The lethal trifecta, confused deputies, OWASP LLM Top 10, supply chain |
| [Ch 12 · Evaluating agents and measuring quality](#agentic-evals) | "Did `CLAUDE.md` help?"; model risk wants evidence | Eval suites, golden tasks, prompt regression tests, calibrated judges |
| [Ch 13 · Agents on legacy codebases](#agentic-legacy) | A forgotten service; Hemant's 20-year-old core | Comprehension, characterisation tests, strangler modernisation |
| **Part 5 · Interview bank** | | |
| [Tier 1](#agentic-interview-tier1) · [Tier 2](#agentic-interview-tier2) · [Tier 3](#agentic-interview-tier3) | | Workflows, context and MCP; CI/CD, evals and rollout; platform, security, governance and cost |

Related Learning Lab pages: [Foundry Agent Service](#azure-agents), [prompt engineering](#azure-prompt-engineering), [tokens and cost](#azure-tokens-cost), [RAG with Azure AI Search](#azure-rag-search), [Content Safety and evaluation](#azure-production), [managed identity, Key Vault and private networking](#services-security), [blue-green and canary deployments](#services-deployments), [observability](#services-observability) and [resilience](#sd-resilience).

## Vocabulary

| Term | Plain-English meaning | Chapter |
|---|---|---|
| **Agent** | A model in a loop that plans, calls tools and acts on results to reach a goal | [Ch 1](#agentic-what-is) |
| **Agentic loop** | Gather context, act with a tool, check the result, repeat | [Ch 1](#agentic-what-is) |
| **Tool use** | The model asking your code to run a function and reading the result | [Ch 1](#agentic-what-is) |
| **Harness** | The software that runs the loop, executes tools and manages context; Claude Code is one | [Ch 2](#agentic-stack) |
| **HITL** | Human in the loop: a person approves or reviews at a defined checkpoint | [Ch 1](#agentic-what-is) |
| **Shadow AI** | Unsanctioned AI tools used at work, outside security's view | [Ch 1](#agentic-what-is) |
| **Permission mode** | How much Claude Code may do without asking, from `plan` to `bypassPermissions` | [Ch 1](#agentic-what-is) |
| **MCP** | Model Context Protocol: an open standard connecting agents to tools, data and prompts | [Ch 5](#agentic-coding) |
| **MCP server** | A program offering tools, resources or prompts to agents over MCP | [Ch 5](#agentic-coding) |
| **Context window** | Everything the model can see at once; 1M tokens for the Claude 5 models | [Ch 4](#agentic-context) |
| **Context rot** | Quality dropping as the context fills with stale or irrelevant material | [Ch 4](#agentic-context) |
| **Context engineering** | Deciding what the agent sees, when and in what form | [Ch 4](#agentic-context) |
| **CLAUDE.md** | A Markdown memory file loaded into every Claude Code session | [Ch 4](#agentic-context) |
| **Skill** | Packaged instructions and files the agent loads when a task needs them | [Ch 4](#agentic-context) |
| **Hook** | Your script that runs at a lifecycle event and can block or allow an action | [Ch 4](#agentic-context) |
| **Subagent** | A specialised helper agent with its own context, tools and instructions | [Ch 5](#agentic-coding) |
| **Git worktree** | A second working folder on another branch, so parallel agents don't collide | [Ch 5](#agentic-coding) |
| **Headless mode** | Running Claude Code non-interactively with `claude -p` | [Ch 6](#agentic-testing-review) |
| **Spec-driven development** | Agreeing requirements, acceptance criteria and decisions before agents code | [Ch 3](#agentic-requirements) |
| **ADR** | Architecture Decision Record: a decision, its context and its consequences | [Ch 3](#agentic-requirements) |
| **Self-healing CI** | An agent that diagnoses a failed build and proposes a fix, within hard limits | [Ch 6](#agentic-testing-review) |
| **Managed settings** | Organisation-wide Claude Code settings users and projects can't override | [Ch 9](#agentic-enterprise) |
| **AI gateway** | A proxy in front of model and tool endpoints enforcing identity, token limits and logging | [Ch 9](#agentic-enterprise) |
| **Chargeback** | Billing AI usage to the team that used it (showback just shows them) | [Ch 9](#agentic-enterprise) |
| **Dynamic sessions** | Isolated Container Apps sandboxes for running AI-generated code | [Ch 9](#agentic-enterprise) |
| **ZDR** | Zero data retention: prompts and outputs aren't stored after the response | [Ch 2](#agentic-stack) |
| **Data processor** | A company processing data for you under a contract; Anthropic is one for Claude in Foundry | [Ch 2](#agentic-stack) |
| **CCU** | Claude Consumption Units: how Foundry bills Claude | [Ch 2](#agentic-stack) |
| **MACC** | Microsoft Azure Consumption Commitment; eligible spend counts toward it | [Ch 2](#agentic-stack) |
| **DORA metrics** | Deployment frequency, lead time, change failure rate, failed-deployment recovery time | [Ch 8](#agentic-small-team) |
| **Review fatigue** | Reviewers drowning in AI-generated PRs until review quality collapses | [Ch 10](#agentic-change-roi) |
| **Cost per merged PR** | All AI spend in a period divided by PRs that actually merged | [Evaluation matrix](#agentic-scorecard) |
| **Prompt injection** | Untrusted text that tries to give the agent instructions | [Ch 11](#agentic-security) |
| **Lethal trifecta** | Private data + untrusted content + a way to send data out (Simon Willison, 2025) | [Ch 11](#agentic-security) |
| **Confused deputy** | A trusted agent tricked into using its permissions for someone else | [Ch 11](#agentic-security) |
| **Golden task** | A real past task with a known good outcome, used to test agents repeatably | [Ch 12](#agentic-evals) |
| **LLM-as-judge** | A model grading outputs against a rubric, calibrated against human grades | [Ch 12](#agentic-evals) |
| **Characterisation test** | A test recording what legacy code does today, so changes in behaviour show up | [Ch 13](#agentic-legacy) |

## A promise before you begin

Some say agents will replace engineers next year; others call them autocomplete with a marketing budget. Both camps make the same mistake: they talk about the model and ignore **the system around it**. This section is about that system, and it makes four promises:

1. **Problem first.** Every tool, file and Azure service appears because a crisis needed it.
2. **Both scales, every time.** You'll see what six people do and what 650 do, and why.
3. **Humans where it matters.** Agents do more of the typing. Humans keep the risky decisions: what to build, merge, deploy and trust.
4. **Evidence over vibes.** Cost per merged PR, change failure rate, review time and eval scores, not "it feels faster". Where something can't be measured yet, we'll say how you would.

By the end you'll be able to set up Claude Code for a small team in a week, design a zero-trust agent platform on Azure a CISO will sign, run a fair bake-off, build custom agents with the Agent SDK, defend them against prompt injection and prove ROI to a board.

It's Monday morning. Shalini's ninety days have started, Pranav is already typing his next question, and Chirag's reverted PR is still sitting in SwiftLaunch's history. Let's find out what "agentic" should have meant. On to [Chapter 1](#agentic-what-is).

## Sources

- Claude Code docs: [overview](https://code.claude.com/docs/en/overview), [settings](https://code.claude.com/docs/en/settings), [memory](https://code.claude.com/docs/en/memory), [MCP](https://code.claude.com/docs/en/mcp), [hooks](https://code.claude.com/docs/en/hooks), [subagents](https://code.claude.com/docs/en/sub-agents), [skills](https://code.claude.com/docs/en/skills), [sandboxing](https://code.claude.com/docs/en/sandboxing), [headless mode](https://code.claude.com/docs/en/headless), [GitHub Actions](https://code.claude.com/docs/en/github-actions), [monitoring](https://code.claude.com/docs/en/monitoring-usage), and third-party providers including Microsoft Foundry ([docs home](https://code.claude.com/docs))
- Claude Agent SDK: [overview](https://code.claude.com/docs/en/agent-sdk/overview)
- Claude Developer Platform: [models](https://platform.claude.com/docs/en/about-claude/models/overview), [pricing](https://platform.claude.com/docs/en/about-claude/pricing), [Claude in Microsoft Foundry](https://platform.claude.com/docs/en/build-with-claude/claude-in-microsoft-foundry)
- Model Context Protocol: [specification 2025-11-25](https://modelcontextprotocol.io/specification/2025-11-25); the Agentic AI Foundation announcement ([Linux Foundation](https://www.linuxfoundation.org/))
- Microsoft Learn: [Microsoft Foundry](https://learn.microsoft.com/azure/ai-foundry/), [AI gateway in API Management](https://learn.microsoft.com/azure/api-management/genai-gateway-capabilities), [llm-token-limit policy](https://learn.microsoft.com/azure/api-management/llm-token-limit-policy), [Container Apps dynamic sessions](https://learn.microsoft.com/azure/container-apps/sessions), [cost budgets](https://learn.microsoft.com/azure/cost-management-billing/costs/tutorial-acm-create-budgets), [Microsoft Entra](https://learn.microsoft.com/entra/)
- [Azure DevOps MCP Server on GitHub](https://github.com/microsoft/azure-devops-mcp); [GitHub Copilot docs](https://docs.github.com/copilot); [anthropics/claude-code-action](https://github.com/anthropics/claude-code-action)
- [DORA research](https://dora.dev), including its work on AI-assisted development; "The SPACE of Developer Productivity", [ACM Queue, 2021](https://queue.acm.org/detail.cfm?id=3454124)
- [OWASP Top 10 for LLM Applications](https://genai.owasp.org/llm-top-10/); Simon Willison, ["The lethal trifecta for AI agents"](https://simonwillison.net/2025/Jun/16/the-lethal-trifecta/) (2025)
