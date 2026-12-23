---
title: Module 7 answers · Enterprise GenAI, LLMs & RAG Architectures (Q301–Q350)
track: Solution Architect Interview Encyclopedia
date: 2026-12-10
summary: Full answers to the Module 7 questions on model and API migrations, deployment types and token throttling, routing across regions, streaming and caching, RAG data loading and search, grounding, evaluation and fine-tuning. Each answer gives the root cause, the production fix, the trade-offs and a harder follow-up question.
---

This page answers 50 interview cases about running generative AI apps with large language models and retrieval. Cost, speed and wrong answers often come from details you can't see in the chat.

## Learning objectives

After reading this page, you'll be able to:

- Plan model upgrades and capacity, and explain why requests get throttled
- Improve streaming speed and use prompt and semantic caching safely
- Fix retrieval problems caused by parsing, chunking and permissions
- Reduce made-up answers and choose between retrieval and fine-tuning

## In short

This page has the full answers to Module 7 of the [Solution Architect Interview Encyclopedia](#sa-index-2). The questions cover:

- Model and API migrations (moves) that you must make because old ones are retired.
- Deployment types, capacity, token throttling (the service limits how many tokens you can use) and routing across regions.
- Streaming latency, prompt caching and semantic caching (reusing an answer for a question with the same meaning).
- RAG (the model answers using documents that you search for first): loading documents, chunking (cutting them into pieces), permissions and freshness.
- Search and grounding (answers based on real sources) with Foundry IQ agentic retrieval.
- Reducing hallucinations (made-up answers), evaluation, and fine-tuning (extra training of a model) compared with RAG.

**All 50 answers are here: Q301–Q350.** The titles are also listed in [Index Part 2](#sa-index-2/h-module-7-enterprise-genai-llms-rag-architectures-q301-q350). The next module continues in [Module 8 answers](#sa-m08). Earlier modules:

- [Module 1 answers](#sa-m01) (compute and serverless).
- [Module 2 answers](#sa-m02) (AKS and containers).
- [Module 3 answers](#sa-m03) (cloud networking and hybrid).
- [Module 4 answers](#sa-m04) (edge, load balancing and API gateways).
- [Module 5 answers](#sa-m05) (microservices and distributed patterns).
- [Module 6 answers](#sa-m06) (messaging and event streaming).

Model names, API behaviour, retirement dates and limits were checked against Microsoft Learn in December 2026. The pages used are listed under Sources. Models and APIs change fast in this area.

Anything that could not be confirmed is marked "check the current docs" or "shape only". All companies and numbers in the questions are made up.

## How each answer is built

| Part | What you get |
|---|---|
| **Scenario** | The production situation, word for word from the index. |
| **1. Root cause / core challenge** | What is really happening, the hidden limit or link, and how to prove it with a metric, log or query. |
| **2. Production architectural fix** | First reduce the harm, then the lasting fix, then the guardrail (a safety check). It gives the exact Azure settings and a short code example where that helps. |
| **3. Key trade-offs** | What the fix costs and when you would choose differently. |
| **Follow-up** | The next question from a strict senior interviewer, with a 2–3 sentence answer. |

> **Interview tip:** Answer out loud before you read. Spend 30 seconds on the root cause and how you would prove it. Spend two minutes on the fix, step by step. Spend 30 seconds on trade-offs. Interviewers notice when you jump to a bigger server size (SKU) before you name the real limit.

## Models, APIs and retirement-driven migrations (Q301–Q308)

Models and APIs retire, and new ones behave differently. These cases show how to move without surprises.

### Q301. Persisted reasoning quadruples tutor input tokens

> **Scenario.** A tutoring platform moved its maths tutor, which holds long chats, from o3 to gpt-5.6-sol on the Responses API before the o-series retired. By turn 12, each request has four times the input tokens it had on o3, much more than the visible chat explains. What is carried between turns, and which controls do you change?

> **The idea:** A **reasoning model** thinks before it answers. In a chained conversation, earlier items can be carried forward, so each turn can send much more than the chat shows.

#### Architectural answer

**1. Root cause / core challenge**

The model now reads its own hidden thinking again. Learn's retirement schedule lists o3 as retired on 19 November 2026, with gpt-5.6-sol as its replacement. Two things make a chained conversation (each request linked to the one before) grow:

- **The chain itself.** With `previous_response_id`, the service rebuilds every earlier input and output item. OpenAI's conversation-state guide says you pay for all earlier input tokens (small pieces of text) in the chain as input. That was also true on o3. So it does not explain the jump.
- **Reasoning items from earlier turns.** This is new. Reasoning items hold the model's hidden thinking. The `reasoning.context` parameter controls which stored reasoning items are put into the next request. GPT-5.6 models default to `all_turns`. Earlier models support only `auto` and `current_turn`. Learn warns that after you upgrade to GPT-5.6 you should "expect higher token consumption on multi-turn conversations even when your code doesn't change".

A maths tutor thinks hard. Learn says one request can use from a few hundred to tens of thousands of reasoning tokens. By turn 12, eleven turns of reasoning are placed before the student's question.

None of it is visible. If the tutor uses code interpreter or functions, their call and output items also build up in the chain.

To prove it:

- For every turn, log `usage.input_tokens`, `input_tokens_details.cached_tokens` and `output_tokens_details.reasoning_tokens`.
- Each response reports the mode it really used in its `reasoning.context` field. Expect `all_turns`.
- Replay ten recorded 12-turn sessions twice: once with `current_turn` and once with `all_turns`. Compare the difference in input tokens with the total reasoning tokens of turns 1 to 11. If they roughly match, you have found the gap.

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

1. **Get back to the o3 level now.** Send `reasoning.context: "current_turn"` on every request. Do not rely on `auto`, which means "the model's default".
2. **Bring back `all_turns` where it helps.** Run both modes against a golden set (fixed test cases with known good answers) of multi-step dialogues. Keep `all_turns` only while the student is working on the same problem. Change to `current_turn` when a new problem starts. Learn notes that `current_turn` reduces the context the model reads, but older items stay in the payload.
3. **Use the right amount of thinking.** Use a lower `reasoning.effort` for hints and encouragement, and a higher one for a new proof. Each model accepts different values, so check the model's support table.
4. **Limit the chain.** Turn on server-side compaction (shrinking old history), which is `context_management` with a `compact_threshold`. Or call `/responses/compact` when a problem ends. Learn says the compaction item carries the important earlier state and reasoning forward in fewer tokens. With `previous_response_id`, pass only the new message and do not remove items by hand.
5. **Keep the start of the prompt cacheable.** Put the system prompt and syllabus first, then history that you only add to. On GPT-5.6, you can also pay for cache writes. So compare `cache_write_tokens` with `cached_tokens`.
6. **Add guardrails.** Set a token budget for each conversation. Alert on how fast input tokens grow per turn. Add a cost check in CI (the automatic build and test pipeline) that replays a 12-turn transcript.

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

- **`current_turn` everywhere** gives the cheapest and most predictable bill. A multi-step proof may lose its thread. Then the model works out earlier steps again and can use more reasoning on the current turn.
- **Compaction** limits growth, but you cannot read the compacted item. You cannot check what was kept.
- **Lower effort** cuts cost and latency (waiting time), but it risks wrong maths on hard problems. Set it by type of turn, using evidence from evaluation.
- **Keeping the state yourself** (`store` false, and sending encrypted reasoning items again) gives you full control over what is sent. In return you must build the storage and the replay logic.

#### Follow-up question and quick answer

> **Follow-up:** Won't prompt caching take care of most of this growth anyway?
>
> **Quick answer:** It reduces the problem. Cache reads are cheaper and faster when the start of the prompt is identical, and history that you only add to usually is. But cached tokens still fill the context window (the most text the model can read), and GPT-5.6 cache writes can cost money. Also, a student who pauses longer than the cache lifetime pays full price on the next turn. Limit the growth first, then let caching make the rest cheaper.

> 🔗 **Go deeper:** [Reasoning tokens: the invisible meter](#azure-tokens-cost/h-reasoning-tokens-the-invisible-meter) · [Context trimming and prompt compression](#llmops-finops/h-context-trimming-and-prompt-compression) · [Prompt caching: the discount for being consistent](#llmops-finops/h-prompt-caching-the-discount-for-being-consistent)

### Q302. Reasoning tokens consume the summary cap

> **Scenario.** An insurer's claim summary service replaces a retiring GPT-4.1 deployment with gpt-5.6-terra and renames `max_tokens` to stop 400 errors. Now 18% of summaries come back empty with a "length" finish reason, though the 1,500-token limit is the same. What is the root cause? What else must change in the request?

> **The idea:** For a reasoning model, the output limit covers its hidden thinking as well as the visible answer. An old limit can be used up before any text appears.

#### Architectural answer

**1. Root cause / core challenge**

The token cap (limit) now means something different. gpt-5.6-terra is a reasoning model (it thinks before it answers). Learn lists `max_tokens` as not supported for reasoning models, so the 400 errors were correct. The new name is `max_completion_tokens` (Chat Completions) or `max_output_tokens` (Responses), and it has a new meaning.

Learn says both limits cover reasoning tokens, visible output tokens and formatting tokens.

On GPT-4.1, 1,500 tokens gave 1,500 tokens of summary. Now the model thinks first, inside the same budget. On a long or confusing claim file it can use all 1,500 before it writes a word.

Learn says this can happen before any visible output exists. You pay for input and reasoning tokens and get no answer. Chat Completions reports `finish_reason: "length"`.

The Responses API reports `status: "incomplete"` with reason `max_output_tokens`. The 18% are your hardest claims, where the model thinks the most.

The second failure is in the code. It treated an empty string as a summary and did not check the status.

To prove it:

- For the empty responses, `completion_tokens_details.reasoning_tokens` should be close to `completion_tokens`, which is close to 1,500.
- Draw a chart of reasoning tokens against claim length. The empty ones should be among the longest claims.
- Run that 18% sample again with a large cap. Record how many reasoning tokens and visible tokens each claim really needs.

**2. Production architectural fix**

1. **Stop sending out empty summaries today.** Check `finish_reason` or `status` on every call. On "length" or "incomplete", retry once with a larger cap and lower effort. If that fails, send the claim to the queue for a person. Never write an empty summary to the claim file.
2. **Set the new cap from data.** Learn suggests you keep at least 25,000 tokens for reasoning plus output while you learn the workload, then reduce it. Set the cap to the p99 (99 of 100 calls are below this) of reasoning tokens plus the p99 of visible tokens, with some spare room. For example, 3,000 + 900 gives a cap of about 6,000 (illustrative). The cap now protects your cost. It no longer controls length.
3. **Control length with the right settings.** Use the `verbosity` setting (`low`, `medium` or `high`) and a clear word limit in the instructions.
4. **Set `reasoning_effort` on purpose.** A summary rarely needs deep thought, so start at `low`. GPT-5.6 models also accept `none`, which turns reasoning off. That is a fair test for this route, judged against your evaluation set. Learn does not list a default for gpt-5.6-terra, so always send the value.
5. **Remove the other unsupported parameters.** Learn lists `temperature`, `top_p`, `presence_penalty`, `frequency_penalty`, `logprobs`, `top_logprobs` and `logit_bias` as unsupported on reasoning models other than GPT-6 Astra. A shared client that still sends them will fail.
6. **Fix the message roles.** Developer messages work the same as system messages, but do not send both in one request.
7. **Prefer the Responses API.** On Chat Completions, gpt-5.6 models support function tools only when `reasoning_effort` is `none` or not sent. If summaries ever call tools, that path breaks.
8. **Add guardrails.** For each route, track how often answers are incomplete, and the ratio of reasoning tokens to output tokens. Add a CI test case with the longest real claim files.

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
| Larger cap | No empty summaries | You pay for reasoning tokens as output, so hard claims cost more |
| `low` or `none` effort | Faster, cheaper, fits the old cap | Can miss conflicting facts in complex claims |
| Retry on incomplete | Saves the hardest few cases | You pay twice for the first attempt |
| Stay on GPT-4.1 for now | No change | Learn lists its retirement as 14 April 2027 with no named replacement, so you only delay the work |

#### Follow-up question and quick answer

> **Follow-up:** Why not set `reasoning_effort` to `none` and keep the 1,500 cap as it is?
>
> **Quick answer:** That is a fair option on GPT-5.6. With no reasoning tokens, the cap means visible output again. But you lose reasoning on exactly the messy claims that need it. Decide for each route from a scored comparison on the golden set. In both cases, keep the check for incomplete status.

> 🔗 **Go deeper:** [Reasoning tokens: the invisible meter](#azure-tokens-cost/h-reasoning-tokens-the-invisible-meter) · [8. Reasoning models vs chat models](#rag-llm-internals/h-8-reasoning-models-vs-chat-models) · [9. Per-route reasoning effort, with model capabilities](#rag-context-engineering/h-9-per-route-reasoning-effort-with-model-capabilities)

### Q303. Letting GPT-4o auto-upgrade to gpt-5.1

> **Scenario.** A shop's product text generator runs on a GPT-4o Global Standard deployment. It will upgrade itself to gpt-5.1 when its version retires in 2027, and the team plans to let it. A test run already fails 22% of the regression tests. Which behaviour and default changes explain that? What is your upgrade plan?

> **The idea:** An automatic upgrade keeps your app running, not behaving the same. Treat a new model as a change to test and release.

#### Architectural answer

**1. Root cause / core challenge**

The automatic safety net is a different product. Learn's schedule retires gpt-4o 2024-05-13 on 14 January 2027, and 2024-08-06 and 2024-11-20 on 14 April 2027. Its replacement is gpt-5.1.

Global Standard and Data Zone Standard deployments upgrade automatically at retirement. Provisioned (reserved capacity) ones do not. Learn's migration guide calls auto-upgrade a safety net, not a migration plan.

The 22% comes from a jump between model families. It has three layers.

- **Contract changes.** (What the API accepts.) gpt-5.1 is in Learn's reasoning-model tables. Reasoning models reject `temperature`, `top_p`, the penalties, `logit_bias` and `max_tokens`. A text generator that sets temperature to get variety will get 400 errors on those code paths. Check gpt-5.1's own support table before you decide which of these apply.
- **Default changes.** Learn notes that gpt-5.1's `reasoning_effort` defaults to `none`, so it does not think unless you ask. A `verbosity` setting, which GPT-4o did not have, controls output length.
- **Behaviour changes.** Learn warns that a new model can quietly change tone, formatting, JSON shape, latency, cost and tool calling. Brand voice, length limits, banned claims and structured fields can all fail your test checks without any HTTP error.

There is also a trap in the dates. The schedule lists gpt-5.1's own retirement as 13 July 2027. An automatic upgrade in January or April gives you only three to six months before the next forced move.

To prove it, group the failing cases: HTTP 400 errors by parameter, schema or format failures, lengths that are far from normal, and style or judge failures. (A judge is a model that scores answers.) Learn advises you to first replay the workload with no changes.

Then you can separate what the model changed from what you changed.

**2. Production architectural fix**

1. **Choose the new model yourself.** Do not just accept the default. Learn says the listed replacement does not limit which model you can move to by hand. Pick gpt-5.1 and a longer-lived model from the schedule. Compare quality, latency and cost on your own traffic.
2. **Build the new one next to the old one.** Create a new deployment and leave GPT-4o serving. Keep `versionUpgradeOption` on GPT-4o at `OnceCurrentVersionExpired` as a last resort. `NoAutoUpgrade` would turn a missed date into a full outage.
3. **Change the request, not only the prompt.**
   - Remove unsupported parameters.
   - Set `reasoning_effort`, probably `none` or `low` for product text.
   - Set `verbosity`, and move style rules into a developer message.
   - Replace variety from temperature with clear instructions for each variant.
   - Require structured outputs for product fields.
   - Record every change.
4. **Test on a frozen golden set.** First score GPT-4o as the starting level. Then score the new model on the same set. Compare case by case in each category (brand voice, compliance claims, length, schema). The new model must not be clearly worse in any category. Do not rely on one average.
5. **Release in stages.**
   - **Shadow:** generate text for real production inputs, but do not publish it.
   - **Canary:** send a small part of traffic at the gateway (5%, 25%, 100%) with automatic rollback.
   - **Rollback path:** keep GPT-4o reachable until its retirement date.
6. **Add guardrails.** Call the Models API in CI. Fail the build when a model you depend on is within 120 days of its `deprecation.inference` date. Send Service Health retirement notices to the team that owns the service.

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

- **Letting auto-upgrade happen** needs no work. But a 22% test failure goes to production on a date Microsoft picks, one region at a time.
- **Moving early to a newer family** costs another evaluation round now. It avoids a second forced move by July 2027.
- **Shadow before canary** doubles token cost during the shadow period. But no shopper ever sees a bad description.
- **Choose differently** if the text is low-risk and most failures are only about looks. Fix the parameters, accept the new style and let the upgrade run.

#### Follow-up question and quick answer

> **Follow-up:** Why not set `NoAutoUpgrade` so nothing ever changes without you knowing?
>
> **Quick answer:** Because at retirement the deployment stops serving and returns errors (Learn's lifecycle page says `410 Gone`). You exchange a silent change in behaviour for a full outage. Choose your version on purpose, with your own migration calendar. Keep auto-upgrade as the safety net you never plan to use.

> 🔗 **Go deeper:** [Pinning the model, and the deprecation calendar](#llmops-cicd-gates/h-pinning-the-model-and-the-deprecation-calendar) · [Canary: rolling out a new foundation model](#llmops-cicd-gates/h-canary-rolling-out-a-new-foundation-model) · [What makes a set "golden"](#llmops-golden-datasets/h-what-makes-a-set-golden)

### Q304. Assistants threads to Responses and Foundry IQ

> **Scenario.** A legal research software company built document questions and answers for 9,000 customer workspaces on the Assistants API, using threads and file search. That API is now retired. How do you move to the Responses API and a Foundry IQ knowledge base? Where is chat history kept now? What do you move and what do you rebuild?

> **The idea:** The old API stored threads, managed context and searched files for you. When it goes, each of those needs a new home.

#### Architectural answer

**1. Root cause / core challenge**

The Assistants API hid three subsystems (parts) behind one SDK, and now each part needs its own home. Learn's Assistants page now marks the API as retired and points to Foundry Agent Service.

- **State.** Threads stored messages on the server. Learn says they also cut old content to fit the context window.
- **Search.** File search over vector stores (search by meaning) read the files, cut them into chunks, made embeddings (number lists for meaning), rewrote queries and re-ordered results.
- **Orchestration.** (Running the steps.) Runs worked in the background and you checked them again and again.

Learn's mapping is this. Threads become **conversations**, runs become **responses**, and assistants become versioned **agents**. A conversation stores items: messages, tool calls and tool outputs.

Search moves to a **Foundry IQ knowledge base**. Learn now presents Azure AI Search as Foundry IQ. Agents call it through the `knowledge_base_retrieve` MCP tool.

It returns citations (links to sources) and checks permissions at query time.

The hard part is keeping the private material of 9,000 tenants (customers) apart. The old vector store per workspace did this without any work from you.

Learn says the migration tool converts code constructs but not stored data. Past runs, threads and messages are left behind. Check what history you exported before retirement. If you have no way left to read it, old threads exist only in your own logs.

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

1. **Decide where state is kept.** Use conversations in Agent Service **standard setup** with your own Azure Cosmos DB, so state stays in your subscription. Keep a catalogue that links each conversation to its tenant, for retention and deletion. If legal privilege rules require full control, set `store` to false and keep history in your own database.
2. **Load the documents again. Do not move vector stores.** Rebuild indexes from your main document store. Do not assume that file IDs or vector stores from Assistants carry over, because Learn does not say they do.
3. **Measure search quality again.** File search defaults were: chunks of 800 tokens with 400 overlap, `text-embedding-3-large` at 256 dimensions, and 20 chunks in context. Your index's chunking, hybrid search (keyword plus meaning) and semantic ranker (a re-ordering step) will behave differently. So compare them on a golden set of legal questions.
4. **Choose how to isolate (separate) tenants.** Learn's multitenancy guidance offers four ways:
   - **One index per tenant.** 9,000 indexes is more than most tiers allow. S3 HD holds far more indexes than other tiers, but check its limits.
   - **One service per tenant.** Too many services to run.
   - **One shared index with a tenant field.** Ranking statistics are not separate by tenant, so one tenant's documents change another tenant's relevance (ranking).
   - **Hybrid.** Large tenants, or ones whose contract requires separation, get their own index. The many small ones share group (cohort) indexes. A placement catalogue routes each request.
5. **Enforce tenant separation on your trusted server side.**
   - The app reads `tenantId` from the token and passes it as `filterAddOn`. Learn says this is combined with AND with the knowledge source's `baseFilter`.
   - Permissions per legal matter (ACLs, access lists) travel on `x-ms-query-source-authorization` with the user's token. Set it for each request through structured inputs.
   - Never accept a tenant ID from the client.
6. **Move the definitions with the tool.** Move instructions to `create_version` agents. Replace polling with `responses.create`, and use background mode for long jobs.
7. **Rebuild citations.** The annotation formats changed. So check that every reference is something the user is allowed to see.
8. **Add guardrails.** In CI, run leak tests that plant marker data (canaries) in one tenant and search from another. Limit tokens per tenant. Require an evaluation sign-off before each group moves.

**3. Key trade-offs**

| Option | Gain | Cost |
| --- | --- | --- |
| Shared group indexes | Many tenants per index, fewer services | You must get filters right every time, and ranking statistics are shared |
| Dedicated indexes | Strong separation, own schema | Index limits, and you cannot move indexes between services |
| New file search with vector stores | Closest to Assistants | One vector store per agent and per conversation, and conversation stores expire after seven days without use |
| Own history with `store` false | Full control of how long data is kept | You build storage, replay and deletion |

#### Follow-up question and quick answer

> **Follow-up:** A workspace cancels and demands that you erase everything. What do you delete?
>
> **Quick answer:** Use the placement catalogue. Delete the tenant's documents from its group index by key, or delete its own index. Delete the source blobs (stored files) and any uploaded files. Delete every conversation listed for that tenant, and any stored responses. Then run a leak test to prove no search returns that tenant's content, and record the proof for the contract.

> 🔗 **Go deeper:** [Multi-tenancy: three ways to share an index](#rag-memory-security/h-multi-tenancy-three-ways-to-share-an-index) · [Agentic retrieval in Foundry IQ (Azure AI Search)](#rag-agentic-graphrag/h-agentic-retrieval-in-foundry-iq-azure-ai-search) · [Tenant-filtered retrieval in Azure AI Search](#sec-owasp-llm/h-tenant-filtered-retrieval-in-azure-ai-search)

### Q305. Replacing On Your Data after its retirement

> **Scenario.** A government helpline assistant used Azure OpenAI On Your Data, and every request has failed since it retired on 14 October 2026. Do you rebuild search in your own code over the Responses API, or move to a Foundry IQ knowledge base? What did On Your Data do for you that you must now do yourself?

> **The idea:** A packaged feature did several jobs behind one setting, including search and permission checks. After it retires, you must own each job.

#### Architectural answer

**1. Root cause / core challenge**

Learn confirms that On Your Data retired on 14 October 2026. Any request that carries `data_sources` (or the older `dataSources` and `/extensions/chat/completions`) now fails. Learn adds that removing the setting does not bring back search or document-level permission checks. The move is not automatic.

On Your Data was a whole RAG pipeline hidden behind one parameter. Learn's token-estimation section shows what you now have to do yourself:

- **Intent generation.** An extra model call turned the question and history into search queries.
- **Search.** It used hybrid plus semantic search by default when an embedding model was set up.
- **Strictness filtering (1–5) and reranking.** It dropped chunks with low similarity, then kept the top N (3, 5, 10 or 20, default 5).
- **`inScope`, on by default.** It told the model to answer only from your documents.
- **A hidden base prompt.** Your `role_information` was added to it and cut off after a set number of tokens.
- **Citations.** Built from field mappings, including references the answer did not cite.
- **Security trimming.** (Hiding what a user may not see.) It filtered on Entra group membership.

Your users relied on each of these behaviours. One example is "I don't know" for questions outside the documents.

**2. Production architectural fix**

1. **Handle the outage today.** Show a message banner, send people to human advisers, and show a fixed list of the top 50 questions and answers. Collect the last saved question logs. They become the start of your evaluation set.
2. **Choose a Foundry IQ knowledge base that the app calls directly.** For questions over a document collection, Learn's advice is to call a Foundry IQ knowledge base directly. You need an agent only for tools or workflows. Reuse the existing index as a search-index knowledge source.
3. **Use the generally available (GA) contract.** That is `2026-10-01`, with extractive output (it returns passages, not a written answer). Use either `minimal` effort, or `low` effort with a planning model, which replaces intent generation. Write the answer yourself with the Responses API, with `store` false. Keep history in the app, because the knowledge base remembers nothing between calls. Learn's migration sample uses preview features. Learn does not recommend preview for production.
4. **Take over each hidden behaviour.**
   - **Strictness** has no exact conversion. Tune a reranker score threshold using evaluation results.
   - **Top N** is not the same either. Set it yourself.
   - **`inScope`** becomes a rule for refusing to answer: an exact "I don't know" with no citations.
   - **The base prompt** becomes your own developer message, kept in version control.
   - **Citations** become `ref_id` markers. Reject any marker that is not in `references`.
   - **Security trimming** becomes a trusted `filterAddOn` plus the user's token on every call, including follow-up questions.
5. **Keep data inside the required area.**
   - Deploy the planning and answer models as regional or Data Zone deployments.
   - Confirm that agentic retrieval (search planned by a model) is offered in your region.
   - Secure each outgoing path on its own. Learn notes that a private incoming connection does not protect Search's connections to models or sources.
6. **Evaluate before you switch over.** Test questions that can be answered, questions outside the documents, and questions the user has no permission for. Measure groundedness (whether the answer comes from the sources), citation validity, how often it refuses correctly, latency and cost per answer. Block the change in CI if these fail.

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

Treat where `filterAddOn` goes as shape only, and check it against the current reference.

**3. Key trade-offs**

| Option | Choose when | Cost |
| --- | --- | --- |
| Knowledge base, extractive, you write the answer | The default here: managed planning and reranking, your prompt, your refusal and data location choices | Two network calls, search billed by tokens |
| Knowledge base with answer synthesis (it writes the answer) | You want the fewest moving parts | Less control over wording and citations |
| Own code over Azure AI Search | Agentic retrieval is not in your region, or you need scoring profiles (knowledge-base search ignores them) | You rebuild query rewriting and reranking logic |

#### Follow-up question and quick answer

> **Follow-up:** Answer quality is worse than callers remember. How do you show whether the migration caused it?
>
> **Quick answer:** Send the questions saved before retirement through the new path, and score them with the same scoring rules. Then sort the failures into types. If the right chunk is missing from `references`, search failed, so look at the threshold or chunking. If the sources were right but the answer is wrong, look at the prompt. If you saved no questions before retirement, build the starting level now from calls that people have labelled.

> 🔗 **Go deeper:** [The security-trimming pattern](#rag-cheatsheet/h-the-security-trimming-pattern) · [2. Agentic retrieval: calling a knowledge base](#rag-agentic-graphrag/h-2-agentic-retrieval-calling-a-knowledge-base) · [Grounding and citations you can check](#rag-context-engineering/h-grounding-and-citations-you-can-check)

### Q306. Thirty services onto the v1 API path

> **Scenario.** A media group's 30 services use a mix of dated `api-version` strings and the old Azure AI Inference SDK. Every quarterly version change breaks two of them. How do you move them all to the `/openai/v1` path with the standard OpenAI client and Entra token refresh? How do you use preview features after that?

> **The idea:** Dated version strings mean every service upgrades on its own. A stable path and one standard client reduce that work.

#### Architectural answer

**1. Root cause / core challenge**

Your services depend on version strings, not on a stable agreement. Each service picked its own dated `api-version` and its own client library. So every version change is 30 separate upgrades. The two that break are the ones nobody has touched since the last change.

One assumption is also out of date. Learn now calls the Azure AI Inference SDK "now-retired": the classic docs give its retirement date as 26 August 2026. The services that use it are not just deprecated (marked for removal). They work only until something stops them.

The v1 API removes the part that keeps changing. Learn says the `/openai/v1/` route uses implicit versioning, so you do not pass an `api-version`. The standard `OpenAI()` client replaces `AzureOpenAI()` and refreshes tokens automatically by itself.

To see how big the problem is, make a list:

- Search every code repo for `api-version=`, `AzureOpenAI(`, `ChatCompletionsClient`, `azure-ai-inference` and `services.ai.azure.com/models`.
- Group live traffic by service and API version, using gateway or client telemetry (logs and metrics).
- List the services that sent no `model` field. The Inference SDK allowed that on endpoints with one model. The OpenAI SDK always needs the deployment name.

**2. Production architectural fix**

1. **Move the Inference SDK services first.** They depend on a retired SDK. Learn's migration checklist: change the endpoint to `https://<resource>.openai.azure.com/openai/v1/`, always send `model`, replace `complete` with `chat.completions.create` (or Responses), and update streaming and error handling.
2. **Change the token scope.** Learn's checklist changes the scope from `https://cognitiveservices.azure.com/.default` to `https://ai.azure.com/.default`. A wrong scope is the most common 401 error on the first day.
3. **Ship one small shared client package for each language.** It creates the client, holds the credential, handles retries and timeouts, and adds telemetry. Services stop creating clients themselves. Give each service's managed identity the **Cognitive Services OpenAI User** role on the resource.
4. **Block bad changes with contract tests.** Record a few golden requests per service and replay them in CI against the v1 path. Check the fields that each service really reads. Learn warns that new response objects can be added at any time, so read only what you need.
5. **Release in waves.** Use a feature flag per service to choose the old or new client. Send 5% of traffic to the new one first (illustrative). Compare error rate and latency, then delete the old path.
6. **Turn on previews one feature at a time.** Learn says you turn on preview APIs on v1 with feature-specific preview headers. Or they are marked by their path (for example `alpha` in `/openai/v1/fine_tuning/alpha/graders/`). The shared package allows only previews on a fixed list. So production settings show exactly which previews are on. In .NET, Learn's samples hide the `OPENAI001` experimental-API warning. Treat that line of code as a flag to review.
7. **Add a guardrail.** A lint rule (automatic code check) fails the build on `api-version`, `AzureOpenAI(` or `azure-ai-inference`. A dependency bot upgrades the OpenAI SDK, and the contract tests must pass before the merge. Learn notes that SDK versions are separate from the API version: the Go SDK is at v3 but still calls the v1 API.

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

- **Shared package:** one place to fix and watch. But every team now depends on it, so keep it small and use semantic version numbers (numbers that show breaking changes).
- **No `api-version`:** no more version changes every three months. But you no longer have a "frozen" API, so contract tests and fixed SDK versions do that job now.
- **All at once or in waves:** waves mean weeks of running two client paths. But a bad change affects only one service.
- **Preview headers:** you turn on each preview separately. Previews can still change shape, so keep them off paths that customers depend on until they are generally available.

#### Follow-up question and quick answer

> **Follow-up:** Without a dated version, what stops a silent behaviour change from breaking a service?
>
> **Quick answer:** Most "behaviour" changes come from the model version, not the API path. So fix the model version on each deployment and control its upgrade policy ([Q303](#sa-m07/h-q303-letting-gpt-4o-auto-upgrade-to-gpt-5-1)). For the API, read only the fields you need and fix the SDK version. Run the contract tests every night against the live endpoint, as well as in CI.

> 🔗 **Go deeper:** [Pinning the model, and the deprecation calendar](#llmops-cicd-gates/h-pinning-the-model-and-the-deprecation-calendar) · [1. The client, with managed identity](#rag-llm-internals/h-1-the-client-with-managed-identity)

### Q307. Leaked resource key to Entra-only access

> **Scenario.** A travel company's desktop sales tool shipped with an Azure OpenAI key in its settings file. The key leaked, and a stranger used 40 million tokens in one weekend. How do you move every client to Microsoft Entra ID with key sign-in turned off? What breaks during the switch?

> **The idea:** A resource key works for anyone who holds it. Sign-in with **Entra ID** gives each user their own identity and lets you remove access.

#### Architectural answer

**1. Root cause / core challenge**

A resource key is a bearer secret (anyone who holds it can use it) for the whole resource. Learn says API keys "grant full access to the resource". They are hard to limit to certain users or actions, and you must change them by hand.

Putting the key in a desktop config file sent it to every laptop, and from there to the stranger.

Three things made it worse:

- **No identity.** Every caller looked the same. So there was no limit per user, and no way to know who did what.
- **No spending alarm.** 40 million tokens over a weekend should have alerted someone within the hour.
- **A desktop app is a public client.** It can never keep a secret. So "hide the key better" is not a fix.

To prove how big it was and when it happened:

- Chart token metrics by deployment over the weekend, and find when the jump started.
- If diagnostic logs were on, group requests by caller IP and user agent.
- Check the Activity log for key-listing actions, to rule out a second way the key leaked.

**2. Production architectural fix**

1. **Stop the damage today.** Create a new value for the leaked key (`az cognitiveservices account keys regenerate` with the resource name, resource group and `--key-name key1`; shape only). This breaks the released desktop tool, which is correct. Lower the deployment's TPM (tokens per minute) limit and add a budget alert. Do not assume the change works everywhere at once. Test the old key until it returns 401.
2. **Move services first.** Each backend (server service) gets a managed identity with **Cognitive Services OpenAI User**. Learn's table says that role can make model calls with Entra ID but cannot view, copy or regenerate keys. Remove **Cognitive Services Contributor**, which can, from anyone who does not need it.
3. **Put a gateway in front of the desktop tool.** Users sign in with MSAL (authorisation code with PKCE). They get a token for your API, not for Azure OpenAI. APIM (API Management) checks the token and counts use per user. It calls the model with its own managed identity. Do not give every salesperson the OpenAI User role directly. It works, but it opens the model endpoint to them and gives you no limit per user.
4. **Turn off key login (local auth).** Set `disableLocalAuth: true` in Bicep. At subscription level, assign the built-in policy "Azure AI Services resources should have key access disabled (disable local authentication)". Check with the old key. Learn says to expect HTTP 401 "Access denied due to invalid subscription key or wrong API endpoint".
5. **Protect it from now on.** Add token limits per user, an alert on unusual tokens per hour, and a secret scanner in the desktop build pipeline.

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

**What breaks during the switch:**

- **Old desktop versions still in use.** They get 401 errors. Release the gateway version first, then force an upgrade with a clear message in the app.
- **Scripts, notebooks and CI quick tests** that send an `api-key` header. List them before you turn keys off.
- **Tools and connectors that support only keys.** Put them behind APIM with their own subscription key, which you can cancel and rate-limit, or stop using them.
- **Token handling bugs.** A wrong scope gives 401 errors. Creating a new credential on every request puts heavy load on Entra. Reuse one credential, which saves and refreshes tokens.
- **RBAC delay.** (RBAC is role-based permissions.) Learn says role assignments take a few minutes, so assign roles one day before the switch.
- **Developers.** Local runs now need `az login` and a role assignment.

**3. Key trade-offs**

- **Extra gateway step:** it adds latency and one more part to run. In return you get limits per user, a record of who did what, and one place to remove access.
- **Turning off keys:** this stops this whole type of leak. It also breaks tools that only use keys, so plan time for the many small ones.
- **Giving users roles directly:** simpler, with no gateway. But you cannot measure use per user, and every laptop can reach the model endpoint.
- **Delay before it works:** local-auth changes can take hours to take effect. Do not treat the setting as an instant off switch.

#### Follow-up question and quick answer

> **Follow-up:** Why not keep the key in Key Vault and let the desktop tool fetch it at start-up?
>
> **Quick answer:** The tool then needs a credential for Key Vault, and the full-access key still ends up in memory on every laptop. You have moved the secret, not removed it. Only per-user tokens to a gateway show who did what, give limits per user and let you remove access at once. It is the same lesson as the shared SAS key in [Q266](#sa-m06/h-q266-leaked-root-sas-key-shared-by-40-apps).

> 🔗 **Go deeper:** [Authorization Code with PKCE, step by step](#sec-oauth-flows/h-authorization-code-with-pkce-step-by-step) · [APIM as the AI gateway](#sec-owasp-llm/h-apim-as-the-ai-gateway) · [LLM10 Unbounded Consumption](#sec-owasp-llm/h-llm10-unbounded-consumption)

### Q308. Stateless Responses calls with store set to false

> **Scenario.** A UK bank's compliance team finds that the Responses API keeps conversations for 30 days by default, outside the bank's own storage rules. How do you run without saved state, with `store` set to false? What happens to reasoning across turns and `previous_response_id`? What must you now save yourself?

> **The idea:** Saved state is what lets a later turn refer to an earlier one. Turn storage off, and your app must keep and resend that history.

#### Architectural answer

**1. Root cause / core challenge**

The compliance team read Learn correctly: "By default, response data is retained for 30 days." The Responses API saves message history so that `previous_response_id` can rebuild a chain. Learn says that store is kept in the Foundry resource's geography (world area), encrypted, and the customer can delete it.

But it does not follow the bank's retention schedule, legal holds or proof of deletion.

So the bank's real problem is who controls the data, not where it is. The bank must own the conversation record, and the service must stop keeping a copy.

Going stateless (the service keeps nothing) changes three things:

- **Chaining stops.** Learn: "Don't use `previous_response_id` for an unstored response."
- **You must carry the reasoning context.** Earlier messages do not include the model's internal reasoning. Encrypted reasoning items carry it forward as blocks of data you cannot read.
- **Some features need storage.** Learn says background mode requires `store=true`.

To prove what is exposed now, take some recent response IDs from logs and call `GET /openai/v1/responses/{id}`. If content comes back, it is stored. Count how many requests leave out `store`.

**2. Production architectural fix**

1. **Stop new storage.** Set `store=False` in the shared client. Use the gateway to reject any request that carries `previous_response_id`.
2. **Clean up what already exists.** Delete stored responses by ID (`DELETE /openai/v1/responses/{id}`) where you logged the IDs. The rest expire at the 30-day default.
3. **Carry the state yourself.** On each turn, send the full list of items as `input`. Learn's steps are: set `store=false` and add `reasoning.encrypted_content` to `include`. Keep every returned output item in its original order, including reasoning items. Send them back on the next call. Learn adds that stateless responses now return encrypted content by default, and `include` is kept for compatibility. Never edit the encrypted items.
4. **Save it in the bank's own store.** Keep the transcript (user turns, model output items, tool calls and results), deployment and model version, prompt version and request IDs. Use the bank's database, with its retention policy, customer-managed keys and legal-hold process. Learn says the application is "responsible for retaining it securely". You cannot read the encrypted reasoning items, but they are sensitive. Store them with the transcript and delete them when it expires.
5. **Limit growth.** Learn says server-side compaction (shrinking old history) works with `store=false`, so long conversations do not grow without limit.
6. **Test routing.** If APIM spreads calls across resources, Learn says to check that encrypted reasoning can be sent again to any backend. `invalid_encrypted_content` points to a routing problem.
7. **Tell compliance the limit.** Learn states that `store=false` "isn't a blanket guarantee of zero retention across every service process". Abuse monitoring can store flagged prompts and completions for human review, in the resource's geography. Modified abuse monitoring (reduced storage) needs a Limited Access approval. Learn also says that for models made available on or after 1 November 2026, it will stop being available from a date not yet announced. Learn's data-privacy page gives no retention period for that store. So take the question to the bank's review of the data agreement (DPA). Do not invent a number.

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
| Sending encrypted reasoning again | Keeps reasoning quality over many turns | Unreadable data blocks to store, secure and expire |
| Losing background mode | No stored state | Long jobs need your own queue and status checks |
| Modified abuse monitoring | Less storage on the service side, if you qualify | Needs approval, and not available for newer models |

#### Follow-up question and quick answer

> **Follow-up:** Doesn't sending the whole history again every turn cost more than `previous_response_id`?
>
> **Quick answer:** Not in tokens. OpenAI's conversation-state guide says you pay for every earlier input token in a chain as input anyway. The extra cost is request size and your own storage. A stable start that you only add to still gets the benefit of prompt caching, and compaction limits the growth ([Q301](#sa-m07/h-q301-persisted-reasoning-quadruples-tutor-input-tokens)).

> 🔗 **Go deeper:** [Short-term memory: window, summary and budget](#rag-memory-security/h-short-term-memory-window-summary-and-budget) · [Forgetting: GDPR by design](#rag-memory-security/h-forgetting-gdpr-by-design) · [Immutable audit logs](#llmops-governance/h-immutable-audit-logs)

## Deployment types, capacity, token throttling and multi-region routing (Q309–Q319)

A **token** is a small piece of text that a model reads or writes. These cases cover reserved and shared capacity, limits and routing.

### Q309. EU residency across Global, Data Zone and regional

> **Scenario.** An EU clinic scheduling software company must keep prompts and answers inside the EU. Engineering wants Global Standard for capacity and early new models. Compliance wants regional Standard. Which deployment types do you choose, including Data Zone and provisioned options? What do you lose in capacity, model choice and failover?

> **The idea:** "Stays in the EU" has two parts: where data is **stored** and where it is **processed**. Deployment types differ mainly in the second.

#### Architectural answer

**1. Root cause / core challenge**

Both sides argue about one word, "inside", which hides two things: where data is **processed** and where it is **stored**. Learn treats them separately:

- **Stored data (at rest):** for all deployment types, stored data stays in the resource's Azure geography. That includes the abuse-monitoring store.
- **Processing:**
  - Global types may process in any Azure region.
  - Data Zone types process only inside the zone that Microsoft defines. The EU zone follows the EU Data Boundary.
  - Standard and Regional Provisioned process inside the Azure geography that the customer chooses.

So Global Standard fails the requirement as written, and the engineering team's argument fails. But regional Standard is not the only answer that complies. Data Zone Standard keeps processing in the EU. Learn says it has higher default quotas (limits) than geography-based types.

There are two catches that the compliance team must approve:

- **EFTA.** Learn says the EU Data Boundary can include EFTA countries such as Norway and Switzerland.
- **New regions.** Microsoft can add regions to a data zone without telling you first.

Also note that a UK or Swiss region is not an EU geography. So regional Standard there fails too.

To see what you give up, check the model availability table for each deployment type for the models you need. Then compare the default quota for each type in your subscription.

**2. Production architectural fix**

1. **Use Data Zone Standard (EU) by default**, in a Foundry resource whose region is in an EU geography, so stored data also stays in the EU. Use Data Zone Batch, not Global Batch, for bulk reminder jobs.
2. **Add Data Zone Provisioned (reserved capacity) for the steady base load** if traffic is high enough to justify it. Set up spillover (overflow) to a **Data Zone Standard** deployment in the same resource. Learn only requires a pay-as-you-go deployment of the same model and version. So if spillover points at a Global Standard deployment, extra traffic would quietly leave the zone.
3. **Use regional Standard or Regional Provisioned** only if the legal team rejects processing in EFTA. Accept that new models come later and quota is lower.
4. **Enforce it with Azure Policy.** Deny `GlobalStandard`, `GlobalProvisionedManaged`, `GlobalBatch` and `DeveloperTier`. Learn says the Developer type gives no guarantee about where data is kept.
5. **Design failover (switching to a backup) yourself.** Learn gives a warning about Global Standard and Data Zone Standard. A problem in the primary region affects all traffic sent to it. Deploy a second resource in another EU region with matching Data Zone deployments, behind an APIM priority pool. Keep conversation state in your own store, because stored responses exist in only one resource.
6. **Get early access to new models safely.** Test new models on Global Standard in a separate non-production subscription, with made-up data only, under a limited policy exception.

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
| Data Zone Standard | EU Data Boundary | New models come after Global; latency varies; EFTA is included |
| Data Zone Provisioned | EU Data Boundary | You commit to a cost; quota does not guarantee capacity |
| Regional Standard | One geography | Lowest quota; models arrive last with "no guaranteed availability date" |

Learn's launch order is Global, then Data Zone, then geography-based. Every step towards stricter data location also puts you later in line for new models.

#### Follow-up question and quick answer

> **Follow-up:** The DPO (data protection officer) decides that processing in EFTA is not acceptable. What now?
>
> **Quick answer:** Use regional Standard, or Regional Provisioned for the base load, in regions of EU geographies. Fail over between two EU geographies, and keep state in your own store. Tell the product team, in writing, that new models will arrive later and quota will be tighter.

> 🔗 **Go deeper:** [Data residency and sovereignty](#sd-multi-region/h-data-residency-and-sovereignty) · [Part 3: Every deployment and pricing option](#azure-tokens-cost/h-part-3-every-deployment-and-pricing-option)

### Q310. Sizing a PTU baseline with Standard spillover

> **Scenario.** A ticket site's support assistant averages 2 million tokens a minute but grows six times during ticket sales. Finance wants provisioned throughput (reserved capacity) for steady speed. Engineering wants Standard pay-as-you-go. How do you size a PTU base with overflow (spillover) to Standard? What traffic shape would make PTU the wrong choice?

> **The idea:** A **PTU** is reserved model capacity that you pay for, used or not. It suits steady load, so size it from the traffic shape, not an average.

#### Architectural answer

**1. Root cause / core challenge**

Both sides are pricing an average, and the average tells you nothing useful for this workload. A PTU (a reserved unit of model capacity) is billed every hour, used or not. Learn's own GPT-6 Sol example, with no discounts, shows PTU and pay-as-you-go cost about the same per token *at 100% utilisation* (fully busy).

A PTU wins only when it is busy most of the time and has a reservation discount.

With a sixfold spike (six times more traffic), a deployment sized for the peak is mostly idle.

Size in **normalised** tokens (all token types turned into one unit), not raw ones. Learn's formula is:

- normalised TPM = input × (1 − cache rate) + output-to-input ratio × output
- PTUs = normalised TPM ÷ the model's Input TPM per PTU

An illustrative mix, using Learn's gpt-5.6-terra values (3,000 input TPM per PTU, output-to-input ratio 6):

- 2M TPM = 1.7M input + 0.3M output, with a 40% cache rate.
- Normalised TPM = 1.7M × 0.6 + 6 × 0.3M = 2.82M.
- At the average that is about 940 PTUs. At the peak it is about 5,640 PTUs.
- A deployment sized for the peak would average 940 ÷ 5,640, about 17% utilisation.

To prove the pattern, draw a **load-duration curve**: normalised TPM for every minute over several weeks, sorted from highest to lowest.

**2. Production architectural fix**

1. **Find the break-even utilisation, u\*.** This is the point where both cost the same. u\* = your reserved cost per PTU-hour ÷ the pay-as-you-go cost of the tokens that one fully used PTU processes in an hour. Take both from your own price sheet.
2. **Buy PTUs up to the level that the load is above for u\* of the minutes.** PTU number *n* works only when the load needs more than *n* PTUs. Read that level from the curve. Illustrative: the load may need more than 800 PTUs for more than u\* of the minutes. Then buy 800 PTUs, which carry about 1.7M raw TPM.
3. **Check before you commit.** Use the capacity calculator, then run Learn's benchmarking tool with your real traffic pattern for at least 10 minutes. Watch **Provisioned-managed utilization V2**.
4. **Deploy first, then reserve.** Learn says quota does not guarantee capacity, and reservations do not guarantee capacity. Create the deployment first, then buy the reservation (the discount commitment).
5. **Turn on spillover.** Set `spilloverDeploymentName` on the provisioned deployment. Point it at a Standard deployment of the same model and version in the same resource. Learn's triggers are: a 429 when PTUs are full, a 400 for long-context requests the PTU cannot serve, and 500 or 503 errors.
6. **Size the Standard side for the burst.** At peak, about 10M raw TPM spills over (12M − 1.7M, illustrative). Ask for that Standard quota before the next on-sale.
7. **Set the output limit close to the real output.** Learn says PTU admission (deciding whether to accept a request) estimates cost from prompt tokens plus `max_tokens`. A limit that is too high means fewer requests can run at once.
8. **Watch the split.** The `IsSpillover` split on Azure OpenAI Requests shows spilled traffic. The `x-ms-spillover-error` header records which error code caused it.

**3. Key trade-offs**

- **Latency on spikes:** spilled requests get Standard's latency, with no promise. Learn also notes that trying the provisioned deployment first can add latency. So Finance's "predictable latency" is true only for the base load. If latency during an on-sale matters, test **priority processing**, which Learn describes as pay-as-you-go with a latency target.
- **Commitment:** a 1-month or 1-year reservation ties money to a traffic forecast.
- **Scaling with traffic:** do not scale hourly PTUs up for each on-sale. Learn warns that capacity might not be available when you need it.

**PTU is the wrong thing to buy when:**

- most minutes are far below the average, and most of the spending is in a few on-sale hours;
- the model mix or prompt design is still changing, because throughput per PTU is different for each model;
- or you cannot commit for a month.

#### Follow-up question and quick answer

> **Follow-up:** On-sale dates are announced a week ahead. Why not scale the PTU deployment up only for those hours?
>
> **Quick answer:** Hourly PTUs cost about the same per token as pay-as-you-go, even when fully used. So you gain speed, not money. Learn warns that capacity may not be there when you scale up. Keep the reserved base, let spillover take the spike, and add priority processing or a semantic cache for the repeated "when do tickets go live" questions.

> 🔗 **Go deeper:** [Part 5: Provisioned vs pay-as-you-go, the break-even](#azure-tokens-cost/h-part-5-provisioned-vs-pay-as-you-go-the-break-even) · [PTU vs pay-as-you-go, honestly](#llmops-finops/h-ptu-vs-pay-as-you-go-honestly) · [Q309. EU residency across Global, Data Zone and regional](#sa-m07/h-q309-eu-residency-across-global-data-zone-and-regional)

### Q311. Cached tokens now count against GPT-6 PTUs

> **Scenario.** A payroll software company moves its provisioned deployment from gpt-5.5 to a GPT-6 model. On the same traffic, PTU use rises from 55% to 85%, while the prompt cache hit rate stays at 80%. What changed in how reserved capacity counts cached tokens? How do you plan capacity before the next payroll peak?

> **The idea:** Newer models may count cached input against reserved capacity. The same traffic can then use more PTUs, so plan again for each model.

#### Architectural answer

**1. Root cause / core challenge**

The cache still works, but on GPT-6 a cache hit is not free. Learn's PTU sizing guide has two ways of counting:

- **gpt-5.5 and earlier.** Normalised TPM = input × (1 − cache rate) + output-to-input ratio (6 for gpt-5.5) × output. Cached tokens use no PTU capacity.
- **GPT-6 and newer.** Each token type has a weight equal to its Global Standard price divided by the short-context input price. For GPT-6 Sol, Astra and Luna, the weights are: cached input 0.1, a 30-minute cache write 1.25, a 12-hour cache write 2.5 and output 5.0. Long-context requests weigh 2.0 for input and 7.5 for output. GPT-6.1 Sol, 6.2 Sol and 6.2 Astra price cached input at 0.05. Learn states that the older rule, which removes cached input completely, does not apply.

So an 80% hit rate now adds load. Take an illustrative prompt of 20,000 tokens with 400 output tokens:

| | gpt-5.5 | GPT-6 Sol weights, 30-minute writes |
| --- | --- | --- |
| 16,000 cached | 0 | 1,600 |
| 4,000 uncached | 4,000 | 5,000 if written to the cache |
| 400 output | 2,400 | 2,000 |
| Normalised tokens | 6,400 | 8,600, about 1.34 times |

With 12-hour writes the total is 13,600, about 2.1 times. The other number in the sum changed too. Learn lists 1,200 normalised TPM per PTU for gpt-5.5, but 600 for gpt-6-astra and 3,000 for gpt-6-sol.

The jump from 55% to 85% comes from both changes together. So work out the size again from the start. Do not just scale the old number.

To prove it:

- For every call, log `cached_tokens`, `cache_write_tokens`, reasoning tokens and prompt length. (Learn documents `cache_write_tokens` for Standard on GPT-5.6 and later, so check whether your PTU responses include it.)
- Work out normalised TPM again for each minute, and compare it with **Provisioned-managed Utilization V2**. Stop using the **Active Tokens** metric (total minus cached) to measure capacity.

**2. Production architectural fix**

1. **Protect the peak now.** Turn on spillover to a Standard deployment of the same model in the same resource. Then on payroll day, extra traffic costs pay-as-you-go rates and does not get 429 errors.
2. **Stop paying for cache writes that nobody reads.** GPT-6 supports prompt cache breakpoints (markers for where the cached part ends) on provisioned (PTU-M) deployments. In the Standard behaviour that Learn documents, the default `implicit` mode also places a breakpoint on the latest message. So each request can write its new end part to the cache. Change to `explicit` mode and put one breakpoint after the stable payroll rules and tenant policy block.
3. **Choose the TTL (how long the cache lives) with simple maths.** A 30-minute write costs 0.25 more than plain input, and each later read saves 0.9. So it pays for itself after one reuse. A 12-hour write costs 1.5 extra and needs two reuses. Use `12h` only for prefixes (start parts) that are used again across the gap between payroll runs.
4. **Keep requests short-context.** Long-context weights are double. Cut retrieved payslip history to stay below the limit that the pricing page lists for the model.
5. **Size again from the measured mix.** Use Learn's formula (Σ tokens per category × weight ÷ normalised TPM per PTU). Then confirm with the capacity calculator and a benchmark run of at least 10 minutes on recorded payroll traffic. Round up to the model's minimum and scale step.
6. **Get capacity before you buy.** Quota does not guarantee capacity. Scale the deployment first, then buy or change the reservation.
7. **Add a guardrail.** Alert on the Max utilisation per minute. Work out normalised TPM again in CI when the model or prompt layout changes.

```python
# Our own sizing helper; weights from Learn's GPT-6 Sol table
W = {"in": 1.0, "cached": 0.1, "write30": 1.25, "write12h": 2.5, "out": 5.0}
def ptus(tpm_by_type: dict, ntpm_per_ptu: int, minimum=15, step=5) -> int:
    ntpm = sum(tpm_by_type[k] * W[k] for k in tpm_by_type)  # count each token once
    raw = ntpm / ntpm_per_ptu
    return max(minimum, step * -(-int(raw) // step))
```

**3. Key trade-offs**

- **Explicit breakpoints** reduce cache write load, but the prompt layout must now stay fixed. If someone edits the template above the breakpoint, reads silently turn into writes.
- **12-hour TTL** suits reuse every month or week. If it is written once and read once, it costs more than no caching at all.
- **Staying on gpt-5.5** keeps free cache reads on PTU, but it only delays the new plan. Check its retirement date.
- **Spillover** is a safety net. It does not replace correct sizing.

#### Follow-up question and quick answer

> **Follow-up:** Should the team just pick gpt-6-sol, since its 3,000 normalised TPM per PTU is higher than gpt-5.5's 1,200?
>
> **Quick answer:** Only if it passes the payroll evaluation set. A bigger budget per PTU means nothing if the model needs longer prompts or more retries. Choose on quality first. Then size with the formula and a benchmark.

> 🔗 **Go deeper:** [Prompt caching: the discount for being consistent](#llmops-finops/h-prompt-caching-the-discount-for-being-consistent) · [PTU vs pay-as-you-go, honestly](#llmops-finops/h-ptu-vs-pay-as-you-go-honestly) · [Part 5: Provisioned vs pay-as-you-go, the break-even](#azure-tokens-cost/h-part-5-provisioned-vs-pay-as-you-go-the-break-even)

### Q312. Early spillover below 70 percent utilisation

> **Scenario.** A car rental group turns on spillover from its PTU deployment to a Standard deployment. The month-end report shows 30% of tokens billed at Standard prices, but PTU use never went above 70%. Which spillover triggers send traffic out early? How do you prove it from response headers and metrics?

> **The idea:** Spillover reacts to single failed requests, not to average use. Short bursts and unsupported requests can send traffic to Standard early.

#### Architectural answer

**1. Root cause / core challenge**

The 70% is an average. Spillover reacts to single responses that are not 200 (not successful). Learn lists three triggers:

- **429**, when the PTUs are full.
- **400 for long-context requests** that the provisioned deployment cannot serve. For example, `gpt-4.1` and `gpt-5.4` PTU deployments do not support prompts over 128K tokens and send them to spillover.
- **500 or 503** server errors.

Three things can send traffic out, even when the monthly figure is below 70%:

1. **Admission uses an estimate.** For each request, the service estimates the cost as prompt tokens minus cached tokens, plus `max_tokens`. If you do not set `max_tokens`, the service picks a value. It corrects the number when the request finishes, but by then the 429 is already sent. Take an illustrative rental-agreement summary with a limit of 8,000 tokens that returns 400. At the start it reserves 20 times its real output.
2. **Bursts inside one minute.** The leaky bucket (a counter that fills with use and empties over time) returns 429 as soon as utilisation reaches 100%. Monday-morning car pick-ups and 09:00 batch jobs can fill it for some seconds while the hourly average looks calm.
3. **Counting by tokens is not the same as counting by requests.** The requests that spill are the biggest ones. These are long contracts that cause the 400 and large estimates that cause the 429. If 8% of requests spill (illustrative), they can still carry 30% of tokens.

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

- **Headers.** Every spilled response carries `x-ms-spillover-from-deployment` and `x-ms-spillover-error`. The second holds the PTU's status code (429, 400, 500 or 503), even when the Standard deployment also fails. Log both, with `x-ms-deployment-name` and the `usage` block. Group spilled tokens by error code.
- **Metrics.** Split **Azure OpenAI Requests** by `ModelDeploymentName`, `StatusCode` and `IsSpillover`. Spilled requests appear on the Standard deployment with `IsSpillover = True`, not as 429s on the PTU.
- **Utilisation.** Chart **Provisioned-managed Utilization V2** for each minute with **Max**, not Average. The minutes at 100% should match the bursts of spillover.
- **Tokens.** Token metrics have no `IsSpillover` dimension. Use the Standard deployment only for spillover, so that all its tokens are spilled tokens.

**2. Production architectural fix**

1. **Set `max_tokens` correctly for each route**, to the p99 of real output plus some spare room. Learn says this lets the most requests run at once. Remember that on reasoning models the limit also covers reasoning tokens.
2. **Route long context on purpose.** Send prompts above the PTU limit straight to Standard, or to a model whose PTU supports them. Then they never make a failed trip through the PTU.
3. **Smooth the bursts.** Put the batch jobs behind a queue that empties at a set rate, and spread out their start times. Let the batch path wait for `retry-after-ms` and stay on PTU. Only the path where a person is waiting should spill.
4. **Use per-request spillover for that split.** Remove `spilloverDeploymentName` from the deployment and send the `x-ms-spillover-deployment` header only on calls where a person is waiting. Learn notes that the deployment property wins if both are set.
5. **Size again from the right number.** Size to the p95 of the per-minute Max during busy business hours, not the monthly average.
6. **Add guardrails.** Alert when the share of spilled tokens goes over a budget, split by `x-ms-spillover-error`.

**3. Key trade-offs**

- **Lower `max_tokens`** lets more requests run at once. But a few long answers will end with "length". Add a second route for those.
- **Making batch jobs wait** saves Standard cost but delays them. That is fine for night jobs, not for a car pick-up desk.
- **More PTUs** reduce spillover, but you pay for them every hour. If spillover stays under about the PTU versus pay-as-you-go break-even, keep it.
- **Per-request spillover** gives control, but every client or the gateway must make the routing decision.

#### Follow-up question and quick answer

> **Follow-up:** Does Learn say that spilled requests also add latency?
>
> **Quick answer:** Yes. The service tries the provisioned deployment first and only then sends on the extra, which "might incur additional latency". So spilled calls are both more expensive and slower. Track their p95 separately.

> 🔗 **Go deeper:** [APIM backend pools, circuit breakers and PTU spillover](#rag-multimodal-latency/h-apim-backend-pools-circuit-breakers-and-ptu-spillover) · [PTU vs pay-as-you-go, honestly](#llmops-finops/h-ptu-vs-pay-as-you-go-honestly) · [7. APIM: token metrics with dimensions you can act on](#llmops-telemetry/h-7-apim-token-metrics-with-dimensions-you-can-act-on)

### Q313. GPT-6 launch blocked by quota tiers

> **Scenario.** A game company launches a GPT-6 feature in three regions. On launch morning, one subscription cannot create the deployment at all. The other two use up their regional TPM (tokens per minute) quota by 09:00. How do quota, subscription quota tiers and region choice affect each other? What should the launch checklist have included?

> **The idea:** A model being available doesn't mean you can use it. Your quota tier, your quota and the region must each allow it.

#### Architectural answer

**1. Root cause / core challenge**

A launch must pass three separate gates. The team thought that "the model is GA" (generally available) meant all three were passed.

1. **Quota tier.** (Quota is the usage limit you are given.) Learn now puts each subscription in one of seven quota tiers: Free (Tier 0) and Tiers 1 to 6. The tier depends on usage, payment history, the Azure offer and your relationship with Microsoft (EA and MCA-E get higher tiers). The Tier 0 table lists no GPT-6 quota, and Tier 0 subscriptions cannot ask for increases.

Learn's model page also says that some tiers need a quota request before GPT-6 can be deployed. Tiers 5 and 6 have quota by default. The subscription that "cannot create the deployment at all" is most likely in one of those tiers. It may be a test (sandbox) or credit-based offer.

2. **Deployment type.** In the tier tables, GPT-6 quota appears only for Global Standard and Data Zone Standard. A team that tried regional Standard in a chosen region would find nothing to give it. Check the region availability page for each type before you choose regions.
3. **TPM quota.** Quota is set per subscription, per region, per model and per deployment type. Defaults grow with the tier. For gpt-6-sol on Global Standard, Tier 1 gives 250,000 TPM and 250 RPM (requests per minute), and Tier 6 gives 15,000,000 TPM. Automatic upgrades follow your use over time. So a jump on launch day does not earn a higher tier by 09:00. Learn also describes pooling at subscription level: Global Standard deployments of one model share one pool across all regions. It started with some models and is coming to all. So three regions may share one pool and not add up.

To prove it:

- `GET …/providers/Microsoft.CognitiveServices/quotaTiers` returns `currentTierName` for each subscription.
- The Usages API shows `currentValue` against `limit` for each quota line, for example `OpenAI.GlobalStandard.<model>`.
- Read the body of the 429. "Rate limit is exceeded" means quota. If `x-ratelimit-limit-tokens` is lower than the deployment's TPM, it is a temporary change in the shared pool, not quota.

**2. Production architectural fix**

1. **Make it stable today.** Put the two working subscriptions behind an APIM backend pool. Queue the calls that are not critical. Turn on the feature flag for one group of users at a time.
2. **Ask for quota now**, through the Foundry **Quota** page or the request form, for the deployment types you will really use. Learn says approval can take days, and customers who actively use their quota get priority. It adds quota without changing the tier.
3. **Move to enterprise subscriptions.** Move production off credit or sandbox offers and onto the subscriptions covered by the EA or MCA-E.
4. **Buy a base level.** Global Provisioned carries the launch base load, with spillover to Global Standard. PTU quota is also per subscription, region and deployment type, and it does not guarantee capacity. Create the deployment days ahead, check the Model Capacities API, then buy the reservation.
5. **Use the launch checklist below as a gate.**

| Checklist item | Evidence |
| --- | --- |
| Tier of each subscription | `quotaTiers` output |
| Model and deployment type available in each region | Region availability page and Model Capacities API |
| Spare TPM and RPM of at least the forecast peak times the burst factor | Usages API |
| Quota requests approved | Request IDs |
| PTU deployed before reservation | Deployment state |
| Load test with the shape of the peak | 429 rate, `x-ratelimit-*` headers |
| Fallback route and kill switch (off button) | Gateway config, feature flag |

```bash
# Shape only: check the API versions in the current docs
az rest --method get --url "https://management.azure.com/subscriptions/$SUB/providers/Microsoft.CognitiveServices/quotaTiers?api-version=2025-10-01-preview"
az rest --method get --url "https://management.azure.com/subscriptions/$SUB/providers/Microsoft.CognitiveServices/locations/$LOC/usages?api-version=2024-10-01"
```

**3. Key trade-offs**

- **Global Standard** gives the largest quota and the earliest models, but data may be processed in any region. Data Zone keeps it in the zone but has lower defaults.
- **A PTU base** buys predictable speed at launch. You pay for it every hour, including the quiet hours after the launch.
- **Several subscriptions** give more quota, but also more identity, policy and cost reporting work. Putting everything in one raises the tier, but one problem then affects more.
- **Turning off auto-upgrade** (`NoAutoUpgrade`) suits only teams that use quota as a cost limit, which Learn calls poor practice.

#### Follow-up question and quick answer

> **Follow-up:** Why not create ten more Azure OpenAI resources in the same region to get more TPM?
>
> **Quick answer:** Quota belongs to the subscription, per region, model and deployment type, not to the resource. Ten resources share the same pool, and you can create up to 30 per region. More throughput needs more quota, more subscriptions, PTU, or more regions or data zones.

> 🔗 **Go deeper:** [Retry and quota metrics](#llmops-finops/h-retry-and-quota-metrics) · [429s, Retry-After and backoff with jitter](#rag-multimodal-latency/h-429s-retry-after-and-backoff-with-jitter) · [Part 3: Every deployment and pricing option](#azure-tokens-cost/h-part-3-every-deployment-and-pricing-option)

### Q314. Throttled at 40 percent of TPM

> **Scenario.** A delivery company's late parcel summary tool gets 429 errors when it really uses only 40% of the deployment's TPM. Every request sets the output limit to 16,000 tokens, though replies average 300. Why is it limited far below real use? How do you fix it without cutting off the rare long answer?

> **The idea:** Some limits count what you **ask** for, not what you use. A very large output limit can reserve far more than a typical reply needs.

#### Architectural answer

**1. Root cause / core challenge**

The idea is right for one deployment type and wrong for the other. So first find out which limit is being hit.

- **On a provisioned deployment, the 16,000 limit is the cause.** Learn's PTU admission estimate is prompt tokens minus cached tokens, plus `max_tokens`. With an illustrative prompt of 1,500 tokens, each call is counted at the start as about 17,500 tokens, but really uses about 1,800. The number is corrected after the call. But calls that arrive at the same time see a bucket full of reserved tokens. So 429s start when real use is still very low.
- **On Standard, Learn now says the opposite.** The quota guide (both new and classic versions) states that rate limits use the real input and generated tokens. It says: "Setting a higher output-token limit doesn't reserve that number of tokens against the TPM limit." Older versions of the guidance counted `max_tokens`, and many teams still believe it. APIM's `llm-token-limit` also counts real use.

On Standard, the likely cause is **RPM** (requests per minute). RPM is set in proportion to TPM. The tier tables show 1 RPM per 1,000 TPM for current models such as gpt-5.5 and the GPT-6 family.

Older chat models get 6. At 1 per 1,000, if a request averages under 1,000 tokens, you hit RPM before TPM. Take an illustrative exception record of 100 tokens and a reply of 300 tokens, so each call is about 400 tokens.

A 100,000 TPM deployment allows 100 RPM, and 100 × 400 = 40,000 tokens: exactly 40%. RPM is also checked over windows of 1 to 10 seconds. So bursts of courier scans hit it even sooner.

To prove it:

- Check the deployment's SKU (type).
- On each 429, log `x-ratelimit-remaining-requests` and `x-ratelimit-remaining-tokens`, and the message text. Requests at 0 with tokens still left means RPM.
- Compare `x-ratelimit-limit-tokens` with the TPM you set. A lower value means a temporary change in the shared pool.
- Learn notes that rejected calls (400 errors) might still count towards the limit, without showing in billed token metrics.

**2. Production architectural fix**

1. **Set the limit from data:** the p99 of reasoning plus visible tokens with some spare room, for example 1,200 (illustrative). On PTU this alone lets more calls run at once again. On reasoning models the limit also covers thinking, so do not set it to the 300 visible tokens.
2. **Catch the rare long answer. Do not pay for it in advance.** You may get `status: "incomplete"` with reason `max_output_tokens` (Responses) or `finish_reason: "length"` (Chat Completions). Then send it once more on a long-answer route with a large limit. Either set `x-ms-spillover-deployment` on that retry or call a separate Standard deployment. Never send out the partial text.
3. **Sort calls in advance where you can.** An exception with 40 scan events or a customs dispute goes straight to the long route.
4. **For RPM, make each request bigger.** Put 10 to 20 exceptions in one call with structured output, which raises tokens per request above the 1,000 break-even point. Put a queue in front, so courier bursts are processed at a steady rate.
5. **Then move quota around.** Raising TPM raises RPM in the same proportion. Move TPM from idle deployments or ask for more.
6. **Add guardrails.** Alert on the incomplete rate, the retry rate and how much RPM is left, read from the headers.

```python
# Shape only: Responses API, check names in the current reference
r = client.responses.create(model="exceptions-ptu", input=batch,
        max_output_tokens=1200, reasoning={"effort": "low"})
if r.status == "incomplete" and r.incomplete_details.reason == "max_output_tokens":
    r = client.responses.create(model="exceptions-std-long", input=batch,
        max_output_tokens=16000, reasoning={"effort": "low"})
```

**3. Key trade-offs**

- **A tight limit** lets more calls run at once, but you pay the first attempt twice for the long ones. If under 1% of answers are long (illustrative), that is cheap.
- **Batching** fixes RPM and cuts the overhead per call. In return, one bad record can make a whole batch fail, and each item takes longer.
- **A separate long route** costs pay-as-you-go rates and one more deployment to run. But it keeps the 16,000-token path out of the busy pool.
- **Raising TPM** only to get more RPM is allowed on Standard, but it uses quota you may need for launches.

#### Follow-up question and quick answer

> **Follow-up:** Could the summaries just stream, so the limit does not matter?
>
> **Quick answer:** Streaming changes when the data arrives, not how admission counts it. PTU still estimates with `max_tokens`, and APIM estimates streamed tokens too. Fix the limit and the request shape first.

> 🔗 **Go deeper:** [Token budgets: a spending limit for every request and every run](#llmops-finops/h-token-budgets-a-spending-limit-for-every-request-and-every-run) · [Reasoning tokens: the invisible meter](#azure-tokens-cost/h-reasoning-tokens-the-invisible-meter) · [Q302. Reasoning tokens consume the summary cap](#sa-m07/h-q302-reasoning-tokens-consume-the-summary-cap)

### Q315. Retry-After keeps the PTU backend tripped

> **Scenario.** A retail bank's APIM AI gateway puts a PTU deployment in the top priority group, with Standard behind it. Its circuit breaker obeys `Retry-After` on 429 errors. After a 90-second burst, the PTU backend stays out of use for hours and Standard takes all traffic. What happened? How do you set the breaker rules?

> **The idea:** A "too busy" reply isn't an outage. If a breaker treats it as one for too long, traffic stays away from healthy capacity.

#### Architectural answer

**1. Root cause / core challenge**

The circuit breaker (a switch that stops calls to a failing backend) treated a "full" signal as an outage. Then nothing let the backend back in. Learn's backends page explains how it works:

- **Priority pools move to the next group only when every backend in the higher group has a tripped (open) breaker.** So a tripped PTU means Standard takes everything.
- **`acceptRetryAfter: true`** makes the breaker wait for the `Retry-After` value instead of `tripDuration`. Learn warns that Azure OpenAI 429s can carry a large `Retry-After`, "for example, 1 day". A PTU 429 carries `retry-after-ms` and `retry-after`, set to when capacity becomes free. Log the real values. Do not assume them.
- **The portal defaults are long.** In Learn's example, both the failure interval and the trip time default to one hour. A burst of 429s trips the breaker, and an hour passes before any test call.
- **There is one rule per backend, and instances do not share it.** 429s and 5xx errors share one count, interval and trip time. Each gateway instance trips on its own, because instances do not sync with each other.
- **The rush on reset.** When an instance resets, the whole load and the waiting retries hit the PTU at once. Utilisation reaches 100%, 429s come back at once, and the breaker trips for another hour. When this repeats across instances, it becomes "hours".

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

To prove it, query `ApiManagementGatewayLogs` and count by one-minute slot, `BackendId`, `BackendResponseCode` and `Region`. Add `BackendResponseHeaders` if you log `retry-after`. Then put the PTU's **Provisioned-managed Utilization V2** on the same chart. It stays near zero while Standard tokens go up.

**2. Production architectural fix**

1. **Today:** shorten `tripDuration` on the PTU backend to seconds and deploy the backend again. Do not wait for the timer.
2. **Handle 429s below the gateway.** Turn on Foundry spillover from the PTU deployment to a Standard deployment in the same resource. Each extra request moves on its own, with no trip state. So the PTU never leaves the rotation because of a short capacity spike.
3. **Make the PTU breaker trip only on real faults.** Use 5xx errors only, a short interval and a short trip time. Set `acceptRetryAfter: false`, so one unusual header cannot take it out of service.
4. **Keep `acceptRetryAfter: true` on the Standard backend**, where a long value really means "not available". Add a regional Standard or Data Zone backend in priority 3, so the pool never becomes empty.
5. **Avoid the rush:** let only one layer of the client retry, with jitter (random delays). Keep spillover, so a reset PTU passes on its extra load request by request.
6. **Add guardrails:** alert when the PTU's share of requests falls below its normal level for five minutes. Test a burst on purpose (chaos test) in pre-production.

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

- **Ignoring `Retry-After` on the PTU** means you may send test calls to a full deployment. Spillover makes such a call harmless.
- **Short trips** mean faster recovery. But on a sick backend you get more failed test calls. Make the trip longer for 5xx errors than for capacity signals.
- **Spillover** works only inside one resource and region pair. The APIM pool is still the layer that works across regions.
- **Gateway instances do not share breaker state,** so they recover at different times. That spreads out the rush, but it is harder to understand what each instance does.

#### Follow-up question and quick answer

> **Follow-up:** Why not remove the breaker and use the `retry` policy to fall back on 429?
>
> **Quick answer:** A retry policy that changes backend on 429 works, and it has no trip state to get stuck. But every request pays for the failed first attempt, and a sick PTU that returns 5xx keeps receiving traffic. Use spillover for capacity, the breaker for faults, and only one layer that retries, as in [Q236](#sa-m05/h-q236-circuit-breaker-for-a-slow-odds-validator).

> 🔗 **Go deeper:** [7. Bicep: a backend pool with circuit breakers, priority and weight](#rag-multimodal-latency/h-7-bicep-a-backend-pool-with-circuit-breakers-priority-and-weight) · [2. Bicep: circuit breaker that honours Retry-After, and the Redis cache](#llmops-finops/h-2-bicep-circuit-breaker-that-honours-retry-after-and-the-redis-cache) · [Pattern: Circuit Breaker](#dp-resilience/h-pattern-circuit-breaker)

### Q316. Slow region never trips the pool's breaker

> **Scenario.** An airline's gateway pool has three regional PTU deployments as priority one and two Standard deployments as priority two. One region slows to 20 second replies but returns no errors. p95 doubles and nothing fails over. Why does the pool keep sending traffic there? How do you redesign health checks and routing?

> **The idea:** A breaker sees failures, not slowness. A very slow success still counts as success, so health checks must include time.

#### Architectural answer

**1. Root cause / core challenge**

The pool can only see failures, and a successful answer after 20 seconds is not a failure. Learn lists three routing modes for an API Management backend pool: round-robin, weighted and priority-based. Learn says lower priority groups are used only when all backends in the higher groups are not available because their circuit breaker rules have tripped.

A breaker rule counts responses that match its `statusCodeRanges` or `errorReasons` within an `interval`. A slow 200 matches neither. So, as far as the gateway knows, the slow region is healthy.

It keeps its third of priority-one traffic, and the Standard group never gets a request.

Two defaults make it worse:

- **The timeout waits five minutes.** By default, `forward-request` waits 300 seconds for response headers, so a 20-second answer never times out.
- **Streams pass any header timeout.** With `stream` set to true, headers arrive as soon as the stream opens. A region that creates tokens slowly passes any header timeout. The timeout guards the time to the first byte, not the time to the last token.

Learn documents no routing based on latency and no health check for pool members. The Architecture Center adds that many AI services have no special health address, and that test calls use model capacity. It is the same lesson as [Q236](#sa-m05/h-q236-circuit-breaker-for-a-slow-odds-validator): a slow dependency is worse than a dead one.

To prove it, query `ApiManagementGatewayLogs` and work out the p95 of `BackendTime` for each `BackendUrl`. You should see one region at about 20 s, all with `BackendResponseCode` 200, and no breaker trips. For streamed calls, use client telemetry to chart the time to the first token and the gap between tokens, split by the region that served each call.

**2. Production architectural fix**

1. **Take the region out now.** Remove the slow backend from the pool's `services` list through your IaC (infrastructure as code) pipeline. Keep the backend entity, so you can bring it back with one change. First check that the two other PTU regions can carry the load. When they are full they return 429s. Then the breaker (with `acceptRetryAfter`) sends traffic to Standard, as designed.
2. **Turn slowness into a failure for calls that do not stream.** Set `timeout` or `timeout-ms` below the route's latency target (SLO) and put the call inside `retry`. Then a timed-out request is sent again to another pool member. Learn does not say whether a gateway timeout counts towards the breaker's failure rule. Test it against a fake backend that waits, before you rely on it.
3. **Add a latency signal outside the request path.** An Azure Monitor alert on the p95 of `BackendTime` per backend starts a Function. The Function removes the backend from the pool and adds it back after N minutes of healthy traffic. Keep a small weighted share of real traffic on a recovering region as the test (canary), instead of fake calls that use up PTU.
4. **Limit streams in the client or BFF (backend for your frontend).** Stop and retry somewhere else if no token arrives within, say, 5 s. Do the same if the gap between tokens is more than a few seconds (both illustrative). Do this only before any text reaches the user.
5. **Size for N−1.** Two PTU regions plus Standard must carry peak load. If not, removing one region only moves the problem.
6. **Add guardrails.** Alert on a latency target per region. Every three months, run a practice day that adds delay through a fake backend.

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
| Short header timeout plus retry | A slow call becomes a fast retry somewhere else | A truly long answer gets cut off and paid for twice. Set the timeout per route |
| Automatic removal from outside | Reacts to latency, which the pool cannot see | More moving parts, and it reacts in minutes, not seconds |
| Token timeouts in the client | The only protection that works for streams | Logic in every client, unless a BFF does it |

#### Follow-up question and quick answer

> **Follow-up:** Why not put Azure Front Door in front of the three regions and use its latency-based routing?
>
> **Quick answer:** Front Door's health checks and latency routing judge the network path and a test URL, not the time the model takes. A region that answers checks quickly but creates text slowly still looks healthy. Latency for model calls must be measured from the calls themselves.

> 🔗 **Go deeper:** [APIM backend pools, circuit breakers and PTU spillover](#rag-multimodal-latency/h-apim-backend-pools-circuit-breakers-and-ptu-spillover) · [7. Bicep: a backend pool with circuit breakers, priority and weight](#rag-multimodal-latency/h-7-bicep-a-backend-pool-with-circuit-breakers-priority-and-weight) · [Latency anatomy: where the 15 seconds go](#rag-multimodal-latency/h-latency-anatomy-where-the-15-seconds-go)

### Q317. Streamed calls exhaust per-tenant token quotas early

> **Scenario.** A B2B software company limits 300 customers (tenants) with an `llm-token-limit` policy for each. Tenants who stream replies are limited sooner than their real use suggests. Several get 403 errors two weeks before month end. Why do streamed calls count differently, what do 429 and 403 each mean, and how do you design fair limits?

> **The idea:** With streaming, the gateway **estimates** tokens instead of reading the real count. Limits built on estimates can cut tenants off early.

#### Architectural answer

**1. Root cause / core challenge**

For streamed calls, the gateway counts tokens by estimate, not by measurement. Learn's `llm-token-limit` reference is clear on four points:

- **Streamed calls are estimated.** With `stream: true`, prompt tokens are always estimated, whatever `estimate-prompt-tokens` says. Completion (answer) tokens are estimated too. Calls that do not stream are counted from the `usage` section of the model's response.
- **Images are counted too high.** When streaming, each image is counted as up to 1,200 tokens.
- **The two status codes mean different things.** A 429 means the tenant went over `tokens-per-minute`. It passes quickly, so wait and retry after `Retry-After`. A 403 means `token-quota` is used up for the `token-quota-period`. That period is a fixed window that starts from the UTC time cut down to the unit. With `Monthly`, the tenant stays blocked until midnight UTC on the 1st.
- **Counters are shared.** There is one counter for each `counter-key` value, across every scope where the policy is set up. If both product scope and API scope use just the tenant ID as the key, check that a call is not counted twice. Learn recommends a different key for each scope.

Learn does not say in which direction the streaming estimate is wrong. The symptom shows that it counts too high for these tenants. Reasoning models make the gap harder to guess, because completion usage then includes hidden reasoning tokens.

To prove it, log the value from the policy's `tokens-consumed-variable-name` for every call. Then compare it with the tokens the model reports in `ApiManagementGatewayLlmLog`, grouped by tenant and by streamed or not streamed. Learn notes that streamed responses may have no usage data unless the client asks for it (`include_usage`), and that broken streams log wrong counts.

**2. Production architectural fix**

1. **Unblock the tenants today.** `token-quota` accepts policy expressions. So raise the monthly limit for the affected tenants from a named value, and tell them why.
2. **Keep the limit and the billing separate.** Treat the gateway quota as a backstop (last protection). Set it to the tenant's paid amount plus some spare, for example 120% (illustrative). Count paid use and invoices from the usage that the model reports in `ApiManagementGatewayLlmLog`. Require streaming clients to ask for usage.

Do not use tenant ID as a dimension (label) on `llm-emit-token-metric`. Learn limits each dimension to 100 different values and silently drops the rest. With 300 tenants, you lose data.

3. **Use a trusted identity as the key.** Take the tenant from a checked token claim, never from a header the caller can set. Add the scope to the start of the key (`tpm-`, `month-`).
4. **Set up price tiers correctly.** `tokens-per-minute` does not accept policy expressions. So make each tier a separate policy instance in a `choose` block, or a separate product. In v2 tiers, keep the same `tokens-per-minute` value for one key everywhere it appears.
5. **Tell tenants how much they have left.** Return `remaining-tokens-header-name`, `remaining-quota-tokens-header-name` and `tokens-consumed-header-name`. Publish the rules: on a 429, wait and retry. On a 403, stop, show "quota exhausted" and do not retry. Alert tenants at 80% from your own count, not from the gateway's estimate, which Learn says can be too high.
6. **Plan for several regions.** Counters are not added together across regional gateways. So divide each limit by the number of regions, or accept that the limit is loose.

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

- **Backstop quota plus your own count of paid use.** Billing becomes fair and blocking becomes rare. But one out-of-control tenant can go over by the spare amount before the gateway stops it.
- **Forcing no streaming for metered tenants.** Counts become exact, but users lose the fast feel of streaming. Rarely worth it.
- **Estimation on (`estimate-prompt-tokens="true"`).** Calls that would go over the limit are rejected before they reach the model, at some gateway CPU cost. It is still an estimate.
- **A product and key per tenant.** Clean separation, but 300 subscriptions to run. Tiers in policy scale better.

#### Follow-up question and quick answer

> **Follow-up:** A tenant disagrees with their invoice. They say your gateway headers showed more quota left than your bill shows. Who is right?
>
> **Quick answer:** The tenant may be right about the headers, but not about the bill. Learn says the remaining-quota value is an estimate that can be too high. Invoices must come from the usage the model reports in the LLM logs. Check it every month and give the tenant a list for each request.

> 🔗 **Go deeper:** [Token limits per tenant](#rag-multimodal-latency/h-token-limits-per-tenant) · [Chargeback per tenant or team](#azure-tokens-cost/h-chargeback-per-tenant-or-team) · [5. KQL: tokens by tenant, anomalies and cost per resolved ticket](#llmops-finops/h-5-kql-tokens-by-tenant-anomalies-and-cost-per-resolved-ticket)

### Q318. Stored responses break round-robin follow-up turns

> **Scenario.** An online learning platform shares its Responses API tutor traffic in turn (round-robin) across four regional Foundry resources. About a quarter of follow-up turns now fail with "response not found", and others silently lose context. What is the root cause? Do you keep users on one region, keep state in the client or give each chat a home region?

> **The idea:** A stored response lives in one resource. If the next turn goes elsewhere, its ID means nothing there.

#### Architectural answer

**1. Root cause / core challenge**

The conversation state lives in one resource, but the router treats all four resources as equal. Learn's data-privacy page says data stored for the Responses API is kept in the Foundry resource, within the resource's geography. A response ID points into that resource's store. When the follow-up's `previous_response_id` reaches another resource, nothing is found.

The 25% figure is itself a clue. Plain round-robin over four resources would send a follow-up back to the same resource only one time in four, so about three in four would fail. Only a quarter fail, so routing already keeps users on the same resource part of the time.

For example, the gateway's session cookie works for browsers, but the mobile app or a server-side caller drops it. Or a `retry` policy sends failed calls again to the next pool member.

The silent losses usually come from an error handler that means well. On "not found", it tries the turn again without `previous_response_id`. The call succeeds, and the model answers with no history.

To prove it:

- Log which backend created each response and which backend served each follow-up. Every failure should show that they differ.
- Call `GET /openai/v1/responses/{id}` for some IDs against all four resources. Each should work on exactly one.
- Search the client code for a retry path that removes `previous_response_id`.

**2. Production architectural fix**

1. **Stop the silent losses.** Treat "not found" as a routing fault, not something to retry quietly. Log it, then rebuild the context on purpose (step 4), so the tutor never answers with no history.
2. **Give each conversation a home region.** On turn one, the BFF picks a resource by load and region. It records conversation → resource in your own store, such as Azure Cosmos DB. Every later turn goes to that resource. The gateway checks the chosen backend against a list of allowed ones and does not load-balance it.
3. **Keep your own transcript.** After every turn, write the visible messages and a running summary to your own store. This becomes the main record for failover, audit and deletion requests. That matters when the learners are children.
4. **Fail over by rebuilding.** If the home resource is unhealthy, choose a new home and start a new chain. Send the summary plus the last few turns as input, and record the move. Learn's Architecture Center advises returning an error such as 429 to a client tied to one instance, instead of silently sending it to an instance with no history. Your rebuild step does that openly.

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
| Session affinity (the pool keeps a user on one member) | No code. API Management sets a session cookie | Every client must keep cookies. Breaks on failover. Affinity is per pool member, not per conversation |
| State held by the client (`store` false, send every item again) | Any resource can serve any turn, and the service stores nothing | You save and send everything again, including encrypted reasoning items. Requests grow each turn ([Q301](#sa-m07/h-q301-persisted-reasoning-quadruples-tutor-input-tokens)). Background mode needs `store` true. Learn does not say whether encrypted reasoning works across resources, so test it |
| Home region per conversation | Keeps chaining and caching on the service side. Failover is visible and planned | A routing table to run. Rebuilt context loses the earlier reasoning |

Choose the home region, with your own transcript. Choose state held by the client if the compliance team rejects the default 30-day retention of stored responses.

#### Follow-up question and quick answer

> **Follow-up:** Would moving to conversation objects in Foundry Agent Service remove the problem?
>
> **Quick answer:** No. A conversation is still created in one resource or project. So it is state in one region, with the same need to route back to it, as [Q304](#sa-m07/h-q304-assistants-threads-to-responses-and-foundry-iq) explains. It changes where the state lives, but the state still lives in one place.

> 🔗 **Go deeper:** [Part 2: Chat Completions vs the Responses API](#azure-api-calls/h-part-2-chat-completions-vs-the-responses-api) · [Short-term memory: window, summary and budget](#rag-memory-security/h-short-term-memory-window-summary-and-budget) · [2. Long-term memory in Cosmos DB](#rag-memory-security/h-2-long-term-memory-in-cosmos-db)

### Q319. Five-minute RTO with a single-region fine-tune

> **Scenario.** A dental chain's booking assistant must recover within five minutes (RTO) from a regional Azure OpenAI outage. But its fine-tuned model (custom trained) is deployed in one region, and its provisioned deployment is regional. How do you design multi-region failover? What reduced mode do you accept when the backup model is not fine-tuned?

> **The idea:** Failover needs the model and capacity to exist somewhere else before the outage. A fine-tuned model in one region has no ready twin.

#### Architectural answer

**1. Root cause / core challenge**

The assistant has two single points of failure (one failure stops everything) behind one gateway. One is the fine-tuned model weights (the trained numbers) served in one region. The other is PTU capacity in one region. A five-minute RTO (recovery time target) leaves no time to create a deployment during the outage.

At that moment you need quota and capacity in the target region while everyone else is failing over too. Learn's cross-region deployment also names the source resource in the request. Learn does not say whether that works while the source region is down, so assume it does not.

Learn adds three traps:

- **Idle standbys get deleted.** A fine-tuned deployment that gets no calls for 15 days is deleted, though the model itself is not. A standby that nobody calls disappears quietly.
- **Idle deployments still cost money.** Each deployed fine-tuned model has an hourly hosting charge, however much traffic it gets.
- **There are few deployment choices.** Fine-tuned Standard runs only in a few regions, depending on the model. The table lists East US 2, North Central US and Sweden Central. Fine-tuned Provisioned Throughput is listed only in North Central US and Sweden Central, for a few models. Global Standard is widely available for the listed models. But Learn warns that custom weights might be stored outside the resource's geography for a time. Developer deployments have no SLA (service promise) and are only for evaluation.

To prove the gap, list the deployments per region with `az cognitiveservices account deployment list`. Then hold a practice day: remove the primary region from the pool and time how long it takes to get back to 95% successful bookings.

**2. Production architectural fix**

1. **Deploy the fine-tuned model in a second region now.** Use the REST or SDK cross-region deployment, because the portal does not support it. Pick Standard in a second supported region, or Data Zone or Global Standard if your data location review allows it.
2. **Keep it warm with real traffic.** Send it a small share of live calls, for example 5% (illustrative). This proves every minute that the deployment works, stops the 15-day deletion and lets you compare quality. The hosting fee is the price of this insurance.
3. **Build the gateway levels.** Priority one is the fine-tuned PTU deployment in region A. Priority two is the fine-tuned Standard deployment in region B. Give each a breaker for 5xx and 429 with `acceptRetryAfter`, and set timeouts as in [Q316](#sa-m07/h-q316-slow-region-never-trips-the-pool-s-breaker). Put the gateway itself in both regions, so it is not the single point of failure.
4. **Define a separate limited route (degraded mode).** Use a base model with a few examples in the prompt (few-shot) and a strict structured output schema. Allow only booking, moving and cancelling appointments. Clinical or billing questions go to staff. The request is different (prompt, schema, maybe parameters). So make this a route that the app chooses when the gateway returns 503, not a lower-priority pool member.
5. **Keep state outside the model service.** Store bookings that are in progress in your own store that covers several regions, so a failover loses no booking (see [Q318](#sa-m07/h-q318-stored-responses-break-round-robin-follow-up-turns)).
6. **Practise every month.** Take out region A, then both fine-tuned levels. Measure the recovery time against the five minutes, and score the limited-mode answers on the golden set.
7. **Watch the base model's retirement date.** A fine-tuned model is tied to its base model version. So plan to train again before that date (check the retirement table).

**3. Key trade-offs**

| Tier | Quality | Cost and risk |
| --- | --- | --- |
| Fine-tune, PTU, region A | Best, with predictable latency | One region only, and few regions offer it |
| Fine-tune, Standard, region B | Same model | Hourly hosting plus tokens, and capacity is not guaranteed |
| Base model with few-shot | Format and tone are less exact, plus more input tokens and latency | Widely available. Acceptable only for the limited tasks |
| Static form or phone line | No AI | Always available, and the last choice |

Accept the limited mode only if it passes an agreed score on the booking golden set, for example 95% correct extraction of booking details (illustrative).

#### Follow-up question and quick answer

> **Follow-up:** Why not deploy the fine-tuned model as Global Standard and skip the second region?
>
> **Quick answer:** Global Standard spreads the processing, but the deployment still lives in a resource in one region. Learn does not promise that it survives an outage of that region. Its weights may also be stored outside your geography, which a patient-data review may reject. Use it as an extra capacity level if data location rules allow, not as the disaster recovery plan.

> 🔗 **Go deeper:** [Part 8: Fine-tuning, every type explained](#azure-models/h-part-8-fine-tuning-every-type-explained) · [5. A behaviour-only fine-tuning example](#rag-vs-long-context/h-5-a-behaviour-only-fine-tuning-example) · [Model routing and cascading](#rag-multimodal-latency/h-model-routing-and-cascading)

## Streaming latency, prompt caching and semantic caching (Q320–Q329)

**Streaming** shows the answer as it is written. **Caching** reuses earlier work: a prompt cache reuses input processing, and a semantic cache reuses answers.

### Q320. APIM and Application Gateway buffer the stream

> **Scenario.** A building society's chat assistant shows words one by one when called directly. Behind API Management and Application Gateway, users see nothing for six seconds, then the whole answer at once. Which steps hold back (buffer) the server-sent events? How do you prove it, and what do you change at each layer?

> **The idea:** Streaming only works if every step passes pieces on at once. One proxy that **buffers** makes the whole answer arrive together.

#### Architectural answer

**1. Root cause / core challenge**

Both proxies (servers in the middle) buffer by default, which means they collect data before passing it on. An answer that arrives "all at once" means one of them held the whole stream.

- **API Management.** `forward-request` has `buffer-response`, which is true by default. It holds chunks until 8 KB has collected or the stream ends. A short chat answer may never reach 8 KB, so it arrives in one burst.

Learn's SSE (server-sent events, a way to stream text) guidance lists other things that buffer. These are `validate-content`, response caching, and logging request or response bodies. That logging is to Azure Monitor, Application Insights or Event Hubs (a global diagnostic setting applies to every API). Any outgoing policy that reads the response body does the same.
- **Application Gateway.** The v2 SKU's response buffer is on by default. So it can collect the backend's response before sending it to the client. Learn's SSE article says to turn it off. The setting covers the whole resource, not one listener, and Learn says you cannot change it in the portal. The WAF does not affect response buffering.

Six seconds is just how long the model takes to create the whole answer.

To prove it, stream the same request at each hop (step on the path) and record the time of every event. A smooth hop spreads the `data:` lines over about six seconds. A buffering hop delivers them all in the last few milliseconds.

Do not use the time in Application Gateway's access log for this. Learn notes that for SSE it records how long the connection stayed open.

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

1. **API Management first.** On the streaming operations, set `buffer-response="false"` on `forward-request`. Learn's example also sets a `timeout` and `fail-on-error-status-code`. Set body logging to zero bytes for this API. Remove `validate-content` and response caching, and do not read `context.Response.Body` in outbound policies. Check that you are not on the Consumption tier, which does not support long-running connections.
2. **Application Gateway next.** Run `az network application-gateway update -n agw-chat -g rg-chat --set globalConfiguration.enableResponseBuffering=false`, which needs API version 2020-01-01 or later. Set the request timeout in the backend settings higher than the longest silent gap. With a reasoning model, the first visible token can come after many seconds of thinking.
3. **Check the backend's headers.** The response should carry `Content-Type: text/event-stream` and `Cache-Control: no-cache`. If a BFF or another hop compresses responses, leave out `text/event-stream`, because compression waits to fill blocks.
4. **Check the side effect.** Response buffering protected backends from slow clients. Every other listener on this gateway loses that protection too. If the gateway also serves large downloads, give streaming its own gateway.
5. **Add guardrails.** Run an automatic test call (synthetic probe) through the public path. Record the time to the first token and the number of events received. Alert when the first event arrives at about the total time, which means something is buffering. Add a CI check that fails any streaming API policy without `buffer-response="false"`.

**3. Key trade-offs**

- **Turning off Application Gateway buffering** gives true streaming. But slow clients now hold backend connections for the whole response, on every listener.
- **Removing body logging** keeps streams flowing, but you no longer capture prompts and answers at the gateway. Use the token data in the LLM logs, and log content in the app instead.
- **Removing `validate-content`** loses the schema check on responses. Check requests instead.
- **WebSockets** avoid HTTP buffering, but they need a relay (a server that passes messages on), because the model API uses SSE. That is more to build than two settings.

#### Follow-up question and quick answer

> **Follow-up:** After the fix, streams work, but answers where the model thinks for a long time before writing get cut off. What now?
>
> **Quick answer:** That is an idle timeout (too long with no data), not buffering. Learn says Application Gateway's backend request timeout must be longer than the idle time between events, and API Management warns about a 4-minute idle limit. Raise the first one and keep events flowing, for example by streaming reasoning summaries or keep-alive events, as in [Q173](#sa-m04/h-q173-silent-idle-timeout-drops-lobby-connections). The `forward-request` timeout covers only response headers, so it is not the cause once the stream is open.

> 🔗 **Go deeper:** [7. Stream through every hop without buffering](#rag-llm-internals/h-7-stream-through-every-hop-without-buffering) · [14:26: the stream that froze](#rag-story/h-14-26-the-stream-that-froze) · [Streaming to the browser](#azure-api-calls/h-streaming-to-the-browser)

### Q321. Mid-stream failures hidden behind HTTP 200

> **Scenario.** A video streaming company's dashboards show 99.98% success for streamed Responses API calls. Yet support gets 400 complaints a day about answers that stop mid-sentence. Why do your HTTP measures miss these failures? What do you measure and alert on instead?

> **The idea:** The status code is sent before the answer is written. A later failure sits inside a "successful" response, so measure completed streams.

#### Architectural answer

**1. Root cause / core challenge**

A streamed call sends its status code before the answer exists. The service sends HTTP 200 and the first event as soon as the model starts writing. So every gateway, load balancer and Application Insights dependency records a success.

Anything that goes wrong later happens inside a response that has already "succeeded". Learn says this directly for the Responses API. If an unrecoverable error occurs in the middle of the stream, "the HTTP response code is 200 (success), but the error event in the stream includes details".

It matches those error types to 500, 429, 403 and 400.

Four kinds of failure all look like 200:

- **An `error` event** after internal retries fail, such as `server_error` or `too_many_requests` with `no_capacity`.
- **A final event that is not `response.completed`.** OpenAI's streaming reference, which the v1 Responses API follows, lists `response.incomplete` and `response.failed`. `incomplete_details.reason` can be `max_output_tokens` or `content_filter`. A reasoning model that uses its whole limit on thinking ends here, as in [Q302](#sa-m07/h-q302-reasoning-tokens-consume-the-summary-cap).
- **A stop by the content filter.** With Chat Completions streaming, a filter hit arrives as `finish_reason: "content_filter"` on a 200. With Asynchronous Filter, this signal can come up to about 1,000 characters after the bad text.
- **A broken connection with no final event at all.** An idle timeout or reset on any hop closes the connection. The client then shows half a sentence as if it were the end.

To prove it, take 1,000 streamed sessions and sort each one by its last event. Then link the 400 complaints to trace IDs. Expect most of them to be in the groups that did not complete. The complaints are the minimum number, because most users who see a cut-off answer just leave.

**2. Production architectural fix**

1. **Label every stream by how it ended.** The client wrapper (shared code around the client) records one outcome per call. It is `completed`, `incomplete:<reason>`, `failed`, `error:<type>`, `transport_closed` (no final event), or `client_cancelled`. Then define the success measure (SLI). It is streams that ended in `response.completed` with some text, divided by streams started.
2. **Record the full shape of the stream.** Record time to first token and the longest gap between pieces of text. Record output tokens, finish reasons (`gen_ai.response.finish_reasons` in the OpenTelemetry GenAI conventions), deployment, region and gateway instance. A long last gap followed by `transport_closed` points to a timeout on some hop.
3. **Alert on the mix of outcomes, not the status code.** Page someone when the rate of not-completed streams goes above normal for a deployment or region. Treat `content_filter` and `max_output_tokens` as settings tickets, not outages.
4. **Recover where you can.** Learn says to "gracefully stop or restart streaming", and that you do not pay for failed streaming responses. Retry `server_error` once, then honestly show "the answer was cut off, retry?". For long answers, `background: true` with `stream: true` lets you continue with `starting_after=<sequence_number>`. But it requires `store=true`, and Learn notes a longer time to the first token.
5. **Fix the connection path.** Make the idle timeouts match across every hop. With Asynchronous Filter, handle the late signal by removing text you already showed.
6. **Guardrail.** Run a test call (canary) every minute that streams a long answer through the full path and checks for `response.completed`.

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

- **Labelling outcomes** is cheap but needs one shared client wrapper. Teams that skip it become invisible again. So enforce it in code review and at the gateway.
- **Retrying a stream** repeats text the user has already seen. Continuing (background mode) avoids that, but forces stored responses and a slower first token.
- **Asynchronous Filter** gives smoother streams, but it can show text that is removed later. For regulated content, keep the default filtering.
- **Test calls** cost tokens every minute. Keep them short, except for one long-answer test.

#### Follow-up question and quick answer

> **Follow-up:** Can the gateway catch this, so that not every client has to?
>
> **Quick answer:** Only partly. A gateway that streams without buffering never sees the final event in a policy. So it can log bytes and time, but not the outcome. Only the client, or a small streaming proxy that you own, sees the last event. So the success measure belongs there.

> 🔗 **Go deeper:** [Latency anatomy: TTFT, TPOT and token burn](#llmops-telemetry/h-latency-anatomy-ttft-tpot-and-token-burn) · [2. Python: a streamed model call with TTFT, TPOT and GenAI attributes](#llmops-telemetry/h-2-python-a-streamed-model-call-with-ttft-tpot-and-genai-attributes) · [Q14. How does streaming work, and what goes wrong with it in production?](#rag-interview-tier1/h-q14-how-does-streaming-work-and-what-goes-wrong-with-it-in-production)

### Q322. Drive-through voice latency on a reasoning model

> **Scenario.** A fast food chain's drive-through voice assistant moves to gpt-5.6-terra. Time to first word rises from 400 ms to 3.5 s, over its one-second limit. Do you reduce reasoning effort, use a smaller model, route by intent or play a filler phrase? What does each cost in answer quality?

> **The idea:** A reasoning model thinks before the first word. For voice, that wait is what the customer hears, so set effort to suit each request.

#### Architectural answer

**1. Root cause / core challenge**

The model now thinks before it speaks. gpt-5.6-terra is a reasoning model. Learn's support table says that if you do not send `reasoning_effort` on a gpt-5.6 model, "the model still reasons". Reasoning tokens are created before the first visible token.

So time to first token now includes the thinking time. The old 400 ms came from a model that started writing at once. Two smaller effects add to it:

- GPT-5.6 models set `reasoning.context` to `all_turns` by default. So reasoning from earlier turns is fed back in, and prefill (the model reading the input) grows over a long order.
- Text-to-speech cannot start until the first words arrive, so the delay is heard as silence.

To prove it, log `output_tokens_details.reasoning_tokens` and time to first token for each turn. Then replay 500 recorded orders with `reasoning.effort` set to `none`, and compare with the current default. If time to first token follows reasoning tokens, and `none` brings it back near the old number, you have found the gap.

**2. Production architectural fix**

First build the time budget. One second has to cover detecting the end of speech, turning speech into text, the model's time to first token, and the first audio from text-to-speech. Measure each step. The model's share might be 400–500 ms (illustrative).

1. **Reduce the harm today with `none`.** Learn recommends `none` for "latency-critical work … such as voice", and gpt-5.6-terra accepts it. `minimal` is not an option: Learn says it does not work on gpt-5.1 or later. Send `reasoning.context: "current_turn"` too.
2. **Route by intent (what the customer wants), the lasting fix.** Most turns are simple ("add a large fries", "no ice"). Send those to `none`, or to a smaller non-reasoning deployment if evaluation shows it is just as accurate. Send the rare hard turns to `low` effort, such as rebuilding a combo meal, a question about allergens or a complaint. Use a cheap router: first rules based on the menu's word patterns, then a very small classifier. Never use a reasoning model as the router.
3. **Cover the hard turns honestly.** When the router picks the slow path, play a short recorded phrase ("Let me check that for you") from local audio. Learn also suggests asking the model in the prompt to say a short opening line before it thinks more deeply. Then the first sentence arrives early.
4. **Think about the speech-native path.** The Realtime API's `gpt-realtime` family is built for "speech in, speech out" with WebRTC and SIP connections. It removes the separate speech-to-text and text-to-speech steps. It is a bigger change and needs its own evaluation. Check which regions offer it.
5. **Block on quality.** Build a golden set of 1,000 written-out orders, including accents, noise and changes in the middle of an order. For each option, score exact order accuracy (items, changes, quantities) and p95 time to first token. Release the option that meets both.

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
| `none` on gpt-5.6-terra | Largest single gain | Weaker on multi-step order changes and policy questions |
| Smaller model | Fast, cheap | Must prove menu accuracy again, and abilities differ |
| Intent router | Fast on most turns | Wrong routing. A hard turn sent to `none` gives a wrong order |
| Filler phrase | Only hides the delay the customer feels | Repeats and annoys, and total turn time does not change |
| Realtime model | Fewest steps | Moving to a new platform, plus separate evaluation and quota |

Combine them: a router with `none` by default, and `low` with a filler phrase on the slow path.

#### Follow-up question and quick answer

> **Follow-up:** How do you catch a router that quietly sends hard orders to `none`?
>
> **Quick answer:** Log the route with every turn. Compare order corrections for each route: the customer says "no, I said…", or a staff member changes the order at the window. Every week, run a sample of `none` turns again at `low`, offline. If the two disagree on the order more than your limit, train the router again or make the complex group wider.

> 🔗 **Go deeper:** [9. Per-route reasoning effort, with model capabilities](#rag-context-engineering/h-9-per-route-reasoning-effort-with-model-capabilities) · [Model routing and cascading](#rag-multimodal-latency/h-model-routing-and-cascading) · [Reasoning tokens consume the summary cap](#sa-m07/h-q302-reasoning-tokens-consume-the-summary-cap)

### Q323. Dynamic prefix breaks the prompt cache

> **Scenario.** A software company's coding assistant takes longer to start replying as code context grows, up to 9 s at 150,000 input tokens. `cached_tokens` shows zero, though the same files are sent in the same order every turn. What is breaking the prompt cache? How do you restructure the prompt so it hits?

> **The idea:** A **prompt cache** matches the start of the prompt exactly. Anything that changes near the beginning breaks the match for everything after it.

#### Architectural answer

**1. Root cause / core challenge**

The files are the same, but whatever comes before them is not. Prompt caching matches the prefix (the start of the prompt) from the first token. Learn requires at least 1,024 tokens, and says "the first 1,024 tokens in the prompt must be identical".

It adds that "a single character difference in the first 1,024 tokens results in a cache miss", which shows as `cached_tokens` = 0.

That detail is the clue. A difference deep inside the repository (code base) block would still give a partial hit, in steps of 128 tokens on GPT-5.5 and earlier. Zero on every turn means something changes in the first 1,024 tokens, before the files start. Common causes:

- a timestamp, session ID, user name or "current open file" line in the system prompt;
- tool definitions written in a different order each turn. Learn says tools are part of what is cached;
- a structured output schema that changes each turn. Learn says the schema is "appended as a prefix to the system message";
- a block of "found code pieces" that changes each turn, placed before the files.

With no cache, all 150,000 tokens are read again on every turn. That is why time to first token grows with context.

To prove it:

- Take the final request for two turns in a row, split both into tokens, and compare the first 2,000 tokens.
- Send the same request twice within a minute. If the second call shows `cached_tokens` > 0, the cache works and your prompt is the problem. If it still shows 0, check that the model supports caching and whether traffic is spread across deployments (see [Q325](#sa-m07/h-q325-round-robin-scatters-the-prompt-cache)).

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

1. **Move everything that changes to the end.** Put the timestamp, user and session IDs, cursor position and editor state in the last message. Learn's own advice: stable content first, changing content last, and only add to the conversation.
2. **Write the request the same way every time.** Sort tools by name, fix the order of JSON keys, fix the schema version and use the same line endings. Freeze the system prompt for each release.
3. **Order the files by how often they change.** Put rarely changed files first, sorted by path, and files being edited last. A change to an early file makes everything after it unusable in the cache. So send changes as a diff (list of changes) added later, and rebuild the full copy only after a commit.
4. **Mark the part to reuse.** On GPT-5.6 and later Standard deployments, add `prompt_cache_breakpoint` after the repository block. Implicit mode also places a breakpoint on the latest message. On earlier models, set a stable `prompt_cache_key` such as `repo:<id>@<commit>`. You can pay for GPT-5.6 cache writes, so compare `cache_write_tokens` with later reads.
5. **Add guardrails.** A CI test builds the prompt twice, with different times and users. It checks that the start up to the breakpoint is exactly the same, byte for byte. A dashboard charts `cached_tokens / input_tokens` per route. It alerts when the value falls below normal.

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

- **A late timestamp** means the model sees "now" after a lot of context. That is rarely a problem, and it is far cheaper than a cache miss.
- **Diffs instead of changing files in place** keep the start stable. But the model sees old file text plus a patch. Rebuild the full copy when the diff gets large.
- **Breakpoints and a 12-hour TTL** (time-to-live) give more cache hits, but can add cache-write charges on GPT-5.6. Use them only for prefixes that are used again.
- **Caching cuts the time to read the input, not the time to reason or write.** Think about latency at 150,000 tokens. Also ask whether the whole repository needs to be in context, or whether searching it would be enough.

#### Follow-up question and quick answer

> **Follow-up:** Cache hits are good for an hour, then drop to zero after lunch. Why?
>
> **Quick answer:** The cache was removed (eviction), not a change in the prefix. Learn says in-memory caches usually clear after 5 to 10 minutes without use. Use a longer retention option where the model supports it: `prompt_cache_options.ttl` on GPT-5.6, or extended retention on earlier models that support it. If not, accept that the first turn after a break is slow.

> 🔗 **Go deeper:** [Prompt caching and prefix caching](#rag-multimodal-latency/h-prompt-caching-and-prefix-caching) · [3. Python: explicit cache breakpoints on GPT-5.6 and later](#rag-multimodal-latency/h-3-python-explicit-cache-breakpoints-on-gpt-5-6-and-later) · [Prompt caching: the discount for being consistent](#llmops-finops/h-prompt-caching-the-discount-for-being-consistent)

### Q324. Cache breakpoints break the gpt-5.5 fallback

> **Scenario.** During a regional failover, a shop's gateway moves traffic from gpt-5.6 to a gpt-5.5 backup deployment, and every request fails with HTTP 400. The shared client library recently started adding explicit prompt cache breakpoints to all calls. What went wrong? How do you shape requests to fit each model in a mixed pool?

> **The idea:** Not every model accepts every request option. A mixed pool needs requests shaped for the model that will actually receive them.

#### Architectural answer

**1. Root cause / core challenge**

The request is valid for one model family and not valid for the other. The gateway made a routing choice that the client never saw. Learn's prompt-caching page is clear: "Models before the GPT-5.6 family don't support `prompt_cache_options` or `prompt_cache_breakpoint`. Requests that include these parameters return a `400` error." The library change was tested against gpt-5.6, the only model the primary pool serves.

So the fallback path never saw the new request until the outage forced traffic onto it.

This is a general risk, not a single case. Other fields also differ across the pool:

- `reasoning_effort: "max"` works only on GPT-6 or GPT-5.6 models.
- `prompt_cache_retention` applies to earlier models and is deprecated (being removed) on GPT-5.6.
- Breakpoint support also depends on deployment type. On provisioned (PTU-M) deployments, Learn lists breakpoints for GPT-6 and newer only, not GPT-5.6.

Any one of these turns a failover into an outage. The failover practice runs, if there were any, happened before the library change.

To prove it:

- The body of the 400 error names the rejected parameter.
- Send one failed request again to the gpt-5.5 deployment without `prompt_cache_options` and the breakpoints, and it succeeds.
- An APIM trace, or a backend field in your logs, shows that every 400 came from the fallback backend.

**2. Production architectural fix**

1. **Reduce the harm now.** Turn off the breakpoint feature flag in the library, or remove the fields at the gateway for the fallback (code below). Learn's default `implicit` mode already places a breakpoint on the latest message. So gpt-5.6 still caches without the explicit fields.
2. **Keep a list of what each deployment can do.** Keep one versioned record per deployment. It holds the model family and version, deployment type, and supported fields and values (breakpoints, TTL values, effort values, `reasoning.context` modes, retention). Create it from Learn's tables during review. Never guess it while the system runs.
3. **Shape the request after the routing choice.** Whoever picks the backend changes the request. Either the gateway routes openly (primary pool, then a fallback branch that simplifies the body). Or clients send a request that every model accepts, and the gateway adds extra fields only for backends that can use them. The client must never assume which model it will reach.
4. **Treat 400 errors during failover as settings errors.** Do not retry them across the pool. Alert at once, with the parameter name.
5. **Add guardrails.** Contract tests run every request template against every model in every pool, in CI and every night. Every month, in pre-production, force the primary breaker open and check there are zero 400 errors. Any shared library change that adds a field must name the models that support it in the list.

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
| Gateway changes the request | One place, and clients stay simple | Policy logic to test, and reading the body adds latency |
| Only what every model accepts | Nothing breaks on failover | Loses the savings that only 5.6 gives, unless the gateway adds them |
| Fallback to the same model only | No difference in request shape | Needs gpt-5.6 capacity in the fallback region, which may not exist |
| Contract tests for each model | Finds differences before outages | Token cost and test upkeep for every template |

#### Follow-up question and quick answer

> **Follow-up:** The 400 errors are fixed. What quality risk is left when the fallback runs?
>
> **Quick answer:** gpt-5.5 can behave differently with the same prompt. It also loses explicit breakpoints, so latency and cost go up. Run your evaluation set against the fallback model and publish its scores as the limited mode. Mark answers served by the fallback, so support can see what happened.

> 🔗 **Go deeper:** [9. Per-route reasoning effort, with model capabilities](#rag-context-engineering/h-9-per-route-reasoning-effort-with-model-capabilities) · [APIM backend pools, circuit breakers and PTU spillover](#rag-multimodal-latency/h-apim-backend-pools-circuit-breakers-and-ptu-spillover) · [3. Python: explicit cache breakpoints on GPT-5.6 and later](#rag-multimodal-latency/h-3-python-explicit-cache-breakpoints-on-gpt-5-6-and-later)

### Q325. Round-robin scatters the prompt cache

> **Scenario.** A telecom's customer care assistant got 70% of input tokens from the prompt cache. Then the team shared traffic in turn across four deployments. The hit rate fell to 12% and p50 latency rose 40%. Why? How do you keep related requests together and still spread load?

> **The idea:** A prompt cache lives on the servers that did the work. Spreading related requests around means each one finds less of it.

#### Architectural answer

**1. Root cause / core challenge**

A prompt cache is work saved on the server that runs the model, not a shared store. Learn describes it as a temporary cache of the work done on input tokens. Extended retention moves key/value tensors (the saved work) to storage next to the GPU.

The `prompt_cache_key` parameter exists to "route related requests", to improve the hit rate. Learn does not document that deployments share caches, and says caches are never shared across subscriptions. So treat each deployment as its own cache. The drop in hit rate is itself the proof.

Round-robin breaks this in two ways:

- **Turns are scattered.** Turn 2 of a conversation reaches the deployment that served turn 1 only one time in four. As a rough model, 70% × ¼ ≈ 17.5%.
- **Caches go cold.** Each deployment now sees a quarter of the traffic for each shared prefix, such as the care policy instructions. Quiet gaps grow longer than the 5 to 10 minutes after which Learn says in-memory caches usually clear.

Together these explain 12%. The p50 (middle value) goes up because of the uncached prefill. If any member is provisioned, misses also use capacity: before GPT-6, cached input tokens do not use PTU capacity.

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

1. **Route by affinity (stick to one place), not by turn.** Build a key in APIM. Use the conversation ID for history, plus a prefix family ID for the shared system prompt. Hash it (rendezvous or consistent hashing) onto the four backends, using `set-backend-service`. Then every turn of a conversation reaches the same warm cache. So does every request with the same prefix family.
2. **Or use APIM session awareness.** Pools support `sessionAffinity` with a session ID cookie under round-robin, weighted or priority balancing. Server-side callers must store the `Set-Cookie` value per conversation and send it again. Learn shows only a cookie as the source, so check the docs for other sources.
3. **Keep failover inside the hash.** Each backend keeps its own circuit breaker. If the chosen one is tripped or returns 429, go to the next backend in that key's ring order. Then the fallback is also always the same one and warms up.
4. **Spread busy keys on purpose.** A single prefix family used by every agent would tie it to one deployment. Split it into N sub-keys (`care-v7#0..3`, chosen by a hash of the conversation). Then each copy stays warm and the load still spreads. On models before GPT-5.6, also send that key as `prompt_cache_key`. Learn notes that above about 15 requests per minute for one prefix and key pair, some requests may miss.
5. **Add guardrails.** Alert on the hit rate per deployment against its normal level. Load-test any routing change, and require the cache hit rate to pass, next to p50 and the 429 rate.

**3. Key trade-offs**

- **Hash affinity** brings back most of the hit rate. But load follows how popular each key is, so one deployment can get busier. Use bounded-load hashing or sub-keys. Size each deployment's TPM for its share plus a failover share.
- **Cookie affinity** is built in, but every client must handle the state. It also ties users, not prefix families.
- **Failover** moves a conversation to a cold cache. So expect a short rise in latency after each breaker trip. That is acceptable.
- **Plain round-robin** is still right for short prompts under 1,024 tokens, which are never cached anyway.

#### Follow-up question and quick answer

> **Follow-up:** Why not just join the four deployments into one with four times the quota?
>
> **Quick answer:** If quota and region rules allow it, that is simpler: one deployment, one cache, and the service handles placement. Teams split deployments to survive a regional problem or to get around quota limits. In that case keep the split, and make routing aware of the cache as above. It is the prefix discipline of [Q323](#sa-m07/h-q323-dynamic-prefix-breaks-the-prompt-cache), used across backends.

> 🔗 **Go deeper:** [Prompt caching and prefix caching](#rag-multimodal-latency/h-prompt-caching-and-prefix-caching) · [7. Bicep: a backend pool with circuit breakers, priority and weight](#rag-multimodal-latency/h-7-bicep-a-backend-pool-with-circuit-breakers-priority-and-weight) · [Prompt caching: the discount for being consistent](#llmops-finops/h-prompt-caching-the-discount-for-being-consistent)

### Q326. Flash Optimized Redis has no vector search

> **Scenario.** To save money, a taxi app's platform team uses Azure Managed Redis on the Flash Optimized tier. It backs its APIM semantic cache (reuses answers to similar questions). The lookup policy never finds a match, and nobody can explain why. What is missing from that tier? How do you choose tier and size for this cache?

> **The idea:** A **semantic cache** finds similar questions by meaning. That needs vector search, so the store behind it must support it.

#### Architectural answer

**1. Root cause / core challenge**

A semantic cache is a vector search (search by closeness of meaning), not a key lookup. `llm-semantic-cache-lookup` turns the prompt into an embedding and looks for a similar cached prompt in the external cache. Learn's requirements ask for Azure Managed Redis with the **RediSearch** module, and RediSearch provides the vector search.

Learn's module table is clear: RediSearch is available on Memory Optimized, Balanced and Compute Optimized, and **not on Flash Optimized**. Only RedisJSON runs there. The team bought a cache that can store entries but can never search them.

Two more facts explain why "nobody can explain why":

- **It fails silently.** The usage notes of the store policy say that if a cache action fails, the API call does not raise an error. Every request quietly goes on to the model. So the only signs are a 0% hit rate and the same token bill.
- **It was not even cheaper.** Flash Optimized starts at about 250 GB. It is made for very large data sets that move rarely used values to NVMe (fast disk). A semantic cache usually needs a few gigabytes.

To prove it:

- Check the database's module list in the portal or with `az redisenterprise database show`. RediSearch will not be there.
- Trace one request twice in the APIM test console. The second trace should show a cache hit in the lookup output, and here it does not.
- Repeat the test with a Balanced cache with RediSearch, and the hit appears.

**2. Production architectural fix**

1. **Protect the backend now.** Learn recommends a `rate-limit` or `rate-limit-by-key` policy right after the lookup. A cache that has never worked has not been taking any load. A cache that works and later fails would suddenly pass on every request it used to absorb.
2. **Create a new cache. You cannot convert this one.** Learn says you cannot scale between Flash Optimized and the in-memory tiers. With Redis 7.4, you can choose modules only when you create the cache. Redis 8.2 includes all modules on the in-memory tiers, but it is in preview.
   - Choose the **Enterprise** or **NoCluster** clustering policy. RediSearch does not support `OSSCluster`, and you cannot change the policy later.
   - APIM connects with a connection string. Learn says Entra authentication from APIM to Azure Managed Redis is not supported yet. So turn on access keys and keep the string in a named value.
3. **Pick the tier by what runs out first:**
   - **Balanced** (4:1 memory to vCPU) is the default.
   - **Memory Optimized** (8:1) suits a large cache with few lookups.
   - **Compute Optimized** (2:1) suits a small cache with a very high lookup rate, because every vector lookup uses CPU.
4. **Size from the number of entries, not from traffic.** A cache entry holds about an embedding, the prompt, the response and metadata. Learn does not document how APIM lays out an entry, so measure it: load 10,000 test entries and divide the used memory by that number. Illustrative maths:
   - Embedding: 1,536 dimensions × 4 bytes ≈ 6 KB.
   - Response, prompt and metadata: about 3 KB.
   - Total: about 9 KB per entry.
   - Live entries ≈ different prompts in one TTL window × the number of `vary-by` partitions. For example, 400,000 × 3 = 1.2 million entries ≈ 11 GB.
   - Add spare room for the vector index, then choose the next size up. Treat these as planning numbers, not limits.
5. **Make it visible.** Alert on hit rate, Redis memory and cache errors. Learn's Redis semantic cache tutorial lists these signals. A silent failure must never last for weeks again.

```bash
# Shape only: check current flags in the az redisenterprise reference
az redisenterprise create -g rg-ride -n ride-semcache -l uksouth \
  --sku Balanced_B10 --clustering-policy EnterpriseCluster \
  --modules name=RediSearch --access-keys-auth Enabled
```

**3. Key trade-offs**

| Choice | Gain | Cost |
| --- | --- | --- |
| Balanced | Safe default | May buy too much memory or CPU for unusual workloads |
| Compute Optimized | Fastest lookups at high queries per second | You pay for vCPUs you need only at peak |
| NoCluster | Simple | Learn notes only NoCluster can later move to clustered, so plan for growth |
| Cache in the app (RedisVL) | Your own filters and thresholds | You own code that APIM already provides |

#### Follow-up question and quick answer

> **Follow-up:** Why not use APIM's built-in cache and skip Redis completely?
>
> **Quick answer:** The semantic cache requirements ask for an external Azure Managed Redis with RediSearch, because the lookup is a vector similarity search. The built-in cache serves exact-key policies such as `cache-lookup-value`. Use it for those, and use the external RediSearch cache for semantic lookups.

> 🔗 **Go deeper:** [Semantic caching: answering the same question once](#llmops-finops/h-semantic-caching-answering-the-same-question-once) · [Semantic cache hit-rate maths](#llmops-finops/h-semantic-cache-hit-rate-maths) · [Azure Managed Redis: memory first, then throughput](#sd-numbers/h-azure-managed-redis-memory-first-then-throughput)

### Q327. Loose threshold turns cancel into change

> **Scenario.** An airline loosens its APIM semantic cache score threshold to 0.3, to raise the hit rate from 9% to 35%. Within a week, "Can I cancel for free?" gets the saved answer for "Can I change for free?". How do you tune the threshold, decide what must never be cached, and measure wrong hits?

> **The idea:** The threshold decides how close two questions must be to share an answer. Here a higher number is looser, so near-opposites can match.

#### Architectural answer

**1. Root cause / core challenge**

The team turned the setting the wrong way without knowing it. In `llm-semantic-cache-lookup`, `score-threshold` goes from 0.0 to 1.0, and Learn says **lower values require higher similarity**. It works like a distance, not a similarity. Prompts that score above the threshold miss.

So 0.3 makes a **looser** cache, not a stricter one. Learn suggests starting around 0.05 and warns that values above 0.2 may lead to wrong matches.

Embeddings put "cancel for free" and "change for free" close together, because they share every word but one. To an embedding model they are the same topic. To the airline they are different policies. Most of the jump from 9% to 35% was false hits: wrong answers, given fast and with confidence.

To prove it:

- Run a labelled set of paraphrase pairs (the same question in other words) through a test gateway with its own cache. Learn does not publish the scoring formula. So test through the real policy and do not calculate cosine similarity yourself.
- For each pair, store prompt A, send prompt B, and record hit or miss at thresholds 0.05, 0.1, 0.2 and 0.3.
- The pairs that are nearly the same, but not quite, change to hits as the threshold rises.

**2. Production architectural fix**

1. **Make it stricter now.** Go back to about 0.05 and deploy again. Then drop the bad entries by changing a version value in `vary-by`. Old entries can no longer be reached and expire by TTL.
2. **Build the test set for tuning.** Use 500 or more pairs (illustrative):
   - pairs that must match, such as "free cancellation?" and "can I cancel without a fee?";
   - near misses that must not match: cancel/change, refund/voucher, infant/child, checked/cabin bag, before/after 24 hours.
   - Try a range of thresholds for each route. Choose the loosest value that gives zero false hits on the must-not-match set, and state the sample size. Accept the hit rate that results.
3. **Define groups that are never cached, and enforce this before the lookup.** Learn's Redis guidance says not to cache personalised, regulated, safety-critical or time-sensitive prompts. For an airline that means:
   - fare rules, refunds and compensation;
   - anything with a booking reference or personal data;
   - flight status and disruption;
   - any answer that depends on a tool call.
   The orchestrator (the code that runs the steps) puts each question into a group and sends a trusted cache group header. APIM skips the lookup for these groups.
4. **Use the other policy settings.**
   - Set `ignore-system-messages="true"`, so a long shared system prompt does not control the similarity score.
   - Set `max-message-count`, so long conversations skip the cache.
   - Split the cache by language and product with `vary-by`.
5. **Measure false hits in production.**
   - On a hit, the backend section should not run. So a variable set there marks the misses. Check this in a trace first.
   - When you store, log a hash of each prompt and response. On a hit, the response hash leads you back to the original prompt.
   - Every day, take a sample of hits and ask an LLM judge whether the cached answer correctly answers the new question. People check the cases where they disagree.
   - Report the **correct hit rate**, not the raw hit rate.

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

- **A strict threshold** might bring the raw hit rate back down towards 9%, but every hit is safe. The cache is there for cost and speed, and you cannot trade away correct answers.
- **A list of groups that may be cached** is safer than a list of blocked ones. But it needs an intent classifier with its own evaluation.
- **An LLM judge** finds small mismatches. It runs offline, so it adds no latency, but it finds errors after customers have seen them. To check an answer before you send it, you need a cache in the app.
- **Splitting the cache** is safer, but more parts mean fewer hits.

#### Follow-up question and quick answer

> **Follow-up:** Could you check each hit before serving it, instead of making the threshold stricter?
>
> **Quick answer:** Yes, with a cache in the app such as RedisVL. Fetch the nearest entry, then ask a small model whether the cached answer fits the new question. Serve it only if the model says yes. That adds a model call to every hit, so it still saves money on long answers but gives back some speed. APIM's policy has no place to add that check.

> 🔗 **Go deeper:** [Semantic caching: reusing answers, carefully](#rag-multimodal-latency/h-semantic-caching-reusing-answers-carefully) · [Q37. What are the risks of semantic caching for a RAG bot?](#rag-interview-tier2/h-q37-what-are-the-risks-of-semantic-caching-for-a-rag-bot) · [Edge-case sets and adversarial sets](#llmops-golden-datasets/h-edge-case-sets-and-adversarial-sets)

### Q328. Permission-scoped keys for a RAG semantic cache

> **Scenario.** A consulting firm has a semantic cache in front of its RAG assistant, which hides documents people may not see. The cache served a junior analyst an answer quoting a board paper she cannot open. Caching per user fixes the leak but drops the hit rate from 30% to 3%. How do you keep the cache useful without crossing permissions?

> **The idea:** A cached answer contains what one person was allowed to see. The cache must respect the same permissions as search.

#### Architectural answer

**1. Root cause / core challenge**

The cache sat after the permission filtering, but its key did not include what had been filtered out.

1. A partner asked a question. Search returned pieces of board papers that he may read, and the answer quoted them.
2. The gateway cached that answer under the embedding of the question. In many RAG designs, the found content goes into the system message. With `ignore-system-messages="true"`, the similarity then depends mainly on the user's question.
3. The analyst asked the same question. Her filtered search found different content, but the lookup never compared the content. It matched the question and returned his answer.

Learn's lookup notes say to control access between users with `vary-by` on "user or user-group identifiers". A key per user is correct but useless, because the 30% hit rate came from colleagues asking the same things. The right way to split the cache is by **what the answer was built from**, not by who asked.

To prove it, log a fingerprint (short code) of the found chunk IDs on every miss and every hit. Hits that leak data show a different fingerprint from the request that stored them.

**2. Production architectural fix**

1. **Stop the leak now.**
   - Empty the cache by changing the version in `vary-by`.
   - Turn off caching for any request whose search touched content labelled confidential.
   - Check the cache hit logs for other answers served to the wrong people.
2. **Key on the evidence (a key that depends on what was found).**
   - The orchestrator first runs the search filtered by permissions. It uses built-in ACLs (access lists) with the user's token in `x-ms-query-source-authorization`, or security filters.
   - It then makes a hash of the sorted chunk IDs plus the content hash of each chunk, and sends it in a header, for example `x-ctx-fp`.
   - APIM adds that header to `vary-by`. Two users share an entry only when their filtered searches found exactly the same content. So neither sees a passage that the other did not find. The search runs on every request, but it costs far less than writing an answer.
3. **Or key on the access class**, a rougher option with more hits.
   - Turn each user's groups into the small set of document access classes they can read, such as public, firm-wide, practice and board.
   - Hash that sorted set. Most analysts have the same set, so they share entries.
   - This needs the documents to be labelled by class. A hash of each user's groups would split the cache almost as badly as a key per user.
4. **Never cache the top class.** Answers that cite board or client-confidential material skip the cache. There are few of them and the risk is large.
5. **Trust the header only from the orchestrator.** Check the orchestrator's managed identity token at the gateway, so a browser cannot fake a fingerprint.
6. **Check citations again on a hit.** Before serving, check that this user can still see every cited document ID. Do this by filtering a search on those IDs with the user's token. If the check fails, do not serve (fail closed).
7. **Test for leaks all the time.** Run tests with planted marker documents and two different test users in CI.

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
| Access class set | Close to the original for common classes (illustrative) | Safe if labels are right | Labels must be kept correct |
| Fingerprint of found content | Lower when search results vary | Safe by design | A search on every request |
| Question only | 30% | Leaks data | Not acceptable |

#### Follow-up question and quick answer

> **Follow-up:** If the analyst's access to a legal matter is removed, does the fingerprint protect you?
>
> **Quick answer:** Only as fast as the search permissions are updated. Learn says an ACL update does not remove access at once. So a removed user can still find, and therefore match, the content until the index catches up. For very sensitive matters, add a live citation check against the source system and a short TTL, or do not cache them at all.

> 🔗 **Go deeper:** [5. C#: a tenant-and-ACL-aware semantic cache key, and the lookup](#rag-multimodal-latency/h-5-c-a-tenant-and-acl-aware-semantic-cache-key-and-the-lookup) · [Security trimming: filter in the query](#rag-memory-security/h-security-trimming-filter-in-the-query) · [Leak tests: prove it, continuously](#rag-memory-security/h-leak-tests-prove-it-continuously)

### Q329. Semantic cache outlives a rule change

> **Scenario.** A tax software company's assistant serves last week's saved answer about a filing limit. This lasts two days after the rule changed and the index was updated. How do you link cache entries to document versions and clear them on re-index? How do you decide which question types may be cached at all?

> **The idea:** A cache doesn't know your documents changed. Link entries to document versions, or keep them out of the cache.

#### Architectural answer

**1. Root cause / core challenge**

The cache and the index live their own separate lives, and nothing connects them. Re-indexing updated the chunks in Azure AI Search. But the gateway cache in Azure Managed Redis knew nothing about it.

Each entry lives for its `duration` (the TTL in seconds), which was probably set to days to get a good hit rate. Matching by similarity makes it worse. "What's the threshold this year?" matches last week's "what's the 2026/27 threshold?", even when the data below has changed.

Learn's Redis guidance names this risk. It says to give cache entries versions and not to cache content that changes with time. APIM has no documented way to delete chosen semantic entries by key.

To prove it:

- Take the cache hit log for the threshold question. Hits continue after the time of the index update.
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

1. **Stop the harm.** Change a version named value used in `vary-by`. All existing entries become unreachable at once and expire by TTL. Emptying all of Redis also works, but it wipes anything else that shares that database.
2. **Key on content, not on index runs.**
   - Store a content hash for each chunk when you index.
   - The orchestrator sends a fingerprint of the found chunk IDs and their hashes (the same method as Q328), and APIM adds it to `vary-by`.
   - When the threshold paragraph changes, its hash changes. So every answer built on it misses on the very next request. Answers built on unchanged chunks still hit.
   - A key on one version for all documents would empty the cache every night. A key on content drops exactly what changed.
3. **Make TTL a rule you decide.** `duration` accepts policy expressions, so set it by cache group. Use hours for stable how-to answers, and minutes for anything that cites rules with start dates.
4. **Decide what may be cached at all.** The orchestrator labels each question type:
   - **May be cached:** how to use the product, where to find things, and definitions that rarely change.
   - **Short TTL:** explanations of a rule that cite a certain dated source.
   - **Never:** thresholds, rates and deadlines asked in relative time ("this year", "current"), personal calculations, and anything that needs the user's data or a tool call.
   Learn's guidance says not to cache time-sensitive and very personal prompts.
5. **Add start and end dates to search.** Index `effective_from` and `effective_to` on every chunk, and filter on the date the question is about. Otherwise even a new model call can mix old and new rules.
6. **Check after each re-index.** After a re-index, the pipeline sends test questions about the changed documents through the whole system, including the gateway. It fails if any answer cites an old hash. Alert on hits whose cited hash is no longer in the index.

```xml
<!-- Shape only -->
<llm-semantic-cache-store duration="@(context.Request.Headers.GetValueOrDefault("x-cache-class","") == "howto" ? 21600 : 600)" />
```

**3. Key trade-offs**

- **Content fingerprints** drop exactly the right entries. But they need a search before every lookup and a content hash stored for each chunk.
- **Changing one global version** is simple. But every re-index empties the cache and causes a jump in cost while it fills again.
- **Short TTLs everywhere** need no extra wiring. They can still serve old answers for up to one TTL, and they give fewer hits on stable content.
- **Not caching rule questions** costs tokens on the most common questions in the busiest filing season. That is a fair price for a regulated answer.

#### Follow-up question and quick answer

> **Follow-up:** The busy season brings 10 times the traffic. Can you still cache the threshold question safely?
>
> **Quick answer:** Yes, once it is tied to fixed facts. In the orchestrator, change relative dates into exact tax years, key on the content fingerprint and give it a short TTL. After any rule change, the first request misses and fills the cache again. The rest then get the corrected answer.

> 🔗 **Go deeper:** [Versions and effective dates: the policy that changed in June](#rag-chunking/h-versions-and-effective-dates-the-policy-that-changed-in-june) · [6. APIM policy: tenant limits, semantic cache, pool and metrics](#rag-multimodal-latency/h-6-apim-policy-tenant-limits-semantic-cache-pool-and-metrics) · [Semantic caching: answering the same question once](#llmops-finops/h-semantic-caching-answering-the-same-question-once)

## RAG ingestion: parsing, chunking, permissions and freshness (Q330–Q337)

**RAG** (retrieval-augmented generation) gives the model your documents when it answers. These cases cover preparing those documents.

### Q330. Tables split from their header rows

> **Scenario.** An insurer's policy wording assistant gets cover limit questions wrong 30% of the time. The limits are in tables that fixed 512-token chunks (text pieces) cut in half, away from their header rows. How do you redesign reading and splitting with layout-aware Markdown output? What does it cost at indexing time?

> **The idea:** A table's meaning is in its header row. Splitting by length alone can leave numbers with no labels.

#### Architectural answer

**1. Root cause / core challenge**

A table's meaning is in its header row. Plain text extraction from a PDF turns a table into a line of numbers. A fixed splitter of 512 tokens then cuts wherever the count ends.

So a chunk ends up as "2,500 50,000 1,000" (illustrative values) with no column names, product or section. Two things go wrong:

- **Search suffers.** A question about the contents limit on the Gold policy has nothing to match.
- **Answering suffers.** Even when the right chunk arrives, the model has to guess which column each value belongs to.

The 30% error rate is a failure of reading and chunking the document, not of the model.

To prove it:

- For each failed test question, find the chunk that holds the correct cell. Check whether that chunk also contains the cell's header row and the section heading.
- Work out a **table split rate**: the share of tables whose cells are spread over more than one chunk.
- Expect most failures to be on split tables.

**2. Production architectural fix**

1. **Read the page layout.**
   - Document Intelligence layout (v4) can give Markdown output. Learn says tables come out as HTML tables with header cells, `rowspan` and `colspan`, captions and footnotes, and headings as Markdown headings.
   - For new Azure AI Search skillsets (processing steps), Learn recommends the **Content Understanding skill** over the Document Layout skill. It produces Markdown tables, recognises tables that run across pages, and supports chunks that cover more than one page.
   - Keep the Document Layout skill only in existing pipelines. Its Markdown mode gives you section fields `h1` to `h6`.
2. **Chunk by structure.**
   - Use semantic chunking (`method: semantic`, `unit: tokens`), which follows layout, paragraph and heading borders.
   - Learn does not promise that a large table is never split. So keep each table in one piece up to a size limit, such as 2,000 tokens (illustrative). Above the limit, use your own custom step to split by groups of rows. Repeat the header row, the caption and the heading path in every piece.
3. **Index each table in two forms.**
   - Store the whole table as the chunk that the model reads.
   - Also store one sentence per row for embedding, such as "Gold Home — Contents — Limit 50,000 — Excess 250" (illustrative). Point them to the parent table. Then a search finds the row and the model gets the full table.
4. **Carry the context into every chunk.** Use index projections to copy product, wording version, the section path (`header_1` to `header_3`) and page numbers onto each chunk. Filter on product and version at query time.
5. **Evaluate before you switch.**
   - Build a set of table questions covering every product and limit type, and require the numbers to match exactly.
   - Measure recall@5 (how often it is in the top 5 results) for the chunk that holds both the cell and its header.
   - Build the new index next to the old one, compare the two, then point the application to the new one.

```json
{ "@odata.type": "#Microsoft.Skills.Util.ContentUnderstandingSkill",
  "context": "/document",
  "chunkingProperties": { "method": "semantic", "unit": "tokens", "maximumLength": 1200 },
  "extractionOptions": ["locationMetadata"],
  "inputs":  [ { "name": "file_data", "source": "/document/file_data" } ],
  "outputs": [ { "name": "text_sections", "targetName": "text_sections" } ] }
```

**3. Key trade-offs**

The cost of this new design comes at indexing time.

- **Analysis is billed per page.** Layout analysis is billed by the number of pages analysed (see the pricing page). The Document Layout skill gives 20 free documents per indexer per day, then charges the Foundry Tools Standard price. The Content Understanding skill has no free amount, and image descriptions add model charges. A full re-index of 3,000 policy wordings × 80 pages is 240,000 billed pages (illustrative).
- **Timeouts still cost money.** The Document Layout skill times out on documents that need more than five minutes and still charges for them. The Content Understanding skill checks for up to eight minutes. Running or resetting the indexer again pays for the analysis again.
- **Row sentences add many chunks.** That raises embedding tokens and vector storage, so check the vector quota of your search tier.
- **The return.** Correct limits on a regulated product, at a one-time cost per document version.

#### Follow-up question and quick answer

> **Follow-up:** Why not just send the whole policy wording to a long-context model and skip chunking?
>
> **Quick answer:** At this scale, every question would pay for tens of thousands of input tokens. Accuracy on facts hidden in the middle of a long context also varies, and you lose citations to a certain table. Layout-aware reading is paid once per document version. Long context is paid on every question.

> 🔗 **Go deeper:** [Table serialisation: four strategies](#rag-ingestion/h-table-serialisation-four-strategies) · [Integrated vectorization with the Document Layout skill](#rag-ingestion/h-integrated-vectorization-with-the-document-layout-skill) · [Strategy 3: document structure (Markdown headers)](#rag-chunking/h-strategy-3-document-structure-markdown-headers)

### Q331. Product context missing from near-identical fee chunks

> **Scenario.** A card company's product terms assistant finds the right fee paragraph but for the wrong card. 1,200 almost identical chunks from 40 product booklets never mention the product name. How do you add document context to every chunk? How do you prove search improves before re-indexing everything?

> **The idea:** A chunk is read on its own. If the product name isn't in it, search can't tell near-identical products apart.

#### Architectural answer

**1. Root cause / core challenge**

Chunking removed the one fact that tells the cards apart. Forty booklets share one template, so "The annual fee is charged on your account anniversary" appears 40 times with small differences. The product name is on the cover page and in the file name, and no chunk contains it. So all three ranking signals see almost identical copies:

- **BM25** (keyword ranking) finds the query's product name in no chunk, so it ranks on the shared fee wording.
- **The vector leg** (search by meaning) puts 40 almost identical passages close together. Which one wins is close to chance.
- **The semantic ranker** re-orders what it is given. It cannot bring back a product name that is not in the text.

There is a second gap. The index has no product field to filter on. So the app cannot narrow to the customer's card, even when it knows which one it is.

To prove it, log the top 10 chunks and their booklets for 50 failing questions. If the correct booklet ranks no better than the other booklets from the same template, you have found the cause.

**2. Production architectural fix**

1. **Filter whenever you know the product.** For a signed-in customer, you know the card before the search. Add `product_id` and `product_name` fields that you can filter on, and send `product_id eq '...'` as a trusted filter. For a knowledge base, that is `filterAddOn`. This removes the 39 wrong cards before ranking starts.
2. **Add metadata (facts about the chunk) to every chunk.** Learn says index projections need every child field mapped one by one. Copy `title`, `product_name`, `booklet_edition` and the section path to every chunk. If you use the Document Layout skill, the section path comes from its `sections` h1–h3 output. Make `product_name` searchable, so BM25 matches it. Set it as the title field in the semantic configuration, so the ranker sees it.
3. **Put a short header into the text you embed.** The vector leg sees only the text you embed. So add something like `Product: Platinum Rewards | Booklet 2026-09 | Fees > Foreign transactions` at the start. A small custom step can build this line from the same metadata. Keep it short: a long header pulls all chunks of a booklet towards one vector.
4. **Use context written by an LLM only where the header is not enough.** This is Anthropic's **contextual retrieval** method (September 2024). A model reads the whole document and writes 50–100 tokens of context for each chunk. Anthropic reported that this, with contextual BM25, cut failures in the top 20 results by 49% on its test sets. In Azure, the generally available GenAI Prompt skill can write this context during indexing. Learn lists a fixed request timeout of 30 seconds and billing for model tokens. Use it where metadata cannot say which product a chunk is about, such as comparison tables.
5. **Prove the gain on a test copy (shadow index).**
   - Build a labelled set of about 200 questions (illustrative). Each one names a product and lists the correct chunk IDs as qrels (the right answers).
   - Index the versions into separate indexes side by side: the current one, metadata fields, embedded header, header plus filter.
   - Score recall@5, MRR (how high the first right result ranks) and a wrong-product rate, meaning the share of top-5 results from another card.
   - If you take a sample, take whole product families. A random sample removes the near-identical copies you are trying to measure.
   - At 1,200 chunks a full test build is cheap. The real cost is risk. So point the index alias to the new index only when it passes the checks.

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
| Product filter | Removes mix-ups between cards completely | Needs a known product; a wrong filter returns nothing |
| Metadata fields plus semantic title | Cheap, predictable, no extra model calls | Does not help the vector leg |
| Embedded header | Fixes the vector leg | Must embed again; a long header makes ranking inside one booklet less clear |
| LLM context per chunk | Handles hidden references | Model tokens per chunk, results can vary, runs again on every edit |

#### Follow-up question and quick answer

> **Follow-up:** A customer asks how the foreign transaction fee on their card compares with the premium card. Your product filter now blocks the answer.
>
> **Quick answer:** Make the filter a set, not a single value: `search.in(product_id, 'a,b')`. Or run one search per product, so each card gets its own top results. The query planning in agentic retrieval can split the question in the same way. Keep the header in each chunk, so the model can link every fee to the right card when it writes the comparison.

> 🔗 **Go deeper:** [Strategy 7: contextual retrieval](#rag-chunking/h-strategy-7-contextual-retrieval) · [Metadata: what goes on the back of the card](#rag-chunking/h-metadata-what-goes-on-the-back-of-the-card) · [Building labelled qrels](#llmops-rag-eval/h-building-labelled-qrels)

### Q332. Layout skill timeouts on 1,800-page manuals

> **Scenario.** A manufacturer's nightly load of 1,800-page equipment manuals through the Document Layout skill fails on its largest files. Each failed try is still billed. Which processing limits are you hitting? How do you redesign loading for very large documents without losing the section structure?

> **The idea:** The limit here is processing **time**, not page count. Very large files need splitting while keeping their section structure.

#### Architectural answer

**1. Root cause / core challenge**

The limit is processing time, not the number of pages. The Document Layout skill calls the Document Intelligence layout model. That model accepts up to 2,000 PDF pages and 500 MB on the paid tier, so 1,800 pages is allowed.

But Learn says the skill "isn't suitable for large documents requiring more than five minutes of processing". It times out, and "charges still apply" to the attached Foundry resource. Document Intelligence bills per page analysed.

So each attempt that times out pays for a large part of 1,800 pages and gets nothing back. If a nightly schedule meets the same file again, you pay again each time.

There are two indexer limits underneath:

- **Source file size and number of characters taken out.** Both depend on the tier. The limits are 128 MB and 4 million characters on S1, and 256 MB and 8 million on S2. A scanned manual full of diagrams can go over them before the skill even runs.
- **Run time.** Learn tells you to plan for two hours per indexer run in the public environment. A few slow manuals use up the time window for everything else.

To prove it:

- Group the errors in the indexer's run history by document key, and separate skill timeouts from size errors.
- On the Document Intelligence resource, compare the pages processed with the pages that reached the index. A ratio well above 1 means you pay for waste.

**2. Production architectural fix**

1. **Stop paying for failures tonight.** Set the blob (stored file) metadata `AzureSearch_Skip` to `true` on the manuals that are too big. Learn describes this for blobs that fail again and again. Production keeps the last good index for those manuals.
2. **Split along the document's own structure.** Read the PDF outline (its bookmarks) and split at chapter borders into parts that stay well under the five-minute limit. Measure processing time per page on your own manuals to set the maximum part size. Do not guess. Write each part to a staging (temporary) container with metadata: `manual_id`, `edition`, `part_no`, `page_offset` and `root_section_path`, for example `X200 > 7 Hydraulics`.
3. **Rebuild the section path and page numbers.** Set up the Document Layout skill with `markdownHeaderDepth` set to `h3`, and with `locationMetadata` in `extractionOptions` where you need page numbers. Then:
   - The full section path is the part's `root_section_path` followed by the skill's h1–h3 `sections`.
   - The real page number is `page_offset` plus the skill's `pageNumber`. Learn says `extractionOptions` applies to both output formats, so this is shape only. Confirm that `pageNumber` comes through in Markdown mode, or use text mode, which documents it.
   - Copy both values onto every chunk through index projections.
4. **For manuals without bookmarks, run your own pipeline.** Use Durable Functions to make many calls to the layout API at once. Use the `pages` parameter, for example `1-150` (illustrative), and `outputContentFormat=markdown`. Carry the list of current headings from the end of each page range into the next. Then a chapter that crosses a border keeps its path. Then chunk and push to the index. If each range starts at a heading, you avoid splitting a table across two calls.
5. **Retry without analysing again.** Store the layout output of each part in Blob, keyed by a content hash. If embedding or indexing fails, run those steps again from the stored Markdown. Never send pages again that you have already paid for. If the hash has not changed, skip it.
6. **Add guardrails.** Before processing, check page count and size, and send large files to the splitter. Alert on any skill timeout, and on the ratio of pages billed to pages indexed. For new skillsets, Learn recommends the Content Understanding skill. It has different limits for processing and status checks, so check them before you rely on it.

**3. Key trade-offs**

- **Split by bookmarks:** you keep the indexer and its change tracking. It depends on a good outline, and a staging copy is a second source that you must keep matching.
- **Own pipeline with page ranges:** you get full control, retries without repeated work and no five-minute skill limit. But you now own the running of steps, change detection and deletes.
- **Smaller parts:** fewer timeouts and cheaper retries. But more borders to join up, and references across chapters lose context.
- **A larger search tier:** raises the size limits, not the five-minute skill limit.

#### Follow-up question and quick answer

> **Follow-up:** One manual changes a single page each month. How do you avoid paying for 1,800 pages each time?
>
> **Quick answer:** Make a hash for each part, not for the whole file. When a new edition arrives, split it again and compare the part hashes. Analyse and index again only the parts that changed, and delete their old chunks by `part_no`. This works only if the parts are cut at stable chapter borders. Fixed page ranges move when a page is added, and then every later part looks changed.

> 🔗 **Go deeper:** [Integrated vectorization with the Document Layout skill](#rag-ingestion/h-integrated-vectorization-with-the-document-layout-skill) · [The ingestion pipeline: event-driven, idempotent, replayable](#rag-ingestion/h-the-ingestion-pipeline-event-driven-idempotent-replayable) · [Pipeline hosting](#rag-ingestion/h-pipeline-hosting)

### Q333. Withdrawn guidance still quoted after deletion

> **Scenario.** A government agency removes 300 replaced guidance documents from SharePoint. Its RAG assistant keeps quoting them for weeks, and one quote reaches a minister's briefing. Why did the deletions never reach the index? How do you design detection of deletions and replaced versions into the pipeline?

> **The idea:** An index is a copy of the source. Deletions reach it only if something detects them and passes them on.

#### Architectural answer

**1. Root cause / core challenge**

The index is a copy of the source, and in this pipeline nothing told the copy about a withdrawal. Learn says the SharePoint in Microsoft 365 indexer, now generally available in API `2026-10-01`, finds deleted files, list items and pages on its next run.

So first find out which path you really run. Three common gaps explain weeks of old content:

- **Your own copy with no deletion policy.** Many teams export SharePoint to Blob through Microsoft Graph and index the blobs. Learn is clear that a blob indexer tracks changes but not deletions. It needs a soft delete policy (items are marked as deleted first), and that policy must exist from the first run. Documents deleted before that stay in the index even after a reset. Native blob soft delete detection is not supported when blob versioning is on, which records teams often turn on. With index projections, child chunks are removed only when a deletion policy notices that the parent was deleted.
- **"Withdrawn" was not a delete.** The files were moved to an archive library that the indexer still reads, or a status column changed to "Superseded" (replaced). The index knows nothing about status, so the old version can be found as easily as the new one.
- **The indexer stopped.** Delegated authentication (running as a user) needs a new sign-in when its token expires. Failed runs process no deletions, and nobody set an alert on the indexer status.

To prove it, query the index for each of the 300 parent documents by source path. Check each item in Graph. Then read the time of the indexer's last successful run.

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

1. **Remove the old content now.**
   - Delete the chunks of the 300 parents by key, as Learn advises when no deletion policy ran.
   - Until you have checked the removal, add a trusted filter that leaves out their parent IDs.
   - Remove any semantic cache entries and stored answers that cite them.
2. **Record the life stage, not only that a document exists.**
   - Add fields you can filter on to every chunk: `doc_id`, `version`, `status` (`current`, `superseded` or `withdrawn`), `is_current`, `superseded_by` and `effective_to`.
   - Put `is_current eq true` in the knowledge source's `baseFilter`, so no client can forget it. Learn says a request's `filterAddOn` is combined with it using AND and cannot replace it.
   - When v3 is published, set `is_current: false` on v2's chunks in the same transaction.
3. **Detect deletions on the path you really run.** For the built-in SharePoint indexer, rely on its deletion detection. But put it on a schedule and alert when a run fails.

For a copy in Blob, a change event sets `IsDeleted=true` on the blob. The data source uses `SoftDeleteColumnDeletionDetectionPolicy`. The blob is really deleted only after the indexer has removed its documents. If the index was built without a policy, rebuild it with one and switch over with an alias.

4. **Compare every night.** Compare the list of items now in the source, from Graph delta, with the list of parent keys in the index. Delete the ones with no source (orphans), and alert if there is ever more than zero.
5. **Add guardrails.**
   - Set a target (SLO) for the time from withdrawal to "can no longer be found".
   - Every day, withdraw a test marker document and check that search no longer finds it.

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
| Built-in SharePoint indexer | Deletion detection included, no copy | Connector limits: renamed folders count as new content, and SharePoint is reached over public addresses |
| Blob copy plus events | Full control, private networking | You handle deletes, ordering and comparison |
| Status fields instead of deletion | Keeps audit history; replacement is clearly shown | Every query path must use the filter, so put it in `baseFilter` |
| Nightly comparison | Finds missed events | Only as fast as its schedule; events handle the fast path |

#### Follow-up question and quick answer

> **Follow-up:** Freedom of information officers must still be able to search withdrawn guidance. Doesn't the `is_current` filter break that?
>
> **Quick answer:** Keep withdrawn chunks in an archive index, or keep them in the same index behind a separate knowledge source with no `is_current` filter. Give access to that source only to the officers' role. The public assistant's knowledge base never includes the archive source, and every archive answer shows its withdrawal date.

> 🔗 **Go deeper:** [Versions and effective dates: the policy that changed in June](#rag-chunking/h-versions-and-effective-dates-the-policy-that-changed-in-june) · [7. C#: the supersession job](#rag-chunking/h-7-c-the-supersession-job) · [The ingestion pipeline: event-driven, idempotent, replayable](#rag-ingestion/h-the-ingestion-pipeline-event-driven-idempotent-replayable)

### Q334. Index projections drop the permission fields

> **Scenario.** An HR assistant moves to integrated vectorisation with index projections. Now it returns salary band chunks to every employee. Each parent document has the correct group IDs, and built-in document-level access control is on. What did the splitting step drop? How do you test permission filtering before each release?

> **The idea:** When only chunks are searched, each chunk needs the permission fields. Permissions left on the parent protect nothing.

#### Architectural answer

**1. Root cause / core challenge**

The permissions stayed on the parent document, and the parent is no longer what gets searched. With `projectionMode` set to `skipIndexingParentDocuments`, only chunks are indexed. Learn says index projections need every child field mapped one by one.

Its SharePoint troubleshooting table says it clearly: in this mode the indexer skips field mappings for ACL (access list) fields. So the old `metadata_group_ids → GroupIds` field mapping did nothing. The ACL values had to be mapped from `/document/metadata_group_ids` in `indexProjections.selectors[].mappings`.

But the leak needs a second fault. In the generally available version, an empty `userIds` or `groupIds` field gives nobody access. If only the ACL values were lost, salary chunks would be invisible to everyone, HR included. If every employee sees them, the chunks are completely outside the built-in enforcement:

- **The new chunk index has no permission setup in its schema.** Integrated vectorisation set up in the portal creates a new index. Learn says the portal does not support loading ACLs. "Enabled" was true on the old index. But the new index has no `permissionFilter` fields, or `permissionFilterOption` is off. So nothing is filtered.
- **A wide permission was copied in.** Grants are combined with OR. If you map an `rbacScope` for a container that all staff can read, or fill `GroupIds` from a business field such as "audience: all staff", every chunk opens. Learn also says that from 8 March 2027, some indexers on preview API versions will fail with HTTP 400. These are the ones that write permission fields from anything other than connector metadata.
- **The app skips filtering.** The app uses elevated read (a mode that ignores permissions), or sends no user token to an index without built-in permissions.

To prove it, `GET` the chunk index definition and check `permissionFilterOption` and the `permissionFilter` settings. Run an elevated-read query that selects `UserIds` and `GroupIds` on the salary chunks. Then compare the number of results for a non-HR test user with and without the user token.

**2. Production architectural fix**

1. **Stop the leak.**
   - Remove the HR knowledge source from the knowledge base, or delete the salary chunks.
   - Empty any semantic cache.
   - Take the retrieval traces to list who saw which chunks, for the data protection review.
2. **Fix the schema.**
   - Declare `UserIds` and `GroupIds` as `Collection(Edm.String)` with `permissionFilter` set to `userIds` and `groupIds`. Make them filterable, set `retrievable: false`, and set `permissionFilterOption: "enabled"`.
   - Keep `parsingMode: "default"`, because special parsing modes are not supported when permissions are loaded.
3. **Fix the projection.** Map the ACLs and the source path onto every chunk.
4. **Fill in the old data.**
   - Call Resync with `"options": ["permissions"]`, then run the indexer. Learn says this works out permission fields again on projected chunks without processing the content again.
   - Resync needs `metadata_spo_item_path` on each record. Chunks without it need a reset and a full reprocess.
5. **Check every release.**
   - **Lint (automatic check).** Every `permissionFilter` field must be mapped in every selector, from `metadata_*` sources only.
   - **Completeness.** Count, with elevated read, the chunks whose parent has ACLs but whose own ACL fields are empty. The count must be zero.
   - **Behaviour.** Test users cover each role: an HR pay analyst, a normal employee, a line manager, a contractor and a user with no groups. Test marker documents carry unique phrases at each sensitivity level. Each test calls the real search path with the user's `x-ms-query-source-authorization` token. It checks that the analyst finds each marker and that every other role gets zero hits.

```json
"mappings": [
  { "name": "content",                "source": "/document/pages/*" },
  { "name": "metadata_spo_item_path", "source": "/document/metadata_spo_item_path" },
  { "name": "UserIds",                "source": "/document/metadata_user_ids" },
  { "name": "GroupIds",               "source": "/document/metadata_group_ids" }
]
```

**3. Key trade-offs**

- **Built-in ACL filtering:** Search expands groups at query time through Graph. In return it supports only the listed parsing modes and features. For example, Learn lists the enrichment cache, Custom Web API skills and the knowledge store as not supported with SharePoint ACL loading.
- **Security filters built by your app:** they work with any API. You must expand groups and build the filter yourself, and one missing part leaks everything.
- **Resync of permissions only:** fast and cheap, but it cannot fix records that are missing their source path.
- **Tests that each role is refused:** releases are slower, but this is the only check that catches a schema mistake before users do.

#### Follow-up question and quick answer

> **Follow-up:** Why not have the chunking skill copy the parent's ACL into the text of each chunk, so the model can see who may read it?
>
> **Quick answer:** Text does not enforce anything. The model cannot filter results, and once the chunk is in the prompt it has already leaked. Permission values belong only in specially marked fields filled from connector metadata. Learn's enforcement rules say any other source for those fields is not supported.

> 🔗 **Go deeper:** [5. Built-in document-level access control](#rag-memory-security/h-5-built-in-document-level-access-control) · [Leak tests: prove it, continuously](#rag-memory-security/h-leak-tests-prove-it-continuously) · [8. Leak tests with canaries](#rag-memory-security/h-8-leak-tests-with-canaries)

### Q335. Matter revocation lags behind indexed ACLs

> **Scenario.** A law firm removes a lawyer from a client case at 10:00. At 16:00, its Foundry IQ assistant still answers her from that case's documents, even with built-in access lists enforced and her delegated token used. Why is removal not immediate? How do you close the gap for very sensitive cases?

> **The idea:** Indexed permissions are a copy taken at a point in time. Removing someone at the source doesn't update the copy at once.

#### Architectural answer

**1. Root cause / core challenge**

Built-in enforcement checks her identity against a copy of the permissions, not against SharePoint. Learn says clearly that permission refresh "doesn't provide immediate revocation or a corpus-wide freshness SLA" (no promise of how fast). How long the gap lasts depends on how she was removed:

- **Site or library permissions changed.** For SharePoint, Learn says changes at site, library, list and drive root level are not handled by incremental processing (processing changes only). They need a permissions resync or a document reset. Without one, she still has access at 16:00, and nothing will change by itself.
- **ACLs on single items changed.** These are picked up after the change notice arrives and an indexer run succeeds. The shortest schedule is five minutes, and Learn says the interval is not a deadline for removing access.
- **An Entra group or SharePoint site group changed.** The index does not change at all. Search expands groups at query time, through Graph for Entra groups and through the registered app for `spg:` site groups. Learn says membership lookup has its own delay and caching, and it does not publish how long.

Her token only says who she is. The stored permissions are what let her in. Her conversation history and any shared semantic cache can also answer without a new search.

To prove it, run an elevated-read query that selects `UserIds` and `GroupIds` on the matter's chunks. Check the indexer's last successful run, and trace whether the answer came from search or from conversation history.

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

1. **Make the wall register (the list of who is blocked) the authority at request time.**
   - The firm's ethical wall or matter system, not the index, decides access to a matter. (An ethical wall keeps some staff away from a case.)
   - Before each search, the app reads the user's current matters, cached for a few seconds. It sends `search.in(matter_id, '...')` as a `filterAddOn` built on the server, combined with AND with the built-in ACLs.
   - Learn notes that `filterAddOn` narrows results and is not a permission control. So it is a second lock, not a replacement. Every chunk needs a `matter_id` copied onto it.
2. **Add a short-lived deny list for removals.** A removal event writes a deny entry for this user and matter, and the filter applies it at once. It expires only after the comparison job shows that the index no longer gives her access.
3. **Update the copy when the event happens.**
   - Apply the SharePoint change.
   - For changes at site or library level, call Resync with `"options": ["permissions"]`, or reset the matter's documents.
   - Watch the run until it finishes, then check with elevated read.
4. **For very sensitive matters, check live at the source.** Before writing the answer, check each reference against SharePoint with her delegated token through Graph. Drop anything she can no longer read, and refuse if the check fails.
   - The other choice is the remote SharePoint knowledge source, which Learn lists as preview. It searches through the Copilot Retrieval API using the user's token. Learn still says it does not promise removal with zero delay.
5. **Clear saved results.** End or cut her conversations that cited the matter. Remove semantic cache entries tagged with that `matter_id`.
6. **Measure it.** Every day, remove a test user from a test matter and keep checking until access is refused. Track the p99 of the time until refusal, and alert when it is too long.

**3. Key trade-offs**

| Control | Closes | Cost |
| --- | --- | --- |
| Wall register filter | Matter access, within the register's cache time | You depend on the register; refuse requests when it is down |
| Deny list | The gap until the copy catches up | You must manage and audit the entries |
| Live Graph check | Old item permissions on very sensitive matters | One call per reference, which adds latency and risks Graph throttling |
| Remote SharePoint source | No copy to update | Preview, fewer ways to customise the index |

#### Follow-up question and quick answer

> **Follow-up:** Why not just run the indexer every five minutes?
>
> **Quick answer:** Five minutes is the shortest schedule, not a promise. Runs can overlap and be skipped. A repeating run does not ask for a full permissions resync. Group membership is cached outside the index. You would pay for constant processing and still have no promise about removal. Put the authority in the request path, and treat the index as a first filter that can be out of date.

> 🔗 **Go deeper:** [The security-trimming pattern](#rag-cheatsheet/h-the-security-trimming-pattern) · [Security trimming: filter in the query](#rag-memory-security/h-security-trimming-filter-in-the-query) · [Agentic retrieval in Foundry IQ (Azure AI Search)](#rag-agentic-graphrag/h-agentic-retrieval-in-foundry-iq-azure-ai-search)

### Q336. Small chunks miss prerequisites, large chunks lose recall

> **Scenario.** A software documentation assistant with 200-token chunks finds exact text but misses conditions stated two paragraphs earlier. With 1,500-token chunks, recall in the top five drops by 20%. Do you use parent-child search, overlap, splitting by meaning or late chunking? What test decides it?

> **The idea:** Small chunks match precisely but lose context. Large ones keep context but match less well. Test methods on your own questions.

#### Architectural answer

**1. Root cause / core challenge**

The two sizes fail in different ways.

- **At 200 tokens**, the chunk with the steps matches the question well. The prerequisite (what you must do first: "Before you begin, enable SSO and create an admin role") is in a different chunk. Its wording is nothing like the question. It is never found, so the steps fail at step one.
- **At 1,500 tokens**, one vector must stand for prerequisites, steps, limits and troubleshooting together. The embedding becomes an average of several topics, so it matches any one question less exactly. That is the 20% loss in recall@5 (how often the right chunk is in the top 5).

The real need is to **match on small pieces but answer from the whole section around them**. The piece you search and the piece you give the model should be two different things.

To prove it, label 100–200 test questions with two correct passages each: the *answer passage* and the *prerequisite passage*. Measure recall@5 for each passage separately at both sizes. Then check how often both are under the same heading. If most are, the section is your natural parent.

**2. Production architectural fix**

1. **Reduce the harm without re-indexing.** For each found chunk of 200 tokens, also fetch the one or two chunks before it in the same section. Every chunk needs a `section_id` and a position number (shape only: add them in your own chunker or a custom skill).
2. **The lasting fix: parent and child by section.** Split on headings. Use Markdown from the Document Layout skill, or Content Understanding semantic chunking, which Learn lists as generally available in the `2026-10-01` API. Embed child pieces of 200 tokens. Return the whole parent section, up to an illustrative 1,200 tokens.

Index projections can repeat parent fields such as `parent_id` and the title on every child. Set `projectionMode` to `skipIndexingParentDocuments` for this. Learn notes that there are no joins at query time. So the orchestrator looks up the parent text. It removes repeats when several children come from the same section.

3. **Keep prerequisites attached.** At loading time, take out the "Before you begin" blocks and add them as a short start to every child in that section. Then the prerequisite cannot be lost, even when the section is long.
4. **Reject the other options, with evidence:**
   - **Overlap** cannot join two distant paragraphs. Learn's Text Split skill requires `pageOverlapLength` to be less than half the page length, so at 200 tokens you carry over under 100 tokens. Learn's general starting point is 512 tokens with 25% overlap.
   - **Semantic chunking** cuts where the topic changes. A prerequisite *is* a change of topic, so it is likely to cut exactly where you do not want a cut.
   - **Late chunking** (Günther et al., "Late Chunking") embeds the whole document first, then combines the token vectors for each chunk. This makes the vector of 200 tokens aware of its context, but the model still receives only 200 tokens of text. It also needs an embedding model that gives output for each token. The Azure OpenAI embeddings API returns one vector per input, so you would have to host your own model and query vectoriser. I found no built-in support on Learn.
5. **Decide with an evaluation.** Run three versions against the current setup: fetching neighbours, parent and child, and parent and child plus attached prerequisites.

| Metric | Why |
| --- | --- |
| Recall@5 of the answer passage and of the prerequisite passage | Did search find both? |
| Answer correctness, including "mentions the prerequisite" | LLM judge plus a weekly sample checked by people |
| Tokens per answer, p95 latency | Parents add context cost |

Pick the cheapest version that passes the correctness level, and keep the evaluation as a CI gate.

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

- **Parent and child** gives the best correctness, but more tokens per answer and an extra lookup store that you must keep matching the index.
- **Fetching neighbours** needs no re-index. It ignores structure and can pull in the end of the section before.
- **Attached prerequisites** are cheap and exact, but only as good as the way you find the "Before you begin" blocks.
- **Late chunking** improves ranking, not context. Test it only if you already plan to host embeddings yourself.

#### Follow-up question and quick answer

> **Follow-up:** Most of your articles are under 2,000 tokens. Why not just return the whole article?
>
> **Quick answer:** For short articles, do exactly that: the article is the parent. Use a token limit, and for longer articles use the section as the parent. Let tokens per answer and the correctness score set the limit, not your feeling.

> 🔗 **Go deeper:** [Strategy 5: parent-child (small-to-big)](#rag-chunking/h-strategy-5-parent-child-small-to-big) · [Strategy 6: late chunking](#rag-chunking/h-strategy-6-late-chunking) · [9. Measuring it: the golden-set check](#rag-chunking/h-9-measuring-it-the-golden-set-check)

### Q337. Fourteen regional copies crowd out the answer

> **Scenario.** A broadband company's index holds the same router fixing article in 14 almost identical regional versions. The top five results are often five copies of one article. They push out the passage that answers the question, and tokens per answer have doubled. How do you fix this at loading time and search time?

> **The idea:** Relevance ranking doesn't aim for variety. Near-copies all score well and can fill every top place.

#### Architectural answer

**1. Root cause / core challenge**

Relevance ranking does not care about variety. Fourteen copies that differ only by a phone number or one regional step get almost the same BM25, vector and semantic ranker scores. So the top results just return the same article five times.

The passage that really answers the question is often a regional step or a different article. It lands at rank 6 or lower and never reaches the model. The context window fills with repeats, so tokens per answer double while useful evidence goes down.

The built-in duplicate removal does not help. In agentic retrieval, Learn says duplicates do not use up the `maxOutputDocuments` limit, but that counts different documents. Fourteen regional copies are fourteen different documents with different keys.

To prove it:

- Group the top 20 results for each test query into clusters of near-identical text (shingle Jaccard similarity, which compares shared short word groups). Work out **distinct@5**, the number of really different articles in the top 5.
- Measure the share of context tokens that are near-copies.
- Check how often the correct passage is at ranks 6–20.

**2. Production architectural fix**

1. **First reduce the harm at query time.**
   - Filter first by the user's region from their profile, for example `region eq 'north' or region eq 'all'`. That alone turns 14 candidates into one or two.
   - Fetch the top 30, keep only the best-scoring member of each cluster (preferring the user's region). Then fill five places with MMR (a method that picks results that differ from each other), so each new chunk adds something new.
   - I found no built-in way on Learn to join similar results or use MMR in Azure AI Search. So do this in the orchestrator, and check the current docs before you rely on that.
2. **Fix it at loading time.**
   - Find near-copies with MinHash over word shingles plus locality-sensitive hashing (a fast way to find likely pairs). Then confirm with exact Jaccard or embedding cosine similarity. The thresholds are illustrative, so tune them on labelled pairs.
   - Give each cluster a `canonical_id`. Index one main (canonical) body, plus small **delta chunks** for what really differs by region, each tagged with a `regions` list field.
   - The index fields are `canonical_id` (filterable, facetable), `regions` (filterable `Collection(Edm.String)`) and `is_canonical`.
3. **Connect it to Foundry IQ.** On a search index knowledge source, store `is_canonical eq true or regions/any(r: r eq 'all')` as the stored base filter. This is the `baseFilter` property. Learn shows the stored filter in preview examples, so check that your API version supports it. Add the user's region on each request with `knowledgeSourceParams.filterAddOn`, which Learn says is combined with `baseFilter` using AND.
4. **Fix the source.** Give the content team a template with a shared body and regional versions. Make loading reject a new article that is very similar to an existing one, unless it names its main article.
5. **Add guardrails.** Put distinct@5 and tokens per answer on the RAG dashboard, and alert when distinct@5 drops after new content is loaded.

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
| Filter by region first | Removes most copies in one step | Needs a reliable region on the profile |
| Join at query time plus MMR | No re-index, works today | Some extra milliseconds, and fetching more means more reranking |
| Main body plus differences | Smaller index, cleaner evidence | Taking out differences can lose a real regional one |
| Check at loading | Stops the problem coming back | More work for authors |

#### Follow-up question and quick answer

> **Follow-up:** You do not know the user's region, for example a guest in web chat. What do you return?
>
> **Quick answer:** Return the main body, and list the regional differences as short labelled notes ("In the north region, the reset button is on the rear"). If a difference changes the fix, ask one question to clarify. Do not guess.

> 🔗 **Go deeper:** [15. Deduplication and diversity (MMR)](#azure-rag-patterns/h-15-deduplication-and-diversity-mmr) · [Metadata: what goes on the back of the card](#rag-chunking/h-metadata-what-goes-on-the-back-of-the-card) · [Pre-filtering vs post-filtering](#rag-chunking/h-pre-filtering-vs-post-filtering)

## Retrieval and grounding with Foundry IQ agentic retrieval (Q338–Q343)

Retrieval finds the passages the model will use. **Grounding** means the answer is based on them.

### Q338. Choosing reasoning effort per shopping query

> **Scenario.** A shop moves its shopping assistant from one hybrid search to a Foundry IQ knowledge base at medium reasoning effort. Answer quality rises 12 points. But p95 search time jumps from 400 ms to 4.5 s, and planning tokens double the bill. How do you choose minimal, low or medium effort per query?

> **The idea:** More **reasoning effort** adds planning steps before search. It can improve answers, at the price of time and tokens, so choose per query.

#### Architectural answer

**1. Root cause / core challenge**

Medium effort adds model steps, one after another, in front of a search that used to take one step. Learn describes the levels in the generally available `2026-10-01` API:

- **`minimal`** skips planning by a model and searches all candidate sources.
- **`low`** runs one pass of LLM planning and source selection.
- **`medium`** searches deeper, and adds a semantic classifier that decides whether one more round is needed. Only one retry is allowed, and a second round adds input tokens that you pay for.

Planning tokens are on the Azure OpenAI bill. Search and reranking tokens are billed separately by Foundry IQ. Answer synthesis (writing the answer) is a separate choice with its own cost.

The gain of 12 points is an average. It almost certainly comes from questions with several parts that depend on the conversation. An example is "waterproof boots in a wide fit that arrive by Friday and suit muddy walks".

Questions like "store hours in Leeds" gain nothing, but they still pay the full medium cost. The p95 is set by requests that take the second round.

To prove it:

- Label test questions by type, and score each type at all three levels.
- Turn on `includeActivity`. The activity list reports `elapsedMs` for each step and records `modelQueryPlanning` and `agenticReasoning` entries.
- Measure how often the second round runs.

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

1. **Set effort on each request.** The request value replaces the knowledge base default. Learn advises setting it yourself and not relying on a service default. Make `low` the default and use `medium` only for the question types that need it.
2. **Route with a cheap classifier.** Start with simple rules (length, words like "and", comparison words, references to earlier turns), then a small model if needed.
   - **minimal** for simple lookups with one goal. Learn says minimal rejects `messages`, so send the question, already rewritten, as one semantic intent.
   - **low** for questions with several parts or that depend on the history.
   - **medium** for comparisons and open research.
3. **Reuse plans.** For very common questions, save the subqueries (smaller searches) that the planner made (the activity log shows them). Use them again later as `intents` at `minimal`. This is your own cache, not a product feature. So key it on the cleaned question plus the catalogue version.
4. **Use a cheaper planning model.** The generally available version supports smaller planning models such as `gpt-5-mini`, `gpt-5-nano` and `gpt-5.4-nano`. Test whether the planning stays good.
5. **Limit every call.** Use `maxRuntimeInSeconds` (10–600) and `maxOutputSizeInTokens` (at least 5,000). Keep few sources. In `2026-10-01`, `low` picks up to 3 sources by default and `medium` up to 5.
6. **Watch the platform options.** `auto` (preview, not in `2026-10-01`) starts with a light pass and goes higher if needed. Compare it with your router, but do not put a preview feature on the main path. Medium is available only in some regions.
7. **Measure per level.** For each question type and effort level, track quality, p50 and p95, planning tokens and search tokens. Give each type its own latency target.

**3. Key trade-offs**

| Effort | Latency and cost | Quality risk |
| --- | --- | --- |
| minimal | Lowest, with no planning model | Does not split questions into parts. It also queries every source, which costs many parallel searches |
| low | One model call | Can choose the wrong sources |
| medium | Highest, with a second pass now and then | Best on hard questions |
| Your own router | You must maintain the classifier | Wrong routing lowers quality silently, so check samples |

#### Follow-up question and quick answer

> **Follow-up:** Why build a router when `auto` exists?
>
> **Quick answer:** `auto` is a preview and is not in the generally available `2026-10-01` version. So it can change without your control, and you cannot see exactly why it went to a higher level. Run it against your router on the same golden set. If it is as good on quality and cost when it becomes generally available, remove your router.

> 🔗 **Go deeper:** [Agentic retrieval in Foundry IQ (Azure AI Search)](#rag-agentic-graphrag/h-agentic-retrieval-in-foundry-iq-azure-ai-search) · [Iterative retrieval budgets](#rag-agentic-graphrag/h-iterative-retrieval-budgets) · [Model routing and cascading](#rag-multimodal-latency/h-model-routing-and-cascading)

### Q339. Cup-final fan-out hits semantic ranker limits

> **Scenario.** During a cup final, a betting company's agentic search pipeline runs parallel sub-searches across five knowledge sources. It starts failing with limit errors from the search service, though CPU and storage look idle. Which limit per search unit is it hitting? Do you add copies, send fewer sub-searches or lower effort?

> **The idea:** Each sub-search needs ranking, and the ranker can only handle so many at once. Fan-out multiplies that load.

#### Architectural answer

**1. Root cause / core challenge**

The slow point is how many requests the semantic ranker can run at once, not the search index. In agentic retrieval, every subquery is reranked by meaning. Learn's limits page says the semantic ranker uses a queue:

- When the limit of requests running at once is reached, new requests wait in the queue.
- When the queue is full, requests are rejected and must be tried again.

Both limits are **per search unit (SU)**: on S1, 3 running and 6 waiting; on S2 and S3, 4 and 8. Serverless gets 4 and 8 per service. Learn adds that the ranker capacity of the region also limits throughput. The `2026-10-01` API applies these ranker limits to agentic retrieval over search indexes.

The maths (illustrative): S1 with 2 replicas × 1 partition is 2 SU, which gives 6 running and 12 waiting ranker calls. One question at `minimal` with two intents across five sources is about 10 subqueries to rerank.

So one user question almost fills the service, and one goal in a match produces thousands of questions. CPU and storage look idle because the ranker is full, not the index. Then retries at fixed times turn a peak into a storm.

To prove it:

- Throttled (rejected for load) queries go up in the portal while query latency stays flat.
- Search responses return 206 (partial result) with source failures recorded, or 429 or 503 errors.
- In the activity log, failed entries are more than successful ones once the searches running at once go above about 6 × SU.

**2. Production architectural fix**

1. **Reduce the fan-out now (minutes).** (Fan-out means one request becomes many.)
   - Learn says `minimal` searches all candidate sources. In the generally available version you cannot leave out a source per request: `alwaysQuerySource: false` does not leave it out. So send live-match traffic to a separate **live events knowledge base** that holds only the 1–2 sources it needs. Knowledge bases are cheap to create, and you switch with a setting.
   - Change `medium` to `low`. That removes the possible second round, and in `2026-10-01` low picks up to 3 sources by default.
2. **Fail gently.**
   - Set `failOnError: false` on sources that are not critical, so a partial result still gives an answer.
   - Retry with a capped, growing wait with random delay, and a limit of retries per request. Obey `Retry-After` if the response has one (check whether it does).
   - Put a circuit breaker in front of the knowledge base.
3. **Cache popular questions.** During a match, the same questions repeat ("is extra time included in the 90-minute market?"). Cache search results with a short TTL, keyed on the question and the market version.
4. **Add capacity before the event, not during it.** Learn says scaling can take from minutes to several hours. SU is replicas × partitions, and the ranker limit is per SU, so both add ranker places. But replicas (copies) are the right choice, because they also add query throughput and availability, while partitions add storage and indexing. Add replicas the day before. Ask support in advance to raise the ranker limit (Learn says you can), and scale down after.
5. **Guardrails.** Load-test with the real fan-out ratio. Plan capacity as peak questions per second × reranked subqueries per question, against the ranker limits per SU. During events, alert on any throttled queries.

```bash
# Shape only: scale replicas ahead of the event, then check the result
az search service update --name sb-search --resource-group rg-live \
  --replica-count 6
az search service show --name sb-search --resource-group rg-live \
  --query "{replicas:replicaCount, partitions:partitionCount, state:provisioningState}"
```

**3. Key trade-offs**

- **More replicas** give the most spare room, but you pay for every SU-hour. You also have to plan them ahead, because they arrive too slowly to react during a match.
- **A smaller knowledge base** works at once and is cheap, but can miss an answer that is in a removed source. Send those questions to the full knowledge base after the event.
- **Lower effort** means fewer reranks and model calls, but lower quality on hard questions.
- **Partial results** keep the service running, but the answer may be weaker. Tell the user when a source was skipped.

#### Follow-up question and quick answer

> **Follow-up:** Would Serverless have avoided this?
>
> **Quick answer:** Not by itself. Learn lists Serverless semantic ranker limits per service (4 running, 8 waiting), so a fan-out to five sources can still fill it. Serverless removes manual scaling of replicas and partitions. But control of fan-out, caching and backoff still decide whether the service survives the final.

> 🔗 **Go deeper:** [429s, Retry-After and backoff with jitter](#rag-multimodal-latency/h-429s-retry-after-and-backoff-with-jitter) · [Agentic retrieval in Foundry IQ (Azure AI Search)](#rag-agentic-graphrag/h-agentic-retrieval-in-foundry-iq-azure-ai-search) · [Q315. Retry-After keeps the PTU backend tripped](#sa-m07/h-q315-retry-after-keeps-the-ptu-backend-tripped)

### Q340. Planner skips the treasury-policy knowledge source

> **Scenario.** A pension provider's knowledge base has eight knowledge sources. Questions that need the treasury policy source answer "no relevant information" about half the time, but a direct search finds the passage at once. What is the query planner doing? How do you fix source descriptions, source limits and per-request source controls?

> **The idea:** The **query planner** chooses which sources to search. If it never picks one, its content can't be found.

#### Architectural answer

**1. Root cause / core challenge**

The planner never queries the treasury source, so it has nothing to find. At `low` and `medium` effort, an LLM chooses some of the sources. In the generally available `2026-10-01` API, Learn says the planner picks **up to 3 sources by default at `low` and up to 5 at `medium`**.

These are planner defaults, not fixed limits, and sources marked as required can raise them.

With eight sources, treasury policy must compete for three or five places. Learn lists what the planner sees: the knowledge source **name**, its **description**, and the knowledge base's **`retrievalInstructions`**. Suppose the treasury source is called `ks-fin-03` and described as "finance policy documents".

The sources for investments, funding and governance have similar unclear descriptions. Then a question about "the liquidity buffer for LDI collateral calls" is like tossing a coin. That matches the 50% miss rate.

A direct search works because it skips the choosing step.

To prove it:

- Turn on `includeActivity` and record which sources were queried for each request.
- Work out **selection recall** (how often the right source is picked) on test questions labelled with their correct source.
- Expect the treasury source to be picked for about half of its questions.

```mermaid
flowchart LR
  Q["Treasury question"] --> P["Planner reads names,<br/>descriptions, instructions"]
  P --> S["Selects 3 of 8 sources"]
  S --> H{"Treasury<br/>selected?"}
  H -->|"yes"| A["Grounded answer"]
  H -->|"no"| N["No relevant information"]
```

**2. Production architectural fix**

1. **Force the source where you know it is needed.** When your intent tagger marks a treasury topic, send that source in `knowledgeSourceParams` with `alwaysQuerySource: true`. Learn says only a clear `true` makes a source required, and `false` does not leave it out.
2. **Rewrite the descriptions as rules for routing.** For each source, state what it contains and what it does not. Add sample questions, and key terms and short forms (LDI, collateral, hedging, cash management). Say how it differs from the most similar source. Write all eight together so they do not overlap.
3. **Add `retrievalInstructions`** to the knowledge base. Learn says they guide which sources the planner picks or skips, and that they work like a prompt. For example: "Questions on liquidity, collateral, hedging or cash management must use treasury-policy."
4. **Use fewer sources.** Join sources that overlap (Learn's cost advice also recommends fewer sources). Or split into two knowledge bases, one for member-facing content and one for internal policy, and route between them in the application. Most tiers allow 10 sources per knowledge base, but using them all makes choosing harder.
5. **Add a fixed fallback.** If a `low` request returns nothing useful, try once more at `minimal`, which searches all candidate sources. That costs more parallel searches, so do it only when you would otherwise say "no answer".
6. **Check every change.** Run selection recall in CI on every change to descriptions or instructions. Alert on the rate of "no relevant information" for each topic.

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

*Shape only: the request body follows the description for `2026-10-01`. Check the current retrieve reference.*

**3. Key trade-offs**

| Setting | Gain | Cost |
| --- | --- | --- |
| `alwaysQuerySource` | Predictable | Needs your own tagger, and adds a source to every marked call |
| Better descriptions and instructions | Fixes the root cause | Still based on chance, so it needs the CI evaluation |
| Raise to `medium` | 5 places instead of 3 | More latency and planning cost, still not guaranteed |
| Fewer sources or split knowledge bases | Easier choice for the planner | Content must move, plus routing in the app |
| Fallback at `minimal` | Catches misses | Extra latency and searches when there was no answer |

#### Follow-up question and quick answer

> **Follow-up:** Can a caller also stop a source from being queried, for example to keep internal treasury policy out of member-facing answers?
>
> **Quick answer:** Not with `alwaysQuerySource: false`, which Learn says does not leave a source out. `neverQuerySource` is not part of the generally available version. Enforce that border with separate knowledge bases or document-level permissions, not with hints to the planner.

> 🔗 **Go deeper:** [2. Agentic retrieval: calling a knowledge base](#rag-agentic-graphrag/h-2-agentic-retrieval-calling-a-knowledge-base) · [Query routing](#rag-agentic-graphrag/h-query-routing) · [Q304. Assistants threads to Responses and Foundry IQ](#sa-m07/h-q304-assistants-threads-to-responses-and-foundry-iq)

### Q341. Rewriting follow-ups from chat history

> **Scenario.** A university's student help assistant answers first questions well. But follow-ups such as "and for part-time students?" find irrelevant chunks, because the follow-up is searched on its own. How do you rewrite queries using chat history? When does agentic search's history-aware planning replace your own rewriter?

> **The idea:** Search has no memory. A follow-up must be rewritten into a full question before it is searched.

#### Architectural answer

**1. Root cause / core challenge**

The search has no memory, but the question depends on memory. "And for part-time students?" has no subject. The subject, say "when is the second tuition instalment due", is two turns back.

On its own, the question's vector lands near every chunk about part-time study: timetables, visa rules, library hours. BM25 matches only "part-time". The model then answers the right question from the wrong chunks.

Or it answers for full-time students from chunks that look right.

First turns are complete on their own. Every turn that depends on context fails, whether through pronouns ("it"), left-out words or corrections.

To prove it:

- Label each logged turn as first or follow-up. Compare the top reranker scores and thumbs-down rates. Follow-ups show a gap that first turns do not.
- Take 100 follow-ups and have a person write each as a complete question on its own. Run both the raw and the rewritten versions through the same search. Compare recall@5 against labelled chunks. The difference shows how much you can gain.
- Read the trace. If the search text is exactly the raw user message, you have found the bug.

**2. Production architectural fix**

1. **Add a rewrite step (condense step).** Before search, a small, cheap model deployment turns recent history plus the new message into a complete query. Send the last few user turns and a one-line summary of the last answer, not the whole transcript. Tell it to replace pronouns, keep every key item (programme, campus, year, fee type), never answer, and return the message unchanged when it is already complete. Use structured output with `standalone_query`, `entities` and `is_followup` fields. Then a change of topic does not carry old items into a new search.
2. **Protect against a bad rewrite.** Run the rewrite as the main query and the raw message as a second query, then combine the rankings. If a rewrite drops "part-time", the second query softens the damage.
3. **Log the rewrite** next to the raw message and the found IDs.
4. **Know when agentic retrieval replaces it.** Learn says Foundry IQ query planning "can use chat history for additional context" and handles questions that depend on earlier turns. At `low` or `medium` effort, the retrieve action accepts a `messages` list or semantic intents, not both, and the planning model writes the subqueries. On those routes, send a limited amount of history in `messages` and remove your rewriter. Two models that rewrite the same question one after another add latency, and give a second chance to lose a key item. At `minimal` effort, Learn says retrieval rejects `messages` and takes `intents`. The older `2026-04-01` version "doesn't maintain a running messages transcript" either. On those routes your rewriter still produces the intent. If an agent calls the knowledge base through its MCP tool, the agent's model writes the tool's query. So that model is your rewriter. Evaluate it in the same way.
5. **Evaluate follow-ups separately.** Build a golden set with several turns: the start of the conversation, the follow-up, and labelled correct chunks. Report recall@5 and groundedness for follow-up turns on their own line, and block releases on it. First turns are most of the traffic, so one mixed score hides this failure.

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

This is shape only, so check the current retrieve reference. In your evaluation, check that the planned subqueries in the activity log contain both "part-time" and "instalment".

**3. Key trade-offs**

| Option | Gain | Cost |
| --- | --- | --- |
| Own rewriter, one hybrid search | The latency of one small call; works at `minimal` effort | You own the prompt, its evaluation and the risk of a lost item |
| Agentic retrieval with `messages` | No rewriter to maintain; also splits follow-ups with several parts | Planner tokens and latency on every turn, even easy ones |
| Raw plus rewritten query, combined | Still works if the rewrite is bad | Search and rerank cost of two queries |

#### Follow-up question and quick answer

> **Follow-up:** Why not embed the whole conversation instead of rewriting?
>
> **Quick answer:** One vector for a whole transcript mixes every topic into an average. So it finds what the conversation was mostly about, not the current question. Long transcripts can also go over the input limit of the embedding model. History belongs in the rewriter or the planner. The embedding needs one clear question that is complete on its own.

> 🔗 **Go deeper:** [Query transformation: fix the question before you search](#rag-hybrid-rerank/h-query-transformation-fix-the-question-before-you-search) · [Agentic retrieval in Foundry IQ (Azure AI Search)](#rag-agentic-graphrag/h-agentic-retrieval-in-foundry-iq-azure-ai-search) · [Short-term memory: window, summary and budget](#rag-memory-security/h-short-term-memory-window-summary-and-budget)

### Q342. Why RAG still beats a million-token prompt

> **Scenario.** Models now accept a million tokens. A consulting firm's CTO asks why it still runs RAG over 600,000 tokens of contracts, instead of sending everything with prompt caching. Make the case on accuracy, lost-in-the-middle effects, latency, cost and permissions, and say what you decide.

> **The idea:** Fitting into the model's window doesn't mean being used well. Cost, delay and permissions also grow with what you send.

#### Architectural answer

**1. Root cause / core challenge**

It is a fair question. The answer is this: fitting in the window does not mean being used well. Also, cost, latency and permissions all grow with the size of the document set, not with the size of the question.

- **Accuracy.** A research paper, "Lost in the Middle: How Language Models Use Long Contexts" (Liu et al., 2023), studied this. Models do best when the relevant text is at the start or end of the input. They do worse when it is in the middle. Newer models do better, but you must measure that, not assume it. In a prompt of 600,000 tokens, almost every clause is in the middle. Contracts are also hard for long context. With 200 almost identical indemnity (compensation) clauses, it is easy to quote the limit from the wrong client's contract.
- **Latency.** The time to read the input grows with the number of input tokens. A cache hit cuts it, but a miss pays all of it.
- **Cost.** Learn says cache reads are billed at a discount on input pricing, not for free. On GPT-5.6 and later, you can also pay for cache writes. In-memory caches are usually cleared after 5 to 10 minutes without use. On GPT-5.6, `prompt_cache_options.ttl` sets a minimum lifetime of 30 minutes by default, or 12 hours on supported deployments. Every change to a contract changes the prefix from that point on and forces a new write. Compare 600,000 input tokens with a RAG call of about 12,000 (illustrative): that is 50 times more tokens per call, cached or not.
- **Permissions.** One prompt has one audience. Anyone who can call the assistant can get any clause from every client's contract. Consulting firms keep confidentiality walls between clients, and long context removes them.
- **Citations and updates.** RAG knows which chunks it supplied, so citations can be checked. A new contract means re-indexing one document, not a new prefix of 600,000 tokens.

To prove it, build 200 test questions with the place of the evidence labelled. Run both designs. Group the accuracy by where the evidence was in the long prompt. Record p95 time to first token and cost per answer.

**2. Production architectural fix**

1. **Keep RAG as the default for questions across the whole set, with more context.** Find whole sections rather than small pieces, using parent and child retrieval. Give the model a larger evidence budget, with the strongest evidence first. The million-token window makes RAG more forgiving. It does not replace it.
2. **Use long context to read one document in depth.** When a user opens one contract ("check this agreement against our playbook"), check their access. Then load the whole contract after the fixed instructions. Several questions about the same contract reuse that prefix, which is exactly what prompt caching rewards.
3. **Route by intent.** A question across the set goes to RAG. A named document goes to long context. A counting question ("how many contracts have uncapped liability?") goes to a table of extracted clauses, as in [Q343](#sa-m07/h-q343-routing-aggregate-questions-to-a-governed-query-path).
4. **Enforce permissions on both paths.** Use search filtered by permissions for RAG, and an access check for the document before you load long context.
5. **Run the comparison again with each new model generation.** Base the decision on the golden set: accuracy by evidence position, cost per answer and p95 latency. The point where one design becomes better than the other moves, so measure again.

**3. Key trade-offs**

| Design | Wins | Loses |
| --- | --- | --- |
| Everything, every call, cached | No search to build; good for joining facts across documents | Accuracy for text in the middle, permissions, cache misses after edits, input tokens per call |
| RAG with more found context | Cost and latency per call, filtering per user, citations you can check | Search can miss; you need chunking and evaluation work |
| Long context per document | Deep reading of one contract, sessions that use the cache well | Only one document at a time |

Choose differently if the set is small, has one audience and is rarely edited. Then caching the whole set can win, so test it.

#### Follow-up question and quick answer

> **Follow-up:** Windows keep growing and prices keep falling. When does your answer change?
>
> **Quick answer:** Two things must be true. On the golden set, accuracy with full context matches RAG at every evidence position. And the cost difference per answer no longer matters at our volume. Even then, permissions do not change by themselves. A prompt has one audience, so we would need a separate set for each audience.

> 🔗 **Go deeper:** [RAG vs long context vs fine-tuning](#rag-vs-long-context) · [The cost and latency maths, worked](#rag-vs-long-context/h-2-the-cost-and-latency-maths-worked) · [Q323. Dynamic prefix breaks the prompt cache](#sa-m07/h-q323-dynamic-prefix-breaks-the-prompt-cache)

### Q343. Routing aggregate questions to a governed query path

> **Scenario.** A freight company's RAG assistant over shipment reports answers "how many deliveries were late in October?" with confident, wrong numbers. Why can finding the top few chunks never answer totals reliably? How do you choose between RAG and a controlled query on the data warehouse?

> **The idea:** Search returns a few passages, not all the data. Counting and totals need a query over every record.

#### Architectural answer

**1. Root cause / core challenge**

A top-k search returns k passages, not all the data. To count late October deliveries you need every October shipment, a filter, a definition of "late" and a count. Search gives the model perhaps 10 to 50 chunks.

The model then counts what it sees, guesses the rest, or copies a number from a report about a different period or region. A similarity score cannot express "every row where the delivery date is after the promised date and the month is October".

Two more problems make it worse:

- **Definitions.** "Late" is a business rule. Is it measured against the promised date or the route's SLA? Does it leave out delays that the customer caused? The reports may use different rules from the data warehouse.
- **False confidence.** The answering model does not know that its evidence is incomplete. So a count of part of the data reads exactly like a full count.

To prove it, take 30 total or count questions whose answers you work out in the warehouse, and score the assistant's answers against them. For each answer, count the different shipments in the found context and compare with the true number.

Then sort a month of logs to see what share of traffic is this kind of (aggregate) question.

**2. Production architectural fix**

1. **Stop the harm.** Add an intent check that finds counts, sums, averages, trends and "top N" questions. Until the query path exists, refuse them and link to the operations dashboard. Do not guess.
2. **Build a controlled (governed) query path as a tool.** From most to least reliable:
   - Fixed query templates with parameters for the 20 most common questions.
   - A semantic model or metrics layer where "late delivery" is defined once, as a measure.
   - NL-to-SQL (the model writes the database query from normal language) over prepared, read-only views, with an allowed list of tables, row limits and timeouts.

   A Fabric data agent is one ready-made choice. Learn lists it as generally available. It creates read-only SQL, DAX or KQL queries. It runs with the user's own credentials, so row-level and column-level security still apply, and it can be called from Foundry. Its chat responses are limited to 25 rows and 25 columns. That is fine for counts but not for data exports.
3. **Route with structured output.** The router returns `rag`, `analytic` or `both`. A "both" question such as "why were so many October deliveries late?" gets the number from the query path and the reasons from incident reports. The answer says which part came from where.
4. **Show the working.** Show the query or measure used, the filter values and the time of the data, in a panel that opens. The model may put the number into words but never calculate it. Check that the number in the answer equals the tool's result.
5. **Add guardrails.** Keep a golden set of count and total questions with answers from the warehouse, and require the numbers to match exactly in CI. Watch how often the router is wrong, using labelled samples.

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

- **Templates** are the most accurate, but cover only the questions you expected.
- **A metrics layer** defines things once. It needs data modelling work and an owner.
- **NL-to-SQL** covers many questions, but can pick a wrong join or filter. Prepared views and a visible query limit the damage.
- **Router errors** send questions to the wrong system. When the router is not sure, make it say so, or run both paths.
- **Latency.** A warehouse query adds seconds on large tables. Calculate the common measures in advance.

#### Follow-up question and quick answer

> **Follow-up:** Isn't NL-to-SQL just a new way to make things up?
>
> **Quick answer:** It can be. That is why the model chooses from controlled measures and views and does not invent joins. A validator rejects anything outside the allowed list, and a read-only identity with row-level security limits the damage. Test questions with known results run in CI. The user sees the query, so a wrong filter is visible, not hidden.

> 🔗 **Go deeper:** [Query routing](#rag-agentic-graphrag/h-query-routing) · [The router, with structured output](#rag-agentic-graphrag/h-1-the-router-with-structured-output)

## Hallucination mitigation, evaluation and fine-tuning vs RAG (Q344–Q350)

A **hallucination** is an answer the model made up. These cases cover refusing, checking, judging and fine-tuning.

### Q344. Abstention that survives reranker score drift

> **Scenario.** A home energy company's price plan assistant invents a "winter discount" when search returns only weakly related chunks. The team makes it refuse below a semantic ranker score of 2.37. After a platform update, the answer rate falls 30% with no content change. How do you design refusal that survives score changes?

> **The idea:** A ranker score isn't a fixed scale that's promised to stay still. A hard cut-off can start refusing good questions after an update.

#### Architectural answer

**1. Root cause / core challenge**

The threshold of 2.37 is a point on a scale that the platform does not promise to keep still. Learn says `@search.rerankerScore` runs from 0 to 4. Here 2 means "somewhat relevant" and 3 means relevant but incomplete.

Learn also warns that score distributions "can exhibit slight variations due to conditions at the infrastructure level", and that updates to the ranking model can move them. It advises not to make thresholds too fine.

A cut-off with two decimals is exactly in that sensitive area. When the scores moved a little lower, a large share of good answers fell below the line.

There was also a design mistake before the drift (slow change). One top score measures how related a passage is, not whether the passage answers the question. Chunks about winter and chunks about discounts each score as related.

A prompt that does not force the model to refuse lets it join them into a "winter discount".

To prove it:

- Run again a fixed set of questions that you logged before the update. Compare scores for the same query and the same top document. If a document dropped from 2.5 to 2.2 with no change to its content, that is drift.
- Mark the platform update date on the chart of the daily answer rate.

**2. Production architectural fix**

1. **Recover now, using evidence.** Score your labelled set again on today's platform. Pick a wide band from it, such as the documented 2.0 line, if the labels support it. Do not adjust the decimal by eye.
2. **Set thresholds from labels, not from feeling.** Build 300 to 500 tariff questions, each labelled as answerable or not answerable (illustrative size). Include traps that ask about products that do not exist. Choose thresholds that keep the false answer rate on unanswerable questions under a target. Then make the answer rate as high as possible.
3. **Combine signals that drift in different ways.**
   - For any price claim, require at least two supporting chunks above the band from tariff documents.
   - Require any named product, such as "winter discount", to appear word for word in the found text. This word check does not drift.
   - Look at the gap between the top score and the rest, not only at the score itself.
4. **Make the answering model refuse too.** Require an `answerable` flag and supporting quotes in structured output, and check the claims afterwards (see [Q345](#sa-m07/h-q345-verifying-claims-against-their-citations)).
5. **Check again on every platform change.** Run the labelled set every week as an early warning test (canary). Alert when the score distribution or the chosen band moves. In agentic retrieval, Learn's examples show a `rerankerThreshold` per source. It uses the same scale, so set it in the same way (check the current retrieve reference).
6. **Treat answer rate as a target (SLO).** Track the answer rate, the refusal rate and the rate of grounded answers every day. Alert on a sudden change with no matching change in the index or prompt.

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

- **Wide bands** survive drift but refuse less exactly. The extra signals make up the difference.
- **Labelled sets** cost reviewer time and get old as tariffs change, so update them every three months.
- **Word checks for names** are cheap and stable, but miss product names written in other words. Add a synonym list.
- **A strict target for false answers** lowers the answer rate. For prices, a "let me connect you" reply costs far less than an invented discount.

#### Follow-up question and quick answer

> **Follow-up:** Why not drop the score and ask the model whether it can answer?
>
> **Quick answer:** The model's judgement about itself drifts with the model, just as scores drift with the ranker. Models also tend to claim too much. Use it as one signal among several, tune it on the same labelled set, and tune again whenever the model version changes.

> 🔗 **Go deeper:** [Generate, verify, repair once, or abstain](#rag-context-engineering/h-8-generate-verify-repair-once-or-abstain) · [Corrective RAG: grade the evidence before you trust it](#rag-agentic-graphrag/h-corrective-rag-grade-the-evidence-before-you-trust-it) · [Thresholds and gates](#llmops-rag-eval/h-thresholds-and-gates)

### Q345. Verifying claims against their citations

> **Scenario.** A drug company's regulation assistant shows sources on every answer. An audit finds 14% of cited passages do not support the sentence they are attached to. How do you check claims against sources after writing the answer? What delay do you accept, and what does the user see if the check fails?

> **The idea:** A citation shows where the model looked. It doesn't prove the source supports the sentence, so check that separately.

#### Architectural answer

**1. Root cause / core challenge**

A citation shows where the model was looking, not that the source supports the sentence. The model learns that sentences end with a marker, and nothing checks the link. The 14% usually splits into four types:

- **Same topic but different.** The passage is about another form of the medicine, another market or an old version of the guidance.
- **Joined.** The sentence combines two passages but cites only one.
- **Borrowed.** The claim comes from the model's own training knowledge, with a nearby citation attached.
- **Changed.** A number or a qualifying word has changed, so "may" has become "must".

In regulatory work each of these is a compliance failure, because reviewers trust the citation.

To prove it, sort the audit sample by type. For each failure, check whether a supporting passage was found but not cited, which is a citing problem, or never found, which is a search problem. They need different fixes.

**2. Production architectural fix**

1. **Make claims checkable when the answer is written.** Use structured output. Return a list of sentences, each with its cited chunk IDs and a supporting quote copied word for word. Code checks that each quote appears in its cited chunk. This check is fixed and cheap (no chance involved). It catches borrowed and wrongly cited claims without a model call.
2. **Check each claim after the answer is written.** For every claim and its cited passage, run a judge model. It returns supported, contradicted or not enough information (an NLI-style check: does text A support text B?). Use a small, fast deployment and check all claims at the same time.

Azure AI Content Safety groundedness detection does something similar. It offers Medical and Generic domains, a fast non-reasoning mode and an optional correction feature. But Learn lists it as preview and English-only, and says it retires on 30 April 2027. Learn points instead to Foundry evaluation tools or your own check with an LLM. Do not build a new regulated control on it. Own the judge yourself.

3. **Set the time budget.** Run the quote check first, then the judges at the same time. So the added time is about one small model call on the slowest claim. Plan for roughly 0.5 to 1.5 s (illustrative) and measure it. For these users, check before you show the text. Show a "checking sources" state and do not stream unchecked sentences.
4. **Design what the user sees on failure.**
   - **Supported:** show the sentence with its citation.
   - **Supported by a different found passage:** change the citation, once.
   - **Not supported:** remove the sentence and say so, for example "1 statement removed: its source didn't support it".
   - **The main claim fails:** show the relevant passages word for word instead, under "I couldn't verify a summary. Here are the source passages."

   Log every failure for reviewers to sort.
5. **Add guardrails.** Tune the judge against pairs of claim and passage labelled by regulatory reviewers. Tune again when the judge's model or prompt changes. Track the share of citations that support their claim on a sample of production traffic, and block releases on it.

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
| Quote check only | Free, predictable | Misses reworded claims and changed qualifying words |
| Judge per claim | Catches joined, changed and same-topic-but-wrong claims | Judge tokens per claim and added latency; the judge makes mistakes too |
| Check before showing | Users never see an unchecked claim | The first visible text comes later |
| Remove or quote on failure | Trust is kept | Shorter, less smooth answers; correct rewording may be wrongly rejected |

#### Follow-up question and quick answer

> **Follow-up:** The checker is also an LLM. Who checks it?
>
> **Quick answer:** A test set of claim and passage pairs labelled by regulatory reviewers. Measure how well they agree with Cohen's kappa (agreement that goes beyond chance), not raw accuracy. Run it again whenever the judge's model or prompt changes. The fixed quote check does part of the work with no model at all. People also review a sample of production failures, which keeps the test set up to date.

> 🔗 **Go deeper:** [Evaluating RAG: the RAG triad](#llmops-rag-eval/h-the-rag-triad-three-edges-of-a-triangle) · [LLM-as-a-judge: building the calibration set](#llmops-llm-judge/h-building-the-calibration-set) · [The citation verifier](#rag-context-engineering/h-7-the-citation-verifier)

### Q346. Schema-valid invoices with invented totals

> **Scenario.** A building services firm's supplier bill pipeline uses strict structured outputs and always returns valid JSON. Yet 2% of invoices have totals that appear nowhere on the page, and some lines have negative quantities. Why does strict mode not prevent this? Which checks do you add?

> **The idea:** **Structured output** guarantees the shape, not the truth. Check values against the page and against business rules.

#### Architectural answer

**1. Root cause / core challenge**

Strict mode guarantees the shape of the answer, not its truth. Learn says structured outputs make the model follow the JSON Schema that you give. Nothing checks a value against the page. Three things turn that gap into invented totals:

- **The schema forces an answer.** Learn requires every field to be listed as required. If `total` is a plain number, the model must write one, even when the total is on page 3, cut off or unreadable. So it adds up the lines or copies the subtotal. The schema causes the made-up value.
- **The rules you need cannot go in the schema.** Learn lists `minimum`, `maximum`, `multipleOf`, `pattern` and `minItems` among the keywords that are not supported. So the model cannot be forced to follow "quantity greater than zero".
- **No maths check and no grounding.** The model does not add up the lines to check the total. No field records where on the page a value came from.

Some negative quantities may be correct, because credit notes have negative lines. To prove the causes, sort the 2% into four groups. These are: total missing from the OCR text (text read from the scan), total on another page, lines that do not add up, or a credit note. Each needs its own fix.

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

1. **Stop posting the bad ones automatically today.** Some invoices have a negative quantity, or lines that do not add up to the total. Send them to the accounts payable review queue.
2. **Let the schema say "not found".** Allow money fields to be empty with `["number","null"]`, which Learn documents as the way to get an optional field. Add a `total_status` field with fixed values (`printed`, `not_found`, `illegible`) and a `document_type` field (`invoice`, `credit_note`). Next to each amount add a `source_text` string that holds the exact characters as printed.
3. **Check in code, where the full JSON Schema works.** Quantity is above zero unless it is a credit note. Quantity times unit price equals the line amount. Lines plus tax minus discounts equal the total, with a small allowance for rounding. Also check the currency, the dates and the VAT number against the supplier's main record.
4. **Check that each value appears on the page.** The cleaned `source_text` must appear in the OCR text of the page. Even better, read the invoice with Azure Content Understanding and turn on `estimateFieldSourceAndConfidence`. Learn says this gives each field a confidence from 0 to 1 and a link to the area of the page it came from. So reviewers see the value highlighted on the page. (Learn presents Content Understanding and Document Intelligence as one platform.)
5. **Apply the business checks.** Run a three-way match against the purchase order and the goods receipt, and check for duplicate invoices.
6. **Close the loop.** Set a confidence threshold per field from labelled results, and check the thresholds again when the model changes. Corrections by reviewers become golden set cases. Track the false accept rate (wrong invoices let through), not only how many pass without a person.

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
| Empty fields allowed and `not_found` | Ends forced invention | At first more invoices go to people |
| Maths check | Predictable and free | Rounding and several taxes need tuning |
| Value-on-page check | Catches invented values | OCR mistakes cause false rejections |
| Review queue | Nothing wrong gets paid | Takes clerk time, so watch the queue size |

#### Follow-up question and quick answer

> **Follow-up:** Why not just ask the model to return a confidence score for each field?
>
> **Quick answer:** Because that score is just another value the model creates, with nothing to check it against. Use signals you can test: extraction confidence with its link to the page, the maths and the value-on-page check. Set their thresholds from results that reviewers labelled. The same idea, checking each claim against its source, also appears in [Q345](#sa-m07/h-q345-verifying-claims-against-their-citations).

> 🔗 **Go deeper:** [Structured outputs: a contract enforced by the decoder](#rag-context-engineering/h-structured-outputs-a-contract-enforced-by-the-decoder) · [5. Structured output in Python: Pydantic, strict, then validate](#rag-context-engineering/h-5-structured-output-in-python-pydantic-strict-then-validate)

### Q347. Judge swap moves groundedness eleven points

> **Scenario.** An online course publisher had to replace its o3 judge model with gpt-5.6-sol when the o-series retired. Groundedness scores (answers based on sources) on an unchanged RAG app jumped 11 points overnight. How do you match LLM judges to human labels and version them? How do you keep a trusted baseline for live traffic?

> **The idea:** A score from an AI **judge** depends on the judge. Change the judge and the ruler changes, even if your app didn't.

#### Architectural answer

**1. Root cause / core challenge**

The ruler changed, not the app. A score from an AI evaluator depends on the app's output, the judge model, the judge prompt, the scale and the threshold. Learn's Groundedness evaluator scores from 1 to 5 using the judge deployment that you name, and by default it passes at 3 or above.

Learn's retirement schedule lists o3 as retired on 19 November 2026, with gpt-5.6-sol as its replacement. If you change the judge, every score moves, even though the app has not changed.

The jump is not good news. A new judge may accept rewording or partial support more easily. Two things make it worse:

- **The old ruler is gone.** You can no longer run o3 next to the new judge, so you cannot repeat the old series of scores.
- **The new judge gives less repeatable results.** Reasoning models do not accept `temperature` (see [Q302](#sa-m07/h-q302-reasoning-tokens-consume-the-summary-cap)), so scoring the same item again can give a different result.

To prove it, score a frozen sample of stored outputs again with the new judge, with the same inputs and outputs. If the scores move on identical items, the measuring tool moved. Then the real question is which judge agrees better with people.

**2. Production architectural fix**

1. **Mark the break.** Mark the judge change on every dashboard, and pause release gates and alerts that compare across it. Never put old and new scores on one line.
2. **Build or update a human-labelled test set.** Take 300 to 500 items (illustrative), spread on purpose across subjects, difficulty and failure types. Each item is a query, its context and the response. Two subject experts label each one against written rules. First measure how well the two experts agree with each other: that is the best any judge can reach.
3. **Compare each judge with the people.** Use Cohen's kappa (agreement beyond chance) on pass and fail, and weighted kappa on the 1 to 5 scale. Plain agreement makes a judge look good when most answers pass. If o3's old scores for these items were stored, work out its kappa too. Look at the confusion matrix (a table of right and wrong decisions): wrong passes matter most.
4. **Tune the new judge until it matches the people, not the old judge.** Change the scoring examples in the rules, the prompt and the threshold. Set the judge's reasoning effort. If scores vary, score each item three times and take the majority.
5. **Give the judge a version, like a piece of software.** Its identity has several parts. These are the evaluator name (and version, where your evaluator list records one), the judge deployment and the model version. They also include a hash of the prompt and scoring rules, and the threshold. Store that identity with every score. Do not let the judge deployment auto-upgrade (see [Q303](#sa-m07/h-q303-letting-gpt-4o-auto-upgrade-to-gpt-5-1)).
6. **Set a new baseline.** Score a sample from the past again with the fixed judge, for example 90 days of sampled traces, to start a new series. Archive the o3 series.
7. **Run continuous evaluation on that baseline.** In Foundry, evaluation rules handle both ways:
   - A continuous rule scores agent responses as they finish, up to `max_hourly_runs`, which is 100 an hour by default.
   - Scheduled rules either score recent traces or run a fixed data set against the agent again.

   The fixed set finds drift in the app, and the trace sample finds drift in the traffic. Add a monthly check of a sample by people, to keep kappa honest.
8. **Write a runbook (written steps) for judge changes.** Judge models retire too. Run the old and new judges side by side on the test set for weeks before the retirement date, not the morning after it.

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

- **A human-labelled set** is slow and costly to build, but it is the only fixed point that survives a model retirement.
- **Running two judges side by side** doubles the judge cost for that period. That is cheap compared with a broken baseline.
- **Best of three scoring** gives steadier results for three times the judge tokens. Use it on runs that block releases, not on every production sample.
- **Fixing the judge version** gives stability, but builds up migration work for later. Plan the move before its retirement date. Stricter scoring rules can fit the test set too closely, so keep some items aside.

#### Follow-up question and quick answer

> **Follow-up:** Why not keep the old trend line and take away 11 points?
>
> **Quick answer:** The change is not the same everywhere. A new judge changes which items pass, not just how many. So taking away a fixed number hides real drops in quality in some categories. Score a sample from the past again with the fixed judge and start a new series.

> 🔗 **Go deeper:** [Building the calibration set](#llmops-llm-judge/h-building-the-calibration-set) · [Why raw agreement lies](#llmops-llm-judge/h-why-raw-agreement-lies) · [Judge health metrics and thresholds](#llmops-llm-judge/h-judge-health-metrics-and-thresholds)

### Q348. Fine-tuned catalogue recommends discontinued products

> **Scenario.** A home improvement shop fine-tuned a model on its 80,000-product catalogue to "teach it the products". Prices and stock change daily, and the model now confidently recommends stopped items. Why was fine-tuning the wrong tool? What could fine-tuning usefully add to a RAG design here?

> **The idea:** **Fine-tuning** changes how a model behaves; it isn't a database. Facts that change daily belong in retrieval.

#### Architectural answer

**1. Root cause / core challenge**

Fine-tuning changes behaviour. It is not a database. Learn's training overview lists what training helps with. It helps with accuracy on a task, a smaller prompt, steady style and structure, and better tool use. It also helps with good use of found context, and making a smaller model a specialist. The overview then says that training "doesn't replace retrieval for current information".

Four reasons explain it:

- **The weights are a snapshot.** The model learned the catalogue as it was on the day the training data was exported. It cannot see any change in price, stock or discontinued items since then.
- **Memory is inexact.** Training on 80,000 products does not store 80,000 records. It only shifts probabilities. Rare products blur together into smooth, likely-looking SKUs (product codes) and prices with no lookup behind them.
- **There is no source and no refusal.** The model cannot say where a price came from, and it cannot tell that its "fact" is out of date. Its confidence is only tone.
- **Updates are slow and expensive.** Retraining daily means a training job, an evaluation and a new deployment every day.

To prove it, take 500 recommendations (illustrative) and check every product, price and stock claim against the live catalogue API. Report two numbers: the rate of out-of-date facts and the rate of discontinued items. Compare with the base model when you give it the product records found by search.

**2. Production architectural fix**

1. **Stop using the fine-tuned model for facts now.** Send product questions to the base model with search. Or add a check that blocks any SKU that is not active in the catalogue.
2. **Put descriptive data in a search index.** Index names, specifications, what fits with what, guides and reviews in Azure AI Search with hybrid search. Update it from catalogue change events, and filter on `status eq 'active'` and the customer's region.
3. **Look up fast-changing facts with a tool at answer time.** Price, stock and delivery come from the pricing and inventory APIs, through a function call for each candidate SKU. Never answer them from the index or the model's memory. The answer shows "price checked at 14:02". If the tool fails, the answer says it cannot confirm the price and does not guess.
4. **Keep the product choice under fixed rules.** The model may recommend only SKUs that came back from search or a tool in this turn. Check this in code before the answer is shown.
5. **Then use fine-tuning for what it is good at.** Justify each use with an evaluation:
   - **Query rewriting:** turning "something to hang a heavy mirror on plasterboard" into a filtered search with the right category and load rating.
   - **Tool calling accuracy:** choosing between stock, price and compatibility tools, with correct inputs.
   - **Using context:** answering from the found records, and saying "not in stock nearby" instead of inventing.
   - **Style and words of the field:** trade terms, the safety warnings the brand needs, and a steady tone.
6. **Remove the old model.** Delete its deployment and the model. Learn notes that deployed fine-tuned models have hosting charges. Also note that the GPT-4.1 and GPT-4o models that can be fine-tuned are now deprecated. So any behaviour fine-tune that you keep will need training again soon (check the retirement schedule).
7. **Add a guardrail.** Make the rate of out-of-date facts a release gate on the golden set, with zero discontinued recommendations allowed. Also measure it on a sample in production.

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
| Fine-tune on the catalogue | Nothing that lasts, in this case | Fresh data, sources, rare items |
| Search index | Descriptions and specifications, cited and updated within minutes | Prices and stock that change every second |
| Live tool call | Exact price and stock | Adds latency and depends on the API |
| Behaviour fine-tune on top of RAG | Rewriting, tool use, tone | Hosting cost, retraining at retirement, needs evidence from evaluation |

#### Follow-up question and quick answer

> **Follow-up:** What if we trained the model again every night?
>
> **Quick answer:** You would pay for a training run, an evaluation and a new deployment every day, and still be out of date by mid-morning. Worse, even a newly trained model remembers prices only roughly and cannot cite them. Retrieval (search) is a lookup, and a fine-tune is a habit. Use each one for what it does well.

> 🔗 **Go deeper:** [1. Knowledge injection vs behavioural adaptation](#rag-vs-long-context/h-1-knowledge-injection-vs-behavioural-adaptation) · [3. Freshness: how fast can a change reach an answer?](#rag-vs-long-context/h-3-freshness-how-fast-can-a-change-reach-an-answer) · [Part 10: When NOT to fine-tune](#azure-models/h-part-10-when-not-to-fine-tune)

### Q349. Brand voice without a 3,000-token prompt

> **Scenario.** A music streaming service's support answers are accurate. But they need a 3,000-token system prompt of style rules and 12 examples to sound like the brand. This adds over a second before the first word. Do you fine-tune a smaller model on style, rely on prompt caching or distil? How do you stay based on sources?

> **The idea:** A long style prompt is processed on every request. Caching or training on the style can reduce that, while facts still come from sources.

#### Architectural answer

**1. Root cause / core challenge**

The model reads the same 3,000 tokens again on every request. It cannot produce the first token until it has processed that start of the prompt. Learn says prompt caching "reduces overall request latency and cost" when the start of the prompt is identical.

It needs at least 1,024 tokens, and is on by default for supported models. So the first question is why caching is not already removing this cost. The usual causes are:

- **Something that changes sits early in the prompt.** It may be a timestamp, the user's name or the found chunks, placed before the style rules. These break the shared start (see [Q323](#sa-m07/h-q323-dynamic-prefix-breaks-the-prompt-cache)).
- **The cache goes cold.** On older models, in-memory caches are usually cleared after 5 to 10 minutes without use. Quiet hours and regions with little traffic miss.
- **Requests are scattered.** Without a stable `prompt_cache_key`, related requests may not reach the place where their cache is (see [Q325](#sa-m07/h-q325-round-robin-scatters-the-prompt-cache)).
- **The prompt is not the real problem.** The model may be a reasoning model. Then thinking time may be most of the time to first token, not reading the input.

To prove it, log `cached_tokens` and time to first token for each request. Then run an A/B test (compare versions): the full prompt, the full prompt fully cached, and no style prompt at all. That splits the second into reading the input, reasoning and network time.

**2. Production architectural fix**

1. **Make caching work first.** It is cheap.
   - Order the prompt as style rules, then the examples, then the found chunks, then the question.
   - Keep the start identical byte for byte across requests, and give it a version.
   - On GPT-5.6, put an explicit cache breakpoint after the examples. On older models, set a stable `prompt_cache_key`.
   - Watch `cache_write_tokens` on GPT-5.6, where you can pay for cache writes.

   Learn says caching does not change the output content, so the brand voice is not affected.
2. **Shorten the prompt.** Remove examples one at a time and score each version against brand voice scoring rules. Twelve examples often go down to four with no loss you can measure (illustrative).
3. **Distil only if time to first token is still too long.** (Distil means training a small model to copy a large one.) Learn's Managed Training supports distillation "through teacher-generated SFT data" (supervised fine-tuning data). It lists both cutting prompt overhead and making a smaller model a specialist as reasons to train. Stored completions retired on 15 October 2026. So build the data set yourself:
   - Log the answers of the large (teacher) model, made with the full prompt, on real questions, together with the context that was found.
   - Keep only answers that pass the groundedness evaluator and the voice scoring rules.
   - Include cases where the right answer is to refuse.
   - Remove personal data before training.
4. **Keep grounding in the small (student) model's training data.** Every training example contains the found context, and the student still gets search results at run time. You are teaching tone, not facts (see [Q348](#sa-m07/h-q348-fine-tuned-catalogue-recommends-discontinued-products)).
5. **Judge on two scores.** Groundedness is a hard gate (it must pass). The voice score is a goal. A student that sounds right but follows its sources less well does not ship.
6. **Check how long the student model will live.** The small GPT models that you can fine-tune are deprecated. Learn lists deployment retirement for fine-tuned gpt-4.1-mini on 14 October 2027 and gpt-4.1-nano on 13 April 2028. Plan the retraining before you build.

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
| Prompt caching | Lower on hits, with no engineering cost | Cold caches in quiet hours; GPT-5.6 cache write charges |
| Cut the examples | Fewer tokens every time | A small loss of voice, which you measure |
| Fine-tune a small model on style | Short prompt, small fast model | Hosting fee, short life, grounding can get worse |
| Distil from the large model | Same as above, with better training data | Needs logging, filtering and removal of personal data; the teacher's mistakes are copied |

Choose caching and shortening first. Distil only if the time to first token target is still not met.

#### Follow-up question and quick answer

> **Follow-up:** The distilled student improves voice scores but loses 4 points of groundedness. Do you release it?
>
> **Quick answer:** No. Groundedness is the gate and voice is the goal. Look at the failures. Usually the training set had too few examples with conflicting or empty context. So the student learned to sound smooth and not to stay with the sources. Add those cases and train again.

> 🔗 **Go deeper:** [Prompt caching: the discount for being consistent](#llmops-finops/h-prompt-caching-the-discount-for-being-consistent) · [Prompt caching and prefix caching](#rag-multimodal-latency/h-prompt-caching-and-prefix-caching) · [Part 9: Distillation, the apprentice learns from the master](#azure-models/h-part-9-distillation-the-apprentice-learns-from-the-master)

### Q350. Erasure requests against a fine-tuned model

> **Scenario.** An HR software company fine-tuned a model on 2 million support tickets with employee names and health details. Now a customer asks to delete data for 400 people. Why can you not remove individuals from a fine-tuned model? How should the training data pipeline and design have been built instead?

> **The idea:** Training spreads each example across shared weights, so there's no row to delete. Remove personal data before training and keep the data traceable.

#### Architectural answer

**1. Root cause / core challenge**

A fine-tuned model has no rows that you can delete. Training changes shared weights a little for every example, so no single number belongs to one person. The model can still memorise rare strings, such as a name next to a diagnosis, and repeat them.

"Unlearning" methods are still research. They give no guarantee that you can check that a person is gone.

The ICO (the UK data protection regulator) has a guidance page called *How do we ensure individual rights in our AI systems?* It is part of its *Guidance on AI and data protection*. It makes the same split.

Erasing training data does not always require deleting the models built from it, "unless the models themselves contain that data or can be used to infer it". If a model does contain personal data, erasure may not be possible without training again, and the other option is to delete the model.

With 2 million tickets full of names and health details, you cannot show that this model contains neither. Health data also has a higher legal bar. Get legal advice on your duties, the time limits and the customer's role as data controller (the party that decides how data is used).

The data also sits in more places than the weights:

- the training and validation files;
- the job's checkpoints and result files;
- evaluation sets;
- exports;
- with Global training, copies in the training region. Learn says data and weights are copied to the region where training runs.

To prove what is exposed, run extraction tests for a sample of the 400: prompt the model with part of a ticket's context. A hit confirms the risk, but a miss proves nothing. Then ask which models were trained on these people's tickets.

Without a training manifest (a list of what went in), the answer is all of them.

**2. Production architectural fix**

1. **Limit the risk.** With the data protection officer, decide whether to restrict the model while you fix it. As a short-term measure, run detection of personal data (PII) on its outputs.
2. **Erase at the source.** Delete or black out the 400 people's tickets in the controlled store and in every data set made from it. Delete the uploaded training, validation and result files through the Files API.
3. **Train again from a data set with personal data removed for everyone, not only these 400.** If not, the next request starts this again. Learn lists "replacing sensitive values with placeholders in machine learning training datasets" as a use for Azure Language PII detection. Remove free-text health stories completely. Also check the entity categories, because a diagnosis written in normal sentences may not be found.
4. **Swap and destroy.** Evaluate the new model against the golden set and deploy it. Then delete the old deployments and the old fine-tuned model. Learn says customers can delete fine-tuned models and stored data at any time.
5. **Record the proof.** Keep an erasure log with the request IDs, the file and model IDs deleted, the dates and the person who approved.

**How it should have been designed:**

- **Use only the data you need.** The model needs to learn how to solve a ticket: its tone, steps and category. It does not need to know who the employee was. Replace names with codes (pseudonymise) before anything reaches a training store, and do a DPIA (data protection impact assessment) at design time.
- **Lineage (where data went).** Keep a manifest for each training example that records the ticket ID and a hashed person ID. Each entry in the model registry records its manifest hash. Then an erasure request points to exactly the affected models.
- **Keep personal facts in search.** Keep details about individual employees in a RAG index per tenant, where erasure means a delete plus an index refresh (see [Q333](#sa-m07/h-q333-withdrawn-guidance-still-quoted-after-deletion)).
- **A retraining schedule.** A planned retrain picks up waiting erasures within agreed time limits.
- **Data location.** Choose a Standard training type if the data must stay in one region.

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

- **Cleaning every ticket** costs pipeline work, and removing too much can make examples less useful. It is still far cheaper than retraining for each request.
- **Grouping erasures into planned retrains** is efficient but needs agreed time limits. Get legal advice first.
- **Deleting the model** is the certain fix. It costs a retrain and a period of weaker service.
- **Keeping personal facts in RAG** gives certain deletion, but adds search latency and permission work.

#### Follow-up question and quick answer

> **Follow-up:** With personal facts moved into RAG, is erasure now solved?
>
> **Quick answer:** Only if every copy is included. Prompt and semantic caches (see [Q329](#sa-m07/h-q329-semantic-cache-outlives-a-rule-change)), stored responses (see [Q308](#sa-m07/h-q308-stateless-responses-calls-with-store-set-to-false)), logs, traces and evaluation sets all hold personal data too. The erasure job must clear each of them and record proof that it did.

> 🔗 **Go deeper:** [6. GDPR right to erasure vs model weights](#rag-vs-long-context/h-6-gdpr-right-to-erasure-vs-model-weights) · [Forgetting: GDPR by design](#rag-memory-security/h-forgetting-gdpr-by-design) · [Mining production logs, with PII scrubbing](#llmops-golden-datasets/h-mining-production-logs-with-pii-scrubbing)

> **Module 7 is complete.** The answers continue in [Module 8 answers · AI Agents, Orchestration & Responsible AI](#sa-m08).

## Summary

- Treat every model change as a release: test behaviour, limits and cost.
- Capacity limits depend on deployment type, quota and request settings.
- Caches must respect permissions, document versions and meaning.
- Good answers start with good chunks, correct permissions and the right kind of query.
- Check facts after generation, and keep changing facts out of fine-tuned models.

## Next steps

- [Module 8 answers, AI agents and responsible AI](#sa-m08)
- [Index Part 2, Modules 6 to 10](#sa-index-2)
- [RAG patterns, every type of RAG system](#azure-rag-patterns)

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
