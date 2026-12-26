---
title: Chapter 8 · Agentic RAG, corrective RAG, Self-RAG and GraphRAG
track: RAG and LLM Applications
date: 2026-12-02
summary: Why one retrieval per question fails on multi-hop, corpus-wide and low-confidence questions, how to route between Text-to-SQL, vector search and web search, how agentic retrieval in Foundry IQ (Azure AI Search) plans and runs subqueries, how corrective RAG and Self-RAG grade evidence and fall back, how to cap an agent's retrieval budget, how GraphRAG builds entity graphs and community summaries for global, local and DRIFT search, what its indexing really costs, and how to build it with Microsoft Agent Framework 1.0 or LangGraph 1.x.
---

You ask a friend which train to take. The friend checks every timetable, twice, and gives you the right answer. The train left four minutes ago. After this chapter, you can decide which questions deserve more than one search, how to check what came back, and where the searching must stop.

## Learning objectives

After reading this page, you'll be able to:

- Explain why one retrieval fails on some questions.
- Send each question to the right tool.
- Cap how much an agent may search.
- Choose when GraphRAG is worth its indexing cost.

## In short

The pipeline from [Chapter 7](#rag-hybrid-rerank) does **one** search per question: hybrid search, rerank, top 5, answer. That is right for most questions. It fails on three kinds:

1. **Multi-hop questions** (questions that need several steps). The answer needs facts from several documents, and the second search depends on the first result. ("Which customers on the 2024 master agreement have a lower liability cap than their 2026 amendment allows?")
2. **Global questions**, about all the documents together, not about any one passage. ("What are the top five recurring themes across 10,000 contracts?") No set of top-5 chunks can answer these.
3. **Low-confidence search**, where the evidence is weak or not relevant, but the model answers anyway.

Each one needs a different fix, and each fix costs more than one-shot RAG (one search, one answer). So the design is a ladder. Climb it only as far as the question needs:

- **Route** first (send each question to the right tool). Counting and totals go to Text-to-SQL over structured data. Passages go to hybrid search. Public facts go to web search. Themes across all documents go to a summary index built in advance.
- **Plan and fan out** (split and run in parallel) for multi-hop. Agentic retrieval in Foundry IQ (Azure AI Search) uses an LLM to split a question into smaller queries. It runs them at the same time, reranks each and joins the results. Knowledge bases and knowledge sources are **GA in REST API `2026-10-01`**.
- **Grade and fall back** when evidence is weak. Corrective RAG (CRAG; Yan, Gu, Zhu and Ling, arXiv 2401.15884) grades the found chunks and changes course. Self-RAG (Asai and others, arXiv 2310.11511) judges its own search and answer. In production, you build both as a small state machine (fixed steps and arrows) with clear graders and an "I don't know" exit.
- **Budget** every loop: maximum hops (search steps), tool calls, tokens and seconds.
- **Use GraphRAG** (Edge and others, arXiv 2404.16130; `graphrag` 3.3.0) only for understanding the whole document set. It uses an LLM to take out entities (things) and relationships, groups them into communities, and writes community summaries in advance. This makes global questions answerable. It also makes indexing 10 to 1,000 times more expensive than embedding (one to three orders of magnitude).

> 🔗 **Deep dive:** the beginner tour of these patterns is in [RAG patterns: every type](#azure-rag-patterns). See especially [Part 5: RAG that thinks, agentic RAG](#azure-rag-patterns/h-part-5-rag-that-thinks-agentic-rag).
> Also see [Part 6: RAG that checks itself](#azure-rag-patterns/h-part-6-rag-that-checks-itself-corrective-rag-and-self-rag) and [Part 7: GraphRAG](#azure-rag-patterns/h-part-7-rag-that-sees-the-whole-forest-graphrag).
> Agent security belongs to the Agentic SDLC track's [Agent security and the threat model](#agentic-security). It covers prompt injection through found content, too much agency and tool control. This chapter is about the search engineering in between.

## Words you need

| Word | Simple meaning |
|---|---|
| Agent | A program where an LLM chooses the next step and calls tools |
| Agentic RAG | RAG where the model can plan and search more than once |
| Multi-hop | A question that needs several search steps |
| Router | A small step that sends each question to the right tool |
| Grader | A check that judges if a chunk or answer is good |
| Abstain | Say "I could not find it" instead of guessing |
| Groundedness | Every claim in the answer is supported by a found text |
| State machine | Fixed steps with fixed arrows between them |
| Budget | A hard limit on searches, tokens or seconds |
| Entity | A named thing, such as a company or a clause |
| Community | A group of closely linked entities |
| Reranker score | A 0 to 4 mark for how relevant a chunk is |

## The production AI failure

Three weeks, three failures. The first one begins with a loading circle that turns and turns.

### Month 7, week 1: the 15-second answers

Thursday, 16:40. Divya is sharing her screen with a customer's head of purchasing. She asks the contract bot a question, and the loading circle turns.

Eleven seconds. Fifteen. "Is it thinking, or has it crashed?" the customer asks, half joking.

At 38 seconds the answer appears, and it is correct. Nobody on the call remembers that part. At the next desk, Manoj watches the p95 line (95 of 100 requests are faster than this) on his latency screen.

It goes above 15 seconds for the third day in a row.

After month 6, search is good. Recall@5 on the golden set (test questions with known answers) is 0.88. **Divya**'s contract-analysis customers start to ask harder questions, and the one-search pipeline cannot answer them.

A customer's legal team asks a question. "For every supplier on our 2024 master agreement, is the liability cap in their 2026 amendment lower than the cap in the original?" For each supplier, that needs the original cap, the amendment, and a comparison.

To handle questions like this, **Nikhil** puts the search inside a tool-calling loop. The model can call `search_contracts` as many times as it likes. It works. But it takes **15 seconds at p95**, sometimes 40. The model searches one supplier at a time, reads every result again, and sometimes runs the same search twice.

Nikhil built exactly what the quick-start guides show. Nobody gave the loop a budget, because the system had no idea of a budget.

### Week 2: "top five themes"

**Sunita** is preparing a board presentation. She asks the contract bot: "What are the top five recurring themes across all 10,000 customer contracts?"

The bot finds the five chunks most similar to the word "themes". These come from contracts that mention "key themes" in a section about project scope. It answers with five confident points from five random contracts. **Rekha** reads it and says: "This is a summary of five documents. You asked about ten thousand."

The problem is not search quality. **No set of five chunks holds the answer**, because the answer comes from all the documents together. The GraphRAG paper calls this a **global sensemaking** question (understanding the whole set). Top-k search cannot answer it, by its design.

### Week 3: the answer with no evidence behind it

Rekha reviews some contract answers and finds a worse problem. A user asked: "Does the Norrvik Logistics agreement allow assignment without consent?" The tenant's (customer's) index has no Norrvik Logistics agreement. It was never uploaded.

The search returned the five closest chunks: assignment clauses from **other** suppliers' contracts. The top reranker score was 0.8 out of 4. The model answered "Yes, under clause 18.2, either party may assign…" and cited a real clause, from the wrong contract.

The prompt from [Chapter 3](#rag-context-engineering) told the model to say "I don't know" when the context did not contain the answer. But the context **looked** relevant: it was all about assignment. The model had no way to know the chunks were about the wrong company.

**The pipeline knew** (a top score of 0.8 is very low), and threw that information away.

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

*Three failures, three different fixes. It was tempting to solve all three with one bigger agent.*

### The room

**Vikram** runs the review. **Manoj** brings the latency and cost data. **Anjali** brings the retrieval logs. **You** frame the decision.

The tempting answer is "make it agentic": give one powerful model every tool and let it work things out. You disagree, with three facts from the logs:

- **80% of contract questions still need only one step.** They answer in under 3 seconds with one search. An agent loop on every question would make them slower and more expensive for nothing.
- **The multi-step questions have a pattern.** For example: compare across documents, list then check, find then follow a reference. So a planner can split them in one step and run the pieces at the same time.
- **The "themes" question is not a search problem at all.** It is an analysis of all the documents. A job that runs overnight can answer it. It does not need a live agent in 3 seconds.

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

*Climb only as far as the question needs. Most questions stop at the second step.*

## Under the hood

Here you learn to route a question, plan several searches and grade the results. **GraphRAG** builds a map of the things in your documents and how they link.

> [!IMPORTANT]
> Give every agent a search budget. Without a limit, it can keep searching while the user waits.

### From librarian to research assistant

One-shot RAG is like a librarian who gets the five best pages for your question and gives them to you.

Agentic RAG is like a **research assistant**. The assistant reads your question and decides it needs three separate searches. They do them, see that one found nothing, try different words, and only then write the answer.

GraphRAG is like an **analyst** who read every document months ago and wrote a note on each group of related topics. The analyst answers "what are the big themes?" from those notes.

All three are useful. The research assistant is slower and more expensive than the librarian. The analyst's notes cost a lot to write and go out of date. The design question is always the same: **which questions are worth which helper?**

A human assistant notices a wasted afternoon and stops. A loop run by a model has no sense of time or money. It stops only when your code makes it stop. Also, the analyst's notes do not update themselves when a new contract arrives.

**A real example.** Three questions from month 7, matched to their helper (example times):

| Question | Helper | Live retrievals | Latency |
|---|---|---|---|
| "What's the notice period in the Acme MSA?" | Librarian: one-shot hybrid RAG | 1 | Under 3 s |
| "For each 2024 MSA supplier, is the 2026 amendment's cap lower?" | Research assistant: plan and fan out | 1 plan, then parallel subqueries | About 5 s |
| "Top five themes across 10,000 contracts?" | Analyst: GraphRAG reports | None at question time | Seconds from cache; hours to build |

> **Where this stops:** the ladder is about cost, not quality. A higher step is not "better RAG". On a one-fact question, an agent is slower and more expensive. It can also be less accurate, because each extra search brings in more believable but wrong text. For example, the notice period in the Acme MSA stands in one clause. Four more searches can only bring other companies' notice periods.

### Query routing

A **router** is a small, fast sorting step before search. It reads the question (plus a little chat history) and returns a structured decision: which search method, which filters, and how hard the question is.

It is one LLM call with structured output (a fixed format) and low or no reasoning effort, usually 200–400 ms. For very large traffic, a small trained classifier, or even keyword rules, can handle the obvious cases first.

The beginner version of routers is in [Cheap first: routers and cascades](#azure-agents/h-cheap-first-routers-and-cascades).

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

1. **Routes are a fixed list (an enum), checked in code.** The model picks from the list. Anything else goes to `single`.
2. **Text-to-SQL never writes SQL against raw tables with a powerful login.** It runs as a read-only role over prepared views. It has row-level security per tenant, a time limit and a row limit. In [Chapter 9](#rag-tool-calling), DocuMind's Text-to-SQL writes a dangerous query, and the full defences are there. Do not release this route before you read it.
3. **Web search is off unless a tenant turns it on, and it is never mixed silently with private documents.** Answers that use web results must say so. On Azure, web search is usually a tool in Foundry Agent Service or a remote web knowledge source in agentic retrieval. Availability, data rules and regions differ, so check the current docs before you turn it on for EU and UK customers.

"So the router answers the easy ones?" Divya asks.

"It answers nothing," you say. "It has never seen a contract. It only knows which desk is the right one."

"And it costs us a model call, every time?"

"Yes. A small one, so that four of five questions don't pay for a big one."

**An everyday picture:** the nurse at the front of a hospital emergency room who sorts patients. She spends two minutes with each and decides: a doctor, an X-ray or the emergency team. She does not treat anyone.

She sends them. Send a twisted ankle to the emergency team and you waste an expensive team. Send a heart attack to the waiting room and the result is much worse.

But a nurse asks a follow-up question naturally. The router can only ask when `clarify` is one of its choices, so make sure it is.

**A real example.** Five questions reach the contract route in one minute on a Monday morning (example data):

| # | Question | Router output | What happens next |
|---|---|---|---|
| 1 | "How many of our contracts auto-renew in Q1?" | `sql` | One read-only query over the metadata view returns an exact count |
| 2 | "What's the notice period in the Acme MSA?" | `single`, counterparty "Acme" | Counterparty resolved to one ID, then one hybrid search |
| 3 | "Compare liability caps across the 2024 MSA suppliers and their amendments" | `multi` | Knowledge base at `low` effort |
| 4 | "Has the UK regulator said anything about AI clauses this year?" | `web` | This tenant hasn't opted in, so the bot says its documents don't cover regulator guidance |
| 5 | "And the other one?" with no history | `clarify` | "Which agreement do you mean?" |

Five router calls at 200–400 ms each, and only one question takes the expensive path.

> **Where this stops:** a router chooses only between routes you built. It cannot make a weak search strong, and its accuracy limits everything after it. At 95% routing accuracy, one question in twenty starts on the wrong path, however good the rest is. It also adds a model call to every request. In a product with only one kind of question, it is wasted work.

**Edge cases and exceptions:**

- **Questions with two parts** ("How many contracts renew in Q3, and what does the Acme one say about notice?") fit two routes. Send them to `multi`, whose planner can mix a SQL step with searches. Never force one route and silently drop half the question.
- **Follow-ups that keep a route.** "And for Northwind?" after a `single` question needs the earlier route and filters. Pass the last few turns (the code below passes four) and put follow-ups in the golden set.
- **Router failure or refusal.** Use `single`, never `multi`. The safe default is the cheap one.

> **Mini-challenge:** a user asks: "List every contract where Northwind Freight is the supplier, and tell me which ones leave data-protection liability uncapped." Which route should handle it? What goes wrong if the router picks `single`?

<details><summary>Answer</summary>

This is "list then check". The list is an exact set ("every contract with this company"), which is a SQL step. The check is one passage question per contract.

Route it to `multi`, so the plan runs the SQL list first and then one search per contract at the same time. With `single`, one hybrid search returns the five most similar chunks, maybe all from one contract.

The answer covers only a small part of the list but sounds complete.

</details>

#### Metadata filters from the question (self-query)

Many "multi-hop" questions are really one search with the right **filter**. "Termination clauses in German contracts signed after 2025" is one hybrid search with `language eq 'de' and signed_date ge 2025-01-01`. The router can take out filters as part of its structured output. This is often called **self-query**.

The danger is that the model writes filters the user is not allowed to use, or fields that do not exist. So the router outputs **values for an approved list of fields** (language, document type, signed-date range, company name).

Your code builds the OData filter (the search filter text) and always adds the tenant and permission filters itself. The model never writes OData. The beginner warning is in [Self-query: let the model extract filters (safely)](#azure-rag-patterns/h-6-self-query-let-the-model-extract-filters-safely).

> **Watch out!** Company names are where self-query goes wrong. The user types "Norrvik", but the contracts say "Norrvik Logistik GmbH". Match names against a table of known companies (close spelling first, then exact ID). If there is no match, that is the answer: "I couldn't find a contract with a counterparty called Norrvik." This one check would have stopped the week-3 failure.

**A real example.** The same question, "Does the Norrvik agreement allow assignment without consent?", in two tenants:

| Step | The week-3 tenant | A tenant that does hold the contract |
|---|---|---|
| Router extracts | counterparty "Norrvik" | counterparty "Norrvik" |
| Lookup table | No company close enough in spelling | One match: "Norrvik Logistik GmbH", ID `cp-0193` |
| Code builds | Nothing: no search runs | `counterpartyId eq 'cp-0193'`, plus the tenant and permission filters |
| User sees | "I couldn't find a contract with a counterparty called Norrvik in your workspace." | An answer cited from that agreement only |

The model chose a value; your code decided what the value meant.

**Edge cases and exceptions:**

- **Two possible matches** ("Northwind Freight Ltd" and "Northwind Freight GmbH"): do not choose one. Return `clarify` with both names.
- **Filters that are too strict.** A wrong filter (`doc_type` set to amendment when the user meant the main contract) silently removes the answer. That is why the correction step below loosens filters on its one retry.

### Agentic retrieval in Foundry IQ (Azure AI Search)

You could build the plan-and-split loop yourself, and section 4 of the code part shows how. But Azure AI Search, now **Foundry IQ (Azure AI Search)**, has it built in as **agentic retrieval**.

**In plain English:** agentic retrieval is one search request that makes its own plan. A model cuts your question into smaller searches and runs them at the same time. It returns one joined, ranked set of evidence with a log of what it did.

**An everyday picture:** a head chef in a restaurant kitchen. A table orders six dishes. The chef does not cook them one by one.

She calls them to the grill, fry and pastry stations at once, and one tray comes back. But the head chef tastes every plate before it goes out. The knowledge base does not judge if its joined results answer the question.

That grading is still your job, in the next two sections.

**The objects:**

- A **knowledge source** points at content: a search index (such as `contracts-v2`), Blob or ADLS (Azure file storage), indexed SharePoint, OneLake or uploaded files. Remote sources, such as remote SharePoint and the web, are searched live.
- A **knowledge base** groups up to 10 knowledge sources (on most tiers). It names the LLM used for planning and optional answer writing. It sets defaults such as reasoning effort and a maximum run time (`maxRuntimeInSeconds`, 10–600, with a default of 90 if not set).

**What one retrieve call does:**

1. An LLM reads the question and the chat history and **plans subqueries** (smaller searches). It can correct spelling, split combined questions and choose which knowledge sources to search.
2. The subqueries **run at the same time** as hybrid searches against the chosen sources.
3. The **semantic ranker** reranks the results of each subquery.
4. The results are **joined** into one set of evidence with references, plus an **activity log** that shows the plan, the subqueries and the tokens used.
5. If you want, the knowledge base **writes an answer** with citations.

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

*For the usual multi-step question, one call replaces a loop you would write by hand: plan once, search at the same time, join.*

**Reasoning effort** controls how much planning happens:

| Effort | What it does | Status as of December 2026 |
|---|---|---|
| `minimal` | No planning by a model; searches all sources with the question as written | GA (`2026-10-01`) |
| `low` | LLM planning; chooses up to 3 sources by default | GA (`2026-10-01`) |
| `medium` | LLM planning; chooses up to 5 sources by default | GA (`2026-10-01`) |
| `auto` | Service chooses the effort | Preview only (from `2026-08-01-preview`) |

**GA and preview, exactly.**

- **GA in `2026-10-01`:** knowledge bases and knowledge sources; `minimal`, `low` and `medium` effort. Also planning and answer writing by a model; citations; and streaming over SSE (the answer arrives piece by piece). Also settings for sources on each request, and CORS (browser access rules) for knowledge bases.
- **Still preview (`2026-11-01-preview`):** the "Microsoft Retriever 1" planning model and named knowledge-base tools. Also extra GPT-6 model IDs for the knowledge base, file loading in the background, and sending the knowledge base's model calls through APIM.

Design production on the GA features.

Three more details matter for DocuMind:

- **It works as an MCP tool** (MCP is a standard way for AI apps to call tools). A knowledge base offers `knowledge_base_retrieve` over MCP. So an agent in Foundry Agent Service, Microsoft Agent Framework or any MCP client can call it. The Agentic SDLC track shows the same pattern for developer agents in [Grounding on internal docs: Foundry IQ through MCP](#agentic-context/h-grounding-on-internal-docs-foundry-iq-through-mcp).
- **Permissions are passed on.** The user's login token goes in `x-ms-query-source-authorization`. So built-in access control per document (GA in `2026-10-01`) filters every subquery. [Chapter 10](#rag-memory-security) covers it.
- **You pay twice.** You pay Foundry IQ search tokens (a free amount each month, then the Standard plan) **and** your Azure OpenAI tokens for planning and writing.

> **Interview tip:** when someone says "agentic retrieval", ask "whose loop?". A built-in plan-and-split step (like Foundry IQ knowledge bases) is one limited call with a time limit. A free agent with a search tool is a loop with no limit. They differ a lot in speed, cost and ways of failing. The first is usually what the use case needs.

**A real example.** The week-1 question, run again through `contracts-kb` at `low` effort during the pilot (example counts):

1. The planner reads "For every supplier on our 2024 MSA, is the 2026 amendment's cap lower than the original?" and writes the three subqueries in the diagram above.
2. They run at the same time, in about 1.5 seconds, and each is reranked.
3. The joined result lists 15 suppliers, not 17. Two MSAs never use the word "supplier". They say "Contractor", so the hybrid search for the list missed them.
4. The activity log shows exactly that subquery and its results. That is how Anjali found the gap in ten minutes, not a day.

The lesson went straight into the design. A list of contracts is an exact set, so it now comes from SQL over the contract data. Only the clause searches go to the knowledge base.

> **Where this stops:** one retrieve call is limited by its effort level and `maxRuntimeInSeconds`, but it is still **one plan**. The planner cannot read the results and plan again in the same call. The second step may depend on what the first one found. An example is "find the clause the amendment refers to, then read that clause". Then you need a second call or your own loop. Also, it only searches. It never decides if the evidence is good enough.

**Edge cases and exceptions:**

- **Too many splits.** The planner can turn a simple question into three subqueries and triple the search cost. Keep one-step questions on the one-shot route. Use `minimal` effort when your code already has a good query.
- **Time limit reached.** You get only some results. Read the activity log to see which subqueries finished, and say in the answer what was not searched.
- **Missing user token.** Make your client refuse the request if the `x-ms-query-source-authorization` value is missing. Test what your index returns without it. Do not just assume.

> **Mini-challenge:** the planner writes the subquery "2026 amendment liability cap". One supplier's change is dated December 2025 and has the title "Variation Agreement". What happens to that supplier, and what stops it happening again?

<details><summary>Answer</summary>

The words and meaning of the subquery both point to "2026" and "amendment". So the variation agreement ranks low or does not appear. That supplier is reported as missing.

Or worse, it is compared with the original cap as if nothing had changed. The fix is metadata (extra data about the document), not wording. When loading, tag it `docType = amendment` with an `amendsDocId`, whatever its title says ([Chapter 5](#rag-chunking)).

Then the plan filters on those fields and does not hope the words match.

</details>

### How the query planner picks knowledge sources

A **query planner** is a model that reads the question and decides what to search. When a knowledge base has many sources, it may pick only some of them. A source that is not picked can't return anything, however good its content is.

In the generally available `2026-10-01` API, the planner picks up to 3 sources by default at `low` effort and up to 5 at `medium`. These are defaults, not hard limits, and sources you mark as required can raise them. Check the current values.

The planner judges a source mostly from its name, its description and the knowledge base's retrieval instructions. It does not read every document first. So unclear labels lead to wrong choices.

Say DocuMind has sources called `ks-01` and `ks-02`, both described as "legal documents". A question about data protection clauses is then a guess. Better: "Signed data processing agreements with suppliers: personal data, breach notice, sub-processors."

Fix it in this order:

1. Describe what each source holds, the words users use, and what it does not hold.
2. Add retrieval instructions that say which kind of question belongs where.
3. Mark a source as required only when every question truly needs it, because that adds cost.
4. Merge sources that no one can tell apart.

To test it, label a set of questions with the source that holds the answer. Turn on the activity log and count how often that source was searched. This is a separate score from ranking quality.

### Corrective RAG: grade the evidence before you trust it

**CRAG** comes from "Corrective Retrieval Augmented Generation" by Shi-Qi Yan, Jia-Chen Gu, Yun Zhu and Zhen-Hua Ling (arXiv 2401.15884). Its idea is simple and fixes the Norrvik failure directly: **check the found documents before writing the answer, and change course if they are bad.**

**In plain English:** before the model writes anything, look at what the search returned and ask "is this really about the question?" If yes, use it. If no, try again or say you did not find it.

In the paper, a small **retrieval evaluator** (a judge model) scores how relevant each found document is. The total confidence then starts one of three actions:

- **Correct** (at least one document is clearly relevant): keep the relevant documents and **clean** them. The paper cuts documents into small strips, scores each strip and keeps only the relevant ones. This removes noise before writing.
- **Incorrect** (nothing is relevant): throw the documents away and **search somewhere else**. In the paper, that is a web search with a rewritten query.
- **Ambiguous** (in between): use **both** the cleaned documents and the other search.

It is like a junior lawyer who brings a pile of files. Before writing the memo, a good senior lawyer looks through them. They say "these three are the right files, these two are about another client, go back and find the real contract".

CRAG makes that check a step in the pipeline. It does not hope that the model notices.

But the senior lawyer knows the client and sees a wrong company by name. A reranker score only measures if the topic matches. So an assignment clause from the wrong supplier can score as high as one from the right supplier.

That is why the middle band below asks a question that checks the company, and why company names are matched before search.

**Changing CRAG for private documents.** DocuMind cannot use the public web for a customer's contract, and should not. So the "incorrect" branch becomes:

1. **Rewrite and try once more**, with different words. If the router added filters, loosen them (wider date range, no document-type filter).
2. If that also fails, **say clearly that you did not find it**. Say what was searched and not found ("I couldn't find an agreement with a counterparty named Norrvik in your workspace"). A clear "not found" is a useful answer. A believable answer from the wrong contract is a legal risk.

**The cheap judge you already have.** CRAG's judge is a trained model. DocuMind already gets a relevance score for free: the semantic ranker's `@search.rerankerScore` (0–4) from [Chapter 7](#rag-hybrid-rerank). So the judge becomes a two-level check:

| Top reranker score | Grade | Action |
|---|---|---|
| 2.5 or higher | Correct | Write the answer from the chunks scoring 1.5 or more |
| 1.0 to 2.5 | Ambiguous | Ask a fast LLM grader for each chunk "does this chunk answer the question, about the right party?"; keep the yes chunks |
| Below 1.0 | Incorrect | Rewrite and try once more; then say clearly it was not found |

*DocuMind set these limits roughly on the golden set and checks them monthly, because reranker scores can change over time.*

The reranker alone marks most questions "correct". So the LLM grader runs on only a few requests. That keeps CRAG's extra time close to zero on the usual path.

**A real example.** The Norrvik question again, this time with the company check turned off, so the grader must catch it alone (example times):

| Step | What happens | Elapsed |
|---|---|---|
| Search | Five assignment clauses from other suppliers; top reranker score 0.8 | 0.9 s |
| Grade | 0.8 is below 1.0: **incorrect** | +0 s |
| Rewrite | "Norrvik Logistics assignment consent clause", with the document-type filter removed | +0.4 s |
| Search again | Top score 0.9: still incorrect, and no retries left | +0.9 s |
| Abstain | "I couldn't find an agreement with a counterparty named Norrvik in your workspace. I searched for assignment and consent clauses." | Total about 2.2 s |

No answer-writing call ran at all. The failure path is cheaper than the old wrong answer, and much cheaper than a phone call from the company's top lawyer.

> **Where this stops:** CRAG catches **weak** evidence, not wrong evidence that scores well. A chunk from the 2024 original that scores 3.1 for a question about the 2026 amendment passes as "correct". Version and company mistakes need metadata filters and the groundedness check. Also, limits belong to one reranker and one document set. Set them again when either one changes.

**Edge cases and exceptions:**

- **Scores move after a ranker update.** The same golden-set questions move to another band, and last quarter's limits now refuse too often or too rarely. Send an alert when the weekly "not found" rate changes by more than a few points.
- **Languages score differently.** If German chunks score lower than English ones on the golden set, keep a limit for each language, not one shared limit.
- **Ten ambiguous chunks means ten grader calls.** Group them: one structured-output call that grades the whole list.

> **Mini-challenge:** for "What is the liability cap in the Northwind Freight 2026 amendment?", the reranker's top scores are 2.7, 2.6, 1.2, 0.9 and 0.4. Which chunks reach the answer step, does the LLM grader run, and what risk is left?

<details><summary>Answer</summary>

The top score is at least 2.5, so the grade is **correct**. The chunks scoring 1.5 or more (2.7 and 2.6) go to the answer step, and the LLM grader does not run. The risk left is a wrong version.

If both chunks come from the 2024 original, which uses almost the same words, they match the topic perfectly and have the wrong facts. Only a filter on date or document type, or a groundedness check that the cited clause belongs to the named amendment, can catch that.

</details>

### Self-RAG: critique retrieval and the answer

**Self-RAG** comes from "Self-RAG: Learning to Retrieve, Generate, and Critique through Self-Reflection" by Akari Asai, Zeqiu Wu, Yizhong Wang, Avirup Sil and Hannaneh Hajishirzi (arXiv 2310.11511). The paper **trains** a language model to write special **reflection tokens** (self-check marks) while it answers:

- **Retrieve:** does this point in the answer need a search at all?
- **IsRel:** is this found passage relevant?
- **IsSup:** does the passage support the statement (fully, partly or not at all)?
- **IsUse:** is the whole answer useful?

The model writes these marks itself. So it can decide when to search, write answers from several passages, and choose the best supported one.

**In plain English:** Self-RAG asks four questions at four moments. Do I need to look anything up? Is what I found relevant? Does each sentence I wrote follow from what I found? Did I answer what was asked?

**An everyday picture:** video review in cricket. The umpire on the field gives a decision. A third umpire checks the video and changes it only with clear proof.

The groundedness check is the third umpire for every claim in the answer. But the third umpire has a camera that recorded what really happened. Your grader is another model reading the same text, and it can also be wrong. It is a second opinion, not the sure truth.

You cannot use the paper's trained model on an Azure OpenAI deployment, because the main models do not write Self-RAG's reflection tokens. Production systems copy the **structure** of Self-RAG: decide whether to search, grade relevance, check that the answer is supported, and check that it answers the question.

Each check becomes a clear step with a grader: a reranker score, a small LLM call with structured output, or a rule.

| Self-RAG reflection | Production equivalent at DocuMind |
|---|---|
| Retrieve? | Router: `clarify` or small talk needs no search; everything else does |
| IsRel | CRAG-style grading: reranker score, then an LLM grader for the middle band |
| IsSup | Groundedness check after writing: every sentence with a claim must cite a chunk that supports it |
| IsUse | Answer check: does the answer answer the question asked (not a similar one)? |

The groundedness check would also have caught the month-2 invented clause from [Chapter 3](#rag-context-engineering). It is one extra LLM call after writing, so it adds time. DocuMind runs it before showing the answer only on the contract route, where a wrong clause is expensive.

On support it runs later, on a sample, for monitoring. The [LLMOps and AI Evaluation track](#llmops-story) covers scoring many answers with LLM judges.

**A real example.** A contract answer comes back with three claims (example data):

| Claim | Cited chunk | Groundedness grader |
|---|---|---|
| "Liability is capped at the fees paid in the previous 12 months." | Clause 12.1 | Supported |
| "The cap doesn't apply to data-protection breaches." | Clause 12.3 | Supported |
| "The supplier must report a breach within 24 hours." | Clause 12.3 | **Not supported**: 12.3 says nothing about timing |

The third claim came from the model's memory. The graph uses its one allowed rewrite of the answer with the note "claim 3 is unsupported; remove it or cite a chunk that supports it". The new answer keeps the first two claims and adds "the retrieved clauses don't state a notification period".

This is one extra grader call, about 0.6–1 second, on the contract route only.

> **Where this stops:** "supported by the text" is not the same as correct. If search returned an old version of a clause, an answer can be fully supported by it and still wrong. The check can also make mistakes, so it needs its own golden set (see "the grader that agreed with everything" in the war stories).

**Edge cases and exceptions:**

- **Claims that join two clauses** ("so the cap doesn't cover this leak") are supported only by both chunks together. Give the grader every chunk the claim cites, or it will call good reasoning unsupported.
- **Numbers and dates written in different ways** ("12 months" and "the twelve months before the claim") confuse graders. Make numbers uniform in code where you can, and add such pairs to the grader's golden set.

### The agent as a state machine

Put routing, search, grading, retries and the groundedness check together and you get a small **state machine** (fixed steps and arrows). Writing it as a clear graph, not a free loop, is the most important engineering decision in this chapter. You can see every path, test every step and put a budget on every loop.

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

*CRAG is in Grade, LlmGrade and Rewrite. Self-RAG's checks are in Route, Grade and CheckGrounded. Every loop has a counter.*

Two exits matter as much as the normal path:

- **Abstain** (say it was not found) is a normal result, with its own answer template, its own measure and its own dashboard. Rekha asked for a weekly sample of these, so she can see if the bot is too careful.
- **Clarify** is cheaper than guessing. One short question back to the user ("Which agreement do you mean: the 2024 MSA or the 2026 amendment?") saves a wasted search and a wrong answer.

**In plain English:** you do not tell a model "keep going until you're done". You draw the agent as a flowchart with named boxes, fixed arrows and a counter on every loop. Then you write code that can only move along those arrows.

**An everyday picture:** railway signals. Trains run only on built track, signals decide which way they go, and a train can go round a loop only as many times as the timetable allows. But a signal worker can stop everything by hand in an emergency.

Your graph has no person at the switch, so the emergency exits (Abstain, Clarify) must be drawn in from the start.

**A real example.** The Norrvik request from the CRAG example, followed through the graph:

| # | State | Counter after the step | Decision |
|---|---|---|---|
| 1 | Route | — | Document question, go to Retrieve |
| 2 | Retrieve | attempts 0 | 5 chunks |
| 3 | Grade | attempts 0 | Top 0.8, incorrect, a retry is left |
| 4 | Rewrite | attempts 1 | New query, relaxed filter |
| 5 | Retrieve | attempts 1 | 5 chunks |
| 6 | Grade | attempts 1 | Top 0.9, incorrect, no retries left |
| 7 | Abstain | — | Specific "not found" |

Seven steps, two searches, no answer writing, and every step is in the trace (step log) with its counter. When Rekha asks "why did it say not found?", the answer is a table, not a guess.

> **Where this stops:** a state machine makes failures visible and limited. It does not make the graders correct. Every new arrow is also a new path to test. Each one needs a golden-set question that uses it, or it will run for the first time in production. For example, the arrow from LlmGrade to Abstain needs a question where every middle-band chunk gets a "no".

**Edge cases and exceptions:**

- **Two loops, one counter.** You reach Rewrite from Grade and from LlmGrade. Share one retry counter across every path back to Retrieve. If not, each loop can use its full limit.
- **Streaming.** You cannot take back a word you already showed if it later fails the check. Show progress ("searching 3 sources") while the graph runs, and show the answer only after CheckGrounded passes.

> **Mini-challenge:** to "fetch more evidence", a developer adds the arrow `CheckGrounded --> Retrieve` for unsupported claims, without changing any counter. What can happen now, and what is the smallest safe fix?

<details><summary>Answer</summary>

Retrieve, Grade, Generate, CheckGrounded, Retrieve can repeat with no counter on that loop. In the LangGraph version it runs until the `recursion_limit` (maximum steps) of 12 stops it with an error. So after several seconds the user gets a failure, not an answer or an honest "not found".

The smallest fix is to send that arrow to Rewrite, which raises the shared `attempts` counter, and to add a golden-set case that uses it.

</details>

### Iterative retrieval budgets

Nikhil's 15-second loop had no budget. The model kept calling `search_contracts` until it was satisfied, and on a hard question it never really was. Now every agent search path at DocuMind has four budgets, forced by code (not by the prompt, because a prompt is only a suggestion):

| Budget | Single-hop route | Multi-hop route | Why |
|---|---|---|---|
| Search rounds (plan, search, grade) | 2 (one retry) | 3 | Each round costs a search plus grading |
| Tool calls in total | 3 | 8 | Stops repeated search loops |
| Tokens added to context from search | 6,000 | 16,000 | Bigger context costs more and spreads the model's attention (things in the middle get lost) |
| Real time for search | 2 s | 6 s | Fits the p95 target including writing |

When a budget runs out, the agent does not fail. It **answers with what it has and says what is missing** ("I compared 14 of the 17 suppliers; 3 amendments weren't found").

"Fourteen of seventeen?" Divya says. "A customer will call that half an answer."

"A customer called 38 seconds a crash," Manoj says. "This one comes in time, and it says which three to look for."

Three methods brought the multi-step p95 from 15 s to about 5 s (example numbers from DocuMind's tests):

1. **Plan once, run at the same time.** One planning call makes all the subqueries, and they run together. The old loop planned, searched and planned again, one step at a time.
2. **Search for the whole set, not one item.** "List the 2024 MSA suppliers" is one SQL query over contract data, not 17 vector searches. The plan mixes routes.
3. **Grade with the reranker first.** The LLM grader runs only on the middle band.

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

*The old loop was one step after another: each step waited for the model to choose the next one. The new path plans once and searches at the same time.*

> **Aha!** Most of the time in an agent loop is **the model thinking between tool calls**, not the tools. A few big steps at the same time are better than many small steps one after another. That is why one planning call followed by parallel subqueries is the default shape for multi-step search.

**An everyday picture:** a builder's fixed price with a maximum. When the money is used up, the work stops and you get a list of what was not done, not a surprise bill. But a builder can phone you to ask for more. The agent cannot, so the "here's what's missing" sentence in its answer is that phone call.

**A real example.** The 17-supplier comparison under the multi-step budget from section 4 of the code part: 8 tool calls, 6 seconds, 16,000 context tokens. Each search counts as 4,000 tokens and each list call as 500.

| Call | Tool | Calls used | Tokens charged | Result |
|---|---|---|---|---|
| 1 | List the 2024 MSA suppliers | 1 | 500 | 17 suppliers |
| 2 | Search the original caps | 2 | 4,500 | 17 caps found |
| 3 | Search the 2026 amendment caps | 3 | 8,500 | 12 found |
| 4 | Search caps for the 5 missing | 4 | 12,500 | 2 more found, 14 in total |
| 5 | Search "variation agreements" for the last 3 | — | Would be 16,500 | Refused: "Context budget used. Answer now." |

The answer: "I compared 14 of the 17 suppliers; the amendments for 3 weren't found", with their names. Note that the **token** budget stopped the loop at five calls, long before the limit of eight calls. Budgets work together, and the strictest one wins.

> **Where this stops:** budgets limit cost and time. They do not make a partial answer correct. A budget that is too small quietly turns questions you could answer into "14 of 17" answers. Count how often each budget is hit on each route. If one budget stops a fifth of multi-step questions, the budget or the plan is wrong.

**Edge cases and exceptions:**

- **Estimated and real tokens.** The C# budget counts 4,000 for each search, whatever comes back. Count the tokens really returned, or one large result set passes under the estimate.
- **A budget shared by mistake.** The budget object may be registered as a singleton (one shared copy) in dependency injection. Then the first few requests of the day use everyone's limit. Make a new one for each request, as the code does.
- **Tool calls at the same time.** If the framework runs several tool calls at once, a simple `++` counter can let two calls pass the last place. Use an atomic (thread-safe) counter when you turn this on.

> **Mini-challenge:** use the same budget (8 calls, 16,000 tokens, 4,000 per search, 500 per list). The agent never calls the list tool. What is the largest number of searches that can succeed, and which limit stops the next one?

<details><summary>Answer</summary>

Four. Four searches use exactly 16,000 tokens, which is not over the limit. The fifth would make 20,000 and is refused by the token budget. The call budget of 8 is never reached.

</details>

### GraphRAG: answering questions about the whole corpus

Sunita's "top five themes" question needs a different kind of index. **GraphRAG** comes from "From Local to Global: A Graph RAG Approach to Query-Focused Summarization". Its authors are Darren Edge, Ha Trinh, Newman Cheng, Joshua Bradley, Alex Chao and colleagues at Microsoft (arXiv 2404.16130).

The open-source library is `graphrag`, at **version 3.3.0** (released 2026-10-08) as of December 2026.

A comparison: one-shot RAG is searching a library for the right page. GraphRAG is paying analysts to read the whole library first. They draw a map of who and what is connected, group the map into neighbourhoods, and write a short report on each one.

When someone asks "what are the big themes?", you read the reports, not the books.

But real analysts notice when a new book arrives. GraphRAG's notes do not change until the next build, and you pay the analysts by the page every time you rebuild.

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

*Every box with "LLM" in it is one call for each item. That is where the cost goes.*

Step by step:

1. **Text units.** Documents are cut into chunks (the library's default chunk size has changed between versions; check the current defaults).
2. **Finding entities and relationships.** For each text unit, an LLM takes out **entities** with descriptions. These are organisations, people, places, contract types, duties, and any types you set. It also takes out **relationships** between them with descriptions and strengths. For contracts: "Northwind Freight" `--supplier of-->` "Customer"; "Liability cap" `--set by-->` "Clause 14.2".
3. **Gleanings** (second looks). The library can ask the model again: "many entities were missed, add them". Each pass is another LLM call per text unit. It finds more and roughly doubles the cost of this step.
4. **Joining descriptions.** The same entity appears in many text units with different descriptions. An LLM joins them into one description per entity and per relationship.
5. **Community detection.** The **Leiden** algorithm groups the graph into **communities**: groups of entities with many links between them. It works in levels. Level 0 has a few wide communities, and deeper levels split them into many narrow ones.
6. **Community reports.** An LLM writes a **report** for every community at every level. It has a title, a summary, main findings and an importance rating. It is based on the entities, relationships and claims inside the community.
7. **Embeddings.** Entity descriptions, text units and community reports are embedded for the local and DRIFT search modes.

**A real example.** Three clauses from three contracts, as the pipeline sees them (example data):

| Source text | Entities and relationships extracted | Community |
|---|---|---|
| Northwind Freight MSA: "No sub-processor without prior written approval." | Northwind Freight `--requires approval for-->` sub-processor appointment | A: sub-processor control |
| Acme MSA: "Sub-processors may be appointed on 30 days' notice; the Customer may object." | Acme `--notice and objection for-->` sub-processor appointment | A: sub-processor control |
| Brightwater MSA: "Liability is capped at 12 months' fees, except data-protection breaches." | liability cap `--excludes-->` data-protection breach | B: liability limits |

Community A's report might say "sub-processor terms vary between prior approval and notice-and-objection". Do that for thousands of contracts, and you have the material for a theme.

> **Where this stops:** the graph only holds what the extraction prompt looks for. An entity type you did not list (service credits, for example) is mostly invisible, so its theme cannot appear. Extraction also gives slightly different results each time. So do not compare two builds and call the differences "trends".

**Edge cases and exceptions:**

- **Defined terms.** "Northwind Freight Ltd", "Northwind" and "the Supplier" become three separate points unless you join them. Map them with the company table before or after extraction.
- **Copied text.** Clauses copied into every contract form large, crowded communities that only tell you everyone has a governing-law clause. Remove template text before extraction.

#### The query modes

The library offers four search methods: **Global**, **Local**, **DRIFT** and **Basic**.

- **Global search** answers questions about all the documents with **map-reduce over community reports** (split the work, then combine). It picks one level and splits that level's reports into groups. It asks the LLM to take main points with importance scores from each group at the same time (map). Then it ranks the points and asks the LLM to write a final answer from the best ones (reduce). It never looks at the original chunks.
- **Local search** answers questions about **specific entities**. It finds the entities closest to the question (by embedding their descriptions). Then it collects their relationships, nearby entities, the source text units and the related community reports, and puts them into one context window.
- **DRIFT search** (announced by Microsoft Research in November 2024, included in the library) combines the two. It starts with an overview from the most relevant community reports. It writes follow-up questions from that overview, answers them with local search, and joins everything into one answer. Use it for questions that are wide but tied to something, such as "How do our suppliers' liability terms differ, and which suppliers are outliers?"
- **Basic search** is normal vector RAG over the text units, included for comparison.

| Question | Best tool |
|---|---|
| "Top five recurring themes across all contracts" | Global |
| "What do we know about Northwind Freight across all its agreements?" | Local |
| "How do suppliers' liability terms differ, and which are outliers?" | DRIFT |
| "What's the notice period in clause 13.1 of the Acme MSA?" | None of them: one-shot hybrid RAG |

> **Mini-challenge:** Divya asks: "Which counterparties appear both in sub-processor disputes and in liability-cap carve-outs?" Which search mode fits, and do you need GraphRAG at all?

<details><summary>Answer</summary>

The question is about entities across two topics. So local search (or DRIFT, if it should also explain the differences) fits better than global, which returns themes, not a list. But if sub-processor terms and carve-outs (exceptions) are already saved as data fields, it is a SQL query.

That is exact, instant and uses no tokens. Check the cheap way first.

</details>

```mermaid
sequenceDiagram
  participant U as Sunita via the portfolio insights page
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

*Global search reads summaries, not documents. That is why it can answer a question about everything, and why its answer is only as good as the summaries.*

For Sunita's question, global search returns themes. Examples are "data-protection obligations tightened in 2025–26 amendments" and "liability caps tied to annual fees". Others are "service credits replacing termination rights" and "sub-processor approval rules". Each has the community reports behind it.

Rekha checks the themes against some contracts and agrees with four of the five. The fifth mixes two different ideas, a known weakness of making summaries of summaries.

"Four out of five," Sunita says. "I had worse marks at school."

#### The indexing cost, with illustrative maths

"It's an index," Sunita says in week 2. "How expensive can an index be?" Manoj picks up a pen. Here is the maths from the whiteboard. Every number is an **example**: token counts depend on your prompts, chunk size, entity types and model, and this site does not quote prices.

**Document set:** 10,000 contracts × 25 pages × 500 tokens per page = **125 million tokens**.

**Text units:** at about 1,100 new tokens per unit (1,200 with overlap), about **113,600 units**.

| Stage | Calls | Input tokens per call | Output tokens per call | Total tokens |
|---|---|---|---|---|
| Extraction, first pass | 113,600 | \~3,700 (prompt, examples, text) | \~1,000 | \~534 M |
| Gleaning, one extra pass | 113,600 | \~4,900 (includes the first output) | \~500 | \~614 M |
| Description summaries | \~150,000 | \~1,500 | \~200 | \~255 M |
| Community reports | \~20,000 | \~8,000 | \~1,500 | \~190 M |
| **Total** | | | | **\~1.59 billion** |

*Compare that with embedding the same documents for vector RAG: about 125 million tokens through an embedding model, once.*

```mermaid
pie title Illustrative GraphRAG indexing tokens, about 1.59 billion
  "Entity extraction, first pass" : 534
  "Gleaning pass" : 614
  "Entity and relationship summaries" : 255
  "Community reports" : 190
```

*Gleaning alone costs more than the first pass. It is the first setting to turn down in a pilot.*

Now change tokens into money. Use **example** rates for a small model: £1 per million input tokens and £4 per million output tokens. This is not a price list; use your own rates:

- About 1.36 billion input tokens and 0.23 billion output tokens comes to about **£2,300 for each full index build** on a small model.
- On a model ten times the price, about **£23,000 per build**.
- Embedding the same documents for vector RAG, at an example £0.10 per million tokens: about **£12.50**.

And time: take an example quota of 2 million tokens per minute. Then 1.59 billion tokens takes about **13 hours** of non-stop work, if nothing is slowed down by limits.

The first build is not the only cost:

- **Updates.** New contracts arrive every day. The library can update in parts, but new entities can change communities, and changed communities need new reports. For example, one contract with a new supplier adds points to the graph, and the reports around them change. Before you plan around it, check the current docs for how this works in 3.x.
- **Prompt tuning.** The default extraction prompts are general. Contract entities need adjusted prompts (the library has an auto-tuning step), and every prompt change means extracting again.
- **Model changes.** A new extraction model means a new graph.
- **Query cost.** Global search reads many community reports. At level 1 with, say, 1,200 reports of about 1,000 tokens each, one question reads more than a million tokens. That is fine for a weekly board report and far too much for a chat box with thousands of users.

**DocuMind's decision.** No GraphRAG for chat. Instead, a **"portfolio insights" batch job for each tenant** on the enterprise plan:

- it runs weekly on a small model, with one gleaning pass at most;
- its prompts are tuned for contract entities;
- results are cached (saved) by index version.

Global search results are calculated in advance for a fixed set of questions ("top themes", "unusual terms", "obligations by counterparty"). They are shown on an insights page with links into the contracts. A few named users per tenant may ask free global questions, with a rate limit.

> **Where this stops:** the cost grows with the document set **and** with the number of rebuilds. Suppose one tenant held all 10,000 contracts. A weekly full rebuild would be 52 builds a year, about £120,000 at the example small-model rates, before any query cost. That is why updating in parts, a small model and a measured pilot come before any promise.

One more trap: the 13-hour figure assumes no 429 errors (too many requests). If the job shares its quota with live chat, the job and your users slow each other down. So give the job its own deployment or a quiet time window.

> **Mini-challenge:** Manoj suggests removing the gleaning pass. Using the table and the example rates, about how many tokens, how much money and how much time does one build save, and what do you lose?

<details><summary>Answer</summary>

Gleaning is about 614 million tokens: 113,600 × 4,900, or about 557 million input, plus 113,600 × 500, or about 57 million output. At £1 and £4 per million, that is about £557 + £227, roughly £780.

So a build falls from about £2,300 to about £1,500. At 2 million tokens a minute it saves about 5 of the 13 hours. You lose the entities the first pass missed.

Measure how many on the 5% pilot before you decide.

</details>

> **Watch out!** **Community reports mix documents.** A community about "sub-processor approval" sums up clauses from many contracts. If one GraphRAG index covers several tenants, or users with different permissions, a report can show one customer's terms in another customer's answer. You cannot filter a summary by permission after it is written. Build **one graph per tenant** (and per permission group inside a tenant if needed). [Chapter 10](#rag-memory-security) explains why filtering must happen before search, and summaries are the hardest case.

#### When NOT to use GraphRAG

- **Most questions are single look-ups.** "What's the notice period in this contract?" is cheaper, faster and better cited with hybrid search plus a reranker.
- **The documents change daily** and answers must show today's documents.
- **You need exact quotes.** Community reports are rewordings of rewordings. Legal answers must cite the clause, not a summary of a group.
- **Permissions differ inside the document set** and you cannot afford a graph for each permission group. For example, if only some lawyers may open the dispute files, those files need a graph of their own.
- **Your entity types are unclear.** If you cannot say which entities and relationships matter, extraction makes a noisy graph, and the summaries are noisy too.
- **The budget cannot pay for rebuilds.** Before you commit, run a pilot on 5% of the documents, with the real prompts. It shows you the real cost per million tokens of source text.

#### LazyGraphRAG and RAPTOR: cheaper alternatives to know

**LazyGraphRAG** was announced by Microsoft Research on 2024-11-25. It moves the expensive LLM work from indexing to query time. Indexing uses cheaper language-processing methods (NLP) to build a light concept graph.

The LLM is used only for the parts of the graph that a query needs. The announcement reports indexing costs close to vector RAG and far below full GraphRAG. Treat the exact figures as the authors' claims.

An editor's note from June 2025 says LazyGraphRAG ships in Microsoft Discovery and Azure Local. This track's fact check found no proof that it is part of the open-source `graphrag` library, so check the current docs before you plan around it.

**RAPTOR** ("RAPTOR: Recursive Abstractive Processing for Tree-Organized Retrieval", Parth Sarthi and colleagues, arXiv 2401.18059) builds a **tree of summaries**. It groups chunks, sums up each group, groups the summaries, and repeats. At query time, you search all levels.

So a wide question can match a high-level summary and a narrow one can match a bottom chunk. It has no entity graph, so it is cheaper and simpler than GraphRAG. It suits long documents or document sets where you want "zoom levels" more than "who is connected to whom".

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

*The positions are examples. LazyGraphRAG's position shows the announcement's claims, not DocuMind's measurements.*

> **Where this stops:** neither choice is free. LazyGraphRAG moves LLM cost from indexing to query time, so you pay for a popular global question every time unless you cache it. RAPTOR's summaries are still rewordings and still mix documents. So the rule "one index per permission group" applies to its trees too.

## Boundaries, trade-offs and anti-patterns

Every step up the ladder costs seconds or tokens. So ask first what the step buys.

### When to use it

"So we switch the agent on for everybody?" Divya asks.

"For one question in five," you say.

"And the other four?"

"They keep their answer in under 3 seconds, with one search."

- **A router: almost always,** once you have more than one kind of question. It is one fast call, and it stops expensive paths from running on easy questions.
- **Agentic retrieval (plan and split)** when many questions compare, list then check, or follow references across documents. Start with Foundry IQ knowledge bases at `low` effort before you write your own loop.
- **CRAG-style grading on every route.** With the reranker as the first grader, it costs almost nothing on the usual path. It turns silent failures into clear "not found" answers.
- **Self-RAG-style groundedness checks** where a wrong statement is expensive: legal, financial, medical, and anything a customer acts on.
- **GraphRAG** for planned, whole-collection analysis. The set of documents must be stable, clearly defined and inside one permission group. The questions are known in advance and the answers can be cached.

### When NOT to use it

- **Do not make every question agentic.** At DocuMind, 80% of contract questions were single-step. An agent loop would have tripled their time and token cost. For example, "What's the notice period in the Acme MSA?" would wait three times as long for the same clause.
- **Do not let the model control the loop budget.** "Stop when you have enough" in a prompt is not a budget. Counters in code are.
- **Do not use the public web for private questions.** CRAG's web step is right for open public questions and wrong for "what does my contract say?".
- **Do not use GraphRAG as a better vector index.** For single look-ups, hybrid search with a reranker is cheaper, more up to date and better cited.
- **Do not build one GraphRAG index across tenants or permission levels.** You cannot filter summaries by permission.
- **Do not add an LLM grader where a score is enough.** Use the reranker score first and the LLM grader only for the middle band.

> **Mini-challenge:** Pankaj wants the support bot to "become agentic", because some questions need two searches: first the error code, then the fix for that firmware version. Most support questions are single-step, and the p95 target is under 4 seconds. What do you build?

<details><summary>Answer</summary>

Not a free agent. You know the two-step shape in advance, so write it as two steps in code. First an exact look-up of the error code (keywords, not vectors, as in [Chapter 7](#rag-hybrid-rerank)).

Then a hybrid search for the fix, filtered by firmware version. The router keeps every single-step question on the one-shot path, CRAG grading runs on both, and the search budget stays at about 2 seconds. No GraphRAG: nobody is asking about all the documents.

</details>

### Hard boundaries and failure modes

| Failure mode | What you see | Cause | Fix |
|---|---|---|---|
| Runaway loop | 40-second answers, the same search repeated | No budget; the model plans again after every call | Limits on rounds, tool calls and time forced by code; remove identical calls |
| Confident wrong-company answer | A real clause from the wrong contract | Chunks look relevant but are wrong; low scores ignored | CRAG grading; match company names; say clearly it was not found |
| Refuses too often | "I couldn't find that" on questions it could answer | Limits too strict, or reranker scores moved | Rough limits; weekly review of a sample of refusals |
| Router misroute | Counting questions answered from 5 chunks | No `sql` route, or weak router examples | Route enum with examples; golden set per route |
| Self-query filter attack | Filters on fields the user should not control | Model writes OData directly | Model returns only approved values; code builds the filter and adds the tenant limit |
| Agentic retrieval timeout | Partial results after `maxRuntimeInSeconds` | Too many sources or effort too high | Lower effort; fewer sources per knowledge base; per-request source controls |
| GraphRAG summaries drift | Themes that mix different ideas | Summaries of summaries lose detail | Subject experts spot-check; tuned prompts; link every theme to source contracts |
| GraphRAG is out of date | Themes miss last month's contracts | Rebuilds are expensive, so rare | Show the index date; updates in parts; planned rebuilds |
| Cross-tenant leak in summaries | One customer's terms in another's answer | Shared graph across tenants | One graph per tenant and permission boundary |
| Prompt injection through found text | Agent follows instructions found in a document | Found content treated as instructions | Spotlighting (mark document text), Prompt Shields for documents, tools with only the needed rights; see the Agentic SDLC security chapter |

> **Watch out!** An agent that can search **and** act is a much bigger target for prompt injection than one-shot RAG. This is because found text can steer the next tool call. The defences are to treat found content as data, limit tools and ask approval before changes. They are covered in [Prompt injection: when data becomes instructions](#agentic-security/h-prompt-injection-when-data-becomes-instructions)
> and [LLM01 Prompt Injection](#sec-owasp-llm/h-llm01-prompt-injection). Do not invent them again here. Use them.

## Architecture decision matrix

Two tables. The first one asks what the question needs, the second one asks who builds the loop.

### Which pattern for which question

Rekha puts a finger on the row "Weak or missing evidence". "Four of these six *answer anyway*?"

"Yes," you say. "They don't know that they found nothing. Only the checks know it. That's why the checks sit on top of every route."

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

"If I take the first column, I never build a loop again?" Nikhil asks.

"You never build the planning again," you say. "But read the row about grading. It says *yours*, three times."

| | Foundry IQ knowledge base | Microsoft Agent Framework 1.0 | LangGraph 1.x |
|---|---|---|---|
| What you get | Planning, parallel subqueries, semantic reranking, merge, citations, MCP endpoint | Agents, tools, middleware, graph workflows, OpenTelemetry, Python and .NET | Explicit state graphs with checkpoints, Python and JS |
| Who owns the loop | The service, bounded by effort and `maxRuntimeInSeconds` | You | You |
| Grading and fallback | Yours, on the returned results | Yours, as workflow steps or middleware | Yours, as nodes and conditional edges |
| Best when | Search over Azure content with standard multi-step shapes | .NET or Python teams on Azure that want one supported framework | Python teams already on LangChain or needing detailed control of the graph |
| Status as of December 2026 | GA in `2026-10-01`; some features preview | 1.0 GA since 2026-04-03; replaces Semantic Kernel and AutoGen for new work | 1.0 since October 2025; `langgraph` 1.3.x current |

DocuMind's split:

- **Foundry IQ knowledge bases** plan the searches.
- **Microsoft Agent Framework** runs the contract agent, router and graders in C#.
- The data-science team builds new graders first in **LangGraph** and then moves them over.

The framework overview is in [The Microsoft agent family, who's who](#azure-agents/h-part-4-the-microsoft-agent-family-who-s-who).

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

*The live path never builds a graph. The weekly job does, per tenant, and the agent only reads its saved output.*

## Python, C# and Azure implementation

The code routes questions, grades evidence, limits the loop and builds the graph.

All samples use managed identity (an Azure login for a service, with no password) and the OpenAI v1 endpoint on Azure. Deployment names are placeholders. The router and graders use a small, fast GPT-5.x-family model.

Answer writing uses a GPT-5.6 or GPT-6.x-family model through the Responses API. Agent Framework and agentic retrieval APIs are new and still changing: check everything marked "shape only" against the current docs.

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

`Optional` fields become `["type","null"]` in the strict schema. This meets the structured-output rule that every field is `required`.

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

Before any search, the company name is matched against the tenant's company table. No match gives a clear "not found" answer, not a search.

### 2. Agentic retrieval: calling a knowledge base

The retrieve call carries the app's token for Search access rights (RBAC) and the user's token for permissions on each document. The REST route and body below are **shape only — check the current docs** for the exact `2026-10-01` contract.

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

Log the activity log with every request. It is the only way to see which subqueries the planner wrote when an answer goes wrong. For example, it showed Anjali why a list of 17 suppliers came back with 15.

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

The counters are the budget. `recursion_limit` is the safety belt in case a later change adds a loop with no counter.

### 4. The same agent with Microsoft Agent Framework 1.0

DocuMind's production agent is .NET. The search tools force the budget themselves, so the model cannot talk its way past it. Agent Framework type and method names below are **shape only — check the current docs**. The framework's API became stable at 1.0, but extension method names have changed between releases. Look at what `Check` returns: sentences that the model can read, not errors.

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

Before you return the agent's final answer on the contract route, run the groundedness check from section 3 on it.

### 5. GraphRAG: the weekly per-tenant insights job

The job runs as an Azure Container Apps job, one run per enterprise tenant. It uses a user-assigned managed identity that can call Azure OpenAI and write to that tenant's storage container. The setting names below are **shape only — check the current docs** for `graphrag` 3.3.0, because the settings file format has changed across major versions.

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

"What will the insights page cost us?" Sunita asks. "Ask me after the 5% sample," Manoj says.

Before the first full build, run the whole pipeline on that sample. Record total tokens per million tokens of source text. Multiply by the full document set and how often you rebuild. Put that number, not a guess, into the business case.

> **Why a Container Apps job, and not a function?** The weekly build is one long run of a command-line tool, with a start and an end. A job runs any container. A Flex Consumption instance has at most 4,096 MB, and a platform update leaves a running function only 10 minutes to finish. Functions is better for many short runs. **I'd change when** the build can be cut into small steps that each repeat safely. [Duel in detail](#why-functions/h-functions-or-a-container-apps-job)

### Production checklist

"Which of these points stops the Norrvik answer?" Rekha asks. Three of them do: the company table, the evidence grade, and "not found" as a normal result. Find them first.

- [ ] A router with a fixed list of routes sits before search. Unknown or failed decisions go to the single-step route.
- [ ] Self-query returns values only for approved fields. Code builds every filter and always adds the tenant and permission limits.
- [ ] Company and document names are matched against a table before search. No match gives a clear "not found".
- [ ] The Text-to-SQL route uses read-only views, row-level security, a time limit and a row limit (read Chapter 9 before release).
- [ ] Multi-step questions use plan-and-split (Foundry IQ knowledge base at `low` effort, or your own planner) with subqueries at the same time.
- [ ] Production depends only on the GA agentic retrieval contract (`2026-10-01`). Preview features are behind flags (on/off switches).
- [ ] Every route grades evidence: reranker score first, a fast LLM grader only for the middle band.
- [ ] "Not found" is a normal result with its own template, measure and weekly sample review.
- [ ] High-risk routes run a groundedness check on the final answer before returning it.
- [ ] Code forces budgets for rounds, tool calls, context tokens and real time. It detects repeated calls, and a framework step limit is a backup.
- [ ] The knowledge base activity log and every agent step are traced (OpenTelemetry) with the request ID.
- [ ] Web search is turned on per tenant, shown in answers, and never used as the backup for private-document questions.
- [ ] GraphRAG, if used, is one graph per tenant and permission group, built by a batch job, with costs measured on a 5% pilot.
- [ ] Global search answers are cached by index version, show the index date, and link every theme to source documents.
- [ ] Found content is treated as data, not instructions, on every agent path (Agentic SDLC security chapter).

## War stories

A short demo would have hidden all three of these problems.

> [!WARNING]
> A summary built from many customers' documents can leak one customer's facts to another. Filtering the search alone does not stop this.

> **War story:** *The agent that read every contract, one at a time.* A team gave a strong model a `search` tool and the instruction "be thorough". They asked it to compare payment terms across a list of suppliers. It searched each supplier separately, then searched several again "to double-check", making 31 calls for one question. The answer was correct and arrived after 70 seconds. By then the user had refreshed the page twice, so the whole thing ran three times. **Lesson:** a strong model with no budget will use whatever you allow. Put the list step in SQL, plan once, run searches at the same time, and limit calls in code.

> **War story:** *The themes that came from the wrong customers.* A pilot built one GraphRAG index over every customer's documents to "get better communities". A demo of global search showed a finding about "exclusivity clauses with a named retailer". The retailer was another customer's business partner, and the finding was summed up from that customer's contracts. No search had crossed tenants in the usual way. The leak was inside a community report. **Lesson:** you cannot filter summaries by permission. Build graphs per permission group, or not at all.

> **War story:** *The grader that agreed with everything.* A team added an LLM relevance grader, with the prompt "Is this document relevant to the question?". It said yes to 97% of chunks, including the wrong-company chunks it should catch, because they all matched the topic. They changed the question to "Does this chunk answer the question **about the named party and agreement**? Answer no if the party or agreement differs". This cut wrong-company answers a lot. **Lesson:** a grader must be as precise as the failure it should catch, and it needs its own golden set.

## Interview corner

These questions cover agentic search and GraphRAG. Say what the extra cost buys you.

The [Tier 3 interview bank](#rag-interview-tier3) covers these questions in more detail, with follow-ups. Routing and reranking basics are in [Tier 2](#rag-interview-tier2).

**Q1. When is agentic RAG worth it, and how do you stop it becoming slow and expensive?**

It is worth it when many questions need several searches that depend on each other or on a plan: comparing documents, list then check, following references. It is not worth it for single-fact look-ups, which are most of the traffic.

To keep it fast:

- route first, so only multi-step questions take the agent path;
- plan once and run subqueries at the same time (Foundry IQ agentic retrieval does exactly this);
- use SQL for steps that need a full set;
- force budgets in code for rounds, tool calls, tokens and real time.

When a budget runs out, answer with what you have and say what is missing.

**Q2. Explain CRAG and Self-RAG, and how you'd use their ideas with an Azure OpenAI model.**

CRAG (Yan and others, arXiv 2401.15884) puts a judge between search and writing. If documents are relevant, it cleans them. If not, it searches somewhere else.

If unsure, it does both. Self-RAG (Asai and others, arXiv 2310.11511) trains a model to write self-check tokens that decide when to search and whether passages are relevant and claims are supported.

With a hosted model, I keep the structure, not the training:

- the reranker score is the first judge;
- a fast LLM grader handles the middle band;
- a rewrite and retry handles failures;
- a groundedness check checks claims after writing;
- a clear "not found" is the exit.

For private documents, the backup is a retry, never the public web.

**Q3. What problem does GraphRAG solve that vector RAG can't, and what does it cost?**

Global sensemaking: questions about all the documents, like recurring themes, which no top-k set of chunks holds.

GraphRAG (Edge and others, arXiv 2404.16130) uses an LLM to take out entities and relationships. It finds levels of communities with Leiden and writes a report for each. Then global search can map-reduce over the reports. Local search handles questions about specific entities. DRIFT combines a global overview with local follow-ups.

The cost is indexing: LLM calls for each text unit for extraction and gleaning, plus summaries and reports. In an example with 10,000 contracts, that is about 1.6 billion tokens, against 125 million for embeddings.

I test on 5% to measure the real cost, batch and cache global answers, and build one graph per tenant because you cannot filter summaries by permission.

**Q4. A RAG system answered confidently from the wrong customer's contract. What went wrong and how do you fix it?**

The search returned chunks that matched the topic but were about the wrong company. The reranker score was low, and nothing acted on it. So the model answered from what looked like good context. The fixes come in layers:

- match named companies against a table before searching, and say "not found" when there is no match;
- grade evidence with the reranker score and an LLM grader that checks the company;
- make "not found" a normal result;
- run a groundedness check that confirms each cited clause belongs to the named agreement.

Then add the case to the golden set so it cannot come back.

**Q5. How would you route between Text-to-SQL, vector search and web search?**

A fast model with structured output picks from a fixed list:

- SQL for counts, lists and data filters;
- hybrid search for passages;
- agentic retrieval for questions across several documents;
- a summary index built in advance for themes across everything;
- web only for public information and only when the tenant allows it;
- clarify when the question is unclear.

Code checks the route and builds filters from approved values. Text-to-SQL runs read-only over prepared views with row-level security, time limits and row limits. Each route has its own golden-set questions, so a router change that sends counting questions the wrong way is caught before release.

## Check your understanding

1. Why is "top five themes across 10,000 contracts" unanswerable by top-k retrieval, however good the reranker?

<details><summary>Answer</summary>

The answer comes from all the documents together. No set of five chunks holds it, so better ranking just picks five better-looking but still partial chunks.

</details>

2. The router fails to parse its output. Which route should the code fall back to, and why?

<details><summary>Answer</summary>

`single`: the cheap, safe default. If you fall back to an agent route, every small router problem becomes a slow, expensive request.

</details>

3. What happens if a question's top reranker score is 1.8?

<details><summary>Answer</summary>

It is in the middle band, so a fast LLM grader checks each chunk ("does it answer the question about the right party?"). Kept chunks go to the answer step. If none are left, the graph rewrites once or says "not found".

</details>

4. Your multi-hop answers say "compared 9 of 17" far more often than last month. Name two likely causes.

<details><summary>Answer</summary>

A budget has become too tight (bigger result sets now reach the token budget sooner). Or search has become worse, for example amendments missing their `docType`, so subqueries miss them. Check how often budgets are hit and the activity logs before you raise any limit.

</details>

5. A pilot proposes one GraphRAG index across all tenants "for richer communities". What do you say?

<details><summary>Answer</summary>

No. Community reports sum up text from many documents, and you cannot filter a summary by permission after it is written. Build one graph per tenant and per permission group.

</details>

6. Foundry IQ agentic retrieval or your own agent loop for "compare caps across these suppliers"?

<details><summary>Answer</summary>

Agentic retrieval. This is the standard plan-and-split shape, limited by effort and `maxRuntimeInSeconds`. Write your own loop only when a later step depends on what an earlier one found, and give it budgets in code.

</details>

## Key takeaways

1. **One search per question is the default, not the limit.** Climb the ladder only as far as the question needs: route, plan and split, grade, then graph.
2. **Routing is cheap and saves the most.** A fixed list of routes, approved filters built by code, and company name matching before search.
3. **Plan once, search at the same time.** Foundry IQ agentic retrieval does this with GA knowledge bases in `2026-10-01`. Most agent delay is thinking between calls.
4. **Grade the evidence (CRAG) and check the answer (Self-RAG).** Reranker scores first, LLM graders for the middle band, and "not found" as a normal result.
5. **Budgets live in code.** Rounds, tool calls, tokens and seconds, with detection of repeats and a step limit as backup.
6. **GraphRAG answers questions about all the documents** with entities, Leiden communities and community reports, using global, local and DRIFT search (`graphrag` 3.3.0).
7. **GraphRAG indexing can cost hundreds of times more than embeddings.** Test on 5%, batch and cache global answers, and build one graph per tenant.
8. **LazyGraphRAG and RAPTOR are cheaper choices to test,** with the availability warnings above.

## Next steps

- [Chapter 9 · Tool calling, MCP and structured workflows](#rag-tool-calling)
- [Chapter 7 · Hybrid search, query transformation and reranking](#rag-hybrid-rerank)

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
