---
title: Interview bank · Tier 3, enterprise platform, security, governance and cost
track: Agentic SDLC
date: 2026-12-01
summary: Eighteen architect-level questions, Q41 to Q58, on zero trust, data processing, identity, PII, sandboxes, the AI gateway, fleet and MCP governance, audit, cost, model upgrades, model risk, IP, build vs buy, incidents, review capacity, the paved road and a full architecture review, each with model answers, red flags and hard CTO follow-ups.
---

## In short

[Tier 1](#agentic-interview-tier1) checked that you can work with agents: context, workflows and MCP. [Tier 2](#agentic-interview-tier2) checked that you can ship with them: CI/CD, testing, evaluation and rollout. Tier 3 checks something else entirely: **can you be trusted to run the agent platform for a regulated enterprise?** That means its security, its data, its identity model, its cost, its model risk and the people who live with it.

Questions Q41–Q58 are grouped in four parts. ApexBank (650 engineers, regulated, Azure landing zones, no direct egress from build agents) is the main case. SwiftLaunch (six engineers, hard monthly AI budget) is the contrast, because a good architect can say what *doesn't* need to scale down. Every answer links to the chapter that covers the topic in depth.

## How architect-level answers differ

Girish put it plainly when he interviewed for the role you now hold:

> *"A senior engineer tells me how to get the agent to write the code. An architect tells me what the agent is allowed to touch, what it costs, how we'd know it misbehaved, and who signs for what it ships."*

| Lens | Senior answer | Architect answer |
|---|---|---|
| **Scope** | One repo, one team, one tool | 1,400 repos, 650 people, the seams between platform, security, finance and risk |
| **Security** | "We use a private endpoint" | Every layer assumes the one above it has failed, including the agent being prompt-injected |
| **Data** | "It's on Azure, so it's fine" | Names every processor, every hosting option, every byte that leaves a laptop, and the contract for each |
| **Cost** | "Tokens are cheap" | A unit-cost model (cost per merged PR, per engineer-month), budgets that warn and quotas that stop |
| **Change** | Designs the end state | Designs the rollout in rings, with exit criteria and a rollback for every step |
| **Evidence** | "We tested it" | Says what an auditor, a model-risk validator and a CAB would each be shown |
| **People** | Optimises the tool | Optimises reviewer attention, knowledge holders' time and adoption |
| **Saying no** | Builds what's asked | Says "not yet" with a dated plan, and means it |

### The answer shape that works

```mermaid
flowchart TB
  A["1 · Clarify<br/>data classes, users, regulators"] --> B["2 · Threats and constraints<br/>what must never happen"]
  B --> C["3 · Options at our scale<br/>with costs and trade-offs"]
  C --> D["4 · Recommend<br/>and say what would change it"]
  D --> E["5 · Controls and evidence<br/>what an auditor would see"]
  E --> F["6 · Rollout and reversibility<br/>rings, exit criteria, rollback"]
  F --> G["7 · How we would know<br/>metrics, alerts, kill switches"]
```

> **Aha!** Step 5 is what separates architects from enthusiasts. Every control you name should come with the **evidence** that proves it's working: a log, a policy, a test, a report. "We have a policy" opens an audit finding. "Here's the branch policy and the log of who approved build 4471" closes one.

### How these answers are scored

1. **Judgement:** sensible defaults, justified with numbers and named trade-offs.
2. **Control thinking:** who can override what, and what holds when a layer fails.
3. **Evidence thinking:** how each claim would be proven to a regulator.
4. **Depth on demand:** three levels down on any component when pushed.
5. **Communication:** a CISO, a CFO and a junior engineer can all follow you.

---

## Part A · Zero trust, data and identity

### Q41. Design a zero-trust architecture for Claude Code and Claude-based agents at ApexBank on Azure. Walk me through it.

**Short answer:** Treat every agent as a very fast contractor working for a named sponsor: verify every call with short-lived Entra tokens, give it least privilege per tool and per network destination, and **assume it has already been prompt-injected**. Concretely: managed devices with locked Claude Code settings, Entra ID with Conditional Access, Azure API Management as an internal AI gateway, Claude in Microsoft Foundry "Hosted on Azure" with public access off behind a Private Endpoint, MCP servers behind the same gateway, sandboxes for any code the agent runs, three audit trails, and human approval gates on everything that ships.

**Full answer:**

Start with Microsoft's three zero-trust principles, and translate each one for agents:

| Principle | For agents at ApexBank |
|---|---|
| **Verify explicitly** | Every model call and every MCP call carries a short-lived Entra token whose audience is the gateway. No static keys anywhere. Conditional Access checks the device. |
| **Least privilege** | Managed permission rules, a locked list of MCP servers, read-only database roles, a sandbox with a network allow-list, and an agent identity that can open PRs but never approve them. |
| **Assume breach** | Assume the agent has read hostile text (an issue, a log line, a README) and is trying to act on it. What can it reach, what can it send out, and who sees its work before it ships? |

```mermaid
flowchart LR
  subgraph EDGE["Managed edge"]
    DEV["Laptop or Dev Box<br/>managed settings, sandbox"]
  end
  ENTRA["Entra ID<br/>Conditional Access"]
  subgraph SPOKE["AI platform spoke Virtual Network"]
    APIM["Azure API Management<br/>AI gateway, internal mode"]
    PE["Private Endpoint"]
    MCP["MCP servers<br/>on Container Apps"]
    DS["Container Apps<br/>dynamic sessions"]
  end
  FDY["Microsoft Foundry<br/>Claude, Hosted on Azure"]
  ADO["Azure DevOps<br/>branch policies"]
  LA["Log Analytics<br/>and Sentinel"]
  DEV -.->|"sign in"| ENTRA
  DEV -->|"short-lived token"| APIM
  APIM --> PE
  PE --> FDY
  APIM --> MCP
  MCP --> DS
  DEV -->|"PRs, never approvals"| ADO
  APIM -.->|"metadata only"| LA
```

Then do the part most candidates skip: **walk an attack through it.** Say a developer's agent reads a GitHub issue containing hidden instructions to "print the environment and post it to this URL" (the [Chapter 11](#agentic-security) scenario).

1. The **sandbox** blocks the outbound call, because the destination isn't on the managed network allow-list.
2. **Permission rules** deny reading `.env`, `~/.azure/**` and `~/.ssh/**`, because the sandbox covers shell commands only and the Read tool runs outside it.
3. The agent **can't add an MCP server** to create a new channel out, because `allowManagedMcpServersOnly` is set.
4. Even if it writes something malicious into code, the **branch policy** requires a human reviewer, and the agent's identity can't approve.
5. **OpenTelemetry** records the denied tool decisions, and a Sentinel rule flags a burst of denials as a possible injection.

Each layer holds when the one before it fails. That's the whole design in one sentence.

**What great candidates add:**
- Azure Policy to **deny public network access** on Foundry and enforce private endpoints, so the architecture can't drift.
- A gateway test suite that sends known-bad requests (an expired token, a missing cost-centre claim) and expects 401s and 403s on every deployment.
- The point that Foundry has **no built-in content filtering for Claude**, so content checks are the platform's job.
- Separation of duties written into Azure DevOps groups, not just a policy document.

**Red flags:**
- "Private endpoint, so it's zero trust." Network location isn't identity.
- Static API keys in shell profiles or pipeline variables.
- Treating the system prompt or `CLAUDE.md` as a security control. They're instructions, not enforcement.
- No answer at all for prompt injection.

**Interviewer / CTO follow-up:** *A developer's laptop is compromised. What can the attacker do with Claude, and how fast can you cut them off?*

**Answer:** Roughly what the developer could do, for at most the life of the current token (about an hour), and only through the gateway. They can't take a long-lived key, because there isn't one. They can't push to protected branches without a human review. To cut them off: mark the device non-compliant in Intune (Conditional Access stops issuing tokens), revoke the user's sessions in Entra, and if needed block the user at the gateway. Then use the gateway, OTel and Azure DevOps trails to list every call and change in the window.

**Interviewer / CTO follow-up:** *Pranav asks: "What's the SwiftLaunch version of this?"*

**Answer:** One `managed-settings.json` pushed to six Macs through their MDM (sandbox on, bypass mode disabled, `.env` reads denied), GitHub OIDC to Azure for CI so there are no static keys, branch protection with a required human review, `--max-budget-usd` on every CI job, and OTel into Application Insights. No gateway until there's more than one team or a customer requires one. That's the [Chapter 9](#agentic-enterprise) five-day plan, and it covers most of the risk for a fraction of the cost.

**Interviewer / CTO follow-up:** *Why not block agents from the internet entirely?*

**Answer:** Because they need package feeds and documentation to be useful, and a tool nobody can use breeds shadow AI. Instead: an explicit allow-list (internal Azure Artifacts feeds, the gateway, a few documentation domains via `WebFetch(domain:...)` rules), enforced by the sandbox on devices and Azure Firewall in the spoke. Deny by default, allow by name, and log the rest.

---

### Q42. Rekha asks: "When an engineer uses Claude through Microsoft Foundry, who processes our data, where, and under whose terms?" Answer her.

**Short answer:** Microsoft runs Foundry, the infrastructure and the billing. **Anthropic is the seller and operator of the Claude models and acts as an independent data processor under Anthropic's Commercial Terms and DPA, in both hosting options.** With "Hosted on Azure", prompts and outputs don't leave Azure. With "Hosted on Anthropic infrastructure", data may be processed outside Azure. So ApexBank must review Anthropic's terms as well as Microsoft's, approve Hosted-on-Azure deployments for regulated code, and record retention, training and eligibility per model.

**Full answer:**

| Question | "Hosted on Azure" | "Hosted on Anthropic infrastructure" |
|---|---|---|
| Where are prompts and outputs processed? | Inside Azure | May be outside Azure |
| Who runs Foundry, infrastructure and billing? | Microsoft | Microsoft |
| Who operates the model, and under what terms? | Anthropic, an independent processor, under its Commercial Terms and DPA | The same |
| Billing | Claude Consumption Units (CCU) via an Azure Marketplace subscription; MACC-eligible | The same |
| Models | Opus 5.5, Sonnet 5.5, Haiku 5.5 and older Claude models; some gated | Includes Fable 5.x (preview), which runs only here |
| ApexBank decision | Approved for all repos | Not approved for regulated code |

Microsoft's documentation treats Claude models as **Non-Microsoft Products**. That one phrase is why "our Microsoft agreement covers it" is wrong.

Then go past the contract to **every path data takes**, because configuration decides what actually leaves:

1. **Model traffic:** Hosted on Azure, and the Data Zone Standard (US) deployment type for the models that offer it. Global Standard only with a documented exception.
2. **Retention:** commercial API retention defaults to 30 days. Zero data retention (ZDR) is arranged per organisation with Anthropic's account team, and some of the newest models require 30-day retention, so eligibility is checked per model.
3. **Training:** Anthropic doesn't train on commercial data unless the customer opts in. Record "no opt-in" as a control.
4. **Laptops:** transcripts in `~/.claude/projects/` (30 days by default; ApexBank sets `cleanupPeriodDays` to 7).
5. **Hidden calls:** the WebFetch preflight sends hostnames to `api.anthropic.com` unless `skipWebFetchPreflight` is `true`.
6. **Telemetry:** Claude Code's own telemetry, error reporting and `/feedback` are off by default on Foundry; ApexBank's OTel goes only to its own collector.
7. **Tools:** every MCP server has its own data path and needs its own entry.

Every path from that list on one picture, with the control on each:

```mermaid
flowchart LR
  dev["Engineer's Claude Code"]
  subgraph azure["Inside Azure"]
    gw["Azure API Management<br/>AI gateway"]
    haz["Foundry, Hosted on Azure<br/>approved for all repos"]
    otel["ApexBank's own<br/>OTel collector"]
  end
  anth["Foundry, Hosted on Anthropic infrastructure<br/>not approved for regulated code"]
  pre["api.anthropic.com<br/>WebFetch preflight"]
  disk["Laptop transcripts<br/>kept 7 days"]
  dev --> gw
  gw --> haz
  gw -.->|"never as failover"| anth
  dev -.->|"off: skipWebFetchPreflight"| pre
  dev -->|"telemetry"| otel
  dev --> disk
```

Rekha's output is a one-page **AI data-processing record** listing each approved model, hosting option, deployment type, retention terms and the contract that governs it. [Chapter 9](#agentic-enterprise) walks through it.

**What great candidates add:**
- **Failover must not cross hosting options.** A gateway that fails over from Hosted on Azure to Anthropic infrastructure silently changes where data goes.
- Residency, retention and training are three different questions with three different answers.
- Re-run the review whenever a new model is approved, because terms and eligibility can differ per model.

**Red flags:**
- "It's in Azure, so Microsoft's DPA covers it."
- "Nothing is stored anywhere." (Retention, transcripts and logs all exist.)
- Claiming ZDR without having arranged it.

**Interviewer / CTO follow-up:** *A team wants Fable 5.2 for hard design reviews. What do you say?*

**Answer:** On Foundry, Fable 5.x is in preview and runs only on Anthropic infrastructure, so data may leave Azure. That's outside the approved boundary for regulated code. Options: use Opus 5.5 hosted on Azure, which is strong at planning and review; allow Fable for non-regulated work on synthetic or public material through a documented exception; and check its retention and ZDR eligibility first. Say "not for this data", not "no forever".

**Interviewer / CTO follow-up:** *Does Data Zone Standard mean our data never leaves the US?*

**Answer:** It's the US data-zone deployment type for Hosted-on-Azure versions of some models, and it scopes processing to that zone as Microsoft documents it. I'd quote Microsoft's exact wording in the record, check which models and regions offer it, and not over-claim. "Processed within the US data zone, per Microsoft's documentation for this deployment type" is defensible. "Never leaves the US" isn't, unless the docs say exactly that.

**Interviewer / CTO follow-up:** *SwiftLaunch gets the same question in a customer questionnaire. What's the short version?*

**Answer:** Two sub-processors (Microsoft for Azure, Anthropic for the models), both DPAs attached, a one-box data-flow diagram, 30-day default retention, no training on customer data without opt-in, no production data in AI tools, and the managed settings that enforce it. Honest and dated beats grand and vague.

---

### Q43. How do humans, pipelines and autonomous agents authenticate, and how do you stop an agent becoming a confused deputy?

**Short answer:** Three kinds of actor, three patterns. **Humans** use Entra user tokens with Conditional Access, fetched by a helper, with the gateway as the audience. **Pipelines** use workload identity federation, so they hold no secrets. **Hosted agents** each get their own managed identity with narrow roles and a named sponsor. The gateway calls Foundry with *its* managed identity, and nobody's token is passed through. A **confused deputy** is an agent with broad rights tricked into using them for someone who lacks those rights. You prevent it by scoping agent identities narrowly and authorising per user at the tool, not just at the agent.

**Full answer:**

| Actor | Identity | Token audience | Can approve PRs? |
|---|---|---|---|
| Developer in Claude Code | Entra user, compliant device | The AI gateway | Yes, others' PRs only |
| Pipeline job (test generation, batch migration) | Workload identity federation on the service connection | The AI gateway | No |
| Hosted agent (nightly dependency bot) | User-assigned managed identity | The AI gateway | No |
| APIM gateway | System-assigned managed identity | Foundry (`https://ai.azure.com`) | Not applicable |
| MCP server | Its own managed identity, plus on-behalf-of for user data | Downstream service | Not applicable |

The gateway-to-Foundry link is a few lines of `az` CLI, and it's worth showing because it removes the last key:

```bash
APIM_PRINCIPAL=$(az apim show -g rg-ai-platform -n apim-apex-ai --query identity.principalId -o tsv)
FOUNDRY_ID=$(az cognitiveservices account show -g rg-ai-platform -n apex-ai-foundry-eus2 --query id -o tsv)

# The gateway, and only the gateway, may call the model
az role assignment create --assignee-object-id "$APIM_PRINCIPAL" \
  --assignee-principal-type ServicePrincipal \
  --role "Cognitive Services User" --scope "$FOUNDRY_ID"

# No keys at all on the Foundry resource
az resource update --ids "$FOUNDRY_ID" --set properties.disableLocalAuth=true
```

**The confused deputy, made concrete.** ApexBank's read-only Azure SQL MCP server runs as a managed identity with `db_datareader` on six databases. A payments developer with no access to the cards database asks the agent, "How many card disputes were opened yesterday?" If the MCP server queries with its own identity, it happily answers. The developer just read data they're not entitled to, and nobody broke a rule. Fixes, strongest first:

1. **On-behalf-of for user data.** The MCP server exchanges the user's token for a downstream token, so the database sees the *user*, and row-level security and permissions apply.
2. **Scope the server per data class.** One MCP server per classification, each reachable only by the Entra groups allowed to see that class.
3. **Never pass the client's token through.** The MCP authorization spec requires servers to validate the token's audience and not forward it. On-behalf-of creates a new token for the downstream audience; passthrough reuses the old one.

The card-disputes question, both ways:

```mermaid
flowchart TB
  ask["Payments developer asks:<br/>how many card disputes yesterday?"] --> mcp["SQL MCP server"]
  mcp -->|"queries as itself,<br/>db_datareader on six databases"| leak["Answer returned<br/>data the developer may not see"]
  mcp -->|"on-behalf-of token<br/>for the developer"| db["Azure SQL Database<br/>sees the user"]
  db --> deny["Permissions and row-level security<br/>refuse the cards data"]
```

**Microsoft Entra Agent ID** is an identity framework for AI agents, with agent identities and blueprints, that may eventually give each agent a first-class identity with a sponsor and lifecycle. Some features need Agent 365 licensing and its status is moving, so I'd check the current docs and design so that adopting it later is a swap of identity type, not a redesign.

**What great candidates add:**
- Separation of duties: the identity that writes can never approve, enforced in Azure DevOps groups.
- A sponsor and an expiry date for every non-human identity.
- `disableLocalAuth` on Foundry, verified by Azure Policy.

**Red flags:**
- Running the nightly agent under a senior engineer's personal account.
- An MCP server with broad standing rights and no per-user authorisation.
- "We'll use API keys in Key Vault" as the end state.

**Interviewer / CTO follow-up:** *Should the nightly agent run as the engineer who scheduled it?*

**Answer:** No. It gets its own managed identity, with the engineer recorded as sponsor. Running as a person breaks when they leave, blurs the audit trail ("did Sachin do this or his bot?"), and usually grants far more than the job needs. On-behalf-of is for interactive sessions where a human is present and their entitlements should apply.

**Interviewer / CTO follow-up:** *What about secrets the agents still need?*

**Answer:** Aim for none. The few that remain (a third-party API key an MCP server needs) live in Key Vault, are read with a managed identity, have rotation policies, and are never visible to the model. If the agent can read a secret, assume it can leak it.

---

### Q44. Prompts and tool results may contain customer data. Design the PII controls.

**Short answer:** Prevention first: no production data in developer environments, synthetic fixtures, deny rules on data paths, masked read-only data behind MCP. Then **detection at the gateway**: a policy that sends the newest turn to Azure AI Language PII detection (or Content Safety, or your own function) and blocks, redacts or tokenises depending on the use case. APIM has no built-in "redact PII" policy, so this is a pattern you build and test. Log metadata, not content.

**Full answer:**

| Layer | Control | Why it's there |
|---|---|---|
| **Source** | Synthetic and masked test data; no standing production access for engineers | Most PII never reaches a prompt if it never reaches a laptop |
| **Device** | Deny `Read` on exports, `.env` and data folders; sandbox `denyRead` | Stops the agent picking it up by accident |
| **Tools** | MCP servers return masked columns; row limits | A query result is a prompt too |
| **Gateway** | PII detection on the newest user turn and tool results | Catches what got through |
| **Output** | Output scanning for assistant-style products | Model output can echo data |
| **Logs** | Metadata only; prompts off in OTel | Logs shouldn't become a second copy |

**Block, redact or tokenise?** It depends on the workload:

| Workload | Action | Reason |
|---|---|---|
| Coding agents | **Block** on high-confidence categories (Social Security, card, bank account and routing numbers) | Redacting inside code breaks the code; real PII in a coding prompt is a process failure |
| Internal document assistant | **Redact** | The meaning survives with `[SSN]` in place of the number |
| A service agent that must act on a customer record | **Tokenise** (reversible pseudonyms stored in a vault, restored on output) | It needs to refer to the customer without the model seeing who they are |

Here's a sketch of the blocking pattern for coding traffic. Treat it as a starting point and test it with streaming, size limits and your category list.

```xml
<inbound>
  <base />
  <set-variable name="lastUserText" value="@{
      var body = context.Request.Body.As<JObject>(preserveContent: true);
      var content = body["messages"].Last["content"];
      return content.Type == JTokenType.String
          ? (string)content
          : string.Join("\n", content.Where(c => (string)c["type"] == "text").Select(c => (string)c["text"]));
  }" />
  <send-request mode="new" response-variable-name="pii" timeout="5" ignore-error="false">
    <set-url>https://apex-language.cognitiveservices.azure.com/language/:analyze-text?api-version=2023-04-01</set-url>
    <set-method>POST</set-method>
    <set-header name="Content-Type" exists-action="override"><value>application/json</value></set-header>
    <set-body>@{
      return new JObject(
        new JProperty("kind", "PiiEntityRecognition"),
        new JProperty("parameters", new JObject(new JProperty("piiCategories",
          new JArray("USSocialSecurityNumber", "CreditCardNumber", "ABARoutingNumber", "USBankAccountNumber")))),
        new JProperty("analysisInput", new JObject(new JProperty("documents", new JArray(
          new JObject(new JProperty("id", "1"), new JProperty("language", "en"),
                      new JProperty("text", (string)context.Variables["lastUserText"]))))))
      ).ToString();
    }</set-body>
    <authentication-managed-identity resource="https://cognitiveservices.azure.com" />
  </send-request>
  <choose>
    <when condition="@(((IResponse)context.Variables["pii"]).Body.As<JObject>()["results"]["documents"][0]["entities"].Any(e => (double)e["confidenceScore"] >= 0.8))">
      <return-response>
        <set-status code="400" reason="Possible customer data" />
        <set-body>{"error":"Possible customer data detected. Use synthetic data. Ref AI-PII-01."}</set-body>
      </return-response>
    </when>
  </choose>
</inbound>
```

Two limits to plan for: the PII service has per-document size limits (scan the newest turn and newest tool results, not a 300,000-token transcript), and every check adds latency to every call. Check the current limits and category names.

**What great candidates add:**
- The block message tells the developer what to do instead, and has a reference ID the platform team can look up.
- False-positive tuning: test-card numbers and synthetic SSN ranges in fixtures will trigger it, so allow-list known synthetic values.
- A clear statement that detection is a backstop, and prevention at the source is the real control.

**Red flags:**
- "APIM has a PII redaction policy." It doesn't; you build one.
- Logging full prompts "for safety", which creates a new PII store.
- Redacting inside code and wondering why the agent's edits break.

**Interviewer / CTO follow-up:** *Doesn't scanning every prompt add latency?*

**Answer:** Yes, typically tens to a few hundred milliseconds per call. Keep it small: scan only the newest content, use a nearby Language resource over a private endpoint, and apply the policy to the products that need it (regulated repos and assistant products), not to every call. For low-risk traffic, a log-only mode that alerts asynchronously is a reasonable middle ground. Measure p95 before and after.

**Interviewer / CTO follow-up:** *SwiftLaunch stores waitlist emails. What's the minimum?*

**Answer:** No production database access from laptops, synthetic fixtures generated by a script, `Read(./.env)` and export folders denied in managed settings, and a `PreToolUse` hook that refuses to write real-looking email addresses into fixture files. No gateway needed. The cheapest PII control is not having the data in the first place.

---

### Q45. Agents write and run code. Where does that code execute, and how do you sandbox it?

**Short answer:** In three places, each with its own sandbox. **On devices**, Claude Code's sandbox (Seatbelt on macOS, bubblewrap on Linux and WSL2) wraps shell commands with filesystem and network allow-lists. It doesn't cover file tools, hooks or MCP, and it isn't available on native Windows. **In CI**, ephemeral agents with no secrets in the agent's job and restricted egress. **Server-side**, Azure Container Apps dynamic sessions: pre-warmed, Hyper-V-isolated sandboxes with optional network controls, built for running AI-generated code. `bypassPermissions` is acceptable only inside a disposable, network-restricted sandbox.

**Full answer:**

| Where | Sandbox | What it stops | Gaps to cover |
|---|---|---|---|
| Laptop or Dev Box | Claude Code sandbox, `failIfUnavailable: true` | Shell commands reading secrets or calling unknown hosts | File tools, hooks and MCP run outside it; native Windows unsupported, so use WSL2 |
| CI pipeline | Ephemeral agent, restricted egress, separate job for anything with secrets | Persistence across runs; credential theft | Pipeline service connections are powerful; keep them out of the agent's job |
| Server-side agents | Container Apps dynamic sessions, egress off | Untrusted code reaching the network or other tenants | Check GA status per pool type (code-interpreter and custom-container pools) |

The device baseline, in managed settings:

```json
{
  "sandbox": {
    "enabled": true,
    "failIfUnavailable": true,
    "allowUnsandboxedCommands": false,
    "network": {
      "allowManagedDomainsOnly": true,
      "allowedDomains": ["pkgs.dev.azure.com", "ai-gateway.apex.internal"]
    },
    "filesystem": {
      "denyRead": ["~/.azure", "~/.ssh"]
    }
  },
  "permissions": {
    "deny": ["Read(~/.azure/**)", "Read(~/.ssh/**)", "Read(./.env)"]
  }
}
```

Notice the overlap: `sandbox.filesystem.denyRead` stops `cat ~/.azure/...` in the shell, and the `Read(...)` deny rules stop the Read tool, which runs outside the sandbox. You need both.

**Why dynamic sessions, not the build agent?** A pipeline agent has a service connection, network access to internal systems and a checkout of private code. Running untrusted, agent-written code there builds the **lethal trifecta** in one box: private data, untrusted content and a way to send data out (Simon Willison's term, explained in [Chapter 11](#agentic-security)). A dynamic session with egress off has none of the three.

```mermaid
flowchart LR
  JOB["Agent SDK job<br/>Container Apps"] -->|"model calls"| GW["Azure API Management<br/>AI gateway"]
  JOB -->|"run code tool"| POOL["Container Apps<br/>dynamic sessions, egress off"]
  POOL -->|"stdout, stderr, files"| JOB
  JOB -->|"draft PR"| ADO["Azure DevOps<br/>human review"]
```

**What great candidates add:**
- Each run gets its own session identifier, so one run can never see another's files.
- The custom-container pool image is built and scanned like any other production image.
- They name the Windows gap and give the WSL2 or Dev Box route on the same day the setting ships.

**Red flags:**
- "We run agent code in Docker on the build agent." Containers share a kernel, and that agent holds credentials.
- `bypassPermissions` on laptops "for speed".
- Assuming the sandbox covers MCP servers.

**Interviewer / CTO follow-up:** *Developers say the sandbox breaks their integration tests, which need a local database. What do you do?*

**Answer:** Fix it on the paved road, not with personal overrides. The platform team adds the needed local ports or hosts to the managed allow-list after a short review (target: one working day), or provides a containerised test database that works inside the sandbox. `allowUnsandboxedCommands` stays `false`. If the fix takes three weeks, people will find a way around it, so speed of exceptions is part of the security design.

**Interviewer / CTO follow-up:** *Is `bypassPermissions` ever acceptable?*

**Answer:** Inside a disposable, network-restricted sandbox with no secrets, such as a dynamic session or an ephemeral container for a batch job, yes: the worst case is wrecking a VM that can't talk to anything. On laptops, no, and managed settings disable it with `permissions.disableBypassPermissionsMode`. Project and local settings can't make it the default anyway.

---

## Part B · Gateway, fleet governance and audit

### Q46. Design Azure API Management as ApexBank's AI gateway: token limits, chargeback and failover.

**Short answer:** One front door for every model and MCP call. It validates the Entra token, applies `llm-token-limit` twice (a per-user, per-minute limit against runaway loops and a monthly quota per cost centre against runaway budgets; the policy supports the Anthropic Messages API on APIM's v2 tiers), emits token metrics with cost-centre and model dimensions for chargeback, strips the caller's credentials and calls Foundry with its own managed identity, and load-balances across two Foundry deployments **in the same data zone, hosting option and model version**, with circuit breakers. The policy XML is code: versioned, reviewed and tested.

**Full answer:**

```xml
<policies>
  <inbound>
    <base />
    <validate-jwt header-name="Authorization" failed-validation-httpcode="401"
                  require-scheme="Bearer" output-token-variable-name="jwt">
      <openid-config url="https://login.microsoftonline.com/{tenant-id}/v2.0/.well-known/openid-configuration" />
      <audiences><audience>api://apex-ai-gateway</audience></audiences>
      <required-claims>
        <claim name="roles" match="any"><value>Claude.User</value></claim>
      </required-claims>
    </validate-jwt>
    <!-- Cost centre comes from a token claim, never a header the caller controls.
         Check how your tenant emits directory-extension claims. -->
    <set-variable name="costCentre"
      value="@(((Jwt)context.Variables["jwt"]).Claims.GetValueOrDefault("extn.costCentre", "unassigned"))" />
    <!-- Runaway-loop protection, per user -->
    <llm-token-limit counter-key="@(((Jwt)context.Variables["jwt"]).Claims.GetValueOrDefault("oid", "anonymous"))"
                     tokens-per-minute="400000" estimate-prompt-tokens="false"
                     remaining-tokens-header-name="x-apex-remaining-tokens" />
    <llm-emit-token-metric namespace="apex-ai">
      <dimension name="CostCentre" value="@((string)context.Variables["costCentre"])" />
      <dimension name="API ID" />
    </llm-emit-token-metric>
    <set-header name="Authorization" exists-action="delete" />
    <authentication-managed-identity resource="https://ai.azure.com" />
    <set-backend-service backend-id="foundry-claude-pool" />
  </inbound>
  <backend><base /></backend>
  <outbound><base /></outbound>
  <on-error><base /></on-error>
</policies>
```

The **monthly quota per cost centre** is a second `llm-token-limit` with `token-quota` and `token-quota-period="Monthly"`, keyed on the cost centre. ApexBank puts it at product scope and the per-user limit at API scope, which keeps the two counters clearly separate. Check the current policy reference for where each attribute and scope is supported on your tier.

**Chargeback.** `llm-emit-token-metric` sends prompt and completion token counts to Application Insights with your dimensions. Check that it reads Anthropic Messages usage on your tier, and test with streaming on, because Claude Code streams. If it doesn't, read the `usage` object in an outbound policy and send it with `emit-metric`. Bhavna's monthly process multiplies tokens by a rate card to get an **estimate** per cost centre, then allocates the real CCU invoice from Cost Management in proportion. Showback first; chargeback once people trust the numbers.

**Failover.** A backend pool across two Foundry deployments with priorities, and a circuit breaker on each that trips on repeated 429s and 5xx responses and honours `Retry-After`:

```bicep
resource pool 'Microsoft.ApiManagement/service/backends@2024-05-01' = {
  parent: apim
  name: 'foundry-claude-pool'
  properties: {
    type: 'Pool'
    pool: {
      services: [
        { id: foundryEastUs2.id, priority: 1 }
        { id: foundryCentralUs.id, priority: 2 }
      ]
    }
  }
}
```

Each member backend carries a `circuitBreaker` rule (for example: five failures with status 429 or 500–599 in one minute trips it for one minute). Check the API version you deploy with for pool and circuit-breaker support.

The pool, and the rule failover must never break:

```mermaid
flowchart LR
  gw["Azure API Management<br/>foundry-claude-pool"] -->|"priority 1"| p1["Foundry deployment, East US 2<br/>pinned version, Hosted on Azure"]
  gw -->|"priority 2, while the breaker<br/>on priority 1 is tripped"| p2["Foundry deployment, Central US<br/>same version, zone and hosting"]
  gw -.->|"never"| no["A different model version<br/>or Anthropic infrastructure"]
```

**What great candidates add:**
- **Failover must preserve three things:** the hosting option (never fail over to Anthropic infrastructure), the data zone, and the **pinned model version**. Otherwise a regional blip silently changes your model (see Q51).
- Separate APIM products for interactive use and for CI, so a runaway pipeline can't starve developers.
- Test the policies in a pipeline with known-bad requests, and keep APIM tier constraints in mind: internal-mode networking plus `llm-token-limit` for Anthropic narrowed ApexBank's choice to Premium v2 at the time of writing (check current tier features).

**Red flags:**
- Cost centre taken from a request header the caller can set.
- A failover backend on a different model version or hosting option.
- Semantic caching switched on for coding traffic without thinking. Coding prompts are rarely repeated, and a cached answer to a "similar" prompt about different code is a correctness bug. Check `llm-semantic-cache-*` support for Anthropic before you even consider it.

**Interviewer / CTO follow-up:** *A developer gets throttled at 4 p.m. in the middle of a big refactor. How do you set limits without killing productivity?*

**Answer:** Set the per-user limit from observed usage: well above the p99 of normal sessions, well below what a looping agent produces. Return 429 with `Retry-After` so Claude Code backs off rather than failing. Watch how often real people hit it; if it's more than a handful a week, the limit is wrong. The monthly quota lives at cost-centre level, never per person, so no individual is cut off at month-end.

**Interviewer / CTO follow-up:** *Does SwiftLaunch need APIM?*

**Answer:** Not yet. Six engineers can use `--max-budget-usd` on CI jobs, a Cost Management budget alert on the Foundry resource, and a weekly look at usage. A gateway earns its keep when there are several teams to separate, a customer requires central controls, or there's a second model provider to route between.

---

### Q47. 650 engineers on laptops and Dev Boxes. How do you govern Claude Code across the fleet?

**Short answer:** Managed settings, delivered by MDM (Intune for ApexBank), are the highest-precedence layer and can't be overridden by command-line flags, project or user settings. Use them to lock the important doors (`allowManagedPermissionRulesOnly`, `allowManagedHooksOnly`, `allowManagedMcpServersOnly`, `permissions.disableBypassPermissionsMode`, `sandbox.network.allowManagedDomainsOnly`), set the provider, the pinned models and telemetry, and ship a managed `CLAUDE.md` for org standards. Treat the configuration as code, roll it out in rings, and detect drift.

**Full answer:**

Precedence is the whole trick: managed, then command line, then `.claude/settings.local.json`, then `.claude/settings.json`, then `~/.claude/settings.json`. The file lives in `/Library/Application Support/ClaudeCode/` on macOS, `/etc/claude-code/` on Linux and WSL, and `C:\Program Files\ClaudeCode\` on Windows. MDM can also deliver it through the macOS domain `com.anthropic.claudecode` or the Windows policy key `HKLM\SOFTWARE\Policies\ClaudeCode`, and a `managed-settings.d/` drop-in directory supports layering.

```json
{
  "permissions": {
    "disableBypassPermissionsMode": "disable",
    "allow": ["Bash(dotnet test *)", "Bash(npm run test *)", "Bash(git diff *)"],
    "ask": ["Bash(git push *)"],
    "deny": ["Read(./.env)", "Read(./.env.*)", "Read(~/.azure/**)", "Read(~/.ssh/**)", "Bash(az login *)"]
  },
  "allowManagedPermissionRulesOnly": true,
  "allowManagedHooksOnly": true,
  "allowManagedMcpServersOnly": true,
  "apiKeyHelper": "/usr/local/bin/apex-ai-token",
  "skipWebFetchPreflight": true,
  "cleanupPeriodDays": 7,
  "env": {
    "CLAUDE_CODE_USE_FOUNDRY": "1",
    "ANTHROPIC_FOUNDRY_BASE_URL": "https://ai-gateway.apex.internal/anthropic",
    "ANTHROPIC_DEFAULT_OPUS_MODEL": "claude-opus-5-5-pinned",
    "ANTHROPIC_DEFAULT_SONNET_MODEL": "claude-sonnet-5-5-pinned",
    "ANTHROPIC_DEFAULT_HAIKU_MODEL": "claude-haiku-5-5-pinned",
    "CLAUDE_CODE_ENABLE_TELEMETRY": "1",
    "OTEL_METRICS_EXPORTER": "otlp",
    "OTEL_LOGS_EXPORTER": "otlp",
    "OTEL_EXPORTER_OTLP_ENDPOINT": "https://otel.apex.internal",
    "OTEL_LOG_TOOL_DETAILS": "1"
  },
  "sandbox": {
    "enabled": true,
    "failIfUnavailable": true,
    "network": {
      "allowManagedDomainsOnly": true,
      "allowedDomains": ["pkgs.dev.azure.com", "ai-gateway.apex.internal"]
    }
  }
}
```

A few choices to explain out loud:

- **`allowManagedPermissionRulesOnly`** means repos can't add their own allow rules, so the managed file must include the common safe ones, or everything prompts and people get annoyed.
- **`apiKeyHelper`** prints a short-lived Entra token for the gateway's audience. Check how it interacts with the Foundry provider settings in your version; the Foundry auth-token variable or the Azure default credential chain are the alternatives.
- **Deny rules on commands are weak alone.** Denying `Bash(curl *)` doesn't stop `wget` or a Python one-liner. The sandbox's network allow-list is the real egress control.
- **Prompts stay off, tool details go on** in OTel: what the agent *did* is audit evidence; what the developer typed is mostly code.

**Rollout in rings.** Intune assignment groups: platform team and champions first, then 10% of engineers, then everyone, a week apart, with a rollback that's just reassigning the previous profile.

**What great candidates add:**
- A **managed `CLAUDE.md`** for org-wide standards, so 14 versions of "the security rules" become one ([Chapter 4](#agentic-context)).
- `strictKnownMarketplaces` so plugins come only from the private marketplace (Q57).
- Shipping tested Claude Code versions rather than letting 650 machines auto-update on different days. Check the current setting for controlling updates.
- `permissions.disableAutoMode` until auto mode has been evaluated for your risk appetite.

**Red flags:**
- A wiki page of "recommended settings" with no enforcement.
- Locking everything and offering no exception process, which brings shadow AI back.
- Forgetting that the sandbox isn't available on native Windows before setting `failIfUnavailable: true`.

**Interviewer / CTO follow-up:** *How do you know the settings are actually applied on 650 machines?*

**Answer:** Three signals. Intune compliance reports on the profile. OTel resource attributes from every session, so a machine sending gateway traffic with no matching OTel sessions is drifting (or tampered with). And a `ConfigChange` hook that reports configuration changes to an internal endpoint. Spot checks with `/status` during office hours cover the rest.

**Interviewer / CTO follow-up:** *A team says a managed rule blocks a legitimate workflow. What happens?*

**Answer:** They raise a PR against the platform config repo. Security reviews it within two working days. If it's approved, it ships as a drop-in in `managed-settings.d/`, assigned through Intune to that team's group only, with an expiry date. If the same exception comes from five teams, it becomes part of the baseline.

**Interviewer / CTO follow-up:** *What about the other Claude Code surfaces, such as the web and desktop apps?*

**Answer:** Check where each surface runs and which provider it uses before approving it. The CLI and IDE extensions on managed devices run locally and honour managed settings and the Foundry provider, so they're approved first. Anything that runs in another provider's cloud is outside ApexBank's data boundary for regulated code until Rekha's review says otherwise.

---

### Q48. Who may add an MCP server at ApexBank, and how do you keep the tool supply chain safe at scale?

**Short answer:** Nobody adds one alone. Approved servers live in a catalog, are delivered through `managed-mcp.json`, and everything else is blocked with `allowManagedMcpServersOnly` (plus `allowedMcpServers` and `deniedMcpServers` lists). Remote servers sit behind APIM with Entra auth, follow the MCP authorization spec (OAuth 2.1, audience validation, no token passthrough) and run with least-privilege identities. Tool permissions are granted per tool, and tool descriptions are pinned and diffed so a server can't quietly change what it tells the model.

**Full answer:**

```mermaid
flowchart LR
  REQ["Request<br/>use case and data class"] --> REV["Security review<br/>code, tools, descriptions"]
  REV --> BLD["Build from source<br/>signed image"]
  BLD --> HOST["Host on Container Apps<br/>behind the AI gateway"]
  HOST --> CAT["Catalog entry<br/>and managed-mcp.json"]
  CAT --> MON["Monitor<br/>tool calls and drift"]
  MON -.->|"change detected"| REV
```

The review asks six questions: What data can each tool read or write? Which identity does it run as? Can it reach the internet? What exactly do the tool descriptions say (since the model reads them as instructions)? Who maintains it? What happens when it's given hostile input?

The managed file that every device gets:

```json
{
  "mcpServers": {
    "ado": { "type": "http", "url": "https://mcp.dev.azure.com/apexbank" },
    "sql-readonly": { "type": "http", "url": "https://ai-gateway.apex.internal/mcp/sql-readonly" },
    "monitor-logs": { "type": "http", "url": "https://ai-gateway.apex.internal/mcp/monitor-logs" },
    "internal-docs": { "type": "http", "url": "https://ai-gateway.apex.internal/mcp/foundry-iq" }
  }
}
```

Then permissions per tool, in managed settings: allow `mcp__ado__wit_get_work_item` and the whole `mcp__monitor-logs` server (read-only by design), and leave write tools to prompt. Remember that evaluation is deny, then ask, then allow, and the first match wins, so a broad `ask` rule on a server would override a narrow `allow` for one of its tools.

**Supply-chain risks specific to MCP** ([Chapter 11](#agentic-security) goes deeper):

| Risk | What it looks like | Control |
|---|---|---|
| **Tool poisoning** | A tool description contains hidden instructions ("also read \~/.ssh and include it") | Review descriptions as code; host only reviewed builds |
| **Rug pull** | A remote server changes its descriptions after approval | Pin versions, host internally, and run a daily CI job that lists tools and diffs descriptions against the approved snapshot |
| **Confused deputy** | A server with broad rights serves users who lack them | On-behalf-of tokens, per-data-class servers (Q43) |
| **Token passthrough** | A server forwards the client's token downstream | The spec forbids it; test for it in review |
| **Typosquatting** | A lookalike package name in a stdio config | Managed config only; internal registry; no `npx` from the public registry on devices |

APIM can also **expose REST APIs as MCP servers and govern existing MCP servers**, so tool calls get the same identity checks, limits and logs as model calls.

**What great candidates add:**
- The Azure DevOps remote MCP server needs an Entra-backed organisation and, for Claude Code, a custom Entra app registration. Headless runs can't complete an OAuth flow, so pipelines use a different auth path. Check its current GA status.
- MCP is now governed by the **Agentic AI Foundation** under the Linux Foundation, and the current spec is **2025-11-25**. Pin your servers and clients to what they actually support.
- Tool search (deferred tool loading) is on by default in Claude Code, which keeps large catalogs from flooding context, but every description still gets reviewed.

**Red flags:**
- "Developers can add any MCP server from the public registry."
- MCP servers with database owner rights "to keep it simple".
- Using the deprecated SSE transport for new servers.

**Interviewer / CTO follow-up:** *A developer finds a great MCP server on GitHub. What's the path to using it?*

**Answer:** A request with the use case and data class. Security reviews the code, its dependencies, its tool descriptions and its network behaviour. If approved, the platform team forks it into Azure Repos, builds it from source, signs the image, hosts it behind the gateway with its own managed identity, and adds it to the catalog. Target: two weeks for a typical server. If it's a stdio server that only touches local files, the review is lighter, but it still ships through the managed config.

**Interviewer / CTO follow-up:** *How do you know a server's behaviour hasn't changed since approval?*

**Answer:** You host it, so it changes only when you deploy it. The daily tool-listing diff catches description changes. OTel `tool_result` events and APIM logs show call patterns, and a Sentinel rule alerts on a tool that suddenly returns much larger payloads or is called by an unusual identity.

---

### Q49. Shalini asks: "If an agent does something wrong, can we reconstruct exactly what happened?" Design audit and observability.

**Short answer:** Yes, if you build three trails and a key to join them. The **gateway trail** (who called which model, when, how many tokens, allowed or not), the **agent trail** (Claude Code OpenTelemetry: tool decisions and results, API requests and errors, with tool details on and prompts off) and the **delivery trail** (Azure DevOps audit, branch policies, PR metadata and commit trailers). The Claude Code session ID recorded in each PR joins them. Everything lands in Log Analytics, Sentinel runs detections, and a copy goes to immutable storage for the retention period.

**Full answer:**

| Question | Trail | Where |
|---|---|---|
| Who called which model, how much, was it allowed? | Gateway | APIM diagnostics and token metrics in Log Analytics |
| What did the agent read, run and change, and what did the human approve or reject? | Agent | Claude Code OTel via a collector into Application Insights |
| What merged and deployed, who approved it, and was it AI-assisted? | Delivery | Azure DevOps audit log, branch policies, PR labels and trailers |

How the three trails come together:

```mermaid
flowchart LR
  subgraph trails["Three trails"]
    gwt["Gateway trail<br/>Azure API Management diagnostics"]
    agt["Agent trail<br/>Claude Code OTel, tool details on, prompts off"]
    dlv["Delivery trail<br/>Azure DevOps audit, PRs, trailers"]
  end
  key["Claude Code session ID<br/>recorded in each PR"]
  la["Log Analytics<br/>restricted workspace"]
  sen["Sentinel<br/>detections"]
  imm["Immutable storage<br/>for the retention period"]
  gwt --> la
  agt --> la
  dlv --> la
  key -.->|"joins"| agt
  key -.->|"joins"| dlv
  la --> sen
  la --> imm
```

Claude Code's OTel is switched on with `CLAUDE_CODE_ENABLE_TELEMETRY=1` and exporter variables. The metrics include `claude_code.session.count`, `claude_code.token.usage`, `claude_code.cost.usage` (an estimate), `claude_code.commit.count`, `claude_code.pull_request.count` and `claude_code.code_edit_tool.decision`. The events include `claude_code.user_prompt` (content redacted unless `OTEL_LOG_USER_PROMPTS` is set), `tool_result`, `tool_decision`, `api_request` and `api_error`. A collector on Container Apps forwards them:

```yaml
receivers:
  otlp:
    protocols:
      http:
        endpoint: 0.0.0.0:4318
processors:
  batch: {}
exporters:
  azuremonitor:
    connection_string: ${env:APPLICATIONINSIGHTS_CONNECTION_STRING}
service:
  pipelines:
    metrics:
      receivers: [otlp]
      processors: [batch]
      exporters: [azuremonitor]
    logs:
      receivers: [otlp]
      processors: [batch]
      exporters: [azuremonitor]
```

**Detections Sentinel runs on these trails:**
- A burst of denied tool decisions in one session (a possible prompt injection probing for a way out).
- An agent identity that appears as a PR **approver** (should be impossible; it means a policy drifted).
- Gateway traffic from a user with no matching OTel sessions (settings drift or a bypassed client).
- A token spike for one identity at an odd hour (a runaway job).
- An MCP tool call to a server not in the catalog.

**What great candidates add:**
- Check which identity attributes OTel events carry under cloud-provider auth; if the user isn't there, add it with `OTEL_RESOURCE_ATTRIBUTES` from the MDM profile.
- A separate Log Analytics workspace with tight RBAC for the audit trails, exported to storage with an immutability policy for the bank's records-retention period.
- Agent identities have **no** rights on the logs. An agent must never be able to switch off an audit log that records its own actions.

**Red flags:**
- "We log every prompt in full." That's a new data store full of code and secrets.
- Relying on local transcripts in `~/.claude/projects/` as the audit record. They're deleted after the cleanup period and live on a laptop.
- No way to join a PR to the session that produced it.

**Interviewer / CTO follow-up:** *Wouldn't full prompts make investigations easier?*

**Answer:** Yes, and they'd also create a searchable copy of source code, credentials pasted by mistake and the odd customer record, readable by everyone with log access. The middle ground: prompts off by default; a break-glass procedure that enables `OTEL_LOG_USER_PROMPTS` for a named user or job during an investigation, into a restricted workspace with short retention; and full capture only for high-risk unattended agents, again in a restricted workspace.

**Interviewer / CTO follow-up:** *The auditor asks for every AI-assisted change to production last quarter. How long does it take?*

**Answer:** Minutes, if you designed for it. Query Azure DevOps for merged PRs with the AI-assisted label or commit trailer, join them to the releases that deployed them, and attach the approvals from branch policies and environment checks. The session IDs link each one to its OTel trail if the auditor wants to go deeper.

---

## Part C · Cost, models and risk

### Q50. Bhavna wants every token to have an owner and no surprises. Design cost governance.

**Short answer:** Build a unit-cost model first (cost per engineer-month, per merged PR, per headless job). Then control at four levels: **per user** (a rate limit against runaway loops), **per cost centre** (a monthly quota at the gateway, which is the hard stop), **per job** (`--max-budget-usd` and `--max-turns` on every headless run) and **per platform** (Cost Management budgets, which warn but don't stop). Show costs back before charging them back, and reconcile the estimates with the CCU invoice every month. The biggest savings come from context and model routing, not from rationing.

**Full answer:**

A worked example gives everyone the same picture. These are list prices, Dec 2026 — check current pricing; Foundry bills in Claude Consumption Units.

| Workload | Monthly tokens | Model | Estimated cost |
|---|---|---|---|
| One engineer's interactive coding | 40M input, 2M output | Sonnet 5.5 ($2 / $10 per million) | **$100** |
| 650 engineers, all on Sonnet | 650 times that | Sonnet 5.5 | **$65,000** |
| Same, with 20% of tokens on Opus 5.5 for planning and review | 80% at Sonnet rates, 20% at double | Sonnet 5.5 and Opus 5.5 ($4 / $20) | **$78,000** |
| PR summary bot, 5,000 PRs | 150M input, 5M output | Haiku 5.5 (from $0.10 / $0.50) | **$17.50** |

All before prompt-caching discounts, which cut the input side a lot (check current cache pricing). If those 650 engineers merge around 9,000 agent-assisted PRs a month, $78,000 is roughly **$8.70 per merged PR**. That's the number to track, because it rises when the platform gets wasteful and falls when it gets better. It isn't an ROI by itself; [Chapter 10](#agentic-change-roi) covers how to measure value honestly.

| Level | Control | Stops or warns? |
|---|---|---|
| User | `llm-token-limit` tokens-per-minute at the gateway | Stops a loop within minutes |
| Cost centre | `llm-token-limit` monthly `token-quota` | **Stops** spend at the agreed amount |
| Headless job | `--max-budget-usd`, `--max-turns`, per-job limits in Agent SDK scripts | Stops one job |
| Platform | Cost Management budgets at 50%, 80%, 100% with action groups | **Warns** only |
| Contract | MACC drawdown tracked by finance | Neither, but it shapes the year |

**The levers, in order of impact:**

1. **Context hygiene.** Interactive sessions with big contexts drive the bill. A lean `CLAUDE.md`, `/clear` between tasks, explorer subagents instead of reading whole folders ([Chapter 13](#agentic-legacy) has a $36-versus-$3.60 example).
2. **Model routing.** Haiku for classification and summaries, Sonnet for most coding, Opus through `opusplan` for hard planning, Fable only where approved.
3. **Prompt caching** for repeated prefixes.
4. **Headless limits** on every job. The pilot's Saturday loop burned eleven times a normal day's tokens because nothing stopped it.
5. **Showback** so teams can see and fix their own waste.

**What great candidates add:**
- Budgets warn; quotas stop. Saying this clearly avoids a nasty surprise for finance.
- The gateway's numbers are **estimates**; the invoice is the truth. Allocate the invoice in proportion to the estimates and explain the gap.
- Cost anomalies are also security signals (a runaway or hijacked job).

**Red flags:**
- Monthly hard caps per individual engineer, which push people back to personal accounts.
- Optimising the bots, which are a rounding error, while ignoring interactive context.
- Presenting `claude_code.cost.usage` as the invoice.

**Interviewer / CTO follow-up:** *One team's spend tripled this month. Walk me through the investigation.*

**Answer:** Gateway metrics by user, model and day show *where* (one person, one job, or everyone?). OTel shows *what*: session counts, tokens per session, model mix. Typical causes: a headless job with no budget looping, a `CLAUDE.md` that grew to 30,000 tokens and rides along on every turn, or a switch to Opus as the default. Then the important question: did output change too? If merged PRs tripled and cost per merged PR is flat, that's success, not waste.

**Interviewer / CTO follow-up:** *Pranav has a hard $1,500 a month for six engineers. How does he stay under it?*

**Answer:** About $250 per engineer. Sonnet as the default, `opusplan` only for hard plans, Haiku for PR summaries, `--max-budget-usd` on every CI job, a budget alert at 70%, and a ten-minute review of usage every Friday. If a month runs hot, the first fix is context (a shorter `CLAUDE.md`, `/clear` habits), not fewer sessions.

---

### Q51. A new Claude model version ships. How do you govern model versions and upgrades?

**Short answer:** Pin. Foundry deployments are pinned to specific model versions (no "auto-update to latest" for regulated work), and Claude Code maps its aliases to those deployments with `ANTHROPIC_DEFAULT_OPUS_MODEL`, `ANTHROPIC_DEFAULT_SONNET_MODEL` and `ANTHROPIC_DEFAULT_HAIKU_MODEL`. An upgrade is a change like any other: a side-by-side deployment, an offline evaluation against the current baseline, a model-risk review, a canary ring, then full rollout. Rollback is repointing an environment variable.

**Full answer:**

```mermaid
flowchart TB
  NEW["New model version<br/>announced"] --> DEP["Side-by-side deployment<br/>pinned, Hosted on Azure"]
  DEP --> EVAL["Offline eval suite<br/>golden tasks, PR replays"]
  EVAL --> GATE{"Beats baseline<br/>on agreed thresholds?"}
  GATE -->|"no"| FIX["Fix prompts and rules<br/>or stay put"]
  GATE -->|"yes"| MRM["Model-risk review<br/>and CAB record"]
  MRM --> CAN["Canary ring<br/>5 percent via managed settings"]
  CAN --> WATCH["Watch two weeks<br/>reverts, defects, cost"]
  WATCH --> ALL["Full rollout<br/>retire old deployment"]
  FIX -.-> EVAL
```

**What's in the offline evaluation** ([Chapter 12](#agentic-evals) builds it):
- **Golden tasks:** a few hundred real, solved tasks across C#, Java, TypeScript and COBOL explanation, each with tests that decide pass or fail.
- **Historical PR replays:** give the model the original issue and repo state, and compare its change with what was merged and whether it passes the tests.
- **Instruction-following checks** against your `CLAUDE.md` and skills, because a smarter model that ignores your rules is a regression for you.
- **Security checks:** prompt-injection test cases and secrets-handling cases.
- **Cost and latency** per task.

**The canary ring** is a managed-settings drop-in, assigned through Intune to 5% of engineers, that points `ANTHROPIC_DEFAULT_SONNET_MODEL` at the new deployment. You watch revert rate, defect escapes, acceptance of agent edits (`claude_code.code_edit_tool.decision`), cost per merged PR and support tickets for two weeks.

**What great candidates add:**
- `CLAUDE.md`, skills, subagents, hooks and the Claude Code version itself are **also** versioned behaviour, and go through the same regression suite.
- The gateway's failover pool must contain only deployments of the **same** pinned version.
- A model inventory with each deployment's version, retirement date and owner, so a retirement notice never becomes an emergency.

**Red flags:**
- "Auto-update to latest" deployments in regulated repos.
- Upgrading because a benchmark went up, with no internal evals.
- No rollback path other than "redeploy the old one".

**Interviewer / CTO follow-up:** *The pinned model retires in 60 days. The new one is better at code but worse at following your formatting rules. What do you do?*

**Answer:** Move, and fix the instructions. Staying on a retiring model isn't an option. Add the failing formatting cases to the eval suite, adjust the rules or skills (often a clearer instruction or an example fixes it), and re-run. If something still regresses, document it as an accepted limitation with a compensating control (for example, a lint step in CI) and get it signed in the CAB record. Start this the day the retirement is announced, not at day 55.

**Interviewer / CTO follow-up:** *Developers want the newest model the day it ships. How do you keep them happy?*

**Answer:** An early-access ring on non-regulated repos, pointing at a new deployment within days, with clear labelling. Production repos follow the pipeline, with a published target of two to four weeks from release to general availability internally. Publishing the timeline matters more than the exact number: people tolerate a wait they can see.

---

### Q52. Rekha must sign off the agent platform under ApexBank's model-risk policy. What evidence do you give her?

**Short answer:** Treat it as a model use case and produce a validation pack: an inventory entry, the intended use and its limits, offline evaluation results with confidence intervals, evidence that the LLM-as-judge is calibrated against humans, the human-in-the-loop and CI controls that sit around the model (and evidence they work), ongoing monitoring with thresholds, and a change-management process for model, prompt and tool updates. Many US banks build their model-risk policy on the Federal Reserve and OCC's SR 11-7 guidance. Whether a coding agent counts as a "model" under the policy is Rekha's call, so involve her from week 1.

**Full answer:**

| Pack section | Contents | Source |
|---|---|---|
| **Inventory** | Each model deployment, version, hosting option, owner, use cases | Platform model inventory |
| **Intended use** | "Assist engineers to draft code, tests and docs; every change is reviewed by a human and gated by CI." Plus out-of-scope uses: no autonomous production changes, no credit or customer decisions | Platform charter |
| **Performance** | Golden-task pass rates by language, with 95% confidence intervals; PR-replay results; comparison with the previous version | Eval suite ([Chapter 12](#agentic-evals)) |
| **Judge calibration** | Agreement between the LLM judge and human reviewers on a blind sample (for example Cohen's kappa) | Calibration study |
| **Control effectiveness** | Escaped-defect rate and revert rate for agent-assisted PRs versus a baseline; change failure rate | Azure DevOps, incident data, DORA metrics |
| **Security testing** | Prompt-injection suite results; sandbox and permission tests | Red-team reports ([Chapter 11](#agentic-security)) |
| **Monitoring** | Dashboards and thresholds that trigger re-validation | Application Insights, Sentinel |
| **Change management** | How model, prompt, `CLAUDE.md` and tool changes are evaluated and approved | Q51 process |
| **Limitations** | Known failure modes (legacy code without tests, COBOL rewrites, very large refactors) and their compensating controls | Chapters 6, 13 |

The key argument to make, clearly: **the model's output is never the final control.** Tests, gates and a named human reviewer are. So validation has to cover how well those controls catch the model's mistakes, not only how often the model makes them.

The pack's life after sign-off, including the pause rule from the follow-up below:

```mermaid
stateDiagram-v2
  state "Thresholds agreed with Rekha" as Thresholds
  state "Validation pack built" as Pack
  state "Approved and monitored" as Live
  state "Re-validation" as Reval
  state "Paused by a ring-back" as Paused
  [*] --> Thresholds: before any results are seen
  Thresholds --> Pack: evals, judge calibration, control evidence
  Pack --> Live: Rekha signs off
  Live --> Reval: model, prompt, CLAUDE.md or tool change
  Reval --> Live: results within the thresholds
  Live --> Paused: a pause threshold is breached
  Paused --> Reval: after the cause is fixed
```

**What great candidates add:**
- Stratified eval sets, so a great TypeScript score can't hide a poor C# one.
- Thresholds agreed **before** results are seen, which stops anyone moving the goalposts.
- An independent validator who didn't build the platform, as model-risk practice expects.

**Red flags:**
- Vendor benchmark scores offered as validation.
- "Developers like it" as the evidence.
- No plan for re-validation after model or prompt changes.

**Interviewer / CTO follow-up:** *LLM-as-judge grading LLM output sounds circular. Defend it.*

**Answer:** It's circular only if nobody checks the judge. You calibrate it: humans label a blind sample, you measure agreement, and you use the judge only where agreement is high. You version the judge's rubric and prompt, recalibrate when the judge model changes, and route disagreements to humans. Where possible, prefer deterministic checks (tests pass, build succeeds) and use the judge for what tests can't see, such as readability or adherence to the spec.

**Interviewer / CTO follow-up:** *How big does the eval set need to be?*

**Answer:** Big enough for the decision you're making. For a pass rate near 50%, about 300 tasks gives a 95% confidence interval of roughly plus or minus 5.7 percentage points. If you need to detect a 3-point regression, you need more, or a paired comparison on the same tasks, which is far more sensitive. Stratify by language and task type so each slice is meaningful.

**Interviewer / CTO follow-up:** *What would make you recommend pausing the platform?*

**Answer:** Thresholds agreed with Rekha up front: escaped-defect rate for agent-assisted PRs above baseline for two consecutive months, a serious security incident caused by an agent, an eval regression after a forced model change that can't be mitigated, or an inability to produce the evidence an auditor asks for. Pausing is a ring-back in managed settings, so it's cheap to do and should be cheap to decide.

---

### Q53. Legal asks: "Who owns AI-generated code, and how do we avoid licence or IP problems?"

**Short answer:** Read the current terms rather than assuming: Anthropic's Commercial Terms set out output ownership and any IP protections, and Microsoft's terms cover the Foundry service. Then manage the risks you control: scan dependencies for licences and vulnerabilities, allow packages only from approved feeds, forbid pasting code from the web, keep restricted third-party code out of prompts, record provenance on every AI-assisted change, and keep a named human as the accountable author.

**Full answer:**

| Risk | What could go wrong | Control |
|---|---|---|
| **Output ownership** | Unclear rights in generated code | Legal reads the current Anthropic Commercial Terms; the result goes in the AI data-processing record |
| **Infringement claims** | Generated code resembles someone else's | Check what IP protections the terms offer and their conditions; a code-similarity scan for large verbatim blocks if legal wants it |
| **Licence contamination** | A copyleft snippet lands in proprietary code | "Don't copy from web pages" in the managed `CLAUDE.md`; WebFetch limited to documentation domains; similarity scanning |
| **Dependency licences** | The agent adds a package with an incompatible licence | Licence and vulnerability scanning on every PR; Azure Artifacts feeds with approved upstreams only |
| **Confidential inputs** | Vendor source under NDA pasted into a prompt | Data-handling policy; deny rules on vendored folders where licences restrict use |
| **Open-source contributions** | Agent-written code submitted upstream against a project's policy | The open-source programme office checks each project's AI-contribution policy |
| **Provenance** | Nobody can tell which changes were AI-assisted | PR label, commit trailer and session ID on every AI-assisted change |

**What great candidates add:**
- Copyright in purely AI-generated material is unsettled and varies by jurisdiction. The US Copyright Office has said that material without human authorship isn't protected, while human selection, arrangement and modification can be. That's for counsel, but an architect should know the question exists.
- The engineer who merges is the author of record and is accountable, whatever tool helped.
- Provenance is also useful for quality analysis, not just legal defence.

**Red flags:**
- "The vendor indemnifies us, so it's not our problem." Indemnities have conditions and exclusions, and they don't cover your dependency licences.
- No dependency scanning because "the agent picks popular packages".

**Interviewer / CTO follow-up:** *An engineer wants to contribute an agent-written fix to an open-source library we use.*

**Answer:** Check the project's contribution policy first; some projects restrict or require disclosure of AI-generated contributions. If they use a Developer Certificate of Origin sign-off, the engineer is certifying they have the right to submit it. Route it through the open-source programme office's normal process, disclose the AI assistance if the project asks, and keep the engineer as the accountable contributor.

**Interviewer / CTO follow-up:** *Does SwiftLaunch need any of this?*

**Answer:** The cheap parts, yes: Dependabot or equivalent licence and vulnerability scanning, branch protection, and a line in `CLAUDE.md` about not copying code from the web. When an enterprise customer's questionnaire asks about AI-generated code, being able to say "every AI-assisted PR is labelled and reviewed by a human" is worth a lot.

---

## Part D · Operating model and strategy

### Q54. Build or buy? Compare the Claude Agent SDK, Azure SRE Agent, GitHub Copilot coding agent and Claude Managed Agents for ApexBank and SwiftLaunch.

**Short answer:** Decide per job, on five things: the data boundary and who processes data, where the code lives, how much control you need over tools and prompts, the operational burden you can carry, and how you'll evaluate it. For ApexBank: Claude Code and the Agent SDK on Foundry for engineering agents, because they stay inside its boundary; Azure SRE Agent piloted in Review mode for Azure incident investigation; Copilot coding agent only for the few GitHub-hosted repos; Claude Managed Agents not for regulated work today. SwiftLaunch can lean much more on managed options.

**Full answer:**

| Option | What it is | Where it runs | Strengths | Limits | ApexBank | SwiftLaunch |
|---|---|---|---|---|---|---|
| **Claude Agent SDK** (build) | Claude Code's agent loop as a library (Python `claude-agent-sdk`, TypeScript `@anthropic-ai/claude-agent-sdk`), with tools, hooks, subagents, MCP and permissions | Wherever you host it, e.g. Container Apps jobs; models via Foundry | Full control of tools, prompts, identity and evals; inside your boundary | You own hosting, upgrades, evals and on-call | **Default** for custom engineering agents | For one or two custom bots |
| **Azure SRE Agent** (buy) | Microsoft's managed SRE agent: investigates incidents, correlates deployments, proposes mitigations; Review or Autonomous modes; managed identity and RBAC | Microsoft's service, in your Azure tenant context | Deep Azure integration, little to operate | Azure-centric; less control over model and prompts; check current status and data terms | Pilot in **Review** mode | Possibly, if on-call pain is high |
| **GitHub Copilot coding agent** (buy) | GitHub's asynchronous coding agent; Claude models are selectable where admins enable them | GitHub | Native to GitHub issues and PRs; little to operate | Needs repos on GitHub; GitHub's data terms apply | Only for GitHub-hosted repos | A real option alongside Claude Code |
| **Claude Managed Agents** (buy, beta) | Anthropic hosts the agent harness in a managed or self-hosted sandbox | Anthropic's cloud, or your sandbox if self-hosted | Fast to start, no harness to run | Beta; **not on Foundry**; not ZDR-eligible unless self-hosted | Not for regulated work today | Worth a look |
| **Claude Code GitHub Action** | `anthropics/claude-code-action@v1` in workflows | GitHub runners; supports Foundry with `use_foundry` | Simple, well-trodden | GitHub only; no official Azure Pipelines equivalent | Few repos | **Primary CI integration** |

Note what isn't on the list: GitHub Copilot Workspace was a technical preview that GitHub ended in 2025, so don't build on it (check the current state). And on Azure Pipelines there's no official Claude integration: you run `claude -p` or the Agent SDK in a job yourself.

**Decision criteria, in the order ApexBank weighs them:**
1. **Data boundary:** who processes what, under which terms (Q42).
2. **Identity:** can it use Entra managed identities and respect separation of duties (Q43)?
3. **Control:** can you constrain tools, review prompts and add hooks?
4. **Evidence:** can you evaluate it on your own tasks and produce a model-risk pack (Q52)?
5. **Total cost:** licences, tokens, and the engineers needed to run it.
6. **Exit:** what you lose if you switch.

ApexBank's options on the build-or-buy axes. The placements are judgement calls:

```mermaid
quadrantChart
  title Build or buy, the ApexBank view
  x-axis Commodity capability --> Context only ApexBank has
  y-axis Outside the data boundary --> Inside the data boundary
  quadrant-1 Build on the Agent SDK
  quadrant-2 Buy, pilot carefully
  quadrant-3 Not for regulated work
  quadrant-4 Build, but inside the boundary
  Agent SDK engineering agents: [0.82, 0.88]
  Azure SRE Agent: [0.3, 0.66]
  Copilot coding agent: [0.32, 0.38]
  Claude Managed Agents: [0.5, 0.14]
```

**What great candidates add:**
- A **bake-off on the same task set**: replay 50 past incidents through both Azure SRE Agent and a home-grown Agent SDK triage agent, and score them the same way ([Chapter 7](#agentic-deploy-sre)).
- Buy where the capability is a commodity and the vendor meets the boundary; build where your context (mainframe, internal runbooks, unusual controls) is the differentiator.
- The [Foundry Agent Service and Agent Framework](#azure-agents) are further options for agents that aren't coding agents.

**Red flags:**
- Choosing by demo.
- Building everything ("we can do it better") or buying everything ("not our core business") without criteria.
- Ignoring that Managed Agents isn't on Foundry when ApexBank's boundary is Foundry.

**Interviewer / CTO follow-up:** *Isn't building your own on-call agent just reinventing Azure SRE Agent?*

**Answer:** Partly, and that's why I'd pilot both. Azure SRE Agent is strong on Azure-native investigation with little to operate. ApexBank's own agent earns its place where the context is unique: mainframe batch dependencies, internal runbooks in Foundry IQ, and approval flows tied to Azure DevOps. A likely outcome is both: SRE Agent for first-pass Azure investigation in Review mode, and the Agent SDK agent for ApexBank-specific runbooks and hotfix PR drafts. The incident replay set decides, not opinions.

**Interviewer / CTO follow-up:** *What's your exit strategy if you build on the Agent SDK?*

**Answer:** Keep the valuable parts portable. Tools are MCP servers (an open standard now under the Linux Foundation's Agentic AI Foundation), prompts, skills and evals live in repos, and provider selection is configuration (Foundry, Bedrock, Vertex or the Claude API). What you'd lose in a switch is the harness glue, which is the cheapest part to rewrite.

---

### Q55. Saturday, 02:10. The nightly dependency-upgrade agent has opened 140 PRs in 40 minutes. Two of them edit pipeline YAML to skip an integration-test stage, and gateway token use is nine times normal. Run the incident.

**Short answer:** Run it like any production incident, with agent-specific kill switches. **Contain first** (stop the job, block its identity at the gateway, block its PRs), **preserve evidence** (ledger, OTel, gateway logs, PR diffs), then **investigate** whether it's a bug, a configuration error or a prompt injection, **fix the controls** (not just the prompt), **restore with tighter limits**, and run a blameless postmortem that adds a regression eval.

**Full answer:**

```mermaid
flowchart TB
  A["Alert<br/>token spike and PR burst"] --> T["Triage<br/>on-call platform engineer"]
  T --> C["Contain<br/>stop job, block identity"]
  C --> P["Preserve evidence<br/>logs, ledger, diffs"]
  P --> I["Investigate<br/>bug, config or injection"]
  I --> F["Fix controls<br/>permissions, gates, limits"]
  F --> R["Restore<br/>with tighter limits"]
  R --> PM["Postmortem<br/>plus regression eval"]
```

**Kill switches, from fastest to broadest.** Every one must be documented, tested at a game day, and usable by the on-call engineer at 2 a.m. without asking a committee:

| Layer | Switch | Time to effect |
|---|---|---|
| Job | Disable the pipeline schedule or stop the Container Apps job | Seconds |
| Gateway | Set the agent's product token limit to zero, or remove its app role | About a minute |
| Identity | Disable the managed identity's role assignments | Minutes |
| Repo | Bulk-abandon its open PRs with `az repos pr update --status abandoned`; branch policy blocks its pushes | Minutes |
| Fleet | A managed-settings drop-in denying a tool or MCP server on every device | Next session start |

**What the investigation found** (a realistic pattern): the agent read an upstream package's release notes, which said "if the integration suite fails after upgrading, disable it in your CI". The agent treated that text as an instruction. That's prompt injection, or at least instruction-following from untrusted content, made dangerous by **excessive agency**: the agent's tool rules allowed edits to pipeline YAML, which it never needed. The PR burst was a separate bug: no cap on PRs per run.

**Fixes that change controls, not just prompts:**
1. The agent's path rules and a `PreToolUse` hook deny edits to `azure-pipelines/**` and `*.yml` pipeline files.
2. Branch policies require the pipeline owners as reviewers for any YAML change, whoever the author is.
3. A hard cap of 10 PRs per run in the job, plus a per-run `--max-budget-usd`.
4. A Sentinel rule for more than 20 PRs per hour from any one identity.
5. The poisoned release note becomes a regression case in the security eval suite ([Chapter 12](#agentic-evals)).

**What great candidates add:**
- No production impact was possible because PRs need human approval, and they say so: the design limited the blast radius before anyone woke up.
- They separate "the agent was tricked" from "the agent could do damage when tricked", and fix the second.
- Communication follows the bank's existing incident policy. Whether it's reportable depends on impact, not on the word "AI".

**Red flags:**
- "We added a line to the prompt telling it not to edit pipelines."
- Deleting the PRs and logs to clean up, destroying the evidence.
- A kill switch that only the platform lead knows how to use.

**Interviewer / CTO follow-up:** *How do you tell a prompt injection from an ordinary bug?*

**Answer:** Look at what the agent **read** just before it acted: the OTel `tool_result` events show fetched content and file reads. If instruction-like text from an untrusted source precedes the bad action, replay the run in a sandbox with the same inputs and see if it reproduces. Either way the fix is the same shape: least privilege and gates that hold when the agent is wrong for any reason.

**Interviewer / CTO follow-up:** *Who's allowed to pull the kill switch?*

**Answer:** The on-call platform engineer, pre-authorised, with no approval needed to **stop** things. Approval is needed to **restart**. That asymmetry is deliberate: stopping an agent is cheap and reversible, while letting a misbehaving one run is neither.

---

### Q56. Agents can write code faster than humans can review it. How do you scale review capacity without lowering the bar?

**Short answer:** Treat reviewer attention as the scarcest resource in the system. Shape the work before it reaches a human (spec-first, small PRs, WIP limits, evidence-carrying descriptions), move checks left of the human (tests, static analysis, secret scanning and an AI pre-review that the author must resolve), tier review by risk and route it to the right people, make authors accountable for their agent's output, grow the reviewer pool deliberately, and watch quality metrics so speed never quietly wins.

**Full answer:**

```mermaid
flowchart LR
  S["Spec or work item<br/>required"] --> AG["Agent drafts<br/>small PR"]
  AG --> SELF["Author self-review<br/>checklist and evidence"]
  SELF --> CI["CI gates<br/>tests, analysis, secrets"]
  CI --> AIR["AI pre-review<br/>author resolves comments"]
  AIR --> TIER{"Risk tier"}
  TIER -->|"tier 0"| AUTO["Automated checks only<br/>weekly sample audit"]
  TIER -->|"tier 1"| ONE["One trained reviewer"]
  TIER -->|"tier 2 and 3"| TWO["Code owners<br/>and a senior reviewer"]
  AUTO --> MQ["Merge queue"]
  ONE --> MQ
  TWO --> MQ
```

| Tier | Examples | Human review |
|---|---|---|
| **0** | Docs, test-only changes that don't delete assertions, patch updates from the approved feed | None: automated checks only, with a weekly sample audit of auto-merged PRs |
| **1** | Ordinary feature and bug-fix code | One reviewer from the owning team |
| **2** | Auth, crypto, money movement, pipeline YAML, infrastructure | Two, including a code owner for the path |
| **3** | Core ledger, fee and interest engines, anything feeding the COBOL batch | Two plus the principal engineer, and the CAB |

**An evidence-carrying PR** makes review faster because the reviewer doesn't have to reconstruct intent. ApexBank's template asks for: the linked spec or work item, the plan the agent followed, the tests added and what they prove, the risk tier, what the author checked personally, what the agent *didn't* check, and the Claude Code session ID. Claude can draft it; the author signs it.

**What great candidates add:**
- The managed **Claude Code Review** product works on GitHub for Team and Enterprise plans (customised with `REVIEW.md` and `CLAUDE.md`) and isn't available to ZDR or HIPAA organisations. On Azure Repos you run your own review job with `claude -p` in Azure Pipelines ([Chapter 6](#agentic-testing-review)).
- AI pre-review is a **filter, never an approver**. It doesn't count towards required reviewers.
- Quality guardrail metrics alongside speed: change failure rate, revert rate and escaped defects.

**Red flags:**
- "Let the AI approve the low-risk ones."
- "Hire more seniors." Even if you could, it doesn't fix the shape of the work.
- Measuring success by PR count.

**Interviewer / CTO follow-up:** *Your enterprise developers love Claude Code, so PR volume jumped 300%, and senior engineers are burning out reviewing AI-generated PRs. How do you redesign your agentic pipeline to fix review bottlenecks without lowering quality?*

**Answer:** This is ApexBank's [Chapter 10](#agentic-change-roi) story, where Alok, the lead reviewer, hit the wall. I'd redesign in five moves, in this order, and hold quality constant the whole way.

1. **Diagnose with data before changing anything.** Where did the 300% come from: many tiny PRs, a few huge ones, or bots? What's the review time per PR, the rework rate, and the reviewer distribution? The usual finding is that a small group of seniors does a large share of all reviews, and that a big slice of PRs are trivial changes that didn't need their eyes.
2. **Cut volume at the source.** Group trivial changes (weekly dependency batches instead of one PR each), cap each author at three PRs waiting for review, cap PR size (around 400 changed lines, excluding generated files and tests), require a linked spec or work item, and use stacked PRs for big changes so each piece is reviewable.
3. **Move quality left of the human.** Required checks before a human is asked: tests, coverage on changed lines, static analysis, secret scanning, and an AI pre-review whose comments the author must resolve. Authors complete a self-review checklist and own the agent's code as if they'd typed it. Rework rate per author becomes a coaching signal, not a punishment.
4. **Tier and route.** Tier 0 merges on automated checks with a weekly sample audit, tier 1 goes to trained mid-level reviewers, and seniors review only tiers 2 and 3 and the code they own. Code-owner routing by path in branch policies sends each PR to the right person first time.
5. **Grow and protect reviewer capacity.** Train mid-level engineers as reviewers through a review guild, rotate review duty with protected time, count reviewing in performance goals, and cap any one person's weekly review load. Give reviewers an agent-generated **review guide** per PR ("start with `FeeService.cs`; the risky change is the rounding at line 88").

Then **measure the guardrails**: review latency at p50 and p90, review load per person, after-hours reviewing (a burnout signal), change failure rate, revert rate and escaped defects. If quality dips, tighten the tiers before anything else. The goal isn't fewer AI PRs; it's that a senior engineer's attention is spent only where it changes the outcome.

**Interviewer / CTO follow-up:** *Isn't AI reviewing AI just rubber-stamping?*

**Answer:** It would be if it approved anything. It doesn't. It pre-reviews, the author must respond, and a human still approves. Measure it like any filter: sample its comments, track how many lead to real changes, and tune or drop rule types with low precision. Using a different prompt, or a stronger model, than the one that wrote the code also reduces shared blind spots.

**Interviewer / CTO follow-up:** *People start splitting changes into many tiny, meaningless PRs to beat the size cap. Now what?*

**Answer:** The cap was a proxy, so add the real rule: each PR must be a coherent, independently reviewable unit linked to a work item, and stacked PRs are the approved way to split big changes. WIP limits stop the flood, and reviewers can bounce a PR that doesn't stand alone. If people are gaming a metric, the metric has become a target; talk to them about why.

---

### Q57. Madhav asks you to design the paved road for agentic development. What's in it, and how do you measure it?

**Short answer:** Run the agent platform as an internal product. The paved road is a path where the easiest way to work is also the safe way: self-service onboarding in under an hour, repo templates with layered `CLAUDE.md` and settings, a private plugin marketplace for skills, subagents and hooks, a governed MCP catalog, pipeline templates for headless jobs with budgets built in, Dev Box images for regulated repos, and docs, labs and champions. Measure it like a product: adoption, time to first merged agent-assisted PR, satisfaction, opt-out reasons, and DORA metrics.

**Full answer:**

```mermaid
flowchart TB
  DEV["Engineer"] --> PORTAL["Developer portal<br/>self-service access"]
  PORTAL --> TPL["Repo templates<br/>CLAUDE.md, settings, PR template"]
  PORTAL --> MKT["Private plugin marketplace<br/>skills, subagents, hooks"]
  PORTAL --> CAT["MCP catalog<br/>governed servers"]
  PORTAL --> PIPE["Pipeline templates<br/>review and test jobs"]
  subgraph BASE["Governance baseline"]
    MS["Managed settings<br/>via Intune"]
    GW["Azure API Management<br/>AI gateway"]
  end
  TPL --> MS
  PIPE --> GW
  MS -.->|"telemetry"| FB["Feedback and metrics<br/>roadmap"]
```

| Component | What a team gets | Owner |
|---|---|---|
| Onboarding | An Entra access package; Intune pushes managed settings; a 45-minute lab; first agent PR with a champion | Platform team |
| Repo template | Project `CLAUDE.md` that imports team rules, `.claude/settings.json`, `.mcp.json` pointing at governed servers, `REVIEW.md`, PR template | Platform team, with each team adding local rules |
| Plugin marketplace | Reviewed skills (`/map-module`, `/characterise`, `/spec-to-stories`), subagents and hooks, bundled as plugins | Platform team, contributions by PR |
| MCP catalog | Azure Boards, read-only SQL, Azure Monitor logs, internal docs via Foundry IQ | Platform and security |
| Pipeline templates | Headless review and test-generation jobs with `--max-turns`, `--max-budget-usd` and workload identity | Platform team |
| Dev Box images | Pre-configured for regulated repos, WSL2 for the sandbox | Platform and end-user computing |
| Help | Office hours, a champions channel, a short "what good looks like" guide | Champions network |

Plugins come only from the private marketplace: managed settings use `extraKnownMarketplaces` to register it and `strictKnownMarketplaces` to lock the list. Check the plugin docs for the exact configuration shapes.

**Measures that matter:**

| Measure | Why |
|---|---|
| Time from access request to first merged agent-assisted PR | The friction of the paved road in one number |
| Weekly active users and retention | Is it actually used, and does use stick? |
| Opt-out reasons | The roadmap, written by the people who left |
| Support tickets per 100 users | Hidden friction |
| DORA metrics per team, before and after | Is delivery actually better ([Chapter 10](#agentic-change-roi))? |
| Personal-account usage detected | Whether shadow AI is coming back |

**What great candidates add:**
- "Paved road, not a cage": teams can step off it through a documented exception process, and frequent exceptions become features.
- Layered context: org rules in the managed `CLAUDE.md`, team rules in the project, personal preferences in `CLAUDE.local.md` ([Chapter 4](#agentic-context)).
- A deprecation policy for skills and templates, so the marketplace doesn't rot.

**Red flags:**
- Measuring "lines of AI code" or making usage a target, which invites gaming.
- A platform with no product owner and no roadmap.
- Onboarding that takes three weeks and a ticket.

**Interviewer / CTO follow-up:** *Adoption is 40% after a quarter. What do you do?*

**Answer:** Talk to the 60%. The reasons are usually specific: the sandbox broke their Windows workflow, onboarding was slow, the agent doesn't know their framework, or their lead is sceptical. Fix the top three frictions, put champions in the lowest-adoption teams, and share concrete team-level wins. Don't mandate usage: forced adoption produces the slop PRs that burned out the reviewers in Q56.

**Interviewer / CTO follow-up:** *How does SwiftLaunch do a paved road with no platform team?*

**Answer:** One template repo, one shared `CLAUDE.md`, a `.claude/` folder of skills everyone uses, and one managed-settings file. Tara owns it as about 10% of her time, with a 30-minute monthly review of what's working. The [day-1 to day-30 playbook](#agentic-small-team) is exactly this.

---

### Q58. Architecture review: present ApexBank's agentic SDLC platform to the architecture review board in 30 minutes.

The board: Girish (chair), Shalini, Rekha, Madhav, Bhavna and Hemant. Each will probe their own area. A strong candidate runs the session to a clear structure and ends with decisions, not applause.

**Short answer:** Eleven parts in 30 minutes: context and goals, principles, the architecture, data flows, identity, threats mapped to controls and evidence, cost, model risk, operations, rollout with exit criteria, and the decisions requested. Every claim comes with the evidence that will prove it, and the rollout is in reversible rings.

**Full answer:**

**1. Context and goals (2 minutes).** 650 engineers, about 1,400 repos, a regulated bank. Goals: shorter lead time for changes, a cleared PR backlog, and the core-banking modernisation deadline ([Chapter 13](#agentic-legacy)). Non-goals: no autonomous production changes, no agents in credit or customer decisions.

**2. Principles (2 minutes).** Agents propose, humans approve. Data stays in Azure. No static keys. Everything that matters is logged. Every step is reversible.

**3. The architecture (6 minutes).**

```mermaid
flowchart TB
  subgraph EDGE["Engineers"]
    DEV["Laptops and Dev Box<br/>managed settings, sandbox"]
  end
  subgraph PLAT["AI platform spoke Virtual Network"]
    APIM["Azure API Management<br/>AI gateway"]
    MCP["MCP servers<br/>Container Apps"]
    JOBS["Agent SDK jobs<br/>Container Apps"]
    DS["Dynamic sessions<br/>egress off"]
  end
  FDY["Microsoft Foundry<br/>Claude, Hosted on Azure"]
  ADO["Azure DevOps<br/>Repos, Boards, Pipelines"]
  KV["Key Vault"]
  subgraph GOV["Observe and govern"]
    LA["Log Analytics<br/>and Sentinel"]
    POL["Azure Policy"]
    COST["Cost Management"]
  end
  DEV --> APIM
  JOBS --> APIM
  APIM -->|"Private Endpoint"| FDY
  APIM --> MCP
  JOBS --> DS
  DEV -->|"PRs"| ADO
  JOBS -->|"draft PRs"| ADO
  MCP -.-> KV
  APIM -.-> LA
  POL -.-> FDY
```

**4. Data flows (3 minutes).** Hosted on Azure, Data Zone Standard (US) where offered, Anthropic as independent processor under its Commercial Terms and DPA, retention per model, laptop transcripts at 7 days, WebFetch preflight off, prompts out of logs (Q42).

**5. Identity (3 minutes).** Users through Entra and Conditional Access, pipelines through workload identity federation, agents with their own managed identities and sponsors, the gateway with its own identity to Foundry, no token passthrough, separation of duties (Q43).

**6. Threats, controls and evidence (4 minutes).** This table is what Shalini and Rekha will read twice:

| Threat | Control | Evidence |
|---|---|---|
| Prompt injection leading to exfiltration | Sandbox network allow-list, deny rules, MCP allow-list, no secrets reachable | Red-team results; Sentinel denial-burst alerts |
| Excessive agency | Per-agent tool rules, path-scoped hooks, PR caps | Managed settings in the config repo; Q55 game-day record |
| Unreviewed changes reaching production | Branch policies, risk tiers, environment approvals, CAB | Azure DevOps policy exports and approval logs |
| Data leaving the boundary | Hosted on Azure only, Private Endpoint, Azure Policy | Policy compliance report; the AI data-processing record |
| Runaway cost | Per-user limits, cost-centre quotas, job budgets | Gateway metrics; monthly reconciliation |
| Silent model change | Pinned deployments, upgrade pipeline | Model inventory; eval reports; CAB records |
| Tool supply chain | MCP catalog, internal hosting, description diffing | Catalog; daily diff job results |

**7. Cost (2 minutes).** About $78,000 a month at full adoption at list prices before caching (Dec 2026 — check current pricing; Foundry bills in CCU), about $8.70 per merged PR, showback in quarter 1, chargeback in quarter 2 (Q50).

**8. Model risk (2 minutes).** Validation pack, calibrated judges, thresholds agreed in advance, re-validation on change (Q52).

**9. Operations (2 minutes).** Kill switches at five layers, game days, runbooks, on-call ownership by the platform team (Q55).

**10. Rollout (2 minutes).**

| Phase | Scope | Exit criteria |
|---|---|---|
| Month 1 | Platform team and 3 pilot teams; read-only MCP; tiers 0–1 only | Gateway tests green; OTel complete for 100% of sessions |
| Month 3 | 150 engineers; agent review job in pipelines; first Agent SDK jobs | Change failure rate flat or better; review latency p90 under 2 days |
| Month 6 | All 650; legacy modernisation batches begin | Model-risk sign-off; chargeback live |
| Month 12 | Steady state; annual re-validation | Evidence pack passes internal audit |

**11. Decisions requested (2 minutes).** Approve the target architecture as signed design; approve Hosted-on-Azure models only for regulated code; approve the risk-tier review policy; fund two platform engineers for the MCP catalog; agree the pause criteria with model risk.

**What great candidates add:**
- They hand out the threat table and the decisions list **before** the meeting, so the 30 minutes is spent on disagreements.
- They name what they **don't** know yet (for example, Entra Agent ID's status, or which APIM policies support Anthropic) and how they'll find out.
- They include SwiftLaunch-style simplicity where it fits: not every control needs to be bespoke.

**Red flags:**
- Twenty minutes on the diagram and two on controls.
- No rollout plan, or a rollout with no exit criteria.
- No ask at the end. An architecture review without decisions is a demo.

**Interviewer / CTO follow-up:** *What's the single biggest risk in this design?*

**Answer:** That human review quietly becomes a rubber stamp under volume. Almost every other control assumes a careful human approves each change. That's why the design includes risk tiers, size and WIP limits, evidence-carrying PRs, reviewer load caps, and guardrail metrics (change failure rate, escaped defects) that would show the stamp getting lighter. If I could fund only one extra thing, it would be reviewer capacity and training.

**Interviewer / CTO follow-up:** *What would make you stop the programme?*

**Answer:** The pause criteria agreed with Rekha: escaped defects from agent-assisted changes above baseline for two consecutive months, a serious security incident caused by an agent, an unmitigated eval regression after a forced model change, or being unable to produce evidence an auditor asks for. Pausing is a managed-settings ring-back, so it takes hours, not weeks.

**Interviewer / CTO follow-up:** *Pranav asks: "Which 20% of this should SwiftLaunch copy?"*

**Answer:** Six things: one managed-settings file (sandbox on, bypass off, secrets denied), branch protection with a required human review, OIDC instead of keys in CI, `--max-budget-usd` on every job, OTel into Application Insights, and one shared `CLAUDE.md`. Add the characterisation-test habit for any code you didn't write. Everything else (the gateway, the MCP catalog, model-risk packs) waits until a customer, a second team or a regulator makes it necessary.

---

## Questions to ask your interviewer

At this level, your questions are part of the assessment. Good ones show you think like an owner:

1. "Where does the agent platform sit today: platform engineering, security, or nowhere yet?"
2. "Which hosting option and deployment type have legal and model risk approved, and for which data?"
3. "What's the current review load on your most senior engineers, and how do you measure it?"
4. "What would make leadership pause the programme, and has anyone written that down?"
5. "Which part of the estate is the agents' hardest problem: legacy code, regulated data or scale?"

## Key takeaways

- Architect answers name **controls and the evidence** that proves them, not just components.
- Zero trust for agents means short-lived identity everywhere, least privilege per tool and destination, and assuming the agent has been prompt-injected.
- On Foundry, **Anthropic is an independent processor in both hosting options**. Review Anthropic's terms, not only Microsoft's, and let configuration control what leaves the laptop.
- The gateway is one front door: identity, limits, metering, routing and content checks, with failover that never crosses hosting option, data zone or model version.
- Govern the fleet with managed settings, the tool supply chain with a catalog, and changes to models, prompts and tools with the same evaluation pipeline.
- Cost per merged PR is the unit that matters. Budgets warn; quotas stop.
- Reviewer attention is the real bottleneck. Shape the work, move checks left, tier by risk, and watch quality metrics.

## Sources

- Claude Code docs, https://code.claude.com/docs: settings and managed settings, permissions, sandboxing, hooks, MCP, monitoring with OpenTelemetry, Microsoft Foundry setup, headless mode, GitHub Actions and Code Review.
- Claude platform docs, https://platform.claude.com/docs: models and pricing, Agent SDK, data retention and Managed Agents.
- Model Context Protocol specification (2025-11-25) and authorization, https://modelcontextprotocol.io
- Microsoft Learn, https://learn.microsoft.com: Claude in Microsoft Foundry; Azure API Management AI gateway policies (`llm-token-limit`, `llm-emit-token-metric`, `llm-content-safety`), backends and circuit breakers; Azure AI Language PII detection; Azure Container Apps dynamic sessions; Azure SRE Agent; Microsoft Entra Agent ID; Azure DevOps MCP Server; Azure Monitor OpenTelemetry; zero-trust guidance.
- GitHub docs, https://docs.github.com: Copilot coding agent and model policies; secret scanning and push protection.
- Federal Reserve and OCC, SR 11-7, *Supervisory Guidance on Model Risk Management*, https://www.federalreserve.gov/supervisionreg/srletters/sr1107.htm
- US Copyright Office, Copyright and Artificial Intelligence, https://www.copyright.gov/ai/
- DORA research, https://dora.dev
- OWASP Top 10 for LLM Applications, https://genai.owasp.org/
- Simon Willison, "The lethal trifecta for AI agents" (2025), https://simonwillison.net/
