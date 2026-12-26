---
title: Chapter 2 · Choosing and evaluating your Claude and Azure stack
track: Agentic SDLC
date: 2026-12-01
summary: The full option space for an agentic SDLC on Claude and Azure (Claude Code, MCP, the Agent SDK, Claude in Microsoft Foundry, the Anthropic API, Azure API Management, GitHub and Azure DevOps), an eight-criterion scorecard, and how a startup decides in a week while a bank runs a six-week bake-off.
---

Sandeep asks one short question in a meeting: "Which AI should we use?" Shweta talks about data, Seema about the bill, Manoj about the code in Azure DevOps, Rekha about contracts, and Karan about his phone. All five are right, and the question is still open. After this chapter, you can take such a question apart and compare the options with facts.

## Learning objectives

After reading this page, you'll be able to:

- Explain the five layers of a Claude and Azure stack.
- Compare the places where Claude can run.
- Choose tools with must-pass gates first and a scorecard second.
- Explain why cost per PR tells you more than cost per token.

## In short

"Claude on Azure" isn't one product. It is a set of five decisions:

1. **Where developers work.**
2. **Where your own agents run.**
3. **Where the model runs.**
4. **Whether a gateway (one checkpoint) sits in front.**
5. **Which SDLC hub (GitHub or Azure DevOps) connects it all.**

This chapter:

- shows every option;
- gives you a scorecard with eight criteria: speed, context handling, tool-use reliability, security and zero data retention, data residency, cost per PR, company rules and developer experience;
- shows SwiftLaunch deciding in one week, and ApexBank running a six-week bake-off (a fair test of the options);
- ends with working setups for both, and a small test program that turns "which is better?" into numbers.

> **Related tracks:** [Azure Services Field Guide: Ch 8 · AI and data analytics services](#azs-ai-data).

## Words you need

| Word | Simple meaning |
|---|---|
| Stack | The set of tools and services you choose to work together |
| Gateway | A checkpoint that every model call passes through |
| Foundry | Microsoft's Azure service that offers AI models |
| Data residency | Where your data is processed and stored |
| ZDR (zero data retention) | The provider does not keep your data after the reply |
| Data processor | A company that handles your data for you under a contract |
| Entra ID | Microsoft's sign-in and identity service |
| Private Endpoint | A private network address for a cloud service |
| MACC | Money your company has promised to spend on Azure |
| Token | A small piece of text. AI use is priced per token. |
| Golden task | A real past task with a known good result, used for testing |
| Headless | Running Claude Code with no chat screen, with `claude -p` |
| ADR | A short written record of a decision and the reason |
| Gate | A must-pass rule. Failing it removes an option. |

## The bottleneck

Both teams have finished a first trial, and now they must choose for real. One has five days. The other has 23 people in a meeting.

### SwiftLaunch

**Week 2, Monday, 09:30.** "The redo" from Chapter 1 worked. There were six small sign-in PRs, and each was reviewed in under half an hour. Sunita, the CEO, now believes in it.

She gives Vikram two things: **one week** to choose a setup, and a **fixed AI budget of $1,500 a month, everything included, CI too**.

By 10:15 the whiteboard has nine items on it:
- Claude Code with **Team plan seats** (a fixed price per person), or everyone with **API keys**?
- Ritu: "We're on Azure anyway. Shouldn't we go through **Microsoft Foundry**?"
- Amit: "**Fable 5.2** for everything. It's the best model."
- Vivek: "Nothing touches payments without a person. I don't care which model."
- The **Claude Code GitHub Action** for `@claude` mentions?
- The managed **Code Review** product?
- The **GitHub Copilot coding agent**, which can use Claude models?
- **Claude Managed Agents**?
- An **MCP server** for GitHub so the agent can read issues?

**Wednesday, 16:40.** Ritu is checking the week's receipts when one line in the Anthropic Console (the account website) makes her stop. Amit's test workflow runs Claude on **every push to every branch**, with no limit on turns or money.

It has run 41 times since yesterday and spent **$63**. That is 4% of the month's budget in one day, on a branch nobody will merge.

That evening, Vikram messages you:

> **Vikram:** No platform team, one week, $1,500 a month. Which of these nine things do I actually need? And how do I stop a robot spending our month's budget overnight?

### ApexBank

**Week 3.** The approved trial (pilot) from Chapter 1 is running. 40 engineers use Claude Code with a trial Foundry resource, with strict managed settings. It goes so well that Sandeep, the CIO, wants a long-term decision. He gives you **six weeks** to bring a written decision (a memo) to the board's technology committee.

The first meeting of the steering group has 23 people. The purchasing team brings a list of requirements with **47 rows**. Most of them can't be scored ("Solution must be enterprise-grade"). After 90 minutes, five rules that can't change appear, each with an owner:

1. **Data stays in Azure.** Prompts contain code. Code sometimes contains test data that looks very like customer data. (Shweta, CISO.)
2. **Entra ID sign-in.** No shared API keys on laptops or in pipelines. (Shweta.)
3. **MACC billing.** ApexBank has a Microsoft Azure Consumption Commitment (a promise to spend an amount on Azure). Sandeep wants AI spend to count towards it, not a new supplier contract. (Seema, FinOps.)
4. **Private networking.** Private Endpoints only. The Azure Pipelines build servers have **no direct internet access**. (Manoj, Head of Platform Engineering.)
5. **Model-risk proof.** Fixed model versions, a validation report (a report that shows the model was checked) and proof that results are stable enough to rely on. (Rekha, Head of Model Risk and Compliance.)

Then come the questions nobody can answer:
- Seema: "What does an agent-assisted pull request **cost**? Not per token. Per PR."
- Rekha: "If we buy Claude through Azure, is Microsoft our only data processor?"
- Manoj: "Azure DevOps is our hub. 1,400 repos aren't moving to GitHub. What works with that?"
- Karan, the Payments developer from the trial: "Whatever we choose, if it's slower than my phone, people will go back to their phones."

You have six weeks, and a room full of people who can each block one thing.

> **Aha!** Both teams ask the same question at different sizes: **what are the options, and how do we compare them with facts, not opinions?** SwiftLaunch needs an answer by Friday. ApexBank needs one that an auditor can read. The method is the same. Only the level of care changes.

## How the agentic solution works

First the five layers, then the scores. Nobody has to decide it all in one meeting.

**Think of it like this:** choosing a stack is like planning a journey. You pick the car, the road and the checkpoints separately. A good choice for one does not decide the others.

> [!IMPORTANT]
> Check every option against your must-pass rules before you score it. A high score can't rescue an option that breaks a rule.

### The stack in five layers

**In plain English:** "which AI should we use?" is really five separate questions. Answer them one at a time, and each answer gets easier. Answer them as one, and you argue about models while the real problem is a contract.

**The everyday comparison:** starting a delivery business.

| In the business | In the stack |
|---|---|
| The **vehicles** your drivers use | The tools developers work in |
| Also running **robot vans** on fixed routes | Your own agents |
| **Which warehouse** supplies the goods | Where the model runs, and under whose contract |
| A **toll gate** that counts and controls every trip | The AI gateway |
| The **road network** | Your SDLC hub |

```mermaid
flowchart TB
  subgraph S["Where work happens"]
    CC["Claude Code<br/>CLI, IDE, desktop, web"]
    SDK["Claude Agent SDK<br/>your own internal agents"]
    CI["CI agents<br/>GitHub Action or headless CLI"]
  end
  subgraph G["Optional AI gateway"]
    APIM["Azure API Management<br/>sign-in, token limits, numbers"]
  end
  subgraph M["Where Claude runs"]
    API["Anthropic API<br/>Anthropic infrastructure"]
    FA["Microsoft Foundry<br/>hosted on Azure"]
    FB["Microsoft Foundry<br/>hosted on Anthropic infrastructure"]
  end
  subgraph H["SDLC hub, reached through MCP"]
    GH["GitHub<br/>repos, Actions, issues"]
    ADO["Azure DevOps<br/>Boards, Repos, Pipelines"]
  end
  CC --> APIM
  SDK --> APIM
  CI --> APIM
  APIM --> API
  APIM --> FA
  APIM --> FB
  CC -.->|"MCP"| GH
  CC -.->|"MCP"| ADO
```

The gateway is optional: every tool can also talk to a model address directly. Let's look at the layers one at a time.

Vans don't care which warehouse loaded them. But here, the place where the model runs quietly removes options elsewhere. Choose Foundry, and Managed Agents disappears from layer 2. Choose Azure DevOps, and the managed Code Review disappears from layer 5.

**A worked example: the same five questions, two answers.**

| Layer | SwiftLaunch (decided in week 2) | ApexBank (decided in week 9) |
|---|---|---|
| 1 · Surface | Claude Code CLI and IDE on Team seats | Claude Code CLI and VS Code under managed settings |
| 2 · Custom agents | None yet | The Agent SDK on Container Apps |
| 3 · Where Claude runs | The Anthropic API | Foundry, hosted on Azure, Data Zone Standard |
| 4 · Gateway | None; workspace limits instead | Azure API Management |
| 5 · Hub | GitHub | Azure DevOps |

Only layer 1 is the same. So both teams can share `CLAUDE.md` habits, skills and hooks, even though everything under that is different.

> **Check the limits:** the layers are separate decisions, but they affect each other. A must-pass rule in one layer (ApexBank's "data stays in Azure" in layer 3) can remove options in another. Draw the five layers first. Then mark which choices each rule removes, before anyone scores anything.

### Layer 1: where developers work (Claude Code and MCP)

**Claude Code** is Anthropic's coding agent. You can use it in several forms (surfaces). All share the same harness, memory files and settings.

**In plain English:** one agent, with several windows. Developers choose the window they like. The rules behind every window are the same.

| Surface | Best for | Notes |
|---|---|---|
| **CLI** (terminal) | Engineers who work mostly in the terminal; scripts; CI | The most powerful form. CI pipelines use headless mode (`claude -p`). |
| **VS Code and JetBrains extensions** | Engineers who want diffs and plans inside their editor | The same agent, built into the editor |
| **Desktop app** | People who are less comfortable in a terminal; several sessions at once | Check the current docs for which computers it supports |
| **Web** | Starting tasks from a browser and reviewing later | Runs in cloud environments that Anthropic manages, connected to GitHub. Check the current docs for supported repositories and networks. Not possible for ApexBank's Azure DevOps repos or its data location rule. |

All forms read the same `CLAUDE.md` files, the same `.claude/settings.json` and the same managed settings. This matters: you choose a form **for each developer**, but you set the rules **once**. For example, one developer works in the terminal and another in VS Code. The same deny rule stops both.

**Models and short names (aliases).** In Claude Code you can pick a model by a short name, not the full ID:

| Alias | What it gives you | Typical use |
|---|---|---|
| `sonnet` | Sonnet 5.5 (`claude-sonnet-5-5`) | Most coding work |
| `opus` | Opus 5.5 (`claude-opus-5-5`) | Hard planning, difficult bugs, reviews |
| `fable` | Fable 5.2 (`claude-fable-5-2`) | The hardest problems; highest cost |
| `haiku` | Haiku 5.5 (`claude-haiku-5-5`) | Cheap sorting, classifying, summaries |
| `opusplan` | Opus to plan, Sonnet to do the work | A good default for complex tasks |
| `opus[1m]`, `sonnet[1m]` | The versions with 1M tokens of context | Very large code or long investigations |
| `default`, `best` | Claude Code's suggested default, or the most capable model available | Let the tool choose |

You can also set **effort** (how hard the model thinks): `low`, `medium`, `high`, `xhigh` or `max`. Higher effort means more thinking, more tokens and usually better results on hard tasks. All four Claude 5 models support a 1M-token context window and up to 128K output tokens.

**A worked example: how SwiftLaunch chooses models on a normal Tuesday** (from ADR-007, below):

| Task | Alias | Why |
|---|---|---|
| Label and summarise 12 new issues | `haiku` | Cheap, easy to check, a person reads the result anyway |
| Add the waiting-list count endpoint | `sonnet` | Normal coding, well covered by the `api-endpoint` skill |
| Change refund handling in `packages/pay` | `opusplan` | Vivek marks payments as critical: Opus plans, Sonnet writes |
| Solve an 18-month-old race condition in session handling | `fable`, by name | One of Amit's "named, hard problems", from the experiments workspace |

> **Check the limits:** a short name is a moving target. `sonnet` means the newest Sonnet your provider offers, so it can change without warning when a new model comes out. That is fine for SwiftLaunch. For anything you have checked and approved (ApexBank's model-risk approval), fix each short name to a deployment with the `ANTHROPIC_DEFAULT_*_MODEL` variables in the setup section.

**Special cases and exceptions:**

- **Bigger is not free.** The 1M-token versions and `max` effort use more tokens per call. On a small, clear task they add nothing. Start with the smallest setting that passes your golden tasks.
- **Headless can't click "allow".** Remote MCP servers use OAuth (a sign-in through a browser), which needs a browser. So CI uses a token in a header instead (see below). Plan CI sign-in separately from laptop sign-in.

**MCP** (the Model Context Protocol) is how Claude Code reaches things outside the repository: GitHub issues, Azure DevOps tasks, Azure resources, internal documents. Some facts that affect your choice:
- MCP servers use **stdio** (a program on your machine) or **Streamable HTTP** (a remote server). The older HTTP+SSE way is deprecated (old, to be removed).
- In Claude Code, a server can be **local** (only you, the default), **project** (saved in `.mcp.json`) or **user** (all your projects).
- Remote servers usually use **OAuth 2.1**. You finish it yourself with `/mcp` or `claude mcp login <name>`. **Headless runs can't finish OAuth**, so CI sends tokens in headers instead.
- **Tool search** (loading tools only when needed) is on by default, so many MCP tools don't fill the context.
- Companies can control which servers are allowed with managed settings (`allowedMcpServers`, `deniedMcpServers`, `allowManagedMcpServersOnly`) or a `managed-mcp.json` file.

### Layer 2: custom internal agents (the Agent SDK and Managed Agents)

Sometimes the agent is not a person at a terminal. It can be a **PR sorting bot**, a **migration factory** that updates 200 services, or an **on-call agent** that reads alerts. For these you have two options.

**In plain English:** when the "developer" is a program, you either run the agent yourself (the SDK) or let Anthropic run it for you (Managed Agents). You trade control for less setup work.

**The everyday comparison:** your own delivery vans or a delivery company. Your own vans go where you like and carry what you like, but you pay for insurance, fuel and parking. The company is easier, but has rules about what it carries and where.

With agents, "where the company drives" is also where your data goes. So for ApexBank, the data location rule matters more than the company's ease.

**The Claude Agent SDK** (Python `claude-agent-sdk`, TypeScript `@anthropic-ai/claude-agent-sdk`) gives you Claude Code's harness as a library: the same tools, hooks, subagents, MCP support, permissions, sessions and skills.

- **You host it:** on Azure, usually as a container on Container Apps.
- **You choose the model provider:** an API key, or a cloud provider such as Foundry.

This is ApexBank's choice for internal agents, because the agent, its network and its identity all stay inside ApexBank's Azure.

**Claude Managed Agents** (in beta) is the opposite choice. **Anthropic runs the agent harness** for you, in a cloud sandbox that they manage or one that you host. It removes a lot of setup work. But:

- it is **not offered on Foundry**;
- it is **not eligible for zero data retention**, except when you host the sandbox yourself.

So it is a reasonable option for a startup that tries background agents. It is not the default for a regulated bank.

> **Check the limits:** "you host it" means you own its updates, its identity and its logs. An SDK agent on Container Apps is one more service for Kiran's on-call team. It has a managed identity to limit and a version to keep up to date. Count this work before you choose it for one small bot.

> **Enterprise tip:** Microsoft also has its own agent platform: the Foundry Agent Service and the Agent Framework, covered in [Azure agents](#azure-agents). It is a good choice for agents built around Azure OpenAI or several providers. In this course we use the Claude Agent SDK, because it shares Claude Code's permissions, hooks and `CLAUDE.md`. So your developers' safety limits and your bots' safety limits are the same code.

### Layer 3: where Claude runs

This layer decides most of ApexBank's must-have rules. There are three main options.

**In plain English:** this layer answers one question. "Whose computers process our prompts, and under whose contract?" The same model can have different answers. A label on each deployment tells you which.

**The everyday comparison:** the same chef's recipes cooked in two kitchens. One is the staff canteen in your own building (hosted on Azure). The other is the chef's own restaurant across town (hosted on Anthropic infrastructure).

The menu looks the same, and a label on each dish says which kitchen made it. But in both kitchens, the chef's company still handles your order under its own terms. "Hosted on Azure" changes the place. It does not remove Anthropic as a data processor.

| | Anthropic API (direct) | Microsoft Foundry, **hosted on Azure** | Microsoft Foundry, **hosted on Anthropic infrastructure** |
|---|---|---|---|
| **Who sells and runs the model** | Anthropic | Anthropic sells and runs it. Microsoft runs Foundry, the servers and billing. | Same as hosted on Azure |
| **Data processor** | Anthropic | **Anthropic is an independent data processor** under its Commercial Terms and DPA | Same |
| **Where prompts and outputs are processed** | Anthropic's infrastructure | **Inside Azure**: prompts and outputs never leave Azure | **May be processed outside Azure** |
| **Contract** | Anthropic Commercial Terms and DPA | Anthropic's terms, plus Microsoft's for Foundry. Claude models are "Non-Microsoft Products". | Same |
| **Billing** | Anthropic invoice | Azure Marketplace, in **Claude Consumption Units (CCU)**, **MACC-eligible** | Same |
| **Identity** | API keys (per workspace) | **Entra ID** (scope `https://ai.azure.com/.default`) or keys | Same |
| **Networking** | Public address | Foundry networking, including Private Endpoints | Check the current docs |
| **Models** | All current Claude models, newest first | Opus 5.5, Sonnet 5.5, Haiku 5.5 and older models; some need special access | **Fable 5.x is only offered here** (preview) |
| **Deployment types** | Not applicable | **Global Standard**, or **Data Zone Standard** (US only, for some models) | Check the current docs |
| **Missing API features** | None; new features arrive here first | Does not accept the Files API, code execution, API Agent Skills or programmatic tool calling. No Managed Agents. | Check the current docs |
| **Content filtering** | Your job | **No built-in content filtering for Claude**: add Azure AI Content Safety or an APIM policy | Same |

Some words in that table need explaining:
- **Hosted on Azure or hosted on Anthropic infrastructure.** Every Claude model in the Foundry list has one of these labels. "It's in Foundry" does **not** always mean "it's in Azure". Read the label for every deployment.
- **Independent data processor.** Buying Claude through Azure changes **who sends you the bill**. It does not remove Anthropic from the path of your data. For example, Seema gets one Azure bill, and Rekha still has a second contract to read. In **both** hosting options, Anthropic sells and runs the model. It processes data as an independent processor under its own Commercial Terms and Data Processing Addendum (DPA). So Rekha and Shweta must review **Anthropic's terms**, not only Microsoft's.
- **CCU.** Foundry bills Claude in Claude Consumption Units through an **Azure Marketplace** subscription. You see the charges in Cost Management with everything else.
- **MACC-eligible.** Claude on Foundry can count towards a Microsoft Azure Consumption Commitment. Check the terms of your own agreement.
- **Global Standard or Data Zone Standard.** Global Standard can send requests to Azure capacity anywhere in the world. **Data Zone Standard** keeps processing inside one area. For Claude today that is the **US** area, for some models hosted on Azure. A US bank that wants US-only processing chooses Data Zone Standard where it is offered.

This shows where a prompt is processed on each path, and who bills for it:

```mermaid
flowchart LR
  cc["Claude Code or<br/>an Agent SDK agent"]
  subgraph ANT["Processed on Anthropic infrastructure"]
    api["Anthropic API<br/>Anthropic invoice, API keys"]
    fb["Foundry deployment labelled<br/>hosted on Anthropic infrastructure<br/>Fable 5.x, preview"]
  end
  subgraph AZ["Processed inside Azure"]
    fa["Microsoft Foundry<br/>hosted on Azure<br/>Opus, Sonnet, Haiku 5.5"]
  end
  bill["Azure Marketplace billing<br/>CCU, MACC-eligible"]
  dp["Anthropic is a data processor<br/>on all three paths"]
  cc -->|"API key"| api
  cc -->|"Entra ID or key"| fa
  cc -->|"Entra ID or key"| fb
  fa -.-> bill
  fb -.-> bill
  api -.-> dp
  fa -.-> dp
  fb -.-> dp
```

**Retention and training.** On Anthropic's business products (Team, Enterprise, the API and the cloud platforms), customer data is not used for training unless the customer agrees. The commercial API keeps data for **30 days** by default.

**Zero data retention (ZDR)** is arranged per organisation through Anthropic's account team. Some of the newest models (such as Fable) require 30-day retention, so **check eligibility** for each model you plan to use. On Foundry, ask both Anthropic and Microsoft how retention applies to your deployments.

> **Aha!** The best model is not always allowed where your data may go. On Foundry, Fable 5.2 is offered only as **hosted on Anthropic infrastructure**. ApexBank's rule is "data stays in Azure". So Fable fails the data location rule, however good its score is. This is not a fault in the scorecard. It is the scorecard working.

**A worked example: Rekha's data check.** In week 1 of the bake-off, she asks for one row per proposed deployment. She checks two things: the hosting label, and the deployment type against ApexBank's wish for "US-only processing where offered".

| Proposed deployment | Hosting label | Deployment type | Verdict |
|---|---|---|---|
| Sonnet 5.5 | Hosted on Azure | Data Zone Standard (US) | **Pass** |
| Fable 5.2 | Hosted on Anthropic infrastructure | Not applicable | **Fail** the data location rule |
| A model offered only as Global Standard | Hosted on Azure | Global Standard | **Conditional:** stays in Azure but may go outside the US. Allowed only for non-sensitive work, with a written exception. |

Three rows give three different results. None of them depended on how smart the model was.

> **Check the limits:** "prompts and outputs stay in Azure" says where data is processed. It does not say who may see it, how long it is kept or which terms apply. Those come from the contracts and the retention settings. Data location is one rule, not the whole compliance answer.

**Special cases and exceptions:**

- **Labels are per model, and can change.** A model "hosted on Anthropic infrastructure" today may later be offered hosted on Azure. Previews can change the other way too. Record the label with a date, and check it again in every bake-off.
- **Missing features hurt late.** Code that uses the Files API or code execution on the direct API fails on Azure-hosted deployments. Run the golden tasks on the path you will really use, not the one that is easiest to set up.
- **ZDR is per model.** A ZDR agreement does not cover every model you add later; some require 30-day retention. Check eligibility when you add a deployment.

> **Mini-challenge:** a product team at ApexBank wants Fable 5.2 for an internal prototype. It reads only made-up data, never customer data or production code. Does the data location rule still block it?

<details><summary>Answer</summary>

The rule says "data stays in Azure", so yes, unless someone with authority allows a limited exception. That is the right result: Rekha and Shweta decide about sending *any* data outside Azure, not the prototype team. A sensible exception would have:

- a time limit;
- a separate subscription with made-up data only;
- a record in the decision memo;
- Azure Policy limiting which models can be deployed in regulated subscriptions.

</details>

> **Watch out!** Claude in Foundry has **no built-in content filtering**. So don't think Azure's defaults protect you. Your rules may require content filtering. Then add it yourself, with Azure AI Content Safety or the APIM `llm-content-safety` policy. Check that the policy supports the Anthropic Messages API on your tier.

### Layer 4: a gateway in front (Azure API Management)

An **AI gateway** is one front door that every agent request passes through. **In plain English:** one checkpoint for every model call. So identity, limits, counting and logging happen in one place, not on 650 laptops. On Azure, that is **Azure API Management (APIM)**. It has rules (policies) built for model traffic:
- **`llm-token-limit`** sets limits on tokens per minute and token quotas (total allowed amounts) per key (per team, engineer or app). It **supports the Anthropic Messages API on APIM v2 tiers**.
- **`llm-emit-token-metric`** sends token counts to Application Insights, with labels you choose, for **chargeback** (teams pay for their use) or **showback** (teams only see it). Check Anthropic support on your tier.
- **`llm-content-safety`** checks prompts with Azure AI Content Safety. Check Anthropic support.
- **`llm-semantic-cache-lookup`** and **`llm-semantic-cache-store`** reuse answers for similar requests. Check Anthropic support. For coding agents, such reuse is rare anyway.
- **Load balancing and circuit breakers** across several servers, for example two Foundry deployments in different regions. (A circuit breaker stops calls to a failing server.)
- **Managed identity to servers**, so no model keys are on laptops or in pipelines.
- **MCP control**: APIM can offer existing REST APIs as MCP servers, and control existing MCP servers.

**The everyday comparison:** a toll gate on a motorway with a camera that reads number plates. Every car passes it, so it can check who may enter, count the trip and send the bill to the right company.

No toll gate stops a car in the middle of its journey, but this one can. `llm-token-limit` counts tokens as they are used. So a long agent session can be stopped halfway through a task with a 429 (too many requests) error.

This is what a request looks like through the gateway:

```mermaid
sequenceDiagram
  participant Eng as Claude Code on a laptop
  participant Entra as Entra ID
  participant GW as Azure API Management
  participant F as Microsoft Foundry
  participant AM as Application Insights
  Eng->>Entra: Request a token for ai.azure.com
  Entra-->>Eng: Bearer token
  Eng->>GW: POST /anthropic/v1/messages with the token
  GW->>GW: Validate the token and check the caller token limit
  alt Over the limit
    GW-->>Eng: 429 with a retry-after header
  else Within the limit
    GW->>F: Forward using the gateway managed identity
    F-->>GW: Claude response with token usage
    GW->>AM: Emit token metrics by caller
    GW-->>Eng: Response
  end
```

**When to skip the gateway.** A gateway adds one more network step (measure it, but it is usually small compared with model speed). It also costs an APIM v2 instance and is one more thing to run.

SwiftLaunch does not need one yet: workspace spend limits and limits per run are enough for six people. ApexBank needs one from the start. It is the only place to force limits per team, produce billing data and keep keys off the laptops of 650 engineers.

**A worked example: is 20 million tokens a month enough?** The policy in the setup section gives each engineer a monthly quota of 20,000,000 tokens. Use the coding session from the cost-per-PR example below: about 1.2M input and 40K output, so about 1.24M tokens per session.

- 20M ÷ 1.24M is about **16 sessions a month** per engineer.
- An engineer who runs two agent sessions each working day uses this in about **8 working days**.
- With prompt caching, much of the input is read from a cache. Whether cached tokens count towards the quota, and how much, depends on how the policy works for your API. Check the `llm-token-limit` docs before you set the number.

This sum is why the enterprise tip in the setup section says to watch before you enforce. A quota set by guessing would have stopped ApexBank's heaviest users in their second week.

> **Check the limits:** a gateway is a single point of failure by design. If APIM is down, nobody at ApexBank can reach Claude. So:
>
> - size it for the busiest time (650 engineers at 09:30 on a Monday);
> - deploy it across availability zones (separate data centres);
> - decide in advance if a gateway failure means "no AI" or "switch to a second region".

**Special cases and exceptions:**

- **Streaming and counting.** With `estimate-prompt-tokens="false"`, the policy counts from the usage the model reports. A reply that is cut off may be counted differently from a complete one. Test it with your tool.
- **One identity, many users.** Suppose one pipeline identity runs jobs for twelve teams. Its `oid` (ID number) puts all twelve on one quota and one bill line. Give each team's service connection its own identity.

> 🔗 **Deep dive:** for the design of the same gateway as an interview answer, with failover (switching to a backup) and chargeback, see one page. It is [Interview bank · Tier 3 — Q46. Design Azure API Management as ApexBank's AI gateway](#agentic-interview-tier3/h-q46-design-azure-api-management-as-apexbank-s-ai-gateway-token-limits-chargeback-and-failover).

### Layer 5: the SDLC hub (GitHub or Azure DevOps)

The hub is where code, tasks and pipelines live. It decides which **ready-made** agent tools you get, and which you build yourself.

"GitHub has the ready-made review, and we don't," says Karan. "Can't we move?"

"1,400 repos, with their pipelines, permissions and audit history?" asks Manoj. "For one feature?"

"Then we stay," you say, "and write that one job ourselves."

**The everyday comparison:** the width of railway tracks. Trains built for one width run on that network with no trouble. On another width you need an adapter at every border.

Here, the adapter is cheap. Running `claude -p` in an Azure Pipelines job takes an afternoon. Changing the track width (moving 1,400 repos) takes years.

| Capability | GitHub | Azure DevOps |
|---|---|---|
| **Claude in CI** | Official **Claude Code GitHub Action**, `anthropics/claude-code-action@v1`, with `@claude` mentions. Quick setup with `/install-github-app`. | **No official integration.** Run the Claude Code command line headless (`claude -p`) in a pipeline job yourself. |
| **Managed AI code review** | Claude **Code Review** (Team and Enterprise plans, on GitHub). Customise it with `REVIEW.md` and `CLAUDE.md`. Not offered to ZDR or HIPAA organisations. | Build your own review job with `claude -p` and structured output |
| **Give an issue to an agent** | The **GitHub Copilot coding agent**, which can use Claude models after admins turn on the model rules | No similar built-in option. Build one with the Agent SDK. |
| **MCP server** | **GitHub MCP server**, remote at `https://api.githubcopilot.com/mcp/`, with OAuth or a personal access token | **Azure DevOps MCP Server**. Remote at `https://mcp.dev.azure.com/{organization}` (Streamable HTTP, Entra sign-in; needs an organisation backed by Entra; Claude Code needs a custom Entra app registration). Or local with `npx @azure-devops/mcp` and a PAT (personal access token) or Entra. Check its current GA (general availability) status. |
| **Secret scanning** | GitHub Advanced Security: secret scanning and push protection | GitHub Advanced Security for Azure DevOps (check the current product name and features) |

Three notes on the agents that live inside GitHub:
- The **Claude Code GitHub Action** is Claude Code itself, so it follows your `CLAUDE.md` and settings. It accepts `claude_args`, so every option you use on your machine (`--max-turns`, `--max-budget-usd`, `--allowedTools`) works in CI. It can also run with Foundry, using the `use_foundry` input.
- The **GitHub Copilot coding agent** is GitHub's own agent harness, which can run Claude models. It reads GitHub's instruction files, not Claude Code's settings and hooks. So you would keep safety rules in two places. For example, you'd write a new rule for the payments folder twice.
- **GitHub Copilot Workspace** was a technical preview, and GitHub ended it in 2025 (check the GitHub changelog). Don't build a process on it. The agent options on GitHub today are Claude Code (command line and Action) and the Copilot coding agent.

> **Check the limits:** "ready-made" means someone else's default settings. The GitHub Action is quick to set up, but you must still set its triggers, permissions and limits. The Copilot coding agent keeps its safety rules in different files from Claude Code. Building fewer connections yourself does not mean you control less.

> **Enterprise tip:** Don't move your SDLC hub to get an agent feature. ApexBank stays on Azure DevOps.

### The evaluation scorecard

Now you have the options. This is how to compare them with facts. **In plain English:** first remove anything that breaks a strict rule. Then score what is left against what matters to *you*, with a written reason for every score.

**The everyday comparison:** buying a house. First the must-haves: within half an hour of school, and not more than you can borrow. Then a weighted wish list for the houses that are left: garden, light, a quiet street.

You never give up a must-have for a nicer garden. But houses don't change after you see them. Models and their hosting labels do, so the scorecard needs a date to test again.

The eight criteria below are a short form of the full list of twelve, with every option scored, in [the evaluation matrix and cheat sheet](#agentic-scorecard). Here we show the method.

| Criterion | What it really means | How to measure it in a bake-off |
|---|---|---|
| **Latency** (speed) | How long until the agent is useful, and how long a whole task takes | p50 and p95 time to the first word (the middle value, and the value 95% are faster than); middle minutes per golden task |
| **Context handling** | Finds the right code in a big repository and stays clear in long sessions | Pass rate on tasks that need five or more files; failures that appear late in sessions |
| **Tool-use reliability** | Uses the right tools with correct inputs, recovers from errors, works with your MCP servers | Share of tasks finished with no human rescue; broken tool calls; MCP errors |
| **Security and zero data retention** | How long data is kept and training terms, ZDR eligibility, permission controls, managed settings, audit | Read the documents. Also test the settings: can a normal user turn a control off? |
| **Data residency** (location) | Where prompts and outputs are processed and stored | A diagram of the data path; the hosting label and deployment type of every model |
| **Cost per PR** | All model spend per merged pull request | The test program below, compared with the real bill |
| **Enterprise compliance** (company rules) | Contracts, Entra sign-in, RBAC (access by role), billing route (MACC), support for model-risk checks | A checklist filled in with legal, purchasing and compliance |
| **Developer experience (DX)** | Setup time, fit with the editor, and whether people choose it freely | A short survey plus usage data |

Two rules make the scorecard work:
1. **Must-pass rules before weights.** Some criteria are pass or fail. We call these gates. An option that fails a gate is out, however well it scores elsewhere. For ApexBank, data location, security and company rules are gates. For SwiftLaunch, there are no gates yet.
2. **Weights show your limits and needs.** The same criteria with different weights give different (and correct) answers for different organisations. For example, SwiftLaunch only notes where the data goes. At ApexBank, the same line can throw an option out.

| Criterion | SwiftLaunch weight | ApexBank weight |
|---|---|---|
| Latency | 10% | 5% |
| Context handling | 15% | 15% |
| Tool-use reliability | 20% | 15% |
| Security and ZDR | 10% | **Gate**, then 15% |
| Data residency | 0% (noted, not scored) | **Gate** |
| Cost per PR | 25% | 20% |
| Enterprise compliance | 0% | **Gate**, then 15% |
| Developer experience | 20% | 15% |

Score each option that passes from 1 to 5 on each criterion, **with a line of proof for every score**. Then multiply by the weights.

**A worked example: scoring B against C.** (B and C are two of ApexBank's setups. You'll find them further below.) After Gate 1, ApexBank's weights add up to 100% across seven criteria. These scores are illustrative. Each has a line of proof from the week-5 table:

| Criterion (weight) | B: APIM, `sonnet` | C: APIM, `opusplan` | Evidence |
|---|---|---|---|
| Latency (5%) | 4 | 3 | 7.0 vs 9.1 median minutes |
| Context handling (15%) | 3 | 4 | C's lead came from the oldest, most tangled code |
| Tool-use reliability (15%) | 4 | 4 | Similar rescue rates |
| Security and ZDR (15%) | 5 | 5 | Same path, same controls |
| Cost per PR (20%) | 4 | 3 | About $5.40 vs $7.10 per merged PR |
| Enterprise compliance (15%) | 5 | 5 | Same path |
| Developer experience (15%) | 4 | 4 | 4.0 vs 4.3 in the survey |
| **Weighted total** | **4.15** | **4.05** | |

A gap of 0.1 on a 5-point scale is too small to mean anything. The honest reading is "both are good, and each wins somewhere". That is why the memo chooses by task: `sonnet` by default, and `opusplan` for the old core banking code.

> **Check the limits:** the weights show what you value. They are not a measurement. Move 10 points from cost to context handling and C wins, 4.15 to 4.05. That is fine, if the weights are agreed **before** anyone sees the scores, and written in the memo. Changing weights after the results is a way to hide a decision that was already made.

**Special cases and exceptions:**

- **Linked criteria.** Speed, cost and model size usually change together. Scoring all three can count one fact three times. For example, `haiku` is small, so it's quick and cheap, too. Note the link, or join them.
- **Gate results get old.** Fable failed the data location rule "on this date". Put a date to test again on every gate result. Run Gate 1 again when hosting labels change.

#### Cost per PR, properly

The cost per token is easy to find and almost useless alone. A cheap model that needs three tries and an hour of human rework is expensive. Measure this instead:

**The everyday comparison:** judging a taxi by the price of the whole trip, not the price per kilometre. The whole trip includes the wrong turn, the second taxi when the first broke down and your time walking back. With agents, the "walk back" (human rework) usually costs much more than the fare.

```text
cost per merged PR =
    ( model spend on ALL agent runs,
      including failed and abandoned ones
    + model spend on automated review runs
    + CI minutes the agent triggered )
  / number of merged agent-assisted PRs
```

Also track **human minutes per merged PR** (writing the prompt, guiding, reviewing, reworking). The model bill is usually the smaller number.

Here is an example for SwiftLaunch. It uses **list prices (Dec 2026; check current pricing; Foundry bills in Claude Consumption Units)**. These are $2 / $10 per million input / output tokens for Sonnet 5.5, and $4 / $20 for Opus 5.5.

| Item | Tokens | Cost |
|---|---|---|
| Coding session on Sonnet 5.5 (input sent again over about 30 turns) | 1.2M in, 40K out | 1.2 × $2 + 0.04 × $10 = **$2.80** |
| Automatic review on Opus 5.5 | 200K in, 8K out | 0.2 × $4 + 0.008 × $20 = **$0.96** |
| Stopped tries (one in five sessions, about $2 each) | | **$0.50** per merged PR |
| **Total model spend per merged PR** | | **about $4.26** |

Most of that $4.26 is the coding session itself:

```mermaid
pie title Model spend per merged PR, about 4.26 dollars
  "Coding session on Sonnet 5.5" : 2.80
  "Automated review on Opus 5.5" : 0.96
  "Abandoned attempts" : 0.50
```

This ignores **prompt caching**, which makes repeated input much cheaper (check the current cache pricing). So real numbers are usually lower. At 120 agent-assisted PRs a month, that is about $510 of API spend.

If daily work is on per-person plans, the plan cost is fixed. Then cost per PR is the plan cost divided by PRs, plus any API use (CI, bots).

> **Check the limits:** cost per merged PR rewards merging. A setup that merges more PRs that later need urgent fixes looks cheap here and expensive in [Chapter 10](#agentic-change-roi). For example, a PR merged on Monday and repaired by a second PR on Tuesday counts as two cheap PRs. Always read it next to the change failure rate (how often changes break things) and rework.

> **Mini-challenge:** at ApexBank, Haiku 5.5 costs $0.90 in model spend per passed task, and Sonnet 5.5 costs $1.90. Haiku passes 44% of golden tasks the first time, and Sonnet 71%. A failed task takes an engineer 45 minutes to finish by hand, at a full cost of $90 an hour. Which is cheaper per **completed** task?

<details><summary>Answer</summary>

Work it out for 100 tried tasks.

1. The question gives model spend per **passed** task. Per try it is about $0.90 × 0.44 = $0.40 for Haiku and $1.90 × 0.71 = $1.35 for Sonnet. Call it $40 and $135 per 100 tries.
2. Human rework for Haiku: it fails 56 tasks. 56 × 0.75 h × $90 = $3,780.
3. Human rework for Sonnet: it fails 29 tasks. 29 × 0.75 × $90 = $1,958.
4. Totals: Haiku about $3,820, Sonnet about $2,093.

**Sonnet is about 45% cheaper per completed task**, even though its token price is much higher. That is why the scorecard measures cost per merged PR, not cost per token. Haiku still wins for cheap, checkable jobs such as sorting and summaries.

</details>

### SwiftLaunch: a one-week decision

You send Vikram a plan that fits in one week and needs no platform team.

| Day | What | Who | Output |
|---|---|---|---|
| **Mon** | Choose **5 golden tasks** from last month's merged PRs (a bug fix, a small feature, missing tests, a refactor, a migration). For each, write the check command (the tests from the real PR). | Vikram, Pooja | `bakeoff/tasks.json` |
| **Tue** | Run the tasks in Claude Code with the **Anthropic API directly**, first with `sonnet`, then with `opusplan` | Amit, Pooja | Pass or fail, minutes, tokens, cost |
| **Wed** | Ritu creates a **Foundry** resource, deploys Sonnet 5.5 and runs the same tasks again with `CLAUDE_CODE_USE_FOUNDRY=1` | Ritu | The same numbers on the Foundry path |
| **Thu** | CI: the **GitHub Action** with limits on five real PRs; a trial of the managed **Code Review** on the same PRs | Ritu, Vivek | Cost per CI run; review comments worth keeping |
| **Fri** | Score with the scorecard, decide, and write a one-page ADR (architecture decision record) | Vikram | ADR-007, "Our agent stack" |

This is what they found (illustrative numbers from the story, not public test results):

| Criterion | Anthropic API direct | Foundry (hosted on Azure) |
|---|---|---|
| Pass rate, `sonnet`, 5 tasks × 2 runs | 8 of 10 | 8 of 10 (same model, same results) |
| Middle minutes per task | 7.5 | 7.8 |
| Setup time | 10 minutes | 40 minutes, plus a Marketplace subscription |
| Models available | All, including Fable 5.2 | Opus, Sonnet, Haiku 5.5; Fable only as hosted on Anthropic infrastructure |
| Billing | Separate Anthropic invoice; Team plan seats | One Azure bill in CCU. SwiftLaunch has no MACC. Whether startup credits pay for Marketplace models depends on the offer (check its terms). |
| Managed Code Review | Available with a Team or Enterprise plan on GitHub | Does not affect the model path; still needs the plan |
| Cost per merged PR (at API prices) | About $4.30 | About the same, billed in CCU |

**The decision**, as written in ADR-007:
- **People:** Claude Code with **Team plan seats** for the six engineers. The cost is predictable, there is an admin screen, and you get the managed Code Review on GitHub.
- **CI and bots:** an **API key from a separate Console workspace** with its own monthly spend limit (check the current Console options), saved as a GitHub secret. Every workflow uses `--max-turns`, `--max-budget-usd` and a job timeout. It starts only on an `@claude` mention or on a schedule. Never on every push.
- **Models:** `sonnet` by default. `opusplan` for anything Vivek marks as critical for payments. `haiku` for sorting and summaries. No Fable by default; Amit can use it for named, hard problems.
- **MCP:** the GitHub MCP server in a shared `.mcp.json`.
- **Not now:** the Copilot coding agent (a second set of safety rules to keep), Managed Agents (no need for hosted background agents yet), an AI gateway.
- **Way out:** moving Claude Code to Foundry takes a few environment variables. Look again when a large customer asks for processing only in Azure. (This happens in [Chapter 9](#agentic-enterprise).)

This is how the budget is split, inside the $1,500 limit:

| Line | Monthly amount | Control |
|---|---|---|
| Team plan seats for 6 | Fixed (check current pricing) | Admin screen |
| CI and bots (API workspace) | $250 hard limit | Workspace spend limit; `--max-budget-usd` per run |
| Experiments (Fable, new tools) | $150 | A second workspace with its own limit |
| Spare money | The rest | Checked at the monthly team meeting |

This shows the limits inside each other, from the monthly limit down to one CI run (the workflows are in the setup section below):

```mermaid
flowchart TB
  cap["$1,500 a month, all in"]
  cap --> seats["Team plan seats for 6<br/>fixed, admin screen"]
  cap --> ci["CI and bots workspace<br/>$250 hard limit"]
  cap --> exp["Experiments workspace<br/>$150, Fable and new tools"]
  cap --> buf["Spare money<br/>checked at the monthly meeting"]
  ci --> act["claude.yml on an @claude mention<br/>20 turns, $2 a run, 20 minutes"]
  ci --> dep["Weekly library update summary<br/>haiku, 5 turns, $0.50 a run"]
```

> **Small team tip:** With six people, the scorecard is a 30-minute talk with a table on a whiteboard, not a project. What matters is the **golden tasks**: real work from your own repo, with a check command. Five of them are better than any public test for your decision.

> **Check the limits:** five tasks run twice can show that a path is broken or very slow. It can't show that one model is better than another. 8 of 10 against 7 of 10 is a difference of one run, which can happen by chance. SwiftLaunch's question was "does the Foundry path work as well as the direct one?" A small test can answer that. "Which model is best for us?" needs more tasks and more runs.

**Special cases and exceptions:**

- **Golden tasks the agent has already seen.** A task from last month's merged PR may have its answer in the repo's history or a branch. Start each run from the commit *before* the change, in a clean worktree, as the test program does.
- **A check that is too easy.** If the "test from the real PR" only checks that a function exists, every try passes. Read each check. Make sure it fails on the starting commit.

> 🔗 **Deep dive:** how to choose golden tasks and keep them honest over months is in [Evaluation matrix and cheat sheet — Choosing golden tasks](#agentic-scorecard/h-choosing-golden-tasks).

> **Mini-challenge:** on Friday, Amit wants Fable 5.2 as the default. He says: "It's the best model, and we're not a bank, so data location doesn't matter." What is the best answer against this? Use only the numbers in this chapter.

<details><summary>Answer</summary>

The answer is cost per merged PR, not data location. Sonnet already passed 8 of 10 golden tasks at about $4.30 per merged PR. A more expensive model must pass enough extra tasks, or save enough rework, to beat that.

Nobody has measured that on SwiftLaunch's own tasks. ADR-007 has the right answer: use Fable for named, hard problems from the $150 experiments workspace, where you can measure its value, and `sonnet` by default.

</details>

### ApexBank: a six-week bake-off

ApexBank uses the same method in six weeks, because every gate has an owner and every claim needs proof.

**In plain English:** the same golden-task method as SwiftLaunch's, with more tasks, more runs, written gates and an approval at the end. So an auditor can follow every step from question to decision.

```mermaid
flowchart LR
  W1["Week 1 · Frame<br/>criteria, gates, golden tasks<br/>terms and threat model"] --> W2["Week 2 · Build<br/>Foundry, Private Endpoint<br/>APIM, build agents"]
  W2 --> G1{"Gate 1<br/>data location, security<br/>company rules"}
  G1 -->|"pass"| W3["Weeks 3 and 4 · Run<br/>30 tasks x 3 runs<br/>per setup"]
  G1 -.->|"fail"| X["Ruled out<br/>with a written reason"]
  W3 --> W5["Week 5 · Analyse<br/>cost per PR, differences<br/>developer survey"]
  W5 --> G2{"Gate 2<br/>model risk approval"}
  G2 -->|"pass"| W6["Week 6 · Decide<br/>memo and rollout groups"]
```

| Week | Work | Owners |
|---|---|---|
| **1 · Frame** | Agree the eight criteria, weights and gates. Choose **30 golden tasks** from past PRs: 10 in .NET 8, 6 in .NET Framework 4.8, 6 in Java, 6 in Angular, and 2 read-only tasks to explain COBOL. Legal and compliance read **Anthropic's Commercial Terms and DPA** as well as Microsoft's terms. Shweta draws the data path diagram and the threat model (list of attacks). | You, Rekha, Shweta, Karan, Arjun for the old-code tasks |
| **2 · Build** | A Foundry resource in the AI network area with a **Private Endpoint** and public access off. **Data Zone Standard** deployments where offered, with fixed versions. An **APIM v2** instance with `llm-token-limit`. Your own **Azure Pipelines build servers** in that area. They can reach only the Private Endpoint and the internal package store. | Manoj's Platform team |
| **Gate 1** | Check every possible setup, on paper and on the network, against data location, security and company rules | Shweta, Rekha |
| **3–4 · Run** | Each setup that passed runs all 30 tasks **three times** through the test program. The 40 trial engineers do their real work with setup B and record problems. | Karan, the trial group |
| **5 · Analyse** | Seema compares the program's cost estimates with Cost Management (CCU to dollars) and works out cost per PR. Rekha measures the **difference** across the three runs. Manoj runs the developer survey. | Seema, Rekha, Manoj |
| **Gate 2** | Model-risk approval: fixed versions, a validation report and the monitoring plan | Rekha |
| **6 · Decide** | Score, write the decision memo for Sandeep, plan the rollout groups (waves) | You |

**Gate 1 results.** Several options were removed before any golden task ran, each with a written reason:

| Option | Gate 1 result | Reason |
|---|---|---|
| Fable 5.2 on Foundry | **Out** (for now) | Offered only as hosted on Anthropic infrastructure; fails "data stays in Azure" |
| Anthropic API direct | **Out** for production | Fails data location and MACC. Kept as a **control** (a comparison) on a made-up repo, to measure what the Foundry path costs in speed and features. |
| Claude Code on the web | **Out** | Environments managed by Anthropic and GitHub repositories; fails data location and the hub |
| Claude Managed Agents | **Out** | Not offered on Foundry; not ZDR-eligible unless you host it |
| Managed Claude Code Review | **Out** | GitHub only; ApexBank's hub is Azure DevOps |
| GitHub Copilot coding agent with Claude | **Delayed** | Needs GitHub as the hub. Look again for any new project on GitHub in the future. |

"The newest model is out, and nobody has even tried it?" asks Karan.

"Our prompts may leave Azure with it," says Shweta. "How good must it be to make that all right?"

**The setups that were tested:**

| Config | Description |
|---|---|
| **A** | Claude Code → Foundry (hosted on Azure, Data Zone Standard) directly over the Private Endpoint, `sonnet` |
| **B** | Same as A, but **through APIM** with Entra checks and token limits |
| **C** | Through APIM with `opusplan` (Opus 5.5 plans, Sonnet 5.5 does the work) |
| **D** | Through APIM with `haiku` |
| **E** | A first version of an Agent SDK **review bot** on Container Apps, through APIM, run on 50 past PRs |

**Week 5 results** (illustrative numbers from the story, not public test results):

| Config | Pass rate (90 runs) | Tasks stable across all 3 runs | Median minutes | Model cost per passed task (est.) | DX (1–5) |
|---|---|---|---|---|---|
| A | 71% | 22 of 30 | 6.8 | $1.90 | 4.1 |
| B | 70% | 22 of 30 | 7.0 | $1.95 | 4.0 |
| C | 78% | 25 of 30 | 9.1 | $2.70 | 4.3 |
| D | 44% | 14 of 30 | 4.2 | $0.90 | 3.2 |

Everybody wants to be at the top left: many passed tasks for little money. Nobody is there (cost is on a scale from $0 to $3):

```mermaid
quadrantChart
  title Week 5 setups, illustrative numbers
  x-axis Cheaper per passed task --> Costlier per passed task
  y-axis Lower pass rate --> Higher pass rate
  quadrant-1 Capable but costlier
  quadrant-2 Capable and cheap
  quadrant-3 Cheap but unreliable
  quadrant-4 Costly and unreliable
  A and B with or without APIM: [0.64, 0.70]
  C opusplan: [0.90, 0.78]
  D haiku: [0.30, 0.44]
```

The review bot (E) found 61% of the problems that human reviewers had found on the 50 past PRs. It gave 1.4 false warnings per PR. This is good enough for a first review, but it does not replace a person (Chapter 6).

What the numbers showed:
- **The gateway cost almost nothing.** B's quality was about the same as A's, and each call took about 0.2 seconds longer. Its limits per engineer and billing data made it a clear win.
- **`opusplan` won on hard code.** C did better almost only on the .NET Framework and Java tasks, the oldest and most tangled code. It became the default for Arjun's core banking teams.
- **Haiku failed the stability test.** Only 14 of 30 tasks gave stable results. Rekha's decision: fine for sorting and summaries, not approved for code changes.
- **Cost per merged PR** came to about **$5.40** for B and **$7.10** for C, after Seema added review runs, stopped sessions and CI. This is small next to the engineer time that either one saved.

**A worked example: what "22 of 30 stable" means for Rekha.** Setup B passed 70% of its 90 runs. 22 of its 30 tasks gave the same result all three times. So for 8 tasks, the same prompt on the same commit sometimes passed and sometimes failed. Rekha's report turns this into a rule:

- For those 8 task *types*, the agent's output is only a draft. A person must test it. Nobody may rely on it without a check.
- The stable passes are proof of where agents may work with lighter review.
- The unstable ones form the list of places where review stays strict.

> **Check the limits:** three runs per task can find big instability. It can't measure a reliable chance of success. Take a task that passes 2 runs in 3. A 95% confidence interval (the range that probably holds the true value) for its pass rate is about 9% to 99%. For high-risk task types, run many more times before you write a number in a validation report.

**Special cases and exceptions:**

- **The trial group knows people are watching.** The 40 trial engineers recorded problems with setup B for two weeks. People in a trial try harder and complain more exactly than they will in wave 3. So treat the developer score as the best case.
- **The model changes during the test.** Fixed versions and `NoAutoUpgrade` exist for this reason; see the first war story.

**The decision memo, in short.** ApexBank chooses:

- **Claude Code (command line and VS Code)**, and the **Claude Agent SDK** for internal agents;
- **Claude models on Microsoft Foundry, hosted on Azure**, in **Data Zone Standard deployments where available**, with **fixed versions**;
- access only **through Azure API Management** over **Private Endpoints**;
- sign-in with **Entra ID**, billing in CCU against the **MACC**;
- **Azure DevOps** stays the hub; agents run headless in **Azure Pipelines** on the bank's own build servers.

Default model choice: `sonnet` for most work, `opusplan` for the old core banking code, `haiku` for sorting only. Rollout in four waves of about 150 engineers. Each wave starts only if the numbers from the one before are good.

> **Mini-challenge:** Manoj suggests leaving setup A out of wave 1 planning, because "nobody will ever call Foundry without the gateway". Why did A still deserve a place in the bake-off?

<details><summary>Answer</summary>

A is the control. Without it, you can't tell what the gateway itself costs. A and B ran the same tasks.

So the bake-off could show that APIM added about 0.2 seconds per call and no measurable loss of quality. That proof made "always through the gateway" an easy rule to approve, not an act of faith.

</details>

> **Enterprise tip:** put the gate results in the memo, not only the winner. The board may ask "why not the newest model?" A strong answer is: "it failed our data location rule on this date, and we'll test again when it's offered hosted on Azure". That is much better than no answer.

## Small team vs enterprise: the trade-offs

"Should I want what the bank has?" asks Vikram.

"Only when you have its rules," you write back. "Your setup took ten minutes. Theirs needs a team."

Compare the two rows with the disadvantages. Each team pays for its choice, only in a different way.

### SwiftLaunch (6 engineers)

| | SwiftLaunch |
|---|---|
| **Challenges** | One week and no platform team. A fixed limit of $1,500 a month. An engineer who wants the most expensive model for everything. A CI job that already spent too much. |
| **Available solutions** | Claude Code through the Anthropic API (Team plan seats or API keys) or through Foundry. The GitHub Action, managed Code Review and the Copilot coding agent. Managed Agents and the GitHub MCP server. |
| **How to choose** | Choose the path with the **least setup and the most features**. Control spend for the workspace and for each run. Make sure the decision is cheap to undo. |
| **Advantages** | Ten-minute setup; newest models and features first; managed Code Review on GitHub; one thing less to run |
| **Disadvantages** | A second supplier bill; no Azure identity or networking; if a large customer later asks for processing only in Azure, you must move (a small job) |
| **Hidden costs** | Seat costs grow with the number of people; CI runs add up quietly; time to keep `CLAUDE.md`, settings and the Action's settings the same |

### ApexBank (about 650 engineers)

| | ApexBank |
|---|---|
| **Challenges** | Five rules that can't change, each with a person who can block; Azure DevOps as the hub; no internet for build servers; auditors and model risk; 1,400 repos in five languages |
| **Available solutions** | Claude on Foundry (hosted on Azure, Global or Data Zone Standard). APIM as an AI gateway. Claude Code with managed settings. The Agent SDK on Container Apps. Headless `claude -p` in Azure Pipelines. The Azure DevOps MCP Server. |
| **How to choose** | Apply **gates first** (data location, security, company rules). Then score the options that pass on golden tasks from your own history, measuring differences across repeated runs. |
| **Advantages** | Data stays in Azure; Entra sign-in and RBAC; MACC billing; limits and billing per team; proof an auditor can read |
| **Disadvantages** | Some API features are missing on Azure-hosted deployments; the newest model (Fable 5.2) is not offered hosted on Azure; no built-in Azure Pipelines integration; more to build and run |
| **Hidden costs** | APIM v2 and network systems; platform team time for managed settings, pipeline templates and the gateway; legal review of two sets of terms; running the bake-off again when a new model arrives |

"One more machine in front of everything," says Seema. "And we pay for it all the time."

"Without it, you can't see which team spends the money," says Manoj.

Seema thinks about that for a moment. "Then I want it from the first day."

> **How to choose:** choose **where the model runs** by your data and contract limits. Choose **the form of the tool** by how your developers work. Choose **the hub** by where your code already lives. Never move a hub for an agent feature. And whatever you choose, keep it **easy to undo**. In Claude Code, the provider is a few environment variables. So what really ties you is your safety rules and golden tasks, and you take those with you.

## The Claude + Azure blueprint

Here are the setups for both teams, step by step. It ends with a test program that runs the same golden tasks on each option.

### SwiftLaunch setup

"Can I have my automatic runs back?" asks Amit.

"Yes," says Ritu. "When somebody asks for one, and with a limit."

So look for two things in part 3: what starts a run, and what stops it.

#### 1. Sign-in and keys

```bash
# Each engineer: install Claude Code and sign in with their Team plan seat
npm install -g @anthropic-ai/claude-code
claude            # then /login, and /status to confirm the account and model

# CI: an API key from a separate Console workspace with its own spend limit,
# stored as a GitHub Actions secret (never in the repo)
gh secret set ANTHROPIC_API_KEY_CI --body "$(pbpaste)"
```

#### 2. A shared `.mcp.json` for GitHub

Save this in the top folder of the repo. It is a **project** MCP server, so everyone gets the same one. Claude Code asks each engineer to approve project servers the first time.

Each engineer sets `GITHUB_MCP_TOKEN` to a fine-grained personal access token that can read issues and pull requests. Or they use OAuth through `/mcp` instead.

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

Then add one line to the `ask` list in `.claude/settings.json` from Chapter 1. Now any GitHub action the agent takes through MCP needs a person's "yes":

```json
{
  "permissions": {
    "ask": ["mcp__github"]
  }
}
```

#### 3. The GitHub Action, with budget caps

This workflow runs only when someone writes `@claude` in an issue or PR comment. Only one run per issue or PR at a time, with a turn limit, a money limit and a timeout. This fixes Amit's $63 day.

```yaml
# .github/workflows/claude.yml
name: claude
on:
  issue_comment:
    types: [created]
  pull_request_review_comment:
    types: [created]

concurrency:
  group: claude-${{ github.event.issue.number || github.event.pull_request.number }}
  cancel-in-progress: false

jobs:
  claude:
    if: contains(github.event.comment.body, '@claude')
    runs-on: ubuntu-latest
    timeout-minutes: 20
    permissions:
      contents: write
      pull-requests: write
      issues: write
      id-token: write
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 1
      - uses: anthropics/claude-code-action@v1
        with:
          anthropic_api_key: ${{ secrets.ANTHROPIC_API_KEY_CI }}
          claude_args: >-
            --model sonnet
            --max-turns 20
            --max-budget-usd 2
            --allowedTools "Read,Edit,Write,Glob,Grep,Bash(npm ci),Bash(npm run lint),Bash(npm run typecheck),Bash(npm run test *)"
```

And here is a scheduled, read-only job that uses the cheapest model with a very small limit:

```yaml
# .github/workflows/dependency-brief.yml
name: dependency-brief
on:
  schedule:
    - cron: "0 6 * * 1"   # Mondays 06:00 UTC
jobs:
  brief:
    runs-on: ubuntu-latest
    timeout-minutes: 10
    permissions:
      contents: read
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - run: npm ci && (npm outdated --json > npm-outdated.json || true)
      - run: npm install -g @anthropic-ai/claude-code
      - name: Summarise outdated dependencies (read-only, capped at $0.50)
        env:
          ANTHROPIC_API_KEY: ${{ secrets.ANTHROPIC_API_KEY_CI }}
        run: |
          claude -p "Read npm-outdated.json. Propose an upgrade order, grouping safe patch bumps first and flagging majors that touch payments or auth." \
            --model haiku \
            --allowedTools "Read" \
            --max-turns 5 \
            --max-budget-usd 0.50 \
            --output-format json > brief.json
          jq -r '.result' brief.json >> "$GITHUB_STEP_SUMMARY"
          jq '{cost_usd: .total_cost_usd, turns: .num_turns}' brief.json
```

> **Watch out!** `--max-budget-usd` uses Claude Code's **cost estimate**. It is a limit per run, not per month. Keep the workspace spend limit as the monthly safety net. Check the current docs for exactly how a run behaves when it reaches the limit.

### ApexBank setup

"Why so many steps for one model?" asks Karan.

"So that nobody has to remember a rule," says Manoj. "The network remembers it."

Follow the arrows from the left. Every call goes through the gateway, and no laptop holds a model key. This is what the five steps below build:

```mermaid
flowchart LR
  subgraph CALLERS["Callers"]
    dev["Pilot engineers<br/>Claude Code, az login"]
    pipe["Azure Pipelines agents<br/>workload identity, no internet"]
  end
  entra["Entra ID<br/>sg-ai-pilot-engineers"]
  apim["Azure API Management<br/>check token, llm-token-limit"]
  subgraph SPOKE["AI spoke"]
    pe["Private Endpoint"]
    fdy["Microsoft Foundry<br/>public access off, no keys"]
    dep["Fixed deployments<br/>Data Zone Standard, no auto-upgrade"]
  end
  appi["Application Insights<br/>token numbers per caller"]
  entra -.->|"issues tokens"| CALLERS
  dev -->|"Entra token"| apim
  pipe -->|"Entra token"| apim
  apim -->|"gateway managed identity"| pe
  pe --> fdy
  fdy --> dep
  apim -.->|"llm-emit-token-metric"| appi
```

#### 1. The Foundry resource and a pinned Claude deployment (az CLI)

Claude models on Foundry need an **Azure Marketplace** subscription. The first time you deploy a Claude model, you may need to accept the offer's terms in the portal. After that, you can script everything.

```bash
# Names and network (ApexBank's AI spoke)
RG=rg-ai-platform-eus2
LOC=eastus2
FOUNDRY=apexbank-ai
SPOKE_RG=rg-spoke-ai-eus2
VNET=vnet-spoke-ai
PE_SUBNET=snet-private-endpoints
PILOT_GROUP_ID=$(az ad group show --group "sg-ai-pilot-engineers" --query id -o tsv)

az group create --name $RG --location $LOC

# 1. The Foundry resource (an AI Services account) with its own subdomain and identity
az cognitiveservices account create \
  --name $FOUNDRY --resource-group $RG --location $LOC \
  --kind AIServices --sku S0 \
  --custom-domain $FOUNDRY \
  --assign-identity --yes
FOUNDRY_ID=$(az cognitiveservices account show -n $FOUNDRY -g $RG --query id -o tsv)

# 2. Entra ID only (no keys), and no public network access
az resource update --ids $FOUNDRY_ID \
  --set properties.disableLocalAuth=true properties.publicNetworkAccess=Disabled

# 3. A Private Endpoint in the spoke (then link your hub's private DNS zones;
#    check the current docs for the zone names Foundry endpoints use)
az network private-endpoint create \
  --name pe-$FOUNDRY --resource-group $SPOKE_RG \
  --vnet-name $VNET --subnet $PE_SUBNET \
  --private-connection-resource-id $FOUNDRY_ID \
  --group-id account --connection-name $FOUNDRY-conn

# 4. Let the pilot group call models with their own identity
az role assignment create \
  --assignee-object-id $PILOT_GROUP_ID --assignee-principal-type Group \
  --role "Cognitive Services User" --scope $FOUNDRY_ID

# 5. Find the current model version, then deploy it pinned (check the catalogue
#    for the exact model format, version and which deployment types each model offers)
az cognitiveservices model list --location $LOC \
  --query "[?model.name=='claude-sonnet-5-5'].{version:model.version, format:model.format}" -o table

SONNET_VERSION=$(az cognitiveservices model list --location $LOC \
  --query "[?model.name=='claude-sonnet-5-5'] | [0].model.version" -o tsv)

az cognitiveservices account deployment create \
  --name $FOUNDRY --resource-group $RG \
  --deployment-name claude-sonnet-5-5-apex \
  --model-name claude-sonnet-5-5 --model-version "$SONNET_VERSION" --model-format Anthropic \
  --sku-name DataZoneStandard --sku-capacity 1
```

#### 2. The same thing as Bicep (sketch)

The Bicep version goes into the platform repo, so every environment is the same and reviewed. Deployments on one account must be created one at a time, so it uses `@batchSize(1)`. Use the latest API version your tools support.

```bicep
@description('Foundry resource name; also its custom subdomain')
param foundryName string = 'apexbank-ai'
param location string = 'eastus2'

@description('Model versions pinned from the Foundry catalogue. Change them only through a reviewed PR.')
param sonnetVersion string
param opusVersion string
param haikuVersion string

resource foundry 'Microsoft.CognitiveServices/accounts@2025-06-01' = {
  name: foundryName
  location: location
  kind: 'AIServices'
  sku: {
    name: 'S0'
  }
  identity: {
    type: 'SystemAssigned'
  }
  properties: {
    customSubDomainName: foundryName
    publicNetworkAccess: 'Disabled'
    disableLocalAuth: true
    networkAcls: {
      defaultAction: 'Deny'
    }
  }
}

var claudeDeployments = [
  {
    name: 'claude-sonnet-5-5-apex'
    model: 'claude-sonnet-5-5'
    version: sonnetVersion
  }
  {
    name: 'claude-opus-5-5-apex'
    model: 'claude-opus-5-5'
    version: opusVersion
  }
  {
    name: 'claude-haiku-5-5-apex'
    model: 'claude-haiku-5-5'
    version: haikuVersion
  }
]

@batchSize(1)
resource deployments 'Microsoft.CognitiveServices/accounts/deployments@2025-06-01' = [for d in claudeDeployments: {
  parent: foundry
  name: d.name
  sku: {
    name: 'DataZoneStandard' // where offered for this model; otherwise GlobalStandard, after Gate 1 review
    capacity: 1
  }
  properties: {
    model: {
      format: 'Anthropic'
      name: d.model
      version: d.version
    }
    versionUpgradeOption: 'NoAutoUpgrade' // never move models underneath a validated configuration
  }
}]

// The Private Endpoint, DNS zone groups and diagnostic settings live in the
// shared landing-zone modules; see the private networking page for the pattern.
```

See [service security and private networking](#services-security) for how to set up the Private Endpoint and DNS.

#### 3. Claude Code pointed at Foundry, signed in with Entra ID

For the trial these variables are in managed settings (Chapter 1). Here they are as shell commands so you can see each one:

```bash
# Use Microsoft Foundry as the provider
export CLAUDE_CODE_USE_FOUNDRY=1

# The resource name only, or the full base URL
export ANTHROPIC_FOUNDRY_RESOURCE=apexbank-ai
# export ANTHROPIC_FOUNDRY_BASE_URL=https://apexbank-ai.services.ai.azure.com/anthropic

# Pin each alias to a deployment name, so "sonnet" always means the validated deployment
export ANTHROPIC_DEFAULT_SONNET_MODEL=claude-sonnet-5-5-apex
export ANTHROPIC_DEFAULT_OPUS_MODEL=claude-opus-5-5-apex
export ANTHROPIC_DEFAULT_HAIKU_MODEL=claude-haiku-5-5-apex

# Authentication, in Claude Code's order of precedence:
#   1. ANTHROPIC_FOUNDRY_AUTH_TOKEN  an Entra bearer token
#   2. ANTHROPIC_FOUNDRY_API_KEY     a key (disabled on ApexBank's resource)
#   3. The Azure default credential chain, e.g. az login (needs Foundry User
#      or Cognitive Services User on the resource)
az login
claude          # then run /status: the provider should read Microsoft Foundry
```

This is a quick test of the model address itself, outside Claude Code. The `model` field is your **deployment name**:

```bash
TOKEN=$(az account get-access-token --scope https://ai.azure.com/.default --query accessToken -o tsv)
curl -s https://apexbank-ai.services.ai.azure.com/anthropic/v1/messages \
  -H "Authorization: Bearer $TOKEN" \
  -H "content-type: application/json" \
  -H "anthropic-version: 2023-06-01" \
  -d '{"model":"claude-haiku-5-5-apex","max_tokens":32,"messages":[{"role":"user","content":"Reply with OK"}]}'
```

For application code, the Python `anthropic` package has an `AnthropicFoundry` client. For JavaScript there is `@anthropic-ai/foundry-sdk`. Both use the same Anthropic Messages API.

> **Watch out!** With Foundry, Claude Code's telemetry, error reporting and `/feedback` are **off by default**. If you want usage data for the bake-off (you do), turn on the OpenTelemetry export yourself, as in Chapter 1's managed settings.

#### 4. A minimal APIM front door with `llm-token-limit`

APIM sits between every caller and Foundry. Do these steps:

1. Create an API with the path `anthropic`. Its backend (`foundry-claude`) points at `https://apexbank-ai.services.ai.azure.com/anthropic`.
2. Give the APIM instance a managed identity with the **Cognitive Services User** role on the Foundry resource.
3. Apply this policy.

Remember: `llm-token-limit` supports the Anthropic Messages API on **APIM v2 tiers**.

```xml
<policies>
  <inbound>
    <base />
    <!-- 1. Only ApexBank identities, with tokens issued for Foundry -->
    <validate-azure-ad-token tenant-id="{{entra-tenant-id}}" header-name="Authorization"
        failed-validation-httpcode="401"
        failed-validation-error-message="Sign in with your ApexBank account.">
      <audiences>
        <audience>https://ai.azure.com</audience>
      </audiences>
    </validate-azure-ad-token>

    <!-- 2. Remember who called, before the Authorization header is replaced -->
    <set-variable name="callerOid"
        value="@(context.Request.Headers.GetValueOrDefault("Authorization","").AsJwt()?.Claims.GetValueOrDefault("oid", "unknown"))" />

    <!-- 3. Per-engineer limits: a per-minute burst limit and a monthly quota -->
    <llm-token-limit counter-key="@((string)context.Variables["callerOid"])"
        tokens-per-minute="400000"
        token-quota="20000000" token-quota-period="Monthly"
        estimate-prompt-tokens="false"
        remaining-quota-tokens-header-name="x-quota-remaining" />

    <!-- 4. Token metrics for chargeback (check Anthropic support for this policy on your tier) -->
    <llm-emit-token-metric namespace="apexbank-ai">
      <dimension name="API ID" />
      <dimension name="Caller" value="@((string)context.Variables["callerOid"])" />
    </llm-emit-token-metric>

    <!-- 5. Swap the caller's token for the gateway's managed identity -->
    <authentication-managed-identity resource="https://ai.azure.com" />
    <set-backend-service backend-id="foundry-claude" />
  </inbound>
  <backend>
    <base />
  </backend>
  <outbound>
    <base />
  </outbound>
  <on-error>
    <base />
  </on-error>
</policies>
```

What each numbered block does:
1. `validate-azure-ad-token` rejects anything that is not an Entra token from ApexBank's tenant (the bank's Entra directory), made for Foundry.
2. `set-variable` saves the caller's object ID (`oid`) from the token, because step 5 replaces the header.
3. `llm-token-limit` gives each engineer a short-time limit and a monthly quota. Over the limit, the caller gets a 429 and Claude Code waits and tries later.
4. `llm-emit-token-metric` writes token counts for each caller to Application Insights. Seema links callers to cost centres for billing.
5. `authentication-managed-identity` means the gateway, not the laptop, has the right to call Foundry.

To send Claude Code through the gateway, point the Foundry base URL at APIM, not at Foundry:

```bash
export ANTHROPIC_FOUNDRY_BASE_URL=https://apim-apexbank-ai.azure-api.net/anthropic
```

Claude Code still gets an Entra token for `https://ai.azure.com` and sends it. APIM checks it and sends the request on with its own identity. If your gateway handles sign-in differently, check the Claude Code LLM-gateway documentation for the right settings.

> **Enterprise tip:** start with high limits and **watch** before you enforce. In week 2, ApexBank ran the policy with a quota ten times higher than planned, and used the numbers to set the real limits. A limit set by guessing will either block real work on day one or never act at all.

#### 5. Running the bake-off in Azure Pipelines

There is **no official Azure Pipelines integration** for Claude Code, so you run the command line tool headless yourself. ApexBank's build servers have no internet access. So Node packages come from the internal store, and Claude Code reaches Foundry over the Private Endpoint (or APIM).

```yaml
# azure-pipelines/bakeoff.yml
trigger: none
pool: apexbank-ai-agents          # self-hosted, in the AI spoke, no direct internet egress

variables:
  CLAUDE_CODE_USE_FOUNDRY: "1"
  ANTHROPIC_FOUNDRY_BASE_URL: "https://apim-apexbank-ai.azure-api.net/anthropic"
  ANTHROPIC_DEFAULT_SONNET_MODEL: "claude-sonnet-5-5-apex"
  ANTHROPIC_DEFAULT_OPUS_MODEL: "claude-opus-5-5-apex"
  ANTHROPIC_DEFAULT_HAIKU_MODEL: "claude-haiku-5-5-apex"
  DISABLE_AUTOUPDATER: "1"

steps:
  - task: NodeTool@0
    inputs:
      versionSpec: "22.x"
  - script: npm install -g @anthropic-ai/claude-code --registry "$(INTERNAL_NPM_REGISTRY)"
    displayName: Install Claude Code from the internal mirror
  - task: AzureCLI@2
    displayName: Run golden tasks (Entra via workload identity federation)
    inputs:
      azureSubscription: sc-ai-bakeoff-wif
      scriptType: bash
      scriptLocation: inlineScript
      inlineScript: |
        python3 bakeoff/run_bakeoff.py \
          --tasks bakeoff/golden-tasks.json \
          --config "$(CONFIG)" --runs 3 \
          --out "$(Build.ArtifactStagingDirectory)/results-$(CONFIG).csv"
  - publish: $(Build.ArtifactStagingDirectory)
    artifact: bakeoff-results
```

Inside the `AzureCLI@2` task, the Azure CLI is signed in with the service connection's workload identity. So Claude Code's default sign-in finds it. There are no keys in the pipeline. The service connection's identity needs the Cognitive Services User role (or the APIM equivalent) and nothing more.

### The bake-off harness

The test program (harness) is the centre of both bake-offs. For each golden task it:

1. makes a **new git worktree** (a separate working folder) at a fixed commit;
2. calls `claude -p` with `--output-format json`;
3. copies in the **hidden tests** from the past PR, so the agent can't see or edit them;
4. runs the check;
5. records pass or fail, time, tokens and estimated cost.

One run of one golden task, step by step:

```mermaid
sequenceDiagram
  participant H as run_bakeoff.py
  participant G as git worktree
  participant C as claude -p
  participant T as Hidden tests
  participant O as Results CSV
  loop Each golden task, three runs
    H->>G: add a detached worktree at base_commit
    H->>C: prompt with allowed tools, max turns, budget and timeout
    C-->>H: JSON with cost, turns, tokens and session_id
    H->>G: record git diff --shortstat
    H->>T: copy hidden tests in after the agent finishes
    T-->>H: the check command passes or fails
    H->>G: remove the worktree
    H->>O: one row per run
  end
  H->>O: pass rate, stable tasks, median time, cost per passed run
```

A golden task looks like this:

```json
[
  {
    "id": "pay-017",
    "repo_language": "dotnet8",
    "base_commit": "4f2c9e1",
    "prompt": "Transfers above the customer's daily limit must be rejected with HTTP 422 and error code LIMIT_EXCEEDED. Follow the existing validator pattern in src/Payments.Api/Validation. Add unit tests.",
    "hidden_tests": "bakeoff/hidden/pay-017",
    "check": "dotnet test tests/Payments.Api.HiddenTests --filter Category=DailyLimit",
    "allowed_tools": ["Read", "Edit", "Write", "Glob", "Grep", "Bash(dotnet build *)", "Bash(dotnet test *)"],
    "max_turns": 30,
    "max_budget_usd": 4,
    "timeout_s": 1500
  }
]
```

And this is the program:

```python
#!/usr/bin/env python3
"""Golden-task bake-off harness for Claude Code.

Runs each task in a fresh git worktree, calls `claude -p --output-format json`,
copies in hidden tests, runs the check command, and writes one CSV row per run.
"""
import argparse
import csv
import json
import os
import shutil
import statistics
import subprocess
import tempfile
import time
from pathlib import Path

CONFIGS = {
    "A": {"label": "Foundry direct, sonnet", "model": "sonnet",
          "env": {"ANTHROPIC_FOUNDRY_BASE_URL": "https://apexbank-ai.services.ai.azure.com/anthropic"}},
    "B": {"label": "Foundry via APIM, sonnet", "model": "sonnet", "env": {}},
    "C": {"label": "Foundry via APIM, opusplan", "model": "opusplan", "env": {}},
    "D": {"label": "Foundry via APIM, haiku", "model": "haiku", "env": {}},
}
DEFAULT_TOOLS = ["Read", "Edit", "Write", "Glob", "Grep"]


def sh(cmd, cwd, timeout, env=None):
    return subprocess.run(cmd, cwd=cwd, env=env, capture_output=True, text=True, timeout=timeout)


def run_once(task, config, run_no, repo_root):
    workdir = Path(tempfile.mkdtemp(prefix=f"bake-{task['id']}-"))
    sh(["git", "worktree", "add", "--detach", str(workdir), task["base_commit"]], repo_root, 300)
    env = {**os.environ, **config["env"]}
    cmd = [
        "claude", "-p", task["prompt"],
        "--output-format", "json",
        "--model", config["model"],
        "--permission-mode", "acceptEdits",
        "--allowedTools", ",".join(task.get("allowed_tools", DEFAULT_TOOLS)),
        "--max-turns", str(task.get("max_turns", 25)),
        "--max-budget-usd", str(task.get("max_budget_usd", 3)),
    ]

    started = time.monotonic()
    try:
        proc = sh(cmd, workdir, task.get("timeout_s", 1200), env)
        result = json.loads(proc.stdout or "{}")
    except subprocess.TimeoutExpired:
        result = {"is_error": True, "subtype": "timeout"}
    except json.JSONDecodeError:
        result = {"is_error": True, "subtype": "unparseable_output"}
    wall_s = round(time.monotonic() - started, 1)

    sh(["git", "add", "--all", "--intent-to-add"], workdir, 60)   # so new files count too
    diffstat = sh(["git", "diff", "--shortstat"], workdir, 60).stdout.strip()

    # Hidden tests arrive only after the agent has finished, so it can't see or edit them.
    if task.get("hidden_tests"):
        shutil.copytree(repo_root / task["hidden_tests"], workdir, dirs_exist_ok=True)
    check = sh(["bash", "-lc", task["check"]], workdir, 1800)

    sh(["git", "worktree", "remove", "--force", str(workdir)], repo_root, 300)

    usage = result.get("usage") or {}
    return {
        "task": task["id"],
        "config": config["label"],
        "run": run_no,
        "passed": check.returncode == 0,
        "wall_s": wall_s,
        "turns": result.get("num_turns"),
        "input_tokens": usage.get("input_tokens"),
        "cache_read_tokens": usage.get("cache_read_input_tokens"),
        "output_tokens": usage.get("output_tokens"),
        "cost_usd_est": result.get("total_cost_usd"),
        "agent_error": result.get("is_error", False),
        "subtype": result.get("subtype"),
        "diffstat": diffstat,
        "session_id": result.get("session_id"),
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--tasks", required=True)
    ap.add_argument("--config", required=True, choices=CONFIGS)
    ap.add_argument("--runs", type=int, default=3)
    ap.add_argument("--repo", default=".")
    ap.add_argument("--out", default="results.csv")
    args = ap.parse_args()

    repo_root = Path(args.repo).resolve()
    tasks = json.loads(Path(args.tasks).read_text())
    config = CONFIGS[args.config]

    rows = [run_once(t, config, r, repo_root) for t in tasks for r in range(1, args.runs + 1)]

    with open(args.out, "w", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)

    passed = [r for r in rows if r["passed"]]
    cost = sum(r["cost_usd_est"] or 0 for r in rows)
    stable = sum(
        1 for t in tasks
        if len({r["passed"] for r in rows if r["task"] == t["id"]}) == 1
    )
    print(f"{config['label']}: pass rate {len(passed)}/{len(rows)}, "
          f"stable tasks {stable}/{len(tasks)}, "
          f"median wall {statistics.median(r['wall_s'] for r in rows)}s, "
          f"est. cost ${cost:.2f}, "
          f"est. cost per passed run ${cost / max(len(passed), 1):.2f}")


if __name__ == "__main__":
    main()
```

Notes on using it well:
- **The JSON fields** (`total_cost_usd`, `num_turns`, `usage`, `is_error`, `session_id`) are what Claude Code's JSON output contains at the time of writing. Print one result and check before you depend on them.
- **Cost is an estimate.** Claude Code estimates cost at list prices. On Foundry, the bill comes in CCU. So Seema compares the program's totals with **Cost Management** for the same period before anyone quotes a number.
- **"Stable tasks"** counts tasks whose result was the same in every run (all pass or all fail). It is the simplest honest measure of non-determinism (different results each time), and it is what Rekha asked for.
- **Keep the `session_id`.** It links each row to the chat record. That is your proof when someone asks "why did this one fail?"
- **For SwiftLaunch**, remove the APIM setups, set `ANTHROPIC_API_KEY`, use `npm test` checks, and run five tasks twice. The same script, in one evening.

Chapter 12 turns this program into a permanent set of tests ([Evaluating agents](#agentic-evals)).

> **Check the limits:** the program only measures if the hidden tests pass. A change can pass them and still add a useless library, break a coding rule or rewrite a file it should not touch. It still counts as a "pass". Read the pass rate together with the diffstat column (size of the change) and some diffs that a person has reviewed.

### Guardrails checklist

"I have a whiteboard and 30 minutes," says Vikram. "Which boxes come first?"

"The limits for every CI run, the monthly limit and your own golden tasks," you say. "The Foundry boxes can wait until you use it."

- [ ] Every option is checked against **gates** (data location, security, company rules) before anyone scores it, and every rejection has a written reason.
- [ ] For each Foundry deployment, record two things in the data path diagram. They are the **hosting label** (hosted on Azure or on Anthropic infrastructure) and the **deployment type** (Global or Data Zone Standard).
- [ ] Legal and compliance have reviewed **Anthropic's Commercial Terms and DPA**, not only Microsoft's.
- [ ] **ZDR** eligibility is confirmed per model, if you need it. You know which products (Managed Agents, managed Code Review) are not offered under ZDR.
- [ ] Model versions are **fixed** (`versionUpgradeOption: NoAutoUpgrade`, plus `ANTHROPIC_DEFAULT_*_MODEL` pointing at deployment names).
- [ ] Foundry uses **Entra ID only** (`disableLocalAuth`), with public network access off and a Private Endpoint.
- [ ] Content filtering is added on purpose, because **Claude in Foundry has none built in**.
- [ ] Every CI agent run has `--max-turns`, `--max-budget-usd`, a job timeout and a clear trigger. Nothing runs on every push.
- [ ] There is a **monthly** spend safety net: a workspace spend limit, or Azure budgets plus APIM `llm-token-limit` quotas.
- [ ] Golden tasks come from **your own history**, with hidden tests, and each runs at least three times.
- [ ] Cost per **merged PR** (including failed runs) is the cost measure, not cost per token.
- [ ] Claude Code's OpenTelemetry export is on wherever its default telemetry is off (Foundry, Bedrock, Vertex).
- [ ] The decision is written as an ADR or memo that includes the rejected options and a date to test again.

## War stories

Three teams, and each had a good reason for its choice. Look for the one small thing that was worth a check on the first day.

> [!WARNING]
> Fix the model version before you measure anything. If it can change by itself, your results may not compare.

> **Production war story: the model that changed during the test.** A team ran a four-week test. The model deployment was set to move to the latest version automatically. In week three the provider released a new version. Pass rates on the team's golden tasks moved by several points. Nobody noticed until the analysis showed two groups of results with a clear break between them. The team had to split three weeks of data and run part of it again. **The lesson:** fix versions before you measure anything. Write the exact deployment in every result row. Treat a model upgrade as a change that needs its own test.

> **Production war story: "it's in Foundry, so it's in Azure".** A product team chose the newest model in the Foundry list for a prototype. They thought that anything deployed through their Azure subscription stayed in Azure. The model's label was "hosted on Anthropic infrastructure". The data review of the prototype found this before any real data was sent, but only because one reviewer opened the model's information page. **The lesson:** the hosting label is per model and per deployment. Put it in your data path diagram. Check it in Gate 1, and check it again when someone adds a deployment. Consider an Azure Policy that limits which models can be deployed in regulated subscriptions (check the built-in policy definitions).

> **Production war story: the cheapest model that cost the most.** A team used the smallest, cheapest model for all coding work to save money. Token spend fell by two-thirds. Three months later:
>
> - the time to finish work had grown;
> - review comments per PR had nearly doubled;
> - engineers were quietly finishing half of the agent's tasks by hand.
>
> Measured per merged PR, with human rework, the "cheap" setup cost more than twice as much. **The lesson:** choose models by task (small ones for sorting and summaries, mid-size for most coding, the largest for hard planning). Judge the result by cost per merged PR and human minutes, not by the token bill.

## Interview corner

These questions check that you can defend a stack choice.

**Q: How do you choose between the Anthropic API directly and Claude on Microsoft Foundry?**
Start with your limits, not with features.

- If data must stay in Azure, or you need Entra sign-in, MACC billing or private networking, use Foundry (hosted on Azure). You accept some missing API features. The newest models may only be offered hosted on Anthropic infrastructure.
- If you want the newest models and features with little setup, go direct.

In Claude Code, changing is a few environment variables, so keep the decision easy to undo. More in [Tier 3](#agentic-interview-tier3).

**Q: If we buy Claude through Azure, is Microsoft our only data processor?**
No. In both Foundry hosting options, Anthropic sells and runs the model. It is an independent data processor under its Commercial Terms and DPA. Microsoft runs Foundry, the servers and billing. "Hosted on Azure" means prompts and outputs stay in Azure. "Hosted on Anthropic infrastructure" means they may not. Review both companies' terms. More in [Tier 3](#agentic-interview-tier3).

**Q: How would you measure the cost of an agent-assisted pull request?**
Add all model spend on all agent runs, including failed and stopped ones. Add review runs and the CI time the agent started. Divide by the merged agent-assisted PRs. Compare this with the real bill. Track human minutes per PR separately; they are usually the bigger part. Compare setups on golden tasks from your own history, run several times each. More in [Tier 2](#agentic-interview-tier2).

**Q: Our hub is Azure DevOps. How do we run Claude Code in Azure Pipelines?**
There is no official integration, so run the command line tool headless:

1. Install Node and `@anthropic-ai/claude-code` (from an internal store if build servers have no internet).
2. Sign in to Foundry with Entra through workload identity federation (a pipeline sign-in with no stored password), or with a Key Vault secret.
3. Call `claude -p` with `--allowedTools`, `--max-turns`, `--max-budget-usd` and `--output-format json`.

Use the Azure DevOps MCP Server for tasks. More in [Tier 2](#agentic-interview-tier2).

**Q: What is MCP, and why does it matter when choosing a stack?**
The Model Context Protocol is an open standard based on JSON-RPC (spec 2025-11-25, now under the Agentic AI Foundation). It connects agents to tools and data over stdio or Streamable HTTP. Remote servers use OAuth 2.1. So your agent's connections (GitHub, Azure DevOps, Azure) are not tied to one tool. You can also control them in one place, for example with managed settings or APIM. More in [Tier 1](#agentic-interview-tier1).

## Check your understanding

1. Name the five layers of the stack. Which one did SwiftLaunch and ApexBank choose in the same way?

<details><summary>Answer</summary>

Surface (the form of the tool), the place your own agents run, where the model runs, the gateway and the hub. Both chose Claude Code as the surface. Everything under it is different.

</details>

2. A Foundry deployment has the label "hosted on Anthropic infrastructure". Does it pass ApexBank's "data stays in Azure" rule?

<details><summary>Answer</summary>

No. That label means prompts and outputs may be processed outside Azure. Only "hosted on Azure" deployments pass.

</details>

3. If ApexBank buys Claude through Foundry, who are its data processors?

<details><summary>Answer</summary>

Anthropic, as an independent data processor under its own terms, and also Microsoft for Foundry and the servers. Both sets of terms need review.

</details>

4. Haiku costs $0.90 per passed task and Sonnet $1.90. Why can Sonnet still be the cheaper choice?

<details><summary>Answer</summary>

Because failed tasks cost people's time. Haiku passes 44% and Sonnet 71%. The rework on Haiku's failures is bigger than its token savings. Per completed task, Sonnet is about 45% cheaper.

</details>

5. What happens when an engineer goes over their `llm-token-limit` quota at the gateway?

<details><summary>Answer</summary>

APIM returns a 429 and Claude Code waits and tries later. The work stops until the quota allows more. That is why you watch real use before you set limits that are forced.

</details>

6. Your hub is Azure DevOps, and a supplier's demo shows a great feature that works only on GitHub. Do you move?

<details><summary>Answer</summary>

No. Run Claude Code headless in Azure Pipelines and use the Azure DevOps MCP Server. Moving 1,400 repos takes years. An agent feature is not worth it.

</details>

## Key takeaways

- The stack is **five decisions**: the form of the tool, where your own agents run, where the model runs, the gateway and the hub. Make them separately.
- **Claude Code** is the developer tool on every path. **The Agent SDK** is the same harness for your own agents. **Managed Agents** gives ease in place of control, and is not on Foundry.
- On **Microsoft Foundry**, read the **hosting label**. Hosted on Azure keeps prompts and outputs in Azure. Hosted on Anthropic infrastructure may not. In both, **Anthropic is an independent data processor**, so review its terms.
- Foundry gives **Entra ID, CCU billing, MACC eligibility, Private Endpoints and Data Zone Standard**. The cost is some missing API features and no built-in content filtering for Claude.
- **APIM** is the company's front door: `llm-token-limit` (Anthropic Messages supported on v2 tiers), token numbers for team billing, managed identity to servers and MCP control.
- **Don't move your hub for an agent.** GitHub has the Action, managed Code Review and the Copilot coding agent. Azure DevOps has the MCP Server and headless `claude -p` in Pipelines.
- Test with **gates first, then weighted scores**, on **golden tasks from your own history**, run several times. Judge cost **per merged PR**.
- **Fix model versions** before you measure, and limit every automatic run.
- SwiftLaunch decided in **a week** (Anthropic direct, Team plan, limited CI). ApexBank decided in **six weeks** (Foundry hosted on Azure, behind APIM, on Azure DevOps). Same method, different level of care.

## Next steps

- [Chapter 3 · Requirements and spec-driven development](#agentic-requirements)
- [The agentic stack evaluation matrix and cheat sheet](#agentic-scorecard)

## Sources

- Claude Code overview and settings: https://code.claude.com/docs/en/overview and https://code.claude.com/docs/en/settings
- Claude Code model configuration: https://code.claude.com/docs/en/model-config
- Claude Code MCP: https://code.claude.com/docs/en/mcp
- Claude Code headless mode: https://code.claude.com/docs/en/headless
- Claude Code GitHub Actions: https://code.claude.com/docs/en/github-actions
- Claude Code costs and monitoring: https://code.claude.com/docs/en/costs and https://code.claude.com/docs/en/monitoring-usage
- Claude Code on Microsoft Foundry and LLM gateways: https://code.claude.com/docs
- Claude models, pricing and data retention: https://platform.claude.com/docs/en/about-claude/models/overview and https://platform.claude.com/docs/en/about-claude/pricing
- Claude Agent SDK: https://platform.claude.com/docs/en/agent-sdk/overview
- Model Context Protocol specification (2026-07-28): https://modelcontextprotocol.io/specification/2026-07-28
- Microsoft Foundry, including Claude models: https://learn.microsoft.com/azure/ai-foundry/
- Azure API Management AI gateway capabilities: https://learn.microsoft.com/azure/api-management/genai-gateway-capabilities
- APIM `llm-token-limit` policy: https://learn.microsoft.com/azure/api-management/llm-token-limit-policy
- Azure DevOps (including the Azure DevOps MCP Server): https://learn.microsoft.com/azure/devops/
- Azure private endpoints: https://learn.microsoft.com/azure/private-link/private-endpoint-overview
- Microsoft Azure Consumption Commitment: https://learn.microsoft.com/marketplace/azure-consumption-commitment-benefit
- Cost Management: https://learn.microsoft.com/azure/cost-management-billing/
- GitHub Copilot coding agent and model policies: https://docs.github.com/en/copilot
- DORA research: https://dora.dev
- OWASP Top 10 for LLM Applications: https://owasp.org/www-project-top-10-for-large-language-model-applications/
