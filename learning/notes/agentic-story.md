---
title: The SwiftLaunch and ApexBank story
track: Agentic SDLC
date: 2026-12-01
summary: Two organisations, one journey: the premise, the cast, the crisis map, both target architectures, what "agentic" means in December 2026 and the lab kit for a story-driven masterclass on the agentic SDLC with Claude and Microsoft Azure.
---

Two offices on the same evening. In the first, a program may do everything, and nobody dares to use its work. In the second, the program isn't allowed through the door, and there the lights are on late, too. After this page, you know both teams and their problems, and you can choose the chapter that you need first.

## Learning objectives

After reading this page, you'll be able to:

- Explain what went wrong at SwiftLaunch and at ApexBank.
- Compare what a small team and a bank need from agents.
- Describe what "agentic" means and where people stay in charge.
- Choose a reading path that fits your job.

## In short

This section teaches the **agentic software development lifecycle (agentic SDLC)**. SDLC means all the steps of building software.

In agentic SDLC, teams use AI agents. An agent can plan, write, test, review and ship code. You learn how to set this up so it's fast **and** safe.

You'll follow two organisations through the same thirteen crises:

- **SwiftLaunch** is a startup with six engineers. It wants speed, but has little money.
- **ApexBank** is a bank that must follow strict rules. It has about 650 engineers. Its auditors want proof for everything.

The tools are:

- **Anthropic Claude**: Claude Code, `CLAUDE.md`, MCP, the Claude Agent SDK and Claude in Microsoft Foundry.
- **Microsoft Azure**: Foundry, Azure DevOps or GitHub, Container Apps, API Management, Entra ID and Key Vault.

## Words you need

| Word | Simple meaning |
|---|---|
| Agent | An AI model that does a task in many steps and uses tools |
| Claude Code | Anthropic's coding agent. It works in your terminal or code editor. |
| Repo (repository) | The folder that holds all of a project's code and history |
| PR (pull request) | A request to add your code changes, so others can review them |
| Diff | The list of lines that were added, removed or changed |
| CI (continuous integration) | Automatic build and tests that run on every change |
| `CLAUDE.md` | A text file with instructions that Claude reads at the start |
| MCP (Model Context Protocol) | A standard way to connect an agent to tools and data |
| Webhook | A message that another system sends to your server |
| Shadow AI | AI tools that people use at work without approval |
| Guardrail | A limit that stops the agent from doing harm |
| Entra ID | Microsoft's sign-in and identity service |
| Token | A small piece of text. AI use is priced per token. |
| Audit | A check that proves who did what, and when |

## Week 1: one week, two fires

Two stories from the same week. Stop at each one and ask: what was missing here, before anything went wrong?

### SwiftLaunch, Tuesday, 2:31 p.m.: the 41-file pull request

SwiftLaunch rents one room above a print shop. It has six desks, one whiteboard and a wall calendar. One date on the calendar has a red circle: Sunita's demo for investors, on Friday.

**Amit** is the senior full-stack engineer (he builds both screens and servers). He has waited all week for a quiet afternoon.

The sign-in (auth) code has many small fixes from eighteen months. Today he wants to clean it up.

At 1:40 p.m. he starts Claude Code and types one line. He clicks "don't ask again" on every permission question until nothing asks any more. Then he goes to lunch:

> refactor auth to be cleaner and more secure

The agent does exactly what Amit told it to do. That is the problem.

- It replaces the team's own session code (it remembers who is signed in) with a new one. In the end, 41 files are different.
- It renames the session cookie (the small sign-in value in the browser). Nobody asked for a new name.
- It deletes a rate limiter (a rule that limits login attempts), because "it made an integration test flaky" (sometimes green, sometimes red).
- It edits the payment-webhook handler, which also used the old code.
- 14 snapshot tests fail (tests that compare output with a saved copy). The agent updates the saved copies until the tests pass.

At 2:31 p.m., Amit opens PR #412: **41 files changed, +3,812 −2,904 lines.** CI is green (all checks pass).

At 3:10 p.m., **Pooja**, the front-end engineer, comments: "I'm not reviewing this. I *can't*. Which of these 41 files is the real change?"

At 4:05 p.m., **Vivek**, who owns payments, finds his webhook handler in the diff. "Why does a sign-in clean-up touch the signature check? Did anyone test a real payment?"

Nobody had. The test for that code was one of the 14 rewritten snapshots.

At 4:40 p.m., **Ritu**, who owns CI/CD and Azure, sees the cookie change. (CD means automatic release of the code.)

"If we release this, every shopper on every merchant's store gets signed out in the middle of checkout."

At 5:20 p.m., **Vikram**, co-founder and CTO (head of technology), closes the PR without merging it. He posts: "No more agent PRs until we know how to do this properly."

**Sunita**, the CEO, replies two minutes later: "Wait. Are agents good for us or not? I told the investors we'd show how we ship 3× faster."

Amit types for a long time, then deletes most of it. "Autocomplete was helping. The agent was helping too, until it wasn't. I gave it one sentence and it changed the whole repo."

That is SwiftLaunch's problem in one line: **the tool was able to do the work. But it had too much freedom and too little context (background information). And nobody could trust the result.**

This is what happened that afternoon:

```mermaid
timeline
  title Tuesday at SwiftLaunch, PR 412
  1.40 pm : Amit starts Claude Code and clicks don't ask again on every prompt : One line of prompt, then lunch
  2.31 pm : PR 412 opens with 41 files changed : CI is green
  3.10 pm : Pooja says she can't review it
  4.05 pm : Vivek finds his webhook handler in the diff
  4.40 pm : Ritu spots the renamed session cookie
  5.20 pm : Vikram closes the PR : No more agent PRs
```

### ApexBank, Wednesday, 9:10 a.m.: the CISO finds shadow AI

**Shweta** is the CISO (head of security). She works twelve floors up in ApexBank's operations centre. She has three reports on the table.

The first is from her data-loss-prevention (DLP) team. This team stops data from leaving the bank.

- In the last 30 days, the DLP proxy (a server that checks web traffic) recorded **2,300 paste events**.
- People pasted text from work laptops into public AI chat sites.
- They came from three teams: a mobile team, the card-disputes team and a data-engineering team.
- One paste had a connection string (the address and password) for a test database. The team changed that password by 8 a.m.

The second is from **Seema**, the FinOps lead (she watches cloud costs). Staff in 14 cost centres claimed money back for AI subscriptions. Someone also paid an AI API invoice with a company card, for a "pilot" that nobody approved.

"The amount doesn't worry me. What worries me is that I found it by accident."

The third is a note from **Rekha**, Head of Model Risk and Compliance. (Model risk is the team that checks whether models can be trusted.)

Two developers asked an AI assistant the same question about a rounding rule. They got two different answers. One answer went into production.

"If I can't get the same output again, I can't check it. If I can't check it, it doesn't touch a regulated system."

**Manoj**, Head of Platform Engineering, speaks first. "The report shows only the three teams that were caught. We've asked for an approved way to use AI for a year."

**Karan**, a senior Payments developer, agrees. "These people don't want to cause harm. They really need help. The last change to transaction limits took eleven weeks and passed between four teams."

"Then give them a tool that doesn't leak data," Shweta says. "Until then, on Friday I block every public AI website at the proxy."

"If you block it and give nothing else," Manoj says, "people will use their own phones. There you can't see it at all."

**Sandeep**, the CIO (head of IT), ends the meeting. "We've hired someone for exactly this. They start Monday. I want a plan in 90 days, and ROI numbers I can show the board." (ROI means return on investment: what you gain compared with what you pay.)

ApexBank's problem in one line: **people really want AI, nobody trusts it, costs are hidden and nobody can prove anything.**

### Sunday, 10:12 p.m.: a message from Vikram

You're on the sofa, reading ApexBank's 140-page guide for new staff. Your phone buzzes. Vikram has been your friend since your first week of college.

> **Vikram:** Congrats again on the bank job. One quick question. Amit let an agent "refactor auth". 41 files. I closed the PR. Do I ban agents? You're the AI architect now. How would you do it?
>
> **You:** Don't ban it. Make the task smaller. Three rules this week. Write a plan before any code. One topic per PR, and a person can review it in 15 minutes. Add a CLAUDE.md file to the repo that says what "done" means. And never turn off all permission questions on a laptop that holds production secrets.
>
> **Vikram:** That's it?
>
> **You:** That's week one. I start at the bank tomorrow. I think I'll learn the same lesson, a hundred times bigger.
>
> **Vikram:** Deal. I keep asking, you keep answering. Your bank pays for the lessons. I get them free.

On Monday at 8:30 a.m., Shweta gives you the three reports.

"Ninety days. I want an approved way to use AI. It keeps our data in Azure. It signs people in with Entra ID. It records every call and it has a budget. If not, the block stays."

Manoj smiles. "Welcome to the team."

That is the deal for this section. In every chapter, Vikram asks how you would do something. You answer twice: once for six engineers, and once for 650.

> **Aha!** This is the same problem in a small and a large company. Amit's agent had **too much freedom and too little context**. ApexBank's developers had **no approved freedom and no managed context**, so they worked outside the bank's rules. The fix is not "ban AI" and not "allow everything". The fix is a **paved road** (an easy, approved way of working). It has clear context, limited tools, people at the risky decisions, and measurement.

Here is the same idea as a picture: two opposite failures with one fix.

```mermaid
flowchart LR
  subgraph SL["SwiftLaunch"]
    s1["Too much freedom<br/>no more questions, one unclear sentence"]
    s2["Too little context<br/>no rules, no meaning of done"]
    s3["A 41-file PR<br/>nobody can trust"]
  end
  subgraph AB["ApexBank"]
    a1["No approved freedom<br/>no approved tool"]
    a2["No managed context<br/>personal AI accounts"]
    a3["2,300 pastes into public AI<br/>security can't control"]
  end
  road["The paved road<br/>clear context, limited tools,<br/>people at risky decisions, measurement"]
  s1 --> s3
  s2 --> s3
  a1 --> a3
  a2 --> a3
  s3 -->|"make it smaller, don't ban it"| road
  a3 -->|"give an approved way"| road
```

> **Mini-challenge:** Amit had four mistakes: the cookie, the rate limiter, the webhook edit and the rewritten snapshots. Which ones would a good `CLAUDE.md` alone have stopped?

<details><summary>Answer</summary>

Two rules would probably have stopped the snapshot rewrite and the webhook edit:

- "Never update snapshots to make a failing test pass."
- "Ask Vivek before you touch payments."

But `CLAUDE.md` is **advice, not a lock**. Some things must never happen. For those, you need controls that the model can't argue with:

- permission rules and hooks (your own scripts that run before an action) that block protected paths (Chapters 4 and 9);
- CODEOWNERS (a file that says who must approve which code), so payment changes need Vivek (Chapter 6);
- plan-first work, so a person reads "I'll delete the rate limiter" **before** it happens (Chapter 1).

The cookie needed a person who knew the effect on the business. That is exactly where human review belongs.

</details>

## The premise

Read the last row of the first table first. The two teams are afraid of very different things. And still, both need the same help.

### Two organisations, one journey

| | SwiftLaunch | ApexBank |
|---|---|---|
| **What it is** | A platform to "launch in a day" for small online brands. It offers shop pages, waiting lists and payments. | A US bank for people and businesses. It must follow strict rules. |
| **Engineers** | 6 | About 650 |
| **Code** | TypeScript: a Next.js front end and a Node API, on Azure Database for PostgreSQL flexible server | About 1,400 repos. C# on .NET Framework 4.8 and .NET 8+, Java, COBOL batch jobs on a mainframe (a very large old computer), Angular front ends. |
| **Delivery** | GitHub and GitHub Actions; Azure Container Apps | Azure DevOps Boards, Repos and Pipelines. Azure landing zones (ready-made, controlled Azure setups). Hub-and-spoke network. **Build servers can't reach the internet.** |
| **Who can say no** | Vikram, and the monthly budget | Auditors, the model risk team, change approval boards, rules on where data may be stored, and strict RBAC (access based on your role) |
| **Goal for agents** | As much speed as possible, very little extra work, a fixed monthly limit on AI spend | Safe work that can be audited and measured, across the whole bank |
| **Biggest fear** | A broken checkout at 1 a.m. | A regulator asks "who approved this change?" and nobody knows |

### Why both scales matter

Most material about AI coding agents is at one of two ends:

- startup demos with one developer, which never show day 30;
- large-company slides with maturity models (level charts) and not one line of settings.

**The real lessons are in the middle.**

When you follow both organisations, you see that **the principles are the same at any size. The methods are different.** For example, somebody must decide which tool is allowed. At SwiftLaunch, Vikram does it in one afternoon. At ApexBank, an architecture board does it after a six-week comparison.

Both need:

- context the agent can trust;
- tools with limits;
- people at the risky decisions;
- a budget and proof.

SwiftLaunch gets these with a 40-line `CLAUDE.md`, a shared settings file and a spending limit. ApexBank gets them with managed settings on 650 laptops, an AI gateway and private networking. It also has an eval suite (a set of tests for the AI) that model risk approves.

"You have 650 engineers," Vikram writes. "I have six. What can I learn from a bank?"

"What your first large customer will ask you," you write back. "And the bank can learn from you how fast a pilot (small trial) can be."

### What changes with scale

| Concern | SwiftLaunch | ApexBank | Chapter |
|---|---|---|---|
| **Choosing tools** | Vikram, in one afternoon | An architecture board, after a six-week comparison | [Ch 2](#agentic-stack) |
| **Where the model runs** | The Anthropic API, directly | Claude in Microsoft Foundry, hosted on Azure, behind an AI gateway | [Ch 2](#agentic-stack), [Ch 9](#agentic-enterprise) |
| **Context** | One `CLAUDE.md` that the team edits | Managed, project and path-based rules across 1,400 repos. Also uses internal documents as a source. | [Ch 4](#agentic-context) |
| **Tools** | A few MCP servers per engineer | A chosen list of MCP servers on Container Apps. The central team allows each one. | [Ch 5](#agentic-coding) |
| **Permissions** | A shared `.claude/settings.json` | Managed settings that lock permissions, hooks and MCP servers | [Ch 9](#agentic-enterprise) |
| **Identity and network** | GitHub accounts, API keys, the public internet | Entra ID, identities for services, Private Endpoints (private network addresses), build servers can't call out | [Ch 9](#agentic-enterprise) |
| **Cost control** | A monthly limit and a budget for each CI run | Token limits for each team at the gateway. Costs are billed to each team's budget. | [Ch 2](#agentic-stack), [Ch 10](#agentic-change-roi) |
| **Review capacity** | Everyone reviews. Vikram is the slowest point. | In the pilot, PRs went up about 68% and the queue reached 9 days. After the full launch, PRs went up 300% and the lead reviewer was exhausted. | [Ch 6](#agentic-testing-review), [Ch 10](#agentic-change-roi) |
| **Proof** | "It feels faster" | Eval suites, golden tasks (real tasks with a known good result) and DORA metrics (standard measures of delivery) for model risk | [Ch 12](#agentic-evals) |

> **Small team tip:** Don't copy ApexBank's controls because they look professional. Vikram's rule: "Add a guardrail in the week we need it, not the week we read about it." There is one exception. Anything that protects money or secrets goes in on day 1. For banks: a pilot team of 20 people *is* a small team. Start there.

## Meet the cast

"Nine names on my first morning," you say to Manoj. "Which ones do I have to remember?"

"None," says Manoj. "Remember what each of us worries about. The names come by themselves."

So read the last column first, and come back when you need a name. For example, Amit wants every new feature in the week it comes out. Vivek wants payments that are always correct. Both are right, but they don't read a diff in the same way.

Every person keeps the same role on every page. Other people appear only by role ("an auditor", "a payments developer").

### SwiftLaunch

| Character | Role | What they care about |
|---|---|---|
| **Vikram** | Co-founder and CTO. Still writes code every day. Your college friend. | Shipping fast without an outage at 1 a.m. A fixed AI budget. Asks you "how would you do X?" |
| **Sunita** | Co-founder and CEO. Product owner. | Demos and the product plan. Writes one-line requests like "add referrals". |
| **Amit** | Senior full-stack engineer. First in the team to love agents. | Speed, and every new feature in the week it comes out. Sometimes gives agents too much freedom. |
| **Pooja** | Front-end engineer | Diffs that are easy to read. She doubts agents at first, then becomes the team's best at writing context. |
| **Vivek** | Back-end engineer. Owns payments. | Correct handling of money: idempotency (safe to repeat), webhook signatures, refunds |
| **Ritu** | Owns CI/CD and the Azure setup | Passing pipelines, safe secrets, Container Apps versions, the Azure bill |
| **Rohan** | Junior engineer. Joins in month 2. | Learning fast. Agents make him useful in week one. That is both a risk and a chance. |

### ApexBank

| Character | Role | What they care about |
|---|---|---|
| **You** | The new Principal AI Engineering Architect | A controlled, measured path from shadow AI to agent-based delivery in 90 days |
| **Sandeep** | CIO. Senior sponsor of the project. | ROI numbers he can defend to the board |
| **Shweta** | CISO | Zero trust (check every request, trust nothing by default), data protection and audit. She asks "what happens when it's hacked?" |
| **Manoj** | Head of Platform Engineering and DevEx (developer experience). Your closest partner. | A paved road that developers choose because it's easier, not because they must |
| **Rekha** | Head of Model Risk and Compliance | Proof: a list of models, checks, repeatable results, supplier contract terms |
| **Arjun** | Principal engineer, core banking (.NET Framework and COBOL) | Not breaking 20-year-old code that moves money every night ([Ch 13](#agentic-legacy)) |
| **Kiran** | SRE lead (keeps systems running) | Fewer alerts at 3 a.m. No agent touches production without a person ([Ch 7](#agentic-deploy-sre)). |
| **Karan** | Senior developer, Payments. Wants to try new tools early. | Getting his team the tools they already want, in an approved way |
| **Deepak** | Staff engineer (very senior) and lead reviewer | Code quality. Becomes exhausted by the large number of AI-written PRs ([Ch 10](#agentic-change-roi)). |
| **Seema** | FinOps lead | Token budgets, forecasts and billing each team for its use |

## The crisis map

You don't have to read thirteen chapters to solve one problem. Jump to the trouble you have today. For example, if your PRs wait for days until somebody reviews them, go to Chapter 6.

> [!TIP]
> Read down the column that matches your size. Then open the chapter for the problem that sounds most like yours.

Every chapter starts with both organisations stuck on the same kind of problem, at different sizes.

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

"Thirteen problems," says Sandeep. "And how many of them go away if we buy a better model?"

"Read down our column and count," you say.

| Ch | Chapter | SwiftLaunch | ApexBank |
|---|---|---|---|
| 1 | [What is agentic development?](#agentic-what-is) | Amit's agent edits 41 files. The PR is poor work that nobody can review. Autocomplete helped, but the agent broke trust. | Three teams paste code into personal AI accounts. Nobody trusts it, the token bill has no budget, and results change each time. |
| 2 | [Choosing your stack](#agentic-stack) | Pick a stack (set of tools) in a week with no platform team. Claude Code direct or through Foundry. Budget limits. | A six-week comparison: data in Azure, Entra sign-in, MACC billing, private networking. The scorecard and cost per PR. |
| 3 | [Requirements and specs](#agentic-requirements) | Sunita's "add referrals" ships with no cases for fraud, self-referral or refunds | A transaction-limit rule gets lost between four teams. Claude and the Azure DevOps MCP server draft the PRD, stories, Gherkin and ADRs, and point out gaps. |
| 4 | [Context engineering](#agentic-context) | Agents keep using the old payments client. Everyone writes prompts differently. | 1,400 repos, with standards spread across wiki pages. Layered `CLAUDE.md`, skills, Foundry IQ search through MCP. |
| 5 | [Agentic coding and MCP](#agentic-coding) | Agents that work at the same time, in git worktrees, disturb each other | Read-only Azure SQL, Boards and Monitor logs as MCP servers on Container Apps behind APIM. Planner → Coder → Reviewer with the Agent SDK. |
| 6 | [Testing and review](#agentic-testing-review) | Made-up APIs break the build. PRs wait 2 days. | PRs wait 9 days for review. Generated tests, Claude in GitHub Actions and headless in Azure Pipelines, self-repairing CI with strict limits. |
| 7 | [Deployment and SRE](#agentic-deploy-sre) | A bad release at 1 a.m. and nobody is on call | Very many alerts at 3 a.m. Bicep with what-if, canary checks, an on-call agent that drafts an urgent fix PR for approval. |
| 8 | [The small-team playbook](#agentic-small-team) | Day 1 to day 30: shared `CLAUDE.md`, budget limits, training new people, a first DORA measurement | ApexBank studies the plan and learns which parts don't work for a bank |
| 9 | [The enterprise playbook](#agentic-enterprise) | The first large customer sends a list of security questions | Zero trust: Private Endpoints, Entra ID, Key Vault, APIM as AI gateway, sandboxes, managed settings, audit, IP (ownership) and licences |
| 10 | [Change, ROI and anti-patterns](#agentic-change-roi) | Work *feels* faster. Is it really? | PRs go up 300% after the launch and Deepak is exhausted. Pushback from people, real ROI, anti-patterns (common bad habits). |
| 11 | [Agent security](#agentic-security) | Hidden instructions in a GitHub issue make the sorting bot post a payments test key in public | A poisoned MCP tool description, the lethal trifecta (three risks together), confused deputies (a trusted agent that is tricked), supply chain |
| 12 | [Evaluating agents](#agentic-evals) | "Did the new `CLAUDE.md` help or hurt?" Nobody knows. | Model risk wants proof: eval suites from past PRs, golden tasks, a checked AI judge |
| 13 | [Legacy codebases](#agentic-legacy) | A two-year-old service that nobody remembers | Arjun's 20-year-old .NET Framework core and COBOL batch jobs |

> **Aha!** Read down ApexBank's column. Almost no crisis happens because the model is "not smart enough". The crises are about **context, permissions, identity, review capacity, proof and cost**. The model is the easy part. The system around it is the real work.

## The two target architectures

This is where both organisations end up. Don't worry if a box is new, because a later chapter explains it.

By Chapter 9, both organisations have a stable setup. A crisis introduces every box below.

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

1. **Claude Code on every laptop**, talking to the Claude API directly. Sonnet 5.5 does most coding. Opus 5.5 plans and reviews hard changes.
2. **Context in the repo**: `CLAUDE.md`, a few skills and hooks. The team reviews them like code, so every engineer's agent follows the same rules.
3. **Small PRs on GitHub**, one topic each. Anything that is not very simple gets a written plan.
4. **GitHub Actions** tests, builds and runs a Claude review with `anthropics/claude-code-action@v1`. Each run has a budget.
5. **Container Apps** runs web and API as revisions (saved versions). After a bad release, you can switch back in seconds.
6. **A fixed monthly limit** on AI spend. Vikram's dashboard shows the cost of each merged PR.

> **Small team tip:** One person can set all of this up in a week. Ritu did it in four days. If your "simple setup" needs a platform team, it isn't simple.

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

Follow one request. Karan asks Claude Code to draft a change to the transaction-limits service:

1. **Managed settings** go to every laptop (macOS domain `com.anthropic.claudecode`, Windows key `HKLM\SOFTWARE\Policies\ClaudeCode`). They fix the provider to Foundry and lock the permission rules. They allow only approved MCP servers and turn off bypass mode. Karan can't change them.
2. **Karan signs in with Entra ID.** His laptop holds no API keys.
3. **The request goes to Azure API Management**, the AI gateway (a checkpoint in front of the model). It checks his token and applies his team's `llm-token-limit`. It records the call and counts tokens, so Seema can bill the team.
4. **APIM sends it over a Private Endpoint** to Claude in Microsoft Foundry. The deployment is **"Hosted on Azure"**, so prompts and outputs stay in Azure. APIM signs in with its managed identity (an identity Azure manages, with no password).
5. **Tool calls** go to **MCP servers on Container Apps**, also behind APIM. Generated code runs in **dynamic sessions** (separate, closed test boxes), never on a shared build server.
6. **Everything is stored in Azure Monitor**: who asked, which model, how many tokens, which tools, which approvals.

```mermaid
sequenceDiagram
  participant Dev as Karan in Claude Code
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

> **Watch out!** "Hosted on Azure" doesn't mean Anthropic is not involved. There are two Foundry hosting options. Under **both**, Anthropic sells and runs the model. Anthropic is also an **independent data processor** (it handles your data under its own contract). This is under Anthropic's Commercial Terms and Data Processing Addendum. Microsoft runs Foundry, the servers and the billing. It lists Claude as a "Non-Microsoft Product". So Rekha and Shweta review **Anthropic's terms as well as Microsoft's**. ApexBank uses only "Hosted on Azure" deployments, because "Hosted on Anthropic infrastructure" may process data outside Azure.

> **Enterprise tip:** Claude in Foundry has **no built-in content filtering**. If your rules need a filter, add your own. For example, use Azure AI Content Safety or the APIM `llm-content-safety` policy (check Anthropic support). Chapter 9 shows the gateway rules.

## What "agentic" means in December 2026

"So an agent is a better autocomplete?" asks Sunita.

"Autocomplete waits for you," says Vikram. "An agent goes on while you get your coffee."

An **agent** is a model that runs in a loop:

- it reads the goal;
- it makes a plan;
- it **calls tools** (reads files, runs commands, asks other systems);
- it looks at the results and decides what to do next.

For example, Amit's agent got one line as its goal. It found 41 files, changed them, ran the tests and saw 14 of them fail. Then it decided alone what to do about that.

An agent stops when the goal is done, or when a limit stops it.

**Agentic development** means agents do real parts of the work. People set the goals, the limits and the check points. It is like a ladder with steps. It is not just on or off:

| Rung | What the AI does | Where the person is | Example |
|---|---|---|---|
| 0 · Autocomplete | Suggests the next lines | Checks every keystroke | Suggestions in the code editor |
| 1 · Chat | Answers and writes small pieces of code | Copies and checks everything | A chat window |
| 2 · Agent in your terminal | Reads the repo, edits, runs tests, asks before risky steps | Approves the plan and risky actions. Reviews the diff. | Claude Code in the command line or code editor |
| 3 · Background agent | Works on an issue alone and opens a PR | Reviews before merge (adding it to the main code) | Claude Code GitHub Action, Copilot coding agent |
| 4 · Multi-agent pipeline | Planner, coder and reviewer agents pass work to each other | Approves at fixed points: plan, merge, release | A custom flow on the Agent SDK |
| 5 · Autonomous operations | Finds, studies and fixes problems in production by itself | Sets the rules. Checks afterwards. | Rare, and only inside strict limits |

Amit jumped from rung (ladder step) 0 to rung 3 in one afternoon, with the permissions of rung 5. Chapter 1 shows how to climb in a planned way. It has its own ladder, only for what the agent may do. Its levels start with an L, from L0 to L4. So rung 3 here is not the same as L3 there.

From rung 2 upwards, every agent runs this loop. Look for the two ways out. One is the goal. The other is a limit, or a person who says stop:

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

These statuses change fast. Where a row says "check", read the current docs before you depend on it. (GA means generally available: ready for normal use. Preview and beta mean still in testing.)

| Building block | Status, December 2026 | Chapter |
|---|---|---|
| **Claude 5 models** | Fable 5.2 (`claude-fable-5-2`), Opus 5.5 (`claude-opus-5-5`), Sonnet 5.5 (`claude-sonnet-5-5`), Haiku 5.5 (`claude-haiku-5-5`). All have a 1M-token context window (how much the model can read at once) and up to 128K output tokens. | [Ch 2](#agentic-stack) |
| **Claude Code** | Command line, desktop app, web, VS Code and JetBrains. Short model names include `opusplan` (Opus plans, Sonnet does the work). Effort levels from `low` to `max`. | [Ch 1](#agentic-what-is), [Ch 5](#agentic-coding) |
| **Claude Code configuration** | `CLAUDE.md`, `.claude/rules/` for certain folders, skills, subagents (helper agents), hooks, plugins and marketplaces (places to get plugins) | [Ch 4](#agentic-context) |
| **Permissions and managed settings** | Allow, ask and deny rules. Six permission modes. An OS sandbox (closed box) for shell commands. Company-wide managed settings that users can't change. | [Ch 9](#agentic-enterprise) |
| **Headless and CI** | Headless means running with no screen or chat: `claude -p`. The GitHub Action is `anthropics/claude-code-action@v1`. **Azure Pipelines has no official integration**: run the command line tool headless yourself. | [Ch 6](#agentic-testing-review) |
| **Code review** | Three ways. The managed **Code Review** product (Team and Enterprise plans on GitHub; not for zero-data-retention or HIPAA organisations). `/code-review` on your machine. Or your own CI job. | [Ch 6](#agentic-testing-review) |
| **OpenTelemetry** | A standard for sending measurements. It covers sessions, tokens, estimated cost, lines, commits and PRs. Prompt text is hidden unless you turn it on. | [Ch 10](#agentic-change-roi), [Ch 12](#agentic-evals) |
| **MCP** | Spec (the written standard) **2026-07-28**. Streamable HTTP (HTTP+SSE is deprecated, meaning old and to be removed). OAuth 2.1. Anthropic gave it to the **Agentic AI Foundation** under the Linux Foundation (announced 9 December 2025). | [Ch 5](#agentic-coding), [Ch 11](#agentic-security) |
| **Claude Agent SDK** | Python `claude-agent-sdk`, TypeScript `@anthropic-ai/claude-agent-sdk`. Its old name was Claude Code SDK. It gives you Claude Code's loop, tools, hooks and MCP as a library. | [Ch 5](#agentic-coding), [Ch 7](#agentic-deploy-sre) |
| **Claude Managed Agents** | Beta. Anthropic runs the loop for you, with a sandbox that they manage or you host. Not on Foundry. Not ZDR-eligible unless you host it yourself. | [Ch 2](#agentic-stack) |
| **Claude in Microsoft Foundry** | Opus 5.5, Sonnet 5.5, Haiku 5.5 and older models. Fable 5.x only on Anthropic infrastructure (preview). Some need special access. Two hosting options; Global Standard and Data Zone Standard (US). You need an Azure Marketplace subscription. Billed in Claude Consumption Units. Counts towards MACC. | [Ch 2](#agentic-stack), [Ch 9](#agentic-enterprise) |
| **APIM as AI gateway** | `llm-token-limit` supports the Anthropic Messages API on v2 tiers. For other `llm-` policies: check. APIM can offer REST APIs as MCP servers and control existing ones. | [Ch 9](#agentic-enterprise) |
| **Container Apps dynamic sessions** | Pools for running code or your own containers, separated by Hyper-V (virtual machines). GA status is different for each pool type, so check. | [Ch 9](#agentic-enterprise) |
| **Azure DevOps MCP Server** | Remote at `https://mcp.dev.azure.com/{organization}` (Entra sign-in; Claude Code needs your own Entra app registration). Or local `npx @azure-devops/mcp`. Check GA status. | [Ch 3](#agentic-requirements), [Ch 5](#agentic-coding) |
| **Azure MCP Server** | Tools are off by default. Uses Entra ID and RBAC. | [Ch 5](#agentic-coding) |
| **Foundry IQ (Azure AI Search)** | Knowledge bases with agent-style search are GA, with some parts in preview. Search that respects each user's access rights is partly in preview. | [Ch 4](#agentic-context) |
| **Claude in GitHub Copilot** | You can select Claude models in Copilot, including the coding agent, after admins turn on the model rules | [Ch 2](#agentic-stack) |
| **Azure SRE Agent** | Microsoft's managed SRE agent, with Review or Autonomous modes. Check status. | [Ch 7](#agentic-deploy-sre) |
| **Microsoft Entra Agent ID** | Identities for AI agents. Some features need an Agent 365 licence. Check status. | [Ch 9](#agentic-enterprise) |

Don't build new work on these:

- **GitHub Copilot Workspace** (a technical preview that GitHub ended in 2025; check);
- MCP's **HTTP+SSE transport**;
- the old name "Claude Code SDK".

| Model | List price per million tokens (input / output) | Typical job |
|---|---|---|
| Haiku 5.5 | From $0.10 / $0.50 | Sorting issues, shortening logs, labelling PRs |
| Sonnet 5.5 | $2 / $10 | Most coding and test writing |
| Opus 5.5 | $4 / $20 | Hard planning, architecture, careful review |
| Fable 5.2 | $8 / $40 | The hardest and longest thinking (on Foundry: Anthropic infrastructure only, preview) |

**These are list prices on the Claude API in December 2026. Check current pricing. Foundry bills in Claude Consumption Units.** The [evaluation matrix](#agentic-scorecard) turns them into cost per merged PR.

> **Watch out!** Know what happens to your data by default.
>
> - The commercial API keeps data for 30 days by default.
> - **Zero data retention (ZDR)** means data is not kept. You arrange it per organisation through Anthropic's account team.
> - Some of the newest models (Fable, for example) require 30-day retention. So check if you can use ZDR.
> - Anthropic doesn't train on commercial data unless the customer agrees.
> - Claude Code keeps chat records on your machine in `~/.claude/projects/` for 30 days by default (`cleanupPeriodDays`).
> - Before it fetches a web page, its WebFetch tool sends the site name to api.anthropic.com, unless `skipWebFetchPreflight` is `true`.

## How every chapter works

"I like the stories," says Karan. "But where's the file that I can copy?"

"In step 4," you say. "Read step 3 before you copy it. It tells you what the file costs a team of your size."

Chapters 1 to 13 use the same **four steps**. Each step shows **both tracks** (SwiftLaunch and ApexBank). Once you know the steps, you find things quickly. For example, if your meeting starts in ten minutes, read step 1 and the key takeaways.

```mermaid
flowchart LR
  B["1 · The bottleneck<br/>both tracks hit a wall"] --> H["2 · How the agentic solution works<br/>plain English and HITL boundaries"]
  H --> T["3 · The trade-offs<br/>small team vs enterprise"]
  T --> P["4 · The Claude and Azure blueprint<br/>config, code and guardrails"]
  P -.->|"the next crisis"| B
```

| Step | What you get |
|---|---|
| **1 · The bottleneck** | The same crisis for SwiftLaunch and for ApexBank, with times, numbers and talk between people. (A bottleneck is the point that slows everything down.) |
| **2 · How the agentic solution works** | Plain English, comparisons, flow diagrams, and exactly where a person checks the work (**human-in-the-loop, HITL**), and why |
| **3 · Small team vs enterprise** | For each track: problems, options, how to choose, good points, bad points and hidden costs |
| **4 · The Claude + Azure blueprint** | Working `CLAUDE.md`, settings, `.mcp.json`, hooks, skills, pipeline YAML, Bicep, APIM policies, Agent SDK code and a list of safety checks |

Each chapter ends with these parts:

- **war stories** (real cases where things went wrong);
- an **interview corner** that links to the [interview bank](#agentic-interview-tier1);
- **key takeaways** and **sources**.

You'll also see these boxes:

- **Aha!** (the main idea);
- **Watch out!** (the trap);
- **Small team tip** and **Enterprise tip** (what changes with size);
- **Try this yourself** (an experiment);
- **Mini-challenge** (a question with a hidden answer);
- **Production war story** (what happened when someone got it wrong).

## Choose your reading path

"Everybody starts with the security chapter," says Shweta.

"Then my developers never get to the second one," says Manoj.

That's why there are five paths. Pick the one that matches your job. For example, Shweta opens Chapter 11 almost at once. Vikram opens it before his agents read public issues.

**Path 1 · Startup CTO (Vikram's path).**

- First: this page and the SwiftLaunch parts of the [evaluation matrix](#agentic-scorecard).
- Then, for your 30-day plan: [Ch 1](#agentic-what-is), [Ch 2](#agentic-stack) and [Ch 8](#agentic-small-team).
- As you set each piece up: [Ch 4](#agentic-context), [Ch 6](#agentic-testing-review) and [Ch 7](#agentic-deploy-sre).
- Before agents read public issues: [Ch 11](#agentic-security).
- In the week a customer sends security questions: [Ch 9](#agentic-enterprise).

**Path 2 · Enterprise platform team (Manoj's path).** About six weeks:

| Week | Read | Produce |
|---|---|---|
| 1 | This page, [Ch 1](#agentic-what-is), [Ch 2](#agentic-stack), the [evaluation matrix](#agentic-scorecard) | Must-have rules, weights and golden tasks for your tool comparison |
| 2 | [Ch 9](#agentic-enterprise), [Ch 11](#agentic-security) | A target design and a threat model (list of attacks) that your CISO will approve |
| 3 | [Ch 4](#agentic-context), [Ch 5](#agentic-coding) | Managed `CLAUDE.md`, a layout for rules, your first controlled MCP server |
| 4 | [Ch 3](#agentic-requirements), [Ch 6](#agentic-testing-review), [Ch 7](#agentic-deploy-sre) | A headless review job in Azure Pipelines with strict limits |
| 5 | [Ch 12](#agentic-evals), [Ch 10](#agentic-change-roi) | An eval suite and a starting ROI measurement before the pilot starts |
| 6 | [Ch 8](#agentic-small-team), [Ch 13](#agentic-legacy) | A pilot plan for one team, and a plan for the old systems |

**Path 3 · Individual developer.**

- [Ch 1](#agentic-what-is): the loop and the ladder.
- [Ch 4](#agentic-context): a `CLAUDE.md` that really changes what the agent does.
- [Ch 5](#agentic-coding): plan mode, subagents, worktrees, MCP.
- [Ch 3](#agentic-requirements): write the spec before the code.
- [Ch 6](#agentic-testing-review): tests, and reviewing what the agent wrote.

Keep the [cheat sheet](#agentic-scorecard) open.

**Path 4 · Security, risk and compliance (Shweta's and Rekha's path).**

- First: [the two architectures](#h-the-two-target-architectures) and the data warning above.
- Then: [Ch 11](#agentic-security) and [Ch 9](#agentic-enterprise).
- [Ch 2](#agentic-stack): hosting options and data processors.
- [Ch 12](#agentic-evals): what proof looks like.
- [Ch 10](#agentic-change-roi): bad habits that create risk but look like progress.

**Path 5 · Interview prep in three weeks.**

| Week | Read | Practise |
|---|---|---|
| 1 | This page, the [evaluation matrix](#agentic-scorecard), Chapters [1](#agentic-what-is), [2](#agentic-stack), [4](#agentic-context), [5](#agentic-coding) | Answer [Tier 1](#agentic-interview-tier1) aloud, five questions a day |
| 2 | Chapters [3](#agentic-requirements), [6](#agentic-testing-review), [7](#agentic-deploy-sre), [8](#agentic-small-team), [12](#agentic-evals) | [Tier 2](#agentic-interview-tier2). Draw Planner → Coder → Reviewer from memory. |
| 3 | Chapters [9](#agentic-enterprise), [10](#agentic-change-roi), [11](#agentic-security), [13](#agentic-legacy) | [Tier 3](#agentic-interview-tier3). Draw ApexBank's design in 15 minutes and explain why each box is there. |

> **Try this yourself:** Close this page and draw both target designs from memory. Each box you missed shows a chapter to read first.

## Your lab kit

This is an optional practice setup. You can read without it, but you learn faster when you try things.

> [!WARNING]
> An Azure budget only sends alerts. It doesn't stop spending, so delete test resources when you finish.

This lab kit (practice setup) costs a few dollars a month, inside the budgets below.

This is how the five pieces fit together:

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

You need git and a current LTS (long-term support) version of Node.js.

```bash
npm install -g @anthropic-ai/claude-code
cd ~/code/your-practice-repo
claude            # starts a session and asks you to sign in
```

In the session, try these commands:

- `/init` writes a first `CLAUDE.md` from your repo;
- `/status` shows the model, provider and account;
- `/memory` shows the memory files that are loaded.

The VS Code and JetBrains add-ons use the same settings files.

### 2. A starter CLAUDE.md and settings file

Replace the `/init` draft with something short and exact. This is Pooja's first version for SwiftLaunch. Chapter 4 makes it better:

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
  The legacy payments client is deprecated. Ask Vivek before changing payments.
- Never read or print .env files, keys or tokens.
- Before you say you're done, run tests and lint for every package you touched.
```

Then commit `.claude/settings.json` to git. Now every engineer's agent starts with the same rules. Claude checks deny rules first, then ask rules, then allow rules. The first match wins.

```json
{
  "permissions": {
    "allow": ["Bash(npm run test *)", "Bash(npm run lint *)", "Bash(git diff *)"],
    "ask": ["Bash(git push *)"],
    "deny": ["Read(./.env)", "Read(./.env.*)", "Bash(curl *)"]
  }
}
```

This is the check for one tool call, using the rules above:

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

> **Aha!** "Write clean code" changes nothing. "Payments uses `PaymentsClientV2` only" changes everything. It is a fact that the model can't guess.

> **Watch out!** Never use `bypassPermissions` mode (no permission checks) outside a throw-away sandbox with limited network access. Every chapter repeats this rule.

### 3. Your first MCP server

A project MCP server is set up in `.mcp.json` in the top folder of the repo. `${VAR}` reads the secret from your environment, so it stays out of git:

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

You can also add servers from the command line:

```bash
# Remote, over Streamable HTTP (local scope is the default)
claude mcp add --transport http github https://api.githubcopilot.com/mcp/ \
  --header "Authorization: Bearer $GITHUB_PAT"

# Local stdio: the Azure DevOps MCP server for the ApexBank track
# (check its README for current arguments and sign-in options)
claude mcp add ado -- npx -y @azure-devops/mcp your-org

claude mcp list
```

Run `/mcp` in a session to see the status of each server and to finish OAuth sign-in. Headless runs can't finish OAuth. So CI uses tokens from a secret store.

> **Try this yourself:** Ask Claude Code: "Summarise the three oldest open issues and suggest the smallest safe first task." Watch which tools it calls. Notice that it asks before anything that writes.

### 4. Optional: route Claude Code through Microsoft Foundry

To follow the ApexBank track for real:

- Deploy Claude in a Foundry resource. You need an Azure Marketplace subscription, and some models need special access.
- Give yourself the **Foundry User** or **Cognitive Services User** role on it.

Then run:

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

> **Watch out!** Foundry deployments hosted on Azure do not accept the Files API, code execution, API Agent Skills or programmatic tool calling. Claude Managed Agents isn't supported on Foundry. Claude Code's telemetry (usage data), error reporting and `/feedback` are off by default there. Everyday Claude Code work is fine. But check these limits before you design around those features.

### 5. An Azure sandbox subscription with budgets

Use a **separate subscription** for experiments. Then set a budget on it. A budget only **sends alerts**. It doesn't stop spending. So delete resource groups when you finish.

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

Limit model spend too:

- pass `--max-budget-usd` on every headless `claude -p` run;
- on the Anthropic API, set a workspace spend limit in the Claude Console (check the current options);
- on Foundry, spend shows in Azure Cost Management with everything else.

> **Small team tip:** Ritu's lab rule: every experiment gets a resource group with a tag for its owner and a delete-by date. On Friday afternoon, she deletes anything past its date.

## The master table of contents

You know the first story now. Go down the middle column, and stop where a line sounds like your own week.

| Page | The crisis that starts it | What you'll learn |
|---|---|---|
| [The SwiftLaunch and ApexBank story](#agentic-story) | A 41-file PR and a shadow-AI report in one week | The people, the map, both designs, the lab kit (you are here) |
| [Evaluation matrix and cheat sheet](#agentic-scorecard) | "Which tools?" answered in a week, or in six | The weighted scorecard, a comparison plan, cost per PR, decision trees, the cheat sheet |
| **Part 1 · Strategy and foundations** | | |
| [Ch 1 · What is agentic development?](#agentic-what-is) | Amit's 41 files; three teams' shadow AI | The ladder of agent freedom, the agent loop, where people belong |
| [Ch 2 · Choosing and evaluating your stack](#agentic-stack) | Choose tools in a week; a six-week comparison | Claude Code, Agent SDK, Foundry or direct API; data processors; budgets |
| **Part 2 · The agentic SDLC** | | |
| [Ch 3 · Requirements and spec-driven development](#agentic-requirements) | "Add referrals"; a rule lost between four teams | PRDs, stories, Gherkin and ADRs with Claude and Azure Boards |
| [Ch 4 · Context engineering and CLAUDE.md](#agentic-context) | The old client comes back; standards spread across 1,400 repos | Layered `CLAUDE.md`, rules, skills, Foundry IQ search |
| [Ch 5 · Agentic coding, multi-agent workflows and MCP](#agentic-coding) | Agents that collide; controlled access to bank systems | Worktrees, subagents, MCP on Container Apps, Planner → Coder → Reviewer |
| [Ch 6 · Testing, self-healing builds and code review](#agentic-testing-review) | Made-up APIs; a 9-day review queue | Generated tests, Claude in Actions and Azure Pipelines, self-repairing CI with limits |
| [Ch 7 · Deployment, SRE and incident response](#agentic-deploy-sre) | A bad release at 1 a.m.; very many alerts at 3 a.m. | Bicep what-if, canary checks, an on-call agent, compared with Azure SRE Agent |
| **Part 3 · Scaling and governance** | | |
| [Ch 8 · The small-team playbook](#agentic-small-team) | SwiftLaunch's first 30 days | Shared settings, budget limits, training Rohan, a DORA starting point |
| [Ch 9 · The enterprise playbook](#agentic-enterprise) | A list of security questions; zero trust for 650 engineers | Private Endpoints, Entra, APIM gateway, sandboxes, managed settings, audit |
| [Ch 10 · Change management, ROI and anti-patterns](#agentic-change-roi) | "It feels faster"; Deepak is exhausted | Tired reviewers, real ROI, a list of bad habits |
| **Part 4 · Going deeper** | | |
| [Ch 11 · Agent security and the threat model](#agentic-security) | An issue with hidden instructions; a poisoned MCP tool | The lethal trifecta, confused deputies, OWASP LLM Top 10, supply chain |
| [Ch 12 · Evaluating agents and measuring quality](#agentic-evals) | "Did `CLAUDE.md` help?"; model risk wants proof | Eval suites, golden tasks, tests that catch prompt changes, checked AI judges |
| [Ch 13 · Agents on legacy codebases](#agentic-legacy) | A forgotten service; Arjun's 20-year-old core | Understanding old code, characterisation tests, replacing old code step by step |
| **Part 5 · Interview bank** | | |
| [Tier 1](#agentic-interview-tier1) · [Tier 2](#agentic-interview-tier2) · [Tier 3](#agentic-interview-tier3) | | Workflows, context and MCP; CI/CD, evals and rollout; platform, security, rules and cost |

Related Learning Lab pages: [Foundry Agent Service](#azure-agents), [prompt engineering](#azure-prompt-engineering), [tokens and cost](#azure-tokens-cost) and [RAG with Azure AI Search](#azure-rag-search). Also [Content Safety and evaluation](#azure-production), [managed identity, Key Vault and private networking](#services-security) and [blue-green and canary deployments](#services-deployments). Also [observability](#services-observability) and [resilience](#sd-resilience).

## Vocabulary

| Term | Plain-English meaning | Chapter |
|---|---|---|
| **Agent** | A model in a loop that plans, uses tools and acts on the results to reach a goal | [Ch 1](#agentic-what-is) |
| **Agentic loop** | Collect context, act with a tool, check the result, repeat | [Ch 1](#agentic-what-is) |
| **Tool use** | The model asks your code to run a function, then reads the result | [Ch 1](#agentic-what-is) |
| **Harness** | The software that runs the loop, runs tools and manages context. Claude Code is one. | [Ch 2](#agentic-stack) |
| **HITL** | Human in the loop: a person approves or reviews at a fixed check point | [Ch 1](#agentic-what-is) |
| **Shadow AI** | AI tools used at work without approval, where security can't see them | [Ch 1](#agentic-what-is) |
| **Permission mode** | How much Claude Code may do without asking, from `plan` to `bypassPermissions` | [Ch 1](#agentic-what-is) |
| **MCP** | Model Context Protocol: an open standard that connects agents to tools, data and prompts | [Ch 5](#agentic-coding) |
| **MCP server** | A program that offers tools, resources or prompts to agents over MCP | [Ch 5](#agentic-coding) |
| **Context window** | Everything the model can see at once. 1M tokens for the Claude 5 models. | [Ch 4](#agentic-context) |
| **Context rot** | Quality drops as the context fills with old or useless material | [Ch 4](#agentic-context) |
| **Context engineering** | Deciding what the agent sees, when, and in what form | [Ch 4](#agentic-context) |
| **CLAUDE.md** | A Markdown memory file that every Claude Code session loads | [Ch 4](#agentic-context) |
| **Skill** | Instructions and files packed together. The agent loads them when a task needs them. | [Ch 4](#agentic-context) |
| **Hook** | Your script that runs at a set moment and can block or allow an action | [Ch 4](#agentic-context) |
| **Subagent** | A helper agent for one kind of work, with its own context, tools and instructions | [Ch 5](#agentic-coding) |
| **Git worktree** | A second working folder on another branch, so agents working at the same time don't collide | [Ch 5](#agentic-coding) |
| **Headless mode** | Running Claude Code without a chat, using `claude -p` | [Ch 6](#agentic-testing-review) |
| **Spec-driven development** | Agree on requirements, acceptance tests and decisions before agents write code | [Ch 3](#agentic-requirements) |
| **ADR** | Architecture Decision Record: a decision, why it was made and what follows from it | [Ch 3](#agentic-requirements) |
| **Self-healing CI** | An agent that studies a failed build and suggests a fix, within strict limits | [Ch 6](#agentic-testing-review) |
| **Managed settings** | Company-wide Claude Code settings that users and projects can't change | [Ch 9](#agentic-enterprise) |
| **AI gateway** | A server in front of models and tools that checks identity, limits tokens and records calls | [Ch 9](#agentic-enterprise) |
| **Chargeback** | Billing AI use to the team that used it. (Showback only shows them the cost.) | [Ch 9](#agentic-enterprise) |
| **Dynamic sessions** | Separate Container Apps sandboxes for running code that AI wrote | [Ch 9](#agentic-enterprise) |
| **ZDR** | Zero data retention: prompts and outputs aren't stored after the reply | [Ch 2](#agentic-stack) |
| **Data processor** | A company that handles data for you under a contract. Anthropic is one for Claude in Foundry. | [Ch 2](#agentic-stack) |
| **CCU** | Claude Consumption Units: the unit Foundry uses to bill Claude | [Ch 2](#agentic-stack) |
| **MACC** | Microsoft Azure Consumption Commitment: money you promised to spend on Azure. Allowed spend counts towards it. | [Ch 2](#agentic-stack) |
| **DORA metrics** | How often you release, how long a change takes, how often releases fail, how fast you recover | [Ch 8](#agentic-small-team) |
| **Review fatigue** | Reviewers get so many AI-written PRs that review quality becomes very poor | [Ch 10](#agentic-change-roi) |
| **Cost per merged PR** | All AI spend in a period, divided by the PRs that were really merged | [Evaluation matrix](#agentic-scorecard) |
| **Prompt injection** | Text from an untrusted source that tries to give the agent instructions | [Ch 11](#agentic-security) |
| **Lethal trifecta** | Private data + untrusted content + a way to send data out (Simon Willison, 2025) | [Ch 11](#agentic-security) |
| **Confused deputy** | A trusted agent is tricked into using its permissions for someone else | [Ch 11](#agentic-security) |
| **Golden task** | A real past task with a known good result, used to test agents again and again | [Ch 12](#agentic-evals) |
| **LLM-as-judge** | A model that scores outputs against a list of rules, checked against human scores | [Ch 12](#agentic-evals) |
| **Characterisation test** | A test that records what old code does today, so you notice any change in behaviour | [Ch 13](#agentic-legacy) |

## A promise before you begin

Some people say agents will replace engineers next year. Others say agents are only autocomplete with good advertising. Both groups make the same mistake. They talk about the model and ignore **the system around it**. This section is about that system. It makes four promises:

1. **Problem first.** Every tool, file and Azure service appears because a crisis needed it.
2. **Both sizes, every time.** You'll see what six people do and what 650 people do, and why.
3. **People where it matters.** Agents do more of the typing. People keep the risky decisions: what to build, merge, release and trust.
4. **Proof, not feelings.** We use cost per merged PR, change failure rate, review time and eval scores, not "it feels faster". For example, "3× faster" is a nice sentence for investors, but somebody must be able to count it. If something can't be measured yet, we say how you would measure it.

By the end you'll be able to:

- set up Claude Code for a small team in a week;
- design a zero-trust agent platform on Azure that a CISO will approve;
- run a fair comparison of tools;
- build your own agents with the Agent SDK;
- protect them against prompt injection;
- prove ROI to a board.

It's Monday morning. Shweta's ninety days have started. Vikram is already typing his next question. Amit's undone PR is still in SwiftLaunch's history. Now let's find out what "agentic" should have meant. Go to [Chapter 1](#agentic-what-is).

## Check your knowledge

**1. What was SwiftLaunch's problem with the 41-file pull request?**

<details><summary>Show answer</summary>

The tool could do the work, but it had too much freedom and too little context. Nobody could trust the result.

</details>

**2. What does the page mean by a "paved road"?**

<details><summary>Show answer</summary>

An easy, approved way of working. It has clear context, limited tools, people at the risky decisions and measurement.

</details>

**3. Why follow both a small team and a bank?**

<details><summary>Show answer</summary>

The principles are the same at any size, but the methods are different. Ideas can also move from one to the other.

</details>

## Summary

- SwiftLaunch had too much agent freedom and too little context.
- ApexBank had no approved tool, so people used personal AI accounts.
- The fix is a paved road, not a ban and not "allow everything".
- Agents do more of the typing, while people keep the risky decisions.
- Judge results with measures such as cost per merged PR and review time.

## Next steps

- [Chapter 1 · What is agentic development?](#agentic-what-is)
- [Chapter 2 · Choosing and evaluating your Claude and Azure stack](#agentic-stack)
- [The agentic stack evaluation matrix and cheat sheet](#agentic-scorecard)

## Sources

- Claude Code docs: [overview](https://code.claude.com/docs/en/overview), [settings](https://code.claude.com/docs/en/settings), [memory](https://code.claude.com/docs/en/memory), [MCP](https://code.claude.com/docs/en/mcp), [hooks](https://code.claude.com/docs/en/hooks), [subagents](https://code.claude.com/docs/en/sub-agents), [skills](https://code.claude.com/docs/en/skills), [sandboxing](https://code.claude.com/docs/en/sandboxing), [headless mode](https://code.claude.com/docs/en/headless), [GitHub Actions](https://code.claude.com/docs/en/github-actions), [monitoring](https://code.claude.com/docs/en/monitoring-usage), and third-party providers including Microsoft Foundry ([docs home](https://code.claude.com/docs))
- Claude Agent SDK: [overview](https://code.claude.com/docs/en/agent-sdk/overview)
- Claude Developer Platform: [models](https://platform.claude.com/docs/en/about-claude/models/overview), [pricing](https://platform.claude.com/docs/en/about-claude/pricing), [Claude in Microsoft Foundry](https://platform.claude.com/docs/en/build-with-claude/claude-in-microsoft-foundry)
- Model Context Protocol: [specification 2026-07-28](https://modelcontextprotocol.io/specification/2026-07-28); the Agentic AI Foundation announcement ([Linux Foundation](https://www.linuxfoundation.org/))
- Microsoft Learn: [Microsoft Foundry](https://learn.microsoft.com/azure/ai-foundry/), [AI gateway in API Management](https://learn.microsoft.com/azure/api-management/genai-gateway-capabilities), [llm-token-limit policy](https://learn.microsoft.com/azure/api-management/llm-token-limit-policy), [Container Apps dynamic sessions](https://learn.microsoft.com/azure/container-apps/sessions), [cost budgets](https://learn.microsoft.com/azure/cost-management-billing/costs/tutorial-acm-create-budgets), [Microsoft Entra](https://learn.microsoft.com/entra/)
- [Azure DevOps MCP Server on GitHub](https://github.com/microsoft/azure-devops-mcp); [GitHub Copilot docs](https://docs.github.com/copilot); [anthropics/claude-code-action](https://github.com/anthropics/claude-code-action)
- [DORA research](https://dora.dev), including its work on AI-assisted development; "The SPACE of Developer Productivity", [ACM Queue, 2021](https://queue.acm.org/detail.cfm?id=3454124)
- [OWASP Top 10 for LLM Applications](https://genai.owasp.org/llm-top-10/); Simon Willison, ["The lethal trifecta for AI agents"](https://simonwillison.net/2025/Jun/16/the-lethal-trifecta/) (2025)
