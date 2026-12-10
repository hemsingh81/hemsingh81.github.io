---
title: Module 7 answers · Enterprise GenAI, LLMs & RAG Architectures (Q301–Q350)
track: Solution Architect Interview Encyclopedia
date: 2026-12-10
summary: Full architectural answers to the Module 7 scenarios on model and API migrations, deployment types and token throttling, multi-region routing, streaming and caching, RAG ingestion and retrieval, grounding, evaluation and fine-tuning, each with the root cause, the production fix, the trade-offs and a bar-raiser follow-up.
---

## In short

This page holds the full answers to Module 7 of the [Solution Architect Interview Encyclopedia](#sa-index-2). The questions cover model and API migrations forced by retirements; deployment types, capacity, token throttling and multi-region routing; streaming latency, prompt caching and semantic caching; RAG ingestion, chunking, permissions and freshness; retrieval and grounding with Foundry IQ agentic retrieval; and hallucination mitigation, evaluation and fine-tuning versus RAG.

**All 50 answers are here: Q301–Q350.** The titles are also listed in [Index Part 2](#sa-index-2/h-module-7-enterprise-genai-llms-rag-architectures-q301-q350), and the next module continues in [Module 8 answers](#sa-m08). Earlier modules: [Module 1 answers](#sa-m01) (compute and serverless), [Module 2 answers](#sa-m02) (AKS and containers), [Module 3 answers](#sa-m03) (cloud networking and hybrid), [Module 4 answers](#sa-m04) (edge, load balancing and API gateways), [Module 5 answers](#sa-m05) (microservices and distributed patterns) and [Module 6 answers](#sa-m06) (messaging and event streaming).

Model names, API behaviour, retirement dates and limits were checked against Microsoft Learn in December 2026, and the pages relied on are listed under Sources. Models and APIs change fast in this area: anything that could not be confirmed is marked "check the current docs" or "shape only". All companies and numbers in the scenarios are invented.

## How each answer is built

| Part | What you get |
|---|---|
| **Scenario** | The production situation, word for word from the index. |
| **1. Root cause / core challenge** | What is really happening, the hidden limit or coupling, and how to prove it with a metric, log or query. |
| **2. Production architectural fix** | Mitigate first, then the durable fix, then the guardrail, with the exact Azure settings and a short snippet where it helps. |
| **3. Key trade-offs** | What the fix costs and when you would choose differently. |
| **Follow-up** | The bar-raiser's next question, with a 2–3 sentence answer. |

> **Interview tip:** Answer out loud before you read. Spend 30 seconds on the root cause and how you would prove it, two minutes on the fix in order, and 30 seconds on trade-offs. Interviewers notice when you jump to a bigger SKU before naming the real limit.

## Models, APIs and retirement-driven migrations (Q301–Q308)

### Q301. Persisted reasoning quadruples tutor input tokens

> **Scenario.** A tutoring platform moved its multi-turn maths tutor from o3 to gpt-5.6-sol on the Responses API ahead of the o-series retirement. By turn 12, each request carries four times the input tokens it did on o3, far more than the visible conversation explains. What is being carried between turns, and which controls do you change?

#### Architectural answer

**1. Root cause / core challenge**

The model now replays its own hidden thinking. Learn's retirement schedule lists o3 as retired on 19 November 2026, with gpt-5.6-sol as its replacement. Two things grow a chained conversation:

- **The chain itself.** With `previous_response_id`, the service rebuilds every earlier input and output item. OpenAI's conversation-state guide says all previous input tokens in the chain are billed as input. That was also true on o3, so it doesn't explain the jump.
- **Earlier turns' reasoning items.** This is new. The `reasoning.context` parameter controls which stored reasoning items are rendered into the next request. GPT-5.6 models default to `all_turns`. Earlier models support only `auto` and `current_turn`. Learn warns that after upgrading to GPT-5.6 you should "expect higher token consumption on multi-turn conversations even when your code doesn't change".

A maths tutor reasons hard, and Learn says one request can spend from a few hundred to tens of thousands of reasoning tokens. By turn 12, eleven turns of reasoning sit in front of the student's question, though none of it is visible. If the tutor uses code interpreter or functions, their call and output items build up in the chain too.

To prove it:

- Log `usage.input_tokens`, `input_tokens_details.cached_tokens` and `output_tokens_details.reasoning_tokens` for every turn.
- Each response reports the mode it actually used in its `reasoning.context` field. Expect `all_turns`.
- Replay ten recorded 12-turn sessions twice, once with `current_turn` and once with `all_turns`. If the difference in input tokens roughly matches the summed reasoning tokens of turns 1 to 11, you've found the gap.

```mermaid
sequenceDiagram
  participant App as Tutor app
  participant R as Responses API
  App->>R: Turn 1, question only
  R-->>App: Answer plus a hidden reasoning item
  App->>R: Turn 2 with previous_response_id
  Note over R: all_turns renders turn 1 reasoning into the input
  App->>R: Turn 12 with previous_response_id
  Note over R: Eleven reasoning items plus the visible history are input tokens
```

**2. Production architectural fix**

1. **Restore the o3 baseline now.** Send `reasoning.context: "current_turn"` explicitly on every request. Don't rely on `auto`, which means "the model's default".
2. **Earn back `all_turns` where it helps.** Run both modes against a golden set of multi-step dialogues. Keep `all_turns` only while the student is working through the same problem, and switch to `current_turn` when a new problem starts. Learn notes that `current_turn` reduces the rendered context while still leaving older items in the payload.
3. **Right-size the thinking.** Use a lower `reasoning.effort` for hints and encouragement, and a higher one for a new proof. Accepted values vary by model, so check the model's support table.
4. **Bound the chain.** Enable server-side compaction, which is `context_management` with a `compact_threshold`, or call `/responses/compact` at problem boundaries. Learn says the compaction item carries the essential prior state and reasoning forward in fewer tokens. With `previous_response_id`, pass only the new message and don't prune by hand.
5. **Keep the prefix cacheable.** Put the system prompt and syllabus first, then append-only history. On GPT-5.6, cache writes can also be billed, so watch `cache_write_tokens` against `cached_tokens`.
6. **Add guardrails.** Set a per-conversation token budget. Alert on the input-token slope per turn, and add a CI cost gate that replays a 12-turn transcript.

```python
# Shape only: check current parameter names in the Responses reference
resp = client.responses.create(
    model="tutor-gpt56-sol",               # deployment name
    previous_response_id=prev_id,
    input=student_message,                 # new turn only
    reasoning={"effort": effort_for(turn_kind), "context": "current_turn"},
    max_output_tokens=12000,
)
u = resp.usage
log(turn, u.input_tokens, u.input_tokens_details.cached_tokens,
    u.output_tokens_details.reasoning_tokens, resp.reasoning.context)
```

**3. Key trade-offs**

- **`current_turn` everywhere** gives the cheapest and most predictable bill. A multi-step proof may lose continuity, so the model re-derives earlier steps and can spend more reasoning on the current turn.
- **Compaction** caps growth, but the compacted item is opaque. You can't audit what was kept.
- **Lower effort** cuts cost and latency, but it risks wrong maths on hard problems. Gate it by turn type, using evaluation evidence.
- **Owning the state** (`store` false, replaying encrypted reasoning items) gives you full control over what is replayed. In return you take on storage and replay logic.

#### Follow-up question and quick answer

> **Follow-up:** Won't prompt caching absorb most of this growth anyway?
>
> **Quick answer:** It softens it. Cache reads are discounted and faster when the prefix is identical, and append-only history usually is. But cached tokens still fill the context window, GPT-5.6 cache writes can be billed, and a student who pauses longer than the cache lifetime pays full price on the next turn. Cap the growth first, then let caching discount what remains.

> 🔗 **Go deeper:** [Reasoning tokens: the invisible meter](#azure-tokens-cost/h-reasoning-tokens-the-invisible-meter) · [Context trimming and prompt compression](#llmops-finops/h-context-trimming-and-prompt-compression) · [Prompt caching: the discount for being consistent](#llmops-finops/h-prompt-caching-the-discount-for-being-consistent)

### Q302. Reasoning tokens consume the summary cap

> **Scenario.** An insurer's claims-summary service swaps a deprecated GPT-4.1 deployment for gpt-5.6-terra and renames `max_tokens` to clear the resulting 400 errors. Now 18% of summaries come back empty with a "length" finish reason, though the 1,500-token cap is unchanged. What is the root cause, and what else must change in the request?

#### Architectural answer

**1. Root cause / core challenge**

The cap means something different now. gpt-5.6-terra is a reasoning model. Learn lists `max_tokens` as unsupported for reasoning models, so the 400s were correct. The rename to `max_completion_tokens` (Chat Completions) or `max_output_tokens` (Responses) brought a new meaning: Learn says both limits cover reasoning tokens, visible output tokens and formatting tokens.

On GPT-4.1, 1,500 tokens bought 1,500 tokens of summary. Now the model thinks first, inside the same budget. On a long or contradictory claim file it can spend the whole 1,500 before writing a word. Learn says this can happen before any visible output is produced: you pay for input and reasoning tokens and receive no answer. Chat Completions reports `finish_reason: "length"`. The Responses API reports `status: "incomplete"` with reason `max_output_tokens`. The 18% are your hardest claims, the ones where the model reasons most.

The second failure is in the code: it treated an empty string as a summary rather than checking the status.

To prove it:

- For the empty responses, `completion_tokens_details.reasoning_tokens` should be close to `completion_tokens`, which is close to 1,500.
- Plot reasoning tokens against claim length. The empties should cluster at the top.
- Re-run that 18% sample with a large cap and record how many reasoning and visible tokens each claim really needs.

**2. Production architectural fix**

1. **Stop shipping empties today.** Check `finish_reason` or `status` on every call. On "length" or "incomplete", retry once with a larger cap and lower effort, then fall back to the human queue. Never write an empty summary to the claim file.
2. **Re-size the cap from data.** Learn suggests reserving at least 25,000 tokens for reasoning plus output while you learn the workload, then tuning down. Set the cap to the p99 of reasoning tokens plus the p99 of visible tokens, with headroom. For example, 3,000 + 900 gives a cap of about 6,000 (illustrative). The cap is now a cost guard, not a length control.
3. **Control length with the right knobs.** Use the `verbosity` setting (`low`, `medium` or `high`) and an explicit word limit in the instructions.
4. **Set `reasoning_effort` deliberately.** Summarisation rarely needs deep thought, so start at `low`. GPT-5.6 models also accept `none`, which turns reasoning off: a fair test for this route, judged against your evaluation set. Learn doesn't list a default for gpt-5.6-terra, so send the value explicitly.
5. **Remove the other unsupported parameters.** Learn lists `temperature`, `top_p`, `presence_penalty`, `frequency_penalty`, `logprobs`, `top_logprobs` and `logit_bias` as unsupported on reasoning models other than GPT-6 Astra. A shared client that still sends them will fail.
6. **Fix the message roles.** Developer messages are functionally the same as system messages, but don't send both in one request.
7. **Prefer the Responses API.** On Chat Completions, gpt-5.6 models support function tools only when `reasoning_effort` is `none` or not sent. If summaries ever call tools, that path breaks.
8. **Add guardrails.** Track the incomplete rate and the reasoning-to-output ratio per route. Add a CI case with the longest real claim files.

```python
# Responses API, shape only: confirm the names in the reasoning-models guide
resp = client.responses.create(
    model="claims-gpt56-terra",
    instructions="Summarise the claim in at most 200 words. Cite policy clauses.",
    input=claim_text,
    reasoning={"effort": "low"},
    text={"verbosity": "low"},
    max_output_tokens=6000,          # covers reasoning + visible output
)
if resp.status != "completed" or not resp.output_text.strip():
    resp = retry_with(cap=12000, effort="none") or route_to_human(claim_id)
```

**3. Key trade-offs**

| Choice | Gain | Cost |
| --- | --- | --- |
| Larger cap | No empties | Reasoning tokens are billed as output, so hard claims cost more |
| `low` or `none` effort | Faster, cheaper, fits the old cap | Can miss contradictions in complex claims |
| Retry on incomplete | Recovers the tail | Pays twice for the first attempt |
| Stay on GPT-4.1 for now | No change | Learn lists its retirement as 14 April 2027 with no named replacement, so you only defer the work |

#### Follow-up question and quick answer

> **Follow-up:** Why not set `reasoning_effort` to `none` and keep the 1,500 cap untouched?
>
> **Quick answer:** It's a legitimate option on GPT-5.6. With no reasoning tokens, the cap means visible output again. But you lose reasoning on exactly the messy claims that need it. Decide per route from a scored comparison on the golden set, and keep the incomplete-status check either way.

> 🔗 **Go deeper:** [Reasoning tokens: the invisible meter](#azure-tokens-cost/h-reasoning-tokens-the-invisible-meter) · [8. Reasoning models vs chat models](#rag-llm-internals/h-8-reasoning-models-vs-chat-models) · [9. Per-route reasoning effort, with model capabilities](#rag-context-engineering/h-9-per-route-reasoning-effort-with-model-capabilities)

### Q303. Letting GPT-4o auto-upgrade to gpt-5.1

> **Scenario.** A retailer's product-copy generator runs on a GPT-4o Global Standard deployment that will auto-upgrade to gpt-5.1 when its version retires in 2027, and the team plans to let it. A trial run already fails 22% of the regression suite. Which behaviour and default changes explain that, and what is your upgrade plan?

#### Architectural answer

**1. Root cause / core challenge**

The safety net is a different product. Learn's schedule retires gpt-4o 2024-05-13 on 14 January 2027, and 2024-08-06 and 2024-11-20 on 14 April 2027. Its replacement is gpt-5.1. Global Standard and Data Zone Standard deployments auto-upgrade at retirement, while provisioned ones don't. Learn's migration guide calls auto-upgrade a safety net, not a migration plan.

The 22% is a jump between model families. It has three layers.

- **Contract changes.** gpt-5.1 sits in Learn's reasoning-model tables. Reasoning models reject `temperature`, `top_p`, the penalties, `logit_bias` and `max_tokens`. A copy generator that tunes temperature for variety will get 400s on those code paths. Check gpt-5.1's own support table before you assume which apply.
- **Default changes.** Learn notes that gpt-5.1's `reasoning_effort` defaults to `none`, so it doesn't reason unless asked. Output length is governed by a `verbosity` setting that GPT-4o didn't have.
- **Behaviour changes.** Learn warns that a new model can quietly change tone, formatting, JSON shape, latency, cost and tool-calling behaviour. Brand voice, length limits, banned claims and structured fields all fail as assertions without any HTTP error.

There is also a trap in the timing. The schedule lists gpt-5.1's own retirement as 13 July 2027. Auto-upgrading in January or April buys only three to six months before the next forced move.

To prove it, bucket the failing cases: HTTP 400 by parameter, schema or format failures, length outliers, and style or judge failures. Learn advises replaying the workload unchanged first, so you separate what the model changed from what you changed.

**2. Production architectural fix**

1. **Choose the target; don't inherit it.** Learn says the listed replacement doesn't restrict which model you migrate to manually. Shortlist gpt-5.1 and a longer-lived model from the schedule, and compare quality, latency and cost on your own traffic.
2. **Build the candidate side by side.** Create a new deployment and leave GPT-4o serving. Keep `versionUpgradeOption` on GPT-4o at `OnceCurrentVersionExpired` as a last resort. `NoAutoUpgrade` would turn a missed date into a hard outage.
3. **Adapt the request, not just the prompt.**
   - Remove unsupported parameters.
   - Set `reasoning_effort` explicitly, probably `none` or `low` for copy.
   - Set `verbosity`, and move style rules into a developer message.
   - Replace temperature-driven variety with explicit variant instructions.
   - Enforce structured outputs for product fields.
   - Record every change.
4. **Gate on a frozen golden set.** First score GPT-4o as the source baseline, then score the candidate on the same set. Gate on paired non-inferiority per category (brand voice, compliance claims, length, schema), not on one average.
5. **Roll out in stages.**
   - **Shadow:** generate on production inputs without publishing.
   - **Canary:** weighted routing at the gateway (5%, 25%, 100%) with automated rollback.
   - **Rollback corridor:** keep GPT-4o reachable until its retirement date.
6. **Add guardrails.** Query the Models API in CI and fail the build within 120 days of a dependency's `deprecation.inference` date. Route Service Health retirement advisories to the owning team.

```bicep
// Shape only: check the API version and SKU names for your region
resource candidate 'Microsoft.CognitiveServices/accounts/deployments@2024-10-01' = {
  parent: aoai
  name: 'copy-next'
  sku: { name: 'GlobalStandard', capacity: 200 }   // illustrative capacity
  properties: {
    model: { format: 'OpenAI', name: 'gpt-5.1', version: '2025-11-13' }
    versionUpgradeOption: 'OnceCurrentVersionExpired'
  }
}
```

**3. Key trade-offs**

- **Letting auto-upgrade happen** is zero effort, but a 22% regression ships on a date Microsoft picks, region by region.
- **Migrating early to a newer family** costs another evaluation cycle now. It avoids a second forced migration by July 2027.
- **Shadow before canary** doubles token spend for the shadow window, but no shopper ever sees a bad description.
- **Choose differently** if the copy is low-risk and the failures are mostly cosmetic. Fix the parameters, accept the style shift and let the upgrade run.

#### Follow-up question and quick answer

> **Follow-up:** Why not set `NoAutoUpgrade` so nothing ever changes underneath you?
>
> **Quick answer:** Because at retirement the deployment stops serving and returns errors (Learn's lifecycle page says `410 Gone`). You trade a silent behaviour change for a hard outage. Pin deliberately with your own migration calendar, and keep auto-upgrade as the safety net you never intend to use.

> 🔗 **Go deeper:** [Pinning the model, and the deprecation calendar](#llmops-cicd-gates/h-pinning-the-model-and-the-deprecation-calendar) · [Canary: rolling out a new foundation model](#llmops-cicd-gates/h-canary-rolling-out-a-new-foundation-model) · [What makes a set "golden"](#llmops-golden-datasets/h-what-makes-a-set-golden)

### Q304. Assistants threads to Responses and Foundry IQ

> **Scenario.** A legal-research SaaS built document Q&A for 9,000 customer workspaces on the Assistants API, using threads and file search, and that API is now retired. How do you re-platform onto the Responses API and a Foundry IQ knowledge base, where does conversation state live now, and what do you migrate versus rebuild?

#### Architectural answer

**1. Root cause / core challenge**

The Assistants API hid three subsystems behind one SDK, and each now needs its own home. Learn's Assistants page now marks the API as retired and points to Foundry Agent Service.

- **State.** Threads stored messages server-side and, Learn says, handled truncation to fit the context window.
- **Retrieval.** File search over vector stores parsed, chunked, embedded, rewrote queries and reranked.
- **Orchestration.** Runs were asynchronous and polled.

Learn's mapping is: threads become **conversations**, runs become **responses**, and assistants become versioned **agents**. A conversation stores items: messages, tool calls and tool outputs. Retrieval moves to a **Foundry IQ knowledge base**. Learn now presents Azure AI Search as Foundry IQ. Agents call it through the `knowledge_base_retrieve` MCP tool, and it returns citations and enforces permissions at query time.

The hard part is isolating 9,000 tenants of privileged material, which per-workspace vector stores did implicitly.

Learn says the migration tool converts code constructs but not state data: past runs, threads and messages stay behind. Inventory what history you exported before retirement. If no read path remains, old threads exist only in your own logs.

```mermaid
flowchart LR
  U["Lawyer in workspace"] --> APP["App tier<br/>derives tenant and user token"]
  APP --> AG["Foundry Agent Service<br/>Responses plus conversations"]
  AG --> ST["Azure Cosmos DB<br/>conversation state, BYO"]
  AG --> KB["Foundry IQ knowledge base<br/>knowledge_base_retrieve over MCP"]
  KB --> SH["Shared indexes by cohort<br/>tenant filter plus ACL"]
  KB --> DED["Dedicated index<br/>for large tenants"]
  SRC["Storage Account<br/>documents of record"] --> IDX["Indexer<br/>chunk and embed"]
  IDX --> SH
  IDX --> DED
```

**2. Production architectural fix**

1. **Decide where state lives.** Use conversations in Agent Service **standard setup** with your own Azure Cosmos DB, so state stays in your subscription. Keep a catalogue mapping each conversation to its tenant for retention and deletion. If privilege rules demand full control, run `store` false and keep history in your own database.
2. **Re-ingest; don't port vector stores.** Rebuild indexes from the document store of record. Don't assume Assistants-era file IDs or vector stores carry over, because Learn doesn't say they do.
3. **Re-baseline retrieval quality.** File search defaults were 800-token chunks with 400 overlap, `text-embedding-3-large` at 256 dimensions, and 20 chunks in context. Your index's chunking, hybrid search and semantic ranker will behave differently, so compare on a golden set of legal questions.
4. **Choose the isolation model.** Learn's multitenancy guidance offers four:
   - **Index per tenant.** 9,000 indexes exceeds most tiers. S3 HD hosts far more indexes than other tiers, but check its limits.
   - **Service per tenant.** Too many services to run.
   - **Shared index with a tenant field.** Scoring statistics aren't tenant-scoped, so one tenant's documents affect another's relevance.
   - **Hybrid.** Large or contract-isolated tenants get dedicated indexes. The long tail shares cohort indexes. A placement catalogue routes each request.
5. **Enforce tenancy in the trusted tier.**
   - The app derives `tenantId` from the token and passes it as `filterAddOn`. Learn says this is ANDed with the knowledge source's `baseFilter`.
   - Matter-level ACLs ride on `x-ms-query-source-authorization` with the user's token, set per request through structured inputs.
   - Never accept a tenant ID from the client.
6. **Migrate definitions with the tool.** Move instructions to `create_version` agents. Replace polling with `responses.create`, using background mode for long jobs.
7. **Rebuild citations.** Annotation formats changed, so validate every reference against what the user may see.
8. **Add guardrails.** Run cross-tenant canary leak tests in CI, cap tokens per tenant, and require evaluation sign-off before each cohort moves.

**3. Key trade-offs**

| Option | Gain | Cost |
| --- | --- | --- |
| Shared cohort indexes | Density, fewer services | Filter discipline, shared relevance statistics |
| Dedicated indexes | Strong isolation, own schema | Index limits, and indexes can't be moved between services |
| New file search with vector stores | Closest to Assistants | One vector store per agent and per conversation, and conversation stores expire after seven days of inactivity |
| Own history with `store` false | Full retention control | You build storage, replay and deletion |

#### Follow-up question and quick answer

> **Follow-up:** A workspace cancels and demands erasure of everything. What do you delete?
>
> **Quick answer:** Use the placement catalogue. Delete the tenant's documents from its cohort index by key, or drop its dedicated index. Delete the source blobs and any uploaded files. Delete every conversation in the tenant-to-conversation catalogue, and any stored responses. Then run a leak test proving no retrieval returns that tenant's content, and record the evidence for the contract.

> 🔗 **Go deeper:** [Multi-tenancy: three ways to share an index](#rag-memory-security/h-multi-tenancy-three-ways-to-share-an-index) · [Agentic retrieval in Foundry IQ (Azure AI Search)](#rag-agentic-graphrag/h-agentic-retrieval-in-foundry-iq-azure-ai-search) · [Tenant-filtered retrieval in Azure AI Search](#sec-owasp-llm/h-tenant-filtered-retrieval-in-azure-ai-search)

### Q305. Replacing On Your Data after its retirement

> **Scenario.** A public-sector helpline assistant used Azure OpenAI On Your Data, and every request has failed since its retirement on 14 October 2026. Do you rebuild retrieval in your own code over the Responses API or move to a Foundry IQ knowledge base, and what did On Your Data do implicitly that you must now own?

#### Architectural answer

**1. Root cause / core challenge**

Learn confirms that On Your Data retired on 14 October 2026. Any request carrying `data_sources` (or the older `dataSources` and `/extensions/chat/completions`) now fails. Learn adds that removing the configuration restores neither retrieval nor document-level authorisation. Migration isn't automatic.

On Your Data was a whole RAG pipeline hidden behind one parameter. Learn's token-estimation section shows what you now own:

- **Intent generation.** An extra model call turned the question and history into search intents.
- **Retrieval.** It defaulted to hybrid plus semantic search when an embedding model was configured.
- **Strictness filtering (1–5) and reranking.** It dropped low-similarity chunks, then kept the top N (3, 5, 10 or 20, default 5).
- **`inScope`, on by default.** It told the model to answer only from your documents.
- **An internal base prompt.** Your `role_information` was appended to it and truncated after a set number of tokens.
- **Citations.** Built from field mappings, including uncited references.
- **Security trimming.** It filtered on Entra group membership.

Each item was also a behaviour your users relied on, such as "I don't know" for out-of-scope questions.

**2. Production architectural fix**

1. **Contain the outage today.** Show a banner, route to human advisers, and serve a static top-50 FAQ. Pull the last captured question logs; they become your evaluation seed.
2. **Choose a Foundry IQ knowledge base called directly from the app.** For corpus Q&A, Learn's guidance is to call a Foundry IQ knowledge base directly. An agent is needed only for tools or workflows. Reuse the existing index as a search-index knowledge source.
3. **Use the GA contract.** That is `2026-10-01`, with extractive output: either `minimal` effort, or `low` effort with a planning model, which replaces intent generation. Generate the answer yourself with the Responses API, `store` false, keeping history in the app, because the knowledge base is stateless across calls. Learn's migration sample uses preview features. Learn doesn't recommend preview for production.
4. **Re-own each implicit behaviour.**
   - **Strictness** has no exact conversion. Tune a reranker threshold against evaluation results.
   - **Top N** isn't identical either. Set it explicitly.
   - **`inScope`** becomes an abstention contract: an exact "I don't know" with no citations.
   - **The base prompt** becomes your versioned developer message.
   - **Citations** become `ref_id` markers. Reject any marker that isn't in `references`.
   - **Security trimming** becomes a trusted `filterAddOn` plus the caller's token on every call, including follow-ups.
5. **Keep data inside the boundary.**
   - Deploy the planning and generation models as regional or Data Zone deployments.
   - Confirm agentic retrieval is offered in your region.
   - Lock down each outbound path separately. Learn notes that a private inbound connection doesn't protect Search's connections to models or sources.
6. **Evaluate before cut-over.** Cover answerable, out-of-scope and permission-denied questions. Measure groundedness, citation validity, abstention accuracy, latency and cost per answer. Gate the change in CI.

```http
POST {search}/knowledgebases/helpline-kb/retrieve?api-version=2026-10-01
Authorization: Bearer {app-token}
x-ms-query-source-authorization: Bearer {caller-search-token}

{ "intents": [{ "type": "semantic", "search": "council tax reduction for carers" }],
  "retrievalReasoningEffort": { "kind": "minimal" },
  "outputMode": "extractiveData",
  "knowledgeSourceParams": [{ "knowledgeSourceName": "helpline-index", "kind": "searchIndex",
      "includeReferences": true, "filterAddOn": "audience eq 'public'" }] }
```

Treat the `filterAddOn` placement as shape only, and check it against the current reference.

**3. Key trade-offs**

| Option | Choose when | Cost |
| --- | --- | --- |
| Knowledge base, extractive, own generation | Default here: managed planning and reranking, your prompt, your abstention and residency choices | Two hops, token-billed retrieval |
| Knowledge base with answer synthesis | You want the fewest moving parts | Less control over wording and citations |
| Own code over Azure AI Search | Agentic retrieval isn't in your region, or you need scoring profiles (knowledge-base retrieval doesn't honour them) | You rebuild query rewriting and reranking logic |

#### Follow-up question and quick answer

> **Follow-up:** Answer quality dropped against what callers remember. How do you show whether the migration caused it?
>
> **Quick answer:** Replay the captured pre-retirement questions through the new path and score them with the same rubric. Then separate the failures. Retrieval misses (the right chunk absent from `references`) point to threshold or chunking. Grounded but wrong answers point to the prompt. Without pre-retirement captures, build the baseline now from human-labelled calls.

> 🔗 **Go deeper:** [The security-trimming pattern](#rag-cheatsheet/h-the-security-trimming-pattern) · [2. Agentic retrieval: calling a knowledge base](#rag-agentic-graphrag/h-2-agentic-retrieval-calling-a-knowledge-base) · [Grounding and citations you can check](#rag-context-engineering/h-grounding-and-citations-you-can-check)

### Q306. Thirty services onto the v1 API path

> **Scenario.** A media group's 30 services pin a mix of dated `api-version` strings and the deprecated Azure AI Inference SDK, and every quarterly version bump breaks two of them. How do you move the estate to the `/openai/v1` path with the standard OpenAI client and Entra token refresh, and how do you consume preview features afterwards?

#### Architectural answer

**1. Root cause / core challenge**

The estate is coupled to version strings, not to a contract. Each service picked its own dated `api-version` and its own client stack, so every bump is 30 separate upgrades, and the two that break are the ones nobody touched since the last bump.

The premise is also out of date. Learn now calls the Azure AI Inference SDK "now-retired": the classic docs give its retirement as 26 August 2026. The services on it are not deprecated; they are running on borrowed time.

The v1 API removes the moving part. Learn says the `/openai/v1/` route uses implicit versioning, so you don't pass an `api-version`. The standard `OpenAI()` client replaces `AzureOpenAI()` and handles automatic token refresh itself.

To prove the shape of the problem, inventory it:

- Grep every repo for `api-version=`, `AzureOpenAI(`, `ChatCompletionsClient`, `azure-ai-inference` and `services.ai.azure.com/models`.
- Group live traffic by service and API version from your gateway or client telemetry.
- List which services sent no `model` field. The Inference SDK allowed that on single-model endpoints; the OpenAI SDK always needs the deployment name.

**2. Production architectural fix**

1. **Move the Inference SDK services first.** They depend on a retired SDK. Learn's migration checklist: change the endpoint to `https://<resource>.openai.azure.com/openai/v1/`, always send `model`, swap `complete` for `chat.completions.create` (or Responses), and update streaming and error handling.
2. **Change the token scope.** Learn's checklist moves the scope from `https://cognitiveservices.azure.com/.default` to `https://ai.azure.com/.default`. A wrong scope is the most common first-day 401.
3. **Ship one thin client package per language.** It builds the client, owns the credential, retries and timeouts, and adds telemetry. Services stop constructing clients themselves. Each service's managed identity gets **Cognitive Services OpenAI User** on the resource.
4. **Gate with contract tests.** Record a few golden requests per service and replay them in CI against the v1 path. Assert on the fields each service actually parses. Learn warns that new response objects can be added at any time, so parse only what you need.
5. **Roll out in waves.** Use a per-service feature flag to choose the old or new client, canary 5% of traffic (illustrative), compare error rate and latency, then delete the old path.
6. **Opt into previews per feature.** Learn says preview APIs on v1 are switched on with feature-specific preview headers, or are marked by their path (for example `alpha` in `/openai/v1/fine_tuning/alpha/graders/`). The wrapper exposes previews only through an explicit allow-list, so production config shows exactly which previews are on. In .NET, Learn's samples suppress the `OPENAI001` experimental-API warning; treat that pragma as a review flag.
7. **Add a guardrail.** A lint rule fails the build on `api-version`, `AzureOpenAI(` or `azure-ai-inference`. A dependency bot bumps the OpenAI SDK, and the contract tests gate the merge. Learn notes SDK versions are separate from the API version: the Go SDK is at v3 but still calls the v1 API.

```python
# Shared wrapper, shape from Learn's v1 samples
from openai import OpenAI
from azure.identity import DefaultAzureCredential, get_bearer_token_provider

_token = get_bearer_token_provider(
    DefaultAzureCredential(), "https://ai.azure.com/.default")

def make_client(resource: str, preview_headers: dict | None = None) -> OpenAI:
    allowed = {k: v for k, v in (preview_headers or {}).items()
               if k in APPROVED_PREVIEWS}        # reviewed allow-list
    return OpenAI(
        base_url=f"https://{resource}.openai.azure.com/openai/v1/",
        api_key=_token,                          # auto-refreshing Entra token
        default_headers=allowed,
        max_retries=3, timeout=60)
```

**3. Key trade-offs**

- **Shared wrapper:** one place to fix and observe. But it becomes a dependency every team waits on, so keep it thin and version it semantically.
- **No `api-version`:** no more quarterly bumps. But you lose the "frozen surface" feeling, so contract tests and pinned SDK versions do that job now.
- **Big bang versus waves:** waves cost weeks of running two client paths. They also contain a bad change to one service.
- **Preview headers:** fine-grained opt-in. Previews can still change shape, so keep them off customer-critical paths until they go GA.

#### Follow-up question and quick answer

> **Follow-up:** Without a dated version, what stops a silent behaviour change breaking a service?
>
> **Quick answer:** Most "behaviour" changes come from the model version, not the API path, so pin model versions on each deployment and control their upgrade policy ([Q303](#sa-m07/h-q303-letting-gpt-4o-auto-upgrade-to-gpt-5-1)). For the API surface, parse only the fields you need, pin the SDK, and run the contract tests nightly against the live endpoint as well as in CI.

> 🔗 **Go deeper:** [Pinning the model, and the deprecation calendar](#llmops-cicd-gates/h-pinning-the-model-and-the-deprecation-calendar) · [1. The client, with managed identity](#rag-llm-internals/h-1-the-client-with-managed-identity)

### Q307. Leaked resource key to Entra-only access

> **Scenario.** A travel company's desktop sales tool shipped an Azure OpenAI resource key in its config file; the key leaked and burned 40 million tokens on a stranger's workload over one weekend. How do you move every client to Microsoft Entra ID with key authentication disabled, and what breaks during the cut-over?

#### Architectural answer

**1. Root cause / core challenge**

A resource key is a bearer secret for the whole resource. Learn says API keys "grant full access to the resource", are hard to scope to users or actions, and need manual rotation. Shipping it in a desktop config file published it to every laptop, and from there to the stranger.

Three things made it worse:

- **No identity.** Every caller looked the same, so there was no per-user limit and no attribution.
- **No spend alarm.** 40 million tokens over a weekend should have paged someone within the hour.
- **A desktop app is a public client.** It can never keep a secret, so "hide the key better" is not a fix.

To prove scope and timing:

- Chart token metrics by deployment over the weekend and find the start of the spike.
- If diagnostic logs were on, group requests by caller IP and user agent.
- Check the Activity log for key-listing operations, to rule out a second leak path.

**2. Production architectural fix**

1. **Contain today.** Regenerate the leaked key (`az cognitiveservices account keys regenerate` with the resource name, resource group and `--key-name key1`; shape only). This breaks the shipped tool, which is correct. Cut the deployment's TPM limit and add a budget alert. Don't assume the change is instant everywhere: test the old key until it returns 401.
2. **Move services first.** Each backend gets a managed identity with **Cognitive Services OpenAI User**. Learn's table says that role can make inference calls with Entra ID but can't view, copy or regenerate keys. Take **Cognitive Services Contributor**, which can, away from anyone who doesn't need it.
3. **Put a gateway in front of the desktop tool.** Users sign in with MSAL (authorisation code with PKCE) and get a token for your API, not for Azure OpenAI. APIM validates it, meters by user, and calls the model with its own managed identity. Don't give every salesperson the OpenAI User role directly: it works, but it exposes the model endpoint and gives you no per-user quota.
4. **Disable local auth.** Set `disableLocalAuth: true` in Bicep and assign the built-in policy "Azure AI Services resources should have key access disabled (disable local authentication)" at subscription scope. Verify with the old key: Learn says expect HTTP 401 "Access denied due to invalid subscription key or wrong API endpoint".
5. **Guard it.** Add per-user token quotas, an anomaly alert on tokens per hour, and a secret scanner on the desktop build pipeline.

```xml
<!-- APIM inbound, shape only: check the policy references; IDs are placeholders -->
<validate-azure-ad-token tenant-id="{{TENANT_ID}}">
  <client-application-ids>
    <application-id>{{SALES_TOOL_APP_ID}}</application-id>
  </client-application-ids>
  <audiences><audience>api://sales-assist</audience></audiences>
</validate-azure-ad-token>
<llm-token-limit counter-key="@(context.Request.Headers.GetValueOrDefault("Authorization","").AsJwt()?.Claims.GetValueOrDefault("oid", "anon"))"
    tokens-per-minute="20000" token-quota="2000000" token-quota-period="Monthly"
    estimate-prompt-tokens="true" />
<authentication-managed-identity resource="https://cognitiveservices.azure.com"
    output-token-variable-name="mi-token" />
<set-header name="Authorization" exists-action="override">
  <value>@("Bearer " + (string)context.Variables["mi-token"])</value>
</set-header>
```

**What breaks during the cut-over:**

- **Old desktop builds in the field.** They get 401s. Ship the gateway version first, then force an upgrade with a clear in-app message.
- **Scripts, notebooks and CI smoke tests** that send an `api-key` header. Inventory them before you flip the switch.
- **Tools and connectors that only support keys.** Put them behind APIM with their own revocable, rate-limited subscription key, or retire them.
- **Token handling bugs.** A wrong scope gives 401s. Creating a credential per request hammers Entra; reuse one credential, which caches and refreshes tokens.
- **RBAC lag.** Learn says role assignments take a few minutes, so assign roles a day ahead of the switch.
- **Developers.** Local runs now need `az login` and a role assignment.

**3. Key trade-offs**

- **Gateway hop:** it adds latency and another component to run. In return you get per-user limits, attribution and one place to revoke access.
- **Disabling keys:** this closes the whole class of leak. It also breaks key-only tools, so budget time for the long tail.
- **Direct user RBAC:** simpler, with no gateway. But there is no per-user metering, and every laptop can reach the model endpoint.
- **Propagation delay:** local-auth changes can take hours to bite. Don't treat the flag as an instant kill switch.

#### Follow-up question and quick answer

> **Follow-up:** Why not keep the key in Key Vault and have the desktop tool fetch it at start-up?
>
> **Quick answer:** The tool then needs a credential for Key Vault, and the full-access key still lands in memory on every laptop. You've moved the secret, not removed it. Only per-user tokens to a gateway give you attribution, per-user limits and instant revocation. The same lesson as the shared SAS key in [Q266](#sa-m06/h-q266-leaked-root-sas-key-shared-by-40-apps).

> 🔗 **Go deeper:** [Authorization Code with PKCE, step by step](#sec-oauth-flows/h-authorization-code-with-pkce-step-by-step) · [APIM as the AI gateway](#sec-owasp-llm/h-apim-as-the-ai-gateway) · [LLM10 Unbounded Consumption](#sec-owasp-llm/h-llm10-unbounded-consumption)

### Q308. Stateless Responses calls with store set to false

> **Scenario.** A UK bank's compliance team finds that conversations sent through the Responses API are stored by the service for 30 days by default, outside the bank's own retention controls. How do you run stateless with `store` set to false, what happens to multi-turn reasoning and `previous_response_id`, and what must you now persist yourself?

#### Architectural answer

**1. Root cause / core challenge**

Compliance read Learn correctly: "By default, response data is retained for 30 days." The Responses API persists message history so that `previous_response_id` can rebuild a chain. Learn says that store sits at rest in the Foundry resource's geography, encrypted, and deletable by the customer. But it is not under the bank's retention schedule, legal holds or deletion evidence.

So the bank's real problem is ownership, not location. It must own the conversation record, and the service must stop keeping a copy.

Going stateless changes three things:

- **Chaining stops.** Learn: "Don't use `previous_response_id` for an unstored response."
- **Reasoning context needs carrying.** Prior messages don't include the model's internal reasoning. Encrypted reasoning items carry it forward as opaque blobs.
- **Some features need storage.** Learn says background mode requires `store=true`.

To prove the current exposure, sample recent response IDs from logs and call `GET /openai/v1/responses/{id}`. If content comes back, it is stored. Count how many requests omit `store`.

**2. Production architectural fix**

1. **Stop new storage.** Set `store=False` in the shared client. Use the gateway to reject any request that carries `previous_response_id`.
2. **Clean up what exists.** Delete stored responses by ID (`DELETE /openai/v1/responses/{id}`) where you logged the IDs. The rest age out at the 30-day default.
3. **Carry the state yourself.** On each turn, send the full item list as `input`. Learn's steps are: set `store=false` and add `reasoning.encrypted_content` to `include`; keep every returned output item in its original order, including reasoning items; and pass them back on the next call. Learn adds that stateless responses now return encrypted content by default, with `include` kept for compatibility. Never edit the encrypted items.
4. **Persist in the bank's store.** Keep the transcript (user turns, model output items, tool calls and results), deployment and model version, prompt version and request IDs. Use the bank's database under its retention policy, customer-managed keys and legal-hold process. Learn says the application is "responsible for retaining it securely". The encrypted reasoning items are opaque but sensitive: store them with the transcript and expire them with it.
5. **Cap growth.** Learn says server-side compaction works with `store=false`, so long conversations don't grow without bound.
6. **Test routing.** If APIM spreads calls across resources, Learn says to validate encrypted reasoning replay across backends. `invalid_encrypted_content` points at routing.
7. **Tell compliance the limit.** Learn states that `store=false` "isn't a blanket guarantee of zero retention across every service process". Abuse monitoring can store flagged prompts and completions for human review, in the resource's geography. Modified abuse monitoring needs a Limited Access approval. Learn also says that for models made available on or after 1 November 2026, it will stop being available from a date still to be announced. Learn's data-privacy page gives no retention period for that store, so take the question to the bank's DPA review rather than inventing one.

```mermaid
sequenceDiagram
  participant App as Bank app
  participant DB as Bank transcript store
  participant R as Responses API
  App->>DB: Load items for this conversation
  App->>R: input = all items plus new turn, store false
  R-->>App: Output items incl. encrypted reasoning
  App->>DB: Append items under bank retention
  Note over R: Nothing kept for chaining, abuse monitoring rules still apply
```

**3. Key trade-offs**

| Choice | Gain | Cost |
| --- | --- | --- |
| `store=false` | The bank owns the record and its deletion | Larger requests, more app code |
| Encrypted reasoning replay | Multi-turn reasoning quality is kept | Opaque blobs to store, secure and expire |
| Losing background mode | No stored state | Long jobs need your own queue and polling |
| Modified abuse monitoring | Less service-side storage, where eligible | Approval process, and not available for newer models |

#### Follow-up question and quick answer

> **Follow-up:** Doesn't resending the whole history every turn cost more than `previous_response_id`?
>
> **Quick answer:** Not in tokens. OpenAI's conversation-state guide says every earlier input token in a chain is billed as input anyway. The extra cost is request size and your own storage. A stable, append-only prefix still benefits from prompt caching, and compaction caps the growth ([Q301](#sa-m07/h-q301-persisted-reasoning-quadruples-tutor-input-tokens)).

> 🔗 **Go deeper:** [Short-term memory: window, summary and budget](#rag-memory-security/h-short-term-memory-window-summary-and-budget) · [Forgetting: GDPR by design](#rag-memory-security/h-forgetting-gdpr-by-design) · [Immutable audit logs](#llmops-governance/h-immutable-audit-logs)

## Deployment types, capacity, token throttling and multi-region routing (Q309–Q319)

### Q309. EU residency across Global, Data Zone and regional

> **Scenario.** An EU clinic-scheduling SaaS must keep prompts and completions inside the EU. Engineering wants Global Standard for capacity and early model access; compliance wants regional Standard. Which deployment types do you choose, including Data Zone and provisioned options, and what do you give up in capacity, model availability and failover?

#### Architectural answer

**1. Root cause / core challenge**

Both camps are arguing about one word, "inside", which hides two things: where data is **processed** and where it is **stored**. Learn separates them:

- **At rest:** for all deployment types, stored data stays in the resource's Azure geography. That includes the abuse-monitoring store.
- **Processing:**
  - Global types may process in any Azure region.
  - Data Zone types process only within the Microsoft-defined zone. The EU zone follows the EU Data Boundary.
  - Standard and Regional Provisioned process within the customer-specified Azure geography.

So Global Standard fails the requirement as written, and engineering's case falls. Regional Standard isn't the only compliant answer, though. Data Zone Standard keeps processing in the EU. Learn says it has higher default quotas than geography-based types.

There are two catches that compliance must sign off:

- **EFTA.** Learn says the EU Data Boundary can include EFTA countries such as Norway and Switzerland.
- **New regions.** Microsoft can add regions to a data zone without prior notice.

Also note that a UK or Swiss region is not an EU geography, so regional Standard there fails too.

To prove what you're giving up, check the model-availability table per deployment type for the models you need. Then compare default quota per type in your subscription.

**2. Production architectural fix**

1. **Default to Data Zone Standard (EU)** in a Foundry resource whose region is in an EU geography, so stored data also stays in the EU. Use Data Zone Batch, not Global Batch, for bulk reminder jobs.
2. **Add Data Zone Provisioned for the steady baseline** if traffic justifies it. Configure spillover to a **Data Zone Standard** deployment in the same resource. Learn only requires a pay-as-you-go deployment of the same model and version, so pointing spillover at a Global Standard deployment would quietly move overflow out of the zone.
3. **Fall back to regional Standard or Regional Provisioned** only if legal rejects EFTA processing. Accept later models and lower quota.
4. **Enforce it with Azure Policy.** Deny `GlobalStandard`, `GlobalProvisionedManaged`, `GlobalBatch` and `DeveloperTier`. Learn says the Developer type carries no data-residency guarantee.
5. **Design failover yourself.** Learn warns that with Global Standard and Data Zone Standard, an interruption in the primary region affects all traffic routed to it. Deploy a second resource in another EU region with matching Data Zone deployments behind an APIM priority pool. Keep conversation state in your own store, because stored responses live in one resource.
6. **Get early model access safely.** Evaluate new models on Global Standard in a separate non-production subscription with synthetic data only, under a scoped policy exemption.

```mermaid
flowchart LR
  app["Clinic app"] --> apim["API Management<br/>priority pool"]
  subgraph euA["EU region A"]
    dzp["Data Zone Provisioned"] -->|"spillover"| dzs["Data Zone Standard"]
  end
  subgraph euB["EU region B"]
    dzs2["Data Zone Standard"]
  end
  apim --> dzp
  apim -.->|"failover"| dzs2
  pol["Azure Policy<br/>deny Global SKUs"] -.-> euA
  pol -.-> euB
```

```json
{ "if": { "allOf": [
    { "field": "type", "equals": "Microsoft.CognitiveServices/accounts/deployments" },
    { "field": "Microsoft.CognitiveServices/accounts/deployments/sku.name",
      "in": ["GlobalStandard", "GlobalProvisionedManaged", "GlobalBatch", "DeveloperTier"] } ] },
  "then": { "effect": "deny" } }
```

**3. Key trade-offs**

| Type | Processing | You give up |
| --- | --- | --- |
| Global Standard | Any region | Fails the requirement |
| Data Zone Standard | EU Data Boundary | New models after Global; latency variance; EFTA in scope |
| Data Zone Provisioned | EU Data Boundary | Commitment cost; capacity not guaranteed by quota |
| Regional Standard | One geography | Lowest quota; models arrive last with "no guaranteed availability date" |

Learn's launch order is Global, then Data Zone, then geography-based. Every step towards stricter residency also pushes you later in the queue for new models.

#### Follow-up question and quick answer

> **Follow-up:** The DPO rules that EFTA processing is unacceptable. What now?
>
> **Quick answer:** Use regional Standard, or Regional Provisioned for the baseline, in EU-geography regions. Fail over between two EU geographies, and keep state in your own store. Tell the product team, in writing, that new models will arrive later and quota will be tighter.

> 🔗 **Go deeper:** [Data residency and sovereignty](#sd-multi-region/h-data-residency-and-sovereignty) · [Part 3: Every deployment and pricing option](#azure-tokens-cost/h-part-3-every-deployment-and-pricing-option)

### Q310. Sizing a PTU baseline with Standard spillover

> **Scenario.** A ticketing marketplace's support assistant averages 2 million tokens a minute but spikes sixfold during on-sales. Finance wants provisioned throughput for predictable latency; engineering wants Standard pay-as-you-go. How do you size a PTU baseline with spillover to Standard, and what traffic shape would make PTU the wrong buy?

#### Architectural answer

**1. Root cause / core challenge**

Both sides are pricing an average, and the workload has no useful average. PTUs bill per hour whether used or not. Learn's own GPT-6 Sol illustration, with no discounts, puts PTU and pay-as-you-go at about the same cost per token *at 100% utilisation*. A PTU only wins when it is busy most of the time and carries a reservation discount.

A sixfold spike means a deployment sized for the peak sits mostly idle.

Size in **normalised** tokens, not raw ones. Learn's formula is:

- normalised TPM = input × (1 − cache rate) + output-to-input ratio × output
- PTUs = normalised TPM ÷ the model's Input TPM per PTU

Illustrative mix, using Learn's gpt-5.6-terra values (3,000 input TPM per PTU, output-to-input ratio 6):

- 2M TPM = 1.7M input + 0.3M output, with a 40% cache rate.
- Normalised TPM = 1.7M × 0.6 + 6 × 0.3M = 2.82M.
- At the average that is about 940 PTUs. At the peak it is about 5,640 PTUs.
- A peak-sized deployment would average 940 ÷ 5,640, about 17% utilisation.

To prove the shape, build a **load-duration curve**: minute-level normalised TPM over several weeks, sorted from highest to lowest.

**2. Production architectural fix**

1. **Find the break-even utilisation, u\*.** u\* = your reserved cost per PTU-hour ÷ the pay-as-you-go cost of the tokens one fully used PTU processes in an hour. Take both from your own price sheet.
2. **Buy PTUs up to the level the load exceeds for u\* of minutes.** The *n*-th PTU only works when load is above *n* PTUs' worth. Read that level off the curve. Illustrative: if load sits above 800 PTUs' worth for more than u\* of minutes, buy 800 PTUs, which carry about 1.7M raw TPM.
3. **Validate before committing.** Use the capacity calculator, then run Learn's benchmarking tool with your real traffic shape for at least 10 minutes. Watch **Provisioned-managed utilization V2**.
4. **Deploy, then reserve.** Learn: quota doesn't guarantee capacity, and reservations don't guarantee capacity. Create the deployment first, then buy the reservation.
5. **Enable spillover.** Set `spilloverDeploymentName` on the provisioned deployment, pointing at a Standard deployment of the same model and version in the same resource. Learn's triggers are a 429 when PTUs are used up, a 400 for long-context requests the PTU can't serve, and 500 or 503 errors.
6. **Size the Standard side for the burst.** At peak, about 10M raw TPM spills over (12M − 1.7M, illustrative). Request that Standard quota before the next on-sale.
7. **Set the output cap close to real output.** Learn says PTU admission estimates cost from prompt tokens plus `max_tokens`. An inflated cap lowers concurrency.
8. **Monitor the split.** The `IsSpillover` split on Azure OpenAI Requests shows spilled traffic, and the `x-ms-spillover-error` header records which code triggered it.

**3. Key trade-offs**

- **Latency on spikes:** spilled requests get Standard's best-effort latency. Learn also notes that sending to the provisioned deployment first can add latency. Finance's "predictable latency" holds only for the baseline. If on-sale latency matters, test **priority processing**, which Learn describes as pay-as-you-go with a latency target.
- **Commitment:** a 1-month or 1-year reservation locks money to a traffic forecast.
- **Scaling with traffic:** don't scale hourly PTUs up for each on-sale. Learn warns that capacity might not be available when you need it.

**PTU is the wrong buy when:**

- most minutes sit far below the average and the spend is concentrated in a few on-sale hours;
- the model mix or prompt design is still changing, because throughput per PTU varies by model;
- or you cannot commit for a month.

#### Follow-up question and quick answer

> **Follow-up:** On-sale dates are announced a week ahead. Why not scale the PTU deployment up just for those hours?
>
> **Quick answer:** Hourly PTUs cost roughly the same per token as pay-as-you-go even when fully used, so you gain latency, not money. Learn warns that capacity may not be there when you scale up. Keep the reserved baseline, let spillover absorb the spike, and add priority processing or a semantic cache for the repeated "when do tickets go live" questions.

> 🔗 **Go deeper:** [Part 5: Provisioned vs pay-as-you-go, the break-even](#azure-tokens-cost/h-part-5-provisioned-vs-pay-as-you-go-the-break-even) · [PTU vs pay-as-you-go, honestly](#llmops-finops/h-ptu-vs-pay-as-you-go-honestly) · [Q309. EU residency across Global, Data Zone and regional](#sa-m07/h-q309-eu-residency-across-global-data-zone-and-regional)

### Q311. Cached tokens now count against GPT-6 PTUs

> **Scenario.** After a payroll SaaS moves its provisioned deployment from gpt-5.5 to a GPT-6 model, PTU utilisation climbs from 55% to 85% on identical traffic, while the prompt-cache hit rate holds at 80%. What changed in how provisioned capacity counts cached tokens, and how do you re-plan capacity before the next payroll peak?

#### Architectural answer

**1. Root cause / core challenge**

The cache still hits, but on GPT-6 a hit isn't free. Learn's PTU sizing guide has two accounting methods:

- **gpt-5.5 and earlier.** Normalised TPM = input × (1 − cache rate) + output-to-input ratio (6 for gpt-5.5) × output. Cached tokens consume no PTU capacity.
- **GPT-6 and newer.** Each token type weighs its Global Standard price divided by short-context input. For GPT-6 Sol, Astra and Luna, cached input weighs 0.1, a 30-minute cache write 1.25, a 12-hour cache write 2.5 and output 5.0. Long-context requests weigh 2.0 for input and 7.5 for output. GPT-6.1 Sol, 6.2 Sol and 6.2 Astra price cached input at 0.05. Learn states that the older rule that deducts cached input entirely doesn't apply.

So an 80% hit rate now adds load. Take an illustrative 20,000-token prompt with 400 output tokens:

| | gpt-5.5 | GPT-6 Sol weights, 30-minute writes |
| --- | --- | --- |
| 16,000 cached | 0 | 1,600 |
| 4,000 uncached | 4,000 | 5,000 if written to the cache |
| 400 output | 2,400 | 2,000 |
| Normalised tokens | 6,400 | 8,600, about 1.34 times |

With 12-hour writes the total is 13,600, about 2.1 times. The denominator moved too: Learn lists 1,200 normalised TPM per PTU for gpt-5.5, but 600 for gpt-6-astra and 3,000 for gpt-6-sol. The 55% to 85% jump is the product of both changes, so re-derive the size; don't scale it.

To prove it:

- Log `cached_tokens`, `cache_write_tokens` (Learn documents it for Standard on GPT-5.6 and later, so check whether your PTU responses carry it), reasoning tokens and prompt length for every call.
- Recompute normalised TPM per minute and compare it with **Provisioned-managed Utilization V2**. Don't use the **Active Tokens** metric, which is total minus cached, as the capacity measure any more.

**2. Production architectural fix**

1. **Protect the peak now.** Enable spillover to a Standard deployment of the same model in the same resource, so payroll day degrades to pay-as-you-go rates, not 429s.
2. **Stop paying for writes nobody reads.** GPT-6 supports prompt cache breakpoints on provisioned (PTU-M) deployments. In the Standard behaviour Learn documents, the default `implicit` mode also places a breakpoint on the latest message, so each request can write its new tail. Switch to `explicit` mode and put one breakpoint after the stable payroll rules and tenant policy block.
3. **Choose the TTL with arithmetic.** A 30-minute write costs 0.25 more than plain input and each later read saves 0.9, so it pays back after one reuse. A 12-hour write costs 1.5 extra and needs two reuses. Use `12h` only for prefixes reused across the gap between payroll runs.
4. **Keep requests short-context.** Long-context weights are double. Trim retrieved payslip history below the threshold that the pricing page lists for the model.
5. **Re-size from measured mix.** Use Learn's formula (Σ tokens per category × weight ÷ normalised TPM per PTU), then confirm with the capacity calculator and a benchmark run of at least 10 minutes on recorded payroll traffic. Round up to the model's minimum and scale increment.
6. **Secure capacity before buying.** Quota doesn't guarantee capacity. Scale the deployment first, then buy or adjust the reservation.
7. **Add a guardrail.** Alert on per-minute Max utilisation, and recompute normalised TPM in CI when the model or prompt layout changes.

```python
# Our own sizing helper; weights from Learn's GPT-6 Sol table
W = {"in": 1.0, "cached": 0.1, "write30": 1.25, "write12h": 2.5, "out": 5.0}
def ptus(tpm_by_type: dict, ntpm_per_ptu: int, minimum=15, step=5) -> int:
    ntpm = sum(tpm_by_type[k] * W[k] for k in tpm_by_type)  # count each token once
    raw = ntpm / ntpm_per_ptu
    return max(minimum, step * -(-int(raw) // step))
```

**3. Key trade-offs**

- **Explicit breakpoints** cut write load but make prompt layout a contract. A template edit above the breakpoint silently turns reads into writes.
- **12-hour TTL** suits monthly or weekly reuse. Written once and read once, it costs more than not caching at all.
- **Staying on gpt-5.5** keeps free cache reads on PTU but only defers the re-plan. Check its retirement date.
- **Spillover** is a safety net, not a substitute for sizing.

#### Follow-up question and quick answer

> **Follow-up:** Should the team just pick gpt-6-sol, since its 3,000 normalised TPM per PTU is higher than gpt-5.5's 1,200?
>
> **Quick answer:** Only if it passes the payroll evaluation set. A bigger per-PTU budget means nothing if the model needs longer prompts or more retries. Choose on quality, then size with the formula and a benchmark.

> 🔗 **Go deeper:** [Prompt caching: the discount for being consistent](#llmops-finops/h-prompt-caching-the-discount-for-being-consistent) · [PTU vs pay-as-you-go, honestly](#llmops-finops/h-ptu-vs-pay-as-you-go-honestly) · [Part 5: Provisioned vs pay-as-you-go, the break-even](#azure-tokens-cost/h-part-5-provisioned-vs-pay-as-you-go-the-break-even)

### Q312. Early spillover below 70 percent utilisation

> **Scenario.** A car-rental group enables spillover from its PTU deployment to a Standard deployment. The month-end report shows 30% of tokens billed at Standard rates, yet PTU utilisation never passed 70%. Which spillover triggers send traffic out early, and how do you prove it from response headers and metrics?

#### Architectural answer

**1. Root cause / core challenge**

The 70% is an average. Spillover reacts to individual non-200 responses. Learn lists three triggers:

- **429**, when the PTUs are fully used.
- **400 for long-context requests** the provisioned deployment can't serve. For example, `gpt-4.1` and `gpt-5.4` PTU deployments don't support prompts over 128K tokens and route them to spillover.
- **500 or 503** server errors.

Three mechanisms send traffic out below a 70% monthly figure:

1. **Admission is based on an estimate.** For each request the service estimates cost as prompt tokens less cached tokens, plus `max_tokens`. If `max_tokens` isn't set, the service picks a value. It corrects the figure when the request finishes, but the 429 has already been issued. An illustrative rental-agreement summary capped at 8,000 tokens that returns 400 reserves 20 times its real output at the door.
2. **Bursts inside the minute.** The leaky bucket returns 429 the moment utilisation is at 100%. Monday-morning pick-ups and 09:00 batch jobs can saturate it for seconds while the hourly average looks calm.
3. **Token-weighted versus request-weighted.** The requests that spill are the biggest ones: long contracts that trigger the 400 and large estimates that trigger the 429. If 8% of requests spill (illustrative), they can still carry 30% of tokens.

```mermaid
flowchart LR
  R["Request to the PTU deployment"] --> E{"Estimate:<br/>prompt minus cached<br/>plus max_tokens"}
  E -->|"bucket at 100 percent"| T["429"]
  E -->|"fits"| L{"Prompt within<br/>the PTU context limit?"}
  L -->|"no"| B["400"]
  L -->|"yes"| P["Served on PTU"]
  P -->|"server error"| S5["500 or 503"]
  T --> SP["Spill to Standard"]
  B --> SP
  S5 --> SP
  SP --> H["Headers:<br/>x-ms-spillover-from-deployment<br/>x-ms-spillover-error"]
```

To prove it:

- **Headers.** Every spilled response carries `x-ms-spillover-from-deployment` and `x-ms-spillover-error`. The second holds the PTU's status code (429, 400, 500 or 503), even when the Standard deployment also fails. Log both, with `x-ms-deployment-name` and the `usage` block, and group spilled tokens by error code.
- **Metrics.** Split **Azure OpenAI Requests** by `ModelDeploymentName`, `StatusCode` and `IsSpillover`. Spilled requests appear on the Standard deployment with `IsSpillover = True`, not as 429s on the PTU.
- **Utilisation.** Chart **Provisioned-managed Utilization V2** at a one-minute grain with **Max**, not Average. The minutes at 100% should line up with the spill bursts.
- **Tokens.** Token metrics have no `IsSpillover` dimension. Keep the Standard deployment dedicated to spillover so that all of its tokens are spilled tokens.

**2. Production architectural fix**

1. **Right-size `max_tokens` per route** to the p99 of real output plus headroom. Learn says this gives the highest concurrency. Remember that on reasoning models the cap also covers reasoning tokens.
2. **Route long context deliberately.** Send prompts above the PTU limit straight to Standard, or to a model whose PTU supports them, so they never take a failed trip through the PTU.
3. **Smooth bursts.** Move the batch jobs behind a queue that drains at a target rate, and stagger their schedules. Let the batch path wait `retry-after-ms` and stay on PTU. Only the interactive path should spill.
4. **Use per-request spillover for that split.** Remove `spilloverDeploymentName` from the deployment and send the `x-ms-spillover-deployment` header on interactive calls only. Learn notes that the deployment property wins if both are set.
5. **Re-size on the right number.** Size to the p95 of the per-minute Max during business peaks, not the monthly mean.
6. **Add guardrails.** Alert when the spilled-token share exceeds a budget, broken down by `x-ms-spillover-error`.

**3. Key trade-offs**

- **Lower `max_tokens`** raises concurrency, but on a tail of long answers it produces "length" finishes. Add a fallback route for those.
- **Making batch jobs wait** saves Standard spend but delays them. That is fine for overnight jobs, not for a pick-up desk.
- **More PTUs** cut spillover but are paid for every hour. If spillover stays under roughly the PTU-versus-pay-as-you-go break-even, keep it.
- **Per-request spillover** gives control but puts the routing decision in every client or the gateway.

#### Follow-up question and quick answer

> **Follow-up:** Does Learn say that spilled requests also add latency?
>
> **Quick answer:** Yes. The service tries the provisioned deployment first and only then forwards the overage, which "might incur additional latency". So spilled calls are both dearer and slower. Track their p95 separately.

> 🔗 **Go deeper:** [APIM backend pools, circuit breakers and PTU spillover](#rag-multimodal-latency/h-apim-backend-pools-circuit-breakers-and-ptu-spillover) · [PTU vs pay-as-you-go, honestly](#llmops-finops/h-ptu-vs-pay-as-you-go-honestly) · [7. APIM: token metrics with dimensions you can act on](#llmops-telemetry/h-7-apim-token-metrics-with-dimensions-you-can-act-on)

### Q313. GPT-6 launch blocked by quota tiers

> **Scenario.** A games studio launches a GPT-6 feature across three regions. On launch morning one subscription cannot create the deployment at all, and the other two exhaust their regional TPM quota by 09:00. How do quota, subscription quota tiers and region choice interact, and what belonged in the launch checklist?

#### Architectural answer

**1. Root cause / core challenge**

A launch has to clear three separate gates, and the team treated "the model is GA" as clearing all of them.

1. **Quota tier.** Learn now assigns each subscription one of seven quota tiers: Free (Tier 0) and Tiers 1 to 6. The assignment depends on usage, payment history, the Azure offer and the Microsoft relationship (EA and MCA-E get higher tiers). The Tier 0 table lists no GPT-6 quota, and Tier 0 subscriptions can't request increases. Learn's model page also says some tiers need a quota request before GPT-6 can be deployed, while Tiers 5 and 6 have quota by default. The subscription that "cannot create the deployment at all" most likely sits in one of those tiers, perhaps a sandbox or credit-based offer.
2. **Deployment type.** In the tier tables, GPT-6 quota appears only for Global Standard and Data Zone Standard. A team that tried regional Standard in a chosen region would find nothing to allocate. Check the region-availability page for each type before you choose regions.
3. **TPM quota.** Quota is set per subscription, per region, per model and per deployment type. Defaults scale by tier. For gpt-6-sol on Global Standard, Tier 1 gives 250,000 TPM and 250 RPM, and Tier 6 gives 15,000,000 TPM. Automatic upgrades follow consumption trends over time, so a launch-day spike doesn't earn a higher tier by 09:00. Learn also describes subscription-level pooling: Global Standard deployments of one model share a single pool across all regions. It started with some models and is coming to all, so three regions may share one pool rather than add up.

To prove it:

- `GET …/providers/Microsoft.CognitiveServices/quotaTiers` returns `currentTierName` for each subscription.
- The Usages API shows `currentValue` against `limit` per quota line, for example `OpenAI.GlobalStandard.<model>`.
- Read the 429 body. "Rate limit is exceeded" means quota. If `x-ratelimit-limit-tokens` is lower than the deployment's TPM, it is a temporary shared-pool adjustment, not quota.

**2. Production architectural fix**

1. **Stabilise today.** Put the two working subscriptions behind an APIM backend pool, queue non-critical calls and ramp the feature flag by cohort.
2. **Request quota now**, through the Foundry **Quota** page or the request form, for the deployment types you will actually use. Learn says approval can take days, gives priority to customers actively using their quota, and adds quota without changing the tier.
3. **Consolidate onto enterprise subscriptions.** Move production off credit or sandbox offers onto the subscriptions covered by the EA or MCA-E.
4. **Buy a baseline.** Global Provisioned holds the launch baseline, with spillover to Global Standard. PTU quota is also per subscription, region and deployment type, and it doesn't guarantee capacity. Create the deployment days ahead, check the Model Capacities API, then buy the reservation.
5. **Adopt the launch checklist below as a gate.**

| Checklist item | Evidence |
| --- | --- |
| Tier of each subscription | `quotaTiers` output |
| Model and deployment type available in each region | Region-availability page and Model Capacities API |
| TPM and RPM headroom of at least the forecast peak times the burst factor | Usages API |
| Quota requests approved | Request IDs |
| PTU deployed before reservation | Deployment state |
| Load test at peak shape | 429 rate, `x-ratelimit-*` headers |
| Fallback route and kill switch | Gateway config, feature flag |

```bash
# Shape only: check the API versions in the current docs
az rest --method get --url "https://management.azure.com/subscriptions/$SUB/providers/Microsoft.CognitiveServices/quotaTiers?api-version=2025-10-01-preview"
az rest --method get --url "https://management.azure.com/subscriptions/$SUB/providers/Microsoft.CognitiveServices/locations/$LOC/usages?api-version=2024-10-01"
```

**3. Key trade-offs**

- **Global Standard** brings the largest quota and the earliest models, but data may be processed in any region. Data Zone keeps it in the zone but has lower defaults.
- **A PTU baseline** buys predictable launch latency and is paid for every hour, including the quiet ones after the launch.
- **Several subscriptions** multiply quota but also multiply identity, policy and cost reporting. Consolidating raises the tier but concentrates the blast radius.
- **Opting out of auto-upgrade** (`NoAutoUpgrade`) suits only teams using quota as a cost cap, which Learn calls poor practice.

#### Follow-up question and quick answer

> **Follow-up:** Why not create ten more Azure OpenAI resources in the same region to get more TPM?
>
> **Quick answer:** Quota belongs to the subscription, per region, model and deployment type, not to the resource. Ten resources share the same pool, and you can create up to 30 per region. More throughput means more quota, more subscriptions, PTU, or more regions or data zones.

> 🔗 **Go deeper:** [Retry and quota metrics](#llmops-finops/h-retry-and-quota-metrics) · [429s, Retry-After and backoff with jitter](#rag-multimodal-latency/h-429s-retry-after-and-backoff-with-jitter) · [Part 3: Every deployment and pricing option](#azure-tokens-cost/h-part-3-every-deployment-and-pricing-option)

### Q314. Throttled at 40 percent of TPM

> **Scenario.** A logistics firm's delivery-exception summariser gets 429s when its measured token usage is only 40% of the deployment's TPM. Every request sets the output cap to 16,000 tokens, although replies average 300. Why is the deployment throttling well below real usage, and how do you fix it without truncating the rare long answer?

#### Architectural answer

**1. Root cause / core challenge**

The premise is right for one deployment type and wrong for the other, so the first step is to find out which limiter is firing.

- **On a provisioned deployment, the 16,000 cap is the cause.** Learn's PTU admission estimate is prompt tokens less cached tokens, plus `max_tokens`. With an illustrative 1,500-token prompt, each call is admitted as about 17,500 tokens and actually uses about 1,800. The estimate is corrected after the call, but concurrent arrivals see a bucket full of reservations, so 429s start at a fraction of real use.
- **On Standard, Learn now says the opposite.** The quota guide (both the new and classic versions) states that rate limits use actual input and generated tokens: "Setting a higher output-token limit doesn't reserve that number of tokens against the TPM limit." Older versions of the guidance counted `max_tokens`, and many teams still believe it. APIM's `llm-token-limit` also counts actual usage.

On Standard, the likely culprit is **RPM**. RPM is set in proportion to TPM, and the tier tables show 1 RPM per 1,000 TPM for current models such as gpt-5.5 and the GPT-6 family. Older chat models get 6. At 1 per 1,000, any request averaging under 1,000 tokens hits RPM before TPM. With an illustrative 100-token exception record and a 300-token reply, each call is about 400 tokens. A 100,000 TPM deployment allows 100 RPM, and 100 × 400 = 40,000 tokens: exactly 40%. RPM is also enforced over 1- to 10-second windows, so courier-scan bursts trip it sooner.

To prove it:

- Check the deployment's SKU.
- On each 429, log `x-ratelimit-remaining-requests` against `x-ratelimit-remaining-tokens`, and the message text. Requests at 0 with tokens to spare means RPM.
- Compare `x-ratelimit-limit-tokens` with the configured TPM. A lower value means a temporary shared-pool adjustment.
- Learn notes that rejected 400s might still count toward the limit without showing in billed-token metrics.

**2. Production architectural fix**

1. **Set the cap from data:** the p99 of reasoning plus visible tokens with headroom, for example 1,200 (illustrative). On PTU this alone restores concurrency. On reasoning models the cap also covers thinking, so don't size it to the 300 visible tokens.
2. **Catch the rare long answer instead of pre-paying for it.** On `status: "incomplete"` with reason `max_output_tokens` (Responses) or `finish_reason: "length"` (Chat Completions), re-issue once on a long-answer route with a large cap. Either set `x-ms-spillover-deployment` on that retry or call a separate Standard deployment. Never ship the partial text.
3. **Pre-classify where you can.** An exception with 40 scan events or a customs dispute goes straight to the long route.
4. **For RPM, make each request bigger.** Batch 10 to 20 exceptions per call with structured output, which raises tokens per request above the 1,000 break-even. Put a queue in front so courier bursts drain at a steady rate.
5. **Then rebalance quota.** Raising TPM raises RPM in proportion. Move TPM from idle deployments or request more.
6. **Add guardrails.** Alert on the incomplete rate, retry rate and the RPM headroom from the headers.

```python
# Shape only: Responses API, check names in the current reference
r = client.responses.create(model="exceptions-ptu", input=batch,
        max_output_tokens=1200, reasoning={"effort": "low"})
if r.status == "incomplete" and r.incomplete_details.reason == "max_output_tokens":
    r = client.responses.create(model="exceptions-std-long", input=batch,
        max_output_tokens=16000, reasoning={"effort": "low"})
```

**3. Key trade-offs**

- **A tight cap** lifts concurrency, but you pay the first attempt twice on the tail. At under 1% long answers (illustrative), that's cheap.
- **Batching** fixes RPM and cuts per-call overhead. In exchange, one bad record can fail a batch, and latency per item rises.
- **A separate long route** costs pay-as-you-go rates and another deployment to run, but it keeps the 16,000-token path out of the hot pool.
- **Raising TPM** just to gain RPM is valid on Standard, but it burns quota you may need for launches.

#### Follow-up question and quick answer

> **Follow-up:** Could the summaries simply stream, so the cap doesn't matter?
>
> **Quick answer:** Streaming changes when bytes arrive, not how admission counts them. PTU still estimates using `max_tokens`, and APIM estimates streamed tokens too. Fix the cap and the request shape first.

> 🔗 **Go deeper:** [Token budgets: a spending limit for every request and every run](#llmops-finops/h-token-budgets-a-spending-limit-for-every-request-and-every-run) · [Reasoning tokens: the invisible meter](#azure-tokens-cost/h-reasoning-tokens-the-invisible-meter) · [Q302. Reasoning tokens consume the summary cap](#sa-m07/h-q302-reasoning-tokens-consume-the-summary-cap)

### Q315. Retry-After keeps the PTU backend tripped

> **Scenario.** A retail bank's APIM AI gateway puts a PTU deployment in the top priority group, with Standard behind it, and its circuit breaker honours `Retry-After` on 429s. After a 90-second burst, the PTU backend stays out of rotation for hours and Standard carries everything. What happened, and how do you configure the breaker rules?

#### Architectural answer

**1. Root cause / core challenge**

The breaker treated a capacity signal as an outage, and then nothing let it back in. Learn's backends page gives the mechanics:

- **Priority pools fail over only when every backend in the higher group has a tripped breaker.** A tripped PTU therefore means Standard takes everything.
- **`acceptRetryAfter: true`** makes the breaker wait for the `Retry-After` value instead of `tripDuration`. Learn warns that Azure OpenAI 429s can carry a large `Retry-After`, "for example, 1 day". A PTU 429 carries `retry-after-ms` and `retry-after` sized to when capacity frees. Log the real values rather than assume them.
- **The portal defaults are long.** In Learn's example, both the failure interval and the trip duration default to one hour. A burst of 429s trips the breaker, and an hour passes before any probe.
- **There is one rule per backend, and it isn't shared.** 429s and 5xx share one count, interval and trip time. Each gateway instance trips on its own, because instances don't synchronise.
- **The herd on reset.** When an instance resets, the whole load and the queued retries land on the PTU at once. Utilisation hits 100%, 429s come back immediately, and the breaker trips for another hour. Repeated across instances, that becomes "hours".

```mermaid
sequenceDiagram
  participant C as Clients
  participant G as APIM gateway
  participant P as PTU backend
  participant S as Standard backend
  C->>G: 90-second burst
  G->>P: Requests
  P-->>G: 429 with retry-after
  Note over G: Rule count reached, breaker trips for tripDuration or Retry-After
  G->>S: All traffic, priority 2
  Note over G: One hour later the breaker resets
  G->>P: Full load plus queued retries
  P-->>G: 429 again
  Note over G: Trips again, PTU idle, Standard billed
```

To prove it, query `ApiManagementGatewayLogs` and count by one-minute bin, `BackendId`, `BackendResponseCode` and `Region`. Add `BackendResponseHeaders` if you log `retry-after`. Then overlay the PTU's **Provisioned-managed Utilization V2**: it sits near zero while Standard tokens climb.

**2. Production architectural fix**

1. **Today:** shorten `tripDuration` on the PTU backend to seconds and redeploy the backend. Don't wait for the timer.
2. **Absorb 429s below the gateway.** Enable Foundry spillover from the PTU deployment to a Standard deployment in the same resource. Each overflow request moves on its own with no trip state, so the PTU never leaves rotation for a capacity blip.
3. **Make the PTU breaker trip only on real faults.** Use 5xx only, a short interval and a short trip, and set `acceptRetryAfter: false` so an outlier header can't park it.
4. **Keep `acceptRetryAfter: true` on the Standard backend**, where a long value really means "unavailable". Add a regional Standard or Data Zone backend in priority 3 so the pool never runs dry.
5. **Avoid the herd:** set client retries to one owner with jitter, and keep spillover so a reset PTU sheds its excess per request.
6. **Add guardrails:** alert when the PTU's share of requests drops below its expected baseline for five minutes, and chaos-test a burst in pre-production.

```bicep
// Shape only: check the current backend API version
resource ptu 'Microsoft.ApiManagement/service/backends@2023-09-01-preview' = {
  name: 'bank-apim/aoai-ptu'
  properties: {
    url: 'https://bank-aoai.openai.azure.com/openai'
    protocol: 'http'
    circuitBreaker: {
      rules: [ {
        name: 'ptu-faults-only'
        failureCondition: {
          count: 5                 // illustrative
          interval: 'PT10S'
          statusCodeRanges: [ { min: 500, max: 599 } ]
        }
        tripDuration: 'PT15S'      // illustrative
        acceptRetryAfter: false
      } ]
    }
  }
}
```

**3. Key trade-offs**

- **Ignoring `Retry-After` on the PTU** risks probing a saturated deployment. Spillover makes that probe harmless.
- **Short trips** mean faster recovery, but on a sick backend you get more failed probes. Make the trip longer for 5xx than you would for capacity signals.
- **Spillover** works only within one resource and region pair. The APIM pool remains the cross-region layer.
- **Gateway instances don't share breaker state,** so recovery is staggered. That spreads the herd, but it makes behaviour per instance harder to reason about.

#### Follow-up question and quick answer

> **Follow-up:** Why not drop the breaker and use the `retry` policy to fall back on 429?
>
> **Quick answer:** A retry policy that switches backends on 429 works, and it has no trip state to get stuck. But every request pays the failed first attempt, and a sick PTU returning 5xx keeps taking traffic. Use spillover for capacity, the breaker for faults, and a single retry owner, as in [Q236](#sa-m05/h-q236-circuit-breaker-for-a-slow-odds-validator).

> 🔗 **Go deeper:** [7. Bicep: a backend pool with circuit breakers, priority and weight](#rag-multimodal-latency/h-7-bicep-a-backend-pool-with-circuit-breakers-priority-and-weight) · [2. Bicep: circuit breaker that honours Retry-After, and the Redis cache](#llmops-finops/h-2-bicep-circuit-breaker-that-honours-retry-after-and-the-redis-cache) · [Pattern: Circuit Breaker](#dp-resilience/h-pattern-circuit-breaker)

### Q316. Slow region never trips the pool's breaker

> **Scenario.** An airline's gateway pool has three regional PTU deployments in priority one and two Standard deployments in priority two. When one region degrades to 20-second responses without returning errors, p95 doubles and nothing fails over. Why does the pool keep routing there, and how do you redesign health and routing?

#### Architectural answer

**1. Root cause / core challenge**

The pool can only see failures, and a 20-second success isn't a failure. Learn lists three routing modes for an API Management backend pool: round-robin, weighted and priority-based. Learn says lower priority groups are used only when all backends in the higher groups are unavailable because their circuit breaker rules have tripped. A breaker rule counts responses that match its `statusCodeRanges` or `errorReasons` within an `interval`. A slow 200 matches neither, so the degraded region stays healthy as far as the gateway knows. It keeps its third of priority-one traffic, and the Standard group never sees a request.

Two defaults make it worse:

- **The timeout waits five minutes.** `forward-request` waits 300 seconds by default for response headers, so a 20-second answer never times out.
- **Streams beat any header timeout.** With `stream` set to true, headers arrive as soon as the stream opens. A region that generates tokens slowly passes any header timeout. The timeout guards time to first byte, not time to the last token.

Learn documents no latency-based routing and no health probe for pool members. The Architecture Center adds that many AI services have no dedicated health endpoint, and that synthetic calls consume model capacity. It's the same lesson as [Q236](#sa-m05/h-q236-circuit-breaker-for-a-slow-odds-validator): a slow dependency is worse than a dead one.

To prove it, query `ApiManagementGatewayLogs` and compute the p95 of `BackendTime` for each `BackendUrl`. You should see one region at about 20 s, all with `BackendResponseCode` 200, and no breaker trips. For streamed calls, plot time to first token and the gap between tokens from client telemetry, split by the region that served each call.

**2. Production architectural fix**

1. **Drain the region now.** Remove the slow backend from the pool's `services` list through your IaC pipeline, but keep the backend entity so you can restore it with one change. Check first that the two remaining PTU regions can carry the load. When they reach full utilisation they return 429s, and the breaker (with `acceptRetryAfter`) spills traffic to Standard as designed.
2. **Turn slowness into a failure for non-streaming calls.** Set `timeout` or `timeout-ms` below the route's latency SLO and wrap the call in `retry`, so a timed-out request is re-sent to another pool member. Learn doesn't say whether a gateway timeout counts towards the breaker's failure condition. Test it against a stub backend that sleeps before you rely on it.
3. **Add a latency signal outside the request path.** An Azure Monitor alert on per-backend p95 `BackendTime` triggers a Function. The Function removes the backend from the pool and adds it back after N minutes of healthy traffic. Keep a small weighted share of real traffic on a recovering region as the canary, rather than synthetic probes that burn PTU.
4. **Bound streams in the client or BFF.** Abort and retry elsewhere if no token arrives within, say, 5 s, or if the gap between tokens exceeds a few seconds (both illustrative). Only do this before any text reaches the user.
5. **Size for N−1.** Two PTU regions plus Standard must carry peak load, or draining one region simply moves the pain.
6. **Add guardrails.** Alert on a per-region latency SLO, and run a quarterly game day that injects delay through a stub backend.

```xml
<!-- Shape only: check the current retry and forward-request references -->
<backend>
  <retry condition="@(context.Response == null
                     || context.Response.StatusCode == 429
                     || context.Response.StatusCode >= 500)"
         count="2" interval="0" first-fast-retry="true">
    <forward-request timeout-ms="12000" buffer-request-body="true" />
  </retry>
</backend>
```

**3. Key trade-offs**

| Choice | Gain | Cost |
| --- | --- | --- |
| Tight header timeout plus retry | A slow call becomes a fast retry elsewhere | A genuinely long answer gets cut off and paid for twice. Set the timeout per route |
| Out-of-band drain automation | Reacts to latency, which the pool can't see | More moving parts, and the reaction takes minutes, not seconds |
| Client-side token timeouts | The only guard that works for streams | Logic in every client, unless a BFF owns it |

#### Follow-up question and quick answer

> **Follow-up:** Why not put Azure Front Door in front of the three regions and use its latency-based routing?
>
> **Quick answer:** Front Door's health probes and latency routing judge the network path and a probe URL, not inference time. A region that answers probes quickly but generates slowly still looks healthy. Latency for model calls has to come from the calls themselves.

> 🔗 **Go deeper:** [APIM backend pools, circuit breakers and PTU spillover](#rag-multimodal-latency/h-apim-backend-pools-circuit-breakers-and-ptu-spillover) · [7. Bicep: a backend pool with circuit breakers, priority and weight](#rag-multimodal-latency/h-7-bicep-a-backend-pool-with-circuit-breakers-priority-and-weight) · [Latency anatomy: where the 15 seconds go](#rag-multimodal-latency/h-latency-anatomy-where-the-15-seconds-go)

### Q317. Streamed calls exhaust per-tenant token quotas early

> **Scenario.** A B2B SaaS meters 300 tenants with a per-tenant `llm-token-limit` policy. Tenants who stream are throttled earlier than their real usage suggests, and several hit 403s two weeks before month-end. Why do streamed calls count differently, what do the 429 and the 403 each mean, and how do you design fair per-tenant limits?

#### Architectural answer

**1. Root cause / core challenge**

The gateway meters streamed calls by estimate, not by measurement. Learn's `llm-token-limit` reference is explicit on four points:

- **Streamed calls are estimated.** With `stream: true`, prompt tokens are always estimated, whatever `estimate-prompt-tokens` says, and completion tokens are estimated too. Non-streaming calls are counted from the `usage` section of the model's response.
- **Images are over-counted.** When streaming, each image is counted as up to 1,200 tokens.
- **The two status codes mean different things.** A 429 means the tenant exceeded `tokens-per-minute`. It's transient, so back off and retry after `Retry-After`. A 403 means `token-quota` is exhausted for the `token-quota-period`. That period is a fixed window starting from the UTC time truncated to the unit. With `Monthly`, the tenant stays blocked until midnight UTC on the 1st.
- **Counters are shared.** There is one counter for each `counter-key` value across every scope where the policy is configured. If product and API scope both use the bare tenant ID as the key, check that a call isn't counted twice. Learn recommends distinct keys per scope.

Learn doesn't say which way the streaming estimate errs. The symptom says it over-counts for these tenants. Reasoning models make the gap harder to guess, because completion usage then includes hidden reasoning tokens.

To prove it, log the policy's `tokens-consumed-variable-name` for every call. Then compare it with the model-reported tokens in `ApiManagementGatewayLlmLog`, grouped by tenant and by streamed or not. Learn notes that streamed responses may lack usage unless the client asks for it (`include_usage`), and that broken streams log inaccurate counts.

**2. Production architectural fix**

1. **Unblock the tenants today.** `token-quota` accepts policy expressions, so lift the affected tenants' monthly guard from a named value and tell them why.
2. **Separate the guard from billing.** Treat the gateway quota as a backstop, set to the entitlement plus headroom (for example 120%, illustrative). Meter entitlement and invoices from model-reported usage in `ApiManagementGatewayLlmLog`, and require streaming clients to request usage. Don't put tenant ID as a dimension on `llm-emit-token-metric`: Learn caps each dimension at 100 unique values and silently discards the rest. With 300 tenants, that loses data.
3. **Key on a trusted identity.** Take the tenant from a validated token claim, never from a header the caller can set. Prefix the key with the scope (`tpm-`, `month-`).
4. **Express tiers correctly.** `tokens-per-minute` doesn't accept policy expressions, so model tiers as separate policy instances in a `choose` block or as products. In v2 tiers, keep the same `tokens-per-minute` value for any one key wherever it appears.
5. **Tell tenants where they stand.** Return `remaining-tokens-header-name`, `remaining-quota-tokens-header-name` and `tokens-consumed-header-name`. Publish the contract: back off on a 429, and on a 403 stop and show "quota exhausted", with no retries. Alert tenants at 80% from the meter, not from the gateway's estimate, which Learn says can read high.
6. **Plan for multi-region.** Counters aren't aggregated across regional gateways, so split each limit by the number of regions, or accept the looseness.

```xml
<!-- Shape only: check the current llm-token-limit reference -->
<choose>
  <when condition="@((string)context.Variables["tier"] == "gold")">
    <llm-token-limit counter-key="@("tpm-" + (string)context.Variables["tenant"])"
      tokens-per-minute="60000" estimate-prompt-tokens="false"
      remaining-tokens-header-name="x-tokens-remaining" />
  </when>
  <otherwise>
    <llm-token-limit counter-key="@("tpm-" + (string)context.Variables["tenant"])"
      tokens-per-minute="15000" estimate-prompt-tokens="false"
      remaining-tokens-header-name="x-tokens-remaining" />
  </otherwise>
</choose>
<llm-token-limit counter-key="@("month-" + (string)context.Variables["tenant"])"
  token-quota="@((int)context.Variables["monthlyGuard"])" token-quota-period="Monthly"
  estimate-prompt-tokens="false" remaining-quota-tokens-header-name="x-quota-remaining" />
```

**3. Key trade-offs**

- **Backstop quota plus a metered entitlement.** Billing becomes fair and blocks rare, but a runaway tenant can overshoot by the headroom before the gateway stops it.
- **Forcing non-streaming for metered tenants.** Counts become exact, but users lose streaming's perceived latency. Rarely worth it.
- **Estimation on (`estimate-prompt-tokens="true"`).** Calls that would exceed the limit are rejected before reaching the model, at some gateway CPU cost. It still estimates.
- **Per-tenant products and keys.** Clean isolation, but 300 subscriptions to operate. Tiers in policy scale better.

#### Follow-up question and quick answer

> **Follow-up:** A tenant disputes their invoice, saying your gateway headers showed more remaining quota than you billed. Who is right?
>
> **Quick answer:** Possibly the tenant on the headers, but not on the bill. Learn says the remaining-quota value is an estimate that can read high. Invoices must come from model-reported usage in the LLM logs, reconciled each month and shared with the tenant as a per-request extract.

> 🔗 **Go deeper:** [Token limits per tenant](#rag-multimodal-latency/h-token-limits-per-tenant) · [Chargeback per tenant or team](#azure-tokens-cost/h-chargeback-per-tenant-or-team) · [5. KQL: tokens by tenant, anomalies and cost per resolved ticket](#llmops-finops/h-5-kql-tokens-by-tenant-anomalies-and-cost-per-resolved-ticket)

### Q318. Stored responses break round-robin follow-up turns

> **Scenario.** An edtech platform round-robins its Responses API tutor across four regional Foundry resources. About a quarter of follow-up turns now fail with "response not found", and others silently lose context. What is the root cause, and do you choose session affinity, client-held state or a home region per conversation?

#### Architectural answer

**1. Root cause / core challenge**

Conversation state lives in one resource, but the router treats the four resources as interchangeable. Learn's data-privacy page says data stored for the Responses API is stored at rest in the Foundry resource, within the resource's geography. A response ID is a pointer into that resource's store. When the follow-up's `previous_response_id` reaches another resource, there's nothing to resolve.

The 25% figure is itself a clue. Pure round-robin over four resources would send a follow-up back to the same resource only one time in four, so about three in four would fail. A quarter means routing is already partly sticky. For example, the gateway's session cookie works for browsers, but the mobile app or a server-side caller drops it. Or a `retry` policy re-sends failed calls to the next pool member.

The silent losses usually come from a well-meant error handler. On "not found", it retries the turn without `previous_response_id`. The call succeeds, and the model answers with no history.

To prove it:

- Log which backend created each response and which backend served each follow-up. Every failure should show a mismatch.
- Call `GET /openai/v1/responses/{id}` for a sample of IDs against all four resources. Each should succeed on exactly one.
- Search the client code for a retry path that drops `previous_response_id`.

**2. Production architectural fix**

1. **Stop the silent losses.** Treat "not found" as a routing fault, not something to retry quietly. Log it, then rebuild context deliberately (step 4) so the tutor never answers with no history.
2. **Give each conversation a home region.** On turn one, the BFF picks a resource by load and region, and records conversation → resource in your own store, such as Azure Cosmos DB. Every later turn goes to that resource. The gateway checks the chosen backend against an allowlist rather than load-balancing it.
3. **Keep your own transcript.** Write the visible messages, and a rolling summary, to your own store after every turn. This becomes the source of truth for failover, audit and deletion requests, which matters when the learners are children.
4. **Fail over by rebuilding.** If the home resource is unhealthy, choose a new home and start a fresh chain. Send the summary plus the last few turns as input, and record the move. Learn's Architecture Center advises returning an error such as 429 to a pinned client rather than silently redirecting it to an instance that has no history. Your rebuild step is the explicit version of that.

```mermaid
flowchart LR
  APP["Tutor BFF"] --> Q{"Conversation has<br/>a home resource?"}
  Q -->|"No, first turn"| PICK["Pick resource by load<br/>and record the home"]
  Q -->|"Yes"| OK{"Home healthy?"}
  OK -->|"Yes"| HOME["Home Foundry resource<br/>previous_response_id"]
  OK -->|"No"| NEW["New home resource<br/>rebuild from transcript"]
  PICK --> HOME
  HOME --> DB["Azure Cosmos DB<br/>home map and transcript"]
  NEW --> DB
```

**3. Key trade-offs**

| Option | Gain | Cost |
| --- | --- | --- |
| Session affinity (pool session awareness) | No code. API Management sets a session cookie | Every client must keep cookies. Breaks on failover. Affinity is per pool member, not per conversation |
| Client-held state (`store` false, replay every item) | Any resource can serve any turn, and nothing is stored in the service | You persist and replay everything, including encrypted reasoning items. Payloads grow each turn ([Q301](#sa-m07/h-q301-persisted-reasoning-quadruples-tutor-input-tokens)). Background mode needs `store` true. Learn doesn't say whether encrypted reasoning replays across resources, so test it |
| Home region per conversation | Keeps service-side chaining and caching. Failover is explicit | A routing table to run. Rebuilt context loses the earlier reasoning |

Choose the home region, with your own transcript. Choose client-held state if compliance rejects the default 30-day retention of stored responses.

#### Follow-up question and quick answer

> **Follow-up:** Would moving to conversation objects in Foundry Agent Service remove the problem?
>
> **Quick answer:** No. A conversation is still created in one resource or project, so it's regional state with the same affinity need, as [Q304](#sa-m07/h-q304-assistants-threads-to-responses-and-foundry-iq) covers. It changes where state lives, not the fact that it lives somewhere.

> 🔗 **Go deeper:** [Part 2: Chat Completions vs the Responses API](#azure-api-calls/h-part-2-chat-completions-vs-the-responses-api) · [Short-term memory: window, summary and budget](#rag-memory-security/h-short-term-memory-window-summary-and-budget) · [2. Long-term memory in Cosmos DB](#rag-memory-security/h-2-long-term-memory-in-cosmos-db)

### Q319. Five-minute RTO with a single-region fine-tune

> **Scenario.** A dental chain's booking assistant needs a five-minute RTO for a regional Azure OpenAI outage, but its fine-tuned model is deployed in one region and its provisioned deployment is regional. How do you design multi-region failover, and which degraded mode do you accept when the fallback model is not fine-tuned?

#### Architectural answer

**1. Root cause / core challenge**

The assistant has two single points of failure behind one gateway: fine-tuned weights served in one region, and regional PTU capacity. A five-minute RTO can't include creating a deployment during the outage. At that moment you need quota and capacity in the target region while everyone else is failing over too. Learn's cross-region deployment also names the source resource in the request. Learn doesn't say whether that works while the source region is down, so assume it doesn't.

Learn adds three traps:

- **Idle standbys get deleted.** A fine-tuned deployment that receives no calls for 15 days is deleted, though the model itself isn't. A cold standby nobody calls disappears quietly.
- **Idle deployments still cost money.** Each deployed fine-tuned model incurs an hourly hosting charge, whatever its traffic.
- **Deployment choices are narrow.** Fine-tuned Standard runs only in a few regions, depending on the model: the table lists East US 2, North Central US and Sweden Central. Fine-tuned Provisioned Throughput is listed only in North Central US and Sweden Central, for a few models. Global Standard is broadly available for the listed models, but Learn warns that custom weights might temporarily be stored outside the resource's geography. Developer deployments have no SLA and are for evaluation only.

To prove the gap, list deployments per region with `az cognitiveservices account deployment list`. Then run a game day that removes the primary region from the pool and times how long it takes to get back to 95% successful bookings.

**2. Production architectural fix**

1. **Pre-deploy the fine-tune in a second region now.** Use the REST or SDK cross-region deployment, because the portal doesn't support it. Pick Standard in a second supported region, or Data Zone or Global Standard if your residency review allows.
2. **Keep it warm with real traffic.** Send a small weighted share of live calls, for example 5% (illustrative). This proves the deployment works every minute, stops the 15-day deletion and keeps quality comparable. The hosting fee is the insurance premium.
3. **Build the gateway tiers.** Priority one is the fine-tuned PTU deployment in region A. Priority two is the fine-tuned Standard deployment in region B. Give each a breaker for 5xx and 429 with `acceptRetryAfter`, and set timeouts as in [Q316](#sa-m07/h-q316-slow-region-never-trips-the-pool-s-breaker). Put the gateway itself in both regions, so it isn't the single point of failure.
4. **Define a separate degraded route.** Use a base model with few-shot examples and a strict structured-output schema, limited to booking, moving and cancelling appointments. Clinical or billing questions go to staff. The request differs (prompt, schema, possibly parameters), so make this a route the app chooses when the gateway returns 503, not a lower-priority pool member.
5. **Keep state outside the model service.** Store bookings in progress in your own multi-region store, so a failover loses no booking (see [Q318](#sa-m07/h-q318-stored-responses-break-round-robin-follow-up-turns)).
6. **Rehearse monthly.** Drain region A, then both fine-tuned tiers. Measure the time to recover against the five minutes and score degraded answers on the golden set.
7. **Watch the base model's retirement date.** A fine-tune is tied to its base model version, so plan retraining before that date (check the retirement table).

**3. Key trade-offs**

| Tier | Quality | Cost and risk |
| --- | --- | --- |
| Fine-tune, PTU, region A | Best, with predictable latency | Regional, and few regions offer it |
| Fine-tune, Standard, region B | Same model | Hourly hosting plus tokens, and capacity isn't guaranteed |
| Base model with few-shot | Lower format and tone fidelity, plus more input tokens and latency | Broadly available. Acceptable only for the narrowed scope |
| Static form or phone line | No AI | Always available, and the last resort |

Accept the degraded mode only if it passes an agreed threshold on the booking golden set, for example 95% correct slot extraction (illustrative).

#### Follow-up question and quick answer

> **Follow-up:** Why not deploy the fine-tune as Global Standard and skip the second region?
>
> **Quick answer:** Global Standard spreads processing, but the deployment still lives in a resource in one region. Learn doesn't promise it survives that region's outage. Its weights may also be stored outside your geography, which a patient-data review may reject. Use it as a capacity tier if residency allows, not as the DR plan.

> 🔗 **Go deeper:** [Part 8: Fine-tuning, every type explained](#azure-models/h-part-8-fine-tuning-every-type-explained) · [5. A behaviour-only fine-tuning example](#rag-vs-long-context/h-5-a-behaviour-only-fine-tuning-example) · [Model routing and cascading](#rag-multimodal-latency/h-model-routing-and-cascading)

## Streaming latency, prompt caching and semantic caching (Q320–Q329)

### Q320. APIM and Application Gateway buffer the stream

> **Scenario.** A building society's chat assistant streams smoothly when called directly, but behind API Management and Application Gateway users see nothing for six seconds and then the whole answer at once. Which hops buffer server-sent events, how do you prove it, and what do you change at each layer?

#### Architectural answer

**1. Root cause / core challenge**

Both proxies buffer by default, and an answer arriving "all at once" means one of them held the entire stream.

- **API Management.** `forward-request` has `buffer-response`, which defaults to true. Chunks are held until 8 KB has built up or the stream ends. A short chat answer may never reach 8 KB, so it arrives in one burst. Learn's SSE guidance lists other things that buffer: `validate-content`, request or response body logging to Azure Monitor, Application Insights or Event Hubs (a global diagnostic setting applies to every API), and response caching. Any outbound policy that reads the response body has the same effect.
- **Application Gateway.** The v2 SKU's response buffer is on by default, so it can collect the backend's response before sending it to the client. Learn's SSE article says to disable it. The setting is resource-wide, not per listener, and Learn says it can't be changed in the portal. The WAF doesn't affect response buffering.

Six seconds is simply how long the model takes to generate the whole answer.

To prove it, stream the same request at each hop and timestamp every event. A smooth hop spreads the `data:` lines over about six seconds. A buffering hop delivers them all in the final few milliseconds. Don't use Application Gateway's access-log time for this. Learn notes that for SSE it records how long the connection stayed open.

```mermaid
flowchart LR
  U["Browser"] --> AGW["Application Gateway<br/>response buffer on by default"]
  AGW --> APIM["API Management<br/>buffer-response true by default"]
  APIM --> AOAI["Azure OpenAI<br/>streams events"]
  T["curl -N with timestamps"] -.-> AGW
  T -.-> APIM
  T -.-> AOAI
```

```bash
# Run from a VM in the VNet. Smooth = timestamps spread out; buffered = one burst
body='{"model":"chat","input":"List 30 savings tips","stream":true}'
for url in "$AOAI/openai/v1/responses" "$APIM/chat/openai/v1/responses" "$AGW/chat/openai/v1/responses"; do
  echo "== $url"
  curl -sN "$url" -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" -d "$body" \
    | perl -MTime::HiRes=time -ne 'printf("%.3f %.50s\n", time, $_) if /^data:/' | sed -n '1p;$p'
done
```

**2. Production architectural fix**

1. **API Management first.** On the streaming operations, set `buffer-response="false"` on `forward-request`. Learn's example also sets a `timeout` and `fail-on-error-status-code`. Override body logging to zero bytes for this API. Remove `validate-content` and response caching, and don't read `context.Response.Body` in outbound policies. Confirm you're not on the Consumption tier, which doesn't support long-running connections.
2. **Application Gateway next.** Run `az network application-gateway update -n agw-chat -g rg-chat --set globalConfiguration.enableResponseBuffering=false`, which needs API version 2020-01-01 or later. Set the backend settings' request timeout above the longest silent gap. With a reasoning model, the first visible token can follow many seconds of thinking.
3. **Check the backend's headers.** The response should carry `Content-Type: text/event-stream` and `Cache-Control: no-cache`. If a BFF or any other hop compresses responses, exclude `text/event-stream`, because compression waits to fill blocks.
4. **Assess the side effect.** Response buffering protected backends from slow clients. Every other listener on this gateway loses it too. If the gateway also serves large downloads, give streaming its own gateway.
5. **Add guardrails.** Run a synthetic probe through the public path that records time to first token and the number of events received. Alert when the first event arrives at roughly the total time, which means something is buffering. Add a CI check that fails any streaming API policy lacking `buffer-response="false"`.

**3. Key trade-offs**

- **Disabling Application Gateway buffering** gives true streaming, but slow clients now hold backend connections for the whole response, on every listener.
- **Dropping body logging** keeps streams flowing, but you lose prompt and completion capture at the gateway. Use the LLM logs' token data and log content in the app instead.
- **Removing `validate-content`** loses schema enforcement on responses. Validate requests instead.
- **WebSockets** avoid HTTP buffering semantics, but they need a relay, because the model API speaks SSE. That's more to build than two settings.

#### Follow-up question and quick answer

> **Follow-up:** After the fix, streams flow, but answers where the model thinks for a long time before writing get cut off. What now?
>
> **Quick answer:** That's an idle timeout, not buffering. Learn says Application Gateway's backend request timeout must exceed the idle time between events, and API Management warns about a 4-minute idle limit. Raise the first and keep events flowing, for example by streaming reasoning-summary or keep-alive events, as in [Q173](#sa-m04/h-q173-silent-idle-timeout-drops-lobby-connections). The `forward-request` timeout only covers response headers, so it isn't the cause once the stream has opened.

> 🔗 **Go deeper:** [7. Stream through every hop without buffering](#rag-llm-internals/h-7-stream-through-every-hop-without-buffering) · [14:26: the stream that froze](#rag-story/h-14-26-the-stream-that-froze) · [Streaming to the browser](#azure-api-calls/h-streaming-to-the-browser)

### Q321. Mid-stream failures hidden behind HTTP 200

> **Scenario.** A streaming-video firm's dashboards show 99.98% success for its streamed Responses API calls, yet support logs 400 complaints a day about answers that stop mid-sentence. Why do your HTTP metrics miss these failures, and what do you instrument and alert on instead?

#### Architectural answer

**1. Root cause / core challenge**

A streamed call commits its status line before the answer exists. The service sends HTTP 200 and the first event as soon as generation starts, so every gateway, load balancer and Application Insights dependency records a success. Whatever goes wrong afterwards happens inside a response that has already "succeeded". Learn says this outright for the Responses API: if an unrecoverable error occurs mid-stream, "the HTTP response code is 200 (success), but the error event in the stream includes details". It maps those error types to 500, 429, 403 and 400 equivalents.

Four failure shapes all look like 200:

- **An `error` event** after internal retries fail, such as `server_error` or `too_many_requests` with `no_capacity`.
- **A terminal event that isn't `response.completed`.** OpenAI's streaming reference, which the v1 Responses API follows, lists `response.incomplete` and `response.failed`. `incomplete_details.reason` can be `max_output_tokens` or `content_filter`. A reasoning model that spends its cap on thinking ends here, as in [Q302](#sa-m07/h-q302-reasoning-tokens-consume-the-summary-cap).
- **A filter stop.** With Chat Completions streaming, a filter hit arrives as `finish_reason: "content_filter"` on a 200, and under Asynchronous Filter the signal can lag the offending text by up to about 1,000 characters.
- **A transport cut with no terminal event at all.** An idle timeout or reset on any hop closes the socket, and the client renders a half-sentence as if it were the end.

To prove it, sample 1,000 streamed sessions and classify each by its last event. Then join the 400 complaints to trace IDs and expect them to cluster in the non-completed buckets. The complaints are a floor, because most users who see a truncated answer just leave.

**2. Production architectural fix**

1. **Classify every stream by how it ended.** The client wrapper records one outcome per call: `completed`, `incomplete:<reason>`, `failed`, `error:<type>`, `transport_closed` (no terminal event), or `client_cancelled`. The success SLI becomes streams that ended in `response.completed` with non-empty text, divided by streams started.
2. **Emit the full stream shape.** Record time to first token, the longest gap between deltas, output tokens, finish reasons (`gen_ai.response.finish_reasons` in the OpenTelemetry GenAI conventions), deployment, region and gateway instance. A long final gap followed by `transport_closed` points to a timeout on some hop.
3. **Alert on the outcome mix, not the status code.** Page when the non-completed rate breaks its baseline per deployment or region. Treat `content_filter` and `max_output_tokens` as configuration tickets, not outages.
4. **Recover where you can.** Learn says to "gracefully stop or restart streaming", and that failed streaming responses aren't charged. Retry `server_error` once, then show an honest "the answer was cut off, retry?" message. For long answers, `background: true` with `stream: true` lets you resume with `starting_after=<sequence_number>`, but it requires `store=true` and Learn notes a higher time to first token.
5. **Fix the transport.** Line up idle timeouts across every hop. With Asynchronous Filter, handle the delayed signal by retracting text you already showed.
6. **Guardrail.** Run a synthetic canary that streams a long answer every minute through the full edge path and asserts `response.completed`.

```python
# Shape only: event names follow OpenAI's streaming reference
outcome, ttft, gaps, last = "transport_closed", None, [], time.monotonic()
try:
    for ev in client.responses.create(model=dep, input=msgs, stream=True):
        now = time.monotonic()
        if ev.type == "response.output_text.delta":
            ttft = ttft or now - start; gaps.append(now - last); last = now
        elif ev.type == "response.completed":  outcome = "completed"
        elif ev.type == "response.incomplete":
            outcome = f"incomplete:{ev.response.incomplete_details.reason}"
        elif ev.type == "response.failed":     outcome = "failed"
        elif ev.type == "error":               outcome = f"error:{ev.error.type}"
except Exception:
    outcome = "transport_closed"
span.set_attribute("stream.outcome", outcome)   # alert on this, not on 200
```

**3. Key trade-offs**

- **Outcome classification** is cheap but needs one shared client wrapper. Teams that bypass it go dark again, so enforce it in code review and at the gateway.
- **Retrying a stream** repeats text the user has already seen. Resume (background mode) avoids that, but forces stored responses and slower first tokens.
- **Asynchronous Filter** gives smoother streams but can show text that is later retracted. For regulated content, keep default filtering.
- **Canaries** cost tokens every minute. Keep them short except for one long-answer probe.

#### Follow-up question and quick answer

> **Follow-up:** Can the gateway catch this instead of every client?
>
> **Quick answer:** Only partly. A gateway that streams without buffering never sees the terminal event in a policy, so it can log bytes and duration but not the outcome. The client, or a thin streaming proxy you own, is the only place that sees the last event, so the SLI belongs there.

> 🔗 **Go deeper:** [Latency anatomy: TTFT, TPOT and token burn](#llmops-telemetry/h-latency-anatomy-ttft-tpot-and-token-burn) · [2. Python: a streamed model call with TTFT, TPOT and GenAI attributes](#llmops-telemetry/h-2-python-a-streamed-model-call-with-ttft-tpot-and-genai-attributes) · [Q14. How does streaming work, and what goes wrong with it in production?](#rag-interview-tier1/h-q14-how-does-streaming-work-and-what-goes-wrong-with-it-in-production)

### Q322. Drive-through voice latency on a reasoning model

> **Scenario.** A fast-food chain's drive-through voice assistant moved to gpt-5.6-terra, and time to first token rose from 400 ms to 3.5 s, breaking its one-second budget. Do you lower reasoning effort, move to a smaller model, route by intent or play a filler phrase, and what does each cost in answer quality?

#### Architectural answer

**1. Root cause / core challenge**

The model now thinks before it speaks. gpt-5.6-terra is a reasoning model, and Learn's support table says that if you don't send `reasoning_effort` on a gpt-5.6 model, "the model still reasons". Reasoning tokens are generated before the first visible token, so time to first token now includes the thinking time. The old 400 ms came from a model that started writing at once. Two smaller effects add to it:

- GPT-5.6 models default `reasoning.context` to `all_turns`, so earlier turns' reasoning is fed back in and prefill grows over a long order.
- Text-to-speech can't start until the first words arrive, so the delay is heard as dead air.

To prove it, log `output_tokens_details.reasoning_tokens` and time to first token per turn. Then replay 500 recorded orders with `reasoning.effort` set to `none` against the current default. If time to first token tracks reasoning tokens, and `none` brings it back near the old figure, you've found the gap.

**2. Production architectural fix**

Build the budget first. One second has to cover end-of-speech detection, transcription, model time to first token, and the first audio from text-to-speech. Measure each hop. The model's share might be 400–500 ms (illustrative).

1. **Mitigate today with `none`.** Learn recommends `none` for "latency-critical work … such as voice", and gpt-5.6-terra accepts it. `minimal` is not an option: Learn says it doesn't work on gpt-5.1 or later. Send `reasoning.context: "current_turn"` too.
2. **Route by intent, the durable fix.** Most turns are simple ("add a large fries", "no ice"). Send those to `none`, or to a smaller non-reasoning deployment if evaluation shows it's as accurate. Send the rare hard turns, such as a combo rebuild, an allergen question or a complaint, to `low` effort. Use a cheap router: rules over the menu grammar first, then a tiny classifier. Never use a reasoning model as the router.
3. **Mask the hard turns honestly.** When the router picks the slow path, play a short pre-rendered phrase ("Let me check that for you") from local audio. Learn also suggests prompting the model to emit a short preamble before it reasons more deeply, so the first sentence arrives early.
4. **Consider the speech-native path.** The Realtime API's `gpt-realtime` family is built for "speech in, speech out" with WebRTC and SIP transport, which removes separate speech-to-text and text-to-speech hops. It's a bigger change, and it needs its own evaluation. Check region availability.
5. **Gate on quality.** Build a golden set of 1,000 transcribed orders, including accents, noise and mid-order changes. Score exact order accuracy (items, modifiers, quantities) and p95 time to first token for each option. Ship the option that meets both.

```python
# Shape only: per-intent effort, check the reasoning-models guide
route = classify(transcript)              # rules + small classifier, <50 ms target
effort = {"simple": "none", "complex": "low"}[route]
if route == "complex": play_local("one_moment.wav")
stream = client.responses.create(
    model="drive-gpt56-terra", input=turn_items, stream=True,
    reasoning={"effort": effort, "context": "current_turn"},
    text={"verbosity": "low"}, max_output_tokens=800)
```

**3. Key trade-offs**

| Option | Latency | Quality cost |
| --- | --- | --- |
| `none` on gpt-5.6-terra | Largest single gain | Weaker on multi-step order edits and policy questions |
| Smaller model | Fast, cheap | Must re-prove menu accuracy, and capabilities differ |
| Intent router | Fast on most turns | Misroutes. A hard turn sent to `none` gives a wrong order |
| Filler phrase | Hides perceived delay only | Repetitive and annoying, and total turn time is unchanged |
| Realtime model | Fewest hops | Re-platforming, and a separate evaluation and quota |

Combine them: router plus `none` by default, `low` with a filler on the slow path.

#### Follow-up question and quick answer

> **Follow-up:** How do you catch a router that quietly misroutes hard orders to `none`?
>
> **Quick answer:** Log the route with every turn, and compare order corrections per route: the customer saying "no, I said…" or a staff override at the window. Re-run a weekly sample of `none`-routed turns at `low` offline. If the two disagree on the order more than your threshold, retrain the router or widen the complex class.

> 🔗 **Go deeper:** [9. Per-route reasoning effort, with model capabilities](#rag-context-engineering/h-9-per-route-reasoning-effort-with-model-capabilities) · [Model routing and cascading](#rag-multimodal-latency/h-model-routing-and-cascading) · [Reasoning tokens consume the summary cap](#sa-m07/h-q302-reasoning-tokens-consume-the-summary-cap)

### Q323. Dynamic prefix breaks the prompt cache

> **Scenario.** A SaaS coding assistant's time to first token grows with repository context, reaching 9 s at 150,000 input tokens, and `cached_tokens` reads zero although the same files are sent in the same order every turn. What is breaking the prompt cache, and how do you restructure the prompt so it hits?

#### Architectural answer

**1. Root cause / core challenge**

The files are identical, but whatever sits in front of them isn't. Prompt caching is a prefix match from the first token. Learn requires at least 1,024 tokens, and says "the first 1,024 tokens in the prompt must be identical". It adds that "a single character difference in the first 1,024 tokens results in a cache miss", which reads as `cached_tokens` = 0.

That detail is the clue. A divergence deep inside the repository block would still give a partial hit, in 128-token increments on GPT-5.5 and earlier. A flat zero on every turn means something changes in the first 1,024 tokens, before the files start. Typical culprits:

- a timestamp, session ID, user name or "current open file" line in the system prompt;
- tool definitions serialised in a different order each turn. Learn says tools are part of what is cached;
- a structured-output schema that varies per turn. Learn says the schema is "appended as a prefix to the system message";
- a per-turn "retrieved snippets" block placed ahead of the files.

With no cache, all 150,000 tokens are prefilled on every turn, which is why time to first token grows with context.

To prove it:

- Render the final request for two consecutive turns, tokenise both, and diff the first 2,000 tokens.
- Send the identical request twice within a minute. If the second call shows `cached_tokens` > 0, the cache works and your prompt is the problem. If it still shows 0, check model support and whether traffic spreads across deployments (see [Q325](#sa-m07/h-q325-round-robin-scatters-the-prompt-cache)).

```mermaid
flowchart LR
  subgraph bad["Before: every turn misses"]
    B1["System prompt with timestamp<br/>and session ID"] --> B2["Tools in random order"] --> B3["150,000 tokens of repo files"] --> B4["User question"]
  end
  subgraph good["After: prefix reused"]
    G1["Tools, sorted and stable"] --> G2["Static instructions"] --> G3["Repo files by path,<br/>cache breakpoint here"] --> G4["Append-only history"] --> G5["Timestamp, cursor, question"]
  end
```

**2. Production architectural fix**

1. **Move everything dynamic to the end.** Put the timestamp, user and session IDs, cursor position and editor state in the last message. Learn's own guidance: stable content first, dynamic content last, conversation append-only.
2. **Make serialisation deterministic.** Sort tools by name, fix the JSON key order, pin the schema version and normalise line endings. Freeze the system prompt per release.
3. **Order the repository by stability.** Put rarely changed files first, sorted by path, and files being edited last. An edit to an early file invalidates everything after it, so send changes as a diff appended later and rebuild the full snapshot only at a commit boundary.
4. **Mark the reusable prefix.** On GPT-5.6 and later Standard deployments, add `prompt_cache_breakpoint` after the repository block. Implicit mode also places a breakpoint on the latest message. On earlier models, set a stable `prompt_cache_key` such as `repo:<id>@<commit>`. GPT-5.6 cache writes can be billed, so compare `cache_write_tokens` with later reads.
5. **Add guardrails.** A CI test renders the prompt twice, with different times and users, and asserts a byte-identical prefix through the breakpoint. A dashboard plots `cached_tokens / input_tokens` per route, with an alert when it falls below its baseline.

```python
# Shape only: breakpoint syntax from Learn's prompt-caching page (GPT-5.6+)
input_items = [
  {"role": "developer", "content": [{"type": "input_text", "text": STATIC_RULES}]},
  {"role": "user", "content": [
     {"type": "input_text", "text": repo_snapshot(sorted_by_path=True),
      "prompt_cache_breakpoint": {"mode": "explicit"}}]},
  *history,                                         # append-only
  {"role": "user", "content": [{"type": "input_text",
     "text": f"{now_iso()} | {cursor} | {question}"}]},
]
r = client.responses.create(model=dep, input=input_items, tools=sorted_tools)
log(r.usage.input_tokens, r.usage.input_tokens_details.cached_tokens)
```

**3. Key trade-offs**

- **A late timestamp** means the model sees "now" after a lot of context. That's rarely a problem, and it's far cheaper than a miss.
- **Diffs instead of in-place edits** keep the prefix stable, but the model sees stale file text plus a patch. Rebuild the snapshot when the diff gets large.
- **Breakpoints and 12-hour time-to-live (TTL)** raise hit rates but can add cache-write charges on GPT-5.6. Use them only for prefixes that are reused.
- **Caching cuts prefill, not reasoning or output time.** For latency at 150,000 tokens, also question whether the whole repository belongs in context, or whether retrieval over it would do.

#### Follow-up question and quick answer

> **Follow-up:** Hits are fine for an hour, then drop to zero after lunch. Why?
>
> **Quick answer:** Eviction, not prefix drift. Learn says in-memory caches typically clear after 5 to 10 minutes of inactivity. Use a longer retention option where the model supports it: `prompt_cache_options.ttl` on GPT-5.6, or extended retention on supported earlier models. Otherwise accept a cold first turn after a pause.

> 🔗 **Go deeper:** [Prompt caching and prefix caching](#rag-multimodal-latency/h-prompt-caching-and-prefix-caching) · [3. Python: explicit cache breakpoints on GPT-5.6 and later](#rag-multimodal-latency/h-3-python-explicit-cache-breakpoints-on-gpt-5-6-and-later) · [Prompt caching: the discount for being consistent](#llmops-finops/h-prompt-caching-the-discount-for-being-consistent)

### Q324. Cache breakpoints break the gpt-5.5 fallback

> **Scenario.** During a regional failover, a retailer's gateway shifts traffic from gpt-5.6 to a gpt-5.5 fallback deployment, and every request fails with HTTP 400. The shared client library recently started adding explicit prompt-cache breakpoints to all calls. What went wrong, and how do you make request shaping model-aware across a mixed pool?

#### Architectural answer

**1. Root cause / core challenge**

The request is valid for one model family and invalid for the other. The gateway made a routing decision that the client never saw. Learn's prompt-caching page is explicit: "Models before the GPT-5.6 family don't support `prompt_cache_options` or `prompt_cache_breakpoint`. Requests that include these parameters return a `400` error." The library change was tested against gpt-5.6, the only model the primary pool serves, so the fallback path never saw the new request shape until the outage forced it.

This is a general hazard, not a one-off. Other fields also differ across the pool:

- `reasoning_effort: "max"` works only on GPT-6 or GPT-5.6 models.
- `prompt_cache_retention` applies to earlier models and is deprecated on GPT-5.6.
- Breakpoint support also depends on deployment type: on provisioned (PTU-M) deployments, Learn lists breakpoints for GPT-6 and newer only, not GPT-5.6.

Any one of these turns a failover into an outage. The failover drills, if any, ran before the library change.

To prove it:

- The 400 body names the rejected parameter.
- Replay one failed request to the gpt-5.5 deployment with `prompt_cache_options` and the breakpoints removed, and it succeeds.
- An APIM trace, or a backend dimension in your logs, shows every 400 came from the fallback backend.

**2. Production architectural fix**

1. **Mitigate now.** Turn off the breakpoint feature flag in the library, or strip the fields at the gateway for the fallback (snippet below). Learn's default `implicit` mode already places a breakpoint on the latest message, so gpt-5.6 still caches without the explicit fields.
2. **Keep a capability registry.** Keep one versioned record per deployment: model family and version, deployment type, and supported fields and values (breakpoints, TTL values, effort values, `reasoning.context` modes, retention). Generate it from Learn's tables during review, and never infer it at runtime.
3. **Shape the request after the routing decision.** Whoever picks the backend applies the transform. Either the gateway routes explicitly (primary pool, then a fallback branch that downgrades the body), or clients send a lowest-common-denominator request that the gateway enriches only for capable backends. The client must never assume which model it will reach.
4. **Treat 400s on failover as configuration errors.** Don't retry them across the pool. Alert at once with the parameter name.
5. **Add guardrails.** Contract tests run every request template against every model in every pool, in CI and nightly. Monthly failover drills force the primary breaker open in pre-production and assert zero 400s. Any shared-library change that adds a field must name its supported models in the registry.

```xml
<!-- Shape only: downgrade the body when routing to the gpt-5.5 fallback -->
<when condition="@(context.Variables.GetValueOrDefault<string>("target") == "fallback-gpt55")">
  <set-backend-service backend-id="aoai-gpt55-fallback" />
  <set-body>@{
    var b = context.Request.Body.As<JObject>(preserveContent: true);
    b.Remove("prompt_cache_options");
    foreach (var t in b.SelectTokens("$..prompt_cache_breakpoint").ToList())
        t.Parent.Remove();
    return b.ToString();
  }</set-body>
</when>
```

**3. Key trade-offs**

| Approach | Gain | Cost |
| --- | --- | --- |
| Gateway transforms | One place, and clients stay simple | Policy logic to test, and body parsing adds latency |
| Lowest common denominator | Nothing breaks on failover | Loses 5.6-only savings unless the gateway enriches |
| Same-model fallback only | No shape drift | Needs gpt-5.6 capacity in the fallback region, which may not exist |
| Contract tests per model | Catches drift before outages | Token cost and test upkeep for every template |

#### Follow-up question and quick answer

> **Follow-up:** The 400s are fixed. What quality risk remains when the fallback runs?
>
> **Quick answer:** gpt-5.5 can behave differently on the same prompt, and it loses explicit breakpoints, so latency and cost rise too. Run your evaluation set against the fallback model and publish its scores as the degraded mode. Tag fallback-served answers so support can tell what happened.

> 🔗 **Go deeper:** [9. Per-route reasoning effort, with model capabilities](#rag-context-engineering/h-9-per-route-reasoning-effort-with-model-capabilities) · [APIM backend pools, circuit breakers and PTU spillover](#rag-multimodal-latency/h-apim-backend-pools-circuit-breakers-and-ptu-spillover) · [3. Python: explicit cache breakpoints on GPT-5.6 and later](#rag-multimodal-latency/h-3-python-explicit-cache-breakpoints-on-gpt-5-6-and-later)

### Q325. Round-robin scatters the prompt cache

> **Scenario.** A telecom's customer-care assistant served 70% of input tokens from the prompt cache until the team spread traffic round-robin across four deployments; the hit rate fell to 12% and p50 latency rose 40%. Why, and how do you restore cache locality without giving up load spreading?

#### Architectural answer

**1. Root cause / core challenge**

A prompt cache is computation held on the serving side, not a shared store. Learn describes it as a temporary cache of processed input-token computations. Extended retention offloads key/value tensors to GPU-local storage. The `prompt_cache_key` parameter exists to "route related requests" to improve the hit rate. Learn doesn't document caches being shared across deployments, and says they're never shared across subscriptions. So treat each deployment as its own cache. The hit-rate drop is itself the evidence.

Round-robin breaks locality twice:

- **Turns scatter.** Turn 2 of a conversation lands on the deployment that served turn 1 only one time in four. As a rough model, 70% × ¼ ≈ 17.5%.
- **Caches go cold.** Each deployment now sees a quarter of the traffic for each shared prefix, such as the care-policy instructions. Idle gaps grow past the 5 to 10 minutes after which Learn says in-memory caches typically clear.

Together these explain 12%. The p50 rise is the uncached prefill. If any member is provisioned, misses also cost capacity: before GPT-6, cached input tokens don't consume PTU capacity.

To prove it, chart `cached_tokens / input_tokens` per deployment and per conversation. Then send one long prefix to deployment A twice (a hit) and then to B (a miss).

```mermaid
flowchart LR
  C["Care app"] --> G["API Management"]
  G --> H{"Hash of conversation<br/>or prefix key"}
  H --> D1["Deployment 1"]
  H --> D2["Deployment 2"]
  H --> D3["Deployment 3"]
  H --> D4["Deployment 4"]
  D1 -. "breaker open: next in ring" .-> D2
```

**2. Production architectural fix**

1. **Route by affinity, not by turn.** Compute a key in APIM: the conversation ID for history, plus a prefix-family ID for the shared system prompt. Hash it with rendezvous or consistent hashing onto the four backends, using `set-backend-service`. Every turn of a conversation and every request sharing a prefix family then hit the same warm cache.
2. **Or use APIM session awareness.** Pools support `sessionAffinity` with a session ID cookie under round-robin, weighted or priority balancing. Server-side callers must store and replay the `Set-Cookie` value per conversation. Learn shows only a cookie source, so check the docs for other sources.
3. **Keep failover inside the hash.** Each backend keeps its own circuit breaker. If the chosen one is tripped or returns 429, go to the next backend in that key's ring order, so the fallback is also stable and warms up.
4. **Spread hot keys deliberately.** A single prefix family hammered by every agent would pin one deployment. Split it into N sub-keys (`care-v7#0..3`, chosen by conversation hash), so each copy stays warm and load still spreads. On pre-GPT-5.6 models, also send that key as `prompt_cache_key`. Learn notes that above about 15 requests per minute per prefix-and-key pair, some requests may miss.
5. **Add guardrails.** Alert on hit rate per deployment against a baseline. Load-test any routing change with cache hit rate as a pass criterion, next to p50 and 429 rate.

**3. Key trade-offs**

- **Hash affinity** restores most of the hit rate, but load follows key popularity, so one deployment can run hotter. Use bounded-load hashing or sub-keys, and size each deployment's TPM for its share plus a failover share.
- **Cookie affinity** is built in, but puts state handling on every client, and it pins users rather than prefix families.
- **Failover** moves a conversation to a cold cache, so expect a latency blip after each breaker trip. That's acceptable.
- **Plain round-robin** is still right for short prompts under 1,024 tokens, which never cache anyway.

#### Follow-up question and quick answer

> **Follow-up:** Why not just merge the four deployments into one with four times the quota?
>
> **Quick answer:** If quota and region rules allow, that is simpler: one deployment, one cache domain, and the service handles placement. Teams split deployments for regional resilience or quota ceilings. In that case keep the split, and make routing cache-aware as above, as in [Q323](#sa-m07/h-q323-dynamic-prefix-breaks-the-prompt-cache)'s prefix discipline applied across backends.

> 🔗 **Go deeper:** [Prompt caching and prefix caching](#rag-multimodal-latency/h-prompt-caching-and-prefix-caching) · [7. Bicep: a backend pool with circuit breakers, priority and weight](#rag-multimodal-latency/h-7-bicep-a-backend-pool-with-circuit-breakers-priority-and-weight) · [Prompt caching: the discount for being consistent](#llmops-finops/h-prompt-caching-the-discount-for-being-consistent)

### Q326. Flash Optimized Redis has no vector search

> **Scenario.** To save money, a ride-hailing app's platform team backs its APIM semantic cache with Azure Managed Redis on the Flash Optimized tier. The lookup policy never returns a hit, and nobody can explain why. What is missing from that tier, and how do you choose the tier and size for semantic caching?

#### Architectural answer

**1. Root cause / core challenge**

A semantic cache is a vector search, not a key lookup. `llm-semantic-cache-lookup` embeds the prompt and looks for a nearby cached prompt in the external cache. Learn's prerequisites call for Azure Managed Redis with the **RediSearch** module, and RediSearch is what provides vector search. Learn's module table is explicit: RediSearch is available on Memory Optimized, Balanced and Compute Optimized, and **not on Flash Optimized**. Only RedisJSON runs there. The team bought a cache that can store entries but can never search them.

Two more facts explain why "nobody can explain why":

- **It fails silently.** The store policy's usage notes say that if a cache operation fails, the API call doesn't raise an error. Every request quietly falls through to the model, so the symptom is only a 0% hit rate and an unchanged token bill.
- **It wasn't even cheaper.** Flash Optimized starts at about 250 GB. It's designed for very large datasets that tier cold values to NVMe. A semantic cache usually needs a few gigabytes.

To prove it:

- Check the database's module list in the portal or with `az redisenterprise database show`. RediSearch will be absent.
- Trace one request twice in the APIM test console. The second trace should show a cache hit in the lookup output, and here it doesn't.
- Repeat the test against a Balanced cache with RediSearch, and the hit appears.

**2. Production architectural fix**

1. **Protect the backend now.** Learn recommends a `rate-limit` or `rate-limit-by-key` policy straight after the lookup. A cache that has never worked has been hiding no load. A cache that later fails would suddenly pass on every request it used to absorb.
2. **Create a new cache. You can't convert this one.** Learn says you can't scale between Flash Optimized and the in-memory tiers. With Redis 7.4, modules can be chosen only at creation. Redis 8.2 includes all modules on the in-memory tiers, but it's in preview.
   - Choose the **Enterprise** or **NoCluster** clustering policy. RediSearch doesn't support `OSSCluster`, and the policy can't be changed later.
   - APIM connects with a connection string. Learn says Entra authentication from APIM to Azure Managed Redis isn't supported yet, so enable access keys and keep the string in a named value.
3. **Pick the tier by what runs out first:**
   - **Balanced** (4:1 memory to vCPU) is the default.
   - **Memory Optimized** (8:1) suits a large cache that handles few lookups.
   - **Compute Optimized** (2:1) suits a small cache that handles a very high lookup rate, because every vector lookup uses CPU.
4. **Size from entries, not traffic.** A cache entry holds roughly an embedding, the prompt, the response and metadata. Learn doesn't document APIM's entry layout, so measure it: load 10,000 test entries and divide the used-memory metric. Illustrative arithmetic:
   - Embedding: 1,536 dimensions × 4 bytes ≈ 6 KB.
   - Response, prompt and metadata: about 3 KB.
   - Total: about 9 KB per entry.
   - Live entries ≈ distinct prompts per TTL window × the number of `vary-by` partitions. For example, 400,000 × 3 = 1.2 million entries ≈ 11 GB.
   - Add headroom for vector-index overhead, then choose the next size up. Treat these as planning numbers, not limits.
5. **Make it observable.** Alert on hit rate, Redis memory and cache errors. Learn's Redis semantic-cache tutorial lists these signals. A silent failure must never last weeks again.

```bash
# Shape only: check current flags in the az redisenterprise reference
az redisenterprise create -g rg-ride -n ride-semcache -l uksouth \
  --sku Balanced_B10 --clustering-policy EnterpriseCluster \
  --modules name=RediSearch --access-keys-auth Enabled
```

**3. Key trade-offs**

| Choice | Gain | Cost |
| --- | --- | --- |
| Balanced | Safe default | May over-buy memory or CPU for skewed workloads |
| Compute Optimized | Lowest lookup latency at high QPS | Pays for vCPUs you need only at peak |
| NoCluster | Simple | Learn notes only NoCluster can later move to clustered, so plan growth |
| App-level cache (RedisVL) | Custom filters and thresholds | You own code that APIM already provides |

#### Follow-up question and quick answer

> **Follow-up:** Why not use APIM's built-in cache and skip Redis altogether?
>
> **Quick answer:** The semantic-cache prerequisites call for an external Azure Managed Redis with RediSearch, because the lookup is a vector similarity search. The built-in cache serves exact-key policies such as `cache-lookup-value`. Use it for those, and use the external RediSearch cache for semantic lookups.

> 🔗 **Go deeper:** [Semantic caching: answering the same question once](#llmops-finops/h-semantic-caching-answering-the-same-question-once) · [Semantic cache hit-rate maths](#llmops-finops/h-semantic-cache-hit-rate-maths) · [Azure Managed Redis: memory first, then throughput](#sd-numbers/h-azure-managed-redis-memory-first-then-throughput)

### Q327. Loose threshold turns cancel into change

> **Scenario.** An airline loosens its APIM semantic-cache score threshold to 0.3 to lift the hit rate from 9% to 35%. Within a week, "Can I cancel for free?" is answered with the cached reply to "Can I change for free?". How do you tune the threshold, decide what must never be cached, and measure false hits?

#### Architectural answer

**1. Root cause / core challenge**

The team turned the dial the wrong way without realising it. In `llm-semantic-cache-lookup`, `score-threshold` runs from 0.0 to 1.0, and Learn says **lower values require higher similarity**. It behaves like a distance, not a similarity. Prompts scoring above the threshold miss.

So 0.3 is a **looser** cache, not a stricter one. Learn suggests starting around 0.05 and warns that values above 0.2 may lead to cache mismatches.

Embeddings place "cancel for free" and "change for free" close together because they share every word but one. To an embedding model they are the same topic, while to the airline they are different policies. Most of the jump from 9% to 35% was false hits: wrong answers delivered fast and confidently.

To prove it:

- Replay a labelled set of paraphrase pairs through a test gateway with an isolated cache. Learn doesn't publish the scoring formula, so calibrate through the real policy rather than computing cosine yourself.
- For each pair, seed prompt A, send prompt B, and record hit or miss at thresholds 0.05, 0.1, 0.2 and 0.3.
- The near-miss pairs flip to hits as the threshold rises.

**2. Production architectural fix**

1. **Tighten now.** Go back to about 0.05 and redeploy. Then flush the bad entries by bumping a version value in `vary-by`. Old entries become unreachable and age out by TTL.
2. **Build the calibration set.** Use 500 or more pairs (illustrative):
   - must-match paraphrases, such as "free cancellation?" and "can I cancel without a fee?";
   - must-not-match near-misses: cancel/change, refund/voucher, infant/child, checked/cabin bag, before/after 24 hours.
   - Sweep the threshold per route. Choose the loosest value whose false-hit rate on the must-not-match set is zero at a stated sample size. Accept the hit rate that follows.
3. **Define never-cache classes and enforce them before the lookup.** Learn's Redis guidance says not to cache personalised, regulated, safety-critical or time-sensitive prompts. For an airline that means:
   - fare rules, refunds and compensation;
   - anything with a booking reference or personal data;
   - flight status and disruption;
   - any answer that depends on a tool call.
   The orchestrator classifies each question and sends a trusted cache-class header, and APIM skips the lookup for these classes.
4. **Use the other policy knobs.**
   - Set `ignore-system-messages="true"` so a long shared system prompt doesn't dominate the similarity.
   - Set `max-message-count` so deep conversations skip the cache.
   - Partition by language and product with `vary-by`.
5. **Measure false hits in production.**
   - On a hit, the backend section shouldn't run, so a variable set there marks misses. Confirm this in a trace first.
   - At store time, log a hash of each prompt and response. On a hit, the response hash leads you back to the original prompt.
   - Each day, sample hits and ask an LLM judge whether the cached answer correctly answers the new question. Humans review the disagreements.
   - Report the **correct-hit rate**, not the raw hit rate.

```xml
<!-- Shape only: check the policy references before use -->
<choose>
  <when condition="@(context.Request.Headers.GetValueOrDefault("x-cache-class","none") == "faq")">
    <llm-semantic-cache-lookup score-threshold="0.05"
        embeddings-backend-id="embeddings-backend" embeddings-backend-auth="system-assigned"
        ignore-system-messages="true" max-message-count="4">
      <vary-by>@(context.Request.Headers.GetValueOrDefault("x-locale","en-GB"))</vary-by>
      <vary-by>{{semcache-version}}</vary-by>
    </llm-semantic-cache-lookup>
  </when>
</choose>
```

**3. Key trade-offs**

- **A strict threshold** might cut the raw hit rate back towards 9%, but every hit is safe. The cache's value is cost and latency, and correctness isn't negotiable.
- **An allow-list of cacheable classes** is safer than a deny-list, but it needs an intent classifier and its own evaluation.
- **An LLM judge** catches subtle mismatches. Because it runs offline it adds no latency, but it finds errors after customers have seen them. For pre-serve verification you need an app-level cache.
- **Partitioning** raises safety but splits the cache, so more partitions mean fewer hits.

#### Follow-up question and quick answer

> **Follow-up:** Could you verify each hit before serving it instead of tightening the threshold?
>
> **Quick answer:** Yes, with an app-level cache such as RedisVL: fetch the nearest entry, then ask a small model whether the cached answer fits the new question, and serve it only on a yes. That adds a model call to every hit, so it saves cost on long answers but gives back some latency. APIM's policy has no hook for that check.

> 🔗 **Go deeper:** [Semantic caching: reusing answers, carefully](#rag-multimodal-latency/h-semantic-caching-reusing-answers-carefully) · [Q37. What are the risks of semantic caching for a RAG bot?](#rag-interview-tier2/h-q37-what-are-the-risks-of-semantic-caching-for-a-rag-bot) · [Edge-case sets and adversarial sets](#llmops-golden-datasets/h-edge-case-sets-and-adversarial-sets)

### Q328. Permission-scoped keys for a RAG semantic cache

> **Scenario.** A professional-services firm's semantic cache in front of its permission-trimmed RAG assistant served a junior analyst a cached answer quoting a board paper she cannot open. Varying the cache by user fixes the leak but drops the hit rate from 30% to 3%. How do you keep the cache's value without crossing permission scopes?

#### Architectural answer

**1. Root cause / core challenge**

The cache sat after security trimming, but its key ignored what had been trimmed.

1. A partner asked a question. Retrieval returned board-paper chunks he can read, and the answer quoted them.
2. The gateway cached that answer under the question's embedding. In many RAG designs the retrieved context goes into the system message. With `ignore-system-messages="true"`, the similarity then rests mainly on the user's question.
3. The analyst asked the same question. Her trimmed retrieval was different, but the lookup never compared contexts. It matched the question and returned his answer.

Learn's lookup notes say to control cross-user access with `vary-by` on "user or user-group identifiers". Per-user keys are correct but useless, because the 30% came from colleagues asking the same things. The right partition is **what the answer was built from**, not who asked.

To prove it, log a fingerprint of the retrieved chunk IDs on every miss and every hit. Leaking hits show a different fingerprint from the request that stored them.

**2. Production architectural fix**

1. **Contain now.**
   - Flush by bumping the version in `vary-by`.
   - Disable caching for any request whose retrieval touched confidential-labelled content.
   - Review the cache-hit logs for other cross-scope serves.
2. **Key on the evidence (a retrieval-conditioned key).**
   - The orchestrator runs permission-trimmed retrieval first, using native ACLs with the user's token in `x-ms-query-source-authorization`, or security filters.
   - It then computes a hash of the sorted chunk IDs plus each chunk's content hash and sends it in a header, for example `x-ctx-fp`.
   - APIM adds that header to `vary-by`. Two users share an entry only when their trimmed retrieval was identical, so neither sees a passage the other didn't retrieve. Retrieval runs on every request, but it costs far less than generation.
3. **Or key on the access class**, a coarser and higher-hit option.
   - Map each user's groups to the small set of corpus access classes they can read, such as public, firm-wide, practice and board.
   - Hash that sorted set. Most analysts share one class set, so they share entries.
   - This depends on the corpus being labelled by class. A per-user group hash would fragment almost as badly as per-user keys.
4. **Never cache the top class.** Answers citing board or client-confidential material bypass the cache. Their volume is small and the risk is large.
5. **Trust the header only from the orchestrator.** Validate the orchestrator's managed-identity token at the gateway, so a browser can't forge a fingerprint.
6. **Re-check citations on a hit.** Before serving, check that every cited document ID is still visible to this user, by filtering a search on those IDs with the user's token. Fail closed.
7. **Test for leaks continuously.** Run canary documents and two-persona replay tests in CI.

```xml
<!-- Shape only -->
<validate-azure-ad-token tenant-id="{{tenant-id}}">
  <client-application-ids><application-id>{{orchestrator-app-id}}</application-id></client-application-ids>
</validate-azure-ad-token>
<llm-semantic-cache-lookup score-threshold="0.05" embeddings-backend-id="embeddings-backend"
    embeddings-backend-auth="system-assigned" ignore-system-messages="true">
  <vary-by>@(context.Request.Headers.GetValueOrDefault("x-ctx-fp","nocache-" + context.RequestId))</vary-by>
  <vary-by>{{semcache-version}}</vary-by>
</llm-semantic-cache-lookup>
```

**3. Key trade-offs**

| Key | Hit rate | Safety | Cost |
| --- | --- | --- | --- |
| Per user | About 3% | Safe | Most of the cache's value is lost |
| Access-class set | Near the original for common classes (illustrative) | Safe if labels are right | Needs labelling discipline |
| Retrieved-context fingerprint | Lower when retrieval varies | Safe by construction | Retrieval on every request |
| Question only | 30% | Leaks | Not acceptable |

#### Follow-up question and quick answer

> **Follow-up:** If the analyst's access to a matter is revoked, does the fingerprint protect you?
>
> **Quick answer:** Only as fast as the search permissions refresh. Learn says ACL refresh is not immediate revocation, so a revoked user can still retrieve, and therefore match, until the index catches up. For high-sensitivity matters, add the live citation re-check against the source system and a short TTL, or don't cache them at all.

> 🔗 **Go deeper:** [5. C#: a tenant-and-ACL-aware semantic cache key, and the lookup](#rag-multimodal-latency/h-5-c-a-tenant-and-acl-aware-semantic-cache-key-and-the-lookup) · [Security trimming: filter in the query](#rag-memory-security/h-security-trimming-filter-in-the-query) · [Leak tests: prove it, continuously](#rag-memory-security/h-leak-tests-prove-it-continuously)

### Q329. Semantic cache outlives a rule change

> **Scenario.** A tax-software vendor's assistant keeps serving last week's cached answer about a filing threshold for two days after the rule changed and the index was updated. How do you tie semantic-cache entries to corpus versions, invalidate them on re-index, and decide which question types may be cached at all?

#### Architectural answer

**1. Root cause / core challenge**

The cache and the index have independent lifecycles, and nothing links them. Re-indexing updated the chunks in Azure AI Search, but the gateway cache in Azure Managed Redis knew nothing about it. Each entry lives for its `duration` (the TTL in seconds), which was probably set to days for a good hit rate. Similarity matching makes it worse: "what's the threshold this year?" matches last week's "what's the 2026/27 threshold?", whatever changed underneath.

Learn's Redis guidance names this risk. It says to version cache entries and not to cache time-sensitive content. APIM offers no documented way to delete selected semantic entries by key.

To prove it:

- Pull the cache-hit log for the threshold question. Hits continue after the index update time.
- The cited chunk in the cached answer carries the old content hash.

```mermaid
flowchart LR
  subgraph ingest["Indexing pipeline"]
    D["Rule document changes"] --> IX["Azure AI Search re-index"]
    IX --> H["Chunk content hash updated"]
  end
  Q["User question"] --> O["Orchestrator"]
  O --> R["Trimmed retrieval"]
  R --> FP["Fingerprint of chunk IDs and hashes"]
  FP --> G["API Management semantic cache"]
  H -.-> R
  G --> M{"Same fingerprint?"}
  M -- "yes" --> HIT["Serve cached answer"]
  M -- "no" --> LLM["Call model and store"]
```

**2. Production architectural fix**

1. **Stop the bleeding.** Bump a version named value used in `vary-by`. Every existing entry becomes unreachable at once and ages out by TTL. A full Redis flush also works, but it wipes anything else sharing that database.
2. **Key on content, not on index runs.**
   - Store a content hash per chunk at indexing time.
   - The orchestrator sends a fingerprint of the retrieved chunk IDs and their hashes, the same mechanism as Q328, and APIM adds it to `vary-by`.
   - When the threshold paragraph changes, its hash changes, so every answer built on it misses on the very next request. Answers built on unchanged chunks keep hitting.
   - Keying on a global corpus version would flush everything nightly. Keying on content invalidates exactly what changed.
3. **Make TTL a policy decision.** `duration` accepts policy expressions, so set it by cache class: hours for stable how-to answers, minutes for anything citing effective-dated rules.
4. **Decide what may be cached at all.** The orchestrator tags each question type:
   - **Cacheable:** product how-to, navigation and definitions that rarely change.
   - **Short TTL:** rule explanations that cite a specific dated source.
   - **Never:** thresholds, rates and deadlines asked in relative time ("this year", "current"), personal calculations, and anything that needs the user's data or a tool call.
   Learn's guidance lists time-sensitive and highly personalised prompts as ones not to cache.
5. **Add effective dates to retrieval.** Index `effective_from` and `effective_to` on every chunk and filter on the date the question refers to. Otherwise even a fresh model call can mix the old and new rules.
6. **Gate each re-index.** After a re-index, the pipeline replays golden questions for the changed documents through the full stack, including the gateway. It fails if any answer cites a superseded hash. Alert on hits whose cited hash is no longer in the index.

```xml
<!-- Shape only -->
<llm-semantic-cache-store duration="@(context.Request.Headers.GetValueOrDefault("x-cache-class","") == "howto" ? 21600 : 600)" />
```

**3. Key trade-offs**

- **Content fingerprints** invalidate precisely, but they need retrieval before every lookup and a content hash stored per chunk.
- **A global version bump** is simple, but every re-index empties the cache and causes a cold-start cost spike.
- **Short TTLs everywhere** need no wiring. They still serve stale answers for up to one TTL, and they reduce hits on stable content.
- **Not caching rule questions** costs tokens on the most-asked queries at peak filing season. That is the right price for a regulated answer.

#### Follow-up question and quick answer

> **Follow-up:** Peak season brings 10 times the traffic. Can you still cache the threshold question safely?
>
> **Quick answer:** Yes, once it's anchored. Rewrite relative dates to absolute tax years in the orchestrator, key on the content fingerprint, and give it a short TTL. After any rule change, the first request misses and re-populates, and the rest hit the corrected answer.

> 🔗 **Go deeper:** [Versions and effective dates: the policy that changed in June](#rag-chunking/h-versions-and-effective-dates-the-policy-that-changed-in-june) · [6. APIM policy: tenant limits, semantic cache, pool and metrics](#rag-multimodal-latency/h-6-apim-policy-tenant-limits-semantic-cache-pool-and-metrics) · [Semantic caching: answering the same question once](#llmops-finops/h-semantic-caching-answering-the-same-question-once)

## RAG ingestion: parsing, chunking, permissions and freshness (Q330–Q337)

### Q330. Tables split from their header rows

> **Scenario.** An insurer's policy-wording assistant gets coverage-limit questions wrong 30% of the time. The limits sit in tables that fixed 512-token chunks cut in half, separating values from their header rows. How do you redesign parsing and chunking with layout-aware Markdown output, and what does it cost at indexing time?

#### Architectural answer

**1. Root cause / core challenge**

A table's meaning lives in its header row. Plain PDF text extraction flattens a table into a run of numbers. A fixed 512-token splitter then cuts wherever the count lands, so a chunk ends up as "2,500 50,000 1,000" (illustrative values) with no column names, product or section. Two things go wrong:

- **Retrieval suffers.** A question about the contents limit on the Gold policy has nothing to match on.
- **Generation suffers.** Even when the right chunk arrives, the model has to guess which column each value belongs to.

The 30% error rate is a parsing and chunking failure, not a model failure.

To prove it:

- For each failed golden question, find the chunk that holds the correct cell. Check whether that chunk also contains the cell's header row and the section heading.
- Compute a **table split rate**: the share of tables whose cells span more than one chunk.
- Expect most failures to sit on split tables.

**2. Production architectural fix**

1. **Parse with layout.**
   - Document Intelligence layout (v4) can output Markdown. Learn says tables come out as HTML tables with header cells, `rowspan` and `colspan`, captions and footnotes, and headings as Markdown headings.
   - For new Azure AI Search skillsets, Learn recommends the **Content Understanding skill** over the Document Layout skill. It produces Markdown tables, recognises tables that cross pages, and supports chunks that span pages.
   - Keep the Document Layout skill only in existing pipelines. Its Markdown mode gives you `h1` to `h6` section fields.
2. **Chunk by structure.**
   - Use semantic chunking (`method: semantic`, `unit: tokens`), which follows layout, paragraph and heading boundaries.
   - Learn doesn't promise that a large table is never split. So make tables atomic up to a size cap, such as 2,000 tokens (illustrative). Above the cap, use a custom skill to split by row groups and repeat the header row, the caption and the heading path in every piece.
3. **Index two views of each table.**
   - Store the whole table as the chunk the model reads.
   - Also store row-level sentences for embedding, such as "Gold Home — Contents — Limit 50,000 — Excess 250" (illustrative). Point them to the parent table, so a search hits the row and the model receives the full table.
4. **Carry the context into every chunk.** Use index projections to map product, wording version, the section path (`header_1` to `header_3`) and page numbers onto each chunk. Filter on product and version at query time.
5. **Evaluate before you switch.**
   - Build a table-question set covering every product and limit type, with exact-match scoring on the numbers.
   - Measure recall@5 for the chunk that contains both the cell and its header.
   - Build the new index next to the old one, compare the two, then repoint the application.

```json
{ "@odata.type": "#Microsoft.Skills.Util.ContentUnderstandingSkill",
  "context": "/document",
  "chunkingProperties": { "method": "semantic", "unit": "tokens", "maximumLength": 1200 },
  "extractionOptions": ["locationMetadata"],
  "inputs":  [ { "name": "file_data", "source": "/document/file_data" } ],
  "outputs": [ { "name": "text_sections", "targetName": "text_sections" } ] }
```

**3. Key trade-offs**

The cost of this redesign sits at indexing time.

- **Analysis is billed per page.** Layout analysis is billed by pages analysed (see the pricing page). The Document Layout skill gives 20 free documents per indexer per day, then charges at the Foundry Tools Standard price. The Content Understanding skill has no free allowance, and image descriptions add model charges. A full re-index of 3,000 wordings × 80 pages is 240,000 billable pages (illustrative).
- **Timeouts still cost money.** The Document Layout skill times out on documents that need more than five minutes and still charges for them. The Content Understanding skill polls for up to eight minutes. Rerunning or resetting the indexer pays for the analysis again.
- **Row sentences multiply chunk counts.** That raises embedding tokens and vector storage, so check your search tier's vector quota.
- **The return.** Correct limits on a regulated product, at a one-off cost per document version.

#### Follow-up question and quick answer

> **Follow-up:** Why not just send the whole policy wording to a long-context model and skip chunking?
>
> **Quick answer:** At this scale, every question would pay for tens of thousands of input tokens. Accuracy on facts buried mid-context is also uneven, and you lose citations to a specific table. Layout-aware parsing is paid once per document version, while long context is paid on every question.

> 🔗 **Go deeper:** [Table serialisation: four strategies](#rag-ingestion/h-table-serialisation-four-strategies) · [Integrated vectorization with the Document Layout skill](#rag-ingestion/h-integrated-vectorization-with-the-document-layout-skill) · [Strategy 3: document structure (Markdown headers)](#rag-chunking/h-strategy-3-document-structure-markdown-headers)

### Q331. Product context missing from near-identical fee chunks

> **Scenario.** A card issuer's product-terms assistant retrieves the right fee paragraph but for the wrong card, because 1,200 near-identical chunks from 40 product booklets never mention the product name. How do you add document context to every chunk, and how do you prove the retrieval gain before re-indexing everything?

#### Architectural answer

**1. Root cause / core challenge**

Chunking removed the one fact that tells the cards apart. Forty booklets share a template, so "The annual fee is charged on your account anniversary" appears 40 times with small differences. The product name sits on the cover page and in the file name, and no chunk contains it. All three ranking signals therefore see near-duplicates:

- **BM25** finds the query's product name in no chunk, so it ranks on the shared fee wording.
- **The vector leg** embeds 40 almost identical passages close together, so which one wins is close to chance.
- **The semantic ranker** reranks what it is given. It can't recover a product name that isn't in the text.

A second gap: the index has no filterable product field, so the app can't narrow to the customer's card even when it knows it.

To prove it, log the top 10 chunks and their parent booklets for 50 failing questions. If the correct booklet ranks no better than its template siblings, you've found the cause.

**2. Production architectural fix**

1. **Filter whenever you know the product.** A signed-in customer's card is known before retrieval. Add filterable `product_id` and `product_name` fields, and send `product_id eq '...'` as a trusted filter. For a knowledge base, that's `filterAddOn`. This removes the 39 wrong cards before ranking starts.
2. **Add metadata to every chunk.** Learn says index projections need every child field mapped explicitly. Map `title`, `product_name`, `booklet_edition` and the section path to every chunk. If you use the Document Layout skill, the section path comes from its `sections` h1–h3 output. Make `product_name` searchable, so the BM25 leg matches it. Set it as the title field in the semantic configuration, so the ranker sees it.
3. **Put a short header into the text you embed.** The vector leg sees only the text you embed, so prepend something like `Product: Platinum Rewards | Booklet 2026-09 | Fees > Foreign transactions`. A small custom skill can build this string from the same metadata. Keep it short: a long header pulls a booklet's chunks towards one vector.
4. **Use LLM-written context only where the header isn't enough.** This is Anthropic's **contextual retrieval** technique (September 2024). A model reads the whole document and writes a 50–100 token context for each chunk. Anthropic reported that this, with contextual BM25, cut top-20 retrieval failures by 49% on its test sets. In Azure, the GA GenAI Prompt skill can produce this context during indexing. Learn lists a fixed 30-second request timeout and model-token billing for it. Use it where metadata can't say which product a chunk is about, such as comparison tables.
5. **Prove the gain on a shadow index.**
   - Build a labelled set of about 200 questions (illustrative). Each one names a product and lists the correct chunk IDs as qrels.
   - Index the variants into side-by-side indexes: baseline, metadata fields, embedded header, header plus filter.
   - Score recall@5, MRR and a wrong-product rate, meaning the share of top-5 results from another card.
   - If you sample, sample whole product families; a random sample removes the near-duplicates you're trying to measure.
   - At 1,200 chunks a full shadow build is cheap. The real cost is risk, so repoint the index alias only when the gates pass.

```json
// Shape only: index projection mappings (check names against your skillset)
{ "name": "chunk",           "source": "/document/pages/*" },
{ "name": "chunk_for_embed", "source": "/document/pages/*/headered_text" },
{ "name": "product_id",      "source": "/document/product_id" },
{ "name": "product_name",    "source": "/document/product_name" },
{ "name": "section_path",    "source": "/document/pages/*/section_path" }
```

**3. Key trade-offs**

| Option | Gain | Cost |
| --- | --- | --- |
| Product filter | Removes cross-card confusion completely | Needs a known product; a wrong filter returns nothing |
| Metadata fields plus semantic title | Cheap, deterministic, no extra model calls | Doesn't help the vector leg |
| Embedded header | Fixes the vector leg | Re-embedding; a long header blurs ranking within a booklet |
| LLM context per chunk | Handles implicit references | Model tokens per chunk, non-deterministic, re-runs on every edit |

#### Follow-up question and quick answer

> **Follow-up:** A customer asks how the foreign-transaction fee on their card compares with the premium card. Your product filter now blocks the answer.
>
> **Quick answer:** Make the filter a set, not a single value: `search.in(product_id, 'a,b')`, or run one retrieval per product so each card gets its own top results. Agentic retrieval's query planning can split the question the same way. Keep the header in each chunk so the model can attribute every fee to the right card when it writes the comparison.

> 🔗 **Go deeper:** [Strategy 7: contextual retrieval](#rag-chunking/h-strategy-7-contextual-retrieval) · [Metadata: what goes on the back of the card](#rag-chunking/h-metadata-what-goes-on-the-back-of-the-card) · [Building labelled qrels](#llmops-rag-eval/h-building-labelled-qrels)

### Q332. Layout skill timeouts on 1,800-page manuals

> **Scenario.** A manufacturer's nightly ingestion of 1,800-page equipment manuals through the Document Layout skill fails on its largest files, yet each failed attempt is still billed. Which processing limits are you hitting, and how do you redesign ingestion for very large documents without losing section structure?

#### Architectural answer

**1. Root cause / core challenge**

The limit is processing time, not page count. The Document Layout skill calls the Document Intelligence layout model, which accepts up to 2,000 PDF pages and 500 MB on the paid tier, so 1,800 pages is within range. But Learn says the skill "isn't suitable for large documents requiring more than five minutes of processing". It times out, and "charges still apply" to the attached Foundry resource. Document Intelligence bills per page analysed, so each timed-out attempt pays for a large share of 1,800 pages and gets nothing back. A nightly schedule that meets the same file again pays again each time.

Two indexer limits sit underneath:

- **Source-file size and extracted characters.** Both vary by tier: 128 MB and 4 million characters on S1, 256 MB and 8 million on S2. A scanned manual full of diagrams can exceed them before the skill even runs.
- **Run time.** Learn tells you to plan for two hours per indexer run in the public environment. A few slow manuals use up the window for everything else.

To prove it:

- Group the indexer's execution-history errors by document key, separating skill timeouts from size errors.
- On the Document Intelligence resource, compare pages processed with pages that reached the index. A ratio well above 1 is billing waste.

**2. Production architectural fix**

1. **Stop paying for the failures tonight.** Set the blob metadata `AzureSearch_Skip` to `true` on the oversized manuals. Learn describes this for blobs that fail repeatedly. Production keeps the last good index for those manuals.
2. **Split along the document's own structure.** Read the PDF outline (its bookmarks) and split at chapter boundaries into parts that stay well under the five-minute budget. Measure processing time per page on your own manuals to set the maximum part size; don't guess. Write each part to a staging container with metadata: `manual_id`, `edition`, `part_no`, `page_offset` and `root_section_path`, for example `X200 > 7 Hydraulics`.
3. **Rebuild the section path and page numbers.** Configure the Document Layout skill with `markdownHeaderDepth` set to `h3`, and with `locationMetadata` in `extractionOptions` where you need page numbers. Then:
   - The full section path is the part's `root_section_path` followed by the skill's h1–h3 `sections`.
   - The real page number is `page_offset` plus the skill's `pageNumber`. Learn says `extractionOptions` applies to both output formats, so this is shape only: confirm that `pageNumber` comes through in Markdown mode, or use text mode, which documents it.
   - Map both values onto every chunk through index projections.
4. **For manuals without bookmarks, run your own pipeline.** Use Durable Functions to fan out calls to the layout API with the `pages` parameter, for example `1-150` (illustrative), and `outputContentFormat=markdown`. Carry the heading stack from the end of each range into the next, so a chapter that crosses a boundary keeps its path. Then chunk and push to the index. Starting each range at a heading avoids splitting a table across two calls.
5. **Retry without re-analysing.** Store each part's layout output in Blob, keyed by a content hash. If embedding or indexing fails, rerun those steps from the stored Markdown. Never resend pages you have already paid for. Treat an unchanged hash as "skip".
6. **Add guardrails.** Run a pre-flight gate on page count and size that routes large files to the splitter. Alert on any skill timeout, and on the ratio of pages billed to pages indexed. For new skillsets, Learn recommends the Content Understanding skill, which has different processing and polling limits; check them before relying on it.

**3. Key trade-offs**

- **Split by bookmarks:** keeps the indexer and its change tracking. It depends on a good outline, and a staging copy adds a second source of truth to reconcile.
- **Own pipeline with page ranges:** gives you full control, retries without rework and no five-minute skill limit. You now own orchestration, change detection and deletes.
- **Smaller parts:** fewer timeouts and cheaper retries. More boundaries to stitch, and cross-chapter references lose context.
- **A larger search tier:** raises size ceilings, not the five-minute skill limit.

#### Follow-up question and quick answer

> **Follow-up:** One manual changes a single page each month. How do you avoid paying for 1,800 pages each time?
>
> **Quick answer:** Hash each part, not the whole file. When a new edition arrives, re-split it, compare the part hashes, and analyse and re-index only the parts that changed, deleting their old chunks by `part_no`. This works only if the parts are cut on stable chapter boundaries. Fixed page ranges shift when a page is inserted, and every later part then looks changed.

> 🔗 **Go deeper:** [Integrated vectorization with the Document Layout skill](#rag-ingestion/h-integrated-vectorization-with-the-document-layout-skill) · [The ingestion pipeline: event-driven, idempotent, replayable](#rag-ingestion/h-the-ingestion-pipeline-event-driven-idempotent-replayable) · [Pipeline hosting](#rag-ingestion/h-pipeline-hosting)

### Q333. Withdrawn guidance still quoted after deletion

> **Scenario.** A government agency withdraws 300 superseded guidance documents from SharePoint, but its RAG assistant keeps quoting them for weeks, and one quote reaches a minister's briefing. Why did the deletions never reach the index, and how do you design deletion detection and version supersession into the pipeline?

#### Architectural answer

**1. Root cause / core challenge**

The index is a copy of the source, and in this pipeline nothing sent a withdrawal to the copy. Learn says the SharePoint in Microsoft 365 indexer, now GA in API `2026-10-01`, detects deleted files, list items and pages on its next run. So first find out which path you actually run. Three common gaps explain weeks of staleness:

- **A custom mirror with no deletion policy.** Many teams export SharePoint to Blob through Microsoft Graph and index the blobs. Learn is explicit that a blob indexer tracks changes but not deletions. It needs a soft-delete policy, and that policy must exist from the first run: documents deleted earlier stay in the index even after a reset. Native blob soft-delete detection isn't supported when blob versioning is on, which records teams often enable. With index projections, child chunks are removed only when a deletion policy detects the parent's deletion.
- **"Withdrawn" wasn't a delete.** The files were moved to an archive library still inside the indexer's scope, or a status column changed to "Superseded". The index has no concept of status, so the old version stays as retrievable as the new one.
- **The indexer stopped.** Delegated authentication needs a new sign-in when its token expires. Failed runs process no deletions, and nobody alerted on indexer status.

To prove it, query the index for each of the 300 parents by source path, check each item in Graph, and read the indexer's last successful run.

```mermaid
flowchart LR
  SP["SharePoint library<br/>withdraw or supersede"] --> EV["Change event<br/>webhook or Graph delta"]
  EV --> FN["Azure Functions<br/>lifecycle handler"]
  FN --> ST["Storage Account<br/>mirror with IsDeleted flag"]
  ST --> IX["Indexer<br/>soft-delete policy"]
  IX --> AIS["Azure AI Search<br/>chunks with status fields"]
  FN --> MD["Merge is_current false<br/>on superseded chunks"]
  MD --> AIS
  REC["Nightly reconciler<br/>source keys vs index keys"] --> AIS
  KB["Knowledge source<br/>baseFilter is_current eq true"] --> AIS
```

**2. Production architectural fix**

1. **Purge now.**
   - Delete the 300 parents' chunks by key, as Learn prescribes when no deletion policy fired.
   - Until the purge is verified, add a trusted exclusion filter on their parent IDs.
   - Invalidate any semantic-cache entries and stored answers that cite them.
2. **Model lifecycle, not just existence.**
   - Add filterable fields to every chunk: `doc_id`, `version`, `status` (`current`, `superseded` or `withdrawn`), `is_current`, `superseded_by` and `effective_to`.
   - Put `is_current eq true` in the knowledge source's `baseFilter`, so no client can forget it. Learn says a request's `filterAddOn` is ANDed with it and can't replace it.
   - When v3 is published, merge `is_current: false` onto v2's chunks in the same transaction.
3. **Detect deletions on the path you run.** For the native SharePoint indexer, rely on its deletion detection, but schedule it and alert when a run fails. For a Blob mirror, a change event sets `IsDeleted=true` on the blob. The data source uses `SoftDeleteColumnDeletionDetectionPolicy`, and the blob is physically deleted only after the indexer has removed its documents. If the index was built without a policy, rebuild it with one and switch over with an alias.
4. **Reconcile nightly.** Compare the source's current item keys, from Graph delta, with the distinct parent keys in the index. Delete orphans, and alert if the orphan count is ever above zero.
5. **Add guardrails.**
   - Set a service-level objective for the time from withdrawal to "no longer retrievable".
   - Withdraw a canary document daily and probe for it.

```json
"dataDeletionDetectionPolicy": {
  "@odata.type": "#Microsoft.Azure.Search.SoftDeleteColumnDeletionDetectionPolicy",
  "softDeleteColumnName": "IsDeleted",
  "softDeleteMarkerValue": "true"
}
```

**3. Key trade-offs**

| Choice | Gain | Cost |
| --- | --- | --- |
| Native SharePoint indexer | Built-in deletion detection, no mirror | Connector limits: renamed folders count as new content, and SharePoint is reached over public endpoints |
| Blob mirror plus events | Full control, private networking | You own deletes, ordering and reconciliation |
| Status fields over deletion | Keeps audit history; supersession made explicit | Every query path must apply the filter, so put it in `baseFilter` |
| Nightly reconciler | Catches missed events | Bounded by its schedule; events carry the fast path |

#### Follow-up question and quick answer

> **Follow-up:** Freedom-of-information officers must still be able to search withdrawn guidance. Doesn't the `is_current` filter break that?
>
> **Quick answer:** Keep withdrawn chunks in an archive index, or keep them in the same index behind a separate knowledge source with no `is_current` filter. Grant access to that source only to the officers' role. The public assistant's knowledge base never includes the archive source, and every archive answer is labelled with its withdrawal date.

> 🔗 **Go deeper:** [Versions and effective dates: the policy that changed in June](#rag-chunking/h-versions-and-effective-dates-the-policy-that-changed-in-june) · [7. C#: the supersession job](#rag-chunking/h-7-c-the-supersession-job) · [The ingestion pipeline: event-driven, idempotent, replayable](#rag-ingestion/h-the-ingestion-pipeline-event-driven-idempotent-replayable)

### Q334. Index projections drop the permission fields

> **Scenario.** After moving to integrated vectorisation with index projections, an HR assistant returns salary-band chunks to every employee, although each parent document carries the correct group IDs and native document-level access control is enabled. What did the chunking step drop, and how do you test permission trimming before each release?

#### Architectural answer

**1. Root cause / core challenge**

The permissions stayed on the parent, and the parent is no longer what gets searched. With `projectionMode` set to `skipIndexingParentDocuments`, only chunks are indexed. Learn says index projections need every child field mapped explicitly, and its SharePoint troubleshooting table says it plainly: in this mode the indexer bypasses field mappings for ACL fields. The old `metadata_group_ids → GroupIds` field mapping therefore did nothing. The ACL values had to be mapped from `/document/metadata_group_ids` in `indexProjections.selectors[].mappings`.

The leak needs a second fault, though. On the GA contract, an empty `userIds` or `groupIds` field grants nobody access. Dropped ACL values alone make salary chunks invisible to everyone, HR included. If every employee sees them, the chunks are outside native enforcement altogether:

- **The new chunk index has no permission schema.** Integrated vectorisation set up in the portal generates a fresh index, and Learn says the portal doesn't support ACL ingestion. "Enabled" was true on the old index. The new index has no `permissionFilter` fields, or `permissionFilterOption` is off, so nothing is filtered.
- **A broad grant was projected.** Grants are ORed. Mapping an `rbacScope` for a container that all staff can read, or filling `GroupIds` from a business field such as "audience: all staff", opens every chunk. Learn also says that from 8 March 2027, indexers on preview API versions that write permission fields from anything other than connector metadata fail with HTTP 400.
- **The app bypasses filtering.** The app uses elevated read, or sends no user token to a non-native index.

To prove it, `GET` the chunk index definition and check `permissionFilterOption` and the `permissionFilter` attributes. Run an elevated-read query that selects `UserIds` and `GroupIds` on the salary chunks. Then compare result counts for a non-HR test user with and without the user token.

**2. Production architectural fix**

1. **Contain.**
   - Remove the HR knowledge source from the knowledge base, or delete the salary chunks.
   - Flush any semantic cache.
   - Pull the retrieval traces to list who saw which chunks, for the data-protection assessment.
2. **Fix the schema.**
   - Declare `UserIds` and `GroupIds` as `Collection(Edm.String)` with `permissionFilter` set to `userIds` and `groupIds`. Make them filterable, set `retrievable: false`, and set `permissionFilterOption: "enabled"`.
   - Keep `parsingMode: "default"`, because specialised parsing modes aren't supported with permission ingestion.
3. **Fix the projection.** Map the ACLs and the source path onto every chunk.
4. **Backfill.**
   - Call Resync with `"options": ["permissions"]`, then run the indexer. Learn says this recomputes permission fields on projected chunks without reprocessing content.
   - Resync needs `metadata_spo_item_path` on each record. Chunks missing it need a reset and a full reprocess.
5. **Gate every release.**
   - **Lint.** Every `permissionFilter` field must be mapped in every selector, from `metadata_*` sources only.
   - **Completeness.** An elevated-read count of chunks whose parent has ACLs but whose own ACL fields are empty must be zero.
   - **Behaviour.** Synthetic users cover each role: an HR pay analyst, an ordinary employee, a line manager, a contractor and a user with no groups. Canary documents carry unique phrases at each sensitivity tier. Each test calls the real retrieve path with the user's `x-ms-query-source-authorization` token. It asserts that the analyst finds each canary and that every other role gets zero hits.

```json
"mappings": [
  { "name": "content",                "source": "/document/pages/*" },
  { "name": "metadata_spo_item_path", "source": "/document/metadata_spo_item_path" },
  { "name": "UserIds",                "source": "/document/metadata_user_ids" },
  { "name": "GroupIds",               "source": "/document/metadata_group_ids" }
]
```

**3. Key trade-offs**

- **Native ACL filtering:** Search expands groups at query time through Graph. In return it only supports listed parsing modes and features. For example, Learn lists the enrichment cache, Custom Web API skills and the knowledge store as unsupported with SharePoint ACL ingestion.
- **App-built security filters:** work with any API. You own group expansion and filter construction, and one missing clause leaks everything.
- **Permissions-only resync:** fast and cheap, but it can't fix records that are missing their source path.
- **Negative tests per role:** slower releases, but the only check that catches a schema regression before users do.

#### Follow-up question and quick answer

> **Follow-up:** Why not have the chunking skill copy the parent's ACL into each chunk's text, so the model can see who may read it?
>
> **Quick answer:** Text isn't enforcement. The model can't filter results, and the chunk has already leaked once it's in the prompt. Permission values belong only in annotated fields filled from connector metadata. Learn's enforcement rules treat any other source for those fields as unsupported.

> 🔗 **Go deeper:** [5. Built-in document-level access control](#rag-memory-security/h-5-built-in-document-level-access-control) · [Leak tests: prove it, continuously](#rag-memory-security/h-leak-tests-prove-it-continuously) · [8. Leak tests with canaries](#rag-memory-security/h-8-leak-tests-with-canaries)

### Q335. Matter revocation lags behind indexed ACLs

> **Scenario.** A law firm removes a lawyer from a client matter at 10:00, but at 16:00 its Foundry IQ-based assistant still answers her from that matter's documents, even with native ACL enforcement and her delegated token in place. Why is revocation not immediate, and how do you close the gap for high-sensitivity matters?

#### Architectural answer

**1. Root cause / core challenge**

Native enforcement checks her identity against a replica of the permissions, not against SharePoint. Learn says plainly that permission refresh "doesn't provide immediate revocation or a corpus-wide freshness SLA". How long the gap lasts depends on how she was removed:

- **Site or library permissions changed.** For SharePoint, Learn says site, library, list and drive-root changes aren't covered by incremental processing. They need a permissions resync or a document reset. Without one, she still has access at 16:00, and nothing will change by itself.
- **Item-level ACLs changed.** These are picked up after the change notification arrives and an indexer run succeeds. The minimum schedule is five minutes, and Learn says the interval is not a revocation deadline.
- **An Entra group or SharePoint site group changed.** The index doesn't change at all. Search expands groups at query time, through Graph for Entra groups and through the registered app for `spg:` site groups. Learn says membership resolution has its own propagation and caching behaviour, and it doesn't publish durations.

Her token only identifies her; the stored grants keep her in. Her conversation history and any shared semantic cache can also answer without retrieval.

To prove it, run an elevated-read query selecting `UserIds` and `GroupIds` on the matter's chunks, check the indexer's last successful run, and trace whether the answer came from retrieval or conversation state.

```mermaid
sequenceDiagram
  participant App as Assistant API
  participant W as Ethical-wall register
  participant KB as Foundry IQ knowledge base
  participant G as Microsoft Graph
  App->>W: Current matters for user, short cache
  W-->>App: Allowed matter IDs
  App->>KB: Retrieve with user token and filterAddOn on matter_id
  KB-->>App: References trimmed by indexed ACLs
  App->>G: High-sensitivity refs only, check access with user token
  G-->>App: Readable or denied
  Note over App: Drop denied refs and fail closed on errors
```

**2. Production architectural fix**

1. **Make the wall register authoritative at request time.**
   - The firm's ethical-wall or matter system, not the index, decides access to a matter.
   - Before each retrieval, the app reads the user's current matters, cached for seconds. It sends `search.in(matter_id, '...')` as a server-built `filterAddOn`, ANDed with native ACLs.
   - Learn notes that `filterAddOn` narrows results rather than acting as a permission control, so it is a second lock, not a replacement. Every chunk needs a projected `matter_id`.
2. **Add a short-lived deny list for revocations.** A removal event writes a user-and-matter deny entry, which the filter applies immediately. It expires only after the reconciler shows that the index no longer grants her access.
3. **Refresh the replica from the event.**
   - Apply the SharePoint change.
   - For site- or library-level changes, call Resync with `"options": ["permissions"]`, or reset the matter's documents.
   - Monitor the run to completion, then verify with elevated read.
4. **Check live at the source for high-sensitivity matters.** Before generation, check each reference against SharePoint with her delegated token through Graph. Drop anything she can no longer read, and fail closed if the check errors.
   - The alternative is the remote SharePoint knowledge source, which Learn lists as preview. It retrieves through the Copilot Retrieval API using the user's token. Learn still says its revocation isn't a zero-delay commitment.
5. **Clear derived state.** End or trim her conversations that cited the matter. Invalidate semantic-cache entries tagged with that `matter_id`.
6. **Measure it.** Each day, remove a synthetic user from a canary matter and probe until access is denied. Track the time to denial at p99, and alert when it breaches.

**3. Key trade-offs**

| Control | Closes | Cost |
| --- | --- | --- |
| Wall-register filter | Matter access within the register's cache window | A hard dependency on the register; fail closed when it's down |
| Deny list | The gap until the replica catches up | Lifecycle and audit of entries |
| Live Graph check | Item-level staleness for high-sensitivity matters | One call per reference, adding latency and risking Graph throttling |
| Remote SharePoint source | No replica to refresh | Preview, fewer index customisations |

#### Follow-up question and quick answer

> **Follow-up:** Why not just run the indexer every five minutes?
>
> **Quick answer:** Five minutes is the minimum schedule, not a guarantee. Runs can overlap and be skipped, a recurring run doesn't request a full permissions resync, and group-membership caching sits outside the index. You'd pay for constant reprocessing and still not have a revocation guarantee. Put the authority in the request path, and treat the index as a pre-filter that can be stale.

> 🔗 **Go deeper:** [The security-trimming pattern](#rag-cheatsheet/h-the-security-trimming-pattern) · [Security trimming: filter in the query](#rag-memory-security/h-security-trimming-filter-in-the-query) · [Agentic retrieval in Foundry IQ (Azure AI Search)](#rag-agentic-graphrag/h-agentic-retrieval-in-foundry-iq-azure-ai-search)

### Q336. Small chunks miss prerequisites, large chunks lose recall

> **Scenario.** A SaaS documentation assistant with 200-token chunks retrieves precisely but misses prerequisites stated two paragraphs earlier; at 1,500-token chunks, recall at five drops by 20%. Do you adopt parent-child retrieval, overlap, semantic chunking or late chunking, and what evaluation decides it?

#### Architectural answer

**1. Root cause / core challenge**

The two sizes fail in different ways.

- **At 200 tokens**, the chunk holding the steps matches the question well. The prerequisite ("Before you begin, enable SSO and create an admin role") sits in a different chunk, and its wording doesn't resemble the question at all. It is never retrieved, so the steps fail at step one.
- **At 1,500 tokens**, one vector has to stand for prerequisites, steps, limits and troubleshooting together. The embedding becomes an average of several topics, so it matches any single question less sharply. That's the 20% recall@5 loss.

The real requirement is to **match on small units but answer from the enclosing section**. Retrieval unit and context unit should be two different things.

To prove it, label 100–200 golden questions with two gold spans: the *answer span* and the *prerequisite span*. Measure recall@5 for each span separately at both sizes. Then check how often both spans sit under the same heading. If most do, the section is your natural parent.

**2. Production architectural fix**

1. **Mitigate without re-indexing.** For each retrieved 200-token chunk, also fetch the one or two preceding chunks from the same section. You need a `section_id` and an ordinal on every chunk (shape only: add them in your own chunker or a custom skill).
2. **Durable fix: parent-child by section.** Split on headings (Markdown from the Document Layout skill, or Content Understanding semantic chunking, which Learn lists as GA in the `2026-10-01` API). Embed 200-token children, and return the whole parent section, capped at an illustrative 1,200 tokens. Index projections with `projectionMode` set to `skipIndexingParentDocuments` repeat parent fields such as `parent_id` and the title on every child. Learn notes there are no query-time joins, so the orchestrator looks up the parent text and dedupes it when several children hit the same section.
3. **Pin prerequisites.** Pull out "Before you begin" blocks at ingestion and add them as a short prefix to every child in that section, so the prerequisite can't be lost even when the section is long.
4. **Rule out the others, on evidence:**
   - **Overlap** can't bridge two paragraphs. Learn's Text Split skill requires `pageOverlapLength` to be less than half the page length, so at 200 tokens you get under 100 tokens of carry-over. Learn's general starting point is 512 tokens with 25% overlap.
   - **Semantic chunking** places boundaries where the topic shifts. Prerequisites *are* a topic shift, so it is likely to cut exactly where you don't want a cut.
   - **Late chunking** (Günther et al., "Late Chunking") embeds the whole document, then pools the token vectors for each chunk. This makes the 200-token vector context-aware, but the model still receives only 200 tokens of text. It also needs an embedding model that exposes token-level outputs. The Azure OpenAI embeddings API returns one vector per input, so you'd host your own model and query-side vectoriser. I found no native support on Learn.
5. **Decide with an evaluation.** Run three arms (neighbour expansion, parent-child, parent-child plus pinned prerequisites) against the current setup.

| Metric | Why |
| --- | --- |
| Recall@5 of answer span and of prerequisite span | Did retrieval find both? |
| Answer correctness, including "mentions the prerequisite" | LLM judge plus a weekly human sample |
| Tokens per answer, p95 latency | Parents cost context |

Pick the cheapest arm that clears the correctness bar; keep the eval as a CI gate.

```python
# Shape only: retrieve children, answer from deduplicated parents
hits = search.search(search_text=q, vector_queries=[vq], top=10,
                     select=["chunk_id", "parent_id", "section_id"])
seen, context = set(), []
for h in hits:
    if h["section_id"] in seen: continue
    seen.add(h["section_id"])
    context.append(sections.get(h["section_id"])[:MAX_SECTION_CHARS])
    if len(context) == 5: break
```

**3. Key trade-offs**

- **Parent-child** gives the best correctness, but more tokens per answer and an extra lookup store to keep in sync with the index.
- **Neighbour expansion** needs no re-index. It's blind to structure and can pull in the end of the previous section.
- **Pinned prerequisites** are cheap and precise, but only as good as the detection of "Before you begin" blocks.
- **Late chunking** improves ranking, not context. Test it only if you already plan to self-host embeddings.

#### Follow-up question and quick answer

> **Follow-up:** Most of your articles are under 2,000 tokens. Why not just return the whole article?
>
> **Quick answer:** For short articles, do exactly that: the article is the parent. Use a token cap, and for longer articles fall back to the section as the parent. Let tokens per answer and the correctness score set the cap, not intuition.

> 🔗 **Go deeper:** [Strategy 5: parent-child (small-to-big)](#rag-chunking/h-strategy-5-parent-child-small-to-big) · [Strategy 6: late chunking](#rag-chunking/h-strategy-6-late-chunking) · [9. Measuring it: the golden-set check](#rag-chunking/h-9-measuring-it-the-golden-set-check)

### Q337. Fourteen regional copies crowd out the answer

> **Scenario.** A broadband provider's index holds the same router-troubleshooting article in 14 near-identical regional versions. The top five results are often five copies of one article, crowding out the passage that answers the question, and tokens per answer have doubled. How do you fix this at ingestion and at retrieval time?

#### Architectural answer

**1. Root cause / core challenge**

Relevance ranking has no idea of diversity. Fourteen copies that differ by a phone number or one regional step get almost the same BM25, vector and semantic-ranker scores. So top-k simply returns the same article five times. The passage that actually answers the question, often a regional step or a different article, lands at rank 6 or below and never reaches the model. The context window fills with repeats, so tokens per answer double while useful evidence falls.

Built-in deduplication doesn't help. In agentic retrieval, Learn says duplicates don't use up the `maxOutputDocuments` allocation, but that counts unique documents. Fourteen regional copies are fourteen distinct documents with different keys.

To prove it:

- Group the top 20 for each golden query into near-duplicate clusters (shingle Jaccard similarity) and compute **distinct@5**, the number of different underlying articles in the top 5.
- Measure the share of context tokens that are near-duplicates.
- Check how often the gold passage sits at ranks 6–20.

**2. Production architectural fix**

1. **Mitigate at query time first.**
   - Pre-filter by the user's region from their profile, for example `region eq 'north' or region eq 'all'`. That alone turns 14 candidates into one or two.
   - Over-fetch the top 30, collapse each cluster to its best-scoring member (preferring the user's region), then fill five slots with MMR so each new chunk adds something new.
   - I found no native result collapsing or MMR in Azure AI Search on Learn, so do this in the orchestrator, and check the current docs before relying on that.
2. **Fix it at ingestion.**
   - Detect near-duplicates with MinHash over word shingles plus locality-sensitive hashing to find candidate pairs, then confirm with exact Jaccard or embedding cosine. The thresholds are illustrative, so tune them on labelled pairs.
   - Assign a `canonical_id` to each cluster. Index one canonical body, plus small **delta chunks** for what really differs by region, each tagged with a `regions` collection field.
   - The index fields are `canonical_id` (filterable, facetable), `regions` (filterable `Collection(Edm.String)`) and `is_canonical`.
3. **Wire it into Foundry IQ.** On a search index knowledge source, store `is_canonical eq true or regions/any(r: r eq 'all')` as the stored base filter (the `baseFilter` property; Learn shows the stored filter in preview examples, so check that your API version supports it). Add the user's region per request with `knowledgeSourceParams.filterAddOn`, which Learn says is ANDed with `baseFilter`.
4. **Fix the source.** Give the content team a template with a shared body and regional variants. Make ingestion reject a new article that is very similar to an existing one unless it declares its canonical article.
5. **Add guardrails.** Put distinct@5 and tokens per answer on the RAG dashboard, and alert when distinct@5 drops after a content load.

```python
# Shape only: region pre-filter, over-fetch, collapse, then MMR
flt = f"region eq '{user.region}' or region eq 'all'"
hits = search.search(search_text=q, vector_queries=[vq], filter=flt,
                     top=30, query_type="semantic",
                     semantic_configuration_name="default")
best = {}
for h in hits:                                 # results arrive best first
    best.setdefault(h["canonical_id"], h)      # keep the top hit per cluster
context = mmr(qvec, list(best.values()), top=5, lam=0.7)
```

**3. Key trade-offs**

| Choice | Gain | Cost |
| --- | --- | --- |
| Region pre-filter | Removes most duplicates in one step | Needs a reliable region on the profile |
| Query-time collapse plus MMR | No re-index, works today | Extra milliseconds, and over-fetching means more reranking |
| Canonical body plus deltas | Smaller index, cleaner evidence | Diff extraction can drop a real regional difference |
| Ingestion gate | Stops the problem returning | Friction for content authors |

#### Follow-up question and quick answer

> **Follow-up:** The user's region is unknown, for example a guest in web chat. What do you return?
>
> **Quick answer:** Return the canonical body, and list the regional deltas as short labelled notes ("In the north region, the reset button is on the rear"). If a delta changes the fix, ask one clarifying question rather than guess.

> 🔗 **Go deeper:** [15. Deduplication and diversity (MMR)](#azure-rag-patterns/h-15-deduplication-and-diversity-mmr) · [Metadata: what goes on the back of the card](#rag-chunking/h-metadata-what-goes-on-the-back-of-the-card) · [Pre-filtering vs post-filtering](#rag-chunking/h-pre-filtering-vs-post-filtering)

## Retrieval and grounding with Foundry IQ agentic retrieval (Q338–Q343)

### Q338. Choosing reasoning effort per shopping query

> **Scenario.** A retailer moves its shopping assistant from single-shot hybrid search to a Foundry IQ knowledge base at medium reasoning effort. Answer quality rises 12 points, but p95 retrieval latency jumps from 400 ms to 4.5 s and planning tokens double the bill. How do you choose between minimal, low and medium effort per query?

#### Architectural answer

**1. Root cause / core challenge**

Medium effort puts serial model work in front of a search that used to take one step. Learn describes the levels in the GA `2026-10-01` API:

- **`minimal`** skips model-based planning and searches all candidate sources.
- **`low`** runs one pass of LLM planning and source selection.
- **`medium`** adds deeper retrieval, plus a semantic classifier that decides whether one more iteration is needed. Only one retry is allowed, and a second iteration adds billable input tokens.

Planning tokens go on the Azure OpenAI bill. Retrieval and reranking tokens are billed separately by Foundry IQ. Answer synthesis is a separate choice with its own cost.

The 12-point gain is an average. It almost certainly comes from multi-part, conversation-dependent questions such as "waterproof boots in a wide fit that arrive by Friday and suit muddy walks". Questions like "store hours in Leeds" gain nothing, yet they pay the full medium cost. The p95 is set by requests that take the second iteration.

To prove it:

- Tag golden-set questions by class and score each class at all three levels.
- Turn on `includeActivity`. The activity array reports `elapsedMs` for each step and records `modelQueryPlanning` and `agenticReasoning` entries.
- Measure how often the second iteration runs.

```mermaid
flowchart LR
  Q["User question"] --> R{"Router:<br/>query class"}
  R -->|"single fact, cached plan"| M["minimal:<br/>semantic intents,<br/>no planner"]
  R -->|"multi-ask or<br/>uses chat history"| L["low:<br/>one planning pass"]
  R -->|"compare, research"| D["medium:<br/>plan plus one<br/>possible retry"]
  M --> K["Knowledge base<br/>retrieve"]
  L --> K
  D --> K
  K --> E["Log class, effort,<br/>latency, tokens"]
```

**2. Production architectural fix**

1. **Set effort per request.** The request value overrides the knowledge base default, and Learn advises setting it explicitly rather than relying on a service default. Make `low` the default and send `medium` only for the classes that earn it.
2. **Route with a cheap classifier.** Start with rules (length, conjunctions, comparison words, references to earlier turns), then a small model if needed.
   - **minimal** for single-intent lookups. Learn says minimal rejects `messages`, so send the question, already rewritten, as one semantic intent.
   - **low** for multi-ask or history-dependent questions.
   - **medium** for comparisons and open research.
3. **Reuse plans.** For high-frequency questions, cache the subqueries the planner generated (the activity log shows them). Replay them later as `intents` at `minimal`. This is your own cache, not a product feature, so key it on the normalised question plus catalogue version.
4. **Use a cheaper planner.** The GA contract supports smaller planning models such as `gpt-5-mini`, `gpt-5-nano` and `gpt-5.4-nano`. Test whether planning quality holds.
5. **Bound every call.** Use `maxRuntimeInSeconds` (10–600) and `maxOutputSizeInTokens` (at least 5,000). Keep sources few. In `2026-10-01`, `low` selects up to 3 sources by default and `medium` up to 5.
6. **Watch the platform options.** `auto` (preview, not in `2026-10-01`) starts with a light pass and escalates. Benchmark it against your router, but don't ship a preview feature on the main path. Medium is available only in certain regions.
7. **Measure per tier.** For each class and effort, track quality, p50 and p95, planning tokens and retrieval tokens, and give each class its own SLO.

**3. Key trade-offs**

| Effort | Latency and cost | Quality risk |
| --- | --- | --- |
| minimal | Lowest, with no planner model | Misses decomposition. It also queries every source, which costs fan-out |
| low | One model call | Can choose the wrong sources |
| medium | Highest, with an occasional second pass | Best on hard questions |
| Your own router | Classifier upkeep | Misroutes cost quality silently, so sample them |

#### Follow-up question and quick answer

> **Follow-up:** Why build a router when `auto` exists?
>
> **Quick answer:** `auto` is preview and isn't in the GA `2026-10-01` contract, so it can change under you, and you can't see exactly why it escalated. Run it against your router on the same golden set. If it matches on quality and cost once it reaches GA, retire the router.

> 🔗 **Go deeper:** [Agentic retrieval in Foundry IQ (Azure AI Search)](#rag-agentic-graphrag/h-agentic-retrieval-in-foundry-iq-azure-ai-search) · [Iterative retrieval budgets](#rag-agentic-graphrag/h-iterative-retrieval-budgets) · [Model routing and cascading](#rag-multimodal-latency/h-model-routing-and-cascading)

### Q339. Cup-final fan-out hits semantic ranker limits

> **Scenario.** During a cup final, a sportsbook's agentic retrieval pipeline, issuing parallel subqueries across five knowledge sources, starts failing with throttling errors from the search service while its CPU and storage look idle. Which per-search-unit limit is it hitting, and do you add replicas, cut fan-out or change effort?

#### Architectural answer

**1. Root cause / core challenge**

The bottleneck is semantic ranker concurrency, not the index engine. In agentic retrieval, every subquery is semantically reranked. Learn's limits page says semantic ranker uses a queue:

- When the concurrent-request limit is reached, requests queue.
- When the queue is full, requests are rejected and must be retried.

Both limits are **per search unit**: on S1, 3 concurrent and 6 queued; on S2 and S3, 4 and 8. Serverless gets 4 and 8 per service. Learn adds that regional ranker capacity also caps throughput, and that the `2026-10-01` API applies these ranker limits to agentic retrieval over search indexes.

The arithmetic (illustrative): S1 with 2 replicas × 1 partition is 2 SU, which gives 6 concurrent and 12 queued ranker calls. One question at `minimal` with two intents across five sources is about 10 reranked subqueries. So one user question nearly fills the service, and a goal produces thousands. CPU and storage look idle because the ranker, not the index, is saturated. Fixed-interval retries then turn a peak into a storm.

To prove it:

- Throttled queries rise in the portal while query latency stays flat.
- Retrieve responses return 206 with source failures recorded, or 429 or 503 errors.
- In the activity log, failing entries outnumber successful ones once concurrent retrieves pass about 6 × SU.

**2. Production architectural fix**

1. **Cut fan-out now (minutes).**
   - Learn says `minimal` searches all candidate sources, and in GA you can't exclude a source per request: `alwaysQuerySource: false` doesn't exclude it. So point live-match traffic at a separate **live-events knowledge base** holding only the 1–2 sources it needs. Knowledge bases are cheap objects, and you switch with a config flag.
   - Drop `medium` to `low`. That removes the optional second iteration, and in `2026-10-01` low selects up to 3 sources by default.
2. **Degrade gracefully.**
   - Set `failOnError: false` on non-critical sources so a partial result still answers.
   - Retry with capped exponential backoff, full jitter and a per-request retry budget. Honour `Retry-After` if the response carries one (check whether it does).
   - Put a circuit breaker in front of the knowledge base.
3. **Cache hot questions.** During a match, the same questions repeat ("is extra time included in the 90-minute market?"). Cache retrieval results with a short TTL, keyed on the question and the market version.
4. **Add capacity before the event, not during it.** Learn says scaling can take minutes to several hours. SU is replicas × partitions, and the ranker limit is per SU, so both add ranker slots. But replicas are the right lever because they also add query throughput and availability, while partitions add storage and indexing. Scale replicas the day before, ask support for a ranker limit increase in advance (Learn says you can), and scale down after.
5. **Guardrails.** Load-test with the real fan-out ratio. Plan capacity as peak questions per second × reranked subqueries per question against the per-SU ranker limits. Alert on throttled queries above zero during events.

```bash
# Shape only: scale replicas ahead of the event, then check the result
az search service update --name sb-search --resource-group rg-live \
  --replica-count 6
az search service show --name sb-search --resource-group rg-live \
  --query "{replicas:replicaCount, partitions:partitionCount, state:provisioningState}"
```

**3. Key trade-offs**

- **More replicas** give the most headroom, but you pay for every SU-hour. You also have to schedule them ahead, because they arrive too slowly to react mid-match.
- **A trimmed knowledge base** is instant and cheap, but can miss an answer that sits in a dropped source. Route those questions to the full knowledge base after the event.
- **Lower effort** cuts reranks and model calls, but costs quality on hard questions.
- **Partial results** keep the service up, but the answer may be thinner. Tell the user when a source was skipped.

#### Follow-up question and quick answer

> **Follow-up:** Would Serverless have avoided this?
>
> **Quick answer:** Not by itself. Learn lists Serverless semantic ranker limits per service (4 concurrent, 8 queued), so a five-source fan-out can still saturate it. Serverless removes manual scaling of replicas and partitions, but fan-out discipline, caching and backoff still decide whether the final survives.

> 🔗 **Go deeper:** [429s, Retry-After and backoff with jitter](#rag-multimodal-latency/h-429s-retry-after-and-backoff-with-jitter) · [Agentic retrieval in Foundry IQ (Azure AI Search)](#rag-agentic-graphrag/h-agentic-retrieval-in-foundry-iq-azure-ai-search) · [Q315. Retry-After keeps the PTU backend tripped](#sa-m07/h-q315-retry-after-keeps-the-ptu-backend-tripped)

### Q340. Planner skips the treasury-policy knowledge source

> **Scenario.** A pension provider's knowledge base has eight knowledge sources, and questions that need the treasury-policy source answer "no relevant information" about half the time, although a direct search finds the passage instantly. What is the query planner doing, and how do you fix source descriptions, source limits and per-request source controls?

#### Architectural answer

**1. Root cause / core challenge**

The planner never queries the treasury source, so there is nothing to find. At `low` and `medium` effort, an LLM chooses a subset of sources. In the GA `2026-10-01` API, Learn says the planner selects **up to 3 sources by default at `low` and up to 5 at `medium`**. These are planner defaults, not hard limits, and mandatory sources can raise them.

With eight sources, treasury policy competes for three or five slots. Learn lists what the planner sees: the knowledge source **name**, its **description**, and the knowledge base's **`retrievalInstructions`**. If the treasury source is called `ks-fin-03` and described as "finance policy documents", while sources for investments, funding and governance have similar vague descriptions, then a question about "the liquidity buffer for LDI collateral calls" is a coin toss. That matches the 50% miss rate. A direct search succeeds because it skips selection.

To prove it:

- Turn on `includeActivity` and record which sources were queried for each request.
- Compute **selection recall** on golden questions labelled with their gold source.
- Expect the treasury source to be selected in about half of its questions.

```mermaid
flowchart LR
  Q["Treasury question"] --> P["Planner reads names,<br/>descriptions, instructions"]
  P --> S["Selects 3 of 8 sources"]
  S --> H{"Treasury<br/>selected?"}
  H -->|"yes"| A["Grounded answer"]
  H -->|"no"| N["No relevant information"]
```

**2. Production architectural fix**

1. **Force the source where you know it's needed.** When your intent tagger flags a treasury topic, send that source in `knowledgeSourceParams` with `alwaysQuerySource: true`. Learn says only an explicit `true` makes a source mandatory, and that `false` doesn't exclude it.
2. **Rewrite the descriptions as a routing contract.** For each source, state what it contains, what it doesn't, sample questions, key terms and acronyms (LDI, collateral, hedging, cash management), and how it differs from its nearest sibling. Write all eight together so they don't overlap.
3. **Add `retrievalInstructions`** to the knowledge base. Learn says they guide which sources the planner selects or skips, and that they work like a prompt. For example: "Questions on liquidity, collateral, hedging or cash management must use treasury-policy."
4. **Reduce the sources.** Merge sources that overlap (Learn's cost guidance also recommends fewer sources). Or split into two knowledge bases, member-facing and internal policy, and route between them in the application. Most tiers allow 10 sources per knowledge base, but filling them makes selection harder.
5. **Add a deterministic fallback.** If a `low` request returns nothing relevant, retry once at `minimal`, which searches all candidate sources. That costs fan-out, so do it only on the abstain path.
6. **Gate changes.** Run selection recall in CI on every change to descriptions or instructions. Alert on the "no relevant information" rate per topic.

```json
{
  "messages": [{ "role": "user", "content": [{ "type": "text",
    "text": "What liquidity buffer do we hold for LDI collateral calls?" }] }],
  "retrievalReasoningEffort": { "kind": "low" },
  "includeActivity": true,
  "knowledgeSourceParams": [
    { "knowledgeSourceName": "treasury-policy", "kind": "searchIndex",
      "alwaysQuerySource": true, "includeReferences": true }
  ]
}
```

*Shape only: request body as described for `2026-10-01`. Check the current retrieve reference.*

**3. Key trade-offs**

| Lever | Gain | Cost |
| --- | --- | --- |
| `alwaysQuerySource` | Deterministic | Needs your own tagger, and adds a source to every flagged call |
| Better descriptions and instructions | Fixes the root cause | Still probabilistic, so it needs the CI eval |
| Raise to `medium` | 5 slots instead of 3 | Higher latency and planning cost, still not guaranteed |
| Fewer sources or split knowledge bases | Easier choice for the planner | Content migration, plus routing in the app |
| Fallback at `minimal` | Catches misses | Extra latency and fan-out on the abstain path |

#### Follow-up question and quick answer

> **Follow-up:** Can a caller also stop a source from being queried, for example to keep member-facing answers out of internal treasury policy?
>
> **Quick answer:** Not with `alwaysQuerySource: false`, which Learn says isn't exclusion. `neverQuerySource` isn't part of the GA contract. Enforce that boundary with separate knowledge bases or document-level permissions, not with planner hints.

> 🔗 **Go deeper:** [2. Agentic retrieval: calling a knowledge base](#rag-agentic-graphrag/h-2-agentic-retrieval-calling-a-knowledge-base) · [Query routing](#rag-agentic-graphrag/h-query-routing) · [Q304. Assistants threads to Responses and Foundry IQ](#sa-m07/h-q304-assistants-threads-to-responses-and-foundry-iq)

### Q341. Rewriting follow-ups from chat history

> **Scenario.** A university's student-services assistant answers first questions well, but follow-ups such as "and for part-time students?" retrieve irrelevant chunks because the raw follow-up is embedded on its own. How do you rewrite queries from chat history, and when does agentic retrieval's history-aware planning replace your own rewriter?

#### Architectural answer

**1. Root cause / core challenge**

The retriever has no memory, but the question depends on one. "And for part-time students?" has no subject. The subject, say "when is the second tuition instalment due", sits two turns back. Embedded on its own, the vector lands near every chunk about part-time study: timetables, visa rules, library hours. BM25 matches only "part-time". The model then answers the right question from the wrong chunks, or answers for full-time students from chunks that look plausible.

First turns stand alone; every turn that leans on context fails, whether through pronouns, ellipsis or corrections.

To prove it:

- Tag each logged turn as first or follow-up. Compare top reranker scores and thumbs-down rates. Follow-ups show a gap that first turns don't.
- Take 100 follow-ups and have a person write the standalone question for each. Run raw and human-rewritten versions through the same search and compare recall@5 against labelled chunks. The difference is the size of the prize.
- Read the trace. If the search text equals the raw user message, you've found the bug.

**2. Production architectural fix**

1. **Add a condense step.** Before retrieval, a small, cheap model deployment turns recent history plus the new message into a standalone query. Send the last few user turns and a one-line summary of the last answer, not the whole transcript. Instruct it to resolve pronouns, keep every entity (programme, campus, year, fee type), never answer, and return the message unchanged when it already stands alone. Use structured output with `standalone_query`, `entities` and `is_followup` fields, so a topic change doesn't drag old entities into a new search.
2. **Hedge against a bad rewrite.** Run the rewrite as the main query and the raw message as a second query, then fuse the ranks. A rewrite that drops "part-time" is then cushioned rather than fatal.
3. **Log the rewrite** next to the raw message and the retrieved IDs.
4. **Know when agentic retrieval replaces it.** Learn says Foundry IQ query planning "can use chat history for additional context" and handles questions that depend on earlier turns. At `low` or `medium` effort, the retrieve action accepts a `messages` array or semantic intents, not both, and the planning model writes the subqueries. On those routes, send bounded history in `messages` and retire your rewriter. Two models rewriting the same question in series add latency and a second place to lose an entity. At `minimal` effort, Learn says retrieval rejects `messages` and takes `intents`. The older `2026-04-01` contract "doesn't maintain a running messages transcript" either. On those routes your rewriter still produces the intent. If an agent calls the knowledge base through its MCP tool, the agent's model writes the tool's query argument, so that model is your rewriter. Evaluate it the same way.
5. **Evaluate follow-ups separately.** Build a multi-turn golden set: conversation prefix, follow-up, and labelled relevant chunks. Report recall@5 and groundedness for follow-up turns as their own line, and gate releases on it. First turns dominate traffic, so a blended score hides this failure.

```http
POST {search}/knowledgebases('student-services')/retrieve?api-version=2026-10-01
{
  "messages": [
    { "role": "user", "content": [{ "type": "text", "text": "When is the second tuition instalment due?" }] },
    { "role": "assistant", "content": [{ "type": "text", "text": "<one-line summary of the last answer>" }] },
    { "role": "user", "content": [{ "type": "text", "text": "and for part-time students?" }] }
  ],
  "retrievalReasoningEffort": { "kind": "low" },
  "includeActivity": true
}
```

This is shape only, so check the current retrieve reference. In your evaluation, assert that the planned subqueries in the activity log contain both "part-time" and "instalment".

**3. Key trade-offs**

| Option | Gain | Cost |
| --- | --- | --- |
| Own rewriter, single-shot hybrid | One small call of latency; works at `minimal` effort | You own the prompt, its evaluation and the dropped-entity failure |
| Agentic retrieval with `messages` | No rewriter to maintain; also splits multi-part follow-ups | Planner tokens and latency on every turn, even easy ones |
| Raw plus rewritten query, fused | Robust to a bad rewrite | Two queries' search and rerank cost |

#### Follow-up question and quick answer

> **Follow-up:** Why not embed the whole conversation instead of rewriting?
>
> **Quick answer:** One vector for a whole transcript averages every topic, so it retrieves the conversation's centre of gravity, not the current question. Long transcripts can also exceed the embedding model's input limit. History belongs in the rewriter or the planner; the embedding needs one sharp, standalone question.

> 🔗 **Go deeper:** [Query transformation: fix the question before you search](#rag-hybrid-rerank/h-query-transformation-fix-the-question-before-you-search) · [Agentic retrieval in Foundry IQ (Azure AI Search)](#rag-agentic-graphrag/h-agentic-retrieval-in-foundry-iq-azure-ai-search) · [Short-term memory: window, summary and budget](#rag-memory-security/h-short-term-memory-window-summary-and-budget)

### Q342. Why RAG still beats a million-token prompt

> **Scenario.** With million-token context windows now available, a consultancy's CTO asks why it still runs RAG over a 600,000-token contract set instead of sending everything on every call with prompt caching. Make the case on accuracy, lost-in-the-middle effects, latency, cost and permissions, and say where you land.

#### Architectural answer

**1. Root cause / core challenge**

It's a fair question. The answer is that fitting in the window is not the same as being used well, and cost, latency and permissions all grow with the size of the set, not the size of the question.

- **Accuracy.** "Lost in the Middle: How Language Models Use Long Contexts" (Liu et al., 2023) found that models do best when the relevant text sits at the start or end of the input, and worse when it sits in the middle. Newer models do better, but you must measure that, not assume it. In a 600,000-token prompt, almost every clause is in the middle. Contracts are also hard for long context: 200 near-identical indemnity clauses make it easy to quote the cap from the wrong client's contract.
- **Latency.** Prefill time grows with input tokens. A cache hit cuts it, but a miss pays it all.
- **Cost.** Learn says cache reads are billed at a discount on input pricing, not for free. On GPT-5.6 and later, cache writes can be charged too. In-memory caches are typically cleared after 5 to 10 minutes of inactivity. On GPT-5.6, `prompt_cache_options.ttl` sets a minimum lifetime of 30 minutes by default, or 12 hours on supported deployments. Every contract edit changes the prefix from that point on and forces a new write. Compare 600,000 input tokens with a RAG call of about 12,000 (illustrative): that is 50 times more tokens per call, cached or not.
- **Permissions.** One prompt has one audience. Anyone who can call the assistant can extract any clause from every client's contract. Consultancies keep confidentiality walls between clients, and long context erases them.
- **Citations and updates.** RAG knows which chunks it supplied, so citations can be checked. A new contract is a re-index of one document, not a new 600,000-token prefix.

To prove it, build 200 golden questions with labelled evidence locations. Run both designs. Bucket accuracy by where the evidence sat in the long prompt, and record p95 time to first token and cost per answer.

**2. Production architectural fix**

1. **Keep RAG as the default for questions across the set, with more context.** Retrieve sections rather than small fragments, using parent-child retrieval. Give the model a larger evidence budget, with the strongest evidence first. The million-token window makes RAG more forgiving; it doesn't replace it.
2. **Use long context for single-document deep reads.** When a user opens one contract ("check this agreement against our playbook"), check their access, then load the whole contract after the stable instructions. A session of questions about the same contract reuses that prefix, which is exactly what prompt caching rewards.
3. **Route by intent.** A question across the set goes to RAG. A named document goes to long context. A counting question ("how many contracts have uncapped liability?") goes to an extracted clause table, as in [Q343](#sa-m07/h-q343-routing-aggregate-questions-to-a-governed-query-path).
4. **Enforce permissions on both paths.** Use security-trimmed retrieval for RAG and a per-document access check before the long-context load.
5. **Re-run the comparison with each model generation.** Gate the decision on the golden set: accuracy by evidence position, cost per answer and p95 latency. The crossover point moves, so re-measure it.

**3. Key trade-offs**

| Design | Wins | Loses |
| --- | --- | --- |
| Everything, every call, cached | No retrieval to build; good for synthesis across documents | Middle-position accuracy, permissions, cache misses on edits, input tokens per call |
| RAG with larger retrieved context | Cost and latency per call, per-user trimming, checkable citations | Retrieval misses; you need chunking and evaluation work |
| Long context per document | Deep reads of one contract, cache-friendly sessions | Only one document at a time |

Choose differently if the set is small, has one audience and is rarely edited. Then caching the whole set can win, so test it.

#### Follow-up question and quick answer

> **Follow-up:** Windows keep growing and prices keep falling. When does your answer flip?
>
> **Quick answer:** When the golden set shows full-context accuracy matching RAG at every evidence position, and the per-answer cost gap stops mattering at our volume. Even then, permissions don't flip on their own: a prompt has one audience, so we would need a separate set per audience.

> 🔗 **Go deeper:** [RAG vs long context vs fine-tuning](#rag-vs-long-context) · [The cost and latency maths, worked](#rag-vs-long-context/h-2-the-cost-and-latency-maths-worked) · [Q323. Dynamic prefix breaks the prompt cache](#sa-m07/h-q323-dynamic-prefix-breaks-the-prompt-cache)

### Q343. Routing aggregate questions to a governed query path

> **Scenario.** A freight forwarder's RAG assistant over shipment reports answers "how many deliveries were late in October?" with confident, wrong numbers. Why can top-k retrieval never answer aggregate questions reliably, and how do you route between RAG and a governed query path over the data warehouse?

#### Architectural answer

**1. Root cause / core challenge**

Top-k returns k passages, not the population. Counting late October deliveries needs every October shipment, a filter, a definition of "late" and a count. Retrieval hands the model perhaps 10 to 50 chunks. The model then counts what it sees, extrapolates, or copies a figure from a report that covered a different period or region. Nothing in a similarity score can express "every row where the delivery date is after the promised date and the month is October".

Two further problems make it worse:

- **Definitions.** "Late" is a business rule. Is it measured against the promised date or the lane's SLA? Does it exclude delays the customer caused? The reports may use different rules from the warehouse.
- **False confidence.** The generator has no idea its evidence is incomplete, so a partial count reads exactly like a full one.

To prove it, take 30 aggregate questions whose answers you compute in the warehouse and score the assistant's answers against them. For each answer, count the distinct shipments in the retrieved context against the true population. Then classify a month of logs to see what share of traffic is aggregate questions.

**2. Production architectural fix**

1. **Stop the bleeding.** Add an intent check that spots counts, sums, averages, trends and "top N" questions. Until the query path exists, decline them and link the operations dashboard instead of guessing.
2. **Build a governed query path as a tool.** In order of reliability:
   - Parameterised templates for the 20 most common questions.
   - A semantic model or metrics layer where "late delivery" is defined once, as a measure.
   - NL-to-SQL over curated, read-only views with a schema allowlist, row limits and timeouts.

   A Fabric data agent is one packaged option. Learn lists it as GA. It generates read-only SQL, DAX or KQL, runs with the requesting user's credentials so row-level and column-level security still apply, and can be called from Foundry. Its chat responses are capped at 25 rows and 25 columns, which is fine for counts but not for extracts.
3. **Route with structured output.** The router returns `rag`, `analytic` or `both`. A "both" question such as "why were so many October deliveries late?" gets the number from the query path and the reasons from incident reports. The answer labels which part came from where.
4. **Show the working.** Return the query or measure used, the filter values and the data's as-of time, in an expandable panel. The model may phrase the number but never compute it. Validate that the number in the answer equals the tool's result.
5. **Add guardrails.** Keep a golden set of analytic questions with warehouse-computed answers and require exact numeric matches in CI. Monitor the router's misroute rate from sampled labels.

```mermaid
flowchart LR
  Q["User question"] --> R{"Intent router<br/>structured output"}
  R -->|"lookup or why"| S["Hybrid search over<br/>shipment reports"]
  R -->|"count, sum, trend"| T["Query tool<br/>read-only identity"]
  T --> M["Semantic model<br/>late delivery measure"]
  T --> W["Curated warehouse views<br/>schema allowlist"]
  S --> C["Answer composer"]
  M --> C
  W --> C
  C --> A["Answer with citations,<br/>query used and as-of time"]
```

**3. Key trade-offs**

- **Templates** are the most accurate but cover only the questions you foresaw.
- **A metrics layer** governs definitions once. It needs BI modelling effort and an owner.
- **NL-to-SQL** gives broad coverage but can pick a wrong join or filter. Curated views and a visible query limit the damage.
- **Router errors** send questions to the wrong engine. When it isn't sure, have it say so, or run both paths.
- **Latency.** A warehouse query adds seconds on large tables. Pre-aggregate the common measures.

#### Follow-up question and quick answer

> **Follow-up:** Isn't NL-to-SQL just a new way to hallucinate?
>
> **Quick answer:** It can be, which is why the model chooses among governed measures and views instead of inventing joins. A validator rejects anything outside the allowlist, and a read-only identity with row-level security bounds the damage. Golden questions with known results run in CI, and the query is shown to the user, so a wrong filter is visible rather than hidden.

> 🔗 **Go deeper:** [Query routing](#rag-agentic-graphrag/h-query-routing) · [The router, with structured output](#rag-agentic-graphrag/h-1-the-router-with-structured-output)

## Hallucination mitigation, evaluation and fine-tuning vs RAG (Q344–Q350)

### Q344. Abstention that survives reranker score drift

> **Scenario.** A home-energy supplier's tariff assistant invents a "winter discount" when retrieval returns only weakly related chunks. The team adds an abstain rule at a semantic-ranker score of 2.37, and after a platform update the answer rate falls 30% with no content change. How do you design abstention that survives score drift?

#### Architectural answer

**1. Root cause / core challenge**

The threshold of 2.37 is a point on a scale that the platform doesn't promise to hold still. Learn says `@search.rerankerScore` runs from 0 to 4, where 2 means "somewhat relevant" and 3 means relevant but incomplete. It also warns that score distributions "can exhibit slight variations due to conditions at the infrastructure level", and that ranking model updates can shift them. Its advice is not to make thresholds too granular. A two-decimal cut-off sits right in that sensitive zone. When the distribution moved slightly downwards, a large share of good answers fell under the line.

There was also a design error before the drift. One top-1 score measures passage relevance, not whether the passage answers the question. Chunks about winter and chunks about discounts each score as related, and a prompt that doesn't force abstention lets the model stitch them into a "winter discount".

To prove it:

- Replay a fixed question set that you logged before the update. Compare scores for the same query and the same top document. If a document dropped from 2.5 to 2.2 with no change to its content, that's drift.
- Overlay the platform update date on the daily answer-rate chart.

**2. Production architectural fix**

1. **Recover now, with evidence.** Re-score your labelled set on today's platform and pick a coarse band from it, such as the documented 2.0 boundary, if the labels support it. Don't nudge the decimal by eye.
2. **Calibrate on labels, not intuition.** Build 300 to 500 tariff questions labelled answerable or unanswerable (illustrative size). Include traps that ask about products that don't exist. Choose thresholds that keep the false-answer rate on unanswerable questions under a target, then maximise the answer rate.
3. **Combine signals that drift differently.**
   - Require at least two supporting chunks above the band from tariff documents for any price claim.
   - Require any named product, such as "winter discount", to appear literally in the retrieved text. This lexical check doesn't drift.
   - Look at the gap between the top score and the rest, not the absolute score alone.
4. **Make the generator abstain too.** Require an `answerable` flag and supporting quotes in structured output, and verify the claims afterwards (see [Q345](#sa-m07/h-q345-verifying-claims-against-their-citations)).
5. **Re-check on every platform change.** Run the labelled set weekly as a canary. Alert when the score distribution or the chosen band moves. In agentic retrieval, Learn's examples show a per-source `rerankerThreshold`. It uses the same scale, so calibrate it the same way (check the current retrieve reference).
6. **Treat answer rate as an SLO.** Track the answer rate, the abstain rate and the rate of grounded answers daily. Alert on a step change that has no matching index or prompt change.

```python
# Shape only: choose the band from labels, then re-run on every platform change
BANDS = [1.5, 1.75, 2.0, 2.25, 2.5, 2.75, 3.0]

def calibrate(rows, max_false_answer=0.02):      # target is illustrative
    n_unans = max(1, sum(not r.answerable for r in rows))
    for t in BANDS:                                # lowest passing band = most answers
        ans = [r for r in rows if r.top >= t and r.n_support >= 2 and r.entity_hit]
        false_rate = sum(not r.answerable for r in ans) / n_unans
        if false_rate <= max_false_answer:
            return t, len(ans) / len(rows)          # band and expected answer rate
    return None, 0.0                               # no safe band: abstain-heavy mode
```

**3. Key trade-offs**

- **Coarse bands** survive drift but abstain less precisely. The extra signals make up the difference.
- **Labelled sets** cost reviewer time and go stale as tariffs change, so refresh them every quarter.
- **Lexical entity checks** are cheap and stable, but miss paraphrased product names. Add a synonym list.
- **A strict false-answer target** lowers the answer rate. For pricing, a "let me connect you" reply costs far less than an invented discount.

#### Follow-up question and quick answer

> **Follow-up:** Why not drop the score and ask the model whether it can answer?
>
> **Quick answer:** Self-assessment drifts with the model just as scores drift with the ranker, and models tend to over-claim. Use it as one signal among several, calibrate it on the same labelled set, and re-run the calibration whenever the model version changes.

> 🔗 **Go deeper:** [Generate, verify, repair once, or abstain](#rag-context-engineering/h-8-generate-verify-repair-once-or-abstain) · [Corrective RAG: grade the evidence before you trust it](#rag-agentic-graphrag/h-corrective-rag-grade-the-evidence-before-you-trust-it) · [Thresholds and gates](#llmops-rag-eval/h-thresholds-and-gates)

### Q345. Verifying claims against their citations

> **Scenario.** A pharmaceutical regulatory-affairs assistant shows citations on every answer, but an audit finds that 14% of cited passages do not support the sentence they are attached to. How do you verify claims against citations after generation, what latency do you accept, and what does the user see when verification fails?

#### Architectural answer

**1. Root cause / core challenge**

A citation shows where the model was looking, not that the sentence is supported. The model learns that sentences end with a marker, and nothing checks the link. The 14% usually splits into four types:

- **On-topic but different.** The passage covers another dosage form, another market or a superseded guidance version.
- **Merged.** The sentence combines two passages but cites only one.
- **Borrowed.** The claim comes from the model's background knowledge, with a nearby citation attached.
- **Altered.** A number or qualifier has changed, so "may" has become "must".

In regulatory work each of these is a compliance failure, because reviewers trust the citation.

To prove it, classify the audit sample by type. For each failure, check whether a supporting passage was retrieved but not cited, which is an attribution problem, or never retrieved, which is a retrieval problem. They need different fixes.

**2. Production architectural fix**

1. **Make claims checkable at generation time.** Use structured output: a list of sentences, each with its cited chunk IDs and a verbatim supporting quote. Code checks that each quote appears in its cited chunk. This check is deterministic and cheap, and it catches borrowed and mis-cited claims without a model call.
2. **Verify each claim after generation.** For every claim and its cited passage, run an NLI-style judge that returns supported, contradicted or not enough information. Use a small, fast deployment and run all claims in parallel. Azure AI Content Safety groundedness detection does something similar. It offers Medical and Generic domains, a fast non-reasoning mode and an optional correction feature. But Learn lists it as preview and English-only, and says it retires on 30 April 2027. Learn points instead to Foundry evaluation tooling or your own LLM-based validation. Don't build a new regulated control on it. Own the judge.
3. **Set the latency budget.** Run the quote check first, then the judges in parallel, so the added time is about one small-model call on the slowest claim. Budget roughly 0.5 to 1.5 s (illustrative) and measure it. For this audience, verify before you display: show a "checking sources" state rather than streaming unverified sentences.
4. **Design the user experience for failure.**
   - **Supported:** show the sentence with its citation.
   - **Supported by a different retrieved passage:** re-cite it, once.
   - **Unsupported:** drop the sentence and say so, for example "1 statement removed: its source didn't support it".
   - **The core claim fails:** fall back to quoting the relevant passages verbatim, under "I couldn't verify a summary. Here are the source passages."

   Log every failure for reviewer triage.
5. **Add guardrails.** Calibrate the judge against claim and passage pairs labelled by regulatory reviewers, and re-run that calibration when the judge's model or prompt changes. Track citation-support rate on sampled production traffic, and gate releases on it.

```python
# Shape only: deterministic quote gate, then parallel judges with a timeout
async def verify(claims, chunks, budget_s=1.5):
    async def check(c):
        src = chunks.get(c.cite_id)
        if src is None or norm(c.quote) not in norm(src.text):
            return c, "unsupported"                      # no model call needed
        try:
            v = await asyncio.wait_for(judge(c.text, src.text), budget_s)
        except asyncio.TimeoutError:
            v = "unverified"                             # treat as not shown
        return c, v                                      # supported | contradicted | not_enough_info
    return await asyncio.gather(*(check(c) for c in claims))
```

**3. Key trade-offs**

| Choice | Gain | Cost |
| --- | --- | --- |
| Quote gate only | Free, deterministic | Misses paraphrases and altered qualifiers |
| Per-claim judge | Catches merged, altered and on-topic-but-wrong claims | Judge tokens per claim and added latency; the judge's own errors |
| Verify before display | Users never see an unverified claim | Slower first visible text |
| Drop or quote on failure | Trust preserved | Shorter, less fluent answers; possible false rejections of valid paraphrases |

#### Follow-up question and quick answer

> **Follow-up:** The verifier is also an LLM. Who verifies it?
>
> **Quick answer:** A calibration set of claim and passage pairs labelled by regulatory reviewers. Measure agreement with Cohen's kappa, not raw accuracy, and re-run it whenever the judge's model or prompt changes. The deterministic quote check does part of the work with no model at all, and sampled human review of production failures keeps the calibration set current.

> 🔗 **Go deeper:** [Evaluating RAG: the RAG triad](#llmops-rag-eval/h-the-rag-triad-three-edges-of-a-triangle) · [LLM-as-a-judge: building the calibration set](#llmops-llm-judge/h-building-the-calibration-set) · [The citation verifier](#rag-context-engineering/h-7-the-citation-verifier)

### Q346. Schema-valid invoices with invented totals

> **Scenario.** A facilities-management firm's accounts-payable pipeline uses strict structured outputs and always returns schema-valid JSON, yet 2% of invoices carry totals that appear nowhere on the page and some line items show negative quantities. Why does strict mode not prevent this, and which validation and grounding checks do you add?

#### Architectural answer

**1. Root cause / core challenge**

Strict mode guarantees the shape of the answer, not its truth. Learn says structured outputs make the model follow the JSON Schema you supply. Nothing checks a value against the page. Three things turn that gap into invented totals:

- **The schema forces an answer.** Learn requires every field to be listed as required. If `total` is a plain number, the model must write one even when the total is on page 3, cut off or illegible, so it sums the lines or borrows the subtotal. The schema produces the hallucination.
- **The rules you need can't go in the schema.** Learn lists `minimum`, `maximum`, `multipleOf`, `pattern` and `minItems` among the unsupported keywords, so the decoder can't enforce "quantity greater than zero".
- **No arithmetic and no grounding.** The model doesn't add up the lines to check the total, and no field records where on the page a value came from.

Some negative quantities may be legitimate: credit notes carry negative lines. To prove the causes, sort the 2% into total missing from the OCR text, total on another page, lines not adding up, or a credit note. Each needs its own fix.

```mermaid
flowchart LR
  Doc["Invoice PDF"] --> CU["Content Understanding<br/>OCR, fields, confidence, grounding"]
  CU --> LLM["LLM extraction<br/>nullable fields, verbatim source text"]
  LLM --> Rules{"Arithmetic and<br/>business rules"}
  Rules -->|"fail"| Queue["AP review queue"]
  Rules -->|"pass"| Ground{"Every value found<br/>on the page?"}
  Ground -->|"no, or low confidence"| Queue
  Ground -->|"yes"| Post["Three-way match,<br/>then post"]
  Queue --> Gold["Corrections feed<br/>the golden set"]
```

**2. Production architectural fix**

1. **Stop auto-posting the failures today.** Send any invoice with a negative quantity, or with lines that don't add up to the total, to the accounts-payable review queue.
2. **Let the schema say "not found".** Make monetary fields nullable with `["number","null"]`, which Learn documents as the way to emulate an optional field. Add a `total_status` enum (`printed`, `not_found`, `illegible`), a `document_type` enum (`invoice`, `credit_note`) and a `source_text` string beside each amount, holding the exact characters as printed.
3. **Validate in code, where the full JSON Schema works.** Quantity above zero unless it's a credit note; quantity times unit price equals the line amount; lines plus tax minus discounts equal the total, within a rounding tolerance. Also check the currency, the dates and the VAT number against the supplier master record.
4. **Check that each value appears on the page.** The normalised `source_text` must appear in the OCR text of the page. Better still, extract with Azure Content Understanding and turn on `estimateFieldSourceAndConfidence`. Learn says this gives each field a confidence from 0 to 1 and grounding to the region it came from, so reviewers see the value highlighted on the page. (Learn presents Content Understanding and Document Intelligence as one platform.)
5. **Apply the business controls.** Run a three-way match against the purchase order and the goods receipt, and check for duplicate invoices.
6. **Close the loop.** Set per-field confidence thresholds from labelled outcomes and re-check them when the model changes. Reviewer corrections become golden-set cases. Track the false-accept rate, not just straight-through processing.

```python
# Shape only: deterministic gate after strict extraction
def gate(inv, ocr_text, tol=Decimal("0.01")):
    errs = []
    credit = inv.document_type == "credit_note"
    for ln in inv.lines:
        if ln.quantity <= 0 and not credit:
            errs.append(f"non-positive qty on {ln.description}")
        if abs(ln.quantity * ln.unit_price - ln.amount) > tol:
            errs.append(f"line maths on {ln.description}")
    if inv.total_status != "printed" or inv.total is None:
        errs.append("total not printed: human review")
    elif abs(sum(l.amount for l in inv.lines) + inv.tax - inv.discount - inv.total) > tol:
        errs.append("lines + tax - discount != total")
    for name, src in inv.sources().items():   # verbatim strings per field
        if norm(src) not in norm(ocr_text):
            errs.append(f"{name} not found on page")
    return errs                                # empty list: eligible to post
```

**3. Key trade-offs**

| Choice | Gain | Cost |
| --- | --- | --- |
| Nullable fields and `not_found` | Ends forced invention | More invoices go to people at first |
| Arithmetic gate | Deterministic and free | Rounding and multi-tax edge cases need tuning |
| Value-on-page check | Catches invented values | OCR errors cause false rejects |
| Review queue | Nothing wrong gets paid | Clerk time, so watch the queue's size |

#### Follow-up question and quick answer

> **Follow-up:** Why not just ask the model to return a confidence score for each field?
>
> **Quick answer:** Because that score is just another generated value, with nothing to calibrate it. Use signals you can test: extraction confidence with grounding, arithmetic and the value-on-page check. Calibrate their thresholds against reviewer-labelled outcomes. The same idea, checking each claim against its source, runs through [Q345](#sa-m07/h-q345-verifying-claims-against-their-citations).

> 🔗 **Go deeper:** [Structured outputs: a contract enforced by the decoder](#rag-context-engineering/h-structured-outputs-a-contract-enforced-by-the-decoder) · [5. Structured output in Python: Pydantic, strict, then validate](#rag-context-engineering/h-5-structured-output-in-python-pydantic-strict-then-validate)

### Q347. Judge swap moves groundedness eleven points

> **Scenario.** After the o-series retirement forced an e-learning publisher to replace its o3 evaluation judge with gpt-5.6-sol, groundedness scores on an unchanged RAG app jumped 11 points overnight. How do you calibrate LLM judges against human labels, version them, and keep a trustworthy baseline for continuous evaluation of production traffic?

#### Architectural answer

**1. Root cause / core challenge**

The ruler changed, not the app. An AI-assisted evaluator's score depends on the app's output, the judge model, the judge prompt, the scale and the threshold. Learn's Groundedness evaluator scores from 1 to 5 using the judge deployment you name, and passes at 3 or above by default. Learn's retirement schedule lists o3 as retired on 19 November 2026, with gpt-5.6-sol as its replacement. Swap the judge and every score moves, even though the app hasn't changed.

The jump isn't good news: a new judge may accept paraphrase or partial support more readily. Two things make it worse:

- **The old ruler is gone.** You can't run o3 beside the new judge any more, so the old series can't be reproduced.
- **The new judge is less repeatable.** Reasoning models don't accept `temperature` (see [Q302](#sa-m07/h-q302-reasoning-tokens-consume-the-summary-cap)), so repeated scoring can vary.

To prove it, re-score a frozen sample of stored outputs, with the same inputs and outputs, using the new judge. If the shift appears on identical items, the instrument moved. Then the real question is which judge agrees better with people.

**2. Production architectural fix**

1. **Annotate the break.** Mark the judge change on every dashboard, and suspend release gates and alerts that compare across it. Never put old and new scores on one line.
2. **Build or refresh a human calibration set.** Take 300 to 500 items (illustrative), stratified by subject, difficulty and failure type. Each item is a query, its context and the response. Two subject-matter reviewers label each one against a written guideline. Measure the agreement between the two reviewers first: that sets the ceiling.
3. **Measure each judge against the humans.** Use Cohen's kappa on pass and fail, and weighted kappa on the 1 to 5 scale. Raw agreement flatters a judge when most answers pass. If o3's past scores for these items were stored, compute its kappa too. Look at the confusion matrix: false passes matter most.
4. **Tune the new judge until it matches the humans, not the old judge.** Adjust the rubric anchors, the prompt and the threshold. Set the judge's reasoning effort explicitly. If scores vary, score each item three times and take the majority.
5. **Version the judge as an artefact.** Its identity is the evaluator name (and version, where your evaluator catalogue records one), the judge deployment, the model version, a hash of the prompt and rubric, and the threshold. Store that identity with every score. Don't let the judge deployment auto-upgrade (see [Q303](#sa-m07/h-q303-letting-gpt-4o-auto-upgrade-to-gpt-5-1)).
6. **Re-baseline.** Re-score a historical sample, for example 90 days of sampled traces, with the pinned judge to start a new series. Archive the o3 series.
7. **Run continuous evaluation on that baseline.** In Foundry, evaluation rules handle both modes:
   - A continuous rule scores agent responses as they complete, up to `max_hourly_runs`, which defaults to 100 an hour.
   - Scheduled rules either score recent traces or replay a fixed dataset against the agent.

   The fixed set detects drift in the app, and the trace sample detects drift in the traffic. Add a monthly human audit sample to keep kappa honest.
8. **Write a judge-change runbook.** Judge models retire too. Run the old and new judges in shadow on the calibration set for weeks before the retirement date, not the morning after it.

```python
# Shape only: judge fingerprint and calibration gate
judge_id = {
  "evaluator": "builtin.groundedness", "deployment": "judge-gpt56-sol-v1",
  "model_version": "2026-07-09", "prompt_sha": sha256(rubric_text),
  "threshold": 3,
}
human = [lbl.passed for lbl in calib_set]            # reviewer labels
judge = [score(item, judge_id) >= 3 for item in calib_set]
kappa = cohen_kappa_score(human, judge)
false_pass = sum(j and not h for h, j in zip(human, judge)) / len(human)
assert kappa >= 0.6 and false_pass <= 0.05, "judge not fit to gate"   # illustrative bars
```

**3. Key trade-offs**

- **A human calibration set** is slow and costly to label, but it's the only anchor that survives a model retirement.
- **Shadow-running two judges** doubles judge spend for the overlap period. That's cheap compared with a broken baseline.
- **Majority-of-three scoring** gives steadier results for three times the judge tokens. Use it on gating runs, not on every production sample.
- **Pinning the judge** buys stability but builds migration debt; plan the move before its retirement date. Tighter rubrics can over-fit the calibration set, so keep a held-out slice.

#### Follow-up question and quick answer

> **Follow-up:** Why not keep the old trend line and subtract 11 points?
>
> **Quick answer:** The shift isn't uniform. A new judge changes which items pass, not just how many, so a constant offset hides real regressions in some categories. Re-score a historical sample with the pinned judge and start a new series.

> 🔗 **Go deeper:** [Building the calibration set](#llmops-llm-judge/h-building-the-calibration-set) · [Why raw agreement lies](#llmops-llm-judge/h-why-raw-agreement-lies) · [Judge health metrics and thresholds](#llmops-llm-judge/h-judge-health-metrics-and-thresholds)

### Q348. Fine-tuned catalogue recommends discontinued products

> **Scenario.** A home-improvement retailer fine-tuned a model on its 80,000-product catalogue to "teach it the products". Prices and stock change daily, and the model now confidently recommends discontinued items. Why was fine-tuning the wrong tool for this, and what would fine-tuning legitimately add to a RAG design here?

#### Architectural answer

**1. Root cause / core challenge**

Fine-tuning changes behaviour. It is not a database. Learn's training overview lists what training helps with: accuracy on a task, a smaller prompt, consistent style and structure, better tool use, using retrieved context well, and specialising a smaller model. It then says that training "doesn't replace retrieval for current information".

Four mechanisms explain it:

- **The weights are a snapshot.** The model learned the catalogue as it was on the day the training data was exported. Every price, stock level and discontinuation since then is invisible to it.
- **Recall is lossy.** Training on 80,000 products doesn't store 80,000 records; it nudges probabilities. Rare products blur together into fluent, plausible SKUs and prices with no lookup behind them.
- **There's no provenance or abstention.** The model can't cite where a price came from, and it can't tell that its "fact" has expired. Confidence is just tone.
- **Updates are slow and expensive.** A daily retrain means a job, an evaluation and a redeploy every day.

To prove it, sample 500 recommendations (illustrative) and check every product, price and stock claim against the live catalogue API. Report two numbers: the stale-fact rate and the discontinued-item rate. Compare against the base model given retrieved product records.

**2. Production architectural fix**

1. **Take the fine-tune off the fact path now.** Route product questions to the base model with retrieval, or add a guard that blocks any SKU that isn't active in the catalogue.
2. **Put descriptive data in a search index.** Index names, specifications, compatibility, guides and reviews in Azure AI Search with hybrid retrieval. Update it from catalogue change events, and filter on `status eq 'active'` and the customer's region.
3. **Look up volatile facts with a tool at answer time.** Price, stock and delivery come from the pricing and inventory APIs through a function call per candidate SKU, and are never answered from the index or the weights. The answer shows "price checked at 14:02". If the tool fails, the answer says it can't confirm the price rather than guessing.
4. **Keep the product decision deterministic.** The model may only recommend SKUs that came back from search or a tool in this turn. Check this in code before the answer is shown.
5. **Then use fine-tuning for what it's good at**, each item justified by an evaluation:
   - **Query rewriting:** turning "something to hang a heavy mirror on plasterboard" into a filtered search with the right category and load rating.
   - **Tool-calling accuracy:** choosing between stock, price and compatibility tools, with correct arguments.
   - **Using context:** answering from the retrieved records, and saying "not in stock nearby" instead of inventing.
   - **Domain style and vocabulary:** trade terms, the safety caveats the brand needs, and a consistent tone.
6. **Retire the old model.** Delete its deployment and the model. Learn notes that deployed fine-tunes carry hosting charges. Also note that the fine-tunable GPT-4.1 and GPT-4o models are now deprecated, so any behaviour fine-tune you keep will need retraining soon (check the retirement schedule).
7. **Add a guardrail.** Make the stale-fact rate a release gate on the golden set, with zero discontinued recommendations allowed, and a sampled production metric.

```python
# Shape only: volatile facts come from tools, never from weights or the index
tools = [{
  "type": "function", "name": "get_price_and_stock",
  "description": "Live price and stock for active SKUs near a store",
  "parameters": {"type": "object", "additionalProperties": False,
    "properties": {"skus": {"type": "array", "items": {"type": "string"}},
                   "store_id": {"type": "string"}},
    "required": ["skus", "store_id"]},
  "strict": True,
}]
allowed = {d["sku"] for d in search_hits}          # active-only filter applied in search
assert all(s in allowed for s in skus_in(answer)), "unretrieved SKU in answer"
```

**3. Key trade-offs**

| Approach | Good at | Fails at |
| --- | --- | --- |
| Fine-tune on the catalogue | Nothing durable here | Freshness, provenance, rare items |
| Search index | Descriptions and specifications, cited and fresh within minutes | Second-by-second prices and stock |
| Live tool call | Exact price and stock | Adds latency and depends on the API |
| Behaviour fine-tune on top of RAG | Rewriting, tool use, tone | Hosting cost, retraining at retirement, needs evaluation evidence |

#### Follow-up question and quick answer

> **Follow-up:** What if we retrained every night?
>
> **Quick answer:** You'd pay for a training run, an evaluation and a redeploy every day, and still be stale by mid-morning. Worse, even a freshly trained model recalls prices only approximately and can't cite them. Retrieval is a lookup, and a fine-tune is a habit: use each for what it does.

> 🔗 **Go deeper:** [1. Knowledge injection vs behavioural adaptation](#rag-vs-long-context/h-1-knowledge-injection-vs-behavioural-adaptation) · [3. Freshness: how fast can a change reach an answer?](#rag-vs-long-context/h-3-freshness-how-fast-can-a-change-reach-an-answer) · [Part 10: When NOT to fine-tune](#azure-models/h-part-10-when-not-to-fine-tune)

### Q349. Brand voice without a 3,000-token prompt

> **Scenario.** A music-streaming service's support answers are accurate but need a 3,000-token system prompt of style rules and 12 examples to hit the brand voice, adding over a second to time to first token. Do you fine-tune a smaller model on style, lean on prompt caching or distil, and how do you keep grounding intact?

#### Architectural answer

**1. Root cause / core challenge**

The model rereads the same 3,000 tokens on every request. Until it has processed that prefix, it can't produce the first token. Learn says prompt caching "reduces overall request latency and cost" when the start of the prompt is identical, needs at least 1,024 tokens, and is on by default for supported models. So the first question is why caching isn't already absorbing this cost. The usual causes are:

- **Something dynamic sits early in the prompt.** A timestamp, the user's name or the retrieved chunks placed before the style rules break the shared prefix (see [Q323](#sa-m07/h-q323-dynamic-prefix-breaks-the-prompt-cache)).
- **The cache goes cold.** On older models, in-memory caches are typically cleared after 5 to 10 minutes of inactivity. Quiet hours and low-traffic regions miss.
- **Requests are scattered.** Without a stable `prompt_cache_key`, related requests may not land where their cache is (see [Q325](#sa-m07/h-q325-round-robin-scatters-the-prompt-cache)).
- **The prompt isn't the real problem.** If the model is a reasoning model, thinking time may dominate time to first token, not prefill.

To prove it, log `cached_tokens` and time to first token per request. Then run an A/B test: the full prompt, the full prompt fully cached, and no style prompt at all. That splits the second into prefill, reasoning and network.

**2. Production architectural fix**

1. **Make caching work first.** It's cheap.
   - Order the prompt as style rules, then the examples, then the retrieved chunks, then the question.
   - Keep the prefix byte-identical across requests, and version it.
   - On GPT-5.6, place an explicit cache breakpoint after the examples. On older models, set a stable `prompt_cache_key`.
   - Watch `cache_write_tokens` on GPT-5.6, where cache writes can be billed.

   Learn says caching doesn't change the output content, so the brand voice is unaffected.
2. **Trim the prompt.** Remove examples one at a time and score each version on a brand-voice rubric. Twelve examples often shrink to four with no measurable loss (illustrative).
3. **Distil only if time to first token is still over budget.** Learn's Managed Training supports distillation "through teacher-generated SFT data" and lists both reducing prompt overhead and specialising a smaller model as reasons to train. Stored completions retired on 15 October 2026, so build the dataset yourself:
   - Log the teacher's answers, produced with the full prompt, on real questions together with their retrieved context.
   - Keep only answers that pass the groundedness evaluator and the voice rubric.
   - Include cases where the right answer is to abstain.
   - Scrub personal data before training.
4. **Keep grounding in the student's training data.** Every training example contains the retrieved context, and the student still receives retrieval at run time. You're teaching tone, not facts (see [Q348](#sa-m07/h-q348-fine-tuned-catalogue-recommends-discontinued-products)).
5. **Gate on two scores.** Groundedness is a hard gate. The voice rubric is a target. A student that sounds right but cites less faithfully doesn't ship.
6. **Check the student's shelf life.** The small GPT models you can fine-tune are deprecated. Learn lists deployment retirement for fine-tuned gpt-4.1-mini on 14 October 2027 and gpt-4.1-nano on 13 April 2028. Plan the retraining before you build.

```python
# Shape only (GPT-5.6 breakpoints): static prefix first, volatile content last
resp = client.responses.create(
    model="support-gpt56",
    input=[
      {"role": "developer", "content": [{"type": "input_text",
        "text": STYLE_RULES_V7 + EXAMPLES_V7,                  # about 3,000 static tokens
        "prompt_cache_breakpoint": {"mode": "explicit"}}]},
      {"role": "user", "content": [{"type": "input_text",
        "text": render_context(chunks) + "\n\nQuestion: " + question}]},
    ],
)
log(resp.usage.input_tokens_details.cached_tokens, ttft_ms)
```

**3. Key trade-offs**

| Option | Time to first token and cost | Risk |
| --- | --- | --- |
| Prompt caching | Lower on hits, at no engineering cost | Cold caches in quiet hours; GPT-5.6 cache-write charges |
| Trim the examples | Fewer tokens every time | Small loss of voice, which you measure |
| Fine-tune a small model on style | Short prompt, small fast model | Hosting fee, short shelf life, grounding can regress |
| Distil from the large model | Same as above, with better training data | Needs logging, filtering and personal-data scrubbing; teacher errors are copied |

Choose caching and trimming first, and distil only if the time-to-first-token budget still isn't met.

#### Follow-up question and quick answer

> **Follow-up:** The distilled student improves voice scores but loses 4 points of groundedness. Do you ship?
>
> **Quick answer:** No. Groundedness is the gate and voice is the goal. Look at the failures: usually the training set had too few examples with conflicting or empty context, so the student learned to sound fluent instead of staying with the sources. Add those cases and retrain.

> 🔗 **Go deeper:** [Prompt caching: the discount for being consistent](#llmops-finops/h-prompt-caching-the-discount-for-being-consistent) · [Prompt caching and prefix caching](#rag-multimodal-latency/h-prompt-caching-and-prefix-caching) · [Part 9: Distillation, the apprentice learns from the master](#azure-models/h-part-9-distillation-the-apprentice-learns-from-the-master)

### Q350. Erasure requests against a fine-tuned model

> **Scenario.** An HR-tech vendor fine-tuned a model on 2 million support tickets containing employee names and health details, and a customer now files erasure requests for 400 people. Why can you not remove individuals from a fine-tuned model, and how should the training-data pipeline and architecture have been designed instead?

#### Architectural answer

**1. Root cause / core challenge**

A fine-tune has no rows to delete. Training nudges shared weights for every example, so no parameter belongs to one person. The model can still memorise rare strings, such as a name next to a diagnosis, and repeat them. "Unlearning" methods are research and give no verifiable guarantee that a person is gone.

The ICO's guidance page *How do we ensure individual rights in our AI systems?* (part of its *Guidance on AI and data protection*) makes the same split. Erasing training data doesn't always require deleting the models built from it, "unless the models themselves contain that data or can be used to infer it". Where a model does contain personal data, erasure may not be possible without retraining, and the alternative is to delete the model. With 2 million tickets full of names and health details, you can't show this model contains neither, and health data carries a higher legal bar. Take legal advice on obligations, timelines and the customer's role as controller.

The data also sits in more places than the weights:

- the training and validation files;
- the job's checkpoints and result files;
- evaluation sets;
- exports;
- with Global training, copies in the training region. Learn says data and weights are copied to the region where training runs.

To prove the exposure, run extraction probes, prompting with partial ticket context, for a sample of the 400. A hit confirms the risk, but a miss proves nothing. Then ask which models were trained on these people's tickets. Without a training manifest, the answer is all of them.

**2. Production architectural fix**

1. **Contain.** With the data protection officer, decide whether to restrict the model while the remedy runs. As a stopgap, run PII detection on its outputs.
2. **Erase at the source.** Delete or redact the 400 people's tickets in the governed store and in every derived dataset. Delete the uploaded training, validation and result files through the Files API.
3. **Retrain from a dataset scrubbed for everyone, not just these 400.** Otherwise the next request starts this again. Learn lists "replacing sensitive values with placeholders in machine learning training datasets" as a use case for Azure Language PII detection. Drop free-text health narratives entirely, and check the entity categories, because a diagnosis written in prose may not be detected.
4. **Swap and destroy.** Evaluate the new model against the golden set and deploy it. Then delete the old deployments and the old fine-tuned model. Learn says customers can delete fine-tuned models and stored data at any time.
5. **Record the evidence.** Keep an erasure log of the request IDs, the file and model IDs deleted, the dates and the approver.

**How it should have been designed:**

- **Minimise for purpose.** The model needs to learn how to resolve a ticket: its tone, steps and classification. It doesn't need to know who the employee was. Pseudonymise before anything reaches a training store, and run a DPIA at design time.
- **Lineage.** Keep a manifest for each training example that records the ticket ID and a hashed subject ID. Each model registry entry records its manifest hash, so an erasure request maps to the exact models affected.
- **Personal facts stay retrievable.** Keep employee-specific details in a per-tenant RAG index, where erasure is a delete plus an index refresh (see [Q333](#sa-m07/h-q333-withdrawn-guidance-still-quoted-after-deletion)).
- **A retraining cadence.** A scheduled retrain absorbs outstanding erasures within agreed timelines.
- **Residency.** Choose a Standard training type if the data must stay in one region.

```mermaid
flowchart LR
  Raw["Raw tickets<br/>governed store"] --> PII["Azure Language<br/>PII redaction"]
  PII --> Drop["Drop health narrative<br/>and rare identifiers"]
  Drop --> Train["Pseudonymised<br/>training set"]
  Train --> Man["Manifest: example,<br/>ticket, subject hash"]
  Man --> Job["Fine-tuning job"]
  Job --> Reg["Model registry<br/>with manifest hash"]
  Raw --> Idx["Per-tenant RAG index<br/>delete on erasure"]
  Req["Erasure request"] --> Man
  Req --> Idx
```

**3. Key trade-offs**

- **Scrubbing every ticket** costs pipeline work, and over-redaction can make examples less useful. It's still far cheaper than retraining for each request.
- **Batching erasures into scheduled retrains** is efficient but needs agreed timelines; take legal advice first.
- **Deleting the model** is the certain remedy. It costs a retrain and a period of degraded service.
- **Keeping personal facts in RAG** gives deterministic deletion, but adds retrieval latency and permission work.

#### Follow-up question and quick answer

> **Follow-up:** With personal facts moved into RAG, is erasure now solved?
>
> **Quick answer:** Only if every copy is in scope. Prompt and semantic caches (see [Q329](#sa-m07/h-q329-semantic-cache-outlives-a-rule-change)), stored responses (see [Q308](#sa-m07/h-q308-stateless-responses-calls-with-store-set-to-false)), logs, traces and evaluation sets all hold personal data too. The erasure job must purge each of them and record evidence that it did.

> 🔗 **Go deeper:** [6. GDPR right to erasure vs model weights](#rag-vs-long-context/h-6-gdpr-right-to-erasure-vs-model-weights) · [Forgetting: GDPR by design](#rag-memory-security/h-forgetting-gdpr-by-design) · [Mining production logs, with PII scrubbing](#llmops-golden-datasets/h-mining-production-logs-with-pii-scrubbing)

> **Module 7 is complete.** The answers continue in [Module 8 answers · AI Agents, Orchestration & Responsible AI](#sa-m08).

## Sources

- [Azure OpenAI reasoning models (reasoning tokens, caps, reasoning.context, unsupported parameters)](https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/reasoning)
- [Use the Azure OpenAI Responses API (chaining, compaction, 30-day retention, encrypted reasoning)](https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/responses)
- [Azure OpenAI Responses REST reference (include, conversation, context_management)](https://learn.microsoft.com/en-us/rest/api/microsoft-foundry/azureopenai/responses)
- [OpenAI conversation state guide (chained input tokens billed)](https://developers.openai.com/api/docs/guides/conversation-state)
- [Prompt caching with Azure OpenAI](https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/prompt-caching)
- [Model retirement schedule](https://learn.microsoft.com/en-us/azure/foundry/openai/concepts/model-retirement-schedule)
- [Foundry Models lifecycle and support policy](https://learn.microsoft.com/en-us/azure/foundry/openai/concepts/model-retirements)
- [Model versioning in Microsoft Foundry Models (upgrade policies)](https://learn.microsoft.com/en-us/azure/foundry/foundry-models/concepts/model-versions)
- [Model migration process in Microsoft Foundry](https://learn.microsoft.com/en-us/azure/foundry/foundry-models/concepts/model-migration)
- [Migrate to the new Foundry Agent Service (threads to conversations, migration tool)](https://learn.microsoft.com/en-us/azure/foundry/agents/how-to/migrate)
- [Assistants API (classic) retirement note](https://learn.microsoft.com/en-us/azure/foundry-classic/openai/how-to/assistant)
- [Vector stores for file search in Foundry Agent Service](https://learn.microsoft.com/en-us/azure/foundry/agents/concepts/vector-stores)
- [What is Foundry IQ?](https://learn.microsoft.com/en-us/azure/foundry/agents/concepts/what-is-foundry-iq)
- [Connect agents to Foundry IQ knowledge bases](https://learn.microsoft.com/en-us/azure/foundry/agents/how-to/foundry-iq-connect)
- [Agentic retrieval overview (feature availability, billing)](https://learn.microsoft.com/en-us/azure/search/agentic-retrieval-overview)
- [Query a knowledge base with the retrieve action (filterAddOn, query-source authorisation)](https://learn.microsoft.com/en-us/azure/search/agentic-retrieval-how-to-retrieve)
- [Multitenancy and Foundry IQ (Azure AI Search)](https://learn.microsoft.com/en-us/azure/search/search-modeling-multitenant-saas-applications)
- [Using your data with Azure OpenAI (On Your Data retirement and how it worked)](https://learn.microsoft.com/en-us/azure/foundry-classic/openai/concepts/use-your-data)
- [Migrate Azure OpenAI On Your Data to Foundry IQ (sample linked from Learn)](https://microsoft-foundry.github.io/forgebook/notebook/migrate-oyd-to-foundry-iq/)
- [Azure OpenAI v1 API (implicit versioning, preview headers, OpenAI client with Entra token refresh)](https://learn.microsoft.com/en-us/azure/foundry/openai/api-version-lifecycle)
- [Migrate from Azure AI Inference SDK to OpenAI SDK (checklist, scope change to ai.azure.com)](https://learn.microsoft.com/en-us/azure/foundry/how-to/model-inference-to-openai-migration)
- [Supported languages, Foundry classic (Azure AI Inference beta SDK retired 26 August 2026)](https://learn.microsoft.com/en-us/azure/foundry-classic/foundry-models/supported-languages)
- [Endpoints for Foundry Models (v1 route, API keys grant full access, keyless auth)](https://learn.microsoft.com/en-us/azure/foundry/foundry-models/concepts/endpoints)
- [Disable local authentication in Foundry Tools (disableLocalAuth, built-in policy, propagation delay)](https://learn.microsoft.com/en-us/azure/ai-services/disable-local-auth)
- [Role-based access control for Azure OpenAI (OpenAI User vs Contributor roles, keys)](https://learn.microsoft.com/en-us/azure/foundry-classic/openai/how-to/role-based-access-control)
- [Authenticate and authorise to LLM APIs in API Management (managed identity, validate-azure-ad-token)](https://learn.microsoft.com/en-us/azure/api-management/api-management-authenticate-authorize-ai-apis)
- [APIM llm-token-limit policy (counter-key, quota, 429 vs 403, streaming estimation)](https://learn.microsoft.com/en-us/azure/api-management/llm-token-limit-policy)
- [Data, privacy and security for Foundry Models sold by Azure (stored data, Global and Data Zone processing, abuse monitoring)](https://learn.microsoft.com/en-us/azure/foundry/responsible-ai/openai/data-privacy)
- [Abuse monitoring (modified abuse monitoring and the 1 November 2026 change)](https://learn.microsoft.com/en-us/azure/foundry/openai/concepts/abuse-monitoring)
- [Deployment types in Foundry Models (processing location, launch order, Data Zone EU, policy)](https://learn.microsoft.com/en-us/azure/foundry/foundry-models/concepts/deployment-types)
- [Provisioned throughput concepts (quota vs capacity, reservations, sizing factors)](https://learn.microsoft.com/en-us/azure/foundry/openai/concepts/provisioned-throughput)
- [Determine PTU sizing for a workload (formulas, per-model values, PTU vs pay-as-you-go illustration)](https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/provisioned-throughput-sizing)
- [Operate provisioned throughput deployments (benchmarking, utilisation metric, leaky bucket, 429 handling)](https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/provisioned-get-started)
- [Manage traffic with spillover for provisioned deployments (triggers, headers, IsSpillover)](https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/spillover-traffic-management)
- [Monitoring data reference for Azure OpenAI](https://learn.microsoft.com/en-us/azure/foundry/openai/monitor-openai-reference)
- [Manage Azure OpenAI quota](https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/quota)
- [Manage Azure OpenAI quota (classic)](https://learn.microsoft.com/en-us/azure/foundry-classic/openai/how-to/quota)
- [Azure OpenAI quotas and limits (quota tiers)](https://learn.microsoft.com/en-us/azure/foundry/openai/quotas-limits)
- [Foundry Models sold by Azure (GPT-6 notes)](https://learn.microsoft.com/en-us/azure/foundry/foundry-models/concepts/models-sold-directly-by-azure)
- [API Management backends (circuit breaker, load-balanced pool)](https://learn.microsoft.com/en-us/azure/api-management/backends)
- [ApiManagementGatewayLogs table reference](https://learn.microsoft.com/en-us/azure/azure-monitor/reference/tables/apimanagementgatewaylogs)
- [API Management Backend REST reference (CircuitBreakerFailureCondition, errorReasons, BackendPoolItem)](https://learn.microsoft.com/en-us/rest/api/apimanagement/backend/create-or-update)
- [API Management forward-request policy (timeout, timeout-ms, buffer-response, buffer-request-body)](https://learn.microsoft.com/en-us/azure/api-management/forward-request-policy)
- [AI gateway capabilities in API Management](https://learn.microsoft.com/en-us/azure/api-management/genai-gateway-capabilities)
- [Use a gateway in front of multiple model deployments (health checks, stateful pinning, multi-region)](https://learn.microsoft.com/en-us/azure/architecture/ai-ml/guide/azure-openai-gateway-multi-backend)
- [llm-emit-token-metric policy (dimension limits, include_usage)](https://learn.microsoft.com/en-us/azure/api-management/llm-emit-token-metric-policy)
- [Logging for language model APIs in API Management (ApiManagementGatewayLlmLog)](https://learn.microsoft.com/en-us/azure/api-management/api-management-howto-llm-logs)
- [Data, privacy and security for Foundry Models (Responses API data stored in the resource)](https://learn.microsoft.com/en-us/azure/ai-foundry/responsible-ai/openai/data-privacy)
- [Use the Azure OpenAI Responses API (30-day retention, encrypted reasoning, background mode needs store)](https://learn.microsoft.com/en-us/azure/ai-foundry/openai/how-to/responses)
- [Deploy a fine-tuned model, classic (cross-region deployment, 15-day inactivity deletion, hosting fee, deployment types)](https://learn.microsoft.com/en-us/azure/foundry-classic/openai/how-to/fine-tuning-deploy)
- [Training in Microsoft Foundry (fine-tuned deployment types and regions)](https://learn.microsoft.com/en-us/azure/foundry/fine-tuning/overview)
- [Configure SSE in API Management](https://learn.microsoft.com/en-us/azure/api-management/how-to-server-sent-events)
- [Using server-sent events with Application Gateway](https://learn.microsoft.com/en-us/azure/application-gateway/use-server-sent-events)
- [Application Gateway request and response buffers](https://learn.microsoft.com/en-us/azure/application-gateway/proxy-buffers)
- [OpenAI Responses streaming events reference (response.completed, response.incomplete, response.failed, incomplete_details reasons)](https://developers.openai.com/api/reference/resources/responses/streaming-events)
- [Content streaming in Azure OpenAI (default vs Asynchronous Filter, content_filter finish reason, billing)](https://learn.microsoft.com/en-us/azure/foundry/openai/concepts/content-streaming)
- [GPT Realtime API for speech and audio (supported realtime models)](https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/realtime-audio)
- [APIM llm-semantic-cache-lookup policy (score-threshold direction, vary-by, ignore-system-messages, max-message-count)](https://learn.microsoft.com/en-us/azure/api-management/llm-semantic-cache-lookup-policy)
- [APIM llm-semantic-cache-store policy (duration TTL, silent cache failures)](https://learn.microsoft.com/en-us/azure/api-management/llm-semantic-cache-store-policy)
- [Enable semantic caching for LLM APIs in API Management (RediSearch prerequisite)](https://learn.microsoft.com/en-us/azure/api-management/azure-openai-enable-semantic-caching)
- [Use an external cache in API Management (connection string, no Entra auth to Azure Managed Redis)](https://learn.microsoft.com/en-us/azure/api-management/api-management-howto-cache-external)
- [Named values in API Management policies](https://learn.microsoft.com/en-us/azure/api-management/api-management-howto-properties)
- [Tutorial: Azure Managed Redis as a semantic cache (thresholds, TTLs, versioning, what not to cache)](https://learn.microsoft.com/en-us/azure/redis/tutorial-semantic-cache)
- [Redis modules with Azure Managed Redis (RediSearch not on Flash Optimized, modules at creation)](https://learn.microsoft.com/en-us/azure/redis/redis-modules)
- [Vector search in Azure Managed Redis (tier support, clustering policy)](https://learn.microsoft.com/en-us/azure/redis/overview-vector-similarity)
- [What is Azure Managed Redis? (tiers, memory-to-vCPU ratios, sizes)](https://learn.microsoft.com/en-us/azure/redis/overview)
- [Scale an Azure Managed Redis instance (no scaling between Flash and in-memory tiers)](https://learn.microsoft.com/en-us/azure/redis/how-to-scale)
- [Document-level access control in Azure AI Search (x-ms-query-source-authorization, permission freshness)](https://learn.microsoft.com/en-us/azure/search/search-document-level-access-overview)
- [Document Layout skill (limits, Markdown output, billing, five-minute timeout)](https://learn.microsoft.com/en-us/azure/search/cognitive-search-skill-document-intelligence-layout)
- [Chunk and vectorise by document layout (Document Layout skill, index projections)](https://learn.microsoft.com/en-us/azure/search/search-how-to-semantic-chunking)
- [Azure Content Understanding skill (Markdown tables, cross-page tables, chunking, billing, polling window)](https://learn.microsoft.com/en-us/azure/search/cognitive-search-skill-content-understanding)
- [Chunk and vectorise with Content Understanding](https://learn.microsoft.com/en-us/azure/search/search-how-to-semantic-chunking-content-understanding)
- [Document Intelligence Markdown elements (HTML tables, rowspan and colspan)](https://learn.microsoft.com/en-us/azure/ai-services/document-intelligence/concept/markdown-elements)
- [Document Intelligence layout model (tables, page and file limits)](https://learn.microsoft.com/en-us/azure/ai-services/document-intelligence/prebuilt/layout)
- [Document Intelligence pricing (billed per page analysed)](https://azure.microsoft.com/pricing/details/ai-document-intelligence/)
- [Document Intelligence service limits and billing (per-page billing, 500 MB, 2,000 pages, pages parameter)](https://learn.microsoft.com/en-us/azure/ai-services/document-intelligence/service-limits)
- [Foundry IQ (Azure AI Search) service limits (indexer run time, source-file size and extracted characters, index aliases)](https://learn.microsoft.com/en-us/azure/search/search-limits-quotas-capacity)
- [Azure Blob indexer (AzureSearch_Skip, error tolerance, indexer status)](https://learn.microsoft.com/en-us/azure/search/search-how-to-index-azure-blob-storage)
- [Define index projections (explicit mappings, projectionMode, deletion of child documents)](https://learn.microsoft.com/en-us/azure/search/search-how-to-define-index-projections)
- [GenAI Prompt skill (GA, 30-second timeout, model-token billing)](https://learn.microsoft.com/en-us/azure/search/cognitive-search-skill-genai-prompt)
- [Introducing Contextual Retrieval (Anthropic, September 2024)](https://www.anthropic.com/news/contextual-retrieval)
- [Changed and deleted blobs (soft-delete policies, first-run requirement, versioning restriction)](https://learn.microsoft.com/en-us/azure/search/search-how-to-index-azure-blob-changed-deleted)
- [SharePoint in Microsoft 365 indexer (GA in 2026-10-01, automatic deletion detection, limitations)](https://learn.microsoft.com/en-us/azure/search/search-how-to-index-sharepoint-online)
- [SharePoint ACL ingestion (ACL fields via index projections, permission synchronisation table, resync)](https://learn.microsoft.com/en-us/azure/search/search-indexer-sharepoint-access-control-lists)
- [Query-time ACL and RBAC enforcement (group expansion via Graph, caching, elevated read)](https://learn.microsoft.com/en-us/azure/search/search-query-access-control-rbac-enforcement)
- [Push API ACLs (empty array and none grant no access, any-grant OR rules)](https://learn.microsoft.com/en-us/azure/search/search-index-access-control-lists-and-rbac-push-api)
- [Chunk documents (Foundry IQ / Azure AI Search)](https://learn.microsoft.com/en-us/azure/search/vector-search-how-to-chunk-documents)
- [Late Chunking: Contextual Chunk Embeddings Using Long-Context Embedding Models (arXiv 2409.04701)](https://arxiv.org/abs/2409.04701)
- [Set the retrieval reasoning effort](https://learn.microsoft.com/en-us/azure/search/agentic-retrieval-how-to-set-retrieval-reasoning-effort)
- [Create a knowledge base](https://learn.microsoft.com/en-us/azure/search/agentic-retrieval-how-to-create-knowledge-base)
- [What is a knowledge source?](https://learn.microsoft.com/en-us/azure/search/agentic-knowledge-source-overview)
- [Create a search index knowledge source](https://learn.microsoft.com/en-us/azure/search/agentic-knowledge-source-how-to-search-index)
- [Estimate capacity for query and index workloads](https://learn.microsoft.com/en-us/azure/search/search-capacity-planning)
- [Migrate agentic retrieval code](https://learn.microsoft.com/en-us/azure/search/agentic-retrieval-how-to-migrate)
- [Semantic ranking overview](https://learn.microsoft.com/en-us/azure/search/semantic-search-overview)
- [Fabric data agent concepts](https://learn.microsoft.com/en-us/fabric/data-science/concept-data-agent)
- [Groundedness detection in Azure AI Content Safety](https://learn.microsoft.com/en-us/azure/ai-services/content-safety/concepts/groundedness)
- [What is Azure AI Content Safety? (preview retirements)](https://learn.microsoft.com/en-us/azure/ai-services/content-safety/overview)
- [Lost in the Middle: How Language Models Use Long Contexts (arXiv)](https://arxiv.org/abs/2307.03172)
- [Structured outputs with Azure OpenAI (strict schema, all fields required, unsupported keywords such as minimum and pattern)](https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/structured-outputs)
- [What is Azure Content Understanding in Foundry Tools? (confidence scores, grounding, estimateFieldSourceAndConfidence)](https://learn.microsoft.com/en-us/azure/ai-services/content-understanding/overview)
- [Observability in generative AI (built-in evaluators, continuous and scheduled evaluation)](https://learn.microsoft.com/en-us/azure/foundry/concepts/observability)
- [Built-in evaluators reference](https://learn.microsoft.com/en-us/azure/foundry/concepts/built-in-evaluators)
- [RAG evaluators (groundedness judge deployment, 1–5 scale, default threshold 3)](https://learn.microsoft.com/en-us/azure/foundry/concepts/evaluation-evaluators/rag-evaluators)
- [Custom evaluators (rubric, prompt-based, code-based, endpoint-based)](https://learn.microsoft.com/en-us/azure/foundry/concepts/evaluation-evaluators/custom-evaluators)
- [Set up continuous and scheduled evaluation for agents (evaluation rules, max_hourly_runs)](https://learn.microsoft.com/en-us/azure/foundry/observability/how-to/continuous-scheduled-evaluation)
- [Monitor agents with the Agent Monitoring Dashboard](https://learn.microsoft.com/en-us/azure/foundry/observability/how-to/how-to-monitor-agents-dashboard)
- [Fine-tune a model with supervised fine-tuning (files, jobs, checkpoints, clean-up)](https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/fine-tuning)
- [Deploy fine-tuned models in Microsoft Foundry (clean up deployments)](https://learn.microsoft.com/en-us/azure/foundry/fine-tuning/deploy-fine-tuned-models)
- [Stored completions and distillation, classic (retirement on 15 October 2026)](https://learn.microsoft.com/en-us/azure/foundry-classic/openai/how-to/stored-completions)
- [Migrate from stored completions to Responses API and Agent Traces](https://learn.microsoft.com/en-us/azure/foundry-classic/openai/how-to/stored-completions-retirement)
- [PII detection in Azure Language (identify, classify, redact; placeholders in training datasets)](https://learn.microsoft.com/en-us/azure/ai-services/language-service/personally-identifiable-information/overview)
- [ICO, Guidance on AI and data protection: How do we ensure individual rights in our AI systems?](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/artificial-intelligence/guidance-on-ai-and-data-protection/how-do-we-ensure-individual-rights-in-our-ai-systems/)
