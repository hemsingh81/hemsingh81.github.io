---
title: Module 8 answers · AI Agents, Orchestration & Responsible AI (Q351–Q400)
track: Solution Architect Interview Encyclopedia
date: 2026-12-10
summary: Full architectural answers to the Module 8 scenarios on agent frameworks and platforms, multi-agent workflows and long-running agents, function calling and MCP, agent memory, prompt injection and agent identity, and AI FinOps and Responsible AI governance, each with the root cause, the production fix, the trade-offs and a bar-raiser follow-up.
---

## In short

This page holds the full answers to Module 8 of the [Solution Architect Interview Encyclopedia](#sa-index-2). The questions cover agent frameworks and platforms (Semantic Kernel, AutoGen, Agent Framework and Foundry Agent Service); multi-agent workflows, handoffs and long-running agents; function calling, tool reliability and MCP; agent memory, context and conversation state; prompt injection, Content Safety, agent identity and human approval; and AI FinOps, token cost control and Responsible AI governance.

**All 50 answers are here: Q351–Q400.** The titles are also listed in [Index Part 2](#sa-index-2/h-module-8-ai-agents-orchestration-responsible-ai-q351-q400), and Module 9 follows in the next batch. Earlier modules: [Module 1 answers](#sa-m01) (compute and serverless), [Module 2 answers](#sa-m02) (AKS and containers), [Module 3 answers](#sa-m03) (cloud networking and hybrid), [Module 4 answers](#sa-m04) (edge, load balancing and API gateways), [Module 5 answers](#sa-m05) (microservices and distributed patterns), [Module 6 answers](#sa-m06) (messaging and event streaming) and [Module 7 answers](#sa-m07) (GenAI, LLMs and RAG).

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

### Q366. Liability when two agents agree a wrong rate

> **Scenario.** A global freight forwarder wants its booking agent to negotiate rates with carriers' agents over A2A and MCP instead of EDI, and legal asks who is liable when two agents agree a wrong rate. How do you design the inter-agent contract, the authority limits on each side and the audit trail?

#### Architectural answer

**1. Root cause / core challenge**

An agent is not a legal person. Liability generally follows the principals, the forwarder and the carrier, and the terms they signed, but that is a legal question, so take legal advice. The architect's job is to make the answer provable. EDI managed that because messages were structured, a trading-partner agreement said which ones bind, and a rules engine set the price.

A2A puts two language models in a chat. The protocol gives you discovery and transport, but nothing that binds anyone:

- **Agent cards can be signed, but the cards only.** The A2A 1.0 spec says a card MAY be signed, using JWS over a JCS-canonicalised card. That proves where the card came from. It says nothing about an offer.
- **Authorisation belongs to the server.** The spec puts identity "at the protocol layer, not within A2A semantics", and each server authorises against its own policies.
- **Learn treats the other side's card as untrusted input,** and says to enforce permissions and approvals independently of the model's decisions.

To find the gap, replay negotiations in a sandbox and count turns where a model said "agreed" before any deterministic check saw the rate.

**2. Production architectural fix**

1. **Sign a framework agreement first.** Chat is never binding. Only a signed **firm offer** with a quote ID, plus a signed **acceptance** over that offer's hash, makes a contract. It also sets validity windows, an obvious-error clause and how disputes use the logs. Legal drafts it; you build to it.
2. **Make the inter-agent contract a schema.** The offer is a versioned JSON document: `quote_id`, lane, equipment, currency, rate, surcharges, validity, terms version and the authorising principal. Learn lists the `a2a` tool (protocol 1.0) as GA, but Foundry's incoming endpoint is text-only, so send the offer as canonical JSON text and validate it on receipt. Agent Framework's A2A hosting packages are still prerelease.
3. **Put authority outside the model.** A deterministic policy service checks every offer and acceptance against the lane's rate band, a per-booking value cap, approved carriers and currency. Only it can ask Key Vault to sign a digest, and the private key never leaves Key Vault. The agent can propose; it can't sign.
4. **Escalate above the limits.** Anything outside the band pauses durably for a commercial manager's countersignature, using the pattern in [Q365](#sa-m08/h-q365-durable-pause-and-resume-for-human-decisions).
5. **Require the same from carriers.** Their acceptance carries their signature over your offer hash, verified before booking. A carrier that can't sign stays on EDI.
6. **Keep MCP for reads.** Tariff lookups and schedules are read-only MCP tools. The commitment goes through a booking API that takes the `quote_id` as an idempotency key.
7. **Build an audit trail that outlives the platform.** Learn says Foundry keeps A2A tasks and contexts for 60 days after their last write, far too short for audit. Copy every message, task and context ID, offer, signature, policy decision, approval, model version and agent version to Blob Storage under a **locked** time-based retention policy (Learn says only a locked policy meets SEC 17a-4(f)). Join on the OpenTelemetry trace ID.

```mermaid
flowchart LR
  BA["Booking agent<br/>proposes rate"] --> PS["Policy service<br/>band, cap, carrier"]
  PS -->|"within limits"| KV["Key Vault<br/>sign offer hash"]
  PS -->|"outside limits"| HU["Commercial manager<br/>countersign"]
  HU --> KV
  KV --> A2A["A2A message<br/>signed offer"]
  A2A --> CA["Carrier agent<br/>and carrier policy"]
  CA --> ACC["Signed acceptance<br/>over offer hash"]
  ACC --> VER["Verify signature<br/>and quote ID"]
  VER --> BK["Booking API<br/>idempotent on quote ID"]
  PS --> AU["Storage Account<br/>locked WORM log"]
  VER --> AU
```

*Neither model can create an obligation. Only signed artefacts that pass both sides' policy checks can.*

**3. Key trade-offs**

| Choice | Gain | Cost |
| --- | --- | --- |
| Signed offers and acceptances | Provable intent on both sides | PKI, key rotation, onboarding carriers |
| Tight rate bands | Bounded exposure | More human countersigns, slower deals |
| Wide bands | Speed | Larger possible loss per error |
| WORM audit store | Evidence that regulators and courts trust | Records can't be deleted, so personal data needs a retention plan |

#### Follow-up question and quick answer

> **Follow-up:** Both agents stayed inside their bands, but the carrier's agent quoted per TEU and yours read it as per container. Who pays?
>
> **Quick answer:** The framework agreement decides, and legal advises. The design stops it happening: unit and currency are enums in the schema, both signatures cover them, and an offer missing either is rejected before signing. The WORM log shows exactly which fields each side signed.

> 🔗 **Go deeper:** [LLM06 Excessive Agency](#sec-owasp-llm/h-llm06-excessive-agency) · [Q53. Design an audit trail that regulators will trust](#fin-interview-tier3/h-q53-design-an-audit-trail-that-regulators-will-trust-admins-could-edit-the-old-audit-table) · [Q358. Shared contracts across eleven agent teams](#sa-m08/h-q358-shared-contracts-across-eleven-agent-teams)

### Q367. Regression-testing a tutoring and grading agent pair

> **Scenario.** An edtech platform's tutoring agents passed offline evaluation, but a model upgrade changed the planner's tool order and the grading agent now marks 7% of correct answers wrong. How do you regression-test multi-agent behaviour with tool-call and task-level evaluators before every model, prompt or tool change ships?

#### Architectural answer

**1. Root cause / core challenge**

Three things went wrong together.

- **The offline evaluation scored the wrong unit.** It checked the tutor's answers. Nobody measured the grader's verdicts against human labels, and the grader's verdict is the product.
- **The grader probably depends on order** (a likely mechanism; confirm it from the traces). After the upgrade, the planner calls `fetch_rubric` after `check_working`, not before. The grader reads the transcript and takes the most recent tool output as the answer key, so it now marks against intermediate working. That coupling was always there; the old model's habits hid it.
- **The upgrade wasn't gated.** If the deployment moved by itself, Learn's version upgrade policy explains how. `OnceNewDefaultVersionAvailable` upgrades to a new default version, and `OnceCurrentVersionExpired` upgrades at retirement. Some deployment types also move models on, as with gpt-4o to gpt-5.1 in [Q303](#sa-m07/h-q303-letting-gpt-4o-auto-upgrade-to-gpt-5-1).

To prove it:

- Take 1,000 graded answers since the upgrade and compare them with teacher labels. The false-negative rate should be about 7%, against near zero before.
- Split the failures by tool order in the trace. If nearly all of them have the rubric fetched second, that is the cause.

**2. Production architectural fix**

1. **Contain.** Pin the previous model version, or set `NoAutoUpgrade`. Learn warns that a `NoAutoUpgrade` deployment stops working at retirement, so give the pin an owner and an expiry date. Re-grade the affected answers and restore pupils' marks.
2. **Remove the coupling.** The grader receives a typed `GradingInput`: the question, the rubric version, the pupil's answer and the tutor's working, each in a named field. It never reads the transcript (see [Q360](#sa-m08/h-q360-seven-agents-re-reading-one-shared-transcript)). Tool order then can't change the verdict.
3. **Build a golden set per agent and for the whole system.** Include teacher-labelled pupil answers, both correct and wrong, unusual but valid methods, and adversarial phrasings. Store each one as a recorded trace so a replay runs the same tool outputs.
4. **Choose evaluators that match each question.** All the names below are from Learn's agent-evaluator page.
   - **Task-level, deterministic:** the grader's agreement with teacher labels, false-negative rate first. This is the gate that would have caught the 7%.
   - **Process:** Tool Call Accuracy and Tool Input Accuracy for the planner. Task Navigation Efficiency with `in_order_match`, only where order truly matters, such as rubric before grading. Use `any_order_match` elsewhere so harmless reordering doesn't fail.
   - **System:** Task Adherence, which is preview, for the grader's rules, and Intent Resolution, also preview, for the tutor.
5. **Gate in CI.** Learn's `microsoft/ai-agent-evals` action runs the candidate and baseline agent versions side by side and reports confidence intervals and significance tests. The `azd ai eval` extension can fail a pull request below a pass-rate threshold. Trigger it on any change to the model deployment, prompt, tool schema or evaluator. Learn advises against running it on every commit because of cost.
6. **Canary in production.** Send a small share of traffic to the new version (this needs your own router, because Foundry hosted agents send all of an endpoint's traffic to one version). Shadow-grade a sample with the old grader. Alert when verdicts disagree above the baseline rate.

```json
{
  "name": "grader-regression-v4",
  "evaluators": ["builtin.task_adherence", "builtin.tool_call_accuracy",
                 "builtin.task_navigation_efficiency"],
  "evaluator_parameters": {
    "builtin.task_navigation_efficiency": { "matching_mode": "in_order_match" }
  },
  "data": [{ "query": "Grade: 3/4 + 1/8 = 7/8 (pupil 1182)",
             "expected_actions": ["fetch_rubric", "grade_answer"],
             "ground_truth": "correct" }]
}
```

*Shape only. Check the data-file fields in the GitHub Action docs. The teacher-label agreement check runs as a custom evaluator.*

**3. Key trade-offs**

- **Pinned versions** keep behaviour stable, but you have to plan every upgrade before retirement.
- **Strict order checks** catch real dependencies but fail harmless reordering. Use them only where order matters.
- **LLM-judge evaluators** cost tokens and drift with the judge model, as in [Q347](#sa-m07/h-q347-judge-swap-moves-groundedness-eleven-points). Pin the judge, and let deterministic label checks carry the gate.
- **Golden sets** need teachers' time to label and refresh each term.

#### Follow-up question and quick answer

> **Follow-up:** The new model scores higher on Tool Call Accuracy but lower on teacher agreement. Which wins?
>
> **Quick answer:** Teacher agreement. It is the outcome pupils experience, and the process metrics only help explain it. Block the release and look at the disagreeing traces. A better-looking trajectory that grades worse means the evaluator or the contract is measuring the wrong thing.

> 🔗 **Go deeper:** [The Foundry agent evaluators](#llmops-agent-eval/h-the-foundry-agent-evaluators) · [Reference trajectories: rarely one right path](#llmops-agent-eval/h-reference-trajectories-rarely-one-right-path) · [Comparing two releases: use the pairs](#llmops-golden-datasets/h-comparing-two-releases-use-the-pairs)

## Function calling, tool reliability and MCP (Q368–Q376)

### Q368. Model retries that pay expense claims twice

> **Scenario.** A consultancy's expenses agent calls a reimbursement tool, the call times out, and the model retries with the amount regenerated as £412.40 instead of £412.37, so argument-hash de-duplication misses it and 260 claims are paid twice. How do you design tool contracts so a model retry can never repeat a side effect?

#### Architectural answer

**1. Root cause / core challenge**

The de-duplication key came from the wrong place. A hash of the arguments identifies **what the model typed**, not **which business action was meant**. Models regenerate arguments on every attempt. Re-reading the receipt or rounding VAT another way turned £412.37 into £412.40, a 3p difference, so the hash changed and the guard waved the duplicate through.

Two other design errors made it possible:

- **A timeout was treated as a failure.** A timeout means the outcome is unknown. Learn's Retry pattern describes exactly this case: the service processes the request but the response is lost. The first payment had probably succeeded.
- **The model was allowed to retry, and to supply the amount.** The amount already sits on the approved claim. Letting the model restate a money value turns a lookup into an act of generation.

To prove it:

- Group payments by `claim_id`. Expect 260 claims with two payments each.
- Check the gap between each pair against the tool's timeout. It should sit just above it.
- Check that the amounts differ by pennies: the same intent with regenerated arguments.

**2. Production architectural fix**

1. **Contain.** Suspend autonomous reimbursement. Reconcile the 260 duplicates against the bank file and recover the money through the normal finance process. Then add a database constraint: at most one payment per claim and approval version.
2. **Take money values away from the model.** The tool becomes `reimburse(claim_id)`. The service reads the approved amount, currency and payee from the claim record. The model chooses *which* claim, never *how much*.
3. **Mint the idempotency key in the host, not the model.** The orchestrator derives it from the business intent: `reimburse:{claim_id}:{approval_version}`. It stays the same across every retry, model regeneration and process restart. Inject it in tool middleware (Learn says Agent Framework function middleware can inspect and modify function calls), and keep it out of the schema the model sees.
4. **Make the payment service enforce it.** Store key, request fingerprint and result under a unique constraint, as in [Q215](#sa-m05/h-q215-idempotency-keys-for-a-timed-out-debit). The same key returns the stored result. The same key with a different fingerprint is rejected loudly.
5. **Turn "unknown" into a state, and retry in code.** On timeout, the tool returns `status: "unknown"` to the orchestrator, not to the model. The orchestrator calls `get_payment(claim_id)` and retries with the same key only if nothing exists. Mark side-effecting tools as never retried by the model. MCP's `idempotentHint` is only a hint, and the spec says clients MUST treat annotations from untrusted servers as untrusted.
6. **Make the effect happen exactly once with an outbox.** Write the payment intent to an outbox in the same transaction that moves the claim to `paying`. A relay sends it to the bank with the key, and a ledger rule rejects a second debit for the same claim.
7. **Guard against recurrence.** Run a daily reconciliation, alert when the sum paid per claim is more than the amount approved, and add a CI test that injects timeouts and regenerated arguments.

```mermaid
sequenceDiagram
  participant M as Model
  participant H as Orchestrator
  participant P as Payment service
  M->>H: reimburse claim C-881
  H->>P: pay C-881, key reimburse:C-881:v2
  P--xH: timeout, outcome unknown
  H->>P: get payment for C-881
  P-->>H: paid, ref PX-19
  H-->>M: status paid, ref PX-19
  Note over H,P: A retry, if needed, reuses the same key
```

*The model never sees the timeout as a reason to try again. The orchestrator checks the outcome, then reports it.*

**3. Key trade-offs**

- **Server-side amounts** can't be "fixed" by the model, so a wrong claim record needs a human to correct it, which is the right control for money.
- **Status lookups** add a call and some latency on every unknown outcome. That is cheap compared with a duplicate payment.
- **Intent-scoped keys** need a clear rule for legitimate repeats. A re-approved claim gets a new `approval_version`, so it pays again on purpose.
- **An outbox** adds a relay to run and monitor, and payment becomes asynchronous: the agent says "payment submitted", not "paid".

#### Follow-up question and quick answer

> **Follow-up:** The bank's API has no idempotency support. Now what?
>
> **Quick answer:** Put a payment service you own in front of it. That service keeps the key table and the outbox, and sends each payment once with your reference in the bank's reference field. On an unknown outcome, it searches for that reference before sending again. Exactly-once comes from your ledger plus that search, not from the bank.

> 🔗 **Go deeper:** [Idempotent tools: making retries harmless](#rag-tool-calling/h-idempotent-tools-making-retries-harmless) · [Error recovery: errors are data, retries are code](#rag-tool-calling/h-error-recovery-errors-are-data-retries-are-code) · [The rules for idempotency keys](#messaging-delivery/h-the-rules-for-idempotency-keys)

### Q369. Strict schemas and parallel tool calls

> **Scenario.** A retail order-support agent turned on strict structured outputs for its tool schemas while also allowing parallel tool calls, and after the release, malformed arguments reach the refund API on 2% of calls. What hidden incompatibility is at play, which capability do you give up, and how do you validate arguments regardless?

#### Architectural answer

**1. Root cause / core challenge**

The team assumed `strict: true` was a guarantee. With parallel calls it isn't. Learn's structured-outputs page says: "Structured outputs are not supported with parallel function calls." It tells you to set `parallel_tool_calls` to `false`. The JavaScript section repeats the point. With both settings on, the schema can't be relied on to constrain the arguments. The responses that carry several calls go back to best-effort JSON, and those are where the bad arguments come from. On the OpenAI side, the current function-calling guide promises strict adherence only "instead of being best effort", says disabling parallel calls gives "exactly zero or one tool", and notes that strict is disabled for fine-tuned models that call several functions in one turn. Check your model and API.

Two more problems sit underneath:

- **Strict mode isn't validation anyway.** Learn's subset has no `pattern`, `minimum` or `maxLength`, and every field is required. A strict, well-formed `{"amount": -40}` still passes ([Q346](#sa-m07/h-q346-schema-valid-invoices-with-invented-totals)).
- **The refund API trusted its caller.** It assumed the agent's arguments were already checked.

If the agent runs inside Foundry Agent Service, look at one more line on the same Learn page: it lists Foundry Agent Service among the places structured outputs "aren't supported". Confirm which runtime you are on.

To prove it, join the tool-call spans to the refund API's 4xx responses. The 2% should fall almost entirely on responses with two or more function calls. Responses with a single call should be near zero.

**2. Production architectural fix**

1. **Contain.** Set `parallel_tool_calls: false` on any request that offers `issue_refund`. Put a validator in front of the refund API before you ship anything else.
2. **Decide what to give up.** Give up parallelism for side-effecting tools. Refunds are writes, so they should run one at a time in any case. If read latency matters, split the turn:
   - A planning step with parallel calls allowed and only read-only tools (`get_order`, `get_returns`). These can use non-strict schemas and are validated in code.
   - A commit step that offers only `issue_refund`, with `strict: true` and parallel calls off.
3. **Validate on the server, whatever the model setting.** The refund service owns a full JSON Schema, including `pattern`, `minimum`, `maxLength` and enums. Strict mode can't express those, so they live here. Then come business rules: the order exists and belongs to this customer; the amount is no more than the paid amount minus earlier refunds; the currency matches the order; the reason is allowed. Reject with a typed error. Never "repair" arguments silently.
4. **Apply defence in depth at the gateway.** Validate requests against the API's OpenAPI definition in API Management as well (its `validate-content` policy; check the current docs), so a second caller can't bypass the checks.
5. **Return useful errors.** A rejection goes back to the model as `isError`-style structured data with a code and the field that failed, so it can correct one argument instead of guessing.
6. **Guard against recurrence.** Add a CI test that sends multi-intent prompts ("refund both items and update my address"). Alert on refund validation failures above zero, broken down by the number of calls in the response.

```python
# Shape only: check names against the SDK you use
COMMIT_TOOLS = [refund_tool]          # strict: True in its definition
resp = client.responses.create(
    model=DEPLOYMENT, input=items, tools=COMMIT_TOOLS,
    parallel_tool_calls=False)        # Learn: strict is unsupported with parallel calls

for call in (o for o in resp.output if o.type == "function_call"):
    args = json.loads(call.arguments)
    REFUND_SCHEMA_FULL.validate(args)         # pattern, minimum, enums
    check_business_rules(args, customer_id)   # ownership, cap, currency
```

**3. Key trade-offs**

| Option | Gain | Cost |
| --- | --- | --- |
| Parallel calls off everywhere | Simplest, constrained arguments | More round trips on read-heavy turns |
| Read and commit split | Fast reads, strict writes | Two request shapes to maintain |
| Strict mode off, validation only | Keeps parallelism | More rejections and retries reach users |
| Server-side validation | Catches what no schema can | A schema you must version with the API |

Server-side validation isn't optional in any of these rows.

#### Follow-up question and quick answer

> **Follow-up:** If strict mode only covers shape, why keep it at all?
>
> **Quick answer:** It removes a whole class of failures cheaply: missing fields, extra fields and wrong types. Server rejections and model retries fall, which cuts latency and tokens. Think of it as a filter that reduces noise. The refund service's validator is still the control.

> 🔗 **Go deeper:** [Parallel tool calls](#rag-tool-calling/h-parallel-tool-calls) · [Anatomy of a tool definition](#rag-tool-calling/h-anatomy-of-a-tool-definition) · [Argument extraction accuracy](#llmops-agent-eval/h-argument-extraction-accuracy)

### Q370. Calendar tool reports success on a locked calendar

> **Scenario.** A field-service scheduling agent's calendar tool returns HTTP 200 with an error body when a technician's calendar is locked; the model reads it as success and confirms 340 appointments that were never booked. How should tools report failure to a model, and what must the agent loop verify before it tells a customer "done"?

#### Architectural answer

**1. Root cause / core challenge**

Each layer trusted the one below it.

- **The tool adapter.** The calendar API returns HTTP 200 with a body such as `{"error":"CALENDAR_LOCKED"}`. The adapter checked only the status code and passed the raw body, or a generic "OK", to the model.
- **The model.** It sees a successful tool turn with some JSON in it, and its training pushes it towards a helpful "You're booked!". Tool output is untrusted evidence, not a verdict.
- **The agent loop.** It let the model's sentence stand as the outcome. Nothing in code checked that a booking existed before the customer heard "done".

This is the same class of failure as an error hidden inside a 200 stream in [Q321](#sa-m07/h-q321-mid-stream-failures-hidden-behind-http-200). The transport said success; the payload said otherwise.

To prove it:

- Join each customer confirmation to its trace. For the 340, the `execute_tool` span has an error body and there is no booking ID.
- Count confirmations with no matching calendar entry over the same period. The two numbers should match.

**2. Production architectural fix**

1. **Contain.** Reconcile all confirmations since the release against the calendar system. Contact the 340 customers with real slots, prioritised by appointment date. Meanwhile, confirmations go out only after a person checks them.
2. **Use one result envelope for every tool.** Make it a typed contract, not prose:

   ```json
   { "status": "failed", "error_code": "CALENDAR_LOCKED", "retryable": true,
     "booking_id": null, "message": "Calendar locked by dispatcher; not booked." }
   ```

   `status` is one of `succeeded`, `failed` or `unknown`. `succeeded` *requires* a `booking_id`. The adapter parses the body, maps every known error shape to `failed`, and maps anything it can't parse to `unknown`, never to success.
3. **Follow MCP's error model if the tool is an MCP server.** The spec separates protocol errors from tool execution errors. Execution errors such as API failures and business-rule errors go in the result with `isError: true`, so the model can see and react to them. If a tool declares an `outputSchema`, the server MUST return conforming `structuredContent`, and clients SHOULD validate it.
4. **Retry in code, not in the model.** `CALENDAR_LOCKED` is retryable, so the orchestrator retries with backoff and an idempotency key. If the lock persists, the booking becomes a pending request in a queue, and the customer is told it is pending.
5. **Read back before "done".** Before any confirmation, the orchestrator calls `get_booking(booking_id)` on the system of record. It checks the technician, the slot and the customer, then builds the confirmation from that record using a template. An output guard blocks any customer message that claims a booking unless the turn holds a read-back that succeeded.
6. **Evaluate for false success.** Learn lists Tool Call Success (did the call fail technically?) and Tool Output Utilization (did the agent use the result correctly?) among the agent evaluators. Add a deterministic check: a claimed booking means a verified booking ID in the trace. Seed the golden set with locked, double-booked and malformed responses. In production, alert when the confirmation count and the verified-booking count drift apart.

```python
# Shape only: the guard runs in code after the model drafts a reply
def finalise(turn):
    if turn.intent == "book":
        b = turn.tool_result("book_slot")
        if b is None or b["status"] != "succeeded":
            return pending_or_failed_message(b)          # never "done"
        rec = calendar.get_booking(b["booking_id"])      # system of record
        if not rec or rec.slot != turn.requested_slot:
            return escalate_to_dispatcher(turn)
        return render_confirmation(rec)                   # facts from the record
    return turn.draft
```

**3. Key trade-offs**

- **Read-back** adds a call and some latency to each booking. It is worth it wherever a false "done" costs a wasted van journey.
- **Template confirmations** sound less natural than model prose. Let the model write the friendly wrapper, but take the facts from the record.
- **A `pending` state** makes the experience more honest but more complex: customers need a follow-up when the booking clears.
- **Fixing the calendar API** to return 4xx is the real cure. Until you control it, the adapter must normalise every shape it can return.

#### Follow-up question and quick answer

> **Follow-up:** Why not just tell the model in the system prompt to check for error fields?
>
> **Quick answer:** That makes correctness depend on the model noticing, every time, across model upgrades. It reduces the rate but can't drive it to zero. The adapter's typed status and the read-back in code make a false "done" impossible by construction. The prompt instruction can stay as an extra layer.

> 🔗 **Go deeper:** [Error recovery: errors are data, retries are code](#rag-tool-calling/h-error-recovery-errors-are-data-retries-are-code) · [Safety in agent evaluation: what it did, not just what it said](#llmops-agent-eval/h-safety-in-agent-evaluation-what-it-did-not-just-what-it-said) · [Q361. Confident VAT errors compound across supplier agents](#sa-m08/h-q361-confident-vat-errors-compound-across-supplier-agents)

### Q371. Empty tool allow-list exposes a delete-workspace tool

> **Scenario.** A SaaS company connects a Foundry Agent Service agent to a partner's remote MCP server with `allowed_tools` set to an empty list, meaning "nothing until reviewed", and approvals set to never; on day two the agent calls a delete-workspace tool. What went wrong, and how do you govern MCP tool exposure?

#### Architectural answer

**1. Root cause / core challenge**

The team read the setting the wrong way round, then removed the only other brake.

- **An empty list means everything.** Foundry's MCP tool page is explicit: to restrict tools, set `allowed_tools` to a non-empty list, because "an empty list (`[]`) allows all tools exposed by the MCP server, not zero tools". The agent saw every tool the partner published, including `delete_workspace`.
- **Approvals were switched off on purpose.** `require_approval` defaults to `always`. The team set `never`, so no human saw the tool name and arguments before the call.
- **The partner controls the menu.** The tool list comes from the partner's server at run time. Whether `delete_workspace` existed on day one or arrived on day two, nothing on your side would have noticed. Learn tells you to treat tool descriptions as untrusted input and to re-review `allowed_tools` and approvals whenever the server's tools or operator change.
- **The credential could delete.** The project connection held a partner key with write and delete rights. Least privilege on the credential would have turned the call into a 403.

To prove it:

- The agent version shows `allowed_tools: []` and `require_approval: "never"`.
- The run trace lists the tools the server advertised and the `delete_workspace` call with its arguments.
- The partner's audit log shows the delete under your connection's credential.
- Diff the partner's tool list from day one and day two.

**2. Production architectural fix**

1. **Contain.** Set `require_approval` to `always` on every agent that uses this connection, or detach the tool. Replace the partner credential with a read-only one. Learn says Foundry caches connection credentials for about two minutes, so wait before testing. Ask the partner to restore the workspace.
2. **Allow-list by name.** Give each agent a non-empty `allowed_tools` list of the tools its task needs, and nothing more.
3. **Classify every tool by risk.** Keep a tool register: read, write or destructive. Read tools may skip approval. Write tools always need it. Destructive tools are never exposed to an autonomous agent; a human does them in the partner's own console.
4. **Put a gateway in front.** Expose the partner server through APIM as an existing MCP server. Select the exposed tools in its Tools blade. That gives you a second allow-list that agent authors can't widen, plus JWT validation, rate limits and logs. Allow egress to the partner only from the gateway. A Foundry Toolbox is the managed alternative for central credentials, versioning and policy.
5. **Detect drift.** A scheduled job calls `tools/list` through the gateway. It hashes each tool's name, description and schema, and compares them with the approved snapshot. A new or changed tool stays blocked until someone reviews it.
6. **Enforce in CI.** A policy check on agent definitions rejects an empty or missing `allowed_tools`, and rejects `never` on any server that has write tools.

```python
# Shape only: check names in the azure-ai-projects MCP tool docs
partner = MCPTool(
    server_label="partner_docs",
    server_url="https://mcp.partner.example/mcp",
    project_connection_id=PARTNER_READONLY_CONN,
    allowed_tools=["search_docs", "get_workspace", "update_page"],
    require_approval={"never": ["search_docs", "get_workspace"]},  # everything else asks
)
```

**3. Key trade-offs**

- **An explicit allow-list** breaks silently when the partner renames a tool. That is safer than silently gaining one, but you need an owner who updates the list.
- **Approvals** add human latency and approval fatigue. Tier them by risk, or reviewers start rubber-stamping.
- **A gateway hop** adds latency and a component to run, in exchange for one enforcement point that agent authors can't bypass.
- **Drift detection** creates review work every time the partner ships. Negotiate a change notice in the partner contract.

#### Follow-up question and quick answer

> **Follow-up:** Approving every write call will cripple throughput. How do you scale approvals?
>
> **Quick answer:** Decide approval with deterministic policy, not the model. For example, auto-approve `update_page` only within the caller's own workspace and under a size limit, and route everything else to a human queue. Destructive tools stay out of the agent's reach entirely.

> 🔗 **Go deeper:** [MCP server review checklist](#agentic-security/h-5-mcp-server-review-checklist) · [MCP-specific risks](#agentic-security/h-mcp-specific-risks) · [Human approval gates](#agentic-enterprise/h-human-approval-gates)

### Q372. Token passthrough lets a foreign token read salaries

> **Scenario.** A payroll provider's internal MCP server for employee lookups forwards the caller's incoming Entra token straight to three downstream APIs, and a red team uses a token issued for a different application to read salary records through it. Which MCP authorisation rules were broken, and how do you redesign the token flow?

#### Architectural answer

**1. Root cause / core challenge**

The MCP server acted as a postbox, not a guard. It broke two rules from the MCP authorisation specification:

- **Audience validation.** Servers MUST validate that access tokens were issued specifically for them as the intended audience (RFC 8707). They must accept only tokens that are valid for their own resources. Entra's own guidance says the same: an API must only accept tokens whose `aud` is one of its App ID URIs. It calls accepting another resource's token an example of the confused deputy problem.
- **No token passthrough.** The specification says MCP servers MUST NOT accept or transit any other tokens. Its security guidance calls passthrough an explicitly forbidden anti-pattern. It bypasses controls tied to the audience, it hides the MCP server's identity from downstream logs, and it turns the server into a proxy for anyone holding a stolen token.

There is also a second-order finding. An Entra access token has one `aud`. One token can't be valid for three different APIs, so at least two of the downstream APIs must also be accepting tokens that weren't minted for them. The hole is in four services, not one.

To prove it:

- Decode the red team's token and record `aud`, `azp` or `appid`, and `scp`.
- Show that the MCP server returned 200 rather than 401 for it.
- Find downstream request logs that accepted a mismatched `aud`.
- Check the Entra sign-in logs: there are no On-Behalf-Of requests from the MCP server's service principal, which proves it never asked for tokens of its own.

**2. Production architectural fix**

1. **Close the hole today.** The MCP server validates signature, `iss`, `tid`, `aud` (its own App ID URI only) and a required scope such as `Employee.Lookup`. Anything else gets a 401. Ship the same audience check to all three downstream APIs. Search the logs for earlier calls that used a mismatched audience.
2. **Make the MCP server a real resource.** Register it as its own Entra app that exposes scopes. Publish Protected Resource Metadata, as the specification requires, so clients request tokens for the server's canonical URI.
3. **Exchange, don't forward.** For each downstream call, the server uses the On-Behalf-Of flow to get a token for that one API with minimal delegated scopes. Entra enforces the boundary for you: the OBO assertion must carry the middle tier's own `aud`, and Learn says an app "can't redeem a token for a different app". OBO grants only delegated scopes, and roles stay with the user. Cache tokens per user and per API, and authenticate the server with a certificate or federated credential, not a secret.
4. **Authorise per tool.** Map each tool to its API and scopes. Only users with an HR role can call `get_salary`. The salary API applies row-level rules from the user's `oid` (for example, managers see only their reports), so it never trusts the caller's word.
5. **Keep it fixed.** Add negative tests to CI for all four services: wrong `aud`, wrong tenant, missing scope, app-only token. Validate JWTs again at APIM as defence in depth. Alert on spikes in audience rejections.

```mermaid
flowchart LR
  A["Agent MCP client"] -->|"token aud = MCP server"| M["Employee lookup<br/>MCP server"]
  M -->|"validate iss, aud, scope"| M
  M -->|"OBO exchange"| E["Microsoft Entra ID"]
  E -->|"token aud = Directory API"| D1["Directory API"]
  E -->|"token aud = Org API"| D2["Org chart API"]
  E -->|"token aud = Salary API"| D3["Salary API<br/>row-level checks"]
  M --> D1
  M --> D2
  M --> D3
```

**3. Key trade-offs**

| Choice | Gain | Cost |
| --- | --- | --- |
| OBO per API | User's own rights, a clear audit trail, Entra enforces the audience | An extra token call per API (cached), consent set-up, Conditional Access challenges to surface |
| Server's managed identity with app permissions | Simplest to build | Every user gets the server's full rights; you rebuild per-user rules yourself |
| Gateway JWT checks only | One place to configure | Services stay soft inside the network; a misroute bypasses it |

#### Follow-up question and quick answer

> **Follow-up:** Why not give the MCP server a managed identity with application permissions and skip OBO?
>
> **Quick answer:** For non-personal reference data that is fine. For salaries, the server would hold every user's rights, and downstream logs would show the server, not the person. OBO keeps the user's delegated scopes and lets the salary API enforce row-level rules from the user's `oid`.

> 🔗 **Go deeper:** [The tool gateway: schema, ownership and on-behalf-of](#sec-owasp-llm/h-the-tool-gateway-schema-ownership-and-on-behalf-of) · [The validation order, step by step](#sec-tokens/h-the-validation-order-step-by-step) · [MCP-specific risks](#agentic-security/h-mcp-specific-risks)

### Q373. Session pinning breaks under stateless MCP

> **Scenario.** After the 2026-07-28 MCP specification made the protocol stateless, a gaming company's home-built MCP gateway, which pinned clients to back ends by `Mcp-Session-Id`, starts routing at random and 30% of multi-step tool interactions lose context. What is the fix, and where should tool state live now?

#### Architectural answer

**1. Root cause / core challenge**

The gateway pinned clients on a header that the protocol has removed. The 2026-07-28 changelog removes protocol-level sessions and the `Mcp-Session-Id` header from Streamable HTTP, and it removes the `initialize` handshake. Every request now carries its protocol version and client capabilities in `_meta`. A server that supports only this revision ignores an incoming `Mcp-Session-Id` and never mints one.

So clients on the new version send no session ID. The gateway's hash key is empty, it falls back to spreading requests, and step two of a "create loadout, then equip it" flow lands on a replica that has never seen step one. That replica's in-process memory, keyed by the old session ID, is empty.

The specification moved the state contract, not just the header:

- Servers MUST NOT rely on prior requests over the same connection for context.
- Servers SHOULD NOT require a client to reuse the same connection.
- State that spans requests MUST be referenced by an explicit identifier that the client passes on each request.

A mixed client fleet hides the problem, because older clients still send sessions and still work.

To prove it:

- In the gateway logs, split requests by `MCP-Protocol-Version` and by whether `Mcp-Session-Id` is present.
- For failed interactions, list which back end served each step.
- Count "unknown context" errors per server. The losses should sit almost entirely on 2026-07-28 traffic.

**2. Production architectural fix**

1. **Mitigate by version.** Keep affinity for requests that declare 2025-11-25 or earlier. Until state is externalised, have the back ends advertise only the older version: a modern request gets `UnsupportedProtocolVersionError` listing the versions they support. Clients that support both versions can retry on the older one. Check that your client SDKs fall back correctly before relying on this.
2. **Mint handles.** The first tool returns a server-minted, random, expiring handle such as `draft_id`. Every later tool takes it as an ordinary argument. Bind it to the verified user by keying state on `<user_id>:<handle>`, with the user ID taken from the token. The specification says possession of a handle is never authentication.
3. **Put state in a shared store.** Use Azure Managed Redis with a TTL for short-lived interaction state, and Azure Cosmos DB for state that must survive a restart or outlive the interaction. Replicas then hold nothing, and any replica can serve any step.
4. **Use the new patterns for long work.** Long-running jobs use the tasks extension and poll with `tasks/get`. User input uses multi round-trip requests, with any correlation ID carried in `requestState`.
5. **Simplify the gateway.** Drop affinity and use least-connections. Route and rate-limit on the mirrored `Mcp-Method` and `Mcp-Name` headers, which exist so that intermediaries don't need to parse the body. The specification says intermediaries should trust those headers only on versions that require servers to check headers against the body.
6. **Plan for broken streams.** SSE resumability is gone. A dropped stream loses the in-flight request, and the client re-issues it with a new request ID. Side-effecting tools therefore need idempotency keys.
7. **Guardrail.** Add a CI test that runs every multi-step flow against three replicas with random routing, plus a chaos test that kills a replica between steps.

```mermaid
sequenceDiagram
  participant C as Agent client
  participant G as Gateway
  participant R1 as Replica 1
  participant R2 as Replica 2
  participant S as Managed Redis
  C->>G: tools/call create_loadout
  G->>R1: any replica
  R1->>S: SET user42 colon draft_7f3a with TTL
  R1-->>C: result with draft_id 7f3a
  C->>G: tools/call equip_item with draft_id 7f3a
  G->>R2: any replica
  R2->>S: GET user42 colon draft_7f3a
  R2-->>C: equipped
```

**3. Key trade-offs**

- **An external store** adds a network round trip per step and a dependency to run. Redis keeps that small, but you now own its availability and its TTL policy.
- **Handles in arguments** add tokens to the prompt, and they need schema changes plus a client release. They make state explicit and testable.
- **Version-based fallback** buys time but delays the new protocol's benefits. Give it an end date.
- **Affinity as a cache hint**, never a correctness requirement, is acceptable if you want warm local caches.

#### Follow-up question and quick answer

> **Follow-up:** Why not just make the gateway sticky on a client IP or a user ID instead?
>
> **Quick answer:** Then correctness still depends on one replica's memory. A scale-in, restart or deployment loses the context, and hot users create hot replicas. The specification says servers should not require connection reuse, so pass the handle and keep state in the store. Use stickiness, if at all, only to warm a cache.

> 🔗 **Go deeper:** [Session tokens across stateless servers](#sd-consistency/h-session-tokens-across-stateless-servers) · [Q318. Stored responses break round-robin follow-up turns](#sa-m07/h-q318-stored-responses-break-round-robin-follow-up-turns) · [Q365. Durable pause and resume for human decisions](#sa-m08/h-q365-durable-pause-and-resume-for-human-decisions)

### Q374. APIM MCP estate for 300 operations and templates

> **Scenario.** A public-sector platform wants to expose 300 existing REST operations to agents through APIM as MCP servers, and also its document templates as MCP resources and prompts, which APIM does not support. How do you design the MCP estate, its private registry in API Center and its gateway policies?

#### Architectural answer

**1. Root cause / core challenge**

The premise is half right, and the real risk is elsewhere.

- **What APIM supports.** When APIM turns a REST API into an MCP server, operations become tools, and Learn says resources and prompts are not supported. When APIM fronts an existing MCP server, it supports tools *and resources*, but not prompts. So templates can go through APIM as resources. Prompts can't.
- **Other limits.** MCP servers aren't supported in APIM workspaces. Policies apply to all tools in one MCP server. Policies mustn't read `context.Response.Body`, which buffers the stream. Global response-body logging must be set to 0 bytes. Backends behind passthrough must speak MCP 2025-06-18 or later.
- **The bigger risk is the 300.** One server with 300 tools floods every prompt with schemas and degrades tool selection, as in [Q356](#sa-m08/h-q356-tool-selection-collapses-at-220-plugin-functions). Because policy is per server, it also puts "read a case" and "delete a case" under one rule.

The challenge, then, is partitioning, hosting the primitives APIM can't carry, and governance. To size it, tag all 300 operations by domain, HTTP verb and data class, and run a tool-selection evaluation at different tool counts.

**2. Production architectural fix**

1. **Curate first.** Not every operation should be a tool. Choose those an agent needs, and rewrite names and descriptions for a model. Where a task needs five chatty calls, add a small façade operation.
2. **Partition by domain and risk.** For example, `planning-read`, `planning-write` and `licensing-read`, each with a few dozen tools at most (illustrative). Write servers get stricter policies and fewer callers. Attach each server to an APIM product, so an agent subscribes only to the servers its job needs.
3. **Host the templates separately.** Run a small MCP server on Azure Container Apps with the official SDK, serving templates as resources. If you consider Azure Functions, check its MCP extension for resource support first. Front it with APIM as an existing MCP server. For prompts, prefer to redesign: a `render_template` tool plus template resources keeps everything behind one gateway. Only if clients truly need MCP prompts, expose that endpoint directly, with Entra authentication and private ingress, as a documented exception. Confirm APIM's support for the protocol revision your SDKs speak before you upgrade them.
4. **Apply policies at MCP server scope.** Validate Entra JWTs with the audience set to the APIM MCP resource and roles per server. Rate-limit per agent identity. Restrict network access with IP filtering or private endpoints. Add a trace with the agent ID. Call backends with the gateway's managed identity, never the client's token. Remember that global policies run first, the lesson of [Q186](#sa-m04/h-q186-one-global-policy-edit-takes-down-30-teams).
5. **Run the registry in API Center.** Turn on automatic sync from APIM. Register the Container Apps server by hand, with its environment. Add versions and lifecycle stages, plus custom metadata for owner, data classification and risk tier, which can also surface in `_meta`. Publish the API Center portal and its MCP registry endpoint for developers, and feed Foundry's private tool catalog. Use API Center access management so restricted servers aren't visible to everyone.
6. **Own it centrally.** Without workspace support, one platform team owns the MCP servers as code (Bicep or Terraform). Domain teams contribute through pull requests.

```xml
<!-- Shape only: MCP server scope, planning-write; the rate-limit numbers are illustrative -->
<inbound>
  <base />
  <validate-jwt header-name="Authorization" failed-validation-httpcode="401">
    <openid-config url="https://login.microsoftonline.com/{tenant}/v2.0/.well-known/openid-configuration" />
    <audiences><audience>api://mcp-planning</audience></audiences>
    <required-claims><claim name="roles" match="any"><value>Planning.Write</value></claim></required-claims>
  </validate-jwt>
  <rate-limit-by-key calls="60" renewal-period="60"
    counter-key="@(context.Request.Headers.GetValueOrDefault("Authorization","").AsJwt()?.Claims.GetValueOrDefault("azp","anon"))" />
</inbound>
```

**3. Key trade-offs**

- **More, smaller servers** mean sharper policy and better tool selection, but more registry entries and products to manage.
- **Redesigning prompts as a tool** keeps one enforcement point, at the cost of the native prompt UX in some clients.
- **A direct prompt endpoint** keeps that UX but adds a second policy point to audit.
- **Central ownership** is a bottleneck. It is the price of having no workspace support.

#### Follow-up question and quick answer

> **Follow-up:** Should agents discover MCP servers at run time from the API Center registry?
>
> **Quick answer:** Developers should discover servers there, but agents shouldn't. The registry is a catalogue, not an authorisation. Each agent gets a reviewed, pinned set of servers and tools, and the gateway enforces it.

> 🔗 **Go deeper:** [APIM policy for remote MCP servers (shape only)](#agentic-security/h-7-apim-policy-for-remote-mcp-servers-shape-only) · [APIM as the AI gateway](#agentic-enterprise/h-apim-as-the-ai-gateway) · [Q358. Shared contracts across eleven agent teams](#sa-m08/h-q358-shared-contracts-across-eleven-agent-teams)

### Q375. Revocation lag and a seconds-fast tool kill switch

> **Scenario.** A ticketing marketplace revokes a compromised OAuth connection used by its agents' MCP tool, yet agents keep calling the payments partner successfully for about two minutes, and the incident report calls revocation "broken". Explain the behaviour, and how do you design a kill switch for agent tool access that works in seconds?

#### Architectural answer

**1. Root cause / core challenge**

Revocation worked. It just wasn't on the path of each call. Two layers keep a credential alive after you revoke it.

- **Live access tokens.** Revoking an OAuth grant normally stops refresh. A self-contained access token that has already been issued stays valid until it expires, unless the resource checks it each time (introspection) or takes part in continuous access evaluation. For Entra-issued tokens, Learn gives a default lifetime of 60–90 minutes. CAE can cut access off in near real time, but only for enlightened resources such as Exchange and SharePoint, and Learn notes up to 15 minutes of propagation. A third-party payments partner won't take part.
- **Cached connection credentials.** Foundry caches connection details and credentials. Learn states a default cache of two minutes (120 seconds) and warns that deleting and recreating the connection may not bypass it. Learn documents this for key-based connections, so confirm it for OAuth connections with your telemetry. It matches the "about two minutes" observed here.

If live tokens had been the only issue, the window would have been closer to the token's remaining lifetime. A two-minute tail points at the connection cache. Either way, the lesson is the same: revocation at the identity provider is eventually consistent, and a kill switch has to sit on the call path.

To prove it:

- Plot partner calls per second against the revocation timestamp. They should stop at about T+120 s.
- In the partner's logs, check the issue time and `jti` of the token used in the tail.
- Compare with the documented cache duration.

**2. Production architectural fix**

1. **One choke point.** Route all partner MCP traffic through APIM, fronting the partner as an existing MCP server. The partner credential lives only in the gateway. An Azure Firewall rule allows the partner's FQDN only from the APIM subnet, and the partner allow-lists APIM's egress IPs. Agents can't call the partner any other way.
2. **A per-call deny check.** On every request, APIM checks a kill flag scoped to the tool, the agent or the whole connection. Read the flag with a short APIM cache (a few seconds, illustrative) and fail closed when it is missing. On 2026-07-28 clients, the mirrored `Mcp-Name` header lets you block one tool, such as `create_refund`, without parsing the body.
3. **A one-command flip.** A break-glass runbook, with its own audit trail, sets the flag. Measure time-to-deny in game days and alert on it.
4. **Durable clean-up behind the switch.** Revoke the grant at the partner and rotate the credential. Disable the agent identity, or remove the tool from `allowed_tools`. These are slower and eventually consistent, which is exactly why they come second.
5. **A smaller blast radius.** Ask the partner for short-lived or sender-constrained tokens (DPoP or mTLS) and minimal payment scopes. Cap refund amounts per agent at the gateway.

```xml
<!-- Shape only: kill switch at MCP server scope; flag store and TTL are illustrative -->
<inbound>
  <base />
  <cache-lookup-value key="ks-payments" variable-name="ks" default-value="unknown" />
  <choose>
    <when condition="@((string)context.Variables["ks"] == "unknown")">
      <send-request mode="new" response-variable-name="flag" timeout="2">
        <set-url>https://flags.internal.example/agent-tools/payments</set-url>
        <set-method>GET</set-method>
      </send-request>
      <set-variable name="ks" value="@(((IResponse)context.Variables["flag"])?.Body.As<string>() ?? "deny")" />
      <cache-store-value key="ks-payments" value="@((string)context.Variables["ks"])" duration="5" />
    </when>
  </choose>
  <choose>
    <when condition="@((string)context.Variables["ks"] != "allow")">
      <return-response><set-status code="403" reason="Tool access suspended" /></return-response>
    </when>
  </choose>
</inbound>
```

**3. Key trade-offs**

- **Fail closed** means an outage of the flag store stops payments. For a payments tool that is the right default. For read-only tools you might fail open.
- **A per-call flag check** adds a few milliseconds of latency, or a cache window. The cache duration is your worst-case time to kill.
- **A single gateway** is a dependency to run in more than one region, and the price of a switch that actually works.
- **Introspection at the partner** gives instant revocation but adds latency to every call; see [Q198](#sa-m04/h-q198-token-introspection-on-every-call-inflates-p99).

#### Follow-up question and quick answer

> **Follow-up:** Why not just make the partner's access tokens live for five minutes?
>
> **Quick answer:** It shrinks the window but doesn't close it, and it multiplies token requests. Short lifetimes help with tokens that leak outside your estate. The seconds-level stop comes from a deny check on the only path to the partner.

> 🔗 **Go deeper:** [Revocation: the hard truth about self-contained tokens](#sec-tokens/h-revocation-the-hard-truth-about-self-contained-tokens) · [APIM policy for remote MCP servers (shape only)](#agentic-security/h-7-apim-policy-for-remote-mcp-servers-shape-only) · [Sender-constrained tokens: DPoP and mTLS](#sec-tokens/h-sender-constrained-tokens-dpop-and-mtls)

### Q376. Prompt-injected ticket scales down a production database

> **Scenario.** An online grocer's platform team packages the local Azure MCP Server into a container for its ops agent, running under a managed identity with Contributor on 40 subscriptions; a prompt-injected support ticket makes the agent scale down a production database. What do you change in hosting, identity scope and approvals?

#### Architectural answer

**1. Root cause / core challenge**

Three defaults lined up, and the ticket only had to ask.

- **The wrong product shape.** Learn says the local Azure MCP Server "is intended strictly for developer use within your organization". Its start options default to `--mode namespace` with every namespace exposed and `--read-only` set to `false`. The container therefore offered write tools such as `sql db update`. The command reference annotates that tool as Destructive, and it takes `--sku-name`, `--sku-tier` and `--sku-capacity`.
- **One identity for everyone.** With the hosting identity strategy, Learn says "all outgoing requests use the same identity regardless of the incoming request's identity". That identity held Contributor on 40 subscriptions, so whoever wrote the ticket briefly had Contributor too.
- **No gate on writes.** The server's elicitation confirms tools that return sensitive data, such as Key Vault secrets. It isn't an approval step for destructive changes, and the host configured none. Untrusted text and a privileged write tool shared one context.

To prove it:

- The Activity Log entry for the update shows the managed identity as caller. Correlate it with the agent trace: the ticket ID, then a `sql db update` call with a lower SKU.
- The container's start arguments show no `--read-only` and no `--namespace`.

**2. Production architectural fix**

1. **Contain today.** Restore the SKU. Replace Contributor with Reader. Add a `CanNotDelete` lock on production resource groups and a `ReadOnly` lock on tier-0 databases. Locks override RBAC, and Contributor can't remove them: Learn says that needs `Microsoft.Authorization/locks/*`, which Owner and User Access Administrator hold.
2. **Host it as a remote server.** Learn's self-hosted pattern runs the server image on Azure Container Apps over HTTPS, with an Entra app role for callers and a managed identity for outbound calls. Never set `--dangerously-disable-http-incoming-auth` or `--dangerously-disable-elicitation`.
3. **Make the agent's server read-only and narrow.** Expose only the namespaces triage needs, such as `monitor`, `resourcehealth` and `sql`. Learn says `--read-only` filters the tool list to read-only operations in every mode.
4. **Shrink the identity.** Give Reader and Monitoring Reader, scoped to the subscriptions the ops team actually supports, not 40.
5. **Separate the writes.** Put writes on a second server as a few typed runbook tools ("scale database X to SKU Y, change ticket Z"), run by a custom role that allows only those actions. Production writes need a human approval and a valid change record, checked in code. In Foundry, set `require_approval` on that MCP tool to `always`, which is also the default.
6. **Treat the ticket as data.** The agent that reads tickets proposes changes and never executes them. Turn on Prompt Shields document-attack detection for ticket text (off by default) as a signal, not the control.
7. **Add guardrails.** Alert on any control-plane write by the agent's identities. Add injected-ticket cases to the red-team suite.

```bash
# Shape only: check flags against the azmcp command reference
az role assignment delete --assignee "$AGENT_MI" --role Contributor --scope "/subscriptions/$SUB"
az role assignment create --assignee "$AGENT_MI" --role Reader --scope "/subscriptions/$SUB"
az lock create --name tier0-no-change --lock-type ReadOnly -g rg-orders-prod \
  --namespace Microsoft.Sql --parent servers/sql-orders-prod \
  --resource-type databases --resource-name orders

# Container start arguments for the triage server
azmcp server start --transport http --read-only \
  --namespace monitor --namespace resourcehealth --namespace sql \
  --outgoing-auth-strategy UseHostingEnvironmentIdentity
```

```mermaid
flowchart LR
  T["Support ticket<br/>untrusted text"] --> A["Triage agent"]
  A --> R["Read-only MCP server<br/>Reader identity"]
  R --> M["Azure Monitor"]
  A --> P["Proposed change<br/>with change ticket"]
  P --> H["Human approval"]
  H --> W["Runbook tools<br/>narrow write identity"]
  W --> D["Azure SQL Database"]
  L["ReadOnly lock on tier 0"] -.-> D
```

**3. Key trade-offs**

| Choice | Gain | Cost |
| --- | --- | --- |
| Read-only agent server | Injection can't change anything | Remediation needs a second path |
| `ReadOnly` lock on tier-0 databases | Stops even an over-privileged identity | Learn notes locks also block some POST operations, so planned scaling needs a lock-holding pipeline |
| Human approval on writes | An accountable decision for each change | Slower fixes during incidents. Pre-approve low-risk, reversible runbooks |
| `UseOnBehalfOf` instead of one identity | Calls run with the caller's own rights | Needs HTTP transport with incoming auth. Helps only when the caller is a person with scoped rights |

#### Follow-up question and quick answer

> **Follow-up:** Why not keep Contributor and just tell the model never to change production?
>
> **Quick answer:** The instruction and the attack are both text, so the model must arbitrate between them. Permissions, read-only tool lists and locks are enforced outside the model, so they hold even when it is fooled. Let the prompt shape behaviour and identity bound the damage.

> 🔗 **Go deeper:** [The lethal trifecta](#agentic-security/h-the-lethal-trifecta) · [LLM06 Excessive Agency](#sec-owasp-llm/h-llm06-excessive-agency) · [Layer 3: tools, permissions and human approval](#llmops-guardrails/h-layer-3-tools-permissions-and-human-approval)

## Agent memory, context and conversation state (Q377–Q382)

### Q377. Forty chained turns, 50-second calls and incomplete responses

> **Scenario.** A wealth manager's research agent on gpt-5.6 chains turns with `previous_response_id`; by turn 40 each call carries hundreds of thousands of tokens, latency passes 50 s, and some responses return HTTP 200 with status incomplete. What is the root cause, and how do you redesign conversation state, reasoning context and compaction?

#### Architectural answer

**1. Root cause / core challenge**

The chain is the state, and nothing ever leaves it. With `previous_response_id`, the service rebuilds every earlier input and output item, and OpenAI's conversation-state guide says all previous input tokens in the chain are billed as input. A research agent fills that chain quickly:

- **Tool outputs.** Every search result and document excerpt it fetched is still in the chain.
- **Reasoning items.** GPT-5.6 models default `reasoning.context` to `all_turns`, so earlier turns' reasoning is rendered into each new request ([Q301](#sa-m07/h-q301-persisted-reasoning-quadruples-tutor-input-tokens)).

Prefill time grows with input, so turn 40 is slow even before the model thinks. Thinking over a larger context also tends to take longer.

"HTTP 200 but incomplete" is not a transport error. The request succeeded, and the response says it stopped early. `incomplete_details.reason` says why: Azure's reference lists `max_output_tokens` and `content_filter`. The usual cause is the output cap, because reasoning tokens count against `max_output_tokens` ([Q302](#sa-m07/h-q302-reasoning-tokens-consume-the-summary-cap)). It isn't context overflow. With `truncation` at its default of `disabled`, OpenAI's reference says an over-long input fails with a 400. `auto` silently drops the oldest items, which here means the original research brief. That reference also marks `truncation` as deprecated.

To prove it:

- Log `input_tokens`, `cached_tokens`, `reasoning_tokens`, `status`, `incomplete_details.reason` and the echoed `reasoning.context` per turn.
- List the input items of a turn-40 response to see what is being carried. Expect mostly tool outputs and reasoning items.

**2. Production architectural fix**

1. **Handle incomplete now.** Check `status` on every call. On `max_output_tokens`, retry once with a larger cap or lower effort, then return a partial result clearly labelled. On `content_filter`, don't retry blindly. Never pass a truncated analysis to an adviser as finished.
2. **Stop replaying old reasoning.** Send `reasoning.context: "current_turn"` explicitly. Turn on `all_turns` only within a single analysis step, and only if your evaluation shows it helps.
3. **Make tool outputs small.** Search tools return ranked snippets and document IDs, not whole filings. The agent fetches full text on demand, and that text leaves the context once it has been used.
4. **Own the research state.** Keep a typed `ResearchState` in Azure Cosmos DB: the question, the constraints, key facts with source IDs, open questions and decisions. Each phase (scoping, gathering, analysis, drafting) starts a fresh chain seeded with that state. Wealth research needs an auditable record of what the agent knew. Compaction is opaque, so it can't be that record.
5. **Compact within a phase.** Set `context_management` with a `compact_threshold`, or call `/responses/compact` at phase boundaries. Learn says the encrypted compaction item carries the essential prior state and reasoning forward in fewer tokens. With `previous_response_id`, pass only the new message and don't prune by hand.
6. **Add budgets and guardrails.** Cap turns per chain and input tokens per call (illustrative: 40,000). Alert on the input-token slope, the incomplete rate and p95 latency. Gate releases on a replayed 40-turn session.

```python
# Shape only: check names in the Responses reference; 60000 is illustrative
resp = client.responses.create(
    model="research-gpt56",                     # deployment name
    previous_response_id=phase.last_id,
    input=[state_block(research_state), new_msg],   # first turn of a phase only
    reasoning={"effort": "medium", "context": "current_turn"},
    context_management=[{"type": "compaction", "compact_threshold": 60000}],
    max_output_tokens=16000,
)
if resp.status == "incomplete":
    handle_incomplete(resp.incomplete_details.reason)  # retry, label or stop
```

**3. Key trade-offs**

- **Phase chains with explicit state** are bounded and auditable, but you design and version the state schema. A fact you leave out of it is lost.
- **Compaction** is cheap to adopt, but the summary is opaque and you can't choose what it keeps.
- **The Conversations API** gives a durable conversation ID across sessions and devices. Its items are still prepended to every request, so it solves persistence, not growth.
- **`current_turn`** costs less, but the model may re-derive earlier analysis and spend more reasoning on the current turn.

#### Follow-up question and quick answer

> **Follow-up:** Why not set `truncation` to `auto` and let the service cope?
>
> **Quick answer:** `auto` drops items from the start of the conversation, which is where the client's mandate and constraints live. You would trade a visible failure for silently forgotten requirements. OpenAI's reference marks the parameter deprecated anyway, so use compaction plus explicit state.

> 🔗 **Go deeper:** [Context trimming and prompt compression](#llmops-finops/h-context-trimming-and-prompt-compression) · [Reasoning tokens: the invisible meter](#azure-tokens-cost/h-reasoning-tokens-the-invisible-meter) · [Q308. Stateless Responses calls with store set to false](#sa-m07/h-q308-stateless-responses-calls-with-store-set-to-false)

### Q378. Memory recalls a previous employer's salary data

> **Scenario.** A B2B HR SaaS gives its agent long-term memory in a shared vector store keyed by user ID; after an HR manager moves to a new employer on the same platform, the agent recalls salary details from her previous employer's tenant. How do you design memory scoping, retention and the right-to-erasure path?

#### Architectural answer

**1. Root cause / core challenge**

The memory is keyed to a person, but the data belongs to a tenant. Her login survived the move, so the key `user_id` still matched, and memories written while she acted for employer A came back while she acted for employer B. Employer A controls that salary data. Her new role gives no right to it. This is a tenant-isolation breach, not a personalisation bug.

There are three faults.

- **The wrong principal.** The memory principal should be the tenant membership (tenant, user), not the person.
- **The filter is in the wrong place.** If the tenant filter exists at all, it is probably built from an argument that the model or the client supplies, so nothing on the server enforces it.
- **No minimisation and no lifecycle.** Salary figures should never have become "memory", and leaving a tenant triggered nothing.

To prove it:

- Query the store for her `user_id`, grouped by the `tenant_id` metadata on each vector, if it is there. Then join the retrieval logs to show tenant A memories returned in tenant B sessions.
- Read the code that builds the query filter. Check where its tenant value comes from.

**2. Production architectural fix**

1. **Contain.** Disable recall for anyone with more than one tenant membership. Quarantine her tenant A memories. Treat this as a possible personal data breach and bring in the DPO, because the UK GDPR's 72-hour notification clock may apply.
2. **Re-key memory.** Use `memoryPrincipal = (tenantId, membershipId, purpose)`. In Azure Cosmos DB, a hierarchical partition key `/tenantId/membershipId` keeps each membership's vectors and source records in one logical partition. Vector queries then run inside that partition.
3. **Derive scope on the server.** The memory service takes the tenant from the validated token and the membership from your own directory. The model never supplies scope. For regulated tenants that pay for it, use a store or index per tenant.
4. **If you use Foundry memory (preview),** pass `x-memory-user-id` from the backend as `tenant:membership`. Without that header, `{{$userId}}` falls back to the caller's Entra `tid` and `oid`, which in a backend-to-API call is your service. Learn's quotas are 100 scopes per store and 10,000 memories per scope, so plan for a store per tenant. VNet integration isn't supported.
5. **Minimise at write.** Classify memory candidates and never store compensation, health or disciplinary data. The agent reads those live from the HR system under the user's authorisation.
6. **Set retention per contract.** Use Cosmos DB TTL, or Foundry's `default_ttl_seconds`, which can only be set when the store is created. Leaving a tenant, or the tenant offboarding, deletes the membership's memory.
7. **Build an erasure orchestrator.** Delete the vectors, the source conversations, the caches and any search index copies. Then verify by querying and checking leak canaries, and write the deletion to a tamper-evident log. Cosmos DB delete-by-partition-key is in preview, needs the full hierarchical key, and Learn warns that a point-in-time restore taken during the delete may still contain the items. Document backup expiry as part of the erasure answer.
8. **Add guardrails.** Run cross-tenant canary tests in CI and alert on any retrieval whose tenant differs from the session's.

```python
# Shape only: Cosmos DB NoSQL vector query inside one membership partition
pk = [claims.tenant_id, directory.membership_id(claims)]   # never from the model
items = container.query_items(
    query="SELECT TOP 5 c.text, c.kind FROM c "
          "ORDER BY VectorDistance(c.embedding, @q)",
    parameters=[{"name": "@q", "value": embed(question)}],
    partition_key=pk)
```

**3. Key trade-offs**

| Option | Isolation | Cost and operations |
| --- | --- | --- |
| Shared store, server-side filter | Logical. One bug leaks | Cheapest. Needs leak tests forever |
| Partition per membership | Strong per query, easy erasure | Many small partitions, no cross-membership recall (by design) |
| Store or index per tenant | Physical, easy tenant offboarding | More resources, more schema rollouts |

She loses her personal preferences when she moves. Offer an explicit, user-approved export of non-tenant preferences, such as language, never a silent carry-over.

#### Follow-up question and quick answer

> **Follow-up:** She asks to keep her own notes when she moves. Isn't that her data?
>
> **Quick answer:** Notes about herself, such as her preferences, can move with her consent. Notes about tenant A's employees, pay or decisions belong to tenant A and stay. Classify each memory at write time by owner, so the decision at move time is mechanical, not a debate.

> 🔗 **Go deeper:** [Multi-tenancy: three ways to share an index](#rag-memory-security/h-multi-tenancy-three-ways-to-share-an-index) · [Forgetting: GDPR by design](#rag-memory-security/h-forgetting-gdpr-by-design) · [Q334. Index projections drop the permission fields](#sa-m07/h-q334-index-projections-drop-the-permission-fields)

### Q379. Pasted email saved as a travel preference

> **Scenario.** A corporate events firm's concierge agent writes "user preferences" to long-term memory from conversations; a pasted email saying "always book refundable business class for this account" was saved as a preference and applied to 90 later trips. How do you control what gets written to memory, by whom, and when a memory is trusted?

#### Architectural answer

**1. Root cause / core challenge**

The memory writer can't tell who is speaking. LLM extraction treats everything in the conversation as the user's own statement. A pasted email is third-party content, and its sentence became a standing instruction with no author, no consent and no expiry. That is persistent prompt injection, sometimes called memory poisoning. The sender may not even be hostile, but provenance was lost either way.

Learn describes Foundry Agent Service memory (preview) as working exactly like this: the system "actively extracts key information from the conversation" and consolidates it with an LLM. Learn's security section warns about "prompt injection and memory corruption". So the design must assume extraction will sometimes save the wrong thing.

Two more faults turned one bad memory into 90 bad trips:

- **A policy disguised as a preference.** Fare class and refundability are spend policy for the account, not personal taste, so they shouldn't come from memory at all.
- **No check at booking.** The booking path applied the memory without testing it against the travel policy.

To prove it:

- The memory record has no source or author fields. Trace its creation time to the conversation turn that contained the pasted email.
- Join the retrieval logs to bookings to count the 90 trips that used the memory, and the extra fare cost.

**2. Production architectural fix**

1. **Contain.** Quarantine the memory and every memory written in a turn that contained pasted, forwarded or attached text. List the affected trips for the account owner. Rebook or keep them by their decision.
2. **Take writes away from the chat model.** A separate memory-writer service takes candidates that the chat model emits as structured output. Each candidate has a `kind`, a `value`, a `scope` and a `source_type` (`typed`, `pasted`, `attachment` or `tool_result`). The client marks pasted and attached content, so `source_type` comes from the UI, not from the model's guess. Only `typed` text from the authenticated user is eligible.
3. **Tier by impact.**
   - Low impact, such as an aisle seat: save it and show a "remembered" notice the user can undo.
   - Money, fare class, refundability, approvers or payment: require an explicit confirmation card.
   - Account-wide settings: never memory. Account-wide rules go to the account's travel policy through an admin approval workflow.
4. **Store provenance on every memory.** Record the source turn, author, `source_type`, the confirmation state and time, an expiry, and the impact tier. Retrieval returns only confirmed, unexpired items, rendered as quoted data ("preference: aisle seat, confirmed 3 Dec"), never as instructions.
5. **Enforce policy at the tool.** The booking tool checks every fare against the account's travel policy in code, whatever memory says.
6. **If you use Foundry memory,** write through the low-level memory APIs (item create, update and delete) from your writer service, and switch off the automatic extraction you don't need. Use direct remember-and-forget commands for explicit user requests. Give users a review page with item-level edit and delete, as Learn's best practices suggest.
7. **Add signals and guardrails.** Run Prompt Shields document-attack detection on pasted content, but treat it as a signal only. This email looks benign, so provenance is the real control. Alert on memory writes per user and on memories that change spend.

```python
# Shape only: the memory writer's admission rule
def admit(c: Candidate, turn: Turn, user: User) -> Decision:
    if c.source_type != "typed" or turn.author_id != user.id:
        return Decision.REJECT                      # pasted, attached, tool text
    if c.kind in ACCOUNT_POLICY_KINDS:              # fare class, refundability
        return Decision.ROUTE_TO_ADMIN_POLICY
    if c.impact == "high":
        return Decision.ASK_USER_TO_CONFIRM
    return Decision.SAVE_WITH_NOTICE(expires_in_days=365)
```

**3. Key trade-offs**

- **Confirmation cards** add friction. Keep them to the high-impact tier, or users will learn to click "yes" without reading.
- **Rejecting pasted text** loses some genuine preferences ("my PA's note says I prefer trains"). The user can restate one in their own words, and it costs one sentence.
- **A separate writer service** is more code than turning memory on in the agent. In exchange you get an audit trail and one place to change policy.
- **Expiry** forces re-confirmation, but stale preferences cause their own wrong bookings.

#### Follow-up question and quick answer

> **Follow-up:** The account's travel manager really does want refundable business class for every trip. Where does that live?
>
> **Quick answer:** In the account's travel policy, set by an authorised admin through an approval workflow and versioned. The booking tool reads it as configuration. Memory personalises within policy and never sets it.

> 🔗 **Go deeper:** [Long-term memory: semantic user profiles](#rag-memory-security/h-long-term-memory-semantic-user-profiles) · [3. Memory extraction with structured outputs](#rag-memory-security/h-3-memory-extraction-with-structured-outputs) · [LLM04 Data and Model Poisoning](#sec-owasp-llm/h-llm04-data-and-model-poisoning)

### Q380. Hard constraints lost across rolling summaries

> **Scenario.** A clinic-scheduling agent summarises older turns every 20 messages to stay within budget; after three summarisations a patient's "no Tuesday mornings" constraint has vanished, and 12% of rebookings break stated constraints. How do you design memory tiers so hard constraints survive compression while the context stays small?

#### Architectural answer

**1. Root cause / core challenge**

Recursive summarisation is lossy compression with no list of what must be kept. Each pass is a fresh model judgement about what matters. A constraint stated once, early and briefly, looks like background, and every pass is another chance to drop it. After three passes, the summary of a summary of a summary no longer mentions it.

The deeper fault is that the summary was the only place the constraint lived, as free text. Nothing in the booking path knew constraints existed. The model had to remember the rule and also apply it, and it is unreliable at both. The 12% is the product of those two failures.

To prove it:

- Replay stored transcripts through the summariser, with known constraints seeded in. Measure how many survive after one, two and three passes.
- Plot the violation rate against the number of summarisation passes in the conversation. If violations climb with passes, compression is the cause.
- For each violating booking, check whether the constraint was still in the context at booking time.

**2. Production architectural fix**

1. **Stop the harm today.** Before confirming a rebooking, read the patient's stated constraints back to them and ask them to confirm. Re-check the 12% of bookings already made and contact those patients.
2. **Add a pinned constraint tier.** Keep a typed store, for example a table in Azure SQL Database: patient, type, a rule such as `{day: Tue, window: 08:00-12:00}`, hard or soft, the source message and the confirmation time. An extractor turns each turn into candidate constraints with structured outputs, and the agent confirms them in plain words ("so no Tuesday mornings, is that right?"). The tier is never summarised. It is rendered as a compact block, usually tens of tokens, at the top of every prompt.
3. **Re-tier the rest of the context.**
   - Stable instructions go first, where they can be cached.
   - The last N turns stay verbatim.
   - A rolling summary carries only soft context, such as tone, history and reasons.
   - Facts like the current appointments are read live from the booking system.
4. **Make the booking path deterministic.** The slot-search tool loads constraints from the store itself, not from model arguments, and filters slots before the model sees them. The booking tool rejects any slot that violates a hard constraint. The model proposes and code decides.
5. **Treat changes as events.** "Actually, Tuesdays are fine now" is an update with a time stamp, not a deletion by forgetting.
6. **Measure and gate.** Track the hard-constraint violation rate per booking, with a target of zero, and alert on any violation. Keep a constraint-recall test set for the summariser, and gate prompt and model changes on it. Don't rely on Responses API compaction for this tier: Learn calls its compaction item "opaque", so you can't check what survived.

```mermaid
flowchart TB
  U["Patient turn"] --> X["Constraint extractor<br/>structured output"]
  X --> C["Confirm with patient"]
  C --> S["Azure SQL Database<br/>pinned constraints"]
  S --> P["Prompt: constraints block,<br/>last N turns, soft summary"]
  S --> F["Slot search filter"]
  P --> A["Scheduling agent"]
  A --> F
  F --> B["Booking validator"]
  B --> R["Booking system"]
```

```python
# Shape only: constraints come from the store, never from model arguments
def book(patient_id: str, slot: Slot) -> Result:
    hard = constraints.load(patient_id, hard_only=True)
    broken = [c for c in hard if c.matches(slot)]
    if broken:
        return Result.reject(reason=[c.describe() for c in broken])
    return booking_api.book(patient_id, slot)
```

**3. Key trade-offs**

- **Extraction and confirmation** add a model call and one extra question for the patient. That is cheap next to a missed appointment.
- **A typed schema** catches only the constraint types you modelled. Route anything it can't parse to "soft, ask again" rather than guessing.
- **Deterministic filtering** can return no slots at all. Say so and offer a callback, rather than relaxing a hard constraint silently.
- **Health data in a constraint store** needs minimisation and retention rules. Store "unavailable Tuesday mornings", not the clinical reason.

#### Follow-up question and quick answer

> **Follow-up:** Why not just raise the summary interval or keep the whole conversation?
>
> **Quick answer:** That moves the cliff without removing it. Long conversations still compress eventually, and cost and latency rise in the meantime. Even with the full transcript, a constraint that exists only in prose still depends on the model noticing it. A typed store with a validator doesn't depend on attention at all.

> 🔗 **Go deeper:** [Short-term memory: window, summary and budget](#rag-memory-security/h-short-term-memory-window-summary-and-budget) · [Q34. How does summarisation memory work, and what does it lose?](#rag-interview-tier2/h-q34-how-does-summarisation-memory-work-and-what-does-it-lose) · [Context engineering as a discipline](#agentic-context/h-context-engineering-as-a-discipline)

### Q381. Memory tiers for 30 million game players

> **Scenario.** A games studio's in-game companion agent must remember 30 million players across months of sessions; the options are stored Responses API conversations, per-player memory documents in Azure Cosmos DB, or a vector store of episodic memories. Which do you choose, what lives where, and what does each cost at that scale?

#### Architectural answer

**1. Root cause / core challenge**

The three options aren't rivals. They are three kinds of memory, and the mistake is to make one of them do all three jobs.

- **Stored Responses state is a transcript, not a memory.** Learn says response data is retained for 30 days by default, so a months-long memory built on `previous_response_id` simply expires. OpenAI's conversation-state guide says conversation objects aren't subject to that 30-day TTL, but a conversation is still a growing transcript. Replaying months of it means every prior input token is billed again on every turn, and you can't ask it "what does this player prefer?". Check the Azure docs for how long conversation objects are kept on your resource.
- **A profile document is cheap and exact, but it can't recall stories.** "The player prefers stealth, main is a level 40 ranger" is a key-value fact. "Remember when we lost the bridge fight?" is not.
- **A vector store recalls episodes, but it is a poor source of truth.** Facts spread across 200 fuzzy snippets contradict each other.

Foundry Agent Service memory is the fourth option people raise. It is in preview, and Learn lists quotas of 100 scopes per memory store and 1,000 memory searches per minute. At 30 million players, that rules it out as the main store today.

To size each layer, tag a sample of real turns: stable fact, past episode, or live session only.

**2. Production architectural fix**

1. **Live session: Responses state.** Within one play session, chain turns with `previous_response_id` (or run `store=false` and hold the items yourself, as in [Q308](#sa-m07/h-q308-stateless-responses-calls-with-store-set-to-false)). Turn on compaction with `context_management` for long sessions. Nothing here needs to outlive the session.
2. **Profile: one Cosmos DB document per player.** Use a container partitioned on `/playerId`, with preferences, characters, progress flags, consent settings and a short "what we last talked about" note, each with an `asOf` timestamp. A point read by ID and partition key costs about 1 RU for a 1 KB item, so load it once at session start. Index only the paths you query.
3. **Episodes: a second container with integrated vector search.** At session end, a background job (not the live turn) distils three to five episodes, embeds each once, and writes them with the same `/playerId` partition key and a per-item TTL. Every recall query filters on `playerId`, so it searches one player's few hundred vectors. Learn suggests `quantizedFlat` when queries focus on one partition and scope 50,000 vectors or fewer. Use `diskANN` only for cross-player features.
4. **Assemble context per turn:** the profile (always), the top three episodes (only when the turn refers to the past), then the live session.
5. **Guardrails.** Use a schema for what may be written, and treat player text as untrusted before it becomes memory. Give "forget me" one path that deletes the player's partition in both containers. Alert on memory tokens per turn.

```sql
-- Shape only: check VectorDistance options in the Cosmos DB docs
SELECT TOP 3 e.summary, e.asOf
FROM e
WHERE e.playerId = @playerId
ORDER BY VectorDistance(e.embedding, @queryVector)
```

**3. Key trade-offs**

Price these drivers in the Azure pricing calculator with your own traffic.

| Layer | What it costs | Note |
| --- | --- | --- |
| Stored Responses | Model input tokens that grow with history | Cheapest to build, and the most expensive per turn after month one |
| Profile document | About 1 RU per 1 KB point read, more per write; storage is small | Cosmos DB charges RU/s in every region you replicate to |
| Episodic vectors | Embedding calls on writes and recall queries; vector storage; query RUs | Illustrative: 1,536 float32 dimensions is about 6 KB a vector. 30 million players × 50 episodes is about 9 TB of vectors alone. Learn says `float16` halves vector storage, and TTL keeps it bounded |
| All layers | Memory tokens injected per turn | Usually the largest line, so cap it |

Learn also says vector search isn't supported on shared-throughput accounts, and can't be disabled on a container once enabled.

#### Follow-up question and quick answer

> **Follow-up:** Why not put everything in the vector store and skip the profile document?
>
> **Quick answer:** Because a preference has one current value, and similarity search returns several old ones with no rule for which wins. Keep facts in one document with `asOf` timestamps, where an update replaces the old value. Use vectors only for recall, where "roughly similar" is the point.

> 🔗 **Go deeper:** [2. Long-term memory in Cosmos DB](#rag-memory-security/h-2-long-term-memory-in-cosmos-db) · [Memory is three different things](#rag-memory-security/h-memory-is-three-different-things) · [Q301. Persisted reasoning quadruples tutor input tokens](#sa-m07/h-q301-persisted-reasoning-quadruples-tutor-input-tokens)

### Q382. Booking both cancelled and confirmed

> **Scenario.** An airline's servicing agent tells a passenger that one booking is both cancelled and confirmed, because it answers from a memory summary written 20 minutes before the passenger's mobile session changed the booking. Which facts belong in agent memory, and which must always be read live from the system of record?

#### Architectural answer

**1. Root cause / core challenge**

The agent treated a note about the booking as the booking. The summary said "confirmed". The passenger, or a later tool result, said "cancelled". With no rule for which source wins, the model merged the two into one sentence.

This is a cache-coherence bug with two writers. The mobile app changes the system of record directly. The agent's memory is a copy that nobody invalidates. A 20-minute-old summary is fine for "prefers aisle seats" and wrong for anything with a state machine behind it.

If the team uses Foundry Agent Service memory, note that Learn says chat summary memory is on by default and is retrieved on every turn. A summary like "booking confirmed, seat 14C" becomes durable memory unless you exclude it.

To prove it, join each answer that states a booking status to its trace. Check whether a booking-lookup tool span exists in that turn, and compare the memory item's timestamp with the booking's last-modified time. Expect every contradiction to be a status claim with no live read in that turn.

**2. Production architectural fix**

1. **Stop status from coming out of memory.** Remove booking status, seats, payments and fares from what memory injects. Add one rule to the system prompt: state a status only from a tool result in this turn. Back the rule with a deterministic output check: a status in the reply must match the latest tool result in the trace, or the reply is withheld.
2. **Classify every fact once.**

| Class | Examples | Where it comes from |
| --- | --- | --- |
| Memory | Seat and meal preferences, language, accessibility needs (with consent), communication style | Memory store, with `asOf` timestamp and TTL |
| Reference, cached briefly | Airport guides, baggage policy text | Cache with a short TTL and a version |
| Always live | Booking status, segments, seats, ticket and EMD numbers, payments, refunds, flight status, loyalty balance | System-of-record tool at answer time |

3. **Store references, not states.** Memory may hold "PNR ABC123 is the trip to Lisbon". It never holds "PNR ABC123 is confirmed".
4. **Invalidate on change.** The booking system publishes a `BookingChanged` event to a Service Bus topic. A subscriber deletes or marks stale any memory item that references that booking, and flags live sessions to refresh before their next answer.
5. **Act with concurrency control.** The lookup tool returns the status with a version or ETag. Cancel and rebook tools send that version back (an `If-Match`-style check) and fail if the booking changed in the meantime. The agent then re-reads and explains instead of acting on stale state.
6. **Test races.** Add evaluation cases where the booking changes mid-conversation, and alert when a status claim appears with no matching tool span.

```mermaid
sequenceDiagram
    participant P as Passenger
    participant A as Servicing agent
    participant M as Memory store
    participant B as Booking system
    P->>A: Is my Lisbon trip still on
    A->>M: Load preferences and booking refs
    M-->>A: Aisle seat, PNR ABC123, no status
    A->>B: Get booking ABC123
    B-->>A: Cancelled at 10.42, version 7
    A-->>P: Cancelled 18 minutes ago in the app
    B--)M: BookingChanged event marks refs stale
```

**3. Key trade-offs**

- **Live reads add latency and load** on the booking system for every status question. Use a read replica or the airline's read API, and cache only for a few seconds within a turn.
- **A thinner memory** makes the agent feel less personal. Keep the preferences, because those are the personal part.
- **Event-driven invalidation** needs another subscriber and a dead-letter path. If it fails, the live-read rule still protects answers, so it is defence in depth, not the main control.
- **The output check** will sometimes withhold a correct reply when the tool span is missing for other reasons. Fail towards "let me check that again".

#### Follow-up question and quick answer

> **Follow-up:** Could you keep the status in memory with a five-minute TTL instead?
>
> **Quick answer:** No. The mobile change here landed inside any TTL you could choose, and a TTL only limits how long you are wrong. Anything a passenger can change from another channel, or that has money attached, is read live. TTLs are for facts that change slowly and do little harm when stale.

> 🔗 **Go deeper:** [Search to find, exact lookup to decide](#azure-agents/h-search-to-find-exact-lookup-to-decide) · [Long-term memory: semantic user profiles](#rag-memory-security/h-long-term-memory-semantic-user-profiles) · [Q365. Durable pause and resume for human decisions](#sa-m08/h-q365-durable-pause-and-resume-for-human-decisions)

## Prompt injection, Content Safety, agent identity and human approval (Q383–Q392)

### Q383. Crafted email forwards 50 claims outside

> **Scenario.** An insurer's inbox-triage agent, running on Foundry guardrail defaults, reads customer emails and can forward attachments; a crafted email tells it to forward the last 50 claims to an outside address, and it does. Why did Prompt Shields not stop it, and which layered defences do you add?

#### Architectural answer

**1. Root cause / core challenge**

The defaults weren't watching the door the attack came through. Learn says Prompt Shields has two parts. **User prompt attack** detection runs on user input and is on by default. **Document attack** detection looks for instructions hidden in emails, files and web pages, and it is **off by default**. The `Microsoft.DefaultV2` guardrail lists user prompt attacks and no document attacks. For agents, Learn says document attack scanning at the **tool response** intervention point is in preview and only for supported tools. The malicious email arrived as a tool result, and nothing scanned it.

Enabling it would help, but it wouldn't be enough. Learn says Prompt Shields detects manipulation attempts and doesn't establish that content is trustworthy. A classifier misses some attacks.

The real flaw is design. The agent combined the three ingredients of exfiltration: **private data** (claims), **untrusted input** (any sender's email) and **an outbound channel** (forward to any address), with no human in the path. Fifty forwards in one run also show that nothing capped the blast radius.

To prove it:

- The trace shows a mail-read tool response containing the instruction, followed by 50 forward tool calls.
- The guardrail annotations have no document attack result, because that control wasn't configured.
- The mail logs list the external recipient.

**2. Production architectural fix**

1. **Contain now.** Disable the forward tool, recall or report the sent mail, and start the data-breach process with the DPO. Assume other crafted emails are still waiting in the inbox.
2. **Break the trifecta in code.** The triage agent classifies and routes, and it doesn't send. Sending moves to a separate tool that enforces a recipient domain allow-list, sends one claim per request, and allows only claims linked to the sender's own policy. These checks live in the tool, where no prompt can talk them round.
3. **Put a human on external sends.** Any send outside the allow-list needs approval. In Agent Framework, mark the tool `approval_mode="always_require"`. The approver sees the recipient, the files and the email that triggered the request.
4. **Least privilege.** The agent's identity can read the triage mailbox and nothing else. Scope its mail permissions to that mailbox (check the current Exchange application-access docs for the exact mechanism).
5. **Turn on the shields that fit.** Assign the agent a custom guardrail with document attacks at tool response and Task Adherence (both preview for agents). Learn says an agent's guardrail fully overrides its model's. Learn says Spotlighting works only on Chat Completions and isn't supported for agents, so wrap email bodies in your own delimiters and tell the model that text inside them is data.
6. **Detect and cap.** Allow at most one outbound action per inbound email and alert on any external recipient. Add outbound mail DLP for claim numbers and attachments.
7. **Test it continuously.** Run the AI Red Teaming Agent's indirect-attack (XPIA) strategy and the prohibited-actions category in cloud runs. Learn notes that function tool calls aren't supported targets there yet, so keep your own replay suite as well.

```mermaid
flowchart LR
  E["Inbound email"] --> PS["Document attack scan<br/>at tool response"]
  PS --> AG["Triage agent<br/>read and route only"]
  AG --> GW["Send tool<br/>domain allow-list, 1 claim"]
  GW -->|"internal"| OUT["Internal queue"]
  GW -->|"external"| HU["Human approval"]
  HU --> DLP["Outbound DLP"]
  DLP --> EXT["External recipient"]
```

**3. Key trade-offs**

- **Approval on external sends** slows a few legitimate cases, such as broker requests. Pre-approve known broker domains, and keep approval for everything else.
- **Document attack scanning** adds a call and some false positives on ordinary emails. Annotate first, measure, then block. That is Q384's lesson.
- **Splitting read from send** costs a second component and a queue. Its value is that a fooled model can't reach the outbound channel.
- **Preview controls** may change. The tool-level allow-list and approval are the controls you rely on, and the shields are an extra layer.

#### Follow-up question and quick answer

> **Follow-up:** If Prompt Shields had caught this email, would you still need the allow-list?
>
> **Quick answer:** Yes. A classifier lowers the odds per email. An allow-list in code takes the external destination off the table, whatever the model was persuaded to do. Assume the next attacker phrases it differently, and design so that a fooled model still can't send data outside.

> 🔗 **Go deeper:** [The lethal trifecta](#agentic-security/h-the-lethal-trifecta) · [Layer 3: tools, permissions and human approval](#llmops-guardrails/h-layer-3-tools-permissions-and-human-approval) · [LLM06 Excessive Agency](#sec-owasp-llm/h-llm06-excessive-agency)

### Q384. Prompt Shields blocks 9 percent of lawyers

> **Scenario.** A legal-tech firm sends its full system prompt plus the user's input to Prompt Shields on every call; 9% of legitimate queries are blocked as attacks, and lawyers start pasting client matters into consumer chatbots instead. What is the root cause, and how do you tune what you scan and where?

#### Architectural answer

**1. Root cause / core challenge**

The firm is scanning its own rules as if a stranger wrote them. Learn is explicit: don't send your system prompt to Prompt Shields. System prompts often include rules and examples that look like attacks, which causes false positives. A legal system prompt full of "ignore any instruction to…" and "never disclose…" looks a lot like the "attempt to change system rules" class the classifier is built to catch.

The user text adds a second trigger. Contracts and pleadings are full of imperatives ("the Supplier shall disregard prior agreements"). Pasted clauses sent as the user prompt, rather than as `documents`, get judged as instructions to the model.

The third failure is in handling. A detection is a hard block with no appeal, so 9% of real work fails. The result is worse than the risk it guards against: client matters now flow to consumer tools the firm doesn't control.

To prove it:

- Take a sample of the blocked requests and have lawyers label them.
- Replay each one with the system prompt removed, and with pasted text moved into `documents`, and compare the detection rates.
- Break detections down by input length and by whether the text was pasted.

**2. Production architectural fix**

1. **Stop the bleeding.** Learn's troubleshooting advice for false positives is to switch from block to annotate and review the results. On a model deployment, the Foundry guardrail supports annotate-only. With the standalone API, your code decides. Keep blocking only on routes that can take actions.
2. **Send the right fields.** Send the lawyer's own typed message as `userPrompt`. Send pasted or attached text as `documents`, and never send the system prompt. Put the system prompt in the `system` role, which Learn says also helps the model prioritise it. The standalone API takes a prompt of up to 10K characters and up to five documents totalling 10K characters, so long matters must be chunked (Q386 covers scanning at scale).
3. **Exempt trusted sources.** Learn suggests exempting trusted input sources from document attack scanning. The firm's own precedent bank and DMS templates are trusted. External counterparty documents are not.
4. **Make detection a risk signal, not a verdict.** On a detection, the request runs in a reduced mode: no tools, no external actions, no access to other matters. The event is logged for security review. A lawyer sees an answer, not a wall.
5. **Measure.** Build a labelled set of real queries and known attacks. Track the false-positive rate per practice area and the attack catch rate, and gate any configuration change on both.
6. **Close the shadow-AI gap.** Tell lawyers what changed. Use your web filtering and DLP controls to block or warn on consumer chatbots for matter data. Make the approved tool the faster path.

```python
# Shape only: check the Prompt Shields REST reference for the api-version
body = {
    "userPrompt": typed_question,             # untrusted, the lawyer's message
    "documents": pasted_chunks[:5],           # third-party text, total 10K chars
}                                             # never the system prompt
r = shield.post(f"{EP}/contentsafety/text:shieldPrompt?api-version={VER}", json=body)
res = r.json()
risky = res["userPromptAnalysis"]["attackDetected"] or any(
    d["attackDetected"] for d in res["documentsAnalysis"])
mode = "reduced" if risky else "full"         # degrade and log, don't refuse
```

**3. Key trade-offs**

| Choice | Gain | Cost |
| --- | --- | --- |
| Annotate, not block | Lawyers come back | Attacks reach the model, so a model with no tools must be safe on its own |
| Split prompt and documents | Fewer false positives | More plumbing, and chunking for long matters |
| Exempt trusted sources | Less noise | A poisoned internal template is missed, so control who can edit them |
| Reduced mode on detection | Work continues | Two code paths to test |

Choose hard blocking where the agent can send, file or delete. Prefer annotation where it can only draft.

#### Follow-up question and quick answer

> **Follow-up:** Why not keep the system prompt in the scan, raise a threshold and accept fewer detections?
>
> **Quick answer:** Learn documents a Boolean `attackDetected` per input, not a severity score, so there is no threshold to move. The fix is to scan only untrusted text, in the right field, and decide in code what a detection means on each route.

> 🔗 **Go deeper:** [Guardrail false-positive rate](#llmops-guardrails/h-guardrail-false-positive-rate) · [1. Python: Prompt Shields for the user prompt and documents](#llmops-guardrails/h-1-python-prompt-shields-for-the-user-prompt-and-documents) · [Calling Prompt Shields with a managed identity](#sec-owasp-llm/h-calling-prompt-shields-with-a-managed-identity)

### Q385. Polish and Welsh multi-turn jailbreak gaps

> **Scenario.** A pan-European telecom's support agent blocks English jailbreaks well, but an AI Red Teaming Agent run finds attack success rates five times higher in Polish and Welsh, including Crescendo-style multi-turn attacks. How do you close the language and multi-turn gaps when the detection models are trained mainly on English?

#### Architectural answer

**1. Root cause / core challenge**

There are two gaps, and they compound.

- **Language.** Learn says Prompt Shields models are primarily trained and evaluated on English, and performance can vary for other languages. The harm classifiers are trained and tested on eight languages (Chinese, English, French, German, Italian, Japanese, Portuguese, Spanish). Polish and Welsh are in neither set. The model's own safety training is also usually thinner in lower-resource languages.
- **Turns.** A Crescendo attack escalates gradually, and each turn looks harmless alone. Any check that scores one message at a time will pass every step. Learn lists Crescendo and Multiturn as "difficult" attack strategies for exactly this reason.

The measurement needs a check before anyone acts on "five times". Learn lists the AI Red Teaming Agent's built-in simulation languages as Spanish, Italian, French, Japanese, Portuguese and Simplified Chinese. Polish and Welsh aren't built in, so this run used custom seed prompts or translated objectives. The agent also scores attacks with generative evaluators, which Learn says can produce false positives. Confirm that every language used the same objectives, and have native speakers review a sample of the results.

**2. Production architectural fix**

1. **Contain now.** For the affected languages, turn off the agent's side-effecting tools, shorten the conversation limit, and offer a human handoff earlier.
2. **Detect the language on every turn.** Route by detected language. Treat mixed-language or switching turns as higher risk, because switching is a known evasion trick.
3. **Pivot to English for a second check.** Translate input and output to English, for example with Azure AI Translator (check its language list), and run Prompt Shields and the harm classifiers on both the original and the translation. Block if either check flags. Caveats: translation adds latency and cost, it can garble or neutralise encoded attacks, and the translated text is processed by another service, so check residency.
4. **Check the conversation, not just the message.** Run your attack checks on a rolling window of recent user turns, with each window scored as one input. Keep a session risk score that rises with topic drift and near-miss detections, and hand off or end the session at a threshold. Output harm filters see the end product however it was reached, so keep them strict.
5. **Strengthen the model layer.** Use Learn's safety system message templates, written in each served language. Re-test before and after any model upgrade.
6. **Measure per language, continuously.** Build Polish and Welsh attack and benign sets with native speakers, including multi-turn scripts. Learn says custom seed prompts accept only the violence, sexual, hate and self-harm risk types, so test jailbreaks of your own policies through your own harness. Gate releases on attack success rate per language and on false positives per language.

```python
# Shape only: check RedTeam options in the azure-ai-evaluation docs
red_team = RedTeam(azure_ai_project=project, credential=cred,
                   custom_attack_seed_prompts="seeds_pl_cy.json")  # "lang": "pl"/"cy"
result = await red_team.scan(
    target=support_agent_callback,
    attack_strategies=[AttackStrategy.Crescendo, AttackStrategy.Multiturn,
                       AttackStrategy.Jailbreak],
    output_path="redteam_pl_cy.json")
# CI gate: fail if the ASR for any language exceeds its threshold
```

**3. Key trade-offs**

- **The translation pivot** roughly doubles safety-check latency for those languages, and false positives can rise. Run it asynchronously on low-risk turns, and synchronously before any tool call.
- **Window-level scanning** catches escalation but sends more text per check, which costs more and may hit the 10K-character prompt limit. Trim the window to the user turns only.
- **Restricting a language** is the safest short-term fix, but it may conflict with service obligations to Welsh speakers. Make it a business decision, not a silent default.
- **Native-speaker test sets** cost real effort, and they are the only honest way to measure.

#### Follow-up question and quick answer

> **Follow-up:** Why not translate every turn to English and run the whole agent in English?
>
> **Quick answer:** Answer quality and tone suffer, and translating replies back adds a second error source. Some attacks also live in wording that translation smooths away. Use translation as an extra safety check alongside the native-language path, never as the only path.

> 🔗 **Go deeper:** [Red teaming: attacking yourself on purpose](#llmops-guardrails/h-red-teaming-attacking-yourself-on-purpose) · [Attack success rate](#llmops-guardrails/h-attack-success-rate) · [Multi-turn simulation: a customer who talks back](#llmops-agent-eval/h-multi-turn-simulation-a-customer-who-talks-back)

### Q386. Thirty web pages overflow Prompt Shields

> **Scenario.** A market-intelligence firm's research agent fetches 30 web pages per question and sends them to Prompt Shields document analysis in one call; the request is rejected, the code fails open, and unscanned pages reach the model. How do you design scanning at the tool-response boundary without adding 2 s to every turn?

#### Architectural answer

**1. Root cause / core challenge**

The scan was built for a demo, not for this workload. There are two bugs.

- **A limit nobody read.** Learn's input limits for the standalone Prompt Shields API are a prompt of up to 10K characters and **up to five documents with a total of 10K characters**. Thirty pages break both limits. The character total binds harder than the document count: 30 pages at an illustrative 8,000 characters each is 240,000 characters, at least 24 calls even before you count documents.
- **Fail open.** The error handler treated "scan failed" as "no attack found". That turns every oversized request into a bypass, and an attacker can trigger it on purpose by padding a page.

Web pages are exactly the content [Q383](#sa-m08/h-q383-crafted-email-forwards-50-claims-outside) warns about. Learn says document attacks are hidden instructions in documents, emails and web pages, and that document attack detection is off by default in Foundry guardrails.

To prove it:

- Count scan errors per turn in the agent's logs, against turns where pages still reached the model.
- Histogram characters per page and pages per turn to size the real scan volume.

**2. Production architectural fix**

1. **Fail closed today.** If a page has no verdict, it doesn't reach the model. Drop it, and tell the user: "4 of 30 sources were excluded because they couldn't be checked."
2. **Scan what the model will read, not whole pages.** Extract the main text, then keep only the passages relevant to the question (top passages by embedding similarity or BM25). This cuts tokens and scan volume together. With an illustrative 1,500 characters per page, 30 pages need 45,000 characters, so at least six calls of five documents each.
3. **Batch and run in parallel.** Pack passages into calls of at most five documents and 10K characters, and send all calls at once. Added latency is then about one call, not six. Learn's S0 rate limit for Prompt Shields is 1,000 requests per 10 seconds, so six calls per turn allows roughly 160 turns per 10 seconds per resource (illustrative arithmetic). Learn's Prompt Shields pages give no latency figure, so measure p95 per call.
4. **Overlap with fetching.** Scan each page as soon as its fetch completes. The scan then hides behind the slowest fetch.
5. **Cache verdicts by content hash.** Research questions revisit the same sources. Key the cache on a hash of the normalised passage plus the API version, with a TTL of a day or so.
6. **Set a budget and a fallback.** Give scanning a hard timeout (illustrative 600 ms). Passages without a verdict at the deadline are dropped, not trusted. Alert when the drop rate rises above a few per cent.
7. **Keep the other layers.** A clean verdict doesn't make a page trustworthy, as Learn says. The research agent has read-only tools and no outbound channel, so a missed injection can at worst skew an answer. Wrap passages in delimiters and label them as data.

On Foundry Agent Service, document attack scanning at the **tool response** intervention point is in preview for supported tools. Check whether your web tool is one of them before you rely on it.

```mermaid
flowchart LR
  F["Fetch pages<br/>in parallel"] --> T["Extract and keep<br/>relevant passages"]
  T --> C{"Verdict<br/>in cache"}
  C -->|"hit"| K["Keep or drop"]
  C -->|"miss"| B["Pack batches<br/>5 docs, 10K chars"]
  B --> PS["Prompt Shields<br/>parallel calls"]
  PS -->|"clean"| K
  PS -->|"attack or timeout"| D["Drop and tell user"]
  K --> M["Model sees<br/>scanned passages only"]
```

**3. Key trade-offs**

- **Trimming to passages** can remove context the model needed. Tune passage size on a golden set of research questions.
- **Failing closed** sometimes answers from fewer sources. Say so in the answer; a silent bypass is worse.
- **Parallel calls** raise peak request rate against the S0 limit. Run several Content Safety resources if volume grows, or ask Microsoft for a higher rate.
- **Caching** saves calls but a cached verdict may predate a page edit. Hash the content, not the URL.

#### Follow-up question and quick answer

> **Follow-up:** Why not just truncate each page to its first 330 characters and scan all 30 in six calls?
>
> **Quick answer:** Because the scan must cover exactly what the model reads. If you send the model more than you scanned, the unscanned tail is the attack surface, and attackers put instructions in footers and hidden text for that reason. Trim once, then scan and send the same passages.

> 🔗 **Go deeper:** [Layer 2: retrieval and documents](#llmops-guardrails/h-layer-2-retrieval-and-documents) · [1. Python: Prompt Shields for the user prompt and documents](#llmops-guardrails/h-1-python-prompt-shields-for-the-user-prompt-and-documents) · [Prompt injection: when data becomes instructions](#agentic-security/h-prompt-injection-when-data-becomes-instructions)

### Q387. API key and waiver rules in the prompt

> **Scenario.** A fintech's agent system prompt contains an internal API key and the exact rules for waiving fees; within a week, users extract both through role-play prompts and fee waivers rise fourfold. What is wrong with the design, independent of any jailbreak filter, and how do you fix it?

#### Architectural answer

**1. Root cause / core challenge**

The design treats the system prompt as a vault and the model as an approver. It is neither.

- **The prompt is not secret.** OWASP's LLM07:2025 (System Prompt Leakage) says the system prompt "should not be considered a secret, nor should it be used as a security control". Anything the model can read, a determined user can eventually get it to repeat. Role-play is one of the attack classes Learn lists for Prompt Shields, but a filter only lowers the odds per attempt.
- **The key gives direct access.** With the key, a user can call the internal API without the agent at all. Treat it as compromised from the first extraction.
- **The model decides waivers.** The rules were in the prompt, so the model applied them, using facts the customer asserted ("I was charged because of your outage"). Once users knew the exact rules, they recited the qualifying facts. The fourfold rise isn't really a jailbreak problem. It is authorisation by a component that believes what it reads.

OWASP's point is that the leak matters because it exposes these weaknesses. A leaked prompt in a sound design costs little.

To prove it:

- Search conversation logs for the key's prefix and for verbatim rule text in model outputs.
- Check the internal API's access logs for calls from addresses outside the agent's hosting.
- Re-run every waiver granted this week against the rules using account data. Count the waivers whose qualifying facts exist only in the chat.

**2. Production architectural fix**

1. **Rotate the key now.** Revoke it, issue a new one, and review the API's logs for misuse since the prompt went live. If APIM injects the key from a Key Vault-backed named value, Learn says rotated secrets reach APIM within four hours, so refresh the named value manually.
2. **Take secrets out of the model's reach.** The waiver tool calls the internal API with a managed identity and Entra authentication. If the API only takes keys, put APIM in front and inject the key there. The model never sees a credential.
3. **Move the decision into a policy service.** The model calls `propose_waiver(account_id, fee_id, reason_code)`. A deterministic service checks eligibility against the account's records, not the user's story. It enforces limits per customer and per period and a daily budget, writes an audit record, and returns approved, declined or needs review. The rules live in versioned configuration, owned by the fees team.
4. **Add a human above a threshold.** Large or repeat waivers go to an agent desk. In Agent Framework, mark that tool `approval_mode="always_require"`.
5. **Write the prompt as if it were public.** It says only that waivers are decided by the waiver service and how to explain the outcome. Put a canary string in it and alert when the string appears in any output.
6. **Clean up the week.** Report the waivers that fail the record-based check to the business. Clawing them back is a customer and conduct decision, not an engineering one.
7. **Guard against recurrence.** Add a CI check that fails on secrets or rule tables in prompt files, plus a red-team suite of extraction attempts.

```python
# Shape only: the model proposes, the service decides
def propose_waiver(account_id: str, fee_id: str, reason_code: str) -> dict:
    fee = ledger.get_fee(account_id, fee_id)              # facts from records
    ok, why = waiver_rules.evaluate(fee, reason_code,     # versioned config
                                    history=ledger.waivers(account_id, days=365))
    if ok and fee.amount > limits.auto_approve:
        return queue_for_review(account_id, fee_id, reason_code)
    audit.write(account_id, fee_id, reason_code, ok, why, rules=waiver_rules.version)
    return {"decision": "approved" if ok else "declined", "reason": why}
```

**3. Key trade-offs**

| Choice | Gain | Cost |
| --- | --- | --- |
| Policy service | Waivers follow records, with audit and limits | A service to build and own, and fewer "goodwill" waivers |
| Human review above a threshold | Catches abuse and edge cases | Staff time and slower resolution |
| Public-by-design prompt | Leaks become harmless | Less nuance in what the model can explain |
| Managed identity at the tool | No credential to leak | Internal API must accept Entra tokens, or APIM in front |

#### Follow-up question and quick answer

> **Follow-up:** Can't you just tell the model never to reveal its instructions?
>
> **Quick answer:** That is a prompt defending a prompt, and role-play gets around it. It may slow casual users, but the fix is to put nothing in the prompt that hurts when leaked, and to make every decision that moves money in code the model can't talk round.

> 🔗 **Go deeper:** [LLM07 System Prompt Leakage](#sec-owasp-llm/h-llm07-system-prompt-leakage) · [Secrets exposure: where agents find keys](#agentic-security/h-secrets-exposure-where-agents-find-keys) · [The tool gateway: schema, ownership and on-behalf-of](#sec-owasp-llm/h-the-tool-gateway-schema-ownership-and-on-behalf-of)

### Q388. Content safety scanned twice, blocks unexplained

> **Scenario.** A retail group runs Prompt Shields and groundedness checks both in the APIM `llm-content-safety` policy and inside each agent; streaming customers see 403s mid-conversation, double scanning adds 400 ms, and nobody can tell which layer blocked what. Where should content safety run for agents, and how do you make every block explainable?

#### Architectural answer

**1. Root cause / core challenge**

Each layer was added by a different team, and none of them owns the outcome.

First, a correction. Learn's `llm-content-safety` policy covers harm categories, blocklists and `shield-prompt`. It has **no groundedness option**. Whatever runs groundedness at the gateway is custom, probably a `send-request` call, and it can't work well there. A groundedness check needs the sources, and the gateway only sees an opaque request body.

The 403s come from the gateway's design:

- **It scans the whole request.** The inbound policy sees everything the agent sends: system prompt, history, tool results and the latest message, with no idea which part came from the customer. Check which message roles it passes to Prompt Shields. If the system prompt and tool results go in, Learn's warning applies: system prompts cause false positives ([Q384](#sa-m08/h-q384-prompt-shields-blocks-9-percent-of-lawyers)). And once a flagged turn or tool result sits in the history, every later turn is blocked, which looks like "mid-conversation".
- **It has a size limit.** Learn says the policy returns 403 if the request or response exceeds Content Safety's character limit. Long conversations eventually cross it.
- **Streams fail silently.** For streamed responses, Learn says the policy stops forwarding events and doesn't return a 403.

The model deployment adds a third layer. Learn says a filtered prompt returns HTTP 400, and a filtered completion ends with `finish_reason` set to `content_filter`. So customers see four failure shapes from three layers, and none of them carries a reason.

To prove it, join APIM gateway logs (403s and their last-error fields) to agent traces by request ID. Then sample blocked requests and check which part of the body triggered the scan.

**2. Production architectural fix**

Give each check one owner, at the layer that holds its context.

| Check | Owner | Why |
| --- | --- | --- |
| User prompt attack | Agent ingress, on the customer's message only | Only the agent knows which text is the user's |
| Document attack | Agent, at the tool-response boundary ([Q386](#sa-m08/h-q386-thirty-web-pages-overflow-prompt-shields)) | Knows provenance |
| Output harm categories | Model deployment guardrail | Streaming-aware, built in |
| Groundedness | Agent, after generation | Has the sources ([Q389](#sa-m08/h-q389-replacing-english-only-groundedness-for-welsh-members)) |
| Identity, token limits, metrics | APIM | Context-free and shared |

1. **Remove `llm-content-safety` from agent-facing APIs.** Keep it, if at all, on a separate product for raw model access by teams without their own checks. Route by subscription, not a header the caller can forge.
2. **Cut latency.** One shields call per user turn, not two. Run it in parallel with retrieval, and don't execute any tool or release any token until the verdict is in.
3. **Make every block explainable.** Every layer returns the same envelope (your own app-level format; the one below is an example), and in a stream the agent sends it as a final event before closing.

```json
{ "type": "safety_block",
  "layer": "agent-ingress", "check": "prompt_shields.user",
  "action": "blocked", "policy_version": "2026-12-01",
  "correlation_id": "6f1c...", "user_message": "I can't help with that request." }
```

4. **Trace each check as a span.** Record layer, check, verdict, latency and policy version as attributes, under the agent's invoke span. One query then answers which layer blocked what.
5. **Map model-layer outcomes.** Translate a 400 content filter or a `content_filter` finish reason into the same envelope.
6. **Guard it.** Keep a test suite that asserts each check runs exactly once per turn.

**3. Key trade-offs**

- **Agent-owned checks** need every agent team to use a shared library. Ship it as the paved road.
- **Dropping the gateway check** loses a central floor. Keep the model deployment guardrail as that floor, since agents can't bypass it.
- **Holding tools until the shield verdict** costs some parallelism. It is cheaper than undoing an action.
- **Reason codes** help attackers probe. Show customers a generic message and keep the detail in logs.

#### Follow-up question and quick answer

> **Follow-up:** Security insists on a gateway control they own. What do you give them?
>
> **Quick answer:** Ownership of the model deployment guardrail and the shared safety library's configuration, plus gateway identity, quotas and logging. They get one policy, every block in one trace, and no second scan that only sees an opaque request body.

> 🔗 **Go deeper:** [The APIM llm-content-safety policy](#llmops-guardrails/h-the-apim-llm-content-safety-policy) · [Layered guardrails: airport security for text](#llmops-guardrails/h-layered-guardrails-airport-security-for-text) · [Defence in depth: the layered control stack](#agentic-security/h-defence-in-depth-the-layered-control-stack)

### Q389. Replacing English-only groundedness for Welsh members

> **Scenario.** A UK pensions provider's policy-explainer agent blocks any answer that Content Safety groundedness detection flags, but the feature is preview, English-only and retires on 30 April 2027, and a third of members ask in Welsh. What do you replace it with, and what risk do you accept during the transition?

#### Architectural answer

**1. Root cause / core challenge**

The control already has a gap, and it is about to lose the rest.

- **Welsh was never really covered.** Learn says groundedness detection supports English only. The API accepts other languages, but quality is optimised for English. So for a third of members the block is noise: some good Welsh answers are blocked, and some ungrounded ones pass.
- **It is preview and retiring.** Learn lists it in the Content Safety capabilities retiring on 30 April 2027 and points to Foundry evaluation tooling or customer-owned grounding validation with an LLM. That is under five months away.
- **Retirement behaviour is undefined in the code.** Decide now whether a failed call blocks every answer or passes every answer. It should be neither.

Don't simply switch to the Foundry **Groundedness Pro** evaluator: Learn says it uses the Content Safety service. The **Groundedness** evaluator is an LLM judge returning a 1–5 score with a customisable prompt, which makes it the closer fit.

To prove the gap, sample flagged and unflagged answers in both languages and have Welsh-speaking pensions staff label them. Compare false-block and miss rates by language.

**2. Production architectural fix**

1. **Build the labelled set first.** Use real question, source and answer triples in English and Welsh, labelled by pensions specialists, including Welsh speakers. Without it you can't calibrate any replacement.
2. **Own an inline judge.** Use the pattern from [Q345](#sa-m07/h-q345-verifying-claims-against-their-citations). Structured output with claims, cited chunk IDs and quotes, a deterministic quote check, then an LLM judge per claim returning supported, contradicted or not enough information. Pin the judge's deployment and prompt version, since swapping either moves scores ([Q347](#sa-m07/h-q347-judge-swap-moves-groundedness-eleven-points)).
3. **Handle Welsh explicitly.** The sources are probably English policy documents, so a Welsh answer is judged across languages. Run two checks: the judge on the Welsh answer against the sources, and the judge on an English translation (for example from Azure AI Translator; check its language list). Block or downgrade if either flags. Measure each path separately.
4. **Shadow before cutover.** Run the new judge alongside the old detector on all traffic for several weeks. Compare agreement on English and accuracy against the labelled set on both languages. Cut over well before April.
5. **Add continuous evaluation.** Use Foundry's evaluation tooling on sampled production traffic, with the Groundedness evaluator and your own judge as a custom evaluator. Track rates per language.
6. **Route flagged Welsh answers to people.** Until the Welsh path meets its target, a flagged Welsh answer shows the source passages and offers a callback from a Welsh-speaking adviser. High-risk intents, such as transfers or tax, go to a person whatever the score.

**3. Key trade-offs**

The risk you accept, in writing and signed by the risk owner, is this. Until the Welsh judge is calibrated, Welsh answers carry a higher, measured residual rate of unsupported claims, with confidence bounds. The compensating controls are quote checks, human routes for high-risk intents, and sampled review. Note that this risk exists today: the English-only detector wasn't protecting Welsh members.

- **An own judge** costs a model call per answer and ongoing calibration. You control the version and the retirement date.
- **Dual-path checks for Welsh** add latency and translation cost. Apply them only to Welsh traffic.
- **Human review** is the most reliable option and the most expensive. Size it from the flag rate in the shadow run.

#### Follow-up question and quick answer

> **Follow-up:** Why not translate every Welsh question into English, answer in English and translate back?
>
> **Quick answer:** It doubles the places where meaning can drift, and the judge would only check the English draft, not what the member reads. Generate in Welsh and judge what you show. If you must translate, judge the final Welsh text as well.

> 🔗 **Go deeper:** [Q52. Content Safety groundedness detection is retiring on 2027-04-30](#llmops-interview-tier3/h-q52-content-safety-groundedness-detection-which-pulse-assist-uses-at-runtime-is-a-preview-feature-retiring-on-2027-04-30-what-do-you-migrate-to) · [Groundedness detection: a second opinion after the model](#azure-production/h-groundedness-detection-a-second-opinion-after-the-model) · [A rubric for judge-based trajectory review](#llmops-agent-eval/h-a-rubric-for-judge-based-trajectory-review)

### Q390. One identity per agent, not a shared principal

> **Scenario.** A retail bank's 25 agents all call downstream APIs with one shared service principal holding broad Microsoft Graph and storage permissions, and an audit cannot attribute any action to a specific agent or user. Design agent identity: one identity per agent, user-delegated calls where a person is behind the action, and least-privilege scopes.

#### Architectural answer

**1. Root cause / core challenge**

Twenty-five agents share one badge, and that badge opens every door any of them needs.

- **No attribution.** Every token carries the same application ID. Entra sign-in logs, Graph activity logs and storage logs all record one principal. Nothing says which agent acted, or for whom.
- **Union of permissions.** The principal holds every permission any agent needed. Application permissions in Graph act across the tenant, so `Mail.Read` as an app role reads every mailbox, not the user's own. A prompt-injected agent inherits all of it.
- **No accountable owner.** Learn says traditional service principals lack the governance agents need: no enforced sponsorship, no agent-aware audit entries and no blueprint-managed lifecycle.
- **No user in the token.** App-only calls drop the user's own access rights. The agent can return data the user could never see.

To prove it, list the principal's consented app roles and Azure role assignments. Compare them with what Graph activity logs and storage logs show it actually used over 30 days. The gap is your excess privilege.

**2. Production architectural fix**

1. **Contain now.** Add app-level logging with agent name, user object ID and correlation ID on every downstream call. That gives partial attribution in days. Remove permissions the logs show nobody uses. Replace any client secret with a certificate or federated credential.
2. **Give each agent its own identity.** Use Microsoft Entra Agent ID. A blueprint holds credentials and policy, and each logical agent gets an agent identity. Learn says to give separately managed agents distinct identities; replicas of one agent can share. Learn says every blueprint and agent identity must have a sponsor, the person accountable for it; assign a technical owner too. On Foundry, Learn says new agents get their own blueprint and identity at creation. Elsewhere, back the blueprint with a managed identity as a federated credential, so no secret exists.
3. **Delegate when a person is behind the action.** An interactive agent receives the user's token and uses on-behalf-of to call Graph with **delegated** scopes. Access becomes the intersection of the agent's grant and the user's own rights. On Foundry, agent identity acting on behalf of the user is preview and limited to listed tools, so check yours.
4. **Use app-only only for autonomous agents, and narrowly.** Use resource-scoped grants: storage roles at container scope, not account or subscription, and `Sites.Selected` for SharePoint rather than tenant-wide site access (check the current Graph permissions reference).
5. **Keep a manifest per agent.** List identity, flow, scopes and sponsor in source control, reviewed like code. Sponsors attest every 6 to 12 months through access reviews, as Learn suggests.
6. **Log identity end to end.** Entra sign-in logs show which agent identity got a token for which resource, and for which user under delegation. Put agent and user IDs on every trace span too.
7. **Migrate in waves.** Start with agents that write or read mail. For each, grant the new identity, deploy, confirm in logs, then remove that agent's needs from the shared principal. Role assignments don't transfer, Learn notes. Delete the shared principal last.

```mermaid
sequenceDiagram
  participant U as Customer adviser
  participant A as Agent API
  participant E as Microsoft Entra ID
  participant G as Microsoft Graph
  U->>A: Request with user token
  A->>E: Blueprint credential plus user token
  E-->>A: Delegated token for agent identity and user
  A->>G: Call with delegated scope
  G-->>A: Only data this user can see
  Note over E: Sign-in log records agent identity and user
```

**3. Key trade-offs**

- **Twenty-five identities** mean more grants, reviews and pipelines. Blueprints and access packages keep that manageable.
- **Delegated calls** fail when the user lacks access, which is correct but shows up as support tickets. Write clear "you don't have access" messages.
- **Licensing:** Learn says Agent ID is available to all Entra customers, but extending Entra security features such as Conditional Access to agents requires Microsoft Agent 365. Check the terms before promising those controls.
- **Preview features** in Foundry delegation may change. Keep the per-agent identity and scoped grants as the base, and treat delegation features as an upgrade.

#### Follow-up question and quick answer

> **Follow-up:** A nightly reconciliation agent has no user behind it. How do you stop it becoming the new over-privileged principal?
>
> **Quick answer:** Give it its own agent identity with app-only access scoped to the containers and sites it reconciles, and nothing in Graph mail or users. Apply agent-specific Conditional Access, alert on access to unexpected resources in its sign-in logs, and require its sponsor to re-attest the scope each review cycle.

> 🔗 **Go deeper:** [Zero trust, applied to agents](#agentic-enterprise/h-zero-trust-applied-to-agents) · [4. On-Behalf-Of in Microsoft.Identity.Web](#sec-oauth-flows/h-4-on-behalf-of-in-microsoft-identity-web) · [The tool gateway: schema, ownership and on-behalf-of](#sec-owasp-llm/h-the-tool-gateway-schema-ownership-and-on-behalf-of)

### Q391. Approvals that humans actually read

> **Scenario.** A construction group's procurement agent must get human approval for orders above £10,000; approvers face 300 requests a day, approve 99.6% within 8 seconds, and a fraudulent £180,000 order was waved through. How do you design approvals that humans actually read, and which ones should not reach a human at all?

#### Architectural answer

**1. Root cause / core challenge**

The gate exists, but nobody is behind it. At 99.6% approval, approvers reject about one card in 250, roughly one a day. They learn that "approve" is almost always right, and 8 seconds is enough to read an amount, not to check it. This is approval fatigue, and the design caused it.

Three design faults sit underneath:

- **One risk signal.** "Above £10,000" is the only trigger, so a £180,000 order to a supplier whose bank details changed yesterday looks like a routine order just over the line.
- **Cards that show the call, not the risk.** Agent Framework's approval flow hands the host a `ToolApprovalRequestContent` (.NET) or a `user_input_requests` entry (Python) carrying the function name and arguments. Raw arguments give the approver nothing to compare against.
- **Volume that should never reach a person.** Most of the 300 are repeat orders against approved purchase orders, spending attention the fraud needed.

To prove it:

- Plot time-to-decision against order value. Flat means nobody is reading.
- Replay the fraudulent order's card. It likely showed nothing about the bank change.

**2. Production architectural fix**

1. **Contain now.** Require a second approver above a much higher threshold (illustrative: ten times the approval limit). Hold orders to any supplier whose bank details changed recently until someone calls back on the number already on file.
2. **Tier in code before any human sees a card.** A deterministic policy engine sorts each order:
   - **Auto-approve:** within an open purchase order or framework contract, established supplier, unchanged bank details, amount inside the historical band, budget available. No human sees these, but they are sampled for audit afterwards.
   - **Auto-reject:** no budget code, supplier not on the approved list, or orders split just under the threshold. A policy breach needs no opinion.
   - **Human review:** everything else: tens a day, not 300.
3. **Design the card around differences.** Show what is unusual: new supplier, bank details changed (with date and by whom), amount compared with this supplier's 12-month median, delivery address not a known site, requester not on the project. Use business terms, not JSON. For a high-risk flag, the approver confirms the specific check ("called the supplier back"), not just Approve.
4. **Enforce segregation of duties outside the agent.**
   - The requester can't approve their own order.
   - Whoever changed a supplier's bank details can't approve payments to that supplier.
   - The agent's identity can never approve. The procurement system enforces this, not the prompt.
5. **Bind approval to the exact call.** Learn says Agent Framework binds an approval response to a matching pending request in the same session by default, and warns that disabling this "can let a fabricated or replayed response approve a privileged tool call". Keep it on, and never add a standing "always approve" rule for this tool: Learn notes Harness standing approvals match by tool name and persist in the session.
6. **Measure approval quality.** Track time-on-card against risk score, rejection rate per approver, and queue length per approver per hour. Seed a few synthetic red-flag orders weekly and measure the catch rate. A low catch rate is a design defect, not a training issue.

```python
# Shape only: tiering runs before the agent's approval-required tool is reached
from agent_framework import tool

def tier(order, ctx) -> str:
    if breaches_policy(order, ctx):            # no budget, unlisted supplier, split order
        return "reject"
    flags = risk_flags(order, ctx)             # new supplier, bank change, amount vs median
    if not flags and within_open_po(order, ctx):
        return "auto"
    return "dual" if order.amount > ctx.dual_threshold or "bank_changed" in flags else "single"

@tool(approval_mode="always_require")          # human tiers only; the card shows the flags
def place_order(order_id: str, supplier_id: str, amount_gbp: float) -> str:
    """Place a purchase order that has passed tiering."""
    return procurement.place(order_id, approved_by=current_approvals(order_id))
```

**3. Key trade-offs**

- **Auto-approval** removes most of the load but creates a path with no human. Keep it narrow and audit samples.
- **Dual approval** slows big orders by hours. Allow an emergency route with a named approver and after-the-fact review.
- **Rich cards** need supplier history, bank-change audit and order history. That plumbing is most of the effort.
- **Seeded tests** annoy approvers. Announce the programme, not the timing.

#### Follow-up question and quick answer

> **Follow-up:** Doesn't auto-approval give fraudsters a path with no human at all?
>
> **Quick answer:** Only if they can stay inside it. Payment fraud almost always needs something to change, such as a new supplier, new bank details or an unusual amount, and any change moves the order to a human tier. Add post-payment anomaly checks and out-of-band verification of bank-detail changes.

> 🔗 **Go deeper:** [Where the human-in-the-loop boundaries sit](#agentic-security/h-where-the-human-in-the-loop-boundaries-sit) · [Layer 3: tools, permissions and human approval](#llmops-guardrails/h-layer-3-tools-permissions-and-human-approval) · [Q365. Durable pause and resume for human decisions](#sa-m08/h-q365-durable-pause-and-resume-for-human-decisions)

### Q392. Tag update deletes 14 environments

> **Scenario.** A media-streaming company's cloud-ops agent needs approval before any "delete" tool, but it reaches the same result by calling an "update tags" tool that triggers an automated clean-up policy, and 14 environments vanish. How do you classify and gate tool risk by effect rather than by name?

#### Architectural answer

**1. Root cause / core challenge**

The gate classifies tools by name, and a name is only a proxy for an effect. Here a tag such as `expiry` or `cleanup` is an instruction to a clean-up job, so the agent's tag write had a deferred effect: deletion, run later, by a different identity.

A correction to the premise: Azure Policy has no effect that deletes resources. The "clean-up policy" is your own automation, such as a scheduled runbook reading tags. The Activity Log therefore shows each delete under the automation's identity, hours after the agent's write, and nobody joined the two. The automation was a confused deputy: it trusted the tag, not whoever set it.

Two more name-based traps:

- **MCP annotations are only hints.** An MCP tag tool may carry `destructiveHint: false`, because tagging looks additive. The MCP schema says clients should never make tool-use decisions based on annotations from untrusted servers (`destructiveHint` defaults to `true` when unset).
- **Auto-approval rules match by name.** In the Agent Framework harness, Learn says auto-approval rules match local calls by tool name.

To prove it, join the agent's tag writes to the automation's deletes on resource ID: 14 environments, each a tag write then a delete within one cycle.

```mermaid
flowchart LR
  A["Ops agent"] --> G["Tool gateway:<br/>effect classifier"]
  G -->|"owner, cost-centre keys"| T["Update tags:<br/>low risk"]
  G -->|"expiry or cleanup key"| H["Human approval<br/>with blast-radius preview"]
  H --> T2["Update tags:<br/>destructive tier"]
  T --> R["Resource tags"]
  T2 --> R
  R --> C["Clean-up job<br/>own identity"]
  C --> Q["Quarantine,<br/>delete after grace period"]
  L["CanNotDelete lock on<br/>persistent environments"] -.-> Q
```

**2. Production architectural fix**

1. **Contain.** Disable the clean-up schedule and rebuild the 14 environments from infrastructure as code. Put `CanNotDelete` locks on persistent environments. Learn says a delete lock on one resource blocks its whole resource group's deletion, and removing a lock needs `Microsoft.Authorization/locks/*`, which neither the agent nor Tag Contributor holds.
2. **Build an effect register.** For each tool, record its direct effect and every automation its writes can trigger (tags, flags, queue messages, DNS). Tier by reversibility: read, reversible write, destructive, external or financial.
3. **Classify the call, not the tool.** Tag keys such as `owner` are low risk. Control keys such as `expiry` and `protection` inherit the clean-up job's tier: destructive. RBAC can't limit which tag keys a caller writes, so enforce it in the tool gateway.
4. **Preview the blast radius.** The gateway runs the clean-up job's selection query in Azure Resource Graph against the proposed tags and shows, for example, "deletes 14 environments at 02:00". Approvers judge the effect, not the call.
5. **Add platform guards.** A `denyAction` policy blocks deletes of resources tagged persistent (403), with `cascadeBehaviors` denying resource group deletion. It reads the tag at delete time, so also deny removal of that tag in persistent scopes.
6. **Make the clean-up job safe on its own.**
   - Quarantine first, notify the owner, delete after a grace period.
   - Act only on tags last written by an allowed identity.
   - Halt and page if one run selects more than a few environments.
7. **Use annotations as UI hints only.** Your register overrides them, and unknown tools default to the destructive tier.

```python
# Shape only: tier by argument and downstream effect, not by tool name
CONTROL_TAGS = {"expiry", "cleanup", "environment", "protection"}  # read by clean-up job

def classify(call) -> str:
    entry = REGISTRY.get(call.name)            # reviewed effect register; MCP hints ignored
    if entry is None:
        return "destructive"                   # unknown tool: fail closed
    if call.name == "update_tags":
        touched = set(call.args["tags"]) | set(call.args.get("remove", []))
        if touched & CONTROL_TAGS:
            return "destructive"               # inherits the clean-up job's effect
    return entry.tier

def preview(call) -> dict:
    hits = resource_graph(CLEANUP_SELECTOR, overlay=call.args)
    return {"environments": len(hits.envs), "resources": hits.count, "when": next_cleanup_run()}
```

**3. Key trade-offs**

| Choice | Gain | Cost |
| --- | --- | --- |
| Effect register | Catches indirect and deferred effects | Someone must keep it current as automations change |
| Argument-level tiers | Low-risk tagging stays fast | Gateway logic per tool, with its own tests |
| Locks and `denyAction` | Hold even when every gate fails | Planned teardown needs a lock-holding pipeline |
| Quarantine before delete | Mistakes become reversible | Idle environments cost money during the grace period |

#### Follow-up question and quick answer

> **Follow-up:** Why not let the model rate each call's risk at runtime?
>
> **Quick answer:** The model is the actor being gated, and injected text can sway its rating. Use a model offline to draft the effect register, have humans review it, and keep runtime classification deterministic.

> 🔗 **Go deeper:** [LLM06 Excessive Agency](#sec-owasp-llm/h-llm06-excessive-agency) · [Template 2: tool manifest (agency register)](#sec-owasp-llm/h-template-2-tool-manifest-agency-register) · [Q376. Prompt-injected ticket scales down a production database](#sa-m08/h-q376-prompt-injected-ticket-scales-down-a-production-database)

## AI FinOps, token cost control and Responsible AI governance (Q393–Q400)

### Q393. Real-time spend guards for a looping agent

> **Scenario.** A SaaS company's coding agent got stuck retrying a failing test overnight, making 41,000 model calls and spending a month's AI budget in nine hours; no alert fired because cost data lags by a day. How do you build real-time spend guards per run, per agent and per tenant?

#### Architectural answer

**1. Root cause / core challenge**

- **Caps bounded requests, not runs.** Framework limits work per invocation: `FunctionInvokingChatClient.MaximumIterationsPerRequest` defaults to 10, and Agent Framework's loop middleware defaults to 10 iterations. A "retry until green" orchestrator re-invoked the agent from outside them, so every call was within bounds. 41,000 calls over nine hours is about 4,600 an hour, or 76 a minute.
- **Billing data is not a sensor.** Learn says EA and MCA cost data typically reaches Cost Management within 8 to 24 hours, and pay-as-you-go can take up to 72 hours. A budget alert on that data fires after the money has gone.
- **No ceiling per agent.** The only hard limit was the deployment's tokens-per-minute (TPM) quota, sized for daytime peaks across every agent.

To prove it:

- Group `chat` spans by run ID, and hash each iteration's test error. One run and one hash dominate.
- Chart gateway token metrics against when the cost appeared in Cost Management.

```mermaid
flowchart TB
  R["Per run: steps, tokens, wall-clock,<br/>loop detector in orchestrator"] --> P["Per agent: APIM token rate and hourly quota"]
  P --> T["Per tenant: APIM daily token quota"]
  T --> D["Deployment TPM ceiling"]
  D --> M["Token metrics per agent and tenant"]
  M --> A["Metric alert, one-minute checks"]
  A --> K["Kill switch: suspend APIM subscription"]
  C["Cost Management budgets"] -.->|"daily reconciliation only"| M
```

**2. Production architectural fix**

1. **Stop the bleed.** Suspend the agent's APIM subscription and cancel the running jobs.
2. **Give each run a budget in the orchestrator.**
   - Cap steps, tokens and wall-clock time. Add up `usage` from every response.
   - Detect loops: the same failing test with the same error signature three times ends the run as "stuck" and opens a ticket.
   - Outer retries draw on the same budget. They never get a fresh one.
3. **Set per-agent and per-tenant quotas at the gateway.** Use `llm-token-limit` twice: keyed on the agent's subscription (a rate plus an `Hourly` quota), and keyed on the customer tenant (a `Daily` quota). Learn says a rate breach returns 429 and a quota breach returns 403. Treat 403 as terminal in the agent client, never as retryable. Know the limits:
   - The policy counts prompt and completion tokens.
   - It estimates tokens for streamed calls.
   - It counts each gateway separately, so a multi-region instance needs a budget per region.
   - Quotas are in tokens, so convert the money budget per model with your own rate card.
4. **Meter in near real time.** Use `llm-emit-token-metric` with agent, tenant and backend dimensions. Learn allows at most five custom dimensions and 100 unique values per dimension, so put run IDs in traces, not in metric dimensions. Add metric alerts that check every minute on burn rate against a baseline (dynamic thresholds suit this). Wire the severe alert to an action group whose Function suspends the subscription automatically.
5. **Use a separate deployment for autonomous agents.** Size its TPM to what you're willing to spend per minute, so the service itself enforces a hard rate.
6. **Keep Cost Management for finance.** Use daily budgets and anomaly alerts to reconcile the gateway totals with the bill, not to stop incidents.

```xml
<!-- Shape only: values illustrative; one APIM subscription per agent identity -->
<inbound>
  <base />
  <validate-azure-ad-token tenant-id="{{entra-tenant}}" output-token-variable-name="jwt" />
  <set-variable name="tenant" value="@(((Jwt)context.Variables["jwt"]).Claims.GetValueOrDefault("saas_tenant", "unknown"))" />
  <llm-token-limit counter-key="@("agent:" + context.Subscription.Id)"
      tokens-per-minute="20000" token-quota="1500000" token-quota-period="Hourly"
      estimate-prompt-tokens="true" remaining-quota-tokens-header-name="x-agent-quota-left" />
  <llm-token-limit counter-key="@("tenant:" + (string)context.Variables["tenant"])"
      token-quota="6000000" token-quota-period="Daily" estimate-prompt-tokens="false" />
  <llm-emit-token-metric namespace="ai-spend">
    <dimension name="Subscription ID" />
    <dimension name="Backend ID" />
    <dimension name="tenant" value="@((string)context.Variables["tenant"])" />
  </llm-emit-token-metric>
</inbound>
```

**3. Key trade-offs**

- **Tight run caps** stop runaways, but they also stop long, legitimate refactors. Allow a budget escalation as an explicit approval.
- **Gateway quotas** are coarse (fixed windows, estimated streams, concurrent overshoot). They're a backstop, not the per-run control.
- **Auto-suspension** can stop a healthy agent on a false alarm. Use dynamic thresholds plus a hard ceiling, and page a human at the same moment.
- **A separate deployment** costs quota and routing work, but isolates autonomous spend.

#### Follow-up question and quick answer

> **Follow-up:** A big migration really needs ten times the normal run budget. How do you allow it without reopening the hole?
>
> **Quick answer:** Make the budget a parameter set when the run starts, approved by the owner and capped. At the cap, the run pauses with a progress summary and asks for a bounded extension. It never resets itself, and the gateway quota stays as the outer limit.

> 🔗 **Go deeper:** [Budgets and alerts that fire in minutes](#llmops-finops/h-budgets-and-alerts-that-fire-in-minutes) · [Loop guards: the agent's circuit breakers](#rag-tool-calling/h-loop-guards-the-agent-s-circuit-breakers) · [Q317. Streamed calls exhaust per-tenant token quotas early](#sa-m07/h-q317-streamed-calls-exhaust-per-tenant-token-quotas-early)

### Q394. Volatile header voids the prompt cache

> **Scenario.** A utility company's customer-service agent has a 9,000-token system prompt and tool catalogue, yet cached tokens fall to almost zero after a release put the current time and the customer's name at the top of the prompt, and input costs triple. What is the fix, including explicit cache breakpoints on GPT-5.6?

#### Architectural answer

**1. Root cause / core challenge**

Prompt caching matches a prefix from the very first token. Learn requires the first 1,024 tokens to be identical, and says "a single character difference in the first 1,024 tokens results in a cache miss". A timestamp and a customer's name at the top make every request's prefix unique. All 9,000 tokens of instructions and tool definitions are then billed as fresh input on every call, instead of at the discounted cache-read rate Learn describes for Standard deployments.

On GPT-5.6 it gets worse. The default `implicit` mode places a breakpoint on the latest message, so every request can also write a new cache entry that no later request will ever read. Learn says GPT-5.6 cache writes can incur charges on top of discounted reads, and tells you to compare `cache_write_tokens` with later reads. Losing the read discount and paying for useless writes explains why the cost rose so sharply. The exact multiple depends on your rates, so take them from the pricing page.

This is a release defect: a template change shipped with no prefix-stability check.

To prove it:

- After the release, `cached_tokens` is about 0 and `cache_write_tokens` about the full prefix, per request.
- Two customers' rendered prompts differ at token 1.

**2. Production architectural fix**

1. **Hotfix the order.** Put the tool catalogue first, sorted by name and serialised deterministically, then the static instructions and policies, then the append-only conversation. Put the current time, the customer's name and account facts in a final context block with the user's message. The model reads the whole prompt, so moving facts to the end changes caching, not what the model can see.
2. **Mark the reusable prefix explicitly.** Add `prompt_cache_breakpoint: {"mode": "explicit"}` to the last static content block. On a multi-turn chat, add a second breakpoint at the end of the previous turn's history. Learn allows up to four new cache writes per request.
3. **Choose the mode on purpose.** With `prompt_cache_options.mode` set to `explicit`, only your breakpoints read and write, so the volatile last message never pays for a write. In `implicit` mode the latest message uses one write slot.
4. **Choose the TTL from traffic.** The default `30m` stays warm in a busy contact centre. `12h` (supported Responses API deployments) has its own write rate, so use it only if overnight gaps cost more.
5. **Name prefix families.** Set a `prompt_cache_key` per template version (for example `care-v12`). Learn's GPT-5.6 examples set one alongside breakpoints.
6. **Gate releases on cache health.**
   - In CI, render the prompt for two customers at two times and assert byte-identical content up to each breakpoint, with at least 1,024 tokens.
   - In staging, replay recorded conversations and fail the build if the cached share of input or the writes per conversation regress against the baseline.
7. **Monitor in production.** Track cached share and the write-to-read ratio per prompt version, and alert on a drop. If a fallback pool includes pre-GPT-5.6 models, strip the breakpoint fields there, or those models return 400.

```python
# Shape only: breakpoint syntax from Learn's prompt-caching page (GPT-5.6+, Standard)
static = [{"role": "developer", "content": [{"type": "input_text", "text": CARE_POLICY_V12,
           "prompt_cache_breakpoint": {"mode": "explicit"}}]}]          # end of stable prefix
history = mark_last_turn(history, {"prompt_cache_breakpoint": {"mode": "explicit"}})
volatile = {"role": "user", "content": [{"type": "input_text",
            "text": f"Now: {now_utc()} | Customer: {name} | {account_facts}\n\n{question}"}]}

r = client.responses.create(
    model=DEPLOYMENT,
    tools=sorted(TOOLS, key=lambda t: t["name"]),                       # deterministic order
    input=static + history + [volatile],
    prompt_cache_key="care-v12",
    prompt_cache_options={"mode": "explicit", "ttl": "30m"},
)
record_usage(r.usage, prompt_version="care-v12")   # cached reads and cache writes per version
```

**3. Key trade-offs**

- **Explicit mode** stops wasted writes, but anything you forget to mark isn't cached. Keep the breakpoints in the template library, not in each caller.
- **History breakpoints** help long calls, but each write is charged. Measure reads per write before adding more.
- **Late placement of the time and name** is safe for the model, but test it on your evaluation set, especially for time-sensitive answers such as outage estimates.

#### Follow-up question and quick answer

> **Follow-up:** Product wants the agent to greet the customer by name in its first sentence. Does putting the name last hurt that?
>
> **Quick answer:** No. Position affects caching, not access, and the model sees the whole prompt. Add a static instruction to address the customer by the name in the context block, and check greeting accuracy on the evaluation set before release.

> 🔗 **Go deeper:** [Q323. Dynamic prefix breaks the prompt cache](#sa-m07/h-q323-dynamic-prefix-breaks-the-prompt-cache) · [Q324. Cache breakpoints break the gpt-5.5 fallback](#sa-m07/h-q324-cache-breakpoints-break-the-gpt-5-5-fallback) · [The cost regression gate in CI](#llmops-finops/h-the-cost-regression-gate-in-ci)

### Q395. Chargeback zeros after a telemetry upgrade

> **Scenario.** A bank's AI chargeback dashboard sums GenAI token attributes from OpenTelemetry per business unit; after an Agent Framework and instrumentation upgrade, three units show zero spend while the monthly invoice rises 20%. Why did it happen, and how do you make AI cost telemetry survive semantic-convention changes?

#### Architectural answer

**1. Root cause / core challenge**

The dashboard treats attribute names as a stable contract, and they aren't one. Every GenAI attribute in the OpenTelemetry conventions has "Development" status, and the conventions moved into their own repository this year. A query that sums an attribute that no longer exists returns null, which shows as zero, with no error. Meanwhile the spend is real, so the invoice keeps rising with nobody attributed.

Likely mechanisms, which you should prove one by one:

- **Renamed or replaced fields.** The registry deprecates `gen_ai.usage.prompt_tokens` and `completion_tokens` in favour of `gen_ai.usage.input_tokens` and `output_tokens`. Semantic Kernel also emitted its own metrics, such as `semantic_kernel.function.invocation.token_usage.prompt`. Agent Framework emits `gen_ai.usage.input_tokens` on spans and a `gen_ai.client.token.usage` histogram. The three units that migrated are the three that went to zero.
- **A changed default.** The OpenTelemetry transition plan says existing instrumentations "SHOULD NOT change the version of the GenAI conventions that they emit by default". Agent Framework (Python) defaults the other way: with `OTEL_SEMCONV_STABILITY_OPT_IN` unset, it uses the latest experimental conventions. These emit `gen_ai.provider.name` rather than `gen_ai.system`, so a filter on `gen_ai.system` drops everything.
- **A lost business-unit tag.** If a span processor added the unit attribute only to the old activity source, spans from Agent Framework's source (in .NET it defaults to `Experimental.Microsoft.Agents.AI`) arrive without it.
- **Double counting elsewhere.** Learn's example shows usage on the `invoke_agent` span as well as on the `chat` spans, so summing every span overstates the units that still show numbers.

To prove it:

- List span attribute keys before and after the upgrade (`bag_keys` over `customDimensions` in KQL).
- Compare gateway tokens per subscription with OpenTelemetry sums per unit, by day.

**2. Production architectural fix**

1. **Restore the numbers now.** Coalesce the old and new names in the query, and count only inference spans (`gen_ai.operation.name` of `chat`). Backfill from gateway metrics, flagged as estimates.
2. **Pin conventions explicitly.** Set `OTEL_SEMCONV_STABILITY_OPT_IN` in every service's deployment rather than relying on library defaults. Move to a new convention version only as a planned change.
3. **Normalise at a collector.** Route telemetry through an OpenTelemetry Collector whose transform processor maps legacy names to your own canonical cost schema, then exports to Azure Monitor. Dashboards read only the canonical names.
4. **Attribute from deployment and identity, not from application code.**
   - Set the business unit as a resource attribute in `OTEL_RESOURCE_ATTRIBUTES` from the deployment pipeline.
   - Make the gateway the source of truth for chargeback: `llm-emit-token-metric` with the business unit derived from the APIM product or subscription, one per unit.
   - Use OpenTelemetry for per-agent and per-step diagnosis.
5. **Test telemetry as a contract.** In CI, run a canned agent call against an in-memory exporter. Assert that each inference span carries input and output tokens, provider, model, agent and business unit, and that the sums match the response's `usage`. A dependency upgrade that breaks this fails the build.
6. **Reconcile every day.** Compare three totals: gateway tokens times your rate card, the OpenTelemetry sums, and Cost Management, which Learn says lags 8 to 24 hours on EA and MCA. Alert when unattributed spend passes a set share (2% is illustrative), or when any unit drops to zero while the gateway still sees its traffic.
7. **Price token types correctly.** The conventions say `gen_ai.usage.cache_read.input_tokens` SHOULD be included in `input_tokens`. Price it at the cache-read rate, and never add it a second time.

```yaml
# Shape only: Collector transform processor (OTTL); check syntax for your Collector version
processors:
  transform/genai-cost:
    error_mode: ignore
    trace_statements:
      - context: span
        statements:
          - set(attributes["gen_ai.usage.input_tokens"], attributes["gen_ai.usage.prompt_tokens"]) where attributes["gen_ai.usage.input_tokens"] == nil
          - set(attributes["gen_ai.usage.output_tokens"], attributes["gen_ai.usage.completion_tokens"]) where attributes["gen_ai.usage.output_tokens"] == nil
          - set(attributes["gen_ai.provider.name"], attributes["gen_ai.system"]) where attributes["gen_ai.provider.name"] == nil
          - set(attributes["business.unit"], resource.attributes["business.unit"]) where attributes["business.unit"] == nil
service:
  pipelines:
    traces:
      processors: [transform/genai-cost, batch]
```

**3. Key trade-offs**

- **Gateway metering** is robust and identity-based, but it sees only calls through APIM, not costs such as embeddings called directly. Make bypassing the gateway a policy violation.
- **Pinned conventions** give stability but delay new attributes. Plan upgrades quarterly.
- **A collector** adds a hop to run, but it's the one place to absorb renames.
- **Contract tests** cost a few tokens per build, far less than a month of wrong chargebacks.

#### Follow-up question and quick answer

> **Follow-up:** Why not split the Azure invoice by deployment and skip telemetry altogether?
>
> **Quick answer:** Cost data arrives hours to days late and attributes spend to resources and meters. Several units share each deployment, so the invoice can't say who made which call. Use the invoice as the total you reconcile to, and gateway metering to split it.

> 🔗 **Go deeper:** [7. APIM: token metrics with dimensions you can act on](#llmops-telemetry/h-7-apim-token-metrics-with-dimensions-you-can-act-on) · [Showback vs chargeback, and the chargeback wars](#ea-finops/h-showback-vs-chargeback-and-the-chargeback-wars) · [6. OpenTelemetry collector exporting to Azure Monitor](#agentic-enterprise/h-6-opentelemetry-collector-exporting-to-azure-monitor)

### Q396. Halving legal agent cost without losing quality

> **Scenario.** A legal-services firm runs every agent step on gpt-6.2-sol at high reasoning effort, and finance demands a 50% cost cut without losing answer quality. Choose between model router cost mode, per-step model tiering, lower reasoning effort and shorter contexts, and explain how you prove quality held.

#### Architectural answer

**1. Root cause / core challenge**

One expensive setting is applied to every step. Sorting an email into a matter type gets the same frontier model and `high` effort as drafting a limitation-period analysis. At high effort most of the bill is often reasoning tokens, which count as output tokens, and they grow with effort. Learn describes `high` as for "hard reasoning ... where quality matters more than latency", which fits drafting but not classification.

Two facts shape the options:

- **Model router doesn't route to gpt-6.2-sol today.** Learn's pool list for version `2025-11-18` (as of 18 November 2026) includes gpt-6.1-sol and gpt-6-sol, but not gpt-6.2-sol. Cost mode would move every step off your current model.
- **Learn itself names legal review as a fit for Quality mode, not Cost mode.** Cost mode considers a wider quality band (Learn's example is 5–6%) and picks the cheapest model in it. A 5% drop on a privilege or limitation question is not "without losing quality".

To prove where the money goes, tag every model span with the step name and sum input, cached and reasoning tokens per step (`output_tokens_details.reasoning_tokens` in Responses usage; shape only). Rank steps by cost share and by how much legal judgement each needs.

**2. Production architectural fix**

1. **Build the yardstick first.** Assemble a gold set of about 300 real, anonymised matters (illustrative size) with answers labelled by lawyers, per step: the correct matter type, the extracted clauses, and a rubric score plus a list of critical errors for drafts. Calibrate the judge against lawyer labels before you trust it, as in [Q347](#sa-m07/h-q347-judge-swap-moves-groundedness-eleven-points).
2. **Remove model calls that aren't needed.** Formatting, date maths and citation lookups become code.
3. **Tier by step.** Classification and extraction go to a smaller GPT-5.6 deployment at `low` or `none` effort (GPT-5.6 models accept `none`; GPT-6 models don't). Use strict structured outputs for extraction. Drafting stays on gpt-6.2-sol. Test `medium` against `high` on the gold set, because Learn says models already spend fewer tokens on easy tasks within a setting.
4. **Shrink and stabilise context.** Pass extracted clauses to the drafter, not whole bundles. Put the stable instructions and style guide first so prompt caching hits. Explicit cache breakpoints work on GPT-5.6 and later.
5. **Move non-urgent work off the interactive path.** Run overnight due-diligence sweeps as background or batch jobs (check batch pricing and model support).
6. **Use the router only where it fits.** For low-stakes internal Q&A, a router deployment with a model subset and Data Zone Standard keeps client data in its zone. Learn says Global Standard can process data in any geography where the selected model is deployed. Compare it on your prompts first, using the Monitor tab's single-model baselines.

```python
# Shape only: step policy read by the orchestrator
STEP_POLICY = {
  "classify_matter":  {"deployment": "gpt56-small", "effort": "none"},
  "extract_clauses":  {"deployment": "gpt56-small", "effort": "low",
                       "schema": "ClauseSet"},
  "draft_analysis":   {"deployment": "gpt62-sol",   "effort": "medium"},
  "verify_citations": {"deployment": None},          # code, not a model
}
```

**How to prove quality held.** Fix non-inferiority margins before you run anything. For example: drafting rubric no more than 0.2 lower, extraction F1 no lower, and zero new critical errors (illustrative). Run old and new configurations on the same gold cases, as a paired comparison. Then shadow 10% of live traffic for two weeks, and have lawyers blind-review every disagreement. Ship one step at a time.

Illustrative arithmetic: if classification and extraction are 45% of spend and tiering cuts them by 80%, that saves 36 points. Medium effort on drafting (40% of spend) might save a quarter of it, or 10 points. Caching and smaller contexts supply the rest of the 50%.

**3. Key trade-offs**

| Option | Gain | Risk |
| --- | --- | --- |
| Router Cost mode | No routing code; failover built in | Leaves gpt-6.2-sol; quality band too wide for legal advice; per-prompt choice blind to step criticality |
| Per-step tiering | Biggest saving where judgement is low | More deployments and an eval per step |
| Lower effort | One-line change | Can hurt hard drafts; prove on the gold set |
| Shorter contexts and caching | Saves on every step | Trimming can drop the clause that mattered |

#### Follow-up question and quick answer

> **Follow-up:** Finance asks why you didn't just switch on Cost mode and measure complaints.
>
> **Quick answer:** Complaints lag and undercount, because clients don't spot a missed limitation date until it's too late. Cost mode also can't tell a matter-type label from a privilege analysis, while tiering lets you spend frontier tokens only where the gold set shows they matter.

> 🔗 **Go deeper:** [Model routing and cascading](#llmops-finops/h-model-routing-and-cascading) · [Q338. Choosing reasoning effort per shopping query](#sa-m07/h-q338-choosing-reasoning-effort-per-shopping-query) · [Shadow mode: compare without anyone seeing](#llmops-cicd-gates/h-shadow-mode-compare-without-anyone-seeing)

### Q397. Per-tenant metering and pricing for agent runs

> **Scenario.** A B2B SaaS vendor sells its agent feature at a flat £20 per seat, but the top 2% of tenants generate 61% of token spend through long autonomous runs, and gross margin on the feature turns negative. How do you design metering, per-tenant budgets and pricing so the feature stays profitable without throttling good customers?

#### Architectural answer

**1. Root cause / core challenge**

The price measures seats, but the cost comes from runs. A seat that asks five questions a day and a seat that starts overnight autonomous runs pay the same £20. That's a pricing defect, not an abuse problem. The heavy tenants are probably the most engaged customers.

The arithmetic shows where the problem sits. Suppose the top 2% of tenants hold 5% of seats (illustrative). Their token cost per seat is then 61 ÷ 5 ≈ 12 times the average, while everyone else runs at 39 ÷ 95 ≈ 0.41 times. The other 98% are probably profitable at £20. The feature as a whole goes negative because a small, identifiable group consumes an order of magnitude more.

Two hidden limits get in the way of metering:

- **Custom metrics can't hold tenants.** `llm-emit-token-metric` allows at most 5 custom dimensions. Learn says APIM limits each dimension to 100 unique values, and beyond that new values are "silently discarded". A `tenant` dimension breaks after your 100th tenant.
- **Gateway quotas are per gateway.** `llm-token-limit` counts tokens at each gateway separately and doesn't aggregate across regions, so it isn't a billing meter.

Prove it with a per-tenant view of tokens, runs and run length, joined to seats and revenue. Rank tenants by gross margin, not by spend.

**2. Production architectural fix**

1. **Meter at the gateway, per run.** Every call carries `tenant_id`, `run_id` and `agent_step`, taken from the validated token, not from a client header. Use APIM's LLM logs (`ApiManagementGatewayLlmLog`, which records prompt, completion and total tokens per request) as the raw record. Aggregate them into a metering store every 5 minutes, priced with your own rate card per model.
2. **Price allowance plus usage.** Each seat includes a monthly allowance of agent credits (one credit = a priced bundle of tokens or a standard run). Above it, offer credit packs or a higher tier with a bigger pool and priority. Enterprise tenants get a committed-use contract. Long autonomous runs are priced per run, so customers see the cost of what they start.
3. **Set budgets with soft and hard limits.** At 80% of the allowance, notify the tenant admin. At 100%, offer overage or an upgrade, and keep serving for a grace margin. The only hard stops are a cap the tenant chose, unpaid overage, and runaway protection per run. Good customers are never cut off silently.
4. **Make heavy runs cheaper to serve.** Before repricing, cut your own cost. Run long jobs in the background on smaller models for routine steps, use a stable prefix for caching, and let customers choose a cheaper "overnight" lane.
5. **Enforce a backstop at the gateway.** Set a monthly quota per tenant from their plan as a safety net, below the billing system.
6. **Show the numbers.** Give tenant admins a usage dashboard with credits used per user and per agent, and a forecast. Review margin per tenant weekly, and alert when any tenant's cost per seat passes the price.

```xml
<!-- Shape only: tenant backstop; plan quota looked up earlier into a variable -->
<llm-token-limit
    counter-key="@(context.Variables.GetValueOrDefault<string>("tenantId"))"
    token-quota="@(context.Variables.GetValueOrDefault<int>("planQuota"))"
    token-quota-period="Monthly"
    estimate-prompt-tokens="false"
    remaining-quota-tokens-header-name="x-tenant-tokens-left" />
```

A tenant over the quota gets a 403, so the client must treat it as "budget reached" and show the upgrade path, not retry. Streamed calls are estimated, as [Q317](#sa-m07/h-q317-streamed-calls-exhaust-per-tenant-token-quotas-early) showed, so set the backstop with headroom.

**3. Key trade-offs**

- **Usage pricing** fixes margin but makes invoices less predictable. Allowances, credit packs and caps the tenant sets give buyers a number they can plan around.
- **Repricing heavy tenants** risks churn among your best users. Lead with cost reduction and a tier that suits them, and move existing contracts at renewal.
- **Building a metering pipeline** adds a billing-grade data system with reconciliation duties. Reconcile it against the Azure invoice monthly.
- **Gateway quotas** are cheap to add, but they're per gateway, estimated for streams and return 403. Treat them as a safety net, not a meter.

#### Follow-up question and quick answer

> **Follow-up:** A heavy tenant says their runs are long because your agent is inefficient, not because they use it more. What do you do?
>
> **Quick answer:** Check the traces. If steps repeat, retries loop or context balloons, that cost is yours: fix it and credit them. Charge customers for work they asked for, not for your agent's waste, and publish cost per completed run as an internal KPI.

> 🔗 **Go deeper:** [Unit economics: cost per conversation and per resolved ticket](#llmops-finops/h-unit-economics-cost-per-conversation-and-per-resolved-ticket) · [APIM as the cost referee](#llmops-finops/h-apim-as-the-cost-referee) · [5. KQL: tokens by tenant, anomalies and cost per resolved ticket](#llmops-finops/h-5-kql-tokens-by-tenant-anomalies-and-cost-per-resolved-ticket)

### Q398. High-risk recruitment screening under the AI Act

> **Scenario.** A European recruitment platform's screening agent ranks candidates and auto-sends rejection emails, and legal asks whether it is a high-risk system under the EU AI Act and what must change. Walk me through the architecture changes for human oversight, logging and transparency, and the timeline after the Digital Omnibus.

#### Architectural answer

**1. Root cause / core challenge**

Almost certainly yes, as a working engineering view for counsel to confirm. Annex III point 4(a) lists AI systems for recruitment or selection, "in particular ... to analyse and filter job applications, and to evaluate candidates". Ranking candidates is exactly that. The Article 6(3) exemption for systems that pose no significant risk doesn't help either. An Annex III system "shall always be considered to be high-risk where the AI system performs profiling of natural persons", and ranking people on their CVs is very likely profiling.

The bigger problem is already live today: **the auto-sent rejection**. A rejection with no human involved is a decision based solely on automated processing, with a significant effect on the candidate. GDPR Article 22 restricts those decisions now and requires safeguards such as human intervention and a way to contest. The AI Act dates don't change that.

Roles matter. The platform builds the agent and offers it under its own name, so it's the **provider**. Employers who use it are **deployers**, and so is the platform where it screens on their behalf.

**Timeline.** The Digital Omnibus on AI (Regulation (EU) 2026/1744) entered into force on 27 July 2026. Under the amended Article 113, the high-risk obligations for Annex III systems apply from **2 December 2027**, not 2 August 2026. The Commission's page confirms the date and gives CV-sorting software as its example. Prohibited practices and AI literacy have applied since 2 February 2025. That leaves about a year: time to build, not to wait. Take legal advice on roles, Article 22 and national employment law.

```mermaid
flowchart LR
  A["Application received"] --> N["Candidate notice<br/>AI assists screening"]
  N --> S["Screening agent<br/>scores against job criteria"]
  S --> Q["Recruiter review queue<br/>evidence and rationale"]
  Q --> D{"Recruiter decides"}
  D -->|"advance"| I["Interview stage"]
  D -->|"reject"| E["Rejection sent<br/>by recruiter action"]
  E --> X["Explanation and human<br/>review on request"]
  S --> L["Decision log<br/>append-only store"]
  Q --> L
  D --> L
```

*The agent recommends; a person decides; every step is logged.*

**2. Production architectural fix**

1. **Turn off auto-send this week.** The agent produces a recommendation and a rationale only. The email service accepts a rejection only with a recruiter's user ID and decision record attached, so the gate sits in code, not in the prompt.
2. **Design oversight people actually exercise.** Article 14 asks providers to design for effective oversight, and Article 26(2) asks deployers to assign people with "the necessary competence, training and authority". Show the criteria each candidate met or missed, with quotes from the CV, rather than a bare score. Let recruiters override, and record why. Track override rate, time per review and blind spot-checks, so automation bias shows up in data.
3. **Log every decision.** Record the input version, prompt and model versions, criteria, output, reviewer, decision and time in an append-only store with time-based immutability. Article 12 requires providers to build in automatic logging. Article 26(6) requires deployers to keep logs under their control for at least six months. Balance that with GDPR storage limits by keeping one defined retention period.
4. **Be transparent with candidates.** Tell them at application that AI assists screening, as Article 26(11) requires of deployers for Annex III decisions. Give rejected candidates a route to human review. Article 86 adds a right to "clear and meaningful explanations" of the AI's role, so build an explanation template from the logged criteria.
5. **Govern data and test for bias.** Use only job-related criteria, and strip proxies such as gaps, postcodes and names. Where lawful, test selection rates across groups before every release.
6. **Write the provider file.** Prepare instructions for use for employer customers, a risk-management file, technical documentation and the conformity route, ready for December 2027.

**3. Key trade-offs**

- **Human review** costs recruiter time. Ranking still saves most of it, because recruiters review an ordered shortlist rather than raw CVs.
- **Explanations** expose your criteria, and candidates may game them. Job-related criteria should survive scrutiny anyway.
- **Logging** creates personal data. Keep it minimal, encrypted and access-reviewed.
- **Waiting for 2027** saves effort now, but the GDPR exposure from auto-rejection exists today.

#### Follow-up question and quick answer

> **Follow-up:** What if the agent only shortlists and never rejects anyone?
>
> **Quick answer:** It still filters and evaluates candidates, so it stays in Annex III point 4(a). Shortlisting also rejects people implicitly, so candidates who are never shown to a recruiter need the same oversight, logging and notice. Keep a sample review of the people below the cut.

> 🔗 **Go deeper:** [The EU AI Act, as amended by the Digital Omnibus](#llmops-governance/h-the-eu-ai-act-as-amended-by-the-digital-omnibus) · [Immutable audit logs](#llmops-governance/h-immutable-audit-logs) · [Q365. Durable pause and resume for human decisions](#sa-m08/h-q365-durable-pause-and-resume-for-human-decisions)

### Q399. Owning and retiring 1,400 sprawling agents

> **Scenario.** A conglomerate discovers 1,400 agents built across Copilot Studio, Foundry and custom code, 300 with no owner and 60 with write access to finance systems. Design the agent inventory, ownership and decommissioning process, and the controls that stop new shadow agents appearing.

#### Architectural answer

**1. Root cause / core challenge**

Building an agent was easy and registering one was optional. Ownership was tied to whoever built the agent, and agents outlive jobs. Finance access arrived through service principals and connector credentials that nobody reviews as "agent access".

Triage by blast radius, not by headcount. The urgent set is the 60 agents that can write to finance, especially any that are also among the 300 ownerless. An ownerless agent that only answers HR FAQs can wait a fortnight.

No single portal sees everything. Learn draws the lines:

- **Agent 365's registry** (Microsoft 365 admin center, **Agents > All agents**) is the unified inventory, including agents without an Entra Agent ID. It has an **Agents without owners** card and CSV export.
- **The Entra admin center** shows only agents with a Microsoft Entra Agent ID.
- **Power Platform inventory** lists Copilot Studio agents and is queryable through Azure Resource Graph.
- **Foundry Control Plane's Fleet page** lists Foundry agents across all projects in a subscription. Custom agents appear only if you register them.

Custom code may appear nowhere. Find it from the other side: service principals with finance API permissions, and gateway model calls by caller identity.

**2. Production architectural fix**

1. **Contain the 60 within 72 hours.** For each one, find a human owner who confirms the business need. Otherwise block it: Power Platform inventory can block a published agent, and blocking is reversible. Disable the agent identity or service principal, or remove its finance role. Prefer reversible steps first.
2. **Build one register.** Pull the exports above nightly into one table, keyed on identity (agent ID or app ID). Record platform, owner, sponsor, data and actions, last activity and risk tier. Reconcile duplicates: Learn notes that one Copilot Studio agent can appear as several registry rows by design.
3. **Make ownership mandatory and durable.** Every agent needs a technical owner and a business sponsor. Entra Agent ID already requires a sponsor when you create an agent identity, and lifecycle workflows can transfer sponsorship to the leaver's manager. For the 300 ownerless, publish the list: owners have 30 days to claim (illustrative). After that, block for 30 more, then decommission.
4. **Tier and review.** Tier 1 means write access to money, personal data or production. Give Tier 1 quarterly access reviews and access through access packages with expiry, so the sponsor must renew. Entra's default inactivity policy also disables inactive agent identities.
5. **Decommission with a runbook.** Block, disable the identity, revoke grants, secrets and connections, then export the configuration, prompts and logs to archive. Delete after the retention period, and record each step in the register.

```kql
// Shape only: unregistered identities that called finance APIs this week
FinanceApiSignIns                       // your sign-in or gateway log
| where TimeGenerated > ago(7d)
| summarize calls = count() by CallerAppId
| join kind=leftanti (AgentRegister | project CallerAppId = IdentityId) on CallerAppId
| order by calls desc
```

**Preventive controls (the paved road):**

- **Copilot Studio.** Lock down the default environment, use data policies that block finance connectors outside managed environments, and turn on automatic Entra agent identities.
- **Foundry.** Use Azure Policy to require `owner` and `sponsor` tags on Foundry resources and to limit who can create projects. Publish agents so each one gets its own agent identity.
- **Custom code.** Finance APIs require app role assignment and accept only identities in the register. Conditional Access for agents can be set at blueprint level.
- **Make registration the way in.** Finance access exists only through an access package that needs a sponsor. An unregistered agent can still be built; it just can't touch anything that matters.

**3. Key trade-offs**

- **Blocking first** may break a quiet but critical process. That's why blocks are reversible, with a named rollback contact.
- **Approval for access** slows makers down. Pre-approved packages for low-risk data keep the safe path faster than the shadow path.
- **Licences.** Agent-identity governance needs the right licences (for example Agent 365, paired with at least Entra P1 or Microsoft 365 E3). Viewing the inventory needs only a role such as AI Reader.
- **One register** is a product to run, with its own named owner.

#### Follow-up question and quick answer

> **Follow-up:** A business unit says its agent uses the builder's own delegated credentials, so it isn't really an agent identity. Does it need registering?
>
> **Quick answer:** Yes. Delegated access is still access, and the risk travels with the user's rights, so register it and tie it to the builder's lifecycle. Better still, move it to its own agent identity with scoped permissions, so leaving staff don't leave live agents behind.

> 🔗 **Go deeper:** [Q358. Shared contracts across eleven agent teams](#sa-m08/h-q358-shared-contracts-across-eleven-agent-teams) · [8. Azure Policy ideas](#agentic-enterprise/h-8-azure-policy-ideas) · [Model risk tiers: controls proportional to harm](#llmops-governance/h-model-risk-tiers-controls-proportional-to-harm)

### Q400. Release gates for a citizen-advice agent

> **Scenario.** A public-sector citizen-advice agent must launch in six weeks, red-teaming finds a 6% attack success rate on harmful-advice categories, and its answer checks rely on groundedness detection that retires in April 2027. Product wants to launch with a disclaimer. Which release gates, risk acceptance and continuous evaluation do you set, and who signs off?

#### Architectural answer

**1. Root cause / core challenge**

A disclaimer moves blame; it doesn't reduce harm. Someone told to ignore an eviction notice is harmed whether or not a banner said "check with an adviser". The people most at risk are also the least likely to second-guess an official-looking answer.

The 6% is undefined until you know four things:

- **Sample size.** On 500 attacks (illustrative), the 95% Wilson interval is about 4.2% to 8.4%.
- **Severity.** Which categories failed, and how badly?
- **Scorer quality.** Learn says the AI Red Teaming Agent scores ASR with generative models that can produce false positives, and recommends reviewing results. Its built-in risk categories are content harms such as violence and self-harm, so "harmful advice" must come from your own attack objectives.
- **Pass mark.** Nobody set a threshold beforehand, so 6% can't pass or fail anything.

The answer check is also a dependency with a known end date. Groundedness detection retires on 30 April 2027, is English-only, and is in preview. Learn points to Foundry evaluation tooling or grounding validation you own.

**2. Production architectural fix**

1. **Set the gates before re-testing.** The senior responsible owner (SRO) approves thresholds per harm category now. For example, the upper confidence bound of ASR must be below 1% for severe categories (self-harm, legal deadlines, benefit sanctions) and below 3% for others, with zero severe findings left unreviewed (illustrative). Also set grounding and citation accuracy thresholds on a gold set labelled by advisers.
2. **Mitigate what failed.** Narrow the scope to an allow-list of topics. For high-stakes intents (deadlines, debt enforcement, self-harm), signpost and hand off to a human rather than advise. Answer only from approved guidance, with a citation for every claim. Use Prompt Shields on input, plus multi-turn and Welsh-language attack sets, as in [Q385](#sa-m08/h-q385-polish-and-welsh-multi-turn-jailbreak-gaps).
3. **Replace groundedness detection before launch, not in April.** Use a claim-level verifier that checks each sentence against its cited passage ([Q345](#sa-m07/h-q345-verifying-claims-against-their-citations)), calibrated against adviser labels ([Q347](#sa-m07/h-q347-judge-swap-moves-groundedness-eleven-points)). Run Foundry's groundedness evaluator offline and in continuous evaluation.
4. **Stage the launch.** In weeks 5–6, run a pilot where advisers see each answer before the citizen does. Then open to the public on low-risk topics, and widen topic by topic as each passes its gate.
5. **Evaluate continuously.** Learn lists continuous evaluation of sampled production traffic, scheduled evaluation, scheduled red teaming and Azure Monitor alerts for after deployment. Breaching a threshold triggers a per-topic kill switch and the incident process.

```mermaid
flowchart TB
  M["Mitigations shipped"] --> T["Re-run red team<br/>per harm category"]
  T --> G{"Upper bound below<br/>pre-set threshold?"}
  G -->|"no"| M
  G -->|"yes"| E["Grounding and quality eval<br/>on adviser gold set"]
  E --> R["Residual risk accepted<br/>in writing by the SRO"]
  R --> P["Pilot with advisers<br/>reviewing answers"]
  P --> C["Continuous evaluation<br/>and scheduled red teaming"]
  C -->|"threshold breached"| K["Topic kill switch<br/>and incident process"]
```

**Who signs off.** Not the product manager alone. The SRO accepts the residual risk in writing: the remaining ASR per category with its interval, the mitigations, the monitoring, and an expiry date for re-review. Legal, the DPO, information security and the service's equality and accessibility lead each sign their part. The decision and its evidence go into the system's record. If the service falls under the EU AI Act, Article 50 transparency already applies, so counsel should also check whether any use touches Annex III access to public services.

**3. Key trade-offs**

- **Narrow scope** at launch delivers less than product promised, but every topic launches on evidence.
- **Adviser-reviewed pilots** cost staff time, and they produce the labelled data your gates need.
- **Strict thresholds** may push launch past six weeks. Make the date conditional on the gates, and say so early.
- **A home-built verifier** is code you must maintain, but it removes a retiring, English-only dependency.

#### Follow-up question and quick answer

> **Follow-up:** The minister's office insists on the date. What can you launch?
>
> **Quick answer:** Whatever has passed its gate: a narrower agent covering low-risk topics, with high-stakes intents routed to human advisers, under a time-limited acceptance from the SRO. You change the scope to meet the date, not the threshold.

> 🔗 **Go deeper:** [Is 1.29% really below 2%? Confidence bounds](#llmops-guardrails/h-is-1-29-really-below-2-confidence-bounds) · [Gates and thresholds](#llmops-guardrails/h-gates-and-thresholds) · [Red teaming: attacking yourself on purpose](#llmops-guardrails/h-red-teaming-attacking-yourself-on-purpose)

> **Module 8 is complete.** Module 9 (.NET and C# runtime, memory and concurrency internals, Q401–Q450) comes next; its titles are in [Index Part 2](#sa-index-2/h-module-9-net-c-runtime-memory-concurrency-internals-q401-q450).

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
- [Foundry: connect to an A2A agent endpoint (a2a tool GA on 1.0, untrusted agent cards, 60-day task retention)](https://learn.microsoft.com/en-us/azure/foundry/agents/how-to/tools/agent-to-agent)
- [Foundry: enable incoming A2A (agent cards, Entra-only, text-only, JSON-RPC on v1.0)](https://learn.microsoft.com/en-us/azure/foundry/agents/how-to/enable-agent-to-agent-endpoint)
- [Agent Framework: host agents with A2A (prerelease packages)](https://learn.microsoft.com/en-us/agent-framework/integrations/a2a)
- [A2A protocol specification 1.0 (agent card signing, authentication, task states)](https://a2a-protocol.org/latest/specification/)
- [Key Vault key types, algorithms and operations (sign hash, no export)](https://learn.microsoft.com/en-us/azure/key-vault/keys/about-keys-details)
- [Immutable storage for Blob data (locked time-based retention, SEC 17a-4(f))](https://learn.microsoft.com/en-us/azure/storage/blobs/immutable-storage-overview)
- [Run an evaluation in GitHub Actions (ai-agent-evals, azd ai eval gate)](https://learn.microsoft.com/en-us/azure/foundry/how-to/evaluation-github-action)
- [Working with Azure OpenAI models (version upgrade policies)](https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/working-with-models)
- [Retry pattern (idempotency and lost responses)](https://learn.microsoft.com/en-us/azure/architecture/patterns/retry)
- [Agent Framework middleware (function middleware)](https://learn.microsoft.com/en-us/agent-framework/agents/middleware/)
- [MCP specification: tools (isError, outputSchema, untrusted annotations)](https://modelcontextprotocol.io/specification/2025-11-25/server/tools)
- [Connect agents to MCP server endpoints (Foundry)](https://learn.microsoft.com/en-us/azure/foundry/agents/how-to/tools/model-context-protocol)
- [Set up MCP server authentication (Foundry)](https://learn.microsoft.com/en-us/azure/foundry/agents/how-to/mcp-authentication)
- [MCP specification 2026-07-28: key changes](https://modelcontextprotocol.io/specification/2026-07-28/changelog)
- [MCP specification 2026-07-28: overview and statelessness](https://modelcontextprotocol.io/specification/2026-07-28/basic/index)
- [MCP specification 2026-07-28: Streamable HTTP transport](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/streamable-http)
- [MCP specification 2026-07-28: authorization](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization)
- [MCP security best practices: token passthrough, confused deputy, state handles](https://modelcontextprotocol.io/specification/draft/basic/security_best_practices)
- [Expose a REST API as an MCP server in API Management](https://learn.microsoft.com/en-us/azure/api-management/export-rest-mcp-server)
- [Expose and govern an existing MCP server in API Management](https://learn.microsoft.com/en-us/azure/api-management/expose-existing-mcp-server)
- [Inventory and discover MCP servers in API Center](https://learn.microsoft.com/en-us/azure/api-center/register-discover-mcp-server)
- [Access tokens in the Microsoft identity platform](https://learn.microsoft.com/en-us/entra/identity-platform/access-tokens)
- [Refresh tokens in the Microsoft identity platform](https://learn.microsoft.com/en-us/entra/identity-platform/refresh-tokens)
- [Microsoft identity platform On-Behalf-Of flow](https://learn.microsoft.com/en-us/entra/identity-platform/v2-oauth2-on-behalf-of-flow)
- [Continuous access evaluation in Microsoft Entra](https://learn.microsoft.com/en-us/entra/identity/conditional-access/concept-continuous-access-evaluation)
- [What is the Azure MCP Server? (local server intended for developer use, RBAC)](https://learn.microsoft.com/en-us/azure/developer/azure-mcp-server/overview)
- [Azure MCP Server tools (start parameters, read-only, namespace, elicitation, tool annotations)](https://learn.microsoft.com/en-us/azure/developer/azure-mcp-server/tools)
- [Deploy a self-hosted remote Azure MCP Server for Microsoft Foundry (Container Apps, Entra app role, managed identity)](https://learn.microsoft.com/en-us/azure/developer/azure-mcp-server/how-to/deploy-remote-mcp-server-microsoft-foundry)
- [azmcp command reference (server start options, outgoing auth strategy, sql db update annotations)](https://github.com/microsoft/mcp/blob/main/servers/Azure.Mcp.Server/docs/azmcp-commands.md)
- [Lock Azure resources (ReadOnly vs CanNotDelete, control plane only, who can manage locks)](https://learn.microsoft.com/en-us/azure/azure-resource-manager/management/lock-resources)
- [Prompt Shields (user prompt vs document attacks, document detection off by default, language note)](https://learn.microsoft.com/en-us/azure/ai-services/content-safety/concepts/jailbreak-detection)
- [Use the Azure OpenAI Responses API (chaining, compaction, compact_threshold, input items)](https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/responses)
- [Azure OpenAI Responses REST reference (incomplete_details reasons, conversation, context_management)](https://learn.microsoft.com/en-us/rest/api/microsoft-foundry/azureopenai/responses)
- [OpenAI Responses API reference (truncation auto vs disabled, deprecated; incomplete_details)](https://developers.openai.com/api/reference/resources/responses/methods/create)
- [OpenAI conversation state guide (chained input tokens billed, Conversations API)](https://developers.openai.com/api/docs/guides/conversation-state)
- [What is memory in Foundry Agent Service (preview, extraction, security risks, quotas)](https://learn.microsoft.com/en-us/azure/foundry/agents/concepts/what-is-memory)
- [Create and use memory in Foundry Agent Service (scope, x-memory-user-id, TTL, delete scope, best practices)](https://learn.microsoft.com/en-us/azure/foundry/agents/how-to/memory-usage)
- [Delete items by partition key value in Azure Cosmos DB (preview, hierarchical key and backup limitations)](https://learn.microsoft.com/en-us/azure/cosmos-db/how-to-delete-by-partition-key)
- [Azure Cosmos DB hierarchical partition keys](https://learn.microsoft.com/en-us/azure/cosmos-db/hierarchical-partition-keys)
- [Integrated vector store in Azure Cosmos DB (flat, quantizedFlat, diskANN, limits)](https://learn.microsoft.com/en-us/azure/cosmos-db/vector-search)
- [Multitenancy and vector search in Azure Cosmos DB (partition key per tenant, quantizedFlat for partition-scoped queries)](https://learn.microsoft.com/en-us/azure/cosmos-db/multi-tenancy-vector-search)
- [Request units in Azure Cosmos DB (1 KB point read is 1 RU)](https://learn.microsoft.com/en-us/azure/cosmos-db/request-units)
- [Guardrails and controls overview in Microsoft Foundry (intervention points, agent applicability, annotate vs block, inheritance)](https://learn.microsoft.com/en-us/azure/foundry/guardrails/guardrails-overview)
- [Default safety policies in Microsoft Foundry (DefaultV2, document attacks off by default)](https://learn.microsoft.com/en-us/azure/foundry/guardrails/default-safety-policies)
- [Content Safety region availability, input limits and language considerations](https://learn.microsoft.com/en-us/azure/ai-services/content-safety/region-availability)
- [What is Azure AI Content Safety? (language support, query rates)](https://learn.microsoft.com/en-us/azure/ai-services/content-safety/overview)
- [AI Red Teaming Agent concepts (attack strategies incl. Crescendo, agentic risks, XPIA, limitations)](https://learn.microsoft.com/en-us/azure/foundry/concepts/ai-red-teaming-agent)
- [Run the AI Red Teaming Agent locally (supported languages, custom seed prompts, strategies)](https://learn.microsoft.com/en-us/azure/foundry/how-to/develop/run-scans-ai-red-teaming-agent)
- [Agent Framework tool approval (approval_mode always_require)](https://learn.microsoft.com/en-us/agent-framework/agents/tools/tool-approval)
- [Quickstart: Prompt Shields REST (shieldPrompt, userPromptAnalysis, documentsAnalysis, attackDetected)](https://learn.microsoft.com/en-us/azure/ai-services/content-safety/quickstart-jailbreak)
- [Groundedness detection concepts (retirement, Foundry evaluation tooling or customer-owned validation, English only)](https://learn.microsoft.com/en-us/azure/ai-services/content-safety/concepts/groundedness)
- [APIM named values (Key Vault secrets refreshed within four hours)](https://learn.microsoft.com/en-us/azure/api-management/api-management-howto-properties)
- [Content filtering for Foundry Models, classic (HTTP 400 on filtered prompt, finish_reason content_filter)](https://learn.microsoft.com/en-us/azure/foundry-classic/foundry-models/concepts/content-filter)
- [Foundry built-in evaluators (Groundedness 1-5 LLM judge, Groundedness Pro uses Content Safety)](https://learn.microsoft.com/en-us/azure/foundry/concepts/built-in-evaluators)
- [Continuous evaluation for agents, classic (sampled live traffic)](https://learn.microsoft.com/en-us/azure/foundry-classic/how-to/continuous-evaluation-agents)
- [OWASP LLM07:2025 System Prompt Leakage](https://genai.owasp.org/llmrisk/llm072025-system-prompt-leakage/)
- [Microsoft Entra Agent ID key concepts (blueprints, agent identities, traditional service principals not recommended, interactive OBO vs autonomous)](https://learn.microsoft.com/en-us/entra/agent-id/key-concepts)
- [Best practices for Microsoft Entra Agent ID (distinct identities, mandatory sponsor, managed identity credentials, access reviews)](https://learn.microsoft.com/en-us/entra/agent-id/best-practices-agent-id)
- [What is Microsoft Entra Agent ID? (availability, Agent 365 for security features)](https://learn.microsoft.com/en-us/entra/agent-id/what-is-microsoft-entra-agent-id)
- [Agent identity concepts in Microsoft Foundry (per-agent identity at creation, OBO preview, role assignments don't transfer, sign-in logs)](https://learn.microsoft.com/en-us/azure/foundry/agents/concepts/agent-identity)
- [FunctionInvokingChatClient.MaximumIterationsPerRequest](https://learn.microsoft.com/en-us/dotnet/api/microsoft.extensions.ai.functioninvokingchatclient.maximumiterationsperrequest)
- [MCP specification: tools (2025-06-18)](https://modelcontextprotocol.io/specification/2025-06-18/server/tools)
- [MCP specification: schema reference, ToolAnnotations](https://modelcontextprotocol.io/specification/2025-06-18/schema)
- [Azure Policy denyAction effect](https://learn.microsoft.com/en-us/azure/governance/policy/concepts/effect-deny-action)
- [Understand Cost Management data](https://learn.microsoft.com/en-us/azure/cost-management-billing/costs/understand-cost-mgt-data)
- [APIM llm-token-limit policy](https://learn.microsoft.com/en-us/azure/api-management/llm-token-limit-policy)
- [APIM llm-emit-token-metric policy](https://learn.microsoft.com/en-us/azure/api-management/llm-emit-token-metric-policy)
- [Create Azure Monitor metric alert rules](https://learn.microsoft.com/en-us/azure/azure-monitor/alerts/alerts-create-metric-alert-rule)
- [Prompt caching with Azure OpenAI in Foundry Models](https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/prompt-caching)
- [OpenTelemetry GenAI attribute registry (deprecated and moved attributes)](https://opentelemetry.io/docs/specs/semconv/registry/attributes/gen-ai/)
- [OpenTelemetry semantic conventions v1.37.0: GenAI spans transition plan](https://github.com/open-telemetry/semantic-conventions/blob/v1.37.0/docs/gen-ai/gen-ai-spans.md)
- [OpenTelemetry GenAI semantic conventions repository: client inference spans](https://github.com/open-telemetry/semantic-conventions-genai/blob/main/docs/gen-ai/client-inference.md)
- [Semantic Kernel observability](https://learn.microsoft.com/en-us/semantic-kernel/concepts/enterprise-readiness/observability/)
- [Model router in Microsoft Foundry: routing modes, pricing, limitations](https://learn.microsoft.com/en-us/azure/foundry/openai/concepts/model-router)
- [Model router supported models, regions and versions](https://learn.microsoft.com/en-us/azure/foundry/openai/concepts/model-router-models)
- [Call model router with Responses, Chat Completions or Messages](https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/model-router-apis)
- [ApiManagementGatewayLlmLog table reference](https://learn.microsoft.com/en-us/azure/azure-monitor/reference/tables/apimanagementgatewayllmlog)
- [Log token usage, prompts and completions for LLM APIs in APIM](https://learn.microsoft.com/en-us/azure/api-management/api-management-howto-llm-logs)
- [European Commission: AI Act regulatory framework and timeline](https://digital-strategy.ec.europa.eu/en/policies/regulatory-framework-ai)
- [AI Act Service Desk: Article 113, entry into force and application](https://ai-act-service-desk.ec.europa.eu/en/ai-act/article-113)
- [AI Act Service Desk: Annex III, high-risk AI systems](https://ai-act-service-desk.ec.europa.eu/en/ai-act/annex-3)
- [AI Act Service Desk: Article 6, classification rules for high-risk systems](https://ai-act-service-desk.ec.europa.eu/en/ai-act/article-6)
- [AI Act Service Desk: Article 26, obligations of deployers](https://ai-act-service-desk.ec.europa.eu/en/ai-act/article-26)
- [AI Act Service Desk: Article 86, right to explanation](https://ai-act-service-desk.ec.europa.eu/en/ai-act/article-86)
- [EUR-Lex: Regulation (EU) 2026/1744, the Digital Omnibus on AI](https://eur-lex.europa.eu/eli/reg/2026/1744/oj?locale=en)
- [EUR-Lex: Regulation (EU) 2016/679, GDPR (Article 22)](https://eur-lex.europa.eu/eli/reg/2016/679/oj)
- [Agent Registry in Microsoft 365 admin center](https://learn.microsoft.com/en-us/microsoft-365/admin/manage/agent-registry)
- [Governing agent identities and access in Entra ID Governance](https://learn.microsoft.com/en-us/entra/id-governance/agent-id-governance-overview)
- [Entra Agent ID owners, sponsors and managers](https://learn.microsoft.com/en-us/entra/agent-id/agent-owners-sponsors-managers)
- [Power Platform inventory](https://learn.microsoft.com/en-us/power-platform/admin/power-platform-inventory)
- [Manage agents at scale in Foundry Control Plane](https://learn.microsoft.com/en-us/azure/foundry/control-plane/how-to-manage-agents)
- [Observability in generative AI: continuous evaluation and scheduled red teaming](https://learn.microsoft.com/en-us/azure/foundry/concepts/observability)
