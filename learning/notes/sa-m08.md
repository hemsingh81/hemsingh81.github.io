---
title: Module 8 answers · AI Agents, Orchestration & Responsible AI (Q351–Q400)
track: Solution Architect Interview Encyclopedia
date: 2026-12-10
summary: Full architectural answers to the Module 8 scenarios on agent frameworks and platforms, multi-agent workflows and long-running agents, function calling and MCP, agent memory, prompt injection and agent identity, and AI FinOps and Responsible AI governance, each with the root cause, the production fix, the trade-offs and a bar-raiser follow-up.
---

## In short

This page holds the full answers to Module 8 of the [Solution Architect Interview Encyclopedia](#sa-index-2). The questions cover agent frameworks and platforms (Semantic Kernel, AutoGen, Agent Framework and Foundry Agent Service); multi-agent workflows, handoffs and long-running agents; function calling, tool reliability and MCP; agent memory, context and conversation state; prompt injection, Content Safety, agent identity and human approval; and AI FinOps, token cost control and Responsible AI governance.

**Answers so far: Q351–Q365.** Q366–Q385 follow in the next batch. You can see all the remaining titles in [Index Part 2](#sa-index-2/h-module-8-ai-agents-orchestration-responsible-ai-q351-q400). Earlier modules: [Module 1 answers](#sa-m01) (compute and serverless), [Module 2 answers](#sa-m02) (AKS and containers), [Module 3 answers](#sa-m03) (cloud networking and hybrid), [Module 4 answers](#sa-m04) (edge, load balancing and API gateways), [Module 5 answers](#sa-m05) (microservices and distributed patterns), [Module 6 answers](#sa-m06) (messaging and event streaming) and [Module 7 answers](#sa-m07) (GenAI, LLMs and RAG).

Framework, platform and model details were checked against Microsoft Learn and official project documentation in December 2026, and the pages relied on are listed under Sources. Agent platforms change fast: anything that could not be confirmed is marked "check the current docs" or "shape only". All companies and numbers in the scenarios are invented.

## How each answer is built

| Part | What you get |
|---|---|
| **Scenario** | The production situation, word for word from the index. |
| **1. Root cause / core challenge** | What is really happening, the hidden limit or coupling, and how to prove it with a metric, log or query. |
| **2. Production architectural fix** | Mitigate first, then the durable fix, then the guardrail, with the exact Azure settings and a short snippet where it helps. |
| **3. Key trade-offs** | What the fix costs and when you would choose differently. |
| **Follow-up** | The bar-raiser's next question, with a 2–3 sentence answer. |

> **Interview tip:** Answer out loud before you read. Spend 30 seconds on the root cause and how you would prove it, two minutes on the fix in order, and 30 seconds on trade-offs. Interviewers notice when you jump to a bigger SKU before naming the real limit.

## Agent frameworks and platforms: Semantic Kernel, AutoGen, Agent Framework and Foundry Agent Service (Q351–Q359)

### Q351. Semantic Kernel maintenance mode is not end of life

> **Scenario.** A UK building society runs 14 production copilots on Semantic Kernel 1.x plugins and planners, and its risk committee reads "maintenance mode" as "end of life" and demands a full rewrite this quarter. Do you migrate to Microsoft Agent Framework 1.0 now, in waves, or not yet, and what evidence decides it?

#### Architectural answer

**1. Root cause / core challenge**

The committee is reacting to a label, not to a support commitment. Three facts are on the record:

- **Semantic Kernel 1.x is still supported.** The Semantic Kernel team's October 2025 post commits to supporting SK v1.x while a substantial number of developers use it, and for at least one year after Agent Framework is generally available. It promises fixes for critical bugs and security issues, while most new features go to Agent Framework. Agent Framework 1.0 shipped for .NET and Python on 3 April 2026, so the floor is roughly April 2027. That date is my inference. Microsoft hasn't published an end date.
- **End of life looks different.** The AutoGen repository is archived, and its README says Microsoft provides no bug fixes or security fixes. That's the state the committee fears, and SK isn't in it.
- **The real exposure is the planners.** Learn says the Stepwise and Handlebars planners were deprecated, removed from the SK packages and are no longer supported in any language. A copilot that still runs a planner is pinned to an old package and already sits outside the fix stream.

So risk varies copilot by copilot, and rewriting all 14 in one quarter adds more risk than it removes.

To prove it, build the inventory from code, not slides. For each copilot, record:

- the SK package versions it pins (from the lock files in CI);
- whether it uses planners or native function calling (traces show which path really runs);
- its model and API;
- its tools, change rate and customer impact.

**2. Production architectural fix**

Answer the committee: "in waves, starting now, with an evidence gate on each wave."

1. **Write the support position down.** Put the SK commitment, the AF 1.0 date and the derived floor in the risk register. Give it an owner who re-checks it each quarter, and re-plan if Microsoft publishes an end date.
2. **Score each copilot.** Migrate it early if it:
   - still uses planners;
   - needs features that land only in Agent Framework, such as checkpointed graph workflows, human-in-the-loop requests or MCP (the 1.0 post lists MCP as stable, with A2A 1.0 support "coming soon");
   - must move to a reasoning model that calls tools only through the Responses API. Learn marks SK's Responses agent as experimental in Python and "coming soon" in C#;
   - is customer-facing and changes often.
3. **Wave 0: the platform.** Build shared tool contracts, OpenTelemetry tracing and an evaluation harness with a golden set per copilot. From now on, all new work starts on Agent Framework.
4. **Wave 1: planner copilots and the highest-risk ones.** Planners map to native function calling. Agent Framework drops SK's `Kernel` and plugin wrapper, and you pass tools straight to the agent.
5. **Wave 2: copilots due a model change.** Combine the framework move with the model migration, so you test once.
6. **Wave 3: stable, low-change copilots.** Move each when it's next touched, and before the support floor.
7. **Keep a compatibility layer.** In Python, Learn documents `as_agent_framework_tool` for converting existing `KernelFunction`s (SK 1.38 or later). In .NET, Agent Framework uses the `Microsoft.Extensions.AI` types, so plugin methods become `AIFunction`s with little change. Keep business logic in plain services that both frameworks call.
8. **Gate each cut-over.** Require evaluation parity on the golden set and trace parity on tool calls. Keep a rollback path: run old and new side by side behind a flag.

**3. Key trade-offs**

| Option | Gain | Cost |
| --- | --- | --- |
| Full rewrite this quarter | One framework, quickly | 14 behaviour changes at once on thin evaluation |
| Waves | Risk removed where it actually sits, with evidence per copilot | Two frameworks for about a year, plus a platform team |
| Not yet | No effort now | Planner copilots stay unpatched, and new model features arrive late |

Choose "not yet" only for a copilot with no planners, no model change coming and its own retirement date.

#### Follow-up question and quick answer

> **Follow-up:** The committee wants one number that shows the migration is working. What do you give them?
>
> **Quick answer:** Two numbers, side by side. The first is the count of copilots still running unsupported components (planners, pinned packages without fixes, archived libraries), which should fall to zero. The second is each migrated copilot's evaluation pass rate against its pre-migration baseline. The first shows risk going down. The second shows the migration didn't add new risk.

> 🔗 **Go deeper:** [The Microsoft agent family, who's who](#azure-agents/h-part-4-the-microsoft-agent-family-who-s-who) · [Semantic Kernel, the veteran still on stage](#azure-agents/h-part-6-semantic-kernel-the-veteran-still-on-stage) · [Where agent evaluation sits in the lifecycle](#llmops-agent-eval/h-where-agent-evaluation-sits-in-the-lifecycle)

### Q352. Tool calls fail after the move to gpt-6.2-sol

> **Scenario.** A travel-booking assistant moved from o4-mini to gpt-6.2-sol after the o-series retired, keeping its Semantic Kernel Chat Completions connector; every request that carries tools now fails, and the fallback path silently answers without calling the availability API. What is the root cause, and what is the right migration fix?

#### Architectural answer

**1. Root cause / core challenge**

There are two bugs, and the first one exposed the second.

- **Wrong API for tools.** Learn's reasoning-models page says gpt-6.2-sol supports function tools only on the Responses API. On Chat Completions, a request that includes `tools` fails even when `reasoning_effort` isn't sent, because GPT-6 models don't default to `none`. The error suggests setting `none`, but gpt-6.2-sol rejects that value too. The SK Chat Completions connector sends the tool schemas to `/chat/completions`, so every tool-bearing request fails. o4-mini accepted that shape, so earlier tests passed.
- **A fallback that hides failure.** On error, the code retries without tools, and the model answers availability questions from guesswork. A failed dependency has turned into a confident, wrong answer, which is worse than an error.

The premise also needs a correction. Learn's retirement schedule lists **gpt-5.6-terra**, not gpt-6.2-sol, as the replacement for o4-mini, which retired on 19 November 2026. You may pick another model, but check its API contract first.

To prove it:

- The 400 bodies name `/v1/chat/completions` and point to `/v1/responses`.
- In Application Insights, availability-API dependency calls per booking conversation drop to near zero at the deployment time.
- The fallback counter matches the number of tool-bearing requests.

**2. Production architectural fix**

1. **Stop the wrong answers now.** Make the fallback fail closed. If tools can't run, the assistant says it can't confirm availability and offers a handoff.
2. **Restore service.** Either point the route back at a model that works on this path, or ship step 3 first. Learn says gpt-5.6 models accept function tools on Chat Completions when `reasoning_effort` isn't sent, and they still reason.
3. **Move the tool path to the Responses API.** SK's Responses agent is experimental in Python and not yet available in C#. That makes this copilot a natural first candidate for Agent Framework, where Learn names the Responses client the recommended primary client with the full tool set. Responses also returns reasoning items you can carry across turns. Set the effort and `max_output_tokens` explicitly, as in [Q302](#sa-m07/h-q302-reasoning-tokens-consume-the-summary-cap).
4. **Treat capabilities as data.** Keep a manifest per deployment: API, tool support and allowed effort values. Check it at start-up and refuse to start on a mismatch.
5. **Add contract tests per model and API.** In CI, send a canonical "is there a room on 12 March?" prompt and assert that a `function_call` for the availability tool comes back. Run it before any change of deployment or model.
6. **Watch the invariant.** Alert when the fallback rate is above zero, when tool calls per booking drop, and when an answer claims availability but its trace has no tool result.

```python
# Shape only: check names in the Agent Framework OpenAI provider docs
from agent_framework import Agent
from agent_framework.openai import OpenAIChatClient   # Responses API client
from azure.identity import ManagedIdentityCredential

booking = Agent(
    client=OpenAIChatClient(model="booking-gpt62-sol",
                            azure_endpoint=ENDPOINT,
                            credential=ManagedIdentityCredential()),
    instructions=BOOKING_RULES,
    tools=[check_availability, hold_room],
)

resp = await booking.run(user_text, session=session)
if needs_availability(user_text) and not called(resp, "check_availability"):
    return cannot_confirm_and_offer_handoff()   # fail closed, never guess
```

**3. Key trade-offs**

| Option | Gain | Cost |
| --- | --- | --- |
| Roll back to gpt-5.6-terra on Chat Completions | Fast, little code change | Only a reprieve. You still need the Responses path for GPT-6 models |
| SK Responses agent | Stays in SK | Experimental in Python, missing in C# |
| Agent Framework on Responses | Supported path, full tools, reasoning items | Framework migration and a new test baseline |
| Fail-closed fallback | No invented availability | More handoffs while tools are down |

#### Follow-up question and quick answer

> **Follow-up:** Why not set `reasoning_effort` to `none` and stay on Chat Completions?
>
> **Quick answer:** gpt-6.2-sol rejects `none`, so it isn't an option for this model. On models that accept it, such as gpt-6-sol or gpt-6.1-terra, `none` turns reasoning off, and the model plans multi-step holds and rebookings without thinking. The Responses API keeps both tools and reasoning.

> 🔗 **Go deeper:** [Responses API vs Chat Completions for tools](#rag-tool-calling/h-responses-api-vs-chat-completions-for-tools) · [Error recovery: errors are data, retries are code](#rag-tool-calling/h-error-recovery-errors-are-data-retries-are-code) · [Q306. Thirty services onto the v1 API path](#sa-m07/h-q306-thirty-services-onto-the-v1-api-path)

### Q353. Bounding a looping drafter and reviewer chat

> **Scenario.** An insurer's claims-triage AutoGen group chat loops between its "drafter" and "reviewer" agents on 3% of claims, burning about 180 turns each before the max-turn guard fires. As you move it to Agent Framework, how do you replace the free-form group chat with a bounded workflow and explicit termination conditions?

#### Architectural answer

**1. Root cause / core challenge**

The chat ends only when a model decides it should. In a free-form group chat, "done" means the reviewer writes something that looks like approval. On the 3%, that never happens, for three reasons:

- The reviewer's feedback is prose, so the drafter can't tell what would satisfy it.
- The reviewer re-reads the whole transcript each turn and raises new objections, or old ones again.
- Some claims can't be approved at all, because evidence is missing. No amount of redrafting fixes that.

The max-turn guard is a cost cap, not a termination condition. It fires after the money is spent and returns no decision. AutoGen is now archived with no Microsoft fixes, so the move is overdue anyway.

Don't port the group chat one-to-one. Agent Framework has a group chat orchestration, but it keeps the same shape: every participant sees the full shared history, and termination is a predicate over the conversation. The fix is to move control out of the conversation and into a graph.

To prove it from traces: the turn histogram is bimodal (most claims finish in a few turns, the 3% hit the cap); reviewer objections on looping claims cluster into a few repeats; drafts barely change between rounds; and the looping claims share features such as missing documents.

```mermaid
flowchart LR
  IN["Intake executor<br/>code checks evidence"] -->|"complete"| DR["Drafter agent"]
  IN -->|"evidence missing"| HU["Human review<br/>request_info pause"]
  DR --> RV["Reviewer agent<br/>structured verdict"]
  RV --> GT{"Gate executor<br/>code, not a model"}
  GT -->|"approve"| FN["Finalise triage"]
  GT -->|"revise, budget left,<br/>new reason codes"| DR
  GT -->|"escalate, repeat<br/>or budget spent"| HU
  HU --> FN
```

**2. Production architectural fix**

1. **Contain it now.** In AutoGen, cut the max-message guard to about 10 (illustrative) and send timed-out claims to the human queue.
2. **Build a workflow, not a chat.** Use Agent Framework workflows: executors joined by edges, with the model working only inside steps.
   - **Intake** is plain code. It checks that the evidence is complete. If not, it goes straight to a human.
   - **Reviewer** returns structured output: a verdict of `approve`, `revise` or `escalate`, reason codes tied to policy clauses, and the exact changes required.
   - **Gate** is code, not a model. It counts rounds, compares reason codes with the previous round, and routes through a switch-case edge group.
3. **Make termination explicit.** The workflow stops on any of these:
   - approve;
   - escalate;
   - the revision budget is spent (2 rounds, illustrative);
   - a reason code repeats, which means no progress;
   - a token or time budget is spent.
   `max_iterations` is only a backstop: the Python API reference defaults it to 100 executor invocations, far too loose to rely on.
4. **Narrow the context.** The drafter receives the claim, its last draft and the required changes, not the transcript. Lock the reviewer's scope: in round 2 it may only check the changes it asked for.
5. **Pause for people properly.** The human step uses `ctx.request_info` and waits. Enable checkpointing so the pause survives restarts. Learn says checkpoints are taken at superstep boundaries.
6. **Add guardrails.** Track rounds per claim, the escalation rate and cost per claim. Make trajectory evaluation of the 3% cohort a release gate.

```python
# Shape only: check names against the Agent Framework release you pin
from agent_framework import WorkflowBuilder, Case, Default

BUDGET = 2  # illustrative

def approved(v): return v.verdict == "approve"
def revisable(v): return (v.verdict == "revise" and v.round < BUDGET
                          and not v.repeats_previous_reason)

workflow = (
    WorkflowBuilder(start_executor=intake, max_iterations=12,
                    checkpoint_storage=store)
    .add_edge(intake, drafter)
    .add_edge(drafter, reviewer)
    .add_edge(reviewer, gate)            # gate parses the verdict, counts rounds
    .add_switch_case_edge_group(gate, [
        Case(condition=approved, target=finalise),
        Case(condition=revisable, target=drafter),
        Default(target=human_review),    # request_info, then pause
    ])
    .build()
)
```

**3. Key trade-offs**

- **Determinism versus flexibility.** A graph can't find a creative path the designers didn't draw. For claims triage, that's what you want.
- **More human work.** About 3% of claims now reach a person in two rounds instead of after 180 turns. That costs reviewer hours but far fewer tokens, and the claimant gets a decision.
- **Schema upkeep.** Reason codes and verdict schemas need versioning as policy changes.
- **Agent Framework's `AgentLoopMiddleware`** (experimental) gives capped judge loops. It suits single-agent refinement, but a regulated hand-off belongs on an explicit edge.

#### Follow-up question and quick answer

> **Follow-up:** The reviewer is itself a model. What stops it approving a bad draft just to end the loop?
>
> **Quick answer:** Approval isn't the reviewer's alone. The gate re-checks it with code: the required fields are present, cited clauses exist in the policy, and amounts are within the limits. A sampled set of approvals goes to human quality assurance. Track the approval rate on a labelled set of known-bad drafts, and alert if it rises.

> 🔗 **Go deeper:** [Workflows: when you want the steps fixed](#azure-agents/h-workflows-when-you-want-the-steps-fixed) · [Loop guards: the agent's circuit breakers](#rag-tool-calling/h-loop-guards-the-agent-s-circuit-breakers) · [Loop detection](#llmops-agent-eval/h-loop-detection)

### Q354. Safe migration of 40 agents off Assistants

> **Scenario.** A fashion retailer migrates 40 agents from the retired Assistants API to Foundry Agent Service; in week one, file-search answers drift, open-case conversation history is missing, and support escalations double. Walk me through what a safe migration off the Assistants API should have looked like, from inventory to cut-over.

#### Architectural answer

**1. Root cause / core challenge**

The team treated the move as a code translation. In fact, each agent's behaviour lives in three stores that all moved:

- **Definitions.** Assistants become versioned agents (`create_version`), threads become conversations, and runs become responses.
- **Retrieval.** Vector stores are rebuilt, not ported.
- **State.** Learn says the migration tool converts code constructs only. Past runs, threads and messages are not migrated, and new conversations start empty.

Each symptom maps to one:

- **Missing history.** Every open case lost its thread. Customers repeat themselves, the agent asks again for what it already knew, and cases escalate.
- **Retrieval drift.** On paper, the new file search defaults match what the Assistants offered: 800-token chunks, 400 overlap, `text-embedding-3-large` at 256 dimensions and 20 chunks. So drift points at the corpus (missing, duplicate or stale files), a changed model or changed instructions. If the team moved to Foundry IQ instead, chunking and ranking changed by design. Also watch the limits: one vector store per agent, and conversation-created stores expire after seven days of inactivity, after which runs fail.
- **Tool gaps.** Check Learn's tool table if any agents came from classic Foundry agents. Azure Functions tools and Connected Agents don't carry over directly.

To prove it, sample the escalated cases and tag the cause: no history, wrong answer, or tool failure. Replay 100 golden questions (illustrative) against both corpora and compare which sources were retrieved, not just the answers.

**2. Production architectural fix**

This is what it should have looked like. The same steps still apply to the remaining cohorts.

1. **Inventory, while the old API is still readable.** For each agent, record:
   - its instructions, model and version, tools and parameters;
   - its vector stores, with a file manifest (name, hash, version);
   - its open threads, with their age and linked case IDs;
   - its owner, traffic and escalation baseline.
   Export threads to your own store. They contain customer data, so apply retention rules.
2. **Map the features.** Use the Learn migration guide's mapping and tool table. Note every parameter that changes meaning, especially on reasoning models (see [Q302](#sa-m07/h-q302-reasoning-tokens-consume-the-summary-cap)). Decide where state lives: Agent Service standard setup with your own Azure Cosmos DB, or `store` false with your own history, as in [Q304](#sa-m07/h-q304-assistants-threads-to-responses-and-foundry-iq).
3. **Re-ingest from the source of record and prove parity.** Rebuild each corpus from the product information system, not from old upload folders. Diff the manifests. On a golden set per agent, compare source recall and graded answers, and set pass thresholds.
4. **Carry open-case history across.** For each open case, create a conversation seeded with a case summary and the last N messages, and keep a thread-to-conversation map. Archive closed threads for audit only.
5. **Shadow run.** Replay recorded traffic to the new agents with side-effecting tools mocked. Compare answers, tool calls and predicted escalations.
6. **Cut over per agent, in cohorts.** Put a routing flag per agent, starting with low-risk agents. Let open cases finish on the old path where it's still available, or move them only with seeded history. Rollback means flipping the flag. Abort a cohort if escalations rise more than an agreed margin above its baseline.
7. **Add guardrails.** Run a per-agent dashboard comparing escalation rate, containment and retrieval parity with the baseline. Freeze further cohorts on any breach.

```python
# Shape only: item and metadata names from the Learn migration guide
conv = openai.conversations.create(
    items=[{"type": "message", "role": "developer",
            "content": f"Case {case_id} summary: {summary}"}]
          + [{"type": "message", "role": m.role, "content": m.text}
             for m in last_messages(exported_thread, n=20)],
    metadata={"case_id": case_id, "from_thread": thread_id},
)
case_map.save(case_id, thread_id, conv.id)
```

**3. Key trade-offs**

| Choice | Gain | Cost |
| --- | --- | --- |
| Seed the last N messages | Continuity for open cases | Tokens per turn, and customer data copied into new state |
| Summary only | Cheap | Loses detail, and summaries can be wrong |
| Drain on the old path | No migration of state | Impossible once the API is retired |
| Cohort cut-over | Contained blast radius | Two stacks to run for weeks |

#### Follow-up question and quick answer

> **Follow-up:** The API is already retired and the threads weren't exported. How do you recover the week-one damage?
>
> **Quick answer:** Rebuild context from your own systems of record: CRM case notes, order history and ticket transcripts. Seed new conversations from those, flagged as reconstructed, and route those customers to a human first. Freeze the remaining cohorts until retrieval parity and escalation rates are back at baseline.

> 🔗 **Go deeper:** [Foundry Agent Service, letting Azure run the loop](#azure-agents/h-part-8-foundry-agent-service-letting-azure-run-the-loop) · [Sandbox replay: mocked tools and recorded traces](#llmops-agent-eval/h-sandbox-replay-mocked-tools-and-recorded-traces) · [Agentic retrieval in Foundry IQ (Azure AI Search)](#rag-agentic-graphrag/h-agentic-retrieval-in-foundry-iq-azure-ai-search)

### Q355. Foundry Agent Service or Agent Framework on Container Apps

> **Scenario.** A logistics SaaS provider must choose between hosting its dispatch agents on Foundry Agent Service or running Agent Framework code on Azure Container Apps; it needs network-isolated tools, per-tenant data residency in three regions and 200 releases a month. Which do you pick, and where does each option break?

#### Architectural answer

**1. Root cause / core challenge**

This isn't "platform versus code": Foundry hosted agents can run Agent Framework containers too. The question is which runtime meets three hard constraints.

- **Network-isolated tools.** Both can meet this.
  - Foundry's standard setup with private networking uses a subnet delegated to `Microsoft.App/environments`, /27 or larger. You bring your own Storage, Foundry IQ and Azure Cosmos DB, so agent data stays in your tenant.
  - The Foundry resource must be in the same region as its VNet. Each Foundry resource needs its own agent subnet.
  - For hosted agents, network injection must be configured when the Foundry account is created.
  - In a private setup, Code Interpreter can't read files from your storage account.
- **Residency in three regions.** Either way, you need one stamp per region, with model deployments whose processing stays in the geography. That means regional or Data Zone deployments, not Global; see [Q309](#sa-m07/h-q309-eu-residency-across-global-data-zone-and-regional). Hosted agents run only in a listed set of regions, so check that your three are on it.
- **200 releases a month.** That's about 10 a working day (200 ÷ 21), or about 30 regional deployments a day. This decides it. Learn says a hosted agent version is immutable and its endpoint routes 100% of traffic to one version, with no traffic splitting. Every release is a full cut-over. Container Apps, in multiple-revision mode, splits traffic by weight and supports labels.

**Pick:** Agent Framework on Azure Container Apps, one stamp per region, using Foundry for models, Foundry IQ and evaluation. Keep the code hostable on Foundry so slow-changing agents can move there later.

```mermaid
flowchart LR
  RT["Tenant router<br/>placement catalogue"] --> FD["Azure Front Door"]
  FD --> ACA
  subgraph STAMP["One regional stamp, repeated in three regions"]
    ACA["Azure Container Apps<br/>dispatch agents, revisions"]
    ACA --> MD["Foundry model deployment<br/>Data Zone or regional"]
    ACA --> TL["Dispatch tool servers<br/>behind Private Endpoint"]
    ACA --> CS["Azure Cosmos DB<br/>sessions and checkpoints"]
    ACA --> KV["Key Vault"]
  end
```

**2. Production architectural fix**

1. **Build the regional stamps.** In each region, run a VNet-integrated Container Apps environment, with private endpoints to the tool servers, Cosmos DB, Storage and Key Vault. Pair it with an in-region Foundry resource reached over Private Link. Tenants with residency requirements never touch a Global deployment.
2. **Place tenants.** A catalogue maps each tenant to its home region, and requests route by tenant-specific host name. Don't move a conversation across regions mid-flight, because stored state is regional (see [Q318](#sa-m07/h-q318-stored-responses-break-round-robin-follow-up-turns)).
3. **Own the state.** Keep Agent Framework sessions and workflow checkpoints in the regional Cosmos DB. Never replicate tenant data across stamps.
4. **Release by ring.** Build and sign the image once. Deploy a new revision at 0% traffic, run contract tests and an evaluation smoke test against its label URL, then shift traffic in steps such as 10, 50 and 100% (illustrative), gated on SLOs. Roll back by resetting the weights. Release region by region.
5. **Identity and tools.** Use a user-assigned managed identity per app and Entra-only access to Foundry. Tools sit behind MCP servers inside the VNet, with per-tool permissions.
6. **Add guardrails.** Use Azure Policy to deny public network access and restrict locations per stamp. Run a CI residency test that resolves every endpoint to a private, in-region address.

```bash
# Shape only: check flags against the current az containerapp reference
az containerapp update -n dispatch -g rg-uks --image "$IMG" --revision-suffix "r$BUILD"
az containerapp revision label add -n dispatch -g rg-uks \
  --label canary --revision "dispatch--r$BUILD"
az containerapp ingress traffic set -n dispatch -g rg-uks \
  --label-weight stable=90 canary=10
```

**3. Key trade-offs**

| Option | Where it breaks |
| --- | --- |
| Foundry Agent Service, hosted agents | No traffic splitting between versions. Network injection is fixed at account creation. It's limited to its region list and to the tools that work in private mode. Billing follows allocation per session |
| Agent Framework on Container Apps | You own session state, checkpoints, per-agent identity, sandboxed code execution, scaling and observability in three stamps. That needs a platform team |
| Hybrid: Container Apps for dispatch, Foundry for low-change agents | Two runtimes and two release processes to govern |

#### Follow-up question and quick answer

> **Follow-up:** A tenant asks to move its data from the EU stamp to the UK stamp. What breaks?
>
> **Quick answer:** It's a data migration, not a routing change. Export the tenant's sessions, checkpoints and indexed documents, re-index them in the UK stamp, switch the placement catalogue, then purge the source and keep the evidence. Server-side conversations don't move between Foundry resources, so open conversations restart from a seeded summary.

> 🔗 **Go deeper:** [Foundry Agent Service, letting Azure run the loop](#azure-agents/h-part-8-foundry-agent-service-letting-azure-run-the-loop) · [Canary verification: the gate decides, the agent explains](#agentic-deploy-sre/h-part-2-canary-verification-the-gate-decides-the-agent-explains) · [MCP: one plug for every tool](#rag-tool-calling/h-mcp-one-plug-for-every-tool)

### Q356. Tool selection collapses at 220 plugin functions

> **Scenario.** A telecom's Semantic Kernel agent auto-invokes functions from 220 registered plugin functions; after a billing plugin was added, tool-selection accuracy fell from 94% to 71% and p95 latency doubled, because every prompt carries every schema. How do you redesign plugin exposure and tool routing?

#### Architectural answer

**1. Root cause / core challenge**

The agent is handed a 220-item menu on every turn and asked to pick one dish. In Semantic Kernel, `FunctionChoiceBehavior.Auto()` takes a `functions` list. Learn says that when the list is null (the default), "all functions from plugins registered on the Kernel are provided to the AI model". So the billing plugin joined every request, for every intent.

Two things broke at once:

- **Selection.** The billing plugin almost certainly overlaps with existing account and plan functions (`GetAccount` against `GetBillingAccount`, say). When names and descriptions overlap, the model has to guess between near-twins. OpenAI's function-calling guide suggests aiming for "fewer than 20 functions available at the start of a turn", and calls this a soft suggestion. At 220 you are an order of magnitude past it.
- **Latency and cost.** That guide also says function definitions "count against the model's context limit and are billed as input tokens". Every turn now prefills thousands of schema tokens before the user's question. If plugin registration order isn't deterministic, the tool block can also change between calls and break the cached prefix (see [Q323](#sa-m07/h-q323-dynamic-prefix-breaks-the-prompt-cache)).

To prove it:

- Log `usage.input_tokens` with tools on and with tools off for the same prompts. The difference is your schema tax.
- Replay a labelled golden set and build a confusion matrix of expected tool against chosen tool. The errors will cluster on the billing/account boundary.
- Run an ablation with the billing plugin unregistered. If accuracy returns to about 94%, the plugin's overlap is the trigger.

**2. Production architectural fix**

1. **Stop the bleed.** Pass an explicit `functions:` list per route so billing tools appear only on billing intents. That is a configuration change, not a rewrite.
2. **Route before you choose.** Put a cheap intent step in front: rules, a small model, or an embedding classifier. It maps the turn to one or two domains (billing, network, device, account) and exposes only that domain's functions plus a few shared ones. Keep each exposed set under about 15 (an illustrative target). Allow a "broaden" fallback when the router's confidence is low.
3. **Go hierarchical for the long tail.** Wrap each domain as an agent-as-tool. The top-level agent then sees about six domain tools, and each domain agent sees its own 20–40.
4. **Or let the model search.** On the Azure OpenAI Responses API, tool search defers schemas: add `{"type": "tool_search"}` and mark tools `defer_loading: true`. Learn supports it on gpt-5.4 and later and recommends grouping tools into namespaces, keeping each namespace under 10 functions. Loaded tools are appended at the end of the context, so the cached prefix is preserved. Check whether your Semantic Kernel connector passes these tool types through. If it doesn't, call the Responses API for this route.
5. **Clean the catalogue.** Use unique verb-noun names. Each description should say when to use the tool *and when not to*. Merge near-duplicates into one tool with an enum parameter.
6. **Add guardrails.** Run Foundry's Tool Selection and Tool Call Accuracy evaluators per domain in CI. Block any plugin registration that drops a domain below its baseline. Also alert on schema tokens per request.

```csharp
// Shape only: check router and plugin names against your code
var domain = await router.ClassifyAsync(userTurn);           // "billing", "network", ...
KernelFunction[] exposed = catalogue.For(domain)              // about 15 functions
    .Concat(catalogue.Shared).ToArray();
var settings = new OpenAIPromptExecutionSettings {
    FunctionChoiceBehavior = FunctionChoiceBehavior.Auto(functions: exposed)
};
var reply = await chat.GetChatMessageContentAsync(history, settings, kernel);
```

**3. Key trade-offs**

| Option | Gain | Cost |
| --- | --- | --- |
| Intent router | Small, predictable tool set; cacheable per domain | Misroutes hide the right tool; multi-intent turns need a broaden path |
| Agent-as-tool hierarchy | Scales to hundreds of tools | An extra model call and more latency per delegated step |
| Tool search | No taxonomy to maintain | Only on newer models; less deterministic, so you must evaluate it |
| Catalogue clean-up | Helps every option | Ongoing ownership of tool contracts |

Use the router for high-volume intents, and tool search or the hierarchy for the long tail.

#### Follow-up question and quick answer

> **Follow-up:** Why not just move to a larger model with a bigger context window?
>
> **Quick answer:** Context size isn't the constraint. Distinguishing near-identical tools is, and you would still pay for 220 schemas on every call. A stronger model may claw back some accuracy, but fix the tool surface first, then measure whether the bigger model still earns its price.

> 🔗 **Go deeper:** [Hide tools that don't apply](#azure-agents/h-hide-tools-that-don-t-apply) · [Tool selection accuracy](#llmops-agent-eval/h-tool-selection-accuracy) · [Where the tokens went](#rag-tool-calling/h-where-the-tokens-went)

### Q357. Model-written code reads host credentials

> **Scenario.** A market-research firm lets its AutoGen agents run model-written Python in a local Docker code executor on shared build machines, and one generated script read the host's mounted credentials folder. How do you redesign agent code execution, covering sandboxing, network egress and identity, and what flexibility do you give up?

#### Architectural answer

**1. Root cause / core challenge**

The trust boundary was drawn in the wrong place. Model-written code is untrusted input: the model can be steered by a scraped web page or a poisoned survey file. Yet it ran:

- **in a container that shares the host's kernel**;
- **on a machine that holds secrets**, with a credentials folder mounted into the container;
- **probably with open egress and the build agent's ambient identity**, so anything it read could leave.

Docker did what it was told. The executor configuration gave the code the same reach as the build pipeline. Learn's guidance for sandboxes is blunt: assume the code "is malicious and has full access to the container, including its environment variables, secrets, and files". So the design must ensure there is nothing worth stealing inside, and no way out.

To prove the blast radius:

- Run `docker inspect` on the executor containers. Check the mounts, the network mode and the user.
- List every secret in the mounted folder. Check Entra sign-in logs and the provider audit logs for each one since the executor went live.
- Check firewall or proxy egress logs from the build hosts for unusual destinations.

**2. Production architectural fix**

1. **Contain first.** Treat every credential in that folder as compromised. Revoke and rotate them, replacing keys with managed identities where you can (the same pattern as [Q307](#sa-m07/h-q307-leaked-resource-key-to-entra-only-access)). Disable the local executor on all shared machines.
2. **Move execution to a managed sandbox.** Azure Container Apps dynamic sessions run each code interpreter session inside a Hyper-V boundary, isolated from other sessions and from the host. AutoGen ships an `ACADynamicSessionsCodeExecutor` in `autogen-ext[azure]`. It is marked experimental, so pin the version.
3. **Close egress.** Sessions block outbound traffic by default (`--network-status EgressDisabled`). Learn documents egress as on or off, with no allowlist. If code needs live data, the host fetches it through its own allowlisted tools and uploads it to `/mnt/data` (128 MB per file).
4. **Remove identity from the sandbox.** Only the orchestrator's managed identity holds the *Azure ContainerApps Session Executor* role. The session gets no managed identity. For custom containers, keep `managedIdentitySettings.lifecycle` at `None`, because `Main` lets any code in the session mint tokens. Never pass tokens to end users.
5. **Scope sessions.** Use one session per agent conversation. Learn's guidance is that the app generates the identifier with cryptographic randomness and the user can't change it. Keep the cooldown short (300–3,600 seconds is allowed).
6. **Control packages.** Code interpreter pools preinstall common libraries such as NumPy and pandas. If you need more, build a custom container session pool from a scanned image in CI, rather than running `pip install` at run time.
7. **Add guardrails.** Code interpreter sessions don't write to Log Analytics, so log the code, the session ID and the result hash at the app boundary. A CI policy should fail any repository that uses a local code executor. A red-team test should try to read the environment, reach the internet and call the instance metadata endpoint.

```bash
# From Learn's session pool guide; values illustrative
az containerapp sessionpool create -n research-code -g rg-agents \
  --location uksouth --container-type PythonLTS \
  --max-sessions 100 --cooldown-period 300 \
  --network-status EgressDisabled
az role assignment create --role "Azure ContainerApps Session Executor" \
  --assignee <orchestrator-mi-principal-id> --scope <session-pool-id>
```

**3. Key trade-offs**

- **No internet inside.** You can't `pip install` or scrape from the sandbox. Every data source becomes a host-side tool, which is more engineering but auditable.
- **Hard limits.** Each execution is capped at 220 seconds, so long analyses must be split up or moved to a batch job.
- **Latency and cost.** Each run is a remote call, and code interpreter sessions are billed by session duration. Short cooldowns keep the cost down.
- **Less freedom for analysts.** Long-lived local state and ad-hoc file access go away. Give analysts a governed notebook environment for exploration, separate from the agent path.

#### Follow-up question and quick answer

> **Follow-up:** Couldn't you just harden Docker with no mounts, a non-root user and `--network none`?
>
> **Quick answer:** Do that as defence in depth on a dedicated host, never on a shared build machine. Containers still share a kernel, so one escape reaches everything that host can reach. A Hyper-V-isolated session with no identity and no egress means an escape finds nothing useful.

> 🔗 **Go deeper:** [Sandboxes for code the agent runs](#agentic-enterprise/h-sandboxes-for-code-the-agent-runs) · [A dynamic-sessions sandbox for an Agent SDK job](#agentic-enterprise/h-9-a-dynamic-sessions-sandbox-for-an-agent-sdk-job-shape-only) · [LLM06 Excessive Agency](#sec-owasp-llm/h-llm06-excessive-agency)

### Q358. Shared contracts across eleven agent teams

> **Scenario.** A public-sector agency has six teams on Semantic Kernel, two on AutoGen and three on LangGraph, each with its own tracing, safety filters and tool wrappers, and an audit cannot say which agents can send email. Do you standardise on one framework or on shared contracts such as MCP, OpenTelemetry and a gateway, and why?

#### Architectural answer

**1. Root cause / core challenge**

The audit failure isn't about frameworks. "Which agents can send email" is a question about **authority**. Today that authority lives in eleven sets of tool wrappers, each calling a mail API with its own secret or app permission. Authority hidden in code and secrets can't be inventoried. Migrating everyone to one framework would take a year and still leave the question unanswered if each team keeps its own mail wrapper.

Governance needs three choke points that every framework passes through:

- **Identity:** who the agent is.
- **Tool access:** what the agent can do.
- **Telemetry:** what the agent actually did.

To prove the gap, build today's answer by brute force:

- Enumerate service principals and managed identities that hold mail-send permissions.
- Scan Key Vault for SMTP or mail-API secrets.
- Grep all eleven repositories for mail SDK calls.

The mismatches between those three lists are your findings.

**2. Production architectural fix**

1. **Answer the audit now.** Publish the brute-force inventory. Revoke any mail permission you can't tie to a named agent and owner.
2. **Give every agent an identity and a registry entry.** Learn says Agent 365 is converging into the unified agent registry. Entra Agent ID supplies the identity layer: agent identities, blueprints, permissions and Conditional Access. If an agent can't use Agent ID yet, give it its own managed identity. Never share one service principal between agents.
3. **Make tools a contract: MCP behind API Management.** High-risk capabilities become MCP tools exposed only through APIM. APIM can turn a REST API into an MCP server or front an existing one, and can validate Entra JWTs. Learn notes that policies apply to all tools in an MCP server, so put `send_email` in its own MCP server with its own allow-list of agent identities. Register servers in API Center. Then remove direct mail permissions from every agent identity, and block mail endpoints at the agent subnets' egress firewall.
4. **Put one AI gateway in front of every model.** APIM applies the shared baseline once: `llm-content-safety` with Prompt Shields, token limits and logging. Team-level filters can stay as extras, not substitutes. The routing patterns from [Q315](#sa-m07/h-q315-retry-after-keeps-the-ptu-backend-tripped) to [Q318](#sa-m07/h-q318-stored-responses-break-round-robin-follow-up-turns) apply unchanged.
5. **Make telemetry a contract: the OpenTelemetry GenAI conventions.** Agent Framework emits `invoke_agent`, `chat` and `execute_tool` spans with `gen_ai.agent.id`. Other frameworks need instrumentation or a thin adapter. The conventions are still experimental, so pin the version (Agent Framework honours `OTEL_SEMCONV_STABILITY_OPT_IN`).
6. **Converge new work, don't force-migrate.** Agent Framework 1.0 (GA in April 2026 for .NET and Python) succeeds Semantic Kernel and AutoGen, with migration guides. New agents start there, and Semantic Kernel and AutoGen teams move on their normal release cadence. The LangGraph teams can stay, provided they meet the three contracts.
7. **Add a guardrail.** A release gate checks that each agent is registered, has its own identity, reaches tools only through the gateway and emits conformant spans.

```kusto
// Shape only: table and attribute names depend on exporter and semconv version
AppDependencies
| where TimeGenerated > ago(30d)
| where tostring(Properties["gen_ai.operation.name"]) == "execute_tool"
| extend agent = tostring(Properties["gen_ai.agent.id"]),
         tool  = tostring(Properties["gen_ai.tool.name"])
| where tool has "email"
| summarize calls = count(), lastSeen = max(TimeGenerated) by agent, tool
```

Telemetry shows which agents *did* send email. Who *can* send email comes from the gateway's allow-list and Entra. Auditors need both.

**3. Key trade-offs**

| Choice | Gain | Cost |
| --- | --- | --- |
| One framework | Shared skills and libraries | Rewrites; doesn't fix authority by itself |
| Shared contracts | Works across heterogeneous teams; answers the audit | A platform team, plus a gateway hop on every tool call |
| APIM for MCP | One place for auth, quotas and logs | Tools only (no MCP resources or prompts); not in workspaces |
| GenAI semantic conventions | Comparable traces across frameworks | Experimental spec, so attribute churn |

Standardise on one framework only once the contracts exist. It then becomes a cost decision, not a governance one.

#### Follow-up question and quick answer

> **Follow-up:** A team wants to call Microsoft Graph directly "just for this one agent" because the gateway adds latency. Do you allow it?
>
> **Quick answer:** No standing exception. One gateway hop is small next to a model call. A direct mail permission recreates the invisible authority the audit just found. If latency truly matters, measure it, then fix it in the gateway, for example with a regional or self-hosted gateway. Any exception needs an ADR with an expiry date.

> 🔗 **Go deeper:** [MCP: one plug for every tool](#rag-tool-calling/h-mcp-one-plug-for-every-tool) · [APIM as the AI gateway](#agentic-enterprise/h-apim-as-the-ai-gateway) · [Template 2: tool manifest (agency register)](#sec-owasp-llm/h-template-2-tool-manifest-agency-register)

### Q359. Versioning long-running mortgage workflows

> **Scenario.** A mortgage lender's Agent Framework workflow checkpoints after each executor; a release inserted a new affordability step into the graph, and 2,300 in-flight applications resumed into the wrong node or failed to deserialise. How do you version long-running agent workflows so a deployment never strands work in flight?

#### Architectural answer

**1. Root cause / core challenge**

A checkpoint is a bookmark in a specific edition of the book. Agent Framework creates one at the end of each superstep. It captures executor state, the pending messages for the next superstep, pending requests and responses (such as waiting for an underwriter), and shared state. Learn is explicit: "A rehydrated workflow must preserve the topology and executor identities of the workflow that created the checkpoint."

The release broke both conditions:

- **Topology changed.** Pending messages addressed to the old successor resumed into a graph where that edge now leads somewhere else. Some applications skipped affordability. Others reached an executor whose expected state no longer existed.
- **State shape changed.** Renamed or reshaped executor state failed to restore. In Python, the restricted unpickler rejects types it doesn't recognise with `WorkflowCheckpointException`. In .NET, an agent executor's identity comes from its `Name` and `Id`, so any change orphans the checkpoint.

This is the same failure as a Durable Functions orchestrator whose code changes under in-flight instances. Learn's versioning guide calls adding or reordering steps a breaking change.

To prove it, group the 2,300 failures by the build that wrote each checkpoint. Then diff the old graph's executor IDs and edges against the new one. Every failure should map to a changed edge or a changed state type.

```mermaid
flowchart LR
  NEW["New application"] --> RT["Version router"]
  RES["Resume or human reply"] --> CK["Azure Cosmos DB<br/>checkpoints tagged v6 or v7"]
  CK --> RT
  RT -->|"v7"| W7["v7 graph<br/>with affordability step"]
  RT -->|"v6"| W6["v6 graph<br/>kept until drained"]
  W6 -->|"migration at a safe point"| MIG["Migrate state<br/>v6 to v7"]
  MIG --> W7
```

**2. Production architectural fix**

1. **Stop the damage.** Redeploy the old build as a v6 worker that serves resumes only, while v7 takes new applications. Quarantine the runs that resumed into the wrong node, and send them for a manual affordability review. Never hand-edit checkpoints.
2. **Stamp a version on every run.** Record the workflow version at start, in checkpoint metadata and in the workflow name (Python groups checkpoints by workflow name). The resumer reads the version and routes the run to a worker holding that graph.
3. **Run versions side by side.** Keep v6 deployed, for example as its own Container Apps revision, until its in-flight count reaches zero. This is the Durable Functions model: each instance keeps the version it started with, and older workers never run newer instances.
4. **Never mutate a graph in place.** A topology or executor-ID change means a new version. Keep executor IDs and agent `Id` and `Name` stable and role-based.
5. **Migrate deliberately when the business demands it.** If affordability must apply to in-flight cases, write a tested migration function. At a safe point, such as a pending underwriter request, it maps v6 state to the v7 schema and starts a v7 run at a defined entry point. It then closes the v6 run with a link to the new one.
6. **Version state contracts.** Use explicit records with a schema version and additive changes only. Restore tolerantly: In Python, Learn's built-in `AgentExecutor` already ignores unknown fields and defaults missing ones.
7. **Add guardrails in CI.** Keep a corpus of redacted production checkpoints for each live version. Every build must restore them, or explicitly route them to their version. A graph-diff check should fail the build when topology changes without a version bump. Note that server-side agent sessions (for example Foundry agents) aren't captured in checkpoints, so pin their state separately.

**3. Key trade-offs**

- **Side-by-side workers** cost compute, and you keep old code alive. Mortgage tails can run for weeks, so set a maximum age per version.
- **Migration functions** are new code on regulated state. They need their own tests, sign-off and reconciliation report.
- **Draining without migrating** is simplest, but old cases finish under old rules. That may be unacceptable for an affordability control.
- **Separate checkpoint stores per version** isolate fully, but make cross-version reporting harder.

#### Follow-up question and quick answer

> **Follow-up:** Compliance says the new affordability check must apply to every application not yet offered, including in-flight ones. Now what?
>
> **Quick answer:** That rules out draining. Run the migration at each case's next safe point, so v6 runs become v7 runs with the affordability step still ahead of them. Then produce a reconciliation report proving that every unoffered application passed affordability under v7.

> 🔗 **Go deeper:** [Workflows: when you want the steps fixed](#azure-agents/h-workflows-when-you-want-the-steps-fixed) · [Workflows vs free-form agents](#rag-tool-calling/h-workflows-vs-free-form-agents) · [Part 2 · Canary verification: the gate decides, the agent explains](#agentic-deploy-sre/h-part-2-canary-verification-the-gate-decides-the-agent-explains)

## Multi-agent workflows, handoffs and long-running agents (Q360–Q367)

### Q360. Seven agents re-reading one shared transcript

> **Scenario.** A media publisher's seven-agent content pipeline, from researcher to publisher, takes 9 minutes per article, and 60% of that time is agents re-reading the full shared transcript. Was multi-agent the right decomposition in the first place? How do you redesign handoffs and decide what context each agent sees?

#### Architectural answer

**1. Root cause / core challenge**

Each agent is made to read the whole meeting minutes before saying one sentence. That is the default behaviour, not a bug. In Agent Framework's sequential orchestration, Learn says each agent "consumes the previous agent's full conversation", both its inputs and its responses.

Input therefore grows with every stage. With an illustrative 3,000 tokens added per agent, the seventh agent reads about 18,000 tokens of prior output before the source material. Across the pipeline that is about 63,000 tokens read, against 21,000 written. Prefill time and cost scale with that input. Quality suffers too: the publisher agent re-weighs research notes it should never see.

The deeper question is the decomposition. Seven agents named after job titles (researcher, outliner, writer, editor, fact-checker, SEO, publisher) are mostly one task cut into role-play. Split into separate agents only where something genuinely differs: tools, permissions, model, or the need for an independent check. "Publisher" is a CMS API call. SEO metadata is a small structured call.

To prove it:

- From the `invoke_agent` and `chat` spans, chart input tokens and duration per agent, and find the critical path.
- Run an ablation on a golden set of articles: the current pipeline, against one agent with tools plus deterministic steps. Score both with the editors' rubric.

**2. Production architectural fix**

1. **Reclassify the seven.** Keep three model stages: research (with search tools), write (outline and draft in one), and an independent fact-check against cited sources. Make SEO a small structured-output call. Make formatting and publishing deterministic code, with an editor's approval before the CMS write.
2. **Hand off artefacts, not transcripts.** Define typed contracts: a `ResearchBrief` (angle, claims with source URLs, constraints), a `Draft` and a `CheckReport`. Store large sources in Blob Storage and pass references. An agent fetches a source through a tool only if it needs it.
3. **Scope context per agent.** In Agent Framework, set `context_mode="last_agent"`, or `custom` with a `context_filter`. In `SequentialBuilder`, `chain_only_agent_responses=True` does this for every participant. The fact-checker sees the draft and the claims, never the brainstorming.
4. **Parallelise independent work.** After the draft, fact-check and SEO run concurrently and join at an assembler.
5. **Keep prompts cache-friendly.** Put the stable style guide first and the article-specific artefact last.
6. **Add guardrails.** Set an input-token budget per stage, with alerts. Validate each artefact against its schema (a brief without sources fails fast). Gate the change on a quality comparison with the old pipeline.

```python
# Shape only: confirm names in the Agent Framework workflow docs
def draft_and_claims(messages):
    users = [m for m in messages if m.role == "user"][-1:]       # the brief
    drafts = [m for m in messages if m.role == "assistant"][-1:] # latest draft
    return users + drafts

research = AgentExecutor(research_agent, id="research")
write    = AgentExecutor(writer_agent, id="write", context_mode="last_agent")
check    = AgentExecutor(checker_agent, id="fact-check",
                         context_mode="custom", context_filter=draft_and_claims)
seo      = AgentExecutor(seo_agent, id="seo", context_mode="last_agent")

wf = (WorkflowBuilder(start_executor=research)
      .add_edge(research, write)
      .add_edge(write, check).add_edge(write, seo)          # parallel branches
      .add_fan_in_edges([check, seo], assembler)            # deterministic join
      .build())
```

**3. Key trade-offs**

- **Scoped context** is faster and cheaper, but a downstream agent can miss nuance that lived only in the transcript. Put anything that matters into the artefact schema.
- **Fewer agents** mean less overhead, but a bigger single prompt and fewer independent checks. Keep the fact-checker separate, because independence is its value.
- **Typed artefacts** add schema design and versioning work, and they turn silent drift into loud validation failures. That is the point.
- **Parallel branches** need a join and conflict rules, for example when an SEO title contradicts a fact-check correction.

#### Follow-up question and quick answer

> **Follow-up:** When is a shared transcript actually the right design?
>
> **Quick answer:** In interactive, customer-facing handoffs, where the receiving agent must know everything said so far. Agent Framework's handoff orchestration broadcasts user and agent messages to every participant for exactly that reason, and it filters out tool-call content. For a batch content pipeline, nobody is talking back, so pass artefacts.

> 🔗 **Go deeper:** [Context engineering and CLAUDE.md](#agentic-context) · [Part 7: Multi-agent, where AutoGen's ideas live now](#azure-agents/h-part-7-multi-agent-where-autogen-s-ideas-live-now) · [Step efficiency](#llmops-agent-eval/h-step-efficiency)

### Q361. Confident VAT errors compound across supplier agents

> **Scenario.** In a manufacturer's supplier-onboarding flow, the extraction agent misreads VAT numbers on 4% of documents, and the validation and contract agents treat its output as fact, so errors surface only at payment run. Where do you put verification between agents, and how do you stop confident errors compounding?

#### Architectural answer

**1. Root cause / core challenge**

The agents pass values, not claims. The extraction agent emits `vat_number: "GB…"` with no confidence, no source location and no verification status. Downstream agents are language models, so text in their context reads as fact. The "validation" agent mostly restates what it was given, because it has no ground truth to check against. A second model reading the same blurred scan tends to make the same mistake, an O for a 0 or a transposed pair, so the errors are correlated rather than independent.

Two more things hide the problem:

- **Structured outputs guarantee shape, not truth.** Learn's strict JSON Schema subset doesn't support `pattern` or `format` on strings, so the model can't even be forced to emit a well-formed VAT number.
- **Nobody measures error per hop.** The first place where truth meets the data is the payment run, days later, after the contract agent has written the bad value into the contract and the vendor master.

To prove it:

- Label 500 recent documents by hand. For each hop, record errors **introduced**, errors **caught** and errors **passed on**. I expect the validation agent's catch rate to be near zero.
- Read the traces. If the validation agent never called a lookup tool for the VAT field, it didn't validate anything.
- Join payment-run rejections back to their onboarding traces to measure how long detection took.

**2. Production architectural fix**

1. **Contain today.** Re-check every supplier onboarded since go-live against the official VAT validation service. Quarantine mismatches and hold their payments until a person confirms them.
2. **Change the contract between agents.** Each field travels as an envelope: value, source page and region, extractor confidence, method, and a status of `unverified`, `format_ok`, `registry_ok` or `human_ok`. If you extract with Document Intelligence, it returns field confidence between 0 and 1, and Learn suggests using it to auto-accept or flag for human review. Enforce in code which status each consumer needs. The contract agent accepts only `registry_ok` or `human_ok`.
3. **Put a deterministic verifier between extraction and everything else.** Make it a workflow executor, not an agent. It normalises the value, applies the country's format rule and its check-digit rule where the scheme has one, then looks the number up in the official service and compares the registered name with the supplier's legal name. If the service is down, the status is `pending`, never "pass".
4. **Route on the result with edges, not prompts.** Pass goes on. A low-confidence or failed field gets a second, independent extraction, such as a different model or a custom extraction model. If the two agree and the registry confirms, it goes on; disagreement goes to a human queue with the source snippet highlighted.
5. **Let models check judgement fields against evidence only.** For fields no function can check, such as a contract's payment terms, the checking agent gets the source passage and must cite it, as in [Q345](#sa-m07/h-q345-verifying-claims-against-their-citations).
6. **Guardrails.** Build a golden set seeded with known-bad numbers. Gate releases on per-hop catch rate, alert when the verifier's mismatch rate rises above its baseline, and have a person review a sample of auto-accepted suppliers.

```python
# Shape only: check current Agent Framework names
class VatVerifier(Executor):
    @handler
    async def check(self, s: Supplier, ctx: WorkflowContext[Supplier]) -> None:
        f = s.vat
        f.value = normalise(f.value)
        if not format_and_check_digit_ok(f.value, s.country):
            f.status = "failed_format"
        elif (reg := await vat_registry.lookup(f.value)) is None:
            f.status = "pending"                      # unavailable is not a pass
        else:
            f.status = "registry_ok" if names_match(reg.name, s.legal_name) else "name_mismatch"
        await ctx.send_message(s)

builder.add_edge(verifier, contract_agent, condition=lambda s: s.vat.status == "registry_ok")
builder.add_edge(verifier, review_queue, condition=lambda s: s.vat.status != "registry_ok")
```

**3. Key trade-offs**

- **The registry lookup** adds latency and an external dependency. Cache confirmed results, and treat unavailability as `pending`.
- **False rejects:** newly registered suppliers and trading names that differ from the legal name land in human review. Tune the name matching using the review outcomes.
- **Double extraction** roughly doubles extraction cost. Spend it only on low-confidence or failed fields.
- **A strict field contract** slows prompt-only iteration. Every new field needs a status and an owner. That is the point.

#### Follow-up question and quick answer

> **Follow-up:** Why not add a reviewer agent that double-checks the extractor's output?
>
> **Quick answer:** On checkable fields its errors are correlated with the extractor's, and it has no ground truth, so it adds cost and false confidence. Use code and the registry for anything a function can check. Keep model reviewers for judgement fields, give them the evidence, and measure their catch rate on seeded errors before you trust them.

> 🔗 **Go deeper:** [Search to find, exact lookup to decide](#azure-agents/h-search-to-find-exact-lookup-to-decide) · [Argument extraction accuracy](#llmops-agent-eval/h-argument-extraction-accuracy) · [Workflows vs free-form agents](#rag-tool-calling/h-workflows-vs-free-form-agents)

### Q362. Billing and metering handoff ping-pong

> **Scenario.** An energy supplier's triage agent hands off to billing, metering and retention specialists; on the day a price change is announced, 18% of chats ping-pong between billing and metering until the session times out. What is the root cause, and how do you design handoff rules, conversation ownership and a human escape hatch?

#### Architectural answer

**1. Root cause / core challenge**

The scopes overlap and nobody owns the conversation. On price-change day the typical message is "my bill has gone up, is my meter reading wrong?". Billing sees a reading question and hands off. Metering sees a bill question and hands back. Each specialist is told to handle only its own topic, so each correctly refuses half the problem.

Agent Framework's handoff orchestration makes this easy to fall into:

- **It is a mesh with no central authority.** Learn says the receiving agent takes full ownership, and any agent can then hand off again. In Python, every participant can hand off to every other unless you restrict it with `add_handoff`.
- **The reason doesn't travel.** Handoffs are tool calls, and Learn says tool content, including handoff calls, isn't broadcast to the other agents. The receiver sees the user's words but not why it was called, so it repeats the same ambiguous decision.
- **Nothing counts.** In autonomous mode the default limit is 50 turns per agent, so the session timeout becomes the only loop breaker.

To prove it, emit a span per handoff (from, to, stated reason) and count A→B→A cycles per conversation. Cluster the 18% by intent. I expect most to be "bill change plus reading or estimate" chats.

```mermaid
flowchart LR
  U["Customer chat"] --> T["Triage router"]
  T -->|"amount, tariff or bill"| B["Billing owns the chat"]
  T -->|"reading or meter fault only"| M["Metering owns the chat"]
  T -->|"leaving"| R["Retention owns the chat"]
  B -.->|"consult, ownership stays"| MT["Metering lookup as a tool"]
  B -->|"handback with reason"| T
  M -->|"handback with reason"| T
  T -->|"switch cap hit or person requested"| H["Human agent queue"]
```

**2. Production architectural fix**

1. **Stop the bleeding.** Cap ownership switches per conversation, for example two (illustrative). Any A→B→A cycle goes straight to a person with a summary. Add a triage path for the announced price change itself.
2. **No lateral handoffs.** Specialists hand back only to triage or to the human bridge, never to each other. That turns ping-pong into a visible routing decision.
3. **One owner, with a tie-break rule.** Triage applies a written "both" policy: if the question is about the amount owed, billing owns it, even when a reading is involved. Billing then **consults** metering as an agent-as-tool. Learn's distinction applies here: with agent-as-tools the primary agent keeps responsibility, while with a handoff it gives it away.
4. **Give every handoff a contract.** Write down each specialist's preconditions, such as a meter serial and a disputed reading for metering. A handoff must state the reason and the preconditions met, as a message rather than only a tool call, so the receiver sees it. Check the current context-synchronisation rules. A receiver may refuse only with a reason, and that refusal goes back to triage.
5. **Human escape hatch.** Route to a person on an explicit request, on repeated frustration, on the switch cap, or when a vulnerability flag is set. The person gets the summary, the owner history and the transcript, so the customer doesn't repeat themselves.
6. **Guardrails.** Add a mixed-intent evaluation set and gate releases on loop rate and handoffs per chat. Alert on the cycle rate in real time, and include a surge playbook in each price-change launch.

```python
# Shape only: check current HandoffBuilder names
def stop(conversation) -> bool:
    who = [m.author_name for m in conversation if m.author_name]
    switches = sum(a != b for a, b in zip(who, who[1:]))
    return switches >= 4 or "HUMAN_REQUESTED" in (conversation[-1].text or "")

workflow = (
    HandoffBuilder(name="energy_support",
                   participants=[triage, billing, metering, retention, human_bridge],
                   termination_condition=stop)
    .with_start_agent(triage)
    .add_handoff(triage, [billing, metering, retention, human_bridge])
    .add_handoff(billing, [triage, human_bridge])
    .add_handoff(metering, [triage, human_bridge])
    .add_handoff(retention, [triage, human_bridge])
    .build()
)
```

**3. Key trade-offs**

- **Routing back through triage** adds a model call of latency on every re-route, but makes each one visible and countable.
- **Consult instead of handoff** grows billing's context and tool set. Watch its tool-selection accuracy.
- **A low switch cap** pushes more chats to people on surge days, so staff the queue for the launch.
- **Strict preconditions** can bounce genuine edge cases. Review refusals weekly.

#### Follow-up question and quick answer

> **Follow-up:** Why not merge billing and metering into one agent?
>
> **Quick answer:** Often that's right, if the combined tools and instructions stay small enough that tool-selection accuracy holds on your evaluation set. Keep them separate when they are also a permission boundary, for example metering can amend readings and billing can issue credits. Then use consult-as-tool, not handoff.

> 🔗 **Go deeper:** [Handing off to a human](#azure-agents/h-handing-off-to-a-human) · [Loop guards: the agent's circuit breakers](#rag-tool-calling/h-loop-guards-the-agent-s-circuit-breakers) · [Loop detection](#llmops-agent-eval/h-loop-detection)

### Q363. Graph workflow or planner for GMP deviations

> **Scenario.** A pharmaceutical manufacturer's deviation investigations follow 11 fixed regulatory steps; the innovation team wants autonomous agents that plan their own path, while quality assurance wants a deterministic workflow. Where do you draw the line between a graph workflow with LLM steps and an autonomous planner, and how do you prove it to an inspector?

#### Architectural answer

**1. Root cause / core challenge**

The real question isn't "agents or workflow". It is where non-determinism may sit in a GMP record. The 11 steps, their order, the required records and the approvals are the controls an inspector audits. A planner that chooses its own path makes the control structure itself probabilistic. You can't validate a sequence that isn't fixed, and you can't show that the 400th investigation followed the same procedure as the 1st.

The regulatory direction confirms this, with a caveat:

- EU GMP Annex 11 (computerised systems) expects lifecycle validation, audit trails, electronic signatures and change control. Its revision went to consultation in 2025.
- Commentary on draft Annex 22 (AI), consulted on alongside it, says it limited critical GMP uses to static, deterministic models and excluded LLMs. EMA says the consultation suggested support for possibly allowing generative AI, and that it is still considering the results. The final text may differ, so confirm with your QA and regulatory functions.

The value the innovation team sees is real, but it sits **inside** steps: finding similar past deviations, drafting the timeline, proposing root-cause hypotheses. None of that needs the model to choose the path.

To prove where the line falls, map each step against three questions. Does it influence batch disposition or CAPA? Is its output a decision or a draft? Who signs it?

**2. Production architectural fix**

1. **Classify the 11 steps with QA.** Intake, classification, impact assessment, approvals and closure are deterministic. Evidence gathering, timeline drafting, hypothesis generation and report drafting are assistive. Classification follows a QA-owned rule, never a model's opinion.
2. **Encode the procedure as an Agent Framework graph.** Make each step an executor with fixed edges. Use conditional or switch-case edges only on deterministic fields, such as the criticality class. Add a `RequestPort` (.NET) or `request_info` (Python) pause for each QA sign-off. Checkpoints are taken at the end of every superstep and include pending requests, so a gate can wait days safely.
3. **Bound autonomy inside a node.** The root-cause node can run an agent loop with read-only tools (batch record, equipment logs, LIMS results, past deviations) on an allow-list, with a turn limit. It returns ranked hypotheses, each linked to evidence. It can iterate inside its box but cannot add, skip or reorder steps. A qualified person accepts, edits or rejects each output, and the signature records which.
4. **Build the inspector's evidence pack.**
   - The workflow definition is in source control and traced to the SOP, so the graph *is* the procedure.
   - The prompts, model deployment and version, and tool list for each LLM node are pinned and change-controlled.
   - Each LLM node is validated for its intended use: run it repeatedly against labelled past deviations, report hypothesis recall and the human-acceptance rate, and set acceptance criteria in advance.
   - Every step writes an immutable audit record: inputs, retrieved documents, model output, human edits, signer and timestamps.
5. **Treat model change as change control.** Retirements force it. o3 retired on 2026-11-19, so plan to re-run the validation set for every model swap.
6. **Give the planner a home.** Put it outside the GMP record, for example in trend analysis across deviations, where it informs people but writes nothing that is controlled.

**3. Key trade-offs**

| Choice | Gain | Cost |
| --- | --- | --- |
| Fixed graph, LLM inside nodes | Validatable, explainable, inspector-ready | Less flexible: new paths need change control |
| Autonomous planner | Adapts to unusual deviations | Can't validate the path today; record not reproducible |
| Human sign-off per LLM output | Clear accountability | Reviewer time; risk of rubber-stamping, so audit the acceptance rates |
| Strict model pinning | Stable validation | Forced revalidation at each retirement |

#### Follow-up question and quick answer

> **Follow-up:** The inspector says the model gives different hypotheses for the same input. How is that validated?
>
> **Quick answer:** We validate the intended use, not identical output. The step is assistive and a qualified person decides. Repeated runs on a fixed test set must meet acceptance criteria every time, and the exact output used is stored in each record, so the record is reproducible even if the model isn't. If the final Annex 22 rules out even that, the node switches off and the workflow runs manually.

> 🔗 **Go deeper:** [Workflows: when you want the steps fixed](#azure-agents/h-workflows-when-you-want-the-steps-fixed) · [Immutable audit logs](#llmops-governance/h-immutable-audit-logs) · [The evidence pack](#llmops-governance/h-the-evidence-pack)

### Q364. Admission control for a 12-agent fan-out

> **Scenario.** A commercial lender's credit-memo orchestrator fans out to 12 specialist agents per application; at month-end, 900 concurrent applications launch 10,800 agent runs, the shared model deployment saturates, and every memo misses its 15-minute SLA instead of a few. How do you add admission control and priority to the orchestrator?

#### Architectural answer

**1. Root cause / core challenge**

The orchestrator admits work it can't finish. With 900 × 12 = 10,800 runs, each making several model calls, demand exceeds the deployment's tokens and requests per minute. Saturation is spread fairly, so every run slows or gets 429s at once.

Three effects turn "slow" into "every memo late":

- **A memo is as slow as its slowest specialist.** If each run has an independent chance *p* of missing its time budget, a memo finishes on time with probability (1 − *p*)^12. At *p* = 10%, that is about 28% (illustrative). Fan-out multiplies tail risk.
- **Retry storms.** Twelve agents per memo each retry their own 429s, adding load at the worst moment.
- **No gang admission.** Every memo holds part-finished work, so capacity is spread across 900 memos that all finish late rather than going to the 300 that could finish on time.

To prove it:

- Plot the 429 rate alongside `x-ratelimit-remaining-tokens` and `x-ratelimit-remaining-requests`. Check RPM as well as TPM, as in [Q314](#sa-m07/h-q314-throttled-at-40-percent-of-tpm).
- In each memo's trace, split time into queue wait, model time and retry wait.
- Compute sustainable throughput: deployment TPM ÷ measured tokens per memo = memos per minute. Compare it with month-end arrivals.

**2. Production architectural fix**

1. **Today: cap memos, not runs.** Admit *N* concurrent memos, where *N* = (TPM × 0.8 headroom) ÷ tokens per memo-minute. Queue the rest and show an honest ETA. Make one layer own retries, with jitter, and remove per-agent retries.
2. **Put a queue in front of the orchestrator.** Use Service Bus with the Priority Queue pattern: separate queues or filtered subscriptions per class, each with its own consumer pool. Order within a class by SLA deadline, so the memo nearest its 15 minutes goes first. Raise the priority of old messages so low classes never starve.
3. **Gang admission.** Start a memo only when its whole token budget, for all 12 specialists, can be reserved. A memo that can't finish shouldn't start.
4. **Keep a token-aware budget per deployment.** The orchestrator holds a token bucket and an in-flight cap for each deployment. It reserves an estimate before each call and reconciles afterwards using the rate-limit headers. On a 429, it shrinks concurrency rather than retrying harder. Honour `retry-after` with the caveats in [Q315](#sa-m07/h-q315-retry-after-keeps-the-ptu-backend-tripped).
5. **Degrade by design.** For simple applications, run a credit-approved subset of specialists. Send low-risk specialists to a smaller model deployment. Use bulkheads: give priority classes separate deployments so month-end bulk can't starve urgent memos.
6. **Know what the service tiers don't fix.**
   - Learn says priority processing uses the same quota as Standard, and requests may be re-routed to Standard when traffic rises more than 50% in under 15 minutes. That ramp is exactly a month-end spike.
   - Flex (preview) halves the price but shares quota and returns 429s when capacity is short. It suits background re-checks, not SLA work.
   - Neither adds capacity. Provisioned throughput can.
7. **Guardrails.** Track the SLO "% of memos within 15 minutes" and queue wait by class. Run a load test before each month-end, and alert when admitted concurrency is throttled back.

```python
# Shape only
class DeploymentBudget:
    def __init__(self, tpm: int, max_inflight: int):
        self.bucket = TokenBucket(per_minute=int(tpm * 0.8))
        self.slots = asyncio.Semaphore(max_inflight)

    async def call(self, req: dict, est_tokens: int):
        async with self.slots:
            await self.bucket.take(est_tokens)        # wait here, not in a 429 loop
            raw = await client.responses.with_raw_response.create(**req)
            self.bucket.reconcile(raw.headers.get("x-ratelimit-remaining-tokens"))
            return raw.parse()
```

**3. Key trade-offs**

- **Visible queueing**: some memos wait before they start. That is better than all of them failing, but the business must accept an honest ETA.
- **Gang admission** lowers peak utilisation because of reserved but unused headroom. It buys predictability.
- **Fewer specialists** for simple cases is a credit-policy decision, not an engineering one. Get sign-off and evaluate memo quality.
- **Separate deployments per class** cost quota or PTU and need capacity planning.
- **Deadline ordering** can starve large applications. Age promotion fixes that.

#### Follow-up question and quick answer

> **Follow-up:** Why not just buy provisioned throughput for month-end?
>
> **Quick answer:** Do it if the numbers justify it, but any capacity has a saturation point, and fan-out plus retries collapse at it. Provisioned admission also estimates using the output cap, so oversized caps waste it. Capacity buys headroom; admission control decides who wins when the headroom runs out.

> 🔗 **Go deeper:** [Load shedding and admission control](#sd-resilience/h-load-shedding-and-admission-control) · [Bulkheads, fallbacks and load shedding](#services-resilience/h-bulkheads-fallbacks-and-load-shedding) · [Backpressure: how the system says "slow down"](#messaging-operations/h-backpressure-how-the-system-says-slow-down)

### Q365. Durable pause and resume for human decisions

> **Scenario.** A property-letting platform's deposit-dispute agent pauses for a human case-handler's decision, which can take 5 days, but its state lives in process memory on replicas that scale to zero, and 1,100 disputes lose their context. How do you design durable pause-and-resume for agents that wait on humans?

#### Architectural answer

**1. Root cause / core challenge**

The wait is modelled as a paused process. An agent session in memory, or an in-memory checkpoint store, lives only as long as the replica. Scale-to-zero ends that within minutes of the last request, and any deployment or crash does the same. A 5-day human wait is therefore guaranteed to outlive the process.

Agent Framework is explicit about this. Its `InMemoryCheckpointStorage` is "in-process only". Durability needs a persistent store or a durable execution backend. The 1,100 disputes didn't lose their facts: the case system of record still holds the evidence, the messages and the deposit details. They lost the agent's working context and their place in the process.

To prove it:

- Join the replica scale-in events from Container Apps system logs with each dispute's last agent activity. Losses should cluster after idle periods and deployments.
- Count cases in the "awaiting decision" state that have no live workflow instance. That number should be 1,100.

**2. Production architectural fix**

1. **Recover the 1,100 from the system of record.** For each awaiting case, rebuild the agent's summary from the case evidence, not from the lost chat, and mark it as rehydrated. If a handler has already decided in the case UI, replay that decision as an event. Key every write on case ID plus decision ID so a re-run is harmless.
2. **Choose a durable runtime.**
   - **Durable Extension for Agent Framework**, on Azure Functions or your own workers, backed by the Durable Task Scheduler. Learn says durable agents can wait for human input "without consuming compute or model tokens". The orchestration waits for an external event and races it against a durable timer. The packages install as prerelease, so check their support status.
   - **Agent Framework workflow checkpointing.** The executor issues `request_info` (Python) or uses a `RequestPort` (.NET). Checkpoints include pending requests. In Python, `CosmosCheckpointStorage` provides durable storage. On resume, pass `checkpoint_id` and `responses` together. Rehydration needs the same topology and stable agent IDs.
   - For waits measured in days with reminders, I'd pick the Durable Extension, because timers and event handling are built in.
3. **Deliver the decision reliably.** The handler's decision is committed to the case system first. An outbox then publishes to Service Bus, and a resumer raises the event or resumes the workflow. Learn's external-event semantics shape this step:
   - Events are delivered at least once, so de-duplicate on the decision ID.
   - An event for a non-existent instance is discarded, so the resumer checks that the instance exists and rehydrates it if not.
4. **Use timeouts and reminders as timers.** Send a reminder at day 3 and escalate at day 5 (illustrative, so set them from the scheme's rules). Never wait without a timeout.
5. **Treat the checkpoint store as a trust boundary.** Use managed identity, restrict access and encrypt it. Learn warns never to load checkpoints from untrusted sources.
6. **Guardrails.** Run a daily reconciliation that compares cases awaiting a decision with live durable instances, and alert on any gap. In pre-production, kill replicas mid-wait as a chaos test.

```mermaid
sequenceDiagram
  participant A as Dispute agent
  participant S as Durable store
  participant H as Case handler
  participant C as Case system
  participant R as Resumer
  A->>S: Persist state with a pending decision request
  Note over A: Replica scales to zero and nothing is lost
  H->>C: Records decision on day 4
  C->>R: Decision event through outbox and queue
  R->>S: Load the instance for this case
  R->>A: Resume with the decision, deduplicated by decision ID
  A->>C: Write outcome, idempotent on case and decision
```

**3. Key trade-offs**

- **Durable Extension**: timers, events and a dashboard are built in, but orchestration code must be deterministic, and the packages are prerelease.
- **Workflow checkpoints**: they stay inside the Agent Framework model, but you own the resume plumbing, the timers and the reconciliation.
- **Checkpoint size and cost**: full conversation state on every superstep adds storage and write cost. Summarise before you pause.
- **Rehydrating from the system of record** gives a slightly different summary from the original, so tell the handler.

#### Follow-up question and quick answer

> **Follow-up:** A release changes the dispute workflow while 3,000 cases are paused. What happens on resume?
>
> **Quick answer:** A checkpoint restores only into the same topology and executor identities, so a changed graph can fail or land in the wrong place. Version workflows explicitly: keep the old version running for in-flight instances, start new cases on the new one, and migrate only with a tested mapping.

> 🔗 **Go deeper:** [Q38. Asynchronous request-reply with Durable Functions](#dp-interview-senior/h-q38-how-do-you-implement-asynchronous-request-reply-with-durable-functions-and-what-are-the-edge-cases) · [Step 4: Run it, with the approval pause](#azure-agents/h-step-4-run-it-with-the-approval-pause) · [Where the human-in-the-loop boundaries sit](#agentic-security/h-where-the-human-in-the-loop-boundaries-sit)

> **Coming next:** Q366–Q367 finish this section, then function calling, tool reliability and MCP (Q368–Q376).

## Sources

- [Semantic Kernel and Microsoft Agent Framework (SK support commitment)](https://devblogs.microsoft.com/semantic-kernel/semantic-kernel-and-microsoft-agent-framework/)
- [Microsoft Agent Framework version 1.0 announcement](https://devblogs.microsoft.com/agent-framework/microsoft-agent-framework-version-1-0/)
- [Semantic Kernel to Agent Framework migration guide](https://learn.microsoft.com/en-us/agent-framework/migration-guide/from-semantic-kernel/)
- [What are Planners in Semantic Kernel (planners deprecated and removed)](https://learn.microsoft.com/en-us/semantic-kernel/concepts/planning)
- [AutoGen repository README (archived status)](https://github.com/microsoft/autogen)
- [Semantic Kernel repository README](https://github.com/microsoft/semantic-kernel)
- [Semantic Kernel OpenAI Responses agent (experimental)](https://learn.microsoft.com/en-us/semantic-kernel/frameworks/agent/agent-types/responses-agent)
- [Azure OpenAI reasoning models: tool calling with reasoning models](https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/reasoning)
- [Model retirement schedule](https://learn.microsoft.com/en-us/azure/foundry/openai/concepts/model-retirement-schedule)
- [Foundry Models lifecycle and support policy](https://learn.microsoft.com/en-us/azure/foundry/openai/concepts/model-retirements)
- [Agent Framework OpenAI provider (Responses vs Chat Completion clients)](https://learn.microsoft.com/en-us/agent-framework/integrations/by-component/model-providers/openai)
- [AutoGen to Agent Framework migration guide](https://learn.microsoft.com/en-us/agent-framework/migration-guide/from-autogen/)
- [Agent Framework group chat orchestration](https://learn.microsoft.com/en-us/agent-framework/workflows/orchestrations/group-chat)
- [Agent Framework workflow builder and supersteps](https://learn.microsoft.com/en-us/agent-framework/concepts/workflows/builder-and-execution)
- [Agent Framework edges](https://learn.microsoft.com/en-us/agent-framework/concepts/workflows/edges)
- [agent_framework.WorkflowBuilder API reference (max_iterations, switch-case edges)](https://learn.microsoft.com/en-us/python/api/agent-framework-core/agent_framework.workflowbuilder)
- [Agent Framework agent looping (experimental)](https://learn.microsoft.com/en-us/agent-framework/agents/looping)
- [Migrate to the new Foundry Agent Service](https://learn.microsoft.com/en-us/azure/foundry/agents/how-to/migrate)
- [Assistants API concepts (classic, retired notice)](https://learn.microsoft.com/en-us/previous-versions/azure/foundry-classic/openai/concepts/assistants)
- [File search tool for Foundry agents](https://learn.microsoft.com/en-us/azure/foundry/agents/how-to/tools/file-search)
- [Set up private networking for Foundry Agent Service](https://learn.microsoft.com/en-us/azure/foundry/agents/how-to/virtual-networks)
- [Hosted agents in Foundry Agent Service](https://learn.microsoft.com/en-us/azure/foundry/agents/concepts/hosted-agents)
- [Traffic splitting in Azure Container Apps](https://learn.microsoft.com/en-us/azure/container-apps/traffic-splitting)
- [Semantic Kernel: function choice behaviours](https://learn.microsoft.com/en-us/semantic-kernel/concepts/ai-services/chat-completion/function-calling/function-choice-behaviors)
- [Tool search with the Azure OpenAI Responses API](https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/tool-search)
- [OpenAI function calling guide (tool count, token cost)](https://developers.openai.com/api/docs/guides/function-calling)
- [Foundry agent evaluators](https://learn.microsoft.com/en-us/azure/foundry/concepts/evaluation-evaluators/agent-evaluators)
- [Dynamic sessions in Azure Container Apps](https://learn.microsoft.com/en-us/azure/container-apps/sessions)
- [Code interpreter sessions in Azure Container Apps](https://learn.microsoft.com/en-us/azure/container-apps/sessions-code-interpreter)
- [Use dynamic sessions: security, identifiers and managed identity](https://learn.microsoft.com/en-us/azure/container-apps/sessions-usage)
- [Use session pools: egress, cooldown and limits](https://learn.microsoft.com/en-us/azure/container-apps/session-pool)
- [AutoGen ACA dynamic sessions code executor](https://microsoft.github.io/autogen/0.7.2/user-guide/extensions-user-guide/azure-container-code-executor.html)
- [Agent Framework observability (OpenTelemetry GenAI spans)](https://learn.microsoft.com/en-us/agent-framework/agents/observability)
- [OpenTelemetry GenAI semantic conventions](https://opentelemetry.io/docs/specs/semconv/gen-ai/)
- [Agent registry convergence with Microsoft Agent 365 (Entra Agent ID)](https://learn.microsoft.com/en-us/entra/agent-id/agent-registry-convergence)
- [MCP servers in Azure API Management](https://learn.microsoft.com/en-us/azure/api-management/mcp-server-overview)
- [API Management llm-content-safety policy](https://learn.microsoft.com/en-us/azure/api-management/llm-content-safety-policy)
- [Agent Framework workflow checkpoints](https://learn.microsoft.com/en-us/agent-framework/workflows/checkpoints)
- [Versioning in Durable Functions](https://learn.microsoft.com/en-us/azure/durable-task/durable-functions/durable-functions-versioning)
- [Agent Framework sequential orchestration (context control)](https://learn.microsoft.com/en-us/agent-framework/workflows/orchestrations/sequential)
- [Agent Framework handoff orchestration (context synchronisation)](https://learn.microsoft.com/en-us/agent-framework/workflows/orchestrations/handoff)
- [Agent Framework Agent Executor (context modes)](https://learn.microsoft.com/en-us/agent-framework/concepts/workflows/advanced/agent-executor)
- [Agent Framework: workflow human-in-the-loop](https://learn.microsoft.com/en-us/agent-framework/workflows/human-in-the-loop)
- [Agent Framework overview: agents vs workflows](https://learn.microsoft.com/en-us/agent-framework/overview/)
- [Agent Framework: Durable Extension](https://learn.microsoft.com/en-us/agent-framework/hosting/durable-extension)
- [Durable Task: external events](https://learn.microsoft.com/en-us/azure/durable-task/common/durable-task-external-events)
- [Document Intelligence: accuracy and confidence scores](https://learn.microsoft.com/en-us/azure/ai-services/document-intelligence/concept/accuracy-confidence)
- [Azure OpenAI: structured outputs](https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/structured-outputs)
- [Foundry: priority processing](https://learn.microsoft.com/en-us/azure/foundry/openai/concepts/priority-processing)
- [Foundry: Flex processing (preview)](https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/flex-processing)
- [Architecture Center: Priority Queue pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/priority-queue)
- [European Commission: consultation on GMP Chapter 4, Annex 11 and Annex 22](https://health.ec.europa.eu/consultations/stakeholders-consultation-eudralex-volume-4-good-manufacturing-practice-guidelines-chapter-4-annex_en)
- [EMA: GMP workshop on Annex 22 (AI)](https://www.ema.europa.eu/en/events/good-manufacturing-practice-multistakeholder-workshop-expert-contributions-artificial-intelligence-guidance-development-annex-22)
- [Commentary on draft Annex 22 scope](https://www.legal500.com/intelligence/european-union/technology/eu-consults-on-new-gmp-rules-for-ai-in-pharma-manufacturing)
