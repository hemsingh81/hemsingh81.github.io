---
title: Chapter 2 · Choosing and evaluating your Claude and Azure stack
track: Agentic SDLC
date: 2026-12-01
summary: The full option space for an agentic SDLC on Claude and Azure (Claude Code, MCP, the Agent SDK, Claude in Microsoft Foundry, the Anthropic API, Azure API Management, GitHub and Azure DevOps), an eight-criterion scorecard, and how a startup decides in a week while a bank runs a six-week bake-off.
---

## In short

"Claude on Azure" isn't one product. It's a stack of five decisions: **where developers work**, **where custom agents run**, **where the model runs**, **whether a gateway sits in front**, and **which SDLC hub ties it together**. This chapter maps every option, gives you an eight-criterion scorecard (latency, context handling, tool-use reliability, security and zero data retention, data residency, cost per PR, enterprise compliance and developer experience), and shows SwiftLaunch deciding in one week and ApexBank running a six-week bake-off. It ends with working setups for both, and a small harness that turns "which is better?" into numbers.

> **Related tracks:** [Azure Services Field Guide: Ch 8 · AI and data analytics services](#azs-ai-data).

## The bottleneck

### SwiftLaunch

**Week 2, Monday, 09:30.** "The redo" from Chapter 1 worked: six small auth PRs, all reviewed in under half an hour each. Leela Thakur, the CEO, is convinced, and gives Pranav two things: **one week** to pick a setup, and a **hard AI budget of $1,500 a month, all in, CI included**.

By 10:15 the whiteboard has nine items on it:
- Claude Code on **Team plan seats**, or everyone on **API keys**?
- Tara Nambiar: "We're on Azure anyway. Shouldn't we go through **Microsoft Foundry**?"
- Chirag Dubey: "**Fable 5.2** for everything. It's the best model."
- Ojas Rawat: "Nothing touches payments without a human. I don't care which model."
- The **Claude Code GitHub Action** for `@claude` mentions?
- The managed **Code Review** product?
- The **GitHub Copilot coding agent**, which can use Claude models?
- **Claude Managed Agents**?
- An **MCP server** for GitHub so the agent can read issues?

**Wednesday, 16:40.** Tara is reconciling the week's receipts when a line in the Anthropic Console makes her put her coffee down. Chirag's experimental workflow runs Claude on **every push to every branch**, with no turn or budget cap. It has run 41 times since yesterday and spent **$63**. That's 4% of the month's budget in one day, on a branch nobody will merge.

That evening, Pranav messages you:

> **Pranav:** No platform team, one week, $1,500 a month. Which of these nine things do I actually need? And how do I stop a robot spending our month's budget overnight?

### ApexBank

**Week 3.** The sanctioned pilot from Chapter 1 is running: 40 engineers, Claude Code against a pilot Foundry resource, managed settings locked down. It's going well enough that Girish Venkatesan, the CIO, wants a long-term decision. He gives you **six weeks** to bring a decision memo to the board's technology committee.

The first steering meeting has 23 people in it. Procurement brings a requirements spreadsheet with **47 rows**, most of them unscoreable ("Solution must be enterprise-grade"). After 90 minutes, five non-negotiables emerge, each with an owner:

1. **Data stays in Azure.** Prompts contain code, and code sometimes contains test fixtures that look a lot like customer data. (Shalini Bhardwaj, CISO.)
2. **Entra ID sign-in.** No shared API keys on laptops or in pipelines. (Shalini.)
3. **MACC billing.** ApexBank has a Microsoft Azure Consumption Commitment, and Girish wants AI spend to count against it rather than opening a new supplier contract. (Bhavna Trivedi, FinOps.)
4. **Private networking.** Private Endpoints only, and the Azure Pipelines build agents have **no direct internet egress**. (Madhav Srinivasan, Head of Platform Engineering.)
5. **Model-risk evidence.** Pinned model versions, a validation report, and proof that results are stable enough to rely on. (Rekha Pillai, Head of Model Risk and Compliance.)

Then the questions nobody can answer:
- Bhavna: "What does an agent-assisted pull request **cost**? Not per token. Per PR."
- Rekha: "If we buy Claude through Azure, is Microsoft our only data processor?"
- Madhav: "Azure DevOps is our hub. 1,400 repos aren't moving to GitHub. What works with that?"
- Sachin Goyal, the Payments developer from the pilot: "Whatever we choose, if it's slower than my phone, people will go back to their phones."

You have six weeks and a room full of people who each own one veto.

> **Aha!** Both teams are asking the same question at different scales: **what are the options, and how do we compare them on evidence rather than opinion?** SwiftLaunch needs an answer by Friday; ApexBank needs one an auditor can read. The method is the same; only the rigour changes.

## How the agentic solution works

### The stack in five layers

**In plain English:** "which AI should we use?" is really five separate questions. Answer them one at a time and each answer gets easier; answer them as one and you end up arguing about models when the real blocker is a contract.

**The everyday analogy:** think of it like setting up a delivery business. You choose the **vehicles** your drivers use (the surfaces developers work in), whether you also run **robot vans** on fixed routes (custom agents), **which depot** supplies the goods (where the model runs, and under whose contract), whether there's a **toll gate** that meters and controls every trip (the AI gateway), and the **road network** everything runs on (your SDLC hub).

```mermaid
flowchart TB
  subgraph S["Where work happens"]
    CC["Claude Code<br/>CLI, IDE, desktop, web"]
    SDK["Claude Agent SDK<br/>custom internal agents"]
    CI["CI agents<br/>GitHub Action or headless CLI"]
  end
  subgraph G["Optional AI gateway"]
    APIM["Azure API Management<br/>auth, token limits, metrics"]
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

The gateway is optional: every surface can also talk to a model endpoint directly. Let's take the layers one at a time.

Where the analogy breaks: in a delivery business, the vans don't care which depot loaded them. Here the depot (where the model runs) quietly removes options elsewhere: choose Foundry and Managed Agents disappears from layer 2; choose Azure DevOps and the managed Code Review disappears from layer 5.

**A real-life worked example: the same five questions, two answers.**

| Layer | SwiftLaunch (decided in week 2) | ApexBank (decided in week 9) |
|---|---|---|
| 1 · Surface | Claude Code CLI and IDE on Team seats | Claude Code CLI and VS Code under managed settings |
| 2 · Custom agents | None yet | The Agent SDK on Container Apps |
| 3 · Where Claude runs | The Anthropic API | Foundry, hosted on Azure, Data Zone Standard |
| 4 · Gateway | None; workspace limits instead | Azure API Management |
| 5 · Hub | GitHub | Azure DevOps |

Only layer 1 is the same, which is why both teams can share `CLAUDE.md` habits, skills and hooks even though everything underneath differs.

> **Boundary check:** the layers are separate decisions, not independent ones. A gate in one layer (ApexBank's "data stays in Azure" in layer 3) can rule out options in another. Draw the five layers first, then mark which choices each gate removes, before anyone scores anything.

### Layer 1: where developers work (Claude Code and MCP)

**Claude Code** is Anthropic's agentic coding tool, and it comes in several surfaces that share the same harness, memory files and settings:

**In plain English:** one agent, several windows onto it. Developers pick the window they like; the rules behind every window are the same.

| Surface | Best for | Notes |
|---|---|---|
| **CLI** (terminal) | Engineers who live in the terminal; scripting; CI | The full-power surface. Headless mode (`claude -p`) is what CI pipelines use |
| **VS Code and JetBrains extensions** | Engineers who want diffs and plans inside their editor | Same agent, with IDE integration |
| **Desktop app** | People less comfortable in a terminal; parallel sessions | Check the current docs for platform support |
| **Web** | Kicking off tasks from a browser and reviewing later | Runs in Anthropic-managed cloud environments connected to GitHub; check the current docs for supported repositories and networks. Not an option for ApexBank's Azure DevOps repos or its residency rule |

All surfaces read the same `CLAUDE.md` files, the same `.claude/settings.json` and the same managed settings. That's important: you choose a surface **per developer**, but you set governance **once**.

**Models and aliases.** In Claude Code you can pick a model by alias rather than by full ID:

| Alias | What it gives you | Typical use |
|---|---|---|
| `sonnet` | Sonnet 5.5 (`claude-sonnet-5-5`) | Most coding work |
| `opus` | Opus 5.5 (`claude-opus-5-5`) | Hard planning, tricky debugging, reviews |
| `fable` | Fable 5.2 (`claude-fable-5-2`) | The hardest problems; highest cost |
| `haiku` | Haiku 5.5 (`claude-haiku-5-5`) | Cheap triage, classification, summaries |
| `opusplan` | Opus to plan, Sonnet to execute | A good default for complex tasks |
| `opus[1m]`, `sonnet[1m]` | The 1M-token context variants | Very large codebases or long investigations |
| `default`, `best` | Claude Code's recommended default, or the most capable model available | Let the tool choose |

You can also set **effort**: `low`, `medium`, `high`, `xhigh` or `max`. Higher effort means more thinking, more tokens and usually better results on hard tasks. All four Claude 5 models support a 1M-token context window and up to 128K output tokens.

**A real-life worked example: SwiftLaunch's routing on a normal Tuesday** (from ADR-007, below):

| Task | Alias | Why |
|---|---|---|
| Label and summarise 12 new issues | `haiku` | Cheap, checkable, a human reads the result anyway |
| Add the waitlist-count endpoint | `sonnet` | Ordinary coding, well covered by the `api-endpoint` skill |
| Change refund handling in `packages/pay` | `opusplan` | Ojas marks payments as critical: Opus plans, Sonnet writes |
| Untangle an 18-month-old race in session handling | `fable`, by name | One of Chirag's "named, hard problems", from the experiments workspace |

> **Boundary check:** an alias is a moving target. `sonnet` means the newest Sonnet your provider offers, so it can change under you when a new model ships. That's fine for SwiftLaunch; for anything you've validated (ApexBank's model-risk sign-off), pin each alias to a deployment with the `ANTHROPIC_DEFAULT_*_MODEL` variables shown in the blueprint.

**Edge cases and exceptions:**

- **Bigger isn't free.** The 1M-token variants and `max` effort spend more tokens per call; on a small, well-scoped task they buy nothing. Default to the smallest setting that passes your golden tasks.
- **Headless can't click "allow".** OAuth for remote MCP servers needs a browser, so CI uses a token in a header instead (above). Plan CI credentials separately from laptop sign-in.

**MCP** (the Model Context Protocol) is how Claude Code reaches beyond the repository: GitHub issues, Azure DevOps work items, Azure resources, internal documentation. A few facts that shape your stack choice:
- MCP servers use **stdio** (a local process) or **Streamable HTTP** (a remote server). The older HTTP+SSE transport is deprecated.
- In Claude Code, servers can be scoped **local** (just you, the default), **project** (committed in `.mcp.json`) or **user** (all your projects).
- Remote servers usually use **OAuth 2.1**, completed interactively with `/mcp` or `claude mcp login <name>`. **Headless runs can't complete OAuth**, so CI uses tokens passed in headers instead.
- **Tool search** (deferred tool loading) is on by default, so many MCP tools don't flood the context.
- Organisations can control which servers are allowed with managed settings (`allowedMcpServers`, `deniedMcpServers`, `allowManagedMcpServersOnly`) or a `managed-mcp.json`.

### Layer 2: custom internal agents (the Agent SDK and Managed Agents)

Sometimes the agent isn't a person at a terminal. It's a **PR triage bot**, a **migration factory** that upgrades 200 services, or an **on-call agent** that reads alerts. For those you have two options.

**In plain English:** when the "developer" is a program, not a person, you either run the agent yourself (the SDK) or let Anthropic run it for you (Managed Agents). The trade is control against plumbing.

**The everyday analogy:** running your own delivery vans versus hiring a courier. Your own vans go wherever you like and carry whatever you like, but you insure, fuel and park them. The courier is easier and comes with rules about what it will carry and where. Where the analogy breaks: with agents, "where the courier drives" is also where your data goes, so for ApexBank the courier's convenience is outweighed by residency.

**The Claude Agent SDK** (Python `claude-agent-sdk`, TypeScript `@anthropic-ai/claude-agent-sdk`) gives you Claude Code's harness as a library: the same tools, hooks, subagents, MCP support, permissions, sessions and skills. **You host it**: on Azure, typically as a container on Container Apps. **You choose the model provider**: an API key, or a cloud provider such as Foundry. This is ApexBank's choice for internal agents, because the agent, its network and its identity all stay inside ApexBank's Azure estate.

**Claude Managed Agents** (in beta) is the opposite trade. **Anthropic hosts the agent harness** for you, in a managed cloud sandbox or in a sandbox you host yourself. It removes a lot of plumbing. But it's **not available on Foundry**, and it's **not eligible for zero data retention** except in the self-hosted sandbox configuration. That makes it a reasonable option for a startup experimenting with background agents, and not the default for a regulated bank.

> **Boundary check:** "you host it" means you own its patches, its identity and its logs. An SDK agent on Container Apps is one more service for Deepa's on-call rota, with a managed identity to scope and a version to keep current. Count that before choosing it for a single, small bot.

> **Enterprise tip:** Microsoft also has its own agent platform, the Foundry Agent Service and the Agent Framework, covered in [Azure agents](#azure-agents). It's a fine choice for agents built around Azure OpenAI or multiple providers. In this masterclass we use the Claude Agent SDK because it shares Claude Code's permissions, hooks and `CLAUDE.md`, so your developers' guardrails and your bots' guardrails are the same code.

### Layer 3: where Claude runs

This is the layer that decides most of ApexBank's non-negotiables. There are three main options.

**In plain English:** this layer answers "whose computers process our prompts, and under whose contract?" The same model can sit behind different answers, and the label on each deployment tells you which.

**The everyday analogy:** the same chef's recipes served in two kitchens. One is the canteen in your own building (hosted on Azure); the other is the chef's own restaurant across town (hosted on Anthropic infrastructure). The menu looks identical, and the label on each dish says which kitchen cooked it. Where the analogy breaks: in both kitchens, the chef's company still handles your order under its own terms. "Hosted on Azure" changes where; it doesn't remove Anthropic as a processor.

| | Anthropic API (direct) | Microsoft Foundry, **hosted on Azure** | Microsoft Foundry, **hosted on Anthropic infrastructure** |
|---|---|---|---|
| **Who sells and operates the model** | Anthropic | Anthropic, as seller and operator; Microsoft runs Foundry, the infrastructure and billing | Same as hosted on Azure |
| **Data processor** | Anthropic | **Anthropic is an independent data processor** under its Commercial Terms and DPA | Same |
| **Where prompts and outputs are processed** | Anthropic's infrastructure | **Inside Azure**: prompts and outputs never leave Azure | **May be processed outside Azure** |
| **Contract** | Anthropic Commercial Terms and DPA | Anthropic's terms, plus Microsoft's for Foundry. Claude models are "Non-Microsoft Products" | Same |
| **Billing** | Anthropic invoice | Azure Marketplace, in **Claude Consumption Units (CCU)**, **MACC-eligible** | Same |
| **Identity** | API keys (per workspace) | **Entra ID** (scope `https://ai.azure.com/.default`) or keys | Same |
| **Networking** | Public endpoint | Foundry networking, including Private Endpoints | Check the current docs |
| **Models** | All current Claude models, newest first | Opus 5.5, Sonnet 5.5, Haiku 5.5 and older models; some gated | **Fable 5.x is only offered here** (preview) |
| **Deployment types** | Not applicable | **Global Standard**, or **Data Zone Standard** (US only, for some models) | Check the current docs |
| **API feature gaps** | None; new features land here first | Rejects the Files API, code execution, API Agent Skills and programmatic tool calling. No Managed Agents | Check the current docs |
| **Content filtering** | Your responsibility | **No built-in content filtering for Claude**: add Azure AI Content Safety or an APIM policy | Same |

A few terms in that table need unpacking:
- **Hosted on Azure vs hosted on Anthropic infrastructure.** Every Claude model in the Foundry catalogue carries one of these labels. "It's in Foundry" does **not** automatically mean "it's in Azure". Read the label for every deployment.
- **Independent data processor.** Buying Claude through Azure changes **who bills you**. It doesn't remove Anthropic from the data flow. In **both** hosting options, Anthropic is the seller and operator of the model and processes data as an independent processor under its own Commercial Terms and Data Processing Addendum (DPA). Rekha and Shalini must review **Anthropic's terms**, not only Microsoft's.
- **CCU.** Foundry bills Claude in Claude Consumption Units through an **Azure Marketplace** subscription. You'll see the charges in Cost Management alongside everything else.
- **MACC-eligible.** Claude on Foundry can count toward a Microsoft Azure Consumption Commitment. Check the terms of your own agreement.
- **Global Standard vs Data Zone Standard.** Global Standard can route requests across Azure's global capacity. **Data Zone Standard** keeps processing within a data zone; for Claude today that's the **US** data zone, for hosted-on-Azure versions of some models. A US bank that wants US-only processing picks Data Zone Standard where it's offered.

Here's where a prompt is processed on each path, and who bills for it:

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

**Retention and training.** On Anthropic's commercial offerings (Team, Enterprise, the API and the cloud platforms), customer data isn't used for training unless the customer opts in. Commercial API retention defaults to **30 days**. **Zero data retention (ZDR)** is arranged per organisation through Anthropic's account team; some of the newest models (such as Fable) require 30-day retention, so **check eligibility** for each model you plan to use. On Foundry, ask both Anthropic and Microsoft how retention applies to your specific deployments.

> **Aha!** The best model isn't always where your data is allowed to go. Fable 5.2 is offered on Foundry only as **hosted on Anthropic infrastructure**. For ApexBank, whose rule is "data stays in Azure", Fable fails the residency gate no matter how well it scores. That's not a flaw in the scorecard. It's the scorecard working.

**A real-life worked example: Rekha's three-line data-flow check.** In week 1 of the bake-off, she asks for one row per proposed deployment, and checks two things: the hosting label, and the deployment type against ApexBank's "US-only processing where offered" preference.

| Proposed deployment | Hosting label | Deployment type | Verdict |
|---|---|---|---|
| Sonnet 5.5 | Hosted on Azure | Data Zone Standard (US) | **Pass** |
| Fable 5.2 | Hosted on Anthropic infrastructure | Not applicable | **Fail** the residency gate |
| A model offered only as Global Standard | Hosted on Azure | Global Standard | **Conditional:** stays in Azure but may route outside the US. Allowed only for non-sensitive work, with a written exception |

Three rows, three different outcomes, and none of them depended on how clever the model was.

> **Boundary check:** "prompts and outputs stay in Azure" is a statement about processing location. It isn't a statement about who may access data, how long it's retained or which terms apply; those come from the contracts and the retention settings. Residency is one gate, not the whole compliance answer.

**Edge cases and exceptions:**

- **Labels are per model, and can change.** A model offered "hosted on Anthropic infrastructure" today may be offered hosted on Azure later, and vice versa for previews. Record the label with a date and re-check it in every bake-off.
- **Feature gaps bite late.** Code that uses the Files API or code execution on the direct API fails on Azure-hosted deployments. Run the golden tasks on the path you'll actually use, not on the one that's easiest to set up.
- **ZDR is per model.** A ZDR arrangement doesn't automatically cover every model you deploy later; some require 30-day retention. Check eligibility when you add a deployment.

> **Mini-challenge:** a product team at ApexBank wants Fable 5.2 for an internal prototype that reads only synthetic data, never customer data or production code. Does the residency gate still rule it out?

<details><summary>Answer</summary>

The gate as written says "data stays in Azure", so yes, unless someone with authority grants a scoped exception. That's the right outcome: the decision to send *any* data outside Azure is Rekha's and Shalini's, not the prototype team's. A sensible exception would be time-boxed, limited to a separate subscription with synthetic data only, and logged in the decision memo, with Azure Policy restricting which models can be deployed in regulated subscriptions.

</details>

> **Watch out!** Because there's **no built-in content filtering for Claude in Foundry**, don't assume Azure's defaults are protecting you. If your policy requires content filtering, add it yourself: Azure AI Content Safety, or the APIM `llm-content-safety` policy (check its support for the Anthropic Messages API on your tier).

### Layer 4: a gateway in front (Azure API Management)

An **AI gateway** is a single front door that every agent request passes through. **In plain English:** one checkpoint that every model call passes, so identity, limits, metering and logging happen in one place instead of on 650 laptops. On Azure, that's **Azure API Management (APIM)**, which has policies built for model traffic:
- **`llm-token-limit`** enforces tokens-per-minute limits and token quotas per key (per team, per engineer, per app). It **supports the Anthropic Messages API on APIM v2 tiers**.
- **`llm-emit-token-metric`** sends token counts to Application Insights, with dimensions you choose, for **chargeback** (billing teams for what they use) or **showback** (just showing them). Check Anthropic support on your tier.
- **`llm-content-safety`** checks prompts with Azure AI Content Safety. Check Anthropic support.
- **`llm-semantic-cache-lookup`** and **`llm-semantic-cache-store`** cache similar requests. Check Anthropic support; for coding agents, cache hit rates are usually low anyway.
- **Load balancing and circuit breakers** across several backends, for example two Foundry deployments in different regions.
- **Managed identity to backends**, so no model keys live on laptops or in pipelines.
- **MCP governance**: APIM can expose existing REST APIs as MCP servers and put governance in front of existing MCP servers.

**The everyday analogy:** a motorway toll plaza with a number-plate camera. Every car passes it, so it can check who's allowed on, meter the trip, and send the bill to the right company. Where the analogy breaks: a toll plaza can't stop a car mid-journey. `llm-token-limit` counts tokens as they're used, so a long agent session can be cut off with a 429 halfway through a task.

Here's what a request looks like through the gateway:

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

**When to skip the gateway.** A gateway adds a network hop (measure it, but it's usually small next to model latency), the cost of an APIM v2 instance, and one more thing to run. SwiftLaunch doesn't need one yet; workspace spend limits and per-run caps cover a six-person team. ApexBank needs one from the first wave, because it's the only place to enforce per-team limits, produce chargeback data and keep keys off laptops for 650 engineers.

**A real-life worked example: is 20 million tokens a month enough?** The blueprint's policy gives each engineer a monthly quota of 20,000,000 tokens. Use the coding session from the cost-per-PR example below: about 1.2M input and 40K output, so roughly 1.24M tokens a session.

- 20M ÷ 1.24M is about **16 sessions a month** per engineer.
- An engineer running two agent sessions a working day uses that in about **8 working days**.
- With prompt caching, much of that input is cache reads. Whether cached tokens count against the quota, and at what weight, depends on the policy's behaviour for your API; check the `llm-token-limit` docs before you set the number.

That arithmetic is why the enterprise tip in the blueprint says to watch before you enforce: a quota set from a guess would have cut off ApexBank's heaviest users in their second week.

> **Boundary check:** a gateway is a single point of failure by design. If APIM is down, nobody at ApexBank can reach Claude. Size it for the peak (650 engineers at 09:30 on a Monday), deploy it zone-redundant, and decide in advance whether a gateway outage means "no AI" or "fail over to a second region".

**Edge cases and exceptions:**

- **Streaming and counting.** With `estimate-prompt-tokens="false"`, the policy counts from the usage the model reports. A stream cut short may be counted differently from a completed one; test it with your client.
- **One identity, many callers.** If a pipeline's workload identity runs jobs for twelve teams, its `oid` puts all twelve on one quota and one chargeback line. Give each team's service connection its own identity.

> 🔗 **Deep dive:** The design of the same gateway, with failover and chargeback, as an interview answer: [Interview bank · Tier 3 — Q46. Design Azure API Management as ApexBank's AI gateway](#agentic-interview-tier3/h-q46-design-azure-api-management-as-apexbank-s-ai-gateway-token-limits-chargeback-and-failover).

### Layer 5: the SDLC hub (GitHub or Azure DevOps)

The hub is where code, work items and pipelines live. It decides which **ready-made** agent integrations you get, and which you'll build yourself.

**In plain English:** wherever your code already lives decides which agent features arrive ready-made and which you'll script yourself. It almost never justifies moving the code.

**The everyday analogy:** the railway gauge. Trains built for one gauge run on that network without fuss; on another, you need adaptors at every border. Where the analogy breaks: here the adaptor is cheap. Running `claude -p` in an Azure Pipelines job is an afternoon's work, while changing gauge (moving 1,400 repos) takes years.

| Capability | GitHub | Azure DevOps |
|---|---|---|
| **Claude in CI** | Official **Claude Code GitHub Action**, `anthropics/claude-code-action@v1`, with `@claude` mentions; quick setup with `/install-github-app` | **No official integration.** Run the Claude Code CLI headless (`claude -p`) in a pipeline job yourself |
| **Managed AI code review** | Claude **Code Review** (Team and Enterprise plans, on GitHub; customised with `REVIEW.md` and `CLAUDE.md`; not available to ZDR or HIPAA organisations) | Build your own review job with `claude -p` and structured output |
| **Assign an issue to an agent** | The **GitHub Copilot coding agent**, which can use Claude models once admins enable the model policies | No equivalent first-party option; build one with the Agent SDK |
| **MCP server** | **GitHub MCP server**, remote at `https://api.githubcopilot.com/mcp/`, OAuth or a personal access token | **Azure DevOps MCP Server**: remote at `https://mcp.dev.azure.com/{organization}` (Streamable HTTP, Entra auth, needs an Entra-backed organisation; Claude Code needs a custom Entra app registration), or local with `npx @azure-devops/mcp` and a PAT or Entra. Check its current GA status |
| **Secret scanning** | GitHub Advanced Security: secret scanning and push protection | GitHub Advanced Security for Azure DevOps (check the current product name and features) |

Three notes on the agents that live inside GitHub:
- The **Claude Code GitHub Action** is Claude Code itself, so it honours your `CLAUDE.md` and settings. It accepts `claude_args`, so every flag you use locally (`--max-turns`, `--max-budget-usd`, `--allowedTools`) works in CI. It can also run against Foundry with the `use_foundry` input.
- The **GitHub Copilot coding agent** is GitHub's own agent harness, which can run Claude models. It reads GitHub's instruction files rather than Claude Code's settings and hooks, so you'd maintain guardrails in two places.
- **GitHub Copilot Workspace** was a technical preview, and GitHub ended it in 2025 (check the GitHub changelog). Don't build a process on it. The agentic options on GitHub today are Claude Code (CLI and Action) and the Copilot coding agent.

> **Boundary check:** "ready-made" means someone else's defaults. The GitHub Action is quick, but its trigger rules, permissions and caps are still yours to set, and the Copilot coding agent keeps its guardrails in different files from Claude Code. Fewer integrations you build yourself doesn't mean fewer you have to govern.

> **Enterprise tip:** Don't migrate your SDLC hub to get an agent feature. Moving 1,400 repos, their pipelines, permissions and audit history is a multi-year programme; running `claude -p` in an Azure Pipelines job is an afternoon. ApexBank stays on Azure DevOps.

### The evaluation scorecard

Now you have the options. Here's how to compare them on evidence. **In plain English:** first throw out anything that breaks a hard rule, then score what's left against what matters to *you*, with a written reason for every score.

**The everyday analogy:** buying a house. Deal-breakers first: within half an hour of school, and no more than you can borrow. Then a weighted wish list for the survivors: garden, light, a quiet street. You never trade a deal-breaker for a nicer garden. Where the analogy breaks: houses don't change after you view them. Models and their hosting labels do, so the scorecard needs a re-test date. The eight criteria below are a condensed view of the full twelve-criterion matrix, with every option scored, in [the evaluation matrix and cheat sheet](#agentic-scorecard); this is the method.

| Criterion | What it really means | How to measure it in a bake-off |
|---|---|---|
| **Latency** | How long until the agent is useful, and how long a whole task takes | p50 and p95 time to first token; median minutes per golden task |
| **Context handling** | Finds the right code in a big repository and stays coherent in long sessions | Pass rate on tasks that need five or more files; failures that appear late in sessions |
| **Tool-use reliability** | Calls the right tools with valid arguments, recovers from errors, works with your MCP servers | Share of tasks finished with no human rescue; malformed tool calls; MCP errors |
| **Security and zero data retention** | Retention and training terms, ZDR eligibility, permission controls, managed settings, audit | Document review, plus a configuration test: can a normal user switch a control off? |
| **Data residency** | Where prompts and outputs are processed and stored | A data-flow diagram; the hosting label and deployment type of every model |
| **Cost per PR** | All-in model spend per merged pull request | The harness below, reconciled against the real bill |
| **Enterprise compliance** | Contracts, Entra sign-in, RBAC, billing route (MACC), support for model-risk validation | A checklist completed with legal, procurement and compliance |
| **Developer experience (DX)** | Setup time, editor fit, and whether people choose it voluntarily | A short survey plus usage telemetry |

Two rules make the scorecard work:
1. **Gates before weights.** Some criteria are pass/fail. If an option fails a gate, it's out, however well it scores elsewhere. For ApexBank, data residency, security and enterprise compliance are gates. For SwiftLaunch, there are no hard gates yet.
2. **Weights reflect your constraints.** The same criteria, weighted differently, give different (and correct) answers for different organisations.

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

Score each surviving option 1 to 5 on each criterion, **with a line of evidence for every score**, and multiply by the weights.

**A real-life worked example: scoring B against C.** After Gate 1, ApexBank's weights sum to 100% across seven criteria. Here are the illustrative scores, each tied to a line of evidence from the week-5 table:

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

A gap of 0.1 on a 5-point scale is noise. The honest reading is "both are good; each wins somewhere", which is exactly why the memo routes by task: `sonnet` by default, `opusplan` for the legacy core estate.

> **Boundary check:** the weights are a statement of values, not a measurement. Move 10 points from cost to context handling and C wins, 4.15 to 4.05. That's fine, as long as the weights are agreed **before** anyone sees the scores, and written in the memo. Weights tuned after the results are a way to launder a decision already made.

**Edge cases and exceptions:**

- **Correlated criteria.** Latency, cost and model size usually move together, so scoring all three can count one fact three times. Note the correlation, or merge them.
- **Gates expire.** Fable failed residency "on this date". Put a re-test date on every gate result, and re-run Gate 1 when hosting labels change.

#### Cost per PR, properly

Cost per token is easy to find and nearly useless on its own. A cheap model that needs three attempts and an hour of human rework is expensive. Measure this instead:

**The everyday analogy:** judging a taxi by its rate per mile rather than by what the whole journey cost, including the wrong turn, the second taxi when the first broke down, and your time walking back. Where the analogy breaks: with agents, the "walk back" (human rework) usually costs far more than the fare.

```text
cost per merged PR =
    ( model spend on ALL agent runs,
      including failed and abandoned ones
    + model spend on automated review runs
    + CI minutes the agent triggered )
  / number of merged agent-assisted PRs
```

Then, separately, track **human minutes per merged PR** (writing the prompt, steering, reviewing, reworking). The model bill is usually the smaller number.

A worked example for SwiftLaunch, using **list prices (Dec 2026; check current pricing; Foundry bills in Claude Consumption Units)** of $2 / $10 per million input / output tokens for Sonnet 5.5, and $4 / $20 for Opus 5.5:

| Item | Tokens | Cost |
|---|---|---|
| Coding session on Sonnet 5.5 (input re-sent across about 30 turns) | 1.2M in, 40K out | 1.2 × $2 + 0.04 × $10 = **$2.80** |
| Automated review on Opus 5.5 | 200K in, 8K out | 0.2 × $4 + 0.008 × $20 = **$0.96** |
| Abandoned attempts (one in five sessions, about $2 each) | | **$0.50** per merged PR |
| **Total model spend per merged PR** | | **about $4.26** |

Most of that $4.26 is the coding session itself:

```mermaid
pie title Model spend per merged PR, about 4.26 dollars
  "Coding session on Sonnet 5.5" : 2.80
  "Automated review on Opus 5.5" : 0.96
  "Abandoned attempts" : 0.50
```

This ignores **prompt caching**, which makes repeated input much cheaper (check the current cache pricing), so real numbers are usually lower. At 120 agent-assisted PRs a month, that's roughly $510 of API spend. If interactive work is on per-seat plans instead, the seat cost is fixed, and cost per PR is the seat cost divided by PRs plus any API usage (CI, bots).

> **Boundary check:** cost per merged PR rewards merging. A configuration that merges more PRs that later need hotfixes looks cheap here and expensive in [Chapter 10](#agentic-change-roi). Always read it next to change failure rate and rework.

> **Mini-challenge:** ApexBank's config with Haiku 5.5 costs $0.90 in model spend per passed task; Sonnet 5.5 costs $1.90. Haiku passes 44% of golden tasks first time, Sonnet 71%. A failed task costs an engineer 45 minutes to finish by hand, at a loaded cost of $90 an hour. Which is cheaper per **completed** task?

<details><summary>Answer</summary>

Work it per 100 attempted tasks. Model spend is per **passed** task in the question, so per attempt it's roughly $0.90 × 0.44 = $0.40 for Haiku and $1.90 × 0.71 = $1.35 for Sonnet; call it $40 and $135 per 100 attempts. Human rework: Haiku fails 56 tasks × 0.75 h × $90 = $3,780; Sonnet fails 29 × 0.75 × $90 = $1,958. Totals: Haiku about $3,820, Sonnet about $2,093. **Sonnet is about 45% cheaper per completed task**, even though its token price is far higher. That's why the scorecard measures cost per merged PR, not cost per token. Haiku still wins for cheap, checkable jobs like triage and summaries.

</details>

### SwiftLaunch: a one-week decision

You send Pranav a plan that fits in a week and needs no platform team.

| Day | What | Who | Output |
|---|---|---|---|
| **Mon** | Pick **5 golden tasks** from last month's merged PRs (a bug fix, a small feature, a test backfill, a refactor, a migration). For each, write the check command (the tests from the real PR) | Pranav, Nupur | `bakeoff/tasks.json` |
| **Tue** | Run the tasks in Claude Code against the **Anthropic API directly**, first with `sonnet`, then with `opusplan` | Chirag, Nupur | Pass/fail, minutes, tokens, cost |
| **Wed** | Tara creates a **Foundry** resource, deploys Sonnet 5.5, and re-runs the same tasks with `CLAUDE_CODE_USE_FOUNDRY=1` | Tara | The same metrics on the Foundry path |
| **Thu** | CI: the **GitHub Action** with caps on five real PRs; a trial of the managed **Code Review** on the same PRs | Tara, Ojas | Cost per CI run; review comments worth keeping |
| **Fri** | Score with the scorecard, decide, and write a one-page ADR (architecture decision record) | Pranav | ADR-007, "Our agent stack" |

What they found (illustrative numbers from the story, not benchmarks):

| Criterion | Anthropic API direct | Foundry (hosted on Azure) |
|---|---|---|
| Pass rate, `sonnet`, 5 tasks × 2 runs | 8 of 10 | 8 of 10 (same model, same results) |
| Median minutes per task | 7.5 | 7.8 |
| Setup time | 10 minutes | 40 minutes, plus a Marketplace subscription |
| Models available | All, including Fable 5.2 | Opus, Sonnet, Haiku 5.5; Fable only as hosted on Anthropic infrastructure |
| Billing | Separate Anthropic invoice; Team plan seats | One Azure bill in CCU. SwiftLaunch has no MACC; whether startup credits cover Marketplace models depends on the offer (check its terms) |
| Managed Code Review | Available with a Team or Enterprise plan on GitHub | Not relevant to the model path; still needs the plan |
| Cost per merged PR (API-priced) | About $4.30 | About the same, billed in CCU |

**The decision**, as written in ADR-007:
- **Humans:** Claude Code on **Team plan seats** for the six engineers. Predictable cost, an admin console, and access to the managed Code Review on GitHub.
- **CI and bots:** an **API key from a separate Console workspace** with its own monthly spend limit (check the current Console options), stored as a GitHub secret. Every workflow uses `--max-turns`, `--max-budget-usd` and a job timeout, and triggers only on an explicit `@claude` mention or a schedule. Never on every push.
- **Models:** `sonnet` by default, `opusplan` for anything Ojas marks as payments-critical, `haiku` for triage and summaries. No Fable by default; Chirag can use it for named, hard problems.
- **MCP:** the GitHub MCP server in a shared `.mcp.json`.
- **Not now:** the Copilot coding agent (a second set of guardrails to maintain), Managed Agents (no need for hosted background agents yet), an AI gateway.
- **Exit route:** switching Claude Code to Foundry is a handful of environment variables. Revisit when an enterprise customer asks for Azure-only processing. (It happens in [Chapter 9](#agentic-enterprise).)

The budget split, against the $1,500 cap:

| Line | Monthly amount | Control |
|---|---|---|
| Team plan seats for 6 | Fixed (check current pricing) | Admin console |
| CI and bots (API workspace) | $250 hard cap | Workspace spend limit; per-run `--max-budget-usd` |
| Experiments (Fable, new tools) | $150 | A second workspace with its own limit |
| Buffer | The rest | Reviewed at the monthly retro |

Here's how the caps nest, from the monthly ceiling down to a single CI run (the workflows are in the blueprint below):

```mermaid
flowchart TB
  cap["$1,500 a month, all in"]
  cap --> seats["Team plan seats for 6<br/>fixed, admin console"]
  cap --> ci["CI and bots workspace<br/>$250 hard cap"]
  cap --> exp["Experiments workspace<br/>$150, Fable and new tools"]
  cap --> buf["Buffer<br/>reviewed at the monthly retro"]
  ci --> act["claude.yml on an @claude mention<br/>20 turns, $2 a run, 20 minutes"]
  ci --> dep["Weekly dependency brief<br/>haiku, 5 turns, $0.50 a run"]
```

> **Small team tip:** At six people, the scorecard is a 30-minute conversation with a table on a whiteboard, not a project. The discipline that matters is the **golden tasks**: real work from your own repo, with a check command. Five of them beat any public benchmark for your decision.

> **Boundary check:** five tasks run twice can tell you a path is broken or badly slow. It can't tell you one model is better than another: 8 of 10 against 7 of 10 is one run's difference, well inside the noise. SwiftLaunch's question was "does the Foundry path work as well as the direct one?", which a small sample can answer. "Which model is best for us?" needs more tasks and more runs.

**Edge cases and exceptions:**

- **Golden tasks the agent has already seen.** A task taken from last month's merged PR may have its solution sitting in the repo's history or a branch. Start each run from the commit *before* the change, in a clean worktree, as the harness does.
- **A check command that's too kind.** If the "test from the real PR" only asserts that a function exists, every attempt passes. Read each check and confirm it fails on the base commit.

> 🔗 **Deep dive:** How to pick and maintain golden tasks so they stay honest over months is in [Evaluation matrix and cheat sheet — Choosing golden tasks](#agentic-scorecard/h-choosing-golden-tasks).

> **Mini-challenge:** on Friday, Chirag argues for Fable 5.2 as the default: "It's the best model, and we're not a bank, so residency doesn't matter." Using only the numbers in this chapter, what's the strongest counter-argument?

<details><summary>Answer</summary>

Cost per merged PR, not residency. Sonnet already passed 8 of 10 golden tasks at about $4.30 per merged PR. A pricier model has to buy enough extra passes, or save enough human rework, to beat that, and nobody has measured that on SwiftLaunch's own tasks. ADR-007's answer is the right one: Fable for named, hard problems from the $150 experiments workspace, where its value can be measured, and `sonnet` by default.

</details>

### ApexBank: a six-week bake-off

ApexBank's version of the same method takes six weeks, because every gate has an owner and every claim needs evidence.

**In plain English:** the same golden-task method as SwiftLaunch's, with more tasks, more runs, written gates and a sign-off at the end, so that an auditor can follow every step from question to decision.

```mermaid
flowchart LR
  W1["Week 1 · Frame<br/>criteria, gates, golden tasks<br/>terms and threat model"] --> W2["Week 2 · Build<br/>Foundry, Private Endpoint<br/>APIM, build agents"]
  W2 --> G1{"Gate 1<br/>residency, security<br/>compliance"}
  G1 -->|"pass"| W3["Weeks 3 and 4 · Run<br/>30 tasks x 3 runs<br/>per configuration"]
  G1 -.->|"fail"| X["Ruled out<br/>with a written reason"]
  W3 --> W5["Week 5 · Analyse<br/>cost per PR, variance<br/>DX survey"]
  W5 --> G2{"Gate 2<br/>model risk sign-off"}
  G2 -->|"pass"| W6["Week 6 · Decide<br/>memo and rollout waves"]
```

| Week | Work | Owners |
|---|---|---|
| **1 · Frame** | Agree the eight criteria, weights and gates. Pick **30 golden tasks** from historical PRs: 10 in .NET 8, 6 in .NET Framework 4.8, 6 in Java, 6 in Angular, and 2 read-only COBOL comprehension tasks. Legal and compliance read **Anthropic's Commercial Terms and DPA** as well as Microsoft's terms. Shalini draws the data-flow diagram and threat model | You, Rekha, Shalini, Sachin, Hemant Arora for the legacy tasks |
| **2 · Build** | A Foundry resource in the AI spoke with a **Private Endpoint** and public access off. **Data Zone Standard** deployments where offered, pinned versions. An **APIM v2** instance with `llm-token-limit`. Self-hosted **Azure Pipelines agents** in the spoke, with egress only to the Private Endpoint and the internal package mirror | Madhav's Platform team |
| **Gate 1** | Paper and network checks of every candidate configuration against residency, security and compliance | Shalini, Rekha |
| **3–4 · Run** | Each surviving configuration runs all 30 tasks **three times** through the harness. The 40 pilot engineers do their real work through configuration B and log friction | Sachin, the pilot cohort |
| **5 · Analyse** | Bhavna reconciles harness estimates against Cost Management (CCU to dollars) and computes cost per PR. Rekha measures **variance** across the three runs. Madhav runs the DX survey | Bhavna, Rekha, Madhav |
| **Gate 2** | Model-risk sign-off: pinned versions, a validation report and the monitoring plan | Rekha |
| **6 · Decide** | Score, write the decision memo for Girish, plan the rollout waves | You |

**Gate 1 results.** Several options were ruled out before a single golden task ran, each with a written reason:

| Option | Gate 1 result | Reason |
|---|---|---|
| Fable 5.2 on Foundry | **Out** (for now) | Offered only as hosted on Anthropic infrastructure; fails "data stays in Azure" |
| Anthropic API direct | **Out** for production | Fails residency and MACC. Kept as a **control** on a synthetic repo, to measure what the Foundry path costs in latency and features |
| Claude Code on the web | **Out** | Anthropic-managed environments and GitHub repositories; fails residency and the hub |
| Claude Managed Agents | **Out** | Not available on Foundry; not ZDR-eligible except self-hosted |
| Managed Claude Code Review | **Out** | GitHub only; ApexBank's hub is Azure DevOps |
| GitHub Copilot coding agent with Claude | **Deferred** | Requires GitHub as the hub. Revisit for any future GitHub-hosted greenfield work |

**The configurations that ran:**

| Config | Description |
|---|---|
| **A** | Claude Code → Foundry (hosted on Azure, Data Zone Standard) directly over the Private Endpoint, `sonnet` |
| **B** | Same as A, but **through APIM** with Entra validation and token limits |
| **C** | Through APIM with `opusplan` (Opus 5.5 plans, Sonnet 5.5 executes) |
| **D** | Through APIM with `haiku` |
| **E** | An Agent SDK **review bot** prototype on Container Apps, through APIM, run against 50 historical PRs |

**Week 5 results** (illustrative numbers from the story, not benchmarks):

| Config | Pass rate (90 runs) | Tasks stable across all 3 runs | Median minutes | Model cost per passed task (est.) | DX (1–5) |
|---|---|---|---|---|---|
| A | 71% | 22 of 30 | 6.8 | $1.90 | 4.1 |
| B | 70% | 22 of 30 | 7.0 | $1.95 | 4.0 |
| C | 78% | 25 of 30 | 9.1 | $2.70 | 4.3 |
| D | 44% | 14 of 30 | 4.2 | $0.90 | 3.2 |

Plotting pass rate against model cost per passed task, on a $0 to $3 scale, shows the trade at a glance:

```mermaid
quadrantChart
  title Week 5 configurations, illustrative numbers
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

The review bot (E) flagged 61% of the issues human reviewers had raised on the 50 historical PRs, and produced 1.4 false alarms per PR. Good enough for a first-pass reviewer, not a replacement (Chapter 6).

What the numbers said:
- **The gateway cost almost nothing.** B was within noise of A on quality, and added about 0.2 seconds per call. Its per-engineer limits and chargeback data made it a clear win.
- **`opusplan` won on hard code.** C's advantage came almost entirely from the .NET Framework and Java tasks, the oldest and most tangled code. It became the default for Hemant's core-banking teams.
- **Haiku failed the variance test.** Only 14 of 30 tasks gave stable results. Rekha's verdict: fine for triage and summaries, not approved for code changes.
- **Cost per merged PR**, once Bhavna added review runs, abandoned sessions and CI, came to about **$5.40** for B and **$7.10** for C: small next to the engineer time either saved.

**A real-life worked example: what "22 of 30 stable" means for Rekha.** Config B passed 70% of its 90 runs, and 22 of its 30 tasks gave the same result all three times. So for 8 tasks, running the same prompt on the same commit sometimes passed and sometimes failed. Rekha's validation report turns that into a rule: for those 8 task *types*, the agent's output is a draft that a human must test, never a result anyone may rely on unchecked. The stable passes become the evidence for where agents may work with lighter review; the unstable ones become the list of places where review stays heavy.

> **Boundary check:** three runs per task detects gross instability; it doesn't measure a reliable probability. For a task that passes 2 runs in 3, a 95% confidence interval for its true pass rate runs from about 9% to 99%. For high-stakes task types, run more repetitions before writing a number into a validation report.

**Edge cases and exceptions:**

- **The pilot knows it's being watched.** The 40 pilot engineers logged friction on config B for two weeks. People in a pilot try harder and complain more precisely than they will in wave 3; treat the DX score as an upper bound.
- **The model moves mid-bake-off.** Pinned versions and `NoAutoUpgrade` exist for exactly this; see the first war story.

**The decision memo, in one paragraph.** ApexBank adopts **Claude Code (CLI and VS Code)** and the **Claude Agent SDK** for internal agents, using **Claude models on Microsoft Foundry, hosted on Azure, in Data Zone Standard deployments where available**, with **pinned versions**, reached only **through Azure API Management** over **Private Endpoints**, signed in with **Entra ID**, billed in CCU against the **MACC**. **Azure DevOps** remains the hub; agents run headless in **Azure Pipelines** on self-hosted agents. Default model routing: `sonnet` for most work, `opusplan` for the legacy core estate, `haiku` for triage only. Rollout in four waves of about 150 engineers, each gated on the previous wave's metrics.

> **Mini-challenge:** Madhav suggests dropping config A from wave 1 planning entirely, because "nobody will ever call Foundry without the gateway". Why did it earn its place in the bake-off anyway?

<details><summary>Answer</summary>

A is the control. Without it, you can't tell what the gateway itself costs. Because A and B ran the same tasks, the bake-off could show that APIM added about 0.2 seconds per call and no measurable quality loss, which is the evidence that made "always through the gateway" an easy rule to sign off rather than a leap of faith.

</details>

> **Enterprise tip:** Put the gate results in the memo, not just the winner. When the board asks "why not the newest model?", the answer "it failed our residency gate on this date, and we'll re-test when it's offered hosted on Azure" is far stronger than silence.

## Small team vs enterprise: the trade-offs

### SwiftLaunch (6 engineers)

| | SwiftLaunch |
|---|---|
| **Challenges** | One week, no platform team, a hard $1,500 monthly cap, an engineer who wants the most expensive model for everything, a CI job that already overspent |
| **Available solutions** | Claude Code via the Anthropic API (Team plan seats or API keys), Claude Code via Foundry, the GitHub Action, managed Code Review, the Copilot coding agent, Managed Agents, the GitHub MCP server |
| **How to choose** | Pick the path with the **least setup and the most features**, keep spend controls at the workspace and per-run level, and make sure the decision is cheap to reverse |
| **Advantages** | Ten-minute setup; newest models and features first; managed Code Review on GitHub; one fewer thing to operate |
| **Disadvantages** | A second supplier invoice; no Azure-native identity or networking; if an enterprise customer later demands Azure-only processing, there's a migration (a small one) |
| **Hidden costs** | Seat costs scale with headcount; CI runs add up quietly; the time it takes to keep `CLAUDE.md`, settings and the Action's config consistent |

### ApexBank (about 650 engineers)

| | ApexBank |
|---|---|
| **Challenges** | Five non-negotiables, each with a veto holder; Azure DevOps as the hub; no internet egress from build agents; auditors and model risk; 1,400 repos in five languages |
| **Available solutions** | Claude on Foundry (hosted on Azure, Global or Data Zone Standard), APIM as an AI gateway, Claude Code with managed settings, the Agent SDK on Container Apps, headless `claude -p` in Azure Pipelines, the Azure DevOps MCP Server |
| **How to choose** | Apply **gates first** (residency, security, compliance), then score the survivors on golden tasks from your own history, with variance measured across repeated runs |
| **Advantages** | Data stays in Azure; Entra sign-in and RBAC; MACC billing; per-team limits and chargeback; evidence an auditor can read |
| **Disadvantages** | Some API features aren't available on Azure-hosted deployments; the newest model (Fable 5.2) isn't available hosted on Azure; no first-party Azure Pipelines integration; more to build and run |
| **Hidden costs** | APIM v2 and network infrastructure; platform-team time for managed settings, pipeline templates and the gateway; legal review of two sets of terms; re-running the bake-off whenever a new model arrives |

> **How to choose:** choose **where the model runs** by your data and contract constraints, **the surface** by how your developers work, and **the hub** by where your code already lives. Never migrate a hub for an agent feature. And whatever you choose, keep the decision **reversible**: in Claude Code, the provider is a few environment variables, so your real lock-in is your guardrails and your golden tasks, which travel with you.

## The Claude + Azure blueprint

### SwiftLaunch setup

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

Commit this at the repo root. It's a **project-scoped** MCP server, so everyone gets the same one; Claude Code asks each engineer to approve project servers the first time. Each engineer sets `GITHUB_MCP_TOKEN` to a fine-grained personal access token with read access to issues and pull requests, or uses OAuth through `/mcp` instead.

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

Then add one line to the `ask` list in `.claude/settings.json` from Chapter 1, so any GitHub action the agent takes through MCP needs a human's yes:

```json
{
  "permissions": {
    "ask": ["mcp__github"]
  }
}
```

#### 3. The GitHub Action, with budget caps

This workflow runs only when someone writes `@claude` in an issue or PR comment, one run per issue or PR at a time, with a turn cap, a dollar cap and a timeout. That's the fix for Chirag's $63 day.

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

And a scheduled, read-only job that uses the cheapest model with a tiny cap:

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

> **Watch out!** `--max-budget-usd` works from Claude Code's **cost estimate**, and it's a per-run ceiling, not a monthly one. Keep the workspace spend limit as the monthly backstop, and check the current docs for exactly how a run behaves when it hits the cap.

### ApexBank setup

Here's what the five steps below build, end to end:

```mermaid
flowchart LR
  subgraph CALLERS["Callers"]
    dev["Pilot engineers<br/>Claude Code, az login"]
    pipe["Azure Pipelines agents<br/>workload identity, no egress"]
  end
  entra["Entra ID<br/>sg-ai-pilot-engineers"]
  apim["Azure API Management<br/>validate token, llm-token-limit"]
  subgraph SPOKE["AI spoke"]
    pe["Private Endpoint"]
    fdy["Microsoft Foundry<br/>public access off, no keys"]
    dep["Pinned deployments<br/>Data Zone Standard, no auto-upgrade"]
  end
  appi["Application Insights<br/>token metrics per caller"]
  entra -.->|"issues tokens"| CALLERS
  dev -->|"Entra token"| apim
  pipe -->|"Entra token"| apim
  apim -->|"gateway managed identity"| pe
  pe --> fdy
  fdy --> dep
  apim -.->|"llm-emit-token-metric"| appi
```

#### 1. The Foundry resource and a pinned Claude deployment (az CLI)

Claude models on Foundry need an **Azure Marketplace** subscription, and the first deployment of a Claude model may ask you to accept the offer's terms in the portal. After that, everything can be scripted.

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

The Bicep version is what goes into the platform repo, so every environment is identical and reviewed. Deployments on one account must be created one at a time, hence `@batchSize(1)`. Use the latest API version your tooling supports.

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

See [service security and private networking](#services-security) for the Private Endpoint and DNS pattern.

#### 3. Claude Code pointed at Foundry, signed in with Entra ID

For the pilot these variables live in managed settings (Chapter 1). Here they are as shell exports so you can see each one:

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

A quick smoke test of the endpoint itself, outside Claude Code. The `model` field is your **deployment name**:

```bash
TOKEN=$(az account get-access-token --scope https://ai.azure.com/.default --query accessToken -o tsv)
curl -s https://apexbank-ai.services.ai.azure.com/anthropic/v1/messages \
  -H "Authorization: Bearer $TOKEN" \
  -H "content-type: application/json" \
  -H "anthropic-version: 2023-06-01" \
  -d '{"model":"claude-haiku-5-5-apex","max_tokens":32,"messages":[{"role":"user","content":"Reply with OK"}]}'
```

For application code, the Python `anthropic` package includes an `AnthropicFoundry` client, and for JavaScript there's `@anthropic-ai/foundry-sdk`. Both speak the same Anthropic Messages API.

> **Watch out!** Remember that with Foundry, Claude Code's telemetry, error reporting and `/feedback` are **off by default**. If you want usage data for the bake-off (you do), turn on the OpenTelemetry export yourself, as in Chapter 1's managed settings.

#### 4. A minimal APIM front door with `llm-token-limit`

APIM sits between every caller and Foundry. Create an API with the path `anthropic` whose backend (`foundry-claude`) points at `https://apexbank-ai.services.ai.azure.com/anthropic`, give the APIM instance a managed identity with the **Cognitive Services User** role on the Foundry resource, and apply this policy. Remember: `llm-token-limit` supports the Anthropic Messages API on **APIM v2 tiers**.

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
1. `validate-azure-ad-token` rejects anything that isn't an Entra token from ApexBank's tenant, issued for the Foundry audience.
2. `set-variable` captures the caller's object ID (`oid`) from the token, because step 5 replaces the header.
3. `llm-token-limit` gives each engineer a burst limit and a monthly quota. Over the limit, the caller gets a 429 and Claude Code backs off.
4. `llm-emit-token-metric` writes token counts per caller to Application Insights; Bhavna joins callers to cost centres for chargeback.
5. `authentication-managed-identity` means the gateway, not the laptop, holds the right to call Foundry.

To send Claude Code through the gateway, point the Foundry base URL at APIM instead of at Foundry:

```bash
export ANTHROPIC_FOUNDRY_BASE_URL=https://apim-apexbank-ai.azure-api.net/anthropic
```

Claude Code still obtains an Entra token for `https://ai.azure.com` and sends it; APIM validates it and forwards with its own identity. If your gateway handles authentication differently, check the Claude Code LLM-gateway documentation for the matching settings.

> **Enterprise tip:** Start with generous limits and **watch** before you enforce. In week 2, ApexBank ran the policy with a quota ten times higher than planned and used the metrics to set the real numbers. A limit set from guesswork will either block real work on day one or never trigger at all.

#### 5. Running the bake-off in Azure Pipelines

There's **no official Azure Pipelines integration** for Claude Code, so you run the CLI headless yourself. ApexBank's build agents have no internet egress, so Node packages come from the internal mirror and Claude Code reaches Foundry over the Private Endpoint (or APIM).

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

Inside the `AzureCLI@2` task, the Azure CLI is signed in with the service connection's workload identity, so Claude Code's default credential chain picks it up. No keys in the pipeline. The service connection's identity needs the Cognitive Services User role (or the APIM equivalent) and nothing more.

### The bake-off harness

The harness is the heart of both bake-offs. It runs each golden task in a **fresh git worktree** at a fixed commit, calls `claude -p` with `--output-format json`, copies in the **hidden tests** from the historical PR (so the agent can't see or edit them), runs the check, and records pass/fail, time, tokens and estimated cost.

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

And the harness:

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
- **The JSON fields** (`total_cost_usd`, `num_turns`, `usage`, `is_error`, `session_id`) are those Claude Code's JSON output carries at the time of writing; print one result and check before you rely on them.
- **Cost is an estimate.** Claude Code estimates cost at list prices. On Foundry, the bill arrives in CCU, so Bhavna reconciles the harness totals against **Cost Management** for the same period before anyone quotes a number.
- **"Stable tasks"** counts tasks whose result was the same in every run (all pass or all fail). That's the simplest honest measure of non-determinism, and it's what Rekha asked for.
- **Keep the `session_id`.** It links each row to a transcript, which is your evidence when someone asks "why did this one fail?"
- **For SwiftLaunch**, drop the APIM configs, set `ANTHROPIC_API_KEY`, use `npm test` checks, and run five tasks twice. Same script, an evening's work.

Chapter 12 turns this harness into a permanent evaluation suite ([Evaluating agents](#agentic-evals)).

> **Boundary check:** the harness measures whether the hidden tests pass, nothing more. A change that passes them but adds an unused dependency, ignores a coding rule or rewrites a file it shouldn't is still a "pass". Pair the pass rate with the diffstat column and a sample of human-reviewed diffs.

### Guardrails checklist

- [ ] Every option is checked against **gates** (residency, security, compliance) before anyone scores it, and every rejection has a written reason.
- [ ] For each Foundry deployment, the **hosting label** (hosted on Azure or on Anthropic infrastructure) and **deployment type** (Global or Data Zone Standard) are recorded in the data-flow diagram.
- [ ] Legal and compliance have reviewed **Anthropic's Commercial Terms and DPA**, not only Microsoft's.
- [ ] **ZDR** eligibility is confirmed per model, if you need it; you know which products (Managed Agents, managed Code Review) aren't available under ZDR.
- [ ] Model versions are **pinned** (`versionUpgradeOption: NoAutoUpgrade`, plus `ANTHROPIC_DEFAULT_*_MODEL` pointing at deployment names).
- [ ] Foundry uses **Entra ID only** (`disableLocalAuth`), with public network access off and a Private Endpoint.
- [ ] Content filtering is added deliberately, because **Claude in Foundry has none built in**.
- [ ] Every CI agent run has `--max-turns`, `--max-budget-usd`, a job timeout and an explicit trigger. Nothing runs on every push.
- [ ] There's a **monthly** spend backstop: a workspace spend limit, or Azure budgets plus APIM `llm-token-limit` quotas.
- [ ] Golden tasks come from **your own history**, with hidden tests, and each runs at least three times.
- [ ] Cost per **merged PR** (including failed runs) is the cost metric, not cost per token.
- [ ] Claude Code's OpenTelemetry export is on wherever its default telemetry is off (Foundry, Bedrock, Vertex).
- [ ] The decision is written as an ADR or memo that includes the rejected options and a date to re-test.

## War stories

> **Production war story: the model that moved under the benchmark.** A team ran a four-week evaluation against a model deployment set to upgrade automatically to the latest version. In week three the provider rolled out a new version; pass rates on the team's golden tasks shifted by several points, and nobody noticed until the analysis showed two clusters of results with a sharp break between them. Three weeks of data had to be split and partly re-run. **The lesson:** pin versions before you measure anything, record the exact deployment in every result row, and treat a model upgrade as a change that needs its own evaluation.

> **Production war story: "it's in Foundry, so it's in Azure".** A product team picked the newest model in the Foundry catalogue for a prototype, assuming that anything deployed through their Azure subscription stayed in Azure. The model was labelled "hosted on Anthropic infrastructure". The prototype's data-flow review caught it before any real data was sent, but only because a reviewer clicked into the model card. **The lesson:** the hosting label is per model and per deployment. Put it in your data-flow diagram, check it in Gate 1, and re-check it whenever someone adds a deployment. Consider an Azure Policy that restricts which models can be deployed in regulated subscriptions (check the available built-in definitions).

> **Production war story: the cheapest model that cost the most.** A team standardised on the smallest, cheapest model for all coding work to save money. Token spend fell by two-thirds. Three months later, the team's cycle time had grown, review comments per PR had nearly doubled, and engineers were quietly finishing half of the agent's tasks by hand. Measured per merged PR, including human rework, the "cheap" setup cost more than twice as much. **The lesson:** route models by task (small models for triage and summaries, mid-size for most coding, the largest for hard planning) and judge the result by cost per merged PR and human minutes, not by the token bill.

## Interview corner

**Q: How do you choose between the Anthropic API directly and Claude on Microsoft Foundry?**
Start with constraints, not features. If you need data to stay in Azure, Entra sign-in, MACC billing or private networking, Foundry (hosted on Azure) is the path, accepting some API feature gaps and that the newest models may only be offered hosted on Anthropic infrastructure. If you want the newest models and features with minimal setup, go direct. In Claude Code, switching is a few environment variables, so keep the decision reversible. More in [Tier 3](#agentic-interview-tier3).

**Q: If we buy Claude through Azure, is Microsoft our only data processor?**
No. In both Foundry hosting options, Anthropic is the seller and operator of the model and an independent data processor under its Commercial Terms and DPA; Microsoft runs Foundry, the infrastructure and billing. "Hosted on Azure" means prompts and outputs stay in Azure; "hosted on Anthropic infrastructure" means they may not. Review both companies' terms. More in [Tier 3](#agentic-interview-tier3).

**Q: How would you measure the cost of an agent-assisted pull request?**
Total model spend on all agent runs (including failed and abandoned ones) plus review runs and agent-triggered CI, divided by merged agent-assisted PRs, reconciled against the real bill. Track human minutes per PR separately; they usually dominate. Compare configurations on golden tasks from your own history, run several times each. More in [Tier 2](#agentic-interview-tier2).

**Q: Our hub is Azure DevOps. How do we run Claude Code in Azure Pipelines?**
There's no official integration, so run the CLI headless: install Node and `@anthropic-ai/claude-code` (from an internal mirror if agents have no egress), authenticate to Foundry with Entra through workload identity federation (or a Key Vault secret), and call `claude -p` with `--allowedTools`, `--max-turns`, `--max-budget-usd` and `--output-format json`. Use the Azure DevOps MCP Server for work items. More in [Tier 2](#agentic-interview-tier2).

**Q: What is MCP, and why does it matter when choosing a stack?**
The Model Context Protocol is an open, JSON-RPC-based standard (spec 2025-11-25, now under the Agentic AI Foundation) for connecting agents to tools and data over stdio or Streamable HTTP, with OAuth 2.1 for remote servers. It means your agent's integrations (GitHub, Azure DevOps, Azure) aren't locked to one client, and you can govern them centrally, for example through managed settings or APIM. More in [Tier 1](#agentic-interview-tier1).

## Check your understanding

1. Name the five layers of the stack, and the one SwiftLaunch and ApexBank chose the same way.

<details><summary>Answer</summary>

Surface, custom-agent runtime, where the model runs, gateway and hub. Both chose Claude Code as the surface; everything underneath differs.

</details>

2. A Foundry deployment is labelled "hosted on Anthropic infrastructure". Does it pass ApexBank's "data stays in Azure" gate?

<details><summary>Answer</summary>

No. That label means prompts and outputs may be processed outside Azure. Only "hosted on Azure" deployments pass.

</details>

3. If ApexBank buys Claude through Foundry, who are its data processors?

<details><summary>Answer</summary>

Anthropic, as an independent data processor under its own terms, as well as Microsoft for Foundry and the infrastructure. Both sets of terms need review.

</details>

4. Haiku costs $0.90 per passed task and Sonnet $1.90. Why can Sonnet still be the cheaper choice?

<details><summary>Answer</summary>

Because failed tasks cost human time. With Haiku passing 44% and Sonnet 71%, the rework on Haiku's failures outweighs its token savings; per completed task Sonnet is about 45% cheaper.

</details>

5. What happens when an engineer exceeds their `llm-token-limit` quota at the gateway?

<details><summary>Answer</summary>

APIM returns a 429 and Claude Code backs off; the work stops until the quota allows more. That's why you watch real usage before setting enforced numbers.

</details>

6. Your hub is Azure DevOps and a vendor demo shows a great GitHub-only feature. Do you migrate?

<details><summary>Answer</summary>

No. Run Claude Code headless in Azure Pipelines and use the Azure DevOps MCP Server. Moving 1,400 repos is a multi-year programme; an agent feature isn't worth it.

</details>

## Key takeaways

- The stack is **five decisions**: surface, custom-agent runtime, where the model runs, gateway, and hub. Make them separately.
- **Claude Code** is the developer surface on every path; **the Agent SDK** is the same harness for your own agents; **Managed Agents** trades control for convenience and isn't on Foundry.
- On **Microsoft Foundry**, read the **hosting label**: hosted on Azure keeps prompts and outputs in Azure; hosted on Anthropic infrastructure may not. In both, **Anthropic is an independent data processor**, so review its terms.
- Foundry brings **Entra ID, CCU billing, MACC eligibility, Private Endpoints and Data Zone Standard**, at the cost of some API feature gaps and no built-in content filtering for Claude.
- **APIM** is the enterprise's front door: `llm-token-limit` (Anthropic Messages supported on v2 tiers), token metrics for chargeback, managed identity to backends and MCP governance.
- **Don't migrate your hub for an agent.** GitHub has the Action, managed Code Review and the Copilot coding agent; Azure DevOps has the MCP Server and headless `claude -p` in Pipelines.
- Evaluate with **gates first, then weighted scores**, on **golden tasks from your own history**, run several times, and judge cost **per merged PR**.
- **Pin model versions** before you measure, and cap every automated run.
- SwiftLaunch decided in **a week** (Anthropic direct, Team plan, capped CI); ApexBank decided in **six weeks** (Foundry hosted on Azure, behind APIM, on Azure DevOps). Same method, different rigour.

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
- Model Context Protocol specification (2025-11-25): https://modelcontextprotocol.io/specification/2025-11-25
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
