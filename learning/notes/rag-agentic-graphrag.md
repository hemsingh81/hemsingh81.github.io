---
title: Chapter 8 · Agentic RAG, corrective RAG, Self-RAG and GraphRAG
track: RAG and LLM Applications
date: 2026-12-02
summary: Why one retrieval per question fails on multi-hop, corpus-wide and low-confidence questions, how to route between Text-to-SQL, vector search and web search, how agentic retrieval in Foundry IQ (Azure AI Search) plans and runs subqueries, how corrective RAG and Self-RAG grade evidence and fall back, how to cap an agent's retrieval budget, how GraphRAG builds entity graphs and community summaries for global, local and DRIFT search, what its indexing really costs, and how to build it with Microsoft Agent Framework 1.0 or LangGraph 1.x.
---

## In short

The pipeline from [Chapter 7](#rag-hybrid-rerank) does **one** retrieval per question: hybrid search, rerank, top 5, answer. That's right for most questions. It fails on three kinds:

1. **Multi-hop questions**, where the answer needs facts from several documents, and the second search depends on the first result. ("Which customers on the 2024 master agreement have a lower liability cap than their 2026 amendment allows?")
2. **Global questions**, about the whole corpus rather than any passage in it. ("What are the top five recurring themes across 10,000 contracts?") No top-5 chunk set can answer these.
3. **Low-confidence retrieval**, where the evidence is weak or irrelevant but the model answers anyway.

Each needs a different fix, and each fix costs more than one-shot RAG, so the architecture is a ladder you climb only as far as the question needs:

- **Route** first. Counting and aggregates go to Text-to-SQL over structured metadata; passages go to hybrid search; public facts go to web search; corpus-wide themes go to a pre-built summary index.
- **Plan and fan out** for multi-hop. Agentic retrieval in Foundry IQ (Azure AI Search) uses an LLM to split a question into subqueries, runs them in parallel, reranks each and merges the results. Knowledge bases and knowledge sources are **GA in REST API `2026-10-01`**.
- **Grade and fall back** when evidence is weak. Corrective RAG (CRAG; Yan, Gu, Zhu and Ling, arXiv 2401.15884) grades retrieved chunks and corrects course. Self-RAG (Asai and others, arXiv 2310.11511) critiques its own retrieval and generation. In production, you build both as a small state machine with explicit graders and an "I don't know" exit.
- **Budget** every loop: maximum hops, tool calls, tokens and seconds.
- **Use GraphRAG** (Edge and others, arXiv 2404.16130; `graphrag` 3.3.0) for global sensemaking, and only there. It extracts entities and relationships with an LLM, groups them into communities, and pre-writes community summaries. That makes global questions answerable, and it makes indexing one to three orders of magnitude more expensive than embedding.

> 🔗 **Deep dive:** the beginner's tour of these patterns is in [RAG patterns: every type](#azure-rag-patterns), especially [Part 5: RAG that thinks, agentic RAG](#azure-rag-patterns/h-part-5-rag-that-thinks-agentic-rag), [Part 6: RAG that checks itself](#azure-rag-patterns/h-part-6-rag-that-checks-itself-corrective-rag-and-self-rag) and [Part 7: GraphRAG](#azure-rag-patterns/h-part-7-rag-that-sees-the-whole-forest-graphrag). Agent security (prompt injection through retrieved content, excessive agency, tool governance) is owned by the Agentic SDLC track's [Agent security and the threat model](#agentic-security). This chapter is the retrieval engineering in between.

## The production AI failure

### Month 7, week 1: the 15-second answers

Thursday, 16:40. Sushma Karve is screen-sharing the contract bot with a customer's head of procurement. The question goes in, and the spinner turns. Eleven seconds. Fifteen. "Is it thinking, or has it crashed?" the customer asks, only half joking. At 38 seconds the answer appears, and it's right. Nobody on the call remembers that part. At the next desk, Pradyumna Kale is watching the p95 line on his latency panel climb past 15 seconds for the third day running.

After month 6, retrieval is good. Recall@5 on the golden set is 0.88. **Sushma Karve**'s contract-analysis customers start asking harder questions, and the single-shot pipeline can't answer them.

A customer's legal team asks: "For every supplier on our 2024 master agreement, is the liability cap in their 2026 amendment lower than the cap in the original?" That needs, for each supplier, the original cap, the amendment, and a comparison. To handle questions like this, **Nilesh Bapat** wraps the retriever in a tool-calling loop: the model can call `search_contracts` as many times as it likes. It works. It also takes **15 seconds at p95**, sometimes 40, because the model searches one supplier at a time, re-reads every result, and sometimes searches the same thing twice.

Nilesh built exactly what the quick-start guides show. Nobody gave the loop a budget, because the system had no concept of one.

### Week 2: "top five themes"

**Jayashree Mokashi** is preparing a board presentation. She asks the contract bot: "What are the top five recurring themes across all 10,000 customer contracts?"

The bot retrieves the five chunks most similar to the word "themes", which turn out to be from contracts that mention "key themes" in a project-scope schedule. It answers with five confident bullet points drawn from five random contracts. **Mrunal Ghate** reads it and says: "This is a summary of five documents. You asked about ten thousand."

The problem isn't retrieval quality. **No set of five chunks contains the answer**, because the answer is a property of the whole corpus. This is what the GraphRAG paper calls a **global sensemaking** question, and top-k retrieval is structurally unable to answer it.

### Week 3: the answer with no evidence behind it

Mrunal reviews a sample of contract answers and finds a worse problem. A user asked: "Does the Norrvik Logistics agreement allow assignment without consent?" The tenant's index has no Norrvik Logistics agreement; it was never uploaded. The retriever returned the five closest chunks: assignment clauses from **other** suppliers' contracts. The top reranker score was 0.8 out of 4. The model answered "Yes, under clause 18.2, either party may assign…" and cited a real clause, from the wrong contract.

The prompt from [Chapter 3](#rag-context-engineering) told the model to say "I don't know" when the context didn't contain the answer. But the context **looked** relevant: it was all about assignment. The model had no way to know the chunks were about the wrong party. **The pipeline knew** (a top score of 0.8 is very low), and threw that information away.

```mermaid
timeline
  title Month 7, three failures one month apart
  section Week 1
    Monday : Tool loop ships for multi-hop contract questions
    Thursday : p95 at 15 s, worst cases at 40 s
  section Week 2
    Tuesday : Top five themes across 10,000 contracts fails
    Wednesday : GraphRAG proposed and the indexing cost debate starts
  section Week 3
    Monday : Norrvik Logistics answer cites the wrong contract
    Tuesday : Top reranker score was 0.8 and nobody checked it
  section Week 4
    Friday : Router, graders, budgets and a GraphRAG pilot agreed
```

*Three failures, three different fixes. The temptation was to solve all three with one bigger agent.*

### The room

**Anand Deshmukh** runs the review. **Pradyumna Kale** brings the latency and cost data. **Gitanjali Sathe** brings the retrieval logs. **You** frame the decision.

The tempting answer is "make it agentic": give one powerful model every tool and let it figure things out. You push back with three observations from the logs:

- **80% of contract questions are still single-hop.** They answer in under 3 seconds with one retrieval. An agent loop on every question would make them slower and more expensive for nothing.
- **The multi-hop questions have structure.** They follow a few patterns (compare across documents, list then check, find then follow a reference), so a planner can split them in one step and run the pieces in parallel.
- **The "themes" question isn't a retrieval problem at all.** It's an analytics problem over the whole corpus, and it can be answered by a batch job overnight, not by a live agent in 3 seconds.

So the design becomes a ladder:

```mermaid
flowchart TB
  Q["Question"] --> RT{"Router<br/>fast model, structured output"}
  RT -->|"count, list, filter by metadata"| SQL["Text-to-SQL over<br/>contract metadata"]
  RT -->|"single fact in one document"| ONE["One-shot hybrid RAG<br/>Chapter 7 pipeline"]
  RT -->|"several documents or steps"| AG["Agentic retrieval<br/>plan, fan out, merge"]
  RT -->|"whole-corpus themes"| GR["GraphRAG global search<br/>pre-built community reports"]
  RT -->|"public law or regulator guidance"| WEB["Web search tool"]
  ONE --> GD{"Evidence grade"}
  AG --> GD
  GD -->|"strong"| ANS["Answer with citations"]
  GD -->|"weak, retry budget left"| RW["Rewrite and retrieve again"]
  GD -->|"weak, budget spent"| IDK["Say what was not found"]
  RW --> ONE
```

*Climb only as far as the question needs. Most questions stop at the second rung.*

## Under the hood

### From librarian to research assistant

One-shot RAG is a librarian who fetches the five best pages for your question and hands them over. Agentic RAG is a **research assistant** who reads your question, decides it needs three separate lookups, does them, notices that one came back empty, tries a different wording, and only then writes the answer. GraphRAG is an **analyst** who read every document months ago, wrote a briefing note on every cluster of related topics, and answers "what are the big themes?" from those notes.

All three are useful. The research assistant is slower and more expensive than the librarian, and the analyst's notes cost a fortune to write and go stale. The architecture question is always the same: **which questions justify which helper?**

**In plain English:** some questions need one look-up, some need several look-ups in a row, and some can only be answered by someone who has already read everything. Each kind needs a different helper, and the expensive helpers should only be called when the cheap one can't do the job.

Where the analogy breaks: a human research assistant notices when they've wasted an afternoon and stops. A model-driven loop has no sense of time or money; it stops only when your code makes it. And the analyst's briefing notes don't update themselves when a new contract arrives.

**A real-life worked example.** Three questions from month 7, matched to their helper (latencies illustrative):

| Question | Helper | Live retrievals | Latency |
|---|---|---|---|
| "What's the notice period in the Acme MSA?" | Librarian: one-shot hybrid RAG | 1 | Under 3 s |
| "For each 2024 MSA supplier, is the 2026 amendment's cap lower?" | Research assistant: plan and fan out | 1 plan, then parallel subqueries | About 5 s |
| "Top five themes across 10,000 contracts?" | Analyst: GraphRAG reports | None at question time | Seconds from cache; hours to build |

> **Boundary check:** the ladder is a cost ladder, not a quality ladder. A higher rung isn't "better RAG". On a single-fact question, an agent is slower and dearer, and it can be less accurate, because every extra search drags in more plausible distractors.

### Query routing

A **router** is a small, fast classification step in front of retrieval. It reads the question (plus a little chat history) and returns a structured decision: which retriever, which filters, and how hard the question is. It's one LLM call with structured output and low or no reasoning effort, typically 200–400 ms. For very high volume, a fine-tuned small classifier or even keyword rules can handle the obvious cases first. The beginner's version of routers and cascades is in [Cheap first: routers and cascades](#azure-agents/h-cheap-first-routers-and-cascades).

DocuMind's routes:

| Route | Typical question | Retriever | Why not vector search |
|---|---|---|---|
| `sql` | "How many contracts expire in Q3?" "List suppliers with auto-renewal" | Text-to-SQL over the contract metadata tables in Azure Database for PostgreSQL | Counting and filtering need exact answers over every row, not the top 5 similar chunks |
| `single` | "What's the notice period in the Acme MSA?" | Chapter 7 hybrid pipeline | It's the right tool |
| `multi` | "Compare liability caps across the 2024 MSA suppliers and their amendments" | Agentic retrieval | Needs several targeted searches |
| `global` | "Top themes across all contracts" | Pre-built GraphRAG community reports | No top-k set contains the answer |
| `web` | "What did the UK regulator publish on AI contract terms this year?" | A web search tool | The corpus doesn't contain it |
| `clarify` | "What about the other one?" with no history | None; ask the user | Guessing wastes a retrieval |

Three rules make routing safe:

1. **Routes are an enum, validated in code.** The model picks from a fixed list; anything else falls back to `single`.
2. **Text-to-SQL never writes SQL against raw tables with a privileged login.** It runs as a read-only role over curated views, with row-level security per tenant, a statement timeout and a row cap. [Chapter 9](#rag-tool-calling) is where DocuMind's Text-to-SQL drafts a dangerous query and where the full defences live; don't ship this route before reading it.
3. **Web search is opt-in per tenant and never mixed silently with private documents.** Answers that use web results must say so. On Azure, web grounding is typically a tool in Foundry Agent Service or a remote web knowledge source in agentic retrieval; availability, data-handling terms and regions vary, so check the current docs before enabling it for EU and UK customers.

**In plain English:** a router is a receptionist. It reads the question and sends it to the right desk before anyone does expensive work.

**The everyday analogy:** the triage nurse in A&E. She spends two minutes with each patient and decides: GP, X-ray or resus. She doesn't treat anyone; she sends them. Send a sprained ankle to resus and an expensive team is wasted; send a heart attack to the waiting room and the outcome is far worse. Where the analogy breaks: a nurse asks a follow-up question by instinct. The router can only ask when `clarify` is one of its options, so make sure it is.

**A real-life worked example.** Five questions reach the contract route within one Monday-morning minute (illustrative):

| # | Question | Router output | What happens next |
|---|---|---|---|
| 1 | "How many of our contracts auto-renew in Q1?" | `sql` | One read-only query over the metadata view returns an exact count |
| 2 | "What's the notice period in the Acme MSA?" | `single`, counterparty "Acme" | Counterparty resolved to one ID, then one hybrid search |
| 3 | "Compare liability caps across the 2024 MSA suppliers and their amendments" | `multi` | Knowledge base at `low` effort |
| 4 | "Has the UK regulator said anything about AI clauses this year?" | `web` | This tenant hasn't opted in, so the bot says its documents don't cover regulator guidance |
| 5 | "And the other one?" with no history | `clarify` | "Which agreement do you mean?" |

Five router calls at 200–400 ms each, and only one question takes the expensive path.

> **Boundary check:** a router chooses only among routes you built. It can't make a weak retriever strong, and its accuracy caps everything downstream: at 95% routing accuracy, one question in twenty starts on the wrong path however good the rest is. It also adds a model call to every request, so on a product with only one kind of question it's pure overhead.

**Edge cases and exceptions:**

- **Compound questions** ("How many contracts renew in Q3, and what does the Acme one say about notice?") straddle two routes. Send them to `multi`, whose planner can mix a SQL step with searches. Never force one route and silently drop half the question.
- **Follow-ups that inherit a route.** "And for Northwind?" after a `single` question needs the earlier route and filters. Pass the last few turns (the code below passes four) and put follow-ups in the golden set.
- **Router failure or refusal.** Fall back to `single`, never to `multi`. The safe default is the cheap one.

> **Mini-challenge:** a user asks: "List every contract where Northwind Freight is the supplier, and tell me which ones leave data-protection liability uncapped." Which route should handle it, and what goes wrong if the router picks `single`?

<details><summary>Answer</summary>

It's list-then-check. The list is an exact set ("every contract with this counterparty"), which is a SQL step; the check is a passage question per contract. Route it to `multi`, so the plan runs the SQL list first and then one subquery per contract in parallel. With `single`, one hybrid search returns the five most similar chunks, perhaps all from one contract, and the answer covers a fraction of the list while sounding complete.

</details>

#### Metadata filters from the question (self-query)

Many "multi-hop" questions are really one search with the right **filter**. "Termination clauses in German contracts signed after 2025" is a single hybrid search with `language eq 'de' and signed_date ge 2025-01-01`. The router can extract filters as part of its structured output, which is often called **self-query**.

The danger is that the model writes filters the user isn't allowed to apply, or fields that don't exist. So the router outputs **values for allow-listed fields** (language, document type, signed-date range, counterparty name), and your code builds the OData filter, always adding the tenant and permission filters itself. The model never writes OData. The beginner's warning is in [Self-query: let the model extract filters (safely)](#azure-rag-patterns/h-6-self-query-let-the-model-extract-filters-safely).

> **Watch out!** Counterparty names are where self-query goes wrong. The user types "Norrvik", the contracts say "Norrvik Logistik GmbH". Resolve names against a lookup table of known counterparties (fuzzy match, then exact ID). If there's no match, that is itself the answer: "I couldn't find a contract with a counterparty called Norrvik." That single check would have prevented the week-3 failure.

**A real-life worked example.** The same question, "Does the Norrvik agreement allow assignment without consent?", in two tenants:

| Step | The week-3 tenant | A tenant that does hold the contract |
|---|---|---|
| Router extracts | counterparty "Norrvik" | counterparty "Norrvik" |
| Lookup table | No counterparty within the fuzzy-match threshold | One match: "Norrvik Logistik GmbH", ID `cp-0193` |
| Code builds | Nothing: no search runs | `counterpartyId eq 'cp-0193'`, plus the tenant and permission filters |
| User sees | "I couldn't find a contract with a counterparty called Norrvik in your workspace." | An answer cited from that agreement only |

The model chose a value; your code decided what the value meant.

**Edge cases and exceptions:**

- **Two plausible matches** ("Northwind Freight Ltd" and "Northwind Freight GmbH"): don't pick one. Return `clarify` with both names.
- **Over-tight filters.** A wrong extracted filter (`doc_type` set to amendment when the user meant the base contract) silently excludes the answer. That's why the corrective step below relaxes filters on its one retry.

### Agentic retrieval in Foundry IQ (Azure AI Search)

You could build the plan-and-fan-out loop yourself, and section 5 of the implementation shows how. But Azure AI Search, now **Foundry IQ (Azure AI Search)**, has it built in as **agentic retrieval**.

**In plain English:** agentic retrieval is one search request that does its own planning. A model breaks your question into smaller searches, runs them at the same time, and hands back one merged, ranked pile of evidence with a log of what it did.

**The everyday analogy:** the head chef at the pass. A table orders six dishes. The chef doesn't cook them one at a time; she calls them out to the grill, fry and pastry stations at once, and one tray comes back. Where the analogy breaks: the head chef tastes every plate before it leaves. The knowledge base doesn't judge whether its merged results answer the question; that grading is still your job, in the next two sections.

**The objects:**

- A **knowledge source** points at content: a search index (such as `contracts-v2`), Blob or ADLS, indexed SharePoint, OneLake or uploaded files. Remote sources, such as remote SharePoint and web, are queried live.
- A **knowledge base** groups up to 10 knowledge sources (on most tiers), names the LLM used for planning and optional answer synthesis, and sets defaults such as reasoning effort and a maximum runtime (`maxRuntimeInSeconds`, 10–600, with a fallback of 90).

**What one retrieve call does:**

1. An LLM reads the question and the chat history and **plans subqueries**. It can correct spelling, split compound questions and pick which knowledge sources to query.
2. The subqueries **run in parallel** as hybrid searches against the chosen sources.
3. The **semantic ranker** reranks each subquery's results.
4. The results are **merged** into one grounding payload with references, plus an **activity log** that shows the plan, the subqueries and the token use.
5. Optionally, the knowledge base **synthesises an answer** with citations.

```mermaid
sequenceDiagram
  participant App as Contract API
  participant KB as Knowledge base contracts-kb
  participant P as Planner LLM in Azure OpenAI
  participant S as Azure AI Search contracts-v2
  participant SR as Semantic ranker
  App->>KB: retrieve with messages, effort low, source filters, user token
  KB->>P: plan subqueries from the question and chat history
  P-->>KB: 3 subqueries and the chosen knowledge sources
  par subquery 1
    KB->>S: hybrid search, 2024 MSA liability cap
  and subquery 2
    KB->>S: hybrid search, 2026 amendment liability cap
  and subquery 3
    KB->>S: hybrid search, list of 2024 MSA suppliers
  end
  S->>SR: candidates per subquery
  SR-->>KB: reranked results with scores
  KB->>KB: merge, dedupe, attach references and activity log
  KB-->>App: grounding content, references, activity log
  App->>App: grade evidence, then generate or abstain
```

*One call replaces a hand-written loop for the common multi-hop shape: plan once, search in parallel, merge.*

**Reasoning effort** controls how much planning happens:

| Effort | What it does | Status as of December 2026 |
|---|---|---|
| `minimal` | No model planning; queries all sources with the question as given | GA (`2026-10-01`) |
| `low` | LLM planning; selects up to 3 sources by default | GA (`2026-10-01`) |
| `medium` | LLM planning; selects up to 5 sources by default | GA (`2026-10-01`) |
| `auto` | Service picks the effort | Preview only (from `2026-08-01-preview`) |

**GA vs preview, precisely.** The GA contract in `2026-10-01` covers knowledge bases and knowledge sources; `minimal`, `low` and `medium` effort; model-backed planning and answer synthesis; citations; streaming over SSE; per-request source controls; and CORS for knowledge bases. Still **preview** (`2026-11-01-preview`): the "Microsoft Retriever 1" planning model, named knowledge-base tools, extra GPT-6 model IDs for the knowledge base, async file ingestion, and routing the knowledge base's model calls through APIM. Design production on the GA set.

Three more details matter for DocuMind:

- **It's exposed as an MCP tool.** A knowledge base exposes `knowledge_base_retrieve` over MCP, so an agent in Foundry Agent Service, Microsoft Agent Framework or any MCP client can call it as a tool. The Agentic SDLC track shows the same pattern for developer agents in [Grounding on internal docs: Foundry IQ through MCP](#agentic-context/h-grounding-on-internal-docs-foundry-iq-through-mcp).
- **Permissions flow through.** The end user's token goes in `x-ms-query-source-authorization`, so native document-level access control (GA in `2026-10-01`) trims every subquery. [Chapter 10](#rag-memory-security) covers it.
- **It's billed twice.** Foundry IQ retrieval tokens (free monthly allowance, then the Standard plan) **plus** your Azure OpenAI tokens for planning and synthesis.

> **Interview tip:** when someone says "agentic retrieval", ask "whose loop?". A built-in plan-and-fan-out step (like Foundry IQ knowledge bases) is one bounded call with a runtime cap. A free-running agent with a search tool is an unbounded loop. They have very different latency, cost and failure profiles, and the first is usually what the use case needs.

**A real-life worked example.** The week-1 question, replayed through `contracts-kb` at `low` effort during the pilot (counts illustrative):

1. The planner reads "For every supplier on our 2024 MSA, is the 2026 amendment's cap lower than the original?" and writes the three subqueries in the diagram above.
2. They run in parallel, in about 1.5 seconds, and each is reranked.
3. The merged payload lists 15 suppliers, not 17. Two MSAs never use the word "supplier"; they say "Contractor", so the hybrid search for the list missed them.
4. The activity log shows exactly that subquery and its results, which is how Gitanjali found the gap in ten minutes instead of a day.

The lesson went straight into the design: a list of contracts is an exact set, so it now comes from SQL over metadata, and only the clause look-ups go to the knowledge base.

> **Boundary check:** one retrieve call is bounded by its effort level and `maxRuntimeInSeconds`, but it is still **one plan**. The planner can't read the results and plan again inside the same call. If the second hop depends on what the first one found ("find the clause the amendment refers to, then read that clause"), you need a second call or your own loop. And it retrieves; it never decides whether the evidence is good enough.

**Edge cases and exceptions:**

- **Over-splitting.** The planner can turn a simple question into three subqueries and triple the search cost. Keep single-hop questions on the one-shot route, and use `minimal` effort when your code already has a well-formed query.
- **Runtime cap reached.** You get partial results. Read the activity log for which subqueries finished, and say in the answer what wasn't searched.
- **Missing user token.** Make the client fail closed if the `x-ms-query-source-authorization` value is absent, and test what your index returns without it rather than assuming.

> **Mini-challenge:** the planner writes the subquery "2026 amendment liability cap". One supplier's change is dated December 2025 and titled "Variation Agreement". What happens to that supplier, and what stops it happening again?

<details><summary>Answer</summary>

The subquery's keywords and meaning both lean towards "2026" and "amendment", so the variation agreement ranks low or not at all. That supplier is reported as missing, or worse, compared against the original cap as if nothing had changed. The fix is metadata, not wording: ingestion tags it `docType = amendment` with an `amendsDocId` whatever its title says ([Chapter 5](#rag-chunking)), and the plan filters on those fields instead of hoping the words match.

</details>

### Corrective RAG: grade the evidence before you trust it

**CRAG** comes from "Corrective Retrieval Augmented Generation" by Shi-Qi Yan, Jia-Chen Gu, Yun Zhu and Zhen-Hua Ling (arXiv 2401.15884). Its idea is simple and directly addresses the Norrvik failure: **check the retrieved documents before generating, and change course if they're bad.**

**In plain English:** before the model writes anything, look at what the search brought back and ask "is this actually about the question?" If yes, use it. If no, try again or admit you didn't find it.

In the paper, a lightweight **retrieval evaluator** scores each retrieved document's relevance to the question. The overall confidence then triggers one of three actions:

- **Correct** (at least one document is clearly relevant): keep the relevant documents and **refine** them. The paper splits documents into small strips, scores each strip and keeps only the relevant ones, which strips out noise before generation.
- **Incorrect** (nothing is relevant): throw the retrieved documents away and **search elsewhere**. In the paper, that's web search with a rewritten query.
- **Ambiguous** (in between): use **both** the refined documents and the external search.

The analogy is a lawyer's trainee who brings back a stack of files. Before writing the memo, a good senior lawyer flicks through and says "these three are the right files, these two are about a different client, go back and find the actual contract". CRAG makes that check a step in the pipeline instead of hoping the model notices.

Where the analogy breaks: the senior lawyer knows the client and spots the wrong party by name. A reranker score measures topical relevance only, so an assignment clause from the wrong supplier can score as well as one from the right supplier. That's why the ambiguous band below asks a party-aware question, and why counterparty resolution happens before search.

**Adapting CRAG for a private corpus.** DocuMind can't fall back to the public web for a customer's contract, and shouldn't. So the "incorrect" branch becomes:

1. **Rewrite and retry once**, with a different query formulation and, if the router extracted filters, relaxed filters (wider date range, no document-type filter).
2. If that also fails, **abstain specifically**: say what was searched and not found ("I couldn't find an agreement with a counterparty named Norrvik in your workspace"). A specific "not found" is a useful answer. A plausible answer from the wrong contract is a liability.

**The cheap evaluator you already have.** CRAG's evaluator is a trained model. DocuMind already gets a relevance score for free: the semantic ranker's `@search.rerankerScore` (0–4) from [Chapter 7](#rag-hybrid-rerank). So the evaluator becomes a two-tier check:

| Top reranker score | Grade | Action |
|---|---|---|
| 2.5 or higher | Correct | Generate from the chunks scoring 1.5 or more |
| 1.0 to 2.5 | Ambiguous | Ask a fast LLM grader "does this chunk answer the question, about the right party?" per chunk; keep the yes chunks |
| Below 1.0 | Incorrect | Rewrite and retry once; then abstain specifically |

*Thresholds are DocuMind's, set coarsely on the golden set and reviewed monthly, because reranker score distributions can drift.*

Most questions are graded "correct" by the reranker alone, so the LLM grader runs on only a minority of requests. That keeps CRAG's added latency close to zero on the common path.

**A real-life worked example.** The Norrvik question again, this time with the counterparty check switched off, so the grader has to catch it alone (timings illustrative):

| Step | What happens | Elapsed |
|---|---|---|
| Retrieve | Five assignment clauses from other suppliers; top reranker score 0.8 | 0.9 s |
| Grade | 0.8 is below 1.0: **incorrect** | +0 s |
| Rewrite | "Norrvik Logistics assignment consent clause", with the document-type filter relaxed | +0.4 s |
| Retrieve again | Top score 0.9: still incorrect, and no retries left | +0.9 s |
| Abstain | "I couldn't find an agreement with a counterparty named Norrvik in your workspace. I searched for assignment and consent clauses." | Total about 2.2 s |

No generation call ran at all. The failure path is cheaper than the old wrong answer, and far cheaper than the general counsel's phone call.

> **Boundary check:** CRAG catches **weak** evidence, not wrong evidence that scores well. A chunk from the 2024 original that scores 3.1 for a question about the 2026 amendment sails through as "correct". Version and party mistakes need metadata filters and the groundedness check. Thresholds also belong to one reranker and one corpus; recalibrate them whenever either changes.

**Edge cases and exceptions:**

- **Score drift after a ranker update.** The same golden-set questions shift band, and last quarter's thresholds over- or under-abstain. Alert when the weekly abstention rate moves by more than a few points.
- **Languages score differently.** If German chunks top out lower than English ones on the golden set, keep per-language thresholds rather than one compromise.
- **Ten ambiguous chunks means ten grader calls.** Batch them: one structured-output call that grades the whole list.

> **Mini-challenge:** for "What is the liability cap in the Northwind Freight 2026 amendment?", the reranker's top scores are 2.7, 2.6, 1.2, 0.9 and 0.4. Which chunks reach generation, does the LLM grader run, and what risk is left?

<details><summary>Answer</summary>

The top score is at least 2.5, so the grade is **correct**: the chunks scoring 1.5 or more (2.7 and 2.6) go to generation, and the LLM grader doesn't run. The remaining risk is a wrong version: if both chunks come from the 2024 original, which uses almost the same wording, they're topically perfect and factually wrong. Only an effective-date or document-type filter, or a groundedness check that confirms the cited clause belongs to the named amendment, catches that.

</details>

### Self-RAG: critique retrieval and the answer

**Self-RAG** comes from "Self-RAG: Learning to Retrieve, Generate, and Critique through Self-Reflection" by Akari Asai, Zeqiu Wu, Yizhong Wang, Avirup Sil and Hannaneh Hajishirzi (arXiv 2310.11511). The paper **trains** a language model to emit special **reflection tokens** as it generates:

- **Retrieve:** does this point in the answer need retrieval at all?
- **IsRel:** is this retrieved passage relevant?
- **IsSup:** is the generated statement supported by the passage (fully, partially or not at all)?
- **IsUse:** is the overall response useful?

Because the model emits these tokens itself, it can decide when to retrieve, generate candidates from several passages, and pick the best-supported one.

**In plain English:** Self-RAG asks four questions at four moments: do I need to look anything up? Is what I found relevant? Does each sentence I wrote follow from what I found? Did I answer what was asked?

**The everyday analogy:** cricket's review system. The on-field umpire gives a decision, and the third umpire checks the replay and overturns it only on clear evidence. The groundedness check is the third umpire for every claim in the answer. Where the analogy breaks: the third umpire has a camera that recorded what actually happened. Your grader is another model reading the same text, and it can be wrong too. It's a second opinion, not ground truth.

You can't use the paper's trained model with an Azure OpenAI deployment; the flagship models don't emit Self-RAG's reflection tokens. What production systems take from Self-RAG is the **structure**: decide whether to retrieve, grade relevance, check that the answer is supported, and check that it answers the question. Each check becomes an explicit step with a grader: a reranker score, a small LLM call with structured output, or a rule.

| Self-RAG reflection | Production equivalent at DocuMind |
|---|---|
| Retrieve? | Router: `clarify` or chit-chat needs no retrieval; everything else does |
| IsRel | CRAG-style grading: reranker score, then an LLM grader for the ambiguous band |
| IsSup | Groundedness check after generation: every sentence with a claim must cite a chunk that supports it |
| IsUse | Answer check: does the answer address the question asked (not a neighbouring one)? |

The groundedness check is the one that would have caught the month-2 hallucinated clause from [Chapter 3](#rag-context-engineering) as well. It's one extra LLM call after generation, so it adds latency. DocuMind runs it synchronously only on the contract route, where a wrong clause is expensive, and asynchronously (sampled, for monitoring) on support. Scoring generated answers at scale with LLM judges is covered in the [LLMOps and AI Evaluation track](#llmops-story).

**A real-life worked example.** A contract answer comes back with three claims (illustrative):

| Claim | Cited chunk | Groundedness grader |
|---|---|---|
| "Liability is capped at the fees paid in the previous 12 months." | Clause 12.1 | Supported |
| "The cap doesn't apply to data-protection breaches." | Clause 12.3 | Supported |
| "The supplier must report a breach within 24 hours." | Clause 12.3 | **Not supported**: 12.3 says nothing about timing |

The third claim came from model memory. The graph takes the one allowed regeneration with the note "claim 3 is unsupported; remove it or cite a chunk that supports it". The new answer keeps the first two claims and adds "the retrieved clauses don't state a notification period". One extra grader call, roughly 0.6–1 second, on the contract route only.

> **Boundary check:** grounded isn't the same as correct. If retrieval brought back the superseded version of a clause, an answer can be perfectly grounded in it and still wrong. The check is also probabilistic, so it needs a golden set of its own (see "the grader that agreed with everything" in the war stories).

**Edge cases and exceptions:**

- **Inferences that join two clauses** ("so the cap doesn't cover this leak") are supported only by both chunks together. Give the grader every chunk the claim cites, or it flags sound reasoning as unsupported.
- **Numbers and dates in different forms** ("12 months" against "the twelve months before the claim") trip graders. Normalise numbers in code where you can, and include such pairs in the grader's golden set.

### The agent as a state machine

Put routing, retrieval, grading, retries and the groundedness check together and you get a small **state machine**. Writing it as an explicit graph, not a free-running loop, is the single most important engineering decision in this chapter. You can see every path, test every transition and put a budget on every cycle.

```mermaid
stateDiagram-v2
  [*] --> Route
  Route --> Clarify: ambiguous question
  Route --> SqlQuery: metadata question
  Route --> Retrieve: document question
  Route --> GlobalSummary: whole-corpus question
  Clarify --> [*]
  SqlQuery --> Generate
  GlobalSummary --> Generate
  Retrieve --> Grade
  Grade --> Generate: correct
  Grade --> LlmGrade: ambiguous
  Grade --> Rewrite: incorrect and retries left
  Grade --> Abstain: incorrect and no retries left
  LlmGrade --> Generate: some chunks kept
  LlmGrade --> Rewrite: none kept and retries left
  LlmGrade --> Abstain: none kept and no retries left
  Rewrite --> Retrieve
  Generate --> CheckGrounded
  CheckGrounded --> Answer: every claim supported
  CheckGrounded --> Generate: unsupported claim and one regeneration left
  CheckGrounded --> Abstain: still unsupported
  Answer --> [*]
  Abstain --> [*]
```

*CRAG lives in Grade, LlmGrade and Rewrite. Self-RAG's checks live in Route, Grade and CheckGrounded. Every cycle has a counter.*

Two exits matter as much as the happy path:

- **Abstain** is a first-class outcome, with its own response template, its own metric and its own dashboard. Mrunal asked for a weekly sample of abstentions so she can see whether the bot is too cautious.
- **Clarify** is cheaper than guessing. A one-line question back to the user ("Which agreement do you mean: the 2024 MSA or the 2026 amendment?") saves a wasted retrieval and a wrong answer.

**In plain English:** instead of telling a model "keep going until you're done", you draw the agent as a flowchart with named boxes, fixed arrows and a counter on every loop, then write code that can only move along those arrows.

**The everyday analogy:** railway signalling. Trains run only on laid track, signals decide which way the points switch, and a train can circle a loop line only as many times as the timetable allows. Where the analogy breaks: a signaller can stop everything by hand in an emergency. Your graph has no human at the lever, so the emergency exits (Abstain, Clarify) must be drawn in from the start.

**A real-life worked example.** The Norrvik request from the CRAG example, traced through the graph:

| # | State | Counter after the step | Decision |
|---|---|---|---|
| 1 | Route | — | Document question, go to Retrieve |
| 2 | Retrieve | attempts 0 | 5 chunks |
| 3 | Grade | attempts 0 | Top 0.8, incorrect, a retry is left |
| 4 | Rewrite | attempts 1 | New query, relaxed filter |
| 5 | Retrieve | attempts 1 | 5 chunks |
| 6 | Grade | attempts 1 | Top 0.9, incorrect, no retries left |
| 7 | Abstain | — | Specific "not found" |

Seven steps, two searches, no generation, and every step is in the trace with its counter. When Mrunal asks "why did it say not found?", the answer is a table, not a guess.

> **Boundary check:** a state machine makes failures visible and bounded; it doesn't make the graders right. Every new edge is also a new path to test, so each one needs a golden-set question that exercises it, or it will first run in production.

**Edge cases and exceptions:**

- **Two cycles, one counter.** Rewrite is reached from Grade and from LlmGrade. Share a single retry counter across every path back to Retrieve, or the two loops can each use their full allowance.
- **Streaming.** You can't unsend a token that later fails the grounding check. Stream progress ("searching 3 sources") while the graph runs, and stream the answer only after CheckGrounded passes.

> **Mini-challenge:** to "fetch more evidence", a developer adds the edge `CheckGrounded --> Retrieve` for unsupported claims, without touching any counter. What can now happen, and what's the smallest safe fix?

<details><summary>Answer</summary>

Retrieve, Grade, Generate, CheckGrounded, Retrieve can cycle with no counter on that loop. In the LangGraph version it runs until the `recursion_limit` of 12 stops it with an error, so the user gets a failure after several seconds instead of an answer or an honest abstention. The smallest fix is to send that edge to Rewrite, which increments the shared `attempts` counter, and to add a golden-set case that exercises it.

</details>

### Iterative retrieval budgets

Nilesh's 15-second loop had no budget. The model kept calling `search_contracts` until it felt satisfied, and on a hard question it never quite did. Every agentic retrieval path at DocuMind now has four budgets, enforced in code (not in the prompt, because a prompt is a suggestion):

| Budget | Single-hop route | Multi-hop route | Why |
|---|---|---|---|
| Retrieval rounds (plan, search, grade) | 2 (one retry) | 3 | Each round costs a search plus grading |
| Tool calls in total | 3 | 8 | Stops repeat-search loops |
| Tokens in context from retrieval | 6,000 | 16,000 | Bigger contexts cost more and dilute attention (lost in the middle) |
| Wall-clock for retrieval | 2 s | 6 s | Fits the p95 target with generation |

When a budget runs out, the agent doesn't fail. It **answers with what it has and says what's missing** ("I compared 14 of the 17 suppliers; 3 amendments weren't found"). Partial, honest answers beat timeouts.

Three techniques brought the multi-hop p95 from 15 s to about 5 s (illustrative numbers from DocuMind's tests):

1. **Plan once, fan out in parallel.** One planning call produces all the subqueries; they run concurrently. The old loop planned, searched and re-planned one step at a time.
2. **Retrieve for the set, not the item.** "List the 2024 MSA suppliers" is a SQL query over metadata, not 17 vector searches. The plan mixes routes.
3. **Grade with the reranker first.** The LLM grader runs only on the ambiguous band.

```mermaid
gantt
  title Multi-hop question, illustrative timeline in ms
  dateFormat x
  axisFormat %L
  section Before, free loop
  Think and search 1 :b1, 0, 1600ms
  Think and search 2 :b2, after b1, 1600ms
  Think and search 3 :b3, after b2, 1600ms
  Think and search 4 to 8 :b4, after b3, 8000ms
  Write answer :b5, after b4, 2200ms
  section After, plan and fan out
  Route and plan :a1, 0, 900ms
  SQL supplier list :a2, after a1, 400ms
  Parallel hybrid subqueries :a3, after a1, 1500ms
  Grade with reranker scores :a4, after a3, 50ms
  Write answer :a5, after a4, 2200ms
```

*The old loop was sequential: each step waited for the model to decide the next one. The new path plans once and searches in parallel.*

> **Aha!** Most of the latency of an agent loop is **model thinking between tool calls**, not the tools themselves. Fewer, larger, parallel steps beat many small sequential ones. That's why a single planning call followed by parallel subqueries is the default shape for multi-hop retrieval.

**In plain English:** a budget is a hard stop written in code: this many searches, this many tokens, this many seconds. When it's reached, the agent answers with what it has and says what it couldn't do.

**The everyday analogy:** a builder's fixed-price quote with a ceiling. When the money runs out, the work stops and you get a list of what wasn't done, not a surprise invoice. Where the analogy breaks: a builder can phone you to ask for more. The agent can't, so the "here's what's missing" sentence in its answer is that phone call.

**A real-life worked example.** The 17-supplier comparison under the multi-hop budget from section 4 of the implementation: 8 tool calls, 6 seconds, 16,000 context tokens, with each search charged 4,000 tokens and each list call 500.

| Call | Tool | Calls used | Tokens charged | Result |
|---|---|---|---|---|
| 1 | List the 2024 MSA suppliers | 1 | 500 | 17 suppliers |
| 2 | Search the original caps | 2 | 4,500 | 17 caps found |
| 3 | Search the 2026 amendment caps | 3 | 8,500 | 12 found |
| 4 | Search caps for the 5 missing | 4 | 12,500 | 2 more found, 14 in total |
| 5 | Search "variation agreements" for the last 3 | — | Would be 16,500 | Refused: "Context budget used. Answer now." |

The answer: "I compared 14 of the 17 suppliers; the amendments for 3 weren't found", with their names. Notice that the **token** budget stopped the loop at five calls, long before the eight-call limit. Budgets interact, and the tightest one wins.

> **Boundary check:** budgets cap cost and latency; they don't make a partial answer correct. A budget set too tight quietly turns answerable questions into "14 of 17" answers. Track how often each budget is hit per route; if one stops a fifth of multi-hop questions, either the budget or the plan is wrong.

**Edge cases and exceptions:**

- **Estimated against actual tokens.** The C# budget charges 4,000 per search whatever comes back. Charge the tokens actually returned, or one large result set slips under the estimate.
- **A budget shared by accident.** Registering the budget object as a singleton in dependency injection means the first few requests of the day spend everyone's allowance. Create it per request, as the code does.
- **Parallel tool calls.** If the framework is configured to run several tool calls at once, a plain `++` counter can let two calls past the last slot. Use an atomic counter once concurrency is on.

> **Mini-challenge:** with the same budget (8 calls, 16,000 tokens, 4,000 per search, 500 per list), what's the largest number of searches that can succeed if the agent never calls the list tool, and which limit stops the next one?

<details><summary>Answer</summary>

Four. Four searches charge exactly 16,000 tokens, which is not over the limit; the fifth would make 20,000 and is refused by the token budget. The call budget of 8 is never reached.

</details>

### GraphRAG: answering questions about the whole corpus

Jayashree's "top five themes" question needs a different kind of index. **GraphRAG** comes from "From Local to Global: A Graph RAG Approach to Query-Focused Summarization" by Darren Edge, Ha Trinh, Newman Cheng, Joshua Bradley, Alex Chao and colleagues at Microsoft (arXiv 2404.16130). The open-source library is `graphrag`, at **version 3.3.0** (released 2026-10-08) as of December 2026.

The analogy: one-shot RAG is searching a library for the right page. GraphRAG is hiring analysts to read the whole library in advance, draw a map of who and what is connected to what, group the map into neighbourhoods, and write a briefing note on each neighbourhood. When someone asks "what are the big themes?", you read the briefing notes, not the books.

**In plain English:** GraphRAG reads every document in advance with an LLM, writes down who and what is connected, groups those connections into topics, and writes a summary of each topic. Questions about the whole collection are then answered from the summaries. Where the analogy breaks: real analysts notice when a new book arrives. GraphRAG's notes are frozen at the last build, and the analysts are paid by the page every time you rebuild.

#### The indexing pipeline

```mermaid
flowchart TB
  D["Documents<br/>10,000 contracts"] --> TU["Text units<br/>chunks of about 1,200 tokens"]
  TU --> EX["LLM extraction per unit<br/>entities and relationships"]
  EX --> GL["Gleaning passes<br/>ask again for missed entities"]
  GL --> SUM["Merge and summarise<br/>descriptions per entity"]
  SUM --> G["Knowledge graph<br/>nodes and edges"]
  G --> LD["Leiden community detection<br/>hierarchical levels"]
  LD --> CR["LLM community reports<br/>one per community per level"]
  CR --> EMB["Embed entities, text units<br/>and reports"]
  EMB --> OUT["Parquet tables and<br/>vector store"]
```

*Every box with "LLM" in it is a call per item. That's where the cost goes.*

Step by step:

1. **Text units.** Documents are split into chunks (the library's default chunk size has changed between versions; check the current defaults).
2. **Entity and relationship extraction.** For each text unit, an LLM extracts **entities** (organisations, people, places, contract types, obligations, and any types you configure) with descriptions, and **relationships** between them with descriptions and strengths. For contracts: "Northwind Freight" `--supplier of-->` "Customer"; "Liability cap" `--set by-->` "Clause 14.2".
3. **Gleanings.** The library can ask the model again: "many entities were missed, add them". Each gleaning pass is another LLM call per text unit, which improves recall and roughly doubles extraction cost.
4. **Description summarisation.** The same entity appears in many text units with different descriptions. An LLM merges them into one description per entity and per relationship.
5. **Community detection.** The **Leiden** algorithm groups the graph into **communities**: densely connected clusters of entities. It runs hierarchically, so level 0 has a few broad communities, and deeper levels split them into many narrow ones.
6. **Community reports.** For every community at every level, an LLM writes a **report**: a title, a summary, key findings and an importance rating, grounded in the entities, relationships and claims inside it.
7. **Embeddings.** Entity descriptions, text units and community reports are embedded for the local and DRIFT query modes.

**A real-life worked example.** Three clauses from three contracts, as the pipeline sees them (illustrative):

| Source text | Entities and relationships extracted | Community |
|---|---|---|
| Northwind Freight MSA: "No sub-processor without prior written approval." | Northwind Freight `--requires approval for-->` sub-processor appointment | A: sub-processor control |
| Acme MSA: "Sub-processors may be appointed on 30 days' notice; the Customer may object." | Acme `--notice and objection for-->` sub-processor appointment | A: sub-processor control |
| Brightwater MSA: "Liability is capped at 12 months' fees, except data-protection breaches." | liability cap `--excludes-->` data-protection breach | B: liability limits |

Community A's report might read "sub-processor terms vary between prior approval and notice-and-objection". Multiply that by thousands of contracts and you have the raw material of a theme.

> **Boundary check:** the graph only contains what the extraction prompt looks for. An entity type you didn't list (service credits, say) is mostly invisible, so its theme can't emerge. Extraction is also non-deterministic: two builds from the same input differ a little, so don't diff two builds and call the changes "trends".

**Edge cases and exceptions:**

- **Defined terms.** "Northwind Freight Ltd", "Northwind" and "the Supplier" become three nodes unless resolved. Map them through the counterparty table before or after extraction.
- **Boilerplate.** Clauses copied into every contract form huge, dense communities that tell you everyone has a governing-law clause. Filter template text before extraction.

#### The query modes

The library offers four query methods: **Global**, **Local**, **DRIFT** and **Basic**.

- **Global search** answers whole-corpus questions with **map-reduce over community reports**. It picks a level of the hierarchy, splits that level's reports into batches, and asks the LLM in parallel to extract key points with importance scores from each batch (map). Then it ranks the points and asks the LLM to write a final answer from the best ones (reduce). It never looks at raw chunks.
- **Local search** answers questions about **specific entities**. It finds the entities most related to the question (by embedding their descriptions), then gathers their relationships, neighbouring entities, the source text units and the relevant community reports, and packs them into one context window.
- **DRIFT search** (announced by Microsoft Research in November 2024, shipped in the library) combines the two. It starts with a global-style primer from the most relevant community reports, generates follow-up questions from that primer, and answers them with local search, then folds everything into one answer. Use it for questions that are broad but anchored, such as "How do our suppliers' liability terms differ, and which suppliers are outliers?"
- **Basic search** is plain vector RAG over the text units, included for comparison.

| Question | Best tool |
|---|---|
| "Top five recurring themes across all contracts" | Global |
| "What do we know about Northwind Freight across all its agreements?" | Local |
| "How do suppliers' liability terms differ, and which are outliers?" | DRIFT |
| "What's the notice period in clause 13.1 of the Acme MSA?" | None of them: one-shot hybrid RAG |

> **Mini-challenge:** Sushma asks: "Which counterparties appear both in sub-processor disputes and in liability-cap carve-outs?" Which query mode fits, and is GraphRAG needed at all?

<details><summary>Answer</summary>

It's entity-centred across two topics, so local search (or DRIFT, if it should also explain the differences) fits better than global, which returns themes rather than a list. But if sub-processor terms and carve-outs are already extracted as metadata fields, it's a SQL query, which is exact, instant and costs no tokens. Check the cheap route first.

</details>

```mermaid
sequenceDiagram
  participant U as Jayashree via the portfolio insights page
  participant API as Insights API
  participant GR as GraphRAG global search
  participant LLM as Azure OpenAI
  U->>API: top five recurring themes across all contracts
  API->>API: check cache for this tenant and index version
  API->>GR: global search at community level 1
  GR->>GR: shuffle and batch the level 1 community reports
  par map over batches
    GR->>LLM: batch 1 of reports, extract points with importance
  and
    GR->>LLM: batch 2 of reports, extract points with importance
  and
    GR->>LLM: batch N of reports, extract points with importance
  end
  LLM-->>GR: rated key points from every batch
  GR->>GR: rank points, keep the best within the token budget
  GR->>LLM: reduce, write the answer from the top points
  LLM-->>GR: themes with report references
  GR-->>API: answer and the community reports it used
  API->>API: cache for this index version
  API-->>U: five themes, each with sample contracts to open
```

*Global search reads summaries, not documents. That's why it can answer a corpus-wide question, and why its answer is only as good as the summaries.*

For Jayashree's question, the global search answer comes back with themes such as "data-protection obligations tightened in 2025–26 amendments", "liability caps tied to annual fees", "service credits replacing termination rights" and "sub-processor approval rules", each with the community reports behind it. Mrunal spot-checks the themes against a sample of contracts and agrees with four of the five; the fifth merges two different concepts, which is a known weakness of summary-of-summary pipelines.

#### The indexing cost, with illustrative maths

This is where the debate in week 2 got heated. Here's the arithmetic Pradyumna put on the whiteboard. Every number is **illustrative**: token counts depend on your prompts, chunk size, entity types and model, and prices aren't quoted on this site.

**Corpus:** 10,000 contracts × 25 pages × 500 tokens per page = **125 million tokens**.

**Text units:** at roughly 1,100 new tokens per unit (1,200 with overlap), about **113,600 units**.

| Stage | Calls | Input tokens per call | Output tokens per call | Total tokens |
|---|---|---|---|---|
| Extraction, first pass | 113,600 | \~3,700 (prompt, examples, text) | \~1,000 | \~534 M |
| Gleaning, one extra pass | 113,600 | \~4,900 (includes the first output) | \~500 | \~614 M |
| Description summaries | \~150,000 | \~1,500 | \~200 | \~255 M |
| Community reports | \~20,000 | \~8,000 | \~1,500 | \~190 M |
| **Total** | | | | **\~1.59 billion** |

*Compare that with embedding the same corpus for vector RAG: about 125 million tokens through an embedding model, once.*

```mermaid
pie title Illustrative GraphRAG indexing tokens, about 1.59 billion
  "Entity extraction, first pass" : 534
  "Gleaning pass" : 614
  "Entity and relationship summaries" : 255
  "Community reports" : 190
```

*Gleaning alone costs more than the first extraction pass. It's the first knob to turn down in a pilot.*

Turning tokens into money, at **illustrative** rates of £1 per million input tokens and £4 per million output tokens for a small model (not a price list; use your own rates):

- About 1.36 billion input tokens and 0.23 billion output tokens comes to roughly **£2,300 per full index build** on a small model.
- On a model ten times the price, roughly **£23,000 per build**.
- Embedding the same corpus for vector RAG, at an illustrative £0.10 per million tokens: about **£12.50**.

And time: at an illustrative quota of 2 million tokens per minute, 1.59 billion tokens takes about **13 hours** of continuous throughput, if nothing is throttled.

The cost isn't just the first build:

- **Updates.** New contracts arrive every day. The library has an incremental update path, but new entities can change communities, and changed communities need new reports. Check the current docs for how incremental indexing behaves in 3.x before you plan around it.
- **Prompt tuning.** The default extraction prompts are generic. Contract entities need tuned prompts (the library has an auto-tuning step), and every prompt change means re-extraction.
- **Model changes.** A new extraction model means a new graph.
- **Query cost.** Global search maps over many community reports. At level 1 with, say, 1,200 reports of about 1,000 tokens each, one question reads more than a million tokens. That's affordable for a weekly board report and absurd for a chat box with thousands of users.

**DocuMind's decision.** No GraphRAG for chat. Instead, a **per-tenant "portfolio insights" batch job** for the enterprise tier, run weekly on a small model with one gleaning pass at most, prompt-tuned for contract entities, and cached by index version. Global search results are pre-computed for a fixed set of questions ("top themes", "unusual terms", "obligations by counterparty") and shown on an insights page with links into the contracts. Free-form global questions are allowed, rate-limited, for a few named users per tenant.

> **Boundary check:** the arithmetic scales with the corpus **and** with the number of rebuilds. If one tenant held all 10,000 contracts, a weekly full rebuild would be 52 builds a year, roughly £120,000 at the illustrative small-model rates, before any query cost. That's why the incremental path, a small model and a measured pilot come before any commitment.

One more trap: the 13-hour figure assumes no 429s. On a quota shared with live chat, the batch job and your users throttle each other, so give the job its own deployment or an off-peak window.

> **Mini-challenge:** Pradyumna proposes dropping the gleaning pass. Using the table and the illustrative rates, roughly how many tokens, how much money and how much time does one build save, and what do you give up?

<details><summary>Answer</summary>

Gleaning is about 614 million tokens: 113,600 × 4,900, or about 557 million input, plus 113,600 × 500, or about 57 million output. At £1 and £4 per million, that's about £557 + £227, roughly £780, so a build falls from about £2,300 to about £1,500. At 2 million tokens a minute it saves about 5 hours of the 13. You give up the entities the first pass missed; measure how many on the 5% pilot before deciding.

</details>

> **Watch out!** **Community reports mix documents.** A community about "sub-processor approval" summarises clauses from many contracts. If one GraphRAG index spans several tenants, or users with different permissions, a community report can leak one customer's terms into another's answer. There's no way to security-trim a summary after the fact. Build **one graph per tenant** (and per permission boundary inside a tenant if needed). [Chapter 10](#rag-memory-security) explains why trimming must happen before retrieval, and summaries are the extreme case.

#### When NOT to use GraphRAG

- **Most questions are local lookups.** "What's the notice period in this contract?" is cheaper, faster and better cited with hybrid search plus a reranker.
- **The corpus changes daily** and answers must reflect today's documents.
- **You need verbatim citations.** Community reports are paraphrases of paraphrases. Legal answers must cite the clause, not a summary of a cluster.
- **Permissions vary inside the corpus** and you can't afford a graph per permission boundary.
- **Your entity types are fuzzy.** If you can't say which entities and relationships matter, extraction will produce a noisy graph, and the summaries will be noisy too.
- **The budget can't absorb rebuilds.** A pilot on 5% of the corpus, with the real prompts, tells you the real cost per million tokens of source text before you commit.

#### LazyGraphRAG and RAPTOR: cheaper alternatives to know

**LazyGraphRAG** was announced by Microsoft Research on 2024-11-25. It defers the expensive LLM work from indexing to query time: indexing uses cheaper NLP techniques to build a lightweight concept graph, and the LLM is used only for the parts of the graph a query needs. The announcement reports indexing costs close to vector RAG and far below full GraphRAG. Treat the specific figures as the authors' claims. A June 2025 editor's note says LazyGraphRAG ships in Microsoft Discovery and Azure Local. This track's fact check found no evidence that it's part of the open-source `graphrag` library, so check the current docs before planning around it.

**RAPTOR** ("RAPTOR: Recursive Abstractive Processing for Tree-Organized Retrieval", Parth Sarthi and colleagues, arXiv 2401.18059) builds a **tree of summaries**: it clusters chunks, summarises each cluster, clusters the summaries, and repeats. At query time, you search across all levels, so a broad question can match a high-level summary and a narrow one can match a leaf chunk. It has no entity graph, so it's cheaper and simpler than GraphRAG, and it suits long documents or document sets where you want "zoom levels" more than "who is connected to whom".

```mermaid
quadrantChart
  title Retrieval patterns, indexing cost against corpus-wide capability
  x-axis Low indexing cost --> High indexing cost
  y-axis Passage-level answers --> Corpus-wide answers
  quadrant-1 Pay for it when global questions matter
  quadrant-2 Good value for broad questions
  quadrant-3 Default for most questions
  quadrant-4 Avoid
  One-shot hybrid RAG: [0.1, 0.1]
  Agentic retrieval: [0.15, 0.35]
  CRAG and Self-RAG checks: [0.12, 0.15]
  RAPTOR summary tree: [0.5, 0.6]
  LazyGraphRAG: [0.25, 0.7]
  GraphRAG global: [0.9, 0.92]
  GraphRAG local and DRIFT: [0.88, 0.6]
```

*Positions are illustrative. LazyGraphRAG's position reflects the announcement's claims, not DocuMind's measurements.*

> **Boundary check:** neither alternative is free. LazyGraphRAG moves LLM cost from indexing to query time, so a popular global question is paid for on every ask unless you cache it. RAPTOR's summaries still paraphrase and still mix documents, so the one-index-per-permission-boundary rule applies to its trees too.

## Boundaries, trade-offs and anti-patterns

### When to use it

- **A router: almost always,** once you have more than one kind of question. It's one fast call, and it stops expensive paths running on easy questions.
- **Agentic retrieval (plan and fan out)** when a meaningful share of questions compare, list-then-check or follow references across documents. Start with Foundry IQ knowledge bases at `low` effort before writing your own loop.
- **CRAG-style grading on every route.** With the reranker as the first-tier grader, it costs almost nothing on the common path and turns silent failures into explicit abstentions.
- **Self-RAG-style groundedness checks** where a wrong statement is expensive: legal, financial, medical, and anything a customer acts on.
- **GraphRAG** for scheduled, corpus-wide sensemaking over a stable, well-defined corpus within one permission boundary, where the questions are known in advance and the answers can be cached.

### When NOT to use it

- **Don't make every question agentic.** At DocuMind, 80% of contract questions were single-hop. An agent loop would have tripled their latency and token cost.
- **Don't let the model own the loop budget.** "Stop when you have enough" in a prompt isn't a budget. Counters in code are.
- **Don't fall back to the public web for private questions.** CRAG's web fallback is right for open-domain QA and wrong for "what does my contract say?".
- **Don't use GraphRAG as a better vector index.** For local questions, hybrid search with a reranker is cheaper, fresher and better cited.
- **Don't build one GraphRAG index across tenants or permission levels.** Summaries can't be security-trimmed.
- **Don't add an LLM grader where a score will do.** Use the reranker score first and the LLM grader only for the ambiguous band.

> **Mini-challenge:** Satish wants the support bot to "become agentic", because some questions need two look-ups: error code, then the fix for that firmware version. Most support questions are single-hop, and the p95 target is under 4 seconds. What do you build?

<details><summary>Answer</summary>

Not a free-running agent. The two-hop shape is known in advance, so code it as two steps: an exact look-up of the error code (keywords, not vectors, as in [Chapter 7](#rag-hybrid-rerank)), then a hybrid search for the fix filtered by firmware version. The router keeps every single-hop question on the one-shot path, CRAG grading runs on both, and the retrieval budget stays at about 2 seconds. No GraphRAG: nobody is asking about the whole corpus.

</details>

### Hard boundaries and failure modes

| Failure mode | What you see | Cause | Fix |
|---|---|---|---|
| Runaway loop | 40-second answers, repeated identical searches | No budget; the model re-plans after every call | Code-enforced rounds, tool-call and time budgets; dedupe identical calls |
| Confident wrong-party answer | A real clause from the wrong contract | Relevant-looking but wrong chunks; low scores ignored | CRAG grading; counterparty resolution; specific abstention |
| Over-abstention | "I couldn't find that" on answerable questions | Thresholds too strict, or drifted reranker scores | Coarse thresholds; weekly review of an abstention sample |
| Router misroute | Counting questions answered from 5 chunks | No `sql` route, or weak router examples | Route enum with examples; golden set per route |
| Self-query filter injection | Filters on fields the user shouldn't control | Model writes OData directly | Model returns allow-listed values; code builds the filter and adds tenant scope |
| Agentic retrieval timeout | Partial results after `maxRuntimeInSeconds` | Too many sources or effort too high | Lower effort; fewer sources per knowledge base; per-request source controls |
| GraphRAG summary drift | Themes that merge distinct concepts | Summaries of summaries lose distinctions | Spot-check by domain experts; tuned prompts; link every theme to source contracts |
| GraphRAG staleness | Themes miss last month's contracts | Expensive rebuilds run rarely | Show the index date; incremental updates; scheduled rebuilds |
| Cross-tenant leak in summaries | One customer's terms in another's answer | Shared graph across tenants | One graph per tenant and permission boundary |
| Prompt injection through retrieved text | Agent follows instructions found in a document | Retrieved content treated as instructions | Spotlighting, Prompt Shields for documents, least-privilege tools; see the Agentic SDLC security chapter |

> **Watch out!** An agent that can retrieve **and** act is a much bigger target for prompt injection than one-shot RAG, because retrieved text can steer the next tool call. The defences (treating retrieved content as data, restricting tools, approvals for side effects) are covered in [Prompt injection: when data becomes instructions](#agentic-security/h-prompt-injection-when-data-becomes-instructions) and [LLM01 Prompt Injection](#sec-owasp-llm/h-llm01-prompt-injection). Don't re-invent them here; apply them.

## Architecture decision matrix

### Which pattern for which question

| | One-shot hybrid RAG | Agentic retrieval | CRAG and Self-RAG checks | GraphRAG global | GraphRAG local or DRIFT | RAPTOR |
|---|---|---|---|---|---|---|
| Single fact in one document | Best | Overkill | Add on top | Wrong tool | Overkill | Works |
| Multi-hop across documents | Weak | Best | Add on top | Wrong tool | Good for entity-centred hops | Weak |
| Whole-corpus themes | Can't | Can't | n/a | Best | Partial | Partial |
| Weak or missing evidence | Answers anyway | Answers anyway | Best | Answers from summaries | Answers anyway | Answers anyway |
| Typical added latency (illustrative) | Baseline, about 1.5 s to first token | +1–3 s | +0–1 s | Seconds to tens of seconds; batch it | +2–5 s | +0.5 s |
| Indexing cost | Embeddings only | Same index | None | Very high | Very high (same graph) | Medium (summaries) |
| Freshness | Minutes | Minutes | n/a | Rebuild cadence | Rebuild cadence | Rebuild cadence |
| Citations | Verbatim chunks | Verbatim chunks | Verbatim chunks | Community reports | Mixed | Summaries and chunks |
| DocuMind use | Default | `multi` route | All routes | Weekly insights job | Pilot only | Not adopted |

### Build vs buy for the loop

| | Foundry IQ knowledge base | Microsoft Agent Framework 1.0 | LangGraph 1.x |
|---|---|---|---|
| What you get | Planning, parallel subqueries, semantic reranking, merge, citations, MCP endpoint | Agents, tools, middleware, graph workflows, OpenTelemetry, Python and .NET | Explicit state graphs with checkpoints, Python and JS |
| Who owns the loop | The service, bounded by effort and `maxRuntimeInSeconds` | You | You |
| Grading and fallback | Yours, on the returned results | Yours, as workflow steps or middleware | Yours, as nodes and conditional edges |
| Best when | Retrieval over Azure content with standard multi-hop shapes | .NET or Python teams on Azure wanting one supported framework | Python teams already on LangChain or needing fine-grained graph control |
| Status as of December 2026 | GA in `2026-10-01`; some features preview | 1.0 GA since 2026-04-03; replaces Semantic Kernel and AutoGen for new work | 1.0 since October 2025; `langgraph` 1.2.x current |

DocuMind's split: **Foundry IQ knowledge bases** do the retrieval planning; **Microsoft Agent Framework** hosts the contract agent, router and graders in C#; the data-science team prototypes new graders in **LangGraph** before porting them. The framework overview is in [The Microsoft agent family, who's who](#azure-agents/h-part-4-the-microsoft-agent-family-who-s-who).

```mermaid
flowchart LR
  U["Contract analyst"] --> APIM["API Management<br/>apim-documind"]
  APIM --> AG["Contract agent<br/>Microsoft Agent Framework<br/>on Azure Container Apps"]
  AG --> AOAI["Azure OpenAI<br/>router, graders, generation"]
  AG --> KB["Azure AI Search<br/>knowledge base over contracts-v2"]
  AG --> PG["Azure Database for PostgreSQL<br/>contract metadata, read-only views"]
  AG --> CACHE["Azure Managed Redis<br/>cached insights and plans"]
  JOB["Weekly GraphRAG job<br/>Azure Container Apps job"] --> AOAI
  JOB --> ST["Storage Account<br/>per-tenant graph output"]
  AG --> ST
  ID["Microsoft Entra ID"] -.-> AG
  ID -.-> JOB
```

*The live path never builds a graph. The weekly job does, per tenant, and the agent only reads its cached output.*

## Python, C# and Azure implementation

All samples use managed identity and the OpenAI v1 endpoint on Azure. Deployment names are placeholders: the router and graders use a small, fast GPT-5.x-family model; generation uses a GPT-5.6 or GPT-6.x-family model through the Responses API. Agent Framework and agentic retrieval APIs are new and still changing: everything marked "shape only" needs checking against the current docs.

### 1. The router, with structured output

**Python** (Responses API, `responses.parse` with a Pydantic model):

```python
import os
from enum import Enum
from typing import Optional
from pydantic import BaseModel
from azure.identity import DefaultAzureCredential, ManagedIdentityCredential, get_bearer_token_provider
from openai import OpenAI

credential = (ManagedIdentityCredential(client_id=os.environ["AZURE_CLIENT_ID"])
              if os.environ.get("RUNNING_IN_AZURE") else DefaultAzureCredential())
llm = OpenAI(base_url=f"{os.environ['AOAI_ENDPOINT']}/openai/v1/",
             api_key=get_bearer_token_provider(credential, "https://cognitiveservices.azure.com/.default"))

class Route(str, Enum):
    sql = "sql"; single = "single"; multi = "multi"; global_ = "global"; web = "web"; clarify = "clarify"

class Filters(BaseModel):            # allow-listed fields only; code builds the OData
    counterparty: Optional[str]
    language: Optional[str]
    signed_after: Optional[str]      # ISO date
    doc_type: Optional[str]

class RouteDecision(BaseModel):
    route: Route
    filters: Filters
    reason: str

ROUTER_PROMPT = """Classify the contract question. Routes:
sql = counts, lists or filters over contract metadata (dates, parties, values, renewal flags).
single = one fact from one document. multi = compares or combines several documents.
global = themes or patterns across all contracts. web = public law or regulator guidance.
clarify = cannot be answered without asking the user which document or party they mean.
Extract filters only when the user states them. Never invent a counterparty."""

def route(question: str, history: list[dict]) -> RouteDecision:
    resp = llm.responses.parse(
        model="<fast-router-deployment>",
        input=[{"role": "developer", "content": ROUTER_PROMPT}, *history[-4:],
               {"role": "user", "content": question}],
        text_format=RouteDecision,
    )
    decision = resp.output_parsed
    if decision is None:                       # refusal or parse failure: safest default
        return RouteDecision(route=Route.single, filters=Filters(counterparty=None, language=None,
                             signed_after=None, doc_type=None), reason="fallback")
    return decision
```

`Optional` fields become `["type","null"]` in the strict schema, which satisfies the structured-output rule that every field is `required`.

**C#** (Chat Completions with a strict JSON schema; a router needs no tools, so Chat Completions is fine here):

```csharp
using System.Text.Json;
using OpenAI.Chat;

ChatClient router = openAi.GetChatClient("<fast-router-deployment>");

var schema = BinaryData.FromString("""
{
  "type": "object", "additionalProperties": false,
  "required": ["route", "counterparty", "language", "signed_after", "doc_type", "reason"],
  "properties": {
    "route": { "type": "string", "enum": ["sql","single","multi","global","web","clarify"] },
    "counterparty": { "type": ["string","null"] },
    "language": { "type": ["string","null"] },
    "signed_after": { "type": ["string","null"] },
    "doc_type": { "type": ["string","null"] },
    "reason": { "type": "string" }
  }
}
""");

async Task<RouteDecision> RouteAsync(string question, CancellationToken ct)
{
    var options = new ChatCompletionOptions
    {
        ResponseFormat = ChatResponseFormat.CreateJsonSchemaFormat("route_decision", schema, jsonSchemaIsStrict: true)
    };
    ChatCompletion result = await router.CompleteChatAsync(
        [new SystemChatMessage(RouterPrompt.Text), new UserChatMessage(question)], options, ct);
    return JsonSerializer.Deserialize<RouteDecision>(result.Content[0].Text, JsonOptions.SnakeCase)
           ?? RouteDecision.Fallback;
}

public sealed record RouteDecision(string Route, string? Counterparty, string? Language,
                                   string? SignedAfter, string? DocType, string Reason)
{
    public static RouteDecision Fallback { get; } = new("single", null, null, null, null, "fallback");
}
```

Before any retrieval, the counterparty is resolved against the tenant's counterparty table. No match means a specific "not found" answer, not a search.

### 2. Agentic retrieval: calling a knowledge base

The retrieve call carries the app's token for Search RBAC and the user's delegated token for document-level permissions. The REST route and body below are **shape only — check the current docs** for the exact `2026-10-01` contract.

```python
import httpx

SEARCH = "https://srch-documind-prod.search.windows.net"

def kb_retrieve(messages: list[dict], user_token: str, effort: str = "low") -> dict:
    app_token = credential.get_token("https://search.azure.com/.default").token
    body = {
        "messages": [{"role": m["role"], "content": [{"type": "text", "text": m["content"]}]} for m in messages],
        "retrievalReasoningEffort": {"kind": effort},          # minimal | low | medium are GA
        "knowledgeSourceParams": [{"knowledgeSourceName": "contracts-v2-ks", "kind": "searchIndex",
                                   "includeReferences": True, "includeReferenceSourceData": True}],
    }
    r = httpx.post(f"{SEARCH}/knowledgebases/contracts-kb/retrieve",
                   params={"api-version": "2026-10-01"}, json=body, timeout=30.0,
                   headers={"Authorization": f"Bearer {app_token}",
                            "x-ms-query-source-authorization": user_token})
    r.raise_for_status()
    result = r.json()
    # result: grounding content, references with reranker scores, and an activity log of subqueries.
    return result
```

Log the activity log with every request. It's the only way to see which subqueries the planner wrote when an answer goes wrong.

### 3. CRAG and Self-RAG checks as a LangGraph 1.x graph

```python
from typing import Literal, TypedDict
from langgraph.graph import StateGraph, START, END

class RagState(TypedDict):
    question: str
    query: str
    chunks: list[dict]
    kept: list[dict]
    attempts: int
    regenerations: int
    answer: str
    outcome: str

MAX_RETRIES, MAX_REGENERATIONS = 1, 1

def retrieve(s: RagState) -> dict:
    return {"chunks": hybrid_retrieve(s["query"], top_n=10)}       # Chapter 7 pipeline, reranker scores attached

def grade(s: RagState) -> dict:
    top = max((c["reranker_score"] for c in s["chunks"]), default=0.0)
    if top >= 2.5:
        return {"kept": [c for c in s["chunks"] if c["reranker_score"] >= 1.5], "outcome": "correct"}
    if top < 1.0:
        return {"kept": [], "outcome": "incorrect"}
    kept = [c for c in s["chunks"] if llm_grade(s["question"], c)]  # fast model, yes or no, right party?
    return {"kept": kept, "outcome": "correct" if kept else "incorrect"}

def after_grade(s: RagState) -> Literal["generate", "rewrite", "abstain"]:
    if s["outcome"] == "correct":
        return "generate"
    return "rewrite" if s["attempts"] < MAX_RETRIES else "abstain"

def rewrite(s: RagState) -> dict:
    return {"query": rewrite_query(s["question"], s["query"]), "attempts": s["attempts"] + 1}

def generate(s: RagState) -> dict:
    return {"answer": answer_with_citations(s["question"], s["kept"])}

def check_grounded(s: RagState) -> Literal["done", "generate", "abstain"]:
    if all_claims_supported(s["answer"], s["kept"]):              # one grader call, structured output
        return "done"
    return "generate" if s["regenerations"] < MAX_REGENERATIONS else "abstain"

def bump_regen(s: RagState) -> dict:
    return {"regenerations": s["regenerations"] + 1}

def abstain(s: RagState) -> dict:
    return {"answer": not_found_message(s["question"], s["query"]), "outcome": "abstained"}

g = StateGraph(RagState)
for name, fn in [("retrieve", retrieve), ("grade", grade), ("rewrite", rewrite),
                 ("generate", generate), ("regen", bump_regen), ("abstain", abstain)]:
    g.add_node(name, fn)
g.add_edge(START, "retrieve")
g.add_edge("retrieve", "grade")
g.add_conditional_edges("grade", after_grade, {"generate": "generate", "rewrite": "rewrite", "abstain": "abstain"})
g.add_edge("rewrite", "retrieve")
g.add_conditional_edges("generate", check_grounded, {"done": END, "generate": "regen", "abstain": "abstain"})
g.add_edge("regen", "generate")
g.add_edge("abstain", END)
crag = g.compile()

result = crag.invoke({"question": q, "query": q, "chunks": [], "kept": [], "attempts": 0,
                      "regenerations": 0, "answer": "", "outcome": ""},
                     config={"recursion_limit": 12})              # a hard ceiling on top of the counters
```

The counters are the budget; `recursion_limit` is the seatbelt in case a future edit introduces a cycle without one.

### 4. The same agent with Microsoft Agent Framework 1.0

DocuMind's production agent is .NET. The retrieval tools enforce the budget themselves, so the model can't talk its way past it. Agent Framework type and method names below are **shape only — check the current docs**; the framework's API settled at 1.0 but extension method names have moved between releases.

```csharp
using System.ComponentModel;
using Microsoft.Agents.AI;
using Microsoft.Extensions.AI;

public sealed class RetrievalBudget(int maxCalls, TimeSpan maxTime, int maxTokens)
{
    private readonly DateTime _start = DateTime.UtcNow;
    private int _calls, _tokens;
    private readonly HashSet<string> _seen = new(StringComparer.OrdinalIgnoreCase);

    public string? Check(string query, int estimatedTokens)
    {
        if (!_seen.Add(query)) return "You already ran this search. Use the earlier results.";
        if (++_calls > maxCalls) return "Search budget used. Answer with what you have and list what is missing.";
        if (DateTime.UtcNow - _start > maxTime) return "Time budget used. Answer now and list what is missing.";
        if ((_tokens += estimatedTokens) > maxTokens) return "Context budget used. Answer now.";
        return null;
    }
}

public sealed class ContractTools(KnowledgeBaseClient kb, MetadataClient sql, RetrievalBudget budget, UserContext user)
{
    [Description("Search the tenant's contracts. Use one call with several sub-questions rather than many calls.")]
    public async Task<string> SearchContracts([Description("The question to research")] string question)
    {
        if (budget.Check(question, 4000) is { } stop) return stop;
        var result = await kb.RetrieveAsync(question, user.DelegatedToken, effort: "low");
        return result.TopRerankerScore < 1.0
            ? $"No relevant contract text found for: {question}"
            : result.ToCitedText();
    }

    [Description("List contracts by metadata: counterparty, agreement type, signed date range.")]
    public async Task<string> ListContracts(string? agreementType, string? counterparty, DateOnly? signedAfter)
    {
        if (budget.Check($"list:{agreementType}:{counterparty}:{signedAfter}", 500) is { } stop) return stop;
        return await sql.ListAsync(user.TenantId, agreementType, counterparty, signedAfter);  // read-only views, row cap
    }
}

// Per request: a fresh budget, tools bound to the caller, and an agent over a Responses client.
var budget = new RetrievalBudget(maxCalls: 8, maxTime: TimeSpan.FromSeconds(6), maxTokens: 16_000);
var tools = new ContractTools(kb, sql, budget, user);

AIAgent agent = responsesClient.CreateAIAgent(           // shape only — check the current docs
    name: "contract-analyst",
    instructions: """
        Answer questions about the user's contracts using only tool results.
        Cite the contract and clause for every claim. If evidence is missing, say exactly what was not found.
        Plan your searches first, then call SearchContracts with combined sub-questions.
        """,
    tools: [AIFunctionFactory.Create(tools.SearchContracts), AIFunctionFactory.Create(tools.ListContracts)]);

AgentRunResponse response = await agent.RunAsync(question, cancellationToken: ct);
```

The same agent in **Python** with Agent Framework, for teams on that side (shape only — check the current docs):

```python
from agent_framework import ChatAgent
from agent_framework.azure import AzureOpenAIResponsesClient

async def run_contract_agent(question: str, user) -> str:
    budget = RetrievalBudget(max_calls=8, max_seconds=6, max_tokens=16_000)

    def search_contracts(query: str) -> str:
        """Search the tenant's contracts. Combine sub-questions into one call where possible."""
        if (stop := budget.check(query, 4000)):
            return stop
        result = kb_retrieve([{"role": "user", "content": query}], user.delegated_token, effort="low")
        return format_with_citations(result) if top_score(result) >= 1.0 else f"No relevant text found for: {query}"

    agent = ChatAgent(
        chat_client=AzureOpenAIResponsesClient(credential=credential, deployment_name="<generation-deployment>"),
        name="contract-analyst",
        instructions="Answer only from tool results, cite contract and clause, and say exactly what was not found.",
        tools=[search_contracts],
    )
    response = await agent.run(question)
    return response.text
```

Run the grounding check from section 3 on the agent's final answer before returning it on the contract route.

### 5. GraphRAG: the weekly per-tenant insights job

The job runs as an Azure Container Apps job, one execution per enterprise tenant, with a user-assigned managed identity that can call Azure OpenAI and write to that tenant's storage container. Configuration keys below are **shape only — check the current docs** for `graphrag` 3.3.0; the settings file format has changed across major versions.

```yaml
# settings.yaml for one tenant (shape only)
models:
  default_chat_model:
    type: azure_openai_chat           # check the model-provider names for 3.x
    api_base: ${AOAI_ENDPOINT}
    auth_type: azure_managed_identity
    deployment_name: <small-extraction-deployment>
    tokens_per_minute: 2000000        # illustrative; match your quota
  default_embedding_model:
    type: azure_openai_embedding
    api_base: ${AOAI_ENDPOINT}
    auth_type: azure_managed_identity
    deployment_name: <embedding-deployment>
chunks:
  size: 1200
  overlap: 100
extract_graph:
  entity_types: [organisation, party_role, obligation, liability_cap, term, jurisdiction, data_protection_term]
  max_gleanings: 1                    # the biggest cost knob after the model choice
community_reports:
  max_length: 1500
output:
  type: blob
  container_name: graphrag-tenant-0042
```

```bash
# One-off per tenant: initialise, then tune prompts on a sample before the first full build.
graphrag init --root ./tenant-0042
graphrag prompt-tune --root ./tenant-0042 --domain "commercial contracts"

# Weekly: full build (or the incremental update command, once tested on 3.x).
graphrag index --root ./tenant-0042

# Pre-compute the fixed insight questions and cache them by index version.
graphrag query --root ./tenant-0042 --method global "What are the top five recurring themes across these contracts?"
graphrag query --root ./tenant-0042 --method drift "Which suppliers have unusual liability terms, and how do they differ?"
```

Before the first full build, run the whole pipeline on a 5% sample and record total tokens per million tokens of source text. Multiply by the full corpus and the rebuild cadence; that number, not a guess, goes into the business case.

### Production checklist

- [ ] A router with a fixed route enum sits in front of retrieval; unknown or failed decisions fall back to the single-hop route.
- [ ] Self-query returns values for allow-listed fields only; code builds every filter and always adds tenant and permission scope.
- [ ] Counterparty and document names are resolved against a lookup table before retrieval; no match produces a specific "not found".
- [ ] The Text-to-SQL route uses read-only views, row-level security, a statement timeout and a row cap (Chapter 9 before go-live).
- [ ] Multi-hop questions use plan-and-fan-out (Foundry IQ knowledge base at `low` effort, or your own planner) with parallel subqueries.
- [ ] Production depends only on the GA agentic retrieval contract (`2026-10-01`); preview features sit behind flags.
- [ ] Every route grades evidence: reranker score first, a fast LLM grader only for the ambiguous band.
- [ ] Abstention is a first-class outcome with its own template, metric and weekly sample review.
- [ ] High-stakes routes run a groundedness check on the final answer before returning it.
- [ ] Budgets for rounds, tool calls, context tokens and wall-clock are enforced in code, with duplicate-call detection and a framework recursion limit as a backstop.
- [ ] The knowledge base activity log and every agent step are traced (OpenTelemetry) with the request ID.
- [ ] Web search is opt-in per tenant, labelled in answers, and never used as the fallback for private-document questions.
- [ ] GraphRAG, if used, is one graph per tenant and permission boundary, built by a batch job, with costs measured on a 5% pilot.
- [ ] Global search answers are cached by index version, show the index date, and link every theme to source documents.
- [ ] Retrieved content is treated as data, not instructions, on every agent path (Agentic SDLC security chapter).

## War stories

> **War story:** *The agent that read every contract, one at a time.* A team gave a capable model a `search` tool and the instruction "be thorough". Asked to compare payment terms across a supplier list, it searched each supplier separately, then re-searched several "to double-check", making 31 calls for one question. The answer was correct and arrived after 70 seconds, by which time the user had refreshed the page twice, running the whole thing three times. **Lesson:** a capable model with no budget will spend whatever you let it. Put the list step in SQL, plan once, fan out in parallel, and cap calls in code.

> **War story:** *The themes that came from the wrong customers.* A pilot built a single GraphRAG index over every customer's documents to "get better communities". A demo of global search showed an insight about "exclusivity clauses with a named retailer". The retailer was another customer's counterparty, and the insight had been summarised from that customer's contracts. Nothing had been retrieved across tenants in the usual sense; the leak was inside a community report. **Lesson:** summaries can't be security-trimmed. Graphs are built per permission boundary or not at all.

> **War story:** *The grader that agreed with everything.* A team added an LLM relevance grader, prompted with "Is this document relevant to the question?". It said yes to 97% of chunks, including the wrong-party chunks it was meant to catch, because they were all topically relevant. Changing the question to "Does this chunk answer the question **about the named party and agreement**? Answer no if the party or agreement differs" cut wrong-party answers sharply. **Lesson:** graders need the same precision as the failure they're meant to catch, and they need a golden set of their own.

## Interview corner

These questions are expanded, with follow-ups, in the [Tier 3 interview bank](#rag-interview-tier3); routing and reranking basics are in [Tier 2](#rag-interview-tier2).

**Q1. When is agentic RAG worth it, and how do you stop it becoming slow and expensive?**

When a meaningful share of questions need several retrievals whose inputs depend on each other or on a plan: comparisons across documents, list-then-check, following references. Not for single-fact lookups, which are most traffic. To keep it fast, route first so only multi-hop questions take the agentic path; plan once and run subqueries in parallel (Foundry IQ agentic retrieval does exactly this); use SQL for set-shaped steps; and enforce budgets in code for rounds, tool calls, tokens and wall-clock time. When a budget runs out, answer with what you have and say what's missing.

**Q2. Explain CRAG and Self-RAG, and how you'd use their ideas with an Azure OpenAI model.**

CRAG (Yan and others, arXiv 2401.15884) puts a retrieval evaluator between retrieval and generation: if documents are relevant it refines them, if not it searches elsewhere, and if unsure it does both. Self-RAG (Asai and others, arXiv 2310.11511) trains a model to emit reflection tokens deciding when to retrieve and whether passages are relevant and claims supported. With a hosted model, I keep the structure, not the training: the reranker score is the first-tier evaluator, a fast LLM grader handles the ambiguous band, a rewrite-and-retry handles failures, a groundedness check verifies claims after generation, and a specific abstention is the exit. For private documents, the fallback is a retry, never the public web.

**Q3. What problem does GraphRAG solve that vector RAG can't, and what does it cost?**

Global sensemaking: questions about the whole corpus, like recurring themes, which no top-k set of chunks contains. GraphRAG (Edge and others, arXiv 2404.16130) extracts entities and relationships with an LLM, detects hierarchical communities with Leiden, and writes a report per community, so global search can map-reduce over reports. Local search handles entity-centred questions, and DRIFT combines a global primer with local follow-ups. The cost is indexing: LLM calls per text unit for extraction and gleaning, plus summaries and reports. In an illustrative 10,000-contract example, that's about 1.6 billion tokens against 125 million for embeddings. I pilot on 5% to measure real cost, batch and cache global answers, and build one graph per tenant because summaries can't be security-trimmed.

**Q4. A RAG system answered confidently from the wrong customer's contract. What went wrong and how do you fix it?**

Retrieval returned topically relevant but wrong-party chunks, the reranker score was low, and nothing acted on it, so the model answered from what looked like good context. The fixes are layered: resolve named parties against a lookup table before searching and say "not found" when there's no match; grade evidence with the reranker score and a party-aware LLM grader; make abstention a first-class outcome; and run a groundedness check that verifies each cited clause belongs to the named agreement. Then add the case to the golden set so it can't regress.

**Q5. How would you route between Text-to-SQL, vector search and web search?**

A fast model with structured output picks from a fixed enum: SQL for counts, lists and metadata filters; hybrid search for passages; agentic retrieval for multi-document questions; a pre-built summary index for corpus-wide themes; web only for public information and only when the tenant allows it; and clarify when the question is ambiguous. Code validates the route and builds filters from allow-listed values. Text-to-SQL runs read-only over curated views with row-level security, timeouts and row caps. Each route has its own golden-set questions, so a router change that misroutes counting questions is caught before release.

## Check your understanding

1. Why is "top five themes across 10,000 contracts" unanswerable by top-k retrieval, however good the reranker?

<details><summary>Answer</summary>

The answer is a property of the whole corpus. No set of five chunks contains it, so better ranking just picks five better-looking but equally partial chunks.

</details>

2. The router fails to parse its output. Which route should the code fall back to, and why?

<details><summary>Answer</summary>

`single`: the cheap, safe default. Falling back to an agentic route turns every router hiccup into a slow, expensive request.

</details>

3. What happens if a question's top reranker score is 1.8?

<details><summary>Answer</summary>

It's in the ambiguous band, so a fast LLM grader checks each chunk ("does it answer the question about the right party?"). Kept chunks go to generation; if none survive, the graph rewrites once or abstains.

</details>

4. Your multi-hop answers say "compared 9 of 17" far more often than last month. Name two likely causes.

<details><summary>Answer</summary>

A budget that has become too tight (bigger result sets now hit the token budget sooner), or a retrieval regression, such as amendments missing their `docType`, so subqueries miss them. Check budget-hit rates and the activity logs before raising any limit.

</details>

5. A pilot proposes one GraphRAG index across all tenants "for richer communities". What do you say?

<details><summary>Answer</summary>

No. Community reports summarise text from many documents, and a summary can't be security-trimmed after the fact. Build one graph per tenant and per permission boundary.

</details>

6. Foundry IQ agentic retrieval or your own agent loop for "compare caps across these suppliers"?

<details><summary>Answer</summary>

Agentic retrieval: it's the standard plan-and-fan-out shape, bounded by effort and `maxRuntimeInSeconds`. Write your own loop only when a later hop depends on what an earlier one found, and give it budgets in code.

</details>

## Key takeaways

1. **One retrieval per question is the default, not the limit.** Climb the ladder only as far as the question needs: route, plan and fan out, grade, then graph.
2. **Routing is cheap and saves the most.** A fixed enum, allow-listed filters built by code, and counterparty resolution before search.
3. **Plan once, search in parallel.** Foundry IQ agentic retrieval does this with GA knowledge bases in `2026-10-01`; most agent latency is thinking between calls.
4. **Grade the evidence (CRAG) and check the answer (Self-RAG).** Reranker scores first, LLM graders for the ambiguous band, and abstention as a first-class outcome.
5. **Budgets live in code.** Rounds, tool calls, tokens and seconds, with duplicate detection and a recursion backstop.
6. **GraphRAG answers whole-corpus questions** through entities, Leiden communities and community reports, with global, local and DRIFT search (`graphrag` 3.3.0).
7. **GraphRAG indexing can cost hundreds of times more than embeddings.** Pilot on 5%, batch and cache global answers, and build one graph per tenant.
8. **LazyGraphRAG and RAPTOR are cheaper alternatives to evaluate,** with the availability caveats above.

## Sources

- Shi-Qi Yan, Jia-Chen Gu, Yun Zhu, Zhen-Hua Ling: [Corrective Retrieval Augmented Generation](https://arxiv.org/abs/2401.15884), arXiv 2401.15884
- Akari Asai, Zeqiu Wu, Yizhong Wang, Avirup Sil, Hannaneh Hajishirzi: [Self-RAG: Learning to Retrieve, Generate, and Critique through Self-Reflection](https://arxiv.org/abs/2310.11511), arXiv 2310.11511
- Darren Edge, Ha Trinh, Newman Cheng, Joshua Bradley, Alex Chao and others: [From Local to Global: A Graph RAG Approach to Query-Focused Summarization](https://arxiv.org/abs/2404.16130), arXiv 2404.16130
- Parth Sarthi, Salman Abdullah, Aditi Tuli, Shubh Khanna, Anna Goldie, Christopher D. Manning: [RAPTOR: Recursive Abstractive Processing for Tree-Organized Retrieval](https://arxiv.org/abs/2401.18059), arXiv 2401.18059
- Nelson F. Liu and others: [Lost in the Middle: How Language Models Use Long Contexts](https://arxiv.org/abs/2307.03172), arXiv 2307.03172
- Keegan Hines and others: [Defending Against Indirect Prompt Injection Attacks With Spotlighting](https://arxiv.org/abs/2403.14720), arXiv 2403.14720
- Microsoft GraphRAG: [documentation](https://microsoft.github.io/graphrag/) and [PyPI `graphrag`](https://pypi.org/project/graphrag/) (3.3.0, 2026-10-08)
- Microsoft Research blog: [LazyGraphRAG: setting a new standard for quality and cost](https://www.microsoft.com/en-us/research/blog/lazygraphrag-setting-a-new-standard-for-quality-and-cost/) (2024-11-25)
- Microsoft Learn: [Agentic retrieval in Azure AI Search](https://learn.microsoft.com/en-us/azure/search/agentic-retrieval-overview)
- Microsoft Learn: [Document-level access control in Azure AI Search](https://learn.microsoft.com/en-us/azure/search/search-document-level-access-overview)
- Microsoft Learn: [Service limits for Azure AI Search](https://learn.microsoft.com/en-us/azure/search/search-limits-quotas-capacity)
- Microsoft Learn: [Semantic ranking in Azure AI Search](https://learn.microsoft.com/en-us/azure/search/semantic-search-overview)
- Microsoft Learn: [Structured outputs](https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/structured-outputs) and [Reasoning models](https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/reasoning)
- Microsoft Learn: [Microsoft Agent Framework overview](https://learn.microsoft.com/en-us/agent-framework/overview/) and dev blog [Microsoft Agent Framework version 1.0](https://devblogs.microsoft.com/agent-framework/microsoft-agent-framework-version-1-0/)
- LangGraph: [PyPI `langgraph`](https://pypi.org/project/langgraph/) and the LangGraph documentation
- Microsoft Learn: [Prompt Shields](https://learn.microsoft.com/en-us/azure/ai-services/content-safety/concepts/jailbreak-detection)
- OWASP: [Top 10 for LLM Applications 2025](https://genai.owasp.org/llm-top-10/)
- V. A. Traag, L. Waltman, N. J. van Eck: "From Louvain to Leiden: guaranteeing well-connected communities", *Scientific Reports* 9, 5233 (2019)
