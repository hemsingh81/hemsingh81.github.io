---
title: Module 7 answers · Enterprise GenAI, LLMs & RAG Architectures (Q301–Q350)
track: Solution Architect Interview Encyclopedia
date: 2026-12-10
summary: Full architectural answers to the Module 7 scenarios on model and API migrations, deployment types and token throttling, multi-region routing, streaming and caching, RAG ingestion and retrieval, grounding, evaluation and fine-tuning, each with the root cause, the production fix, the trade-offs and a bar-raiser follow-up.
---

## In short

This page holds the full answers to Module 7 of the [Solution Architect Interview Encyclopedia](#sa-index-2). The questions cover model and API migrations forced by retirements; deployment types, capacity, token throttling and multi-region routing; streaming latency, prompt caching and semantic caching; RAG ingestion, chunking, permissions and freshness; retrieval and grounding with Foundry IQ agentic retrieval; and hallucination mitigation, evaluation and fine-tuning versus RAG.

**Answers so far: Q301–Q305.** Q306–Q325 follow in the next batch. You can see all the remaining titles in [Index Part 2](#sa-index-2/h-module-7-enterprise-genai-llms-rag-architectures-q301-q350). Earlier modules: [Module 1 answers](#sa-m01) (compute and serverless), [Module 2 answers](#sa-m02) (AKS and containers), [Module 3 answers](#sa-m03) (cloud networking and hybrid), [Module 4 answers](#sa-m04) (edge, load balancing and API gateways), [Module 5 answers](#sa-m05) (microservices and distributed patterns) and [Module 6 answers](#sa-m06) (messaging and event streaming).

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

> **Coming next:** Q306–Q308 finish this section, then deployment types, capacity, token throttling and multi-region routing (Q309–Q319).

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
