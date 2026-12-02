---
title: The DocuMind AI story and cross-link map
track: RAG and LLM Applications
date: 2026-12-02
summary: The premise, cast, crisis map and platform behind a story-driven RAG and LLM applications masterclass, plus a map of what the Azure AI Playbook teaches beginners and what this track adds in depth.
---

## In short

This track teaches **how to build LLM applications that survive production**: retrieval-augmented generation (RAG), chunking, embeddings, vector and hybrid search, reranking, tool calling, conversational memory, security-trimmed retrieval, and the latency and cost engineering that keeps all of it affordable. It's taught through one story. You're the new principal AI architect at **DocuMind AI**, a UK company whose knowledge-search, contract-analysis and support bot started life as a weekend prototype and is now answering questions for enterprise customers who expect it to be right.

This track is **the engineering home for RAG and LLM application architecture on this site**. The Azure AI Playbook is the beginner's on-ramp. This track is the depth: why a 40-chunk prompt loses the answer in the middle, why pure vector search can't find `ERR-9042B`, how to filter by access rights *inside* the query, and how to take a £54,000 monthly bill down to about £16,000. Where another track already owns a topic, this page says exactly where.

Every chapter follows the same loop: a production AI failure, the mechanism under the hood, the boundaries and anti-patterns, a decision matrix, and Python, C# and Azure implementation. You'll finish able to design a retrieval pipeline in a whiteboard interview, defend each stage with a number, and spot the failure mode before your users do.

## Week 1: the demo, the invoice and the missing clause

### Thursday, 14:00: the demo

It's your first week at DocuMind. Anand Deshmukh, the CTO, asks you to sit in on a customer demo. "It's Nilesh's bot," he says. "It's good. Mostly."

DocuMind AI is six weeks old. Nilesh Bapat built the bot over a weekend: a PDF loader, a splitter that cuts every document into 1,000-character pieces, one vector index, and one prompt that says *answer using the context below*. It worked so well on the ten documents he tested that it became the demo.

The audience is a prospective customer's finance and legal leads, and the bot is running over their own sample pack of 312 PDFs. At 14:07 the finance lead asks: "How many line items are on invoice 4471, and what's the total?"

The bot answers confidently: 21 line items, £48,317.50. The finance lead frowns. The invoice has 23 line items, and the real total is £48,371.50. The bot lost two rows and swapped two digits on the way.

There's a short silence. Then Jayashree Mokashi, the CEO and founder, smiles at the customer and says, "That's exactly the kind of thing our new architect is here for."

> **Aha!** An LLM doesn't add up numbers the way a spreadsheet does. It predicts the next token. Counting 23 rows, read from a table that the PDF loader flattened into one line of text, is the worst case for a next-token predictor. The fix isn't a better prompt. It's extracting the table properly and letting code do the sum. That's [Chapter 1](#rag-llm-internals) and [Chapter 4](#rag-ingestion).

### 14:12: the answer in the middle

The legal lead asks: "What's the notice period for terminating the master services agreement for convenience?" The bot says the agreement doesn't specify one.

It does: ninety days' written notice. When you open the logs afterwards, the bot had retrieved 40 chunks, about 9,000 tokens, and the answer was in the prompt, as chunk 19 of 40. The model didn't use it. Liu and colleagues named this "lost in the middle" in 2023: models use information at the start and end of a long context far better than information in the middle.

### 14:15: same question, three answers

Jayashree, trying to rescue the moment, asks the same question again. This time the bot says "30 days". The third time, it says "90 days". Nilesh had left the temperature at 1.0, the default in the sample code he copied. Every answer is a fresh sample from the model's probability distribution. For a creative-writing app that's a feature. For a contract or support bot it's a liability.

### 14:20: the clause that wasn't there

The legal lead tries another way in: "Summarise the termination section of the MSA." The 40 chunks ran past the token budget in Nilesh's code, which trimmed the prompt from the end to fit. The termination section sat near the end, and the cut landed mid-clause. The summary leaves out clause 14.4, termination for insolvency, entirely: no error, no warning, a confident summary with a hole in it.

> **Watch out!** Silent truncation is the most dangerous bug in an LLM application, because the output still looks perfect. Always count tokens before you send, log what you dropped, and fail loudly when something essential doesn't fit. [Chapter 1](#rag-llm-internals) shows the token budget; [Chapter 3](#rag-context-engineering) shows how to order context so the important parts aren't in the middle.

### 14:26: the stream that froze

The last question asks for a one-page summary of the payment terms across all the invoices. The browser shows a spinner. Thirty seconds. Forty-five. At 62 seconds the whole answer appears at once, just as the legal lead says she has another meeting. Nilesh had enabled streaming, but a reverse proxy on the demo VM buffered the response until it ended, and its idle timeout was close to firing.

"So the fix is a faster model?" asks Pradyumna Kale, the platform and SRE lead, when you go through it afterwards.

"Partly," you say. "Mostly it's sending a smaller prompt, turning off buffering on the stream path, sending a heartbeat, and getting the first token out sooner." That's [Chapter 1](#rag-llm-internals) for the streaming mechanics and [Chapter 11](#rag-multimodal-latency) for latency engineering.

### Friday morning: the support desk sees it too

Satish Limaye runs customer-support operations. His own team of about 60 agents has been trialling the bot on real customer tickets, checking every answer before it goes out. On Friday morning he walks over with a printout.

"Same question, asked three times in ten minutes," he says. "Three different answers. Two of them are fine. One tells the customer to delete a folder that's still syncing. My agents have stopped trusting it."

It's the demo's 14:15 failure again: temperature 1.0 on a bot whose job is to be consistent.

### Friday: what you write on the whiteboard

On Friday afternoon you get everyone who matters into one room: Jayashree, Anand, Nilesh, Gitanjali Sathe who owns search and indexing, Sushma Karve who runs contract-analysis product, Mrunal, Satish, Ketaki Bhave who owns security and compliance, and Pradyumna.

You draw the prototype on the whiteboard. It takes a third of the board. Then you write three lines under it.

> 1. **Retrieval is the product.** If the right passage doesn't reach the model, no prompt and no model can save the answer. Measure retrieval first.
> 2. **The model reads; code decides.** Arithmetic, access control, dates, versions and anything a lawyer will check are done in code and data, not trusted to a token predictor.
> 3. **Every answer must be checkable.** A citation to a real passage, a refusal when the evidence is weak, and a log that shows what the model saw.

Nilesh is quiet. You add a fourth line in the corner, smaller: **The prototype worked. That's why it shipped.** It proved there's a product. Now the job is to make it safe to depend on.

Jayashree raises her hand. "Before we start: why don't we just fine-tune a model on all 50,000 PDFs? Then it would *know* everything."

That's month 1's question. You write it on the board and draw a box around it.

```mermaid
timeline
  title Week 1 at DocuMind AI
  Thursday 14.07 : The demo counts 21 of invoice 4471's 23 lines and swaps two digits
  Thursday 14.12 : The notice period lost in the middle, chunk 19 of 40
  Thursday 14.15 : Same question, three answers at temperature 1.0
  Thursday 14.20 : Clause 14.4 cut off by silent truncation
  Thursday 14.26 : A proxy buffers the stream for 62 seconds
  Friday : Three rules on the whiteboard, and the fine-tuning question
```

> **Aha!** None of week 1's failures was a model bug. The model did exactly what it was asked: read a flattened table, read a truncated prompt, sample at high temperature. Every failure was in the system *around* the model. That's the whole thesis of this track.

## The premise

### What DocuMind AI is

DocuMind AI sells an enterprise knowledge platform. Customers upload their documents, and DocuMind lets their staff search them, ask questions in plain language, analyse contracts, and run a support bot over their product knowledge. It's based in the UK, serves UK and EU customers, and so works under UK GDPR and the EU GDPR.

| Product | What it does | Why it's hard |
|---|---|---|
| **Knowledge search** | Ask a question across a tenant's policies, manuals and procedures; get an answer with citations | Six languages, scanned PDFs, tables, and many versions of the same policy |
| **Contract analysis** | Find clauses, compare them with a playbook, flag risky terms, summarise obligations | Clauses refer to other clauses; a lawyer checks every citation; "except as provided in 12.3" matters |
| **Support bot** | Answers DocuMind customers' product questions, used by Satish's own team of about 60 and by customers' contact-centre agents (1,400 at the biggest support customer by month 10) | Exact error codes, SKUs and firmware versions; answers must be consistent; volume peaks at 09:00 |
| **Tenant admin** | Upload, permissions, retention, audit logs | Documents carry access rights from SharePoint and file shares; GDPR erasure requests |

DocuMind's numbers, all illustrative:

| Measure | Value |
|---|---|
| Enterprise tenants | A few pilot customers at the start, about 120 by month 10 |
| Documents in the corpus | About 50,000 PDFs: contracts, policies, product manuals and support articles |
| Chunks at peak | About 40 million, after versioning and the move to smaller child chunks |
| Languages | 6: English, German, French, Spanish, Dutch and Polish |
| Questions per working day | About 20,000 in month 1 (440,000 a month), about 120,000 by month 10 |
| Monthly model and search bill | £18,000 at the start, £54,000 at its worst in month 10, about £16,000 after the fixes |
| AI engineers | Nilesh, Gitanjali, and two more by month 4 |

The Azure resources you'll see in every chapter:

| Resource | Name | What it does |
|---|---|---|
| Foundry IQ (Azure AI Search) service | `srch-documind-prod` | Hosts the indexes |
| Contract index | `contracts-v2` | Contract and policy chunks, with clause, version and access metadata |
| Support index | `support-kb` | Manuals and support articles, with product, SKU and firmware metadata |
| Microsoft Foundry project | `documind-prod` | Model deployments, connections and agents |
| API Management | `apim-documind` | The AI gateway: token limits, load balancing, semantic cache, MCP tools |
| Embedding model | `text-embedding-3-large`, truncated to 1,024 dimensions | Uses Matryoshka (MRL) truncation to cut index size |

### Why RAG needs one engineering home

Before this track, RAG on this site lived in several places: the Playbook's first build, the Security track's prompt-injection chapter, the Databases track's Cosmos DB partitioning. Each is right for its context. DocuMind's codebase had the same problem: one team's chunker, another's prompt, a third's idea of "relevant". **This track explains the retrieval pipeline once, as a system**, owns the *why* and the *which*, and links to the rest.

### What this track is not

- **Not a beginner's introduction.** If "token" or "embedding" are new words, start with the Playbook's [How AI actually thinks](#azure-how-ai-thinks) and [Giving AI your data](#azure-rag-search).
- **Not an evaluation course.** You get enough measurement to decide: a golden set, recall@k and MRR. The rest is in the upcoming LLMOps and AI Evaluation track.
- **Not a fine-tuning or security course.** Fine-tuning is a decision you'll mostly decline ([Ch 2](#rag-vs-long-context)); threat models live in the Security and Identity track.

## Meet the cast

Each person has one fixed role on every page of this track.

| Who | Role | Where they shine | What they care about |
|---|---|---|---|
| **Jayashree Mokashi** | CEO and founder | The fine-tuning question (Ch 2); the board update after the bill triples (Ch 11) | Enterprise deals that depend on answers lawyers can trust |
| **Anand Deshmukh** | CTO | Funding the rebuild; the "no answer without a citation" rule (Ch 3) | Shipping new products without a second week 1 |
| **Nilesh Bapat** | AI engineer who built the weekend prototype | Every chapter's "before" picture, and later the strongest advocate of the golden set | Never again finding out from a customer that the bot was wrong |
| **Gitanjali Sathe** | Search and information-retrieval engineer; owns indexes, hybrid search and reranking | Chunking (Ch 5), index internals (Ch 6), the `ERR-9042B` fix (Ch 7) | Recall she can measure, not relevance she has to argue about |
| **Sushma Karve** | Head of product for contract analysis | The 10,000-contract themes question (Ch 8), clause comparison | Features a legal team will pay for |
| **Mrunal Ghate** | In-house legal expert | Spotting the hallucinated clause (Ch 3), the clause-and-exception problem (Ch 5) | Every citation pointing at a real clause, in the right version |
| **Satish Limaye** | Customer-support operations lead | The inconsistent answers (Ch 1), the error-code misses (Ch 7), the forgetful bot (Ch 10) | Answers his own team of about 60, and the 1,400 contact-centre agents at DocuMind's biggest support customer, can repeat to a customer without checking |
| **Ketaki Bhave** | Security and compliance lead; owns tenancy, ACLs and GDPR | The HR-document leak (Ch 10), MCP authorisation (Ch 9), erasure requests | Nobody ever seeing a document they couldn't open in SharePoint |
| **Pradyumna Kale** | Platform and SRE lead; owns latency, 429s and cost | The 09:00 429 storm and the tripled bill (Ch 11), the frozen streams (Ch 1) | A p95 under 4 seconds and a bill that doesn't surprise the CFO |
| **You** | DocuMind's principal AI architect | Every chapter | Decisions that remove whole classes of failure, not one bad answer at a time |

And the people outside DocuMind, all described by role:

| Who | Role in the story |
|---|---|
| **A client's general counsel** | Receives the contract review with the hallucinated citation in month 2 |
| **A tenant's HR administrator** | Reports the restricted HR document that appeared in another user's answer in month 9 |
| **The data protection officer at a tenant** | Asks in month 9 how DocuMind honours an erasure request across indexes, caches and memory |

> **Watch out!** Nilesh appears in the "before" section of almost every chapter, because the prototype was his. He isn't the villain. The prototype did what prototypes are for: it proved the idea in a weekend. The failure was letting a prototype become production without anyone asking what it would need. If your post-incident review produces a name instead of a design change, you'll get the same incident again.

## The crisis map

Every chapter opens with a production AI failure. Here's the whole map, in story order:

| Ch | Stage | The production AI failure | What it forces |
|---|---|---|---|
| [1](#rag-llm-internals) | Week 1 | The bot miscounts invoice lines. A 40-chunk prompt loses the answer in the middle. Answers vary at temperature 1.0. A contract's termination clause is silently truncated. Streams freeze behind a proxy. | Tokens, attention, context windows, sampling, KV cache, streaming, and why LLMs are bad at arithmetic |
| [2](#rag-vs-long-context) | Month 1 | Jayashree asks: fine-tune on all 50,000 PDFs, or stuff everything into a 1M-token prompt? | Cost, latency, freshness, citations and access control compared for RAG, long context and fine-tuning |
| [3](#rag-context-engineering) | Month 2 | A citation to a clause that doesn't exist reaches a client. JSON output breaks the parser. A reasoning model answers simple FAQs slowly and expensively. | Context engineering, grounding and citation checks, structured outputs, reasoning effort, prompt caching |
| [4](#rag-ingestion) | Month 3 | Pricing tables come out scrambled. Two-column policies interleave. Scanned invoices return empty text. Charts disappear. | Layout-aware parsing with Document Intelligence and Content Understanding, OCR, tables, figures |
| [5](#rag-chunking) | Month 4 | A chunk boundary separates a clause from its exception. Old and new policy versions get mixed. | Structure-aware, parent-child and contextual chunking; effective-date and version metadata |
| [6](#rag-embeddings-indexes) | Month 5 | Re-embedding mixes vector spaces. Index memory blows up at 40 million chunks. Cosine and dot product are confused. | Embedding models, MRL, HNSW and DiskANN internals, quantization, choosing a vector store |
| [7](#rag-hybrid-rerank) | Month 6 | Vector search misses `ERR-9042B`, product SKUs, acronyms and clause numbers. | BM25, hybrid search, RRF, query transformation, HyDE, semantic ranker and cross-encoders |
| [8](#rag-agentic-graphrag) | Month 7 | Multi-hop questions take 15 seconds. "Top 5 themes across 10,000 contracts" fails. Weak retrieval still produces an answer. | Agentic retrieval, corrective RAG, Self-RAG, GraphRAG and RAPTOR, and when each is worth its cost |
| [9](#rag-tool-calling) | Month 8 | Text-to-SQL drafts a dangerous query. An agent loops on one tool. Parallel tool calls fail. Systems need integrating through MCP. | Tool calling on the Responses API, structured workflows, loop budgets, MCP and its authorisation |
| [10](#rag-memory-security) | Month 9 | The bot forgets after 6 turns. A Tenant A user sees a restricted HR document because trimming ran after retrieval. | Conversational memory patterns, multi-tenancy models, security trimming inside the query |
| [11](#rag-multimodal-latency) | Month 10 | Scanned forms and diagrams. p95 latency of 15 seconds. 429 storms at 09:00. The bill triples. | Multimodal RAG, latency budgets, caching, APIM load balancing, PTU spillover, cost engineering |
| [I–III](#rag-interview-tier1) | Any time | The interview loop for DocuMind's next AI engineer, and for yours | 56 questions in three tiers, each with follow-ups |

The same crises, laid out in time:

```mermaid
timeline
  title DocuMind from weekend prototype to production platform
  Week 1 : Invoice arithmetic : Lost in the middle : Silent truncation : Frozen streams
  Month 1 : Fine-tune or a 1M-token prompt
  Month 2 : A hallucinated clause reaches a client : Broken JSON
  Month 3 : Scrambled tables and empty scans
  Month 4 : A clause split from its exception : Mixed policy versions
  Month 5 : Mixed vector spaces and index RAM
  Month 6 : Vector search misses ERR-9042B
  Month 7 : 15-second multi-hop answers
  Month 8 : A dangerous SQL draft and a looping agent
  Month 9 : The forgetful bot and the HR document leak
  Month 10 : 15-second p95, 09.00 429 storms, a tripled bill
```

In week 1, you and Anand plot every known failure on one chart. The axes are your estimates: how often users hit it, and how much damage a wrong answer does. Everything in the top-right gets fixed first.

```mermaid
quadrantChart
  title DocuMind failure register in week 1, illustrative
  x-axis Rarely hit --> Hit every day
  y-axis Annoying --> Dangerous
  quadrant-1 Fix first
  quadrant-2 Guard now, fix properly later
  quadrant-3 Backlog
  quadrant-4 Quick wins
  Silent truncation: [0.55, 0.9]
  Lost in the middle: [0.7, 0.75]
  Hallucinated citations: [0.45, 0.95]
  Cross-tenant leak risk: [0.15, 0.98]
  Scrambled tables: [0.65, 0.6]
  Exact codes missed: [0.85, 0.55]
  Inconsistent answers: [0.8, 0.45]
  Frozen streams: [0.4, 0.3]
  Slow FAQ answers: [0.9, 0.25]
  Mixed policy versions: [0.35, 0.7]
```

> **Aha!** The most dangerous item on the chart is the one nobody has hit yet: a user seeing another tenant's or another department's document. It's in the "rarely hit" column only because nobody has looked. You put it on the list in week 1 even though it doesn't bite until [Chapter 10](#rag-memory-security). Access control that's added late is access control that's added after retrieval, and that's the bug.

## DocuMind's platform, before and after

This is the Friday whiteboard from week 1, cleaned up. Every weak arrow on it becomes a chapter.

### Before: the weekend prototype

```mermaid
flowchart LR
  user["Users<br/>web app and support agents"]
  app["Chat API<br/>one Python service"]
  loader["PDF loader<br/>plain text only"]
  split["Splitter<br/>1,000 characters, no overlap"]
  emb["Azure OpenAI<br/>embeddings, one model"]
  idx["Azure AI Search<br/>one vector index, all tenants"]
  llm["Azure OpenAI<br/>chat model, temperature 1.0"]
  blob["Storage Account<br/>uploaded PDFs"]
  blob --> loader --> split --> emb --> idx
  user -->|"question"| app
  app -->|"vector query, top 40"| idx
  app -->|"40 chunks in one prompt"| llm
  llm -->|"streamed answer, no citations"| app
  app --> user
```

It's a perfectly reasonable prototype. Read it as a list of findings:

| Finding | Where you can see it | Chapter |
|---|---|---|
| 40 chunks stuffed into one prompt; truncated from the end when too long; temperature 1.0; no arithmetic in code | The arrow from the chat API to the model | [Ch 1](#rag-llm-internals) |
| No decision record for "why RAG", so the fine-tuning question keeps coming back | Not on the diagram at all | [Ch 2](#rag-vs-long-context) |
| No citations, no grounding check, free-text output parsed with regular expressions | The answer arrow | [Ch 3](#rag-context-engineering) |
| Plain-text PDF extraction: tables flattened, columns interleaved, scans empty | The PDF loader | [Ch 4](#rag-ingestion) |
| Fixed 1,000-character cuts, no structure, no version or date metadata | The splitter | [Ch 5](#rag-chunking) |
| One embedding model, no versioning, full 3,072 dimensions, default index settings | The embedding and index boxes | [Ch 6](#rag-embeddings-indexes) |
| Vector-only search, no keyword leg, no reranker | The query arrow | [Ch 7](#rag-hybrid-rerank) |
| One retrieval per question, no matter how hard the question is | The query arrow again | [Ch 8](#rag-agentic-graphrag) |
| No tools: the bot can't look anything up in a live system | Missing entirely | [Ch 9](#rag-tool-calling) |
| No conversation memory beyond the last few turns; one index for all tenants with no filter | The chat API and the index | [Ch 10](#rag-memory-security) |
| No gateway, no cache, no backoff, one regional deployment | Missing entirely | [Ch 11](#rag-multimodal-latency) |

### After: the production platform at month 10

By month 10, the same platform looks like this:

```mermaid
flowchart LR
  subgraph ingest["Ingestion, offline"]
    src["Storage Account<br/>and SharePoint sources"]
    di["Azure AI Document Intelligence<br/>layout to Markdown"]
    chk["Chunker<br/>parent-child, contextual headers"]
    emb["Azure OpenAI<br/>text-embedding-3-large at 1,024 dims"]
  end
  subgraph serve["Serving, online"]
    apim["API Management<br/>apim-documind"]
    orch["Orchestrator<br/>Microsoft Agent Framework"]
    srch["Azure AI Search<br/>srch-documind-prod, hybrid plus ranker"]
    aoai["Azure OpenAI<br/>small model first, flagship when needed"]
    redis["Azure Managed Redis<br/>semantic and session cache"]
    cosmos["Azure Cosmos DB<br/>conversations and memory"]
  end
  entra["Microsoft Entra ID<br/>user and group tokens"]
  src --> di --> chk --> emb --> srch
  entra -->|"delegated token"| apim
  apim --> orch
  orch -->|"hybrid query with ACL trimming"| srch
  orch -->|"top 5 chunks"| aoai
  orch --> redis
  orch --> cosmos
```

The shape of the change, in one table:

| Concern | Before | After | Taught in |
|---|---|---|---|
| What reaches the model | 40 raw chunks, truncated silently | Top 5 reranked chunks, best first, in a counted budget | [Ch 1](#rag-llm-internals), [Ch 3](#rag-context-engineering) |
| Strategy | "Maybe we should fine-tune" | A written decision: RAG for knowledge, long context for deep single-document reads | [Ch 2](#rag-vs-long-context) |
| Answers | Free text, temperature 1.0 | Structured output; citations checked against retrieved IDs; "I don't know" when evidence is weak | [Ch 3](#rag-context-engineering) |
| Parsing | Plain text | Layout-aware Markdown: tables, reading order, OCR, figure descriptions | [Ch 4](#rag-ingestion) |
| Chunking | 1,000 characters, cut anywhere | Clause-aware children, parent sections, version and effective-date metadata | [Ch 5](#rag-chunking) |
| Vectors | 3,072 float32 dimensions | 1,024 dimensions via MRL, scalar quantization with rescoring, model version on every chunk | [Ch 6](#rag-embeddings-indexes) |
| Search | Vector only, top 40 | Hybrid BM25 plus vector, RRF, top 50 to the semantic ranker, top 5 out | [Ch 7](#rag-hybrid-rerank) |
| Hard questions | One retrieval for everything | A router: one shot, agentic retrieval, or a pre-built summary graph | [Ch 8](#rag-agentic-graphrag) |
| Live data | None | Read-only tools with budgets; approval for writes; MCP for shared integrations | [Ch 9](#rag-tool-calling) |
| Memory and tenancy | Last few turns; one unfiltered index | Summarised memory; tenant and ACL filters inside every query | [Ch 10](#rag-memory-security) |
| Production | One deployment, no gateway | APIM limits and load balancing, semantic cache, PTU with spillover, model routing | [Ch 11](#rag-multimodal-latency) |

### One question, end to end

Here's what happens at month 10 when a support agent asks the bot, "Sync stopped with `ERR-9042B` after the 4.2 update. What should the customer do?":

```mermaid
sequenceDiagram
  autonumber
  participant U as Support agent
  participant G as apim-documind
  participant O as Orchestrator
  participant C as Semantic cache
  participant S as srch-documind-prod
  participant M as Chat model
  U->>G: Question with Entra token
  G->>G: Validate token, check tenant token limit
  G->>O: Forward with user and tenant claims
  O->>C: Look up a similar recent question for this tenant
  C-->>O: Miss
  O->>S: Hybrid query on support-kb with tenant and ACL filter
  S->>S: BM25 and vector legs fused by RRF, top 50
  S->>S: Semantic ranker scores 0 to 4
  S-->>O: Top 5 chunks with scores and IDs
  O->>O: Drop chunks under the score floor, build a counted prompt
  O->>M: Prompt with 5 chunks, best first and last
  M-->>O: Streamed answer with chunk citations
  O->>O: Check every citation is a retrieved chunk ID
  O-->>U: Answer with links to the source pages
```

Every numbered step is a design decision with a chapter behind it. Step 6 is where the `ERR-9042B` miss was fixed ([Ch 7](#rag-hybrid-rerank)). Step 6's filter is where the HR leak was fixed ([Ch 10](#rag-memory-security)). Step 10 is the defence against lost in the middle ([Ch 3](#rag-context-engineering)). Step 12 is what would have caught the hallucinated clause ([Ch 3](#rag-context-engineering)). Step 4 is one of the cost levers ([Ch 11](#rag-multimodal-latency)).

> **Interview tip:** When an interviewer says "design a RAG system", draw this sequence, not a box labelled "vector DB". Then say which step you'd measure first and why. The answer is almost always retrieval: recall@k on a small golden set, before anyone tunes a prompt.

### The knowledge model as data

Gitanjali's favourite diagram isn't the architecture. It's the data model, because most of DocuMind's wrong answers trace back to a missing field on one of these entities.

```mermaid
erDiagram
  TENANT ||--o{ DOCUMENT : owns
  DOCUMENT ||--o{ DOCUMENT_VERSION : "has versions"
  DOCUMENT_VERSION ||--o{ PARENT_SECTION : "split into"
  PARENT_SECTION ||--o{ CHUNK : "split into"
  CHUNK }o--o{ ACL_GROUP : "readable by"
  TENANT ||--o{ CONVERSATION : hosts
  CONVERSATION ||--o{ TURN : contains
  TURN }o--o{ CHUNK : cites
  DOCUMENT_VERSION {
    string versionId
    date effectiveFrom
    date effectiveTo
    string language
  }
  CHUNK {
    string chunkId
    string tenantId
    string clauseNumber
    string embeddingModel
    int dimensions
  }
```

Three of the year's crises are visible here once you know where to look:

- **Mixed policy versions** ([Ch 5](#rag-chunking)): the prototype had no `DOCUMENT_VERSION` entity and no effective dates, so version 4.2 of a tenant's Information Security Policy (72 hours) and its replacement, version 5.0 (24 hours), were equally "relevant".
- **Mixed vector spaces** ([Ch 6](#rag-embeddings-indexes)): the prototype didn't record `embeddingModel` on each chunk, so nobody could tell which vectors came from which model.
- **The HR leak** ([Ch 10](#rag-memory-security)): the prototype had no `ACL_GROUP` relationship on chunks. Permissions lived only on the source file, and nobody copied them down.

### A document's life in the index

A document isn't "in the index" or "not in the index". It moves through states, and every state change must reach every chunk, every cache and every memory that holds a copy. Ketaki drew this in month 9, when a tenant's data protection officer asked how erasure works.

```mermaid
stateDiagram-v2
  [*] --> Uploaded
  Uploaded --> Parsed: layout extraction
  Parsed --> Quarantined: parse failed or empty text
  Quarantined --> Parsed: OCR retry
  Parsed --> Chunked: structure-aware split
  Chunked --> Indexed: embed and push with ACLs
  Indexed --> Superseded: new version effective
  Superseded --> Indexed: rollback
  Indexed --> Erased: delete or GDPR erasure
  Superseded --> Erased: retention expires
  Erased --> [*]
```

> **Watch out!** "Erased" means erased from the index, the semantic cache, conversation memory, any summary graph built from it, and the evaluation set if a sample was copied there. DocuMind's first erasure request found copies in four places, and only one had a delete path. [Chapter 10](#rag-memory-security) covers the full list.

### Where the money went

In month 10, the CFO forwards Pradyumna the invoice: £54,000, three times month 1's £18,000. Usage had grown about six times, but nobody could say where the money went. Pradyumna's breakdown, all illustrative:

```mermaid
pie showData
  title Month 10 bill of 54,000 pounds, illustrative
  "Chat model input tokens" : 27000
  "Chat model output and reasoning tokens" : 11000
  "Agentic retrieval and query planning" : 5500
  "Re-embedding after the model change" : 4000
  "AI Search units and semantic ranker" : 4500
  "Redis, Cosmos DB and APIM" : 2000
```

Half the bill was input tokens: 40 chunks per question, a system prompt that changed on every request so it never hit the prompt cache, and the full history resent every turn. [Chapter 11](#rag-multimodal-latency), with changes from Chapters 3, 7 and 10, brought it to about £16,000 at the higher volume:

| Lever | What changed | Illustrative effect on the bill |
|---|---|---|
| Fewer, better chunks | Top 5 reranked chunks instead of 40 raw ones | Input tokens per question fall by roughly 80% |
| Prompt caching | Static instructions and tool definitions first, over 1,024 tokens, unchanged between requests | Cached input billed at a discount on cache hits |
| Model routing | A small model for FAQs; the flagship only for contract analysis | Most questions move to the cheaper model |
| Semantic cache | Near-identical support questions answered from Azure Managed Redis, partitioned per tenant | A share of the 09:00 peak never reaches a model |
| Summarised memory | A running summary instead of the full transcript | Long conversations stop growing linearly |
| Reasoning effort | `low` or `none` for simple questions where the model allows it | Fewer hidden reasoning tokens billed as output |

> **Watch out!** These effects are illustrative. Your savings depend on your traffic, models and prices, so measure one change at a time. Pricing basics are in the Playbook's [Tokens and cost engineering](#azure-tokens-cost).

### What it felt like from the support desk

Satish tracked his agents' trust in the bot across the year. It's the most honest chart in this story, because it shows the dip in month 6 when the bot was faster but still missing error codes.

```mermaid
journey
  title A support agent's year with the DocuMind bot
  section Week 1
    Ask about an error code: 2: Agent
    Get a different answer each time: 1: Agent
  section Month 2
    See citations on every answer: 4: Agent
  section Month 6
    Search for ERR-9042B and get nothing useful: 2: Agent
    Hybrid search finds the exact code: 5: Agent
  section Month 9
    Bot remembers the whole conversation: 4: Agent
  section Month 10
    Answers in under 4 seconds at 09.00: 5: Agent
```

## The 5-step loop

Every chapter is taught with the same five steps, in the same order:

```mermaid
flowchart LR
  s1["1 · The production AI failure<br/>what went wrong, with numbers"]
  s2["2 · Under the hood<br/>analogies, mechanism, diagrams"]
  s3["3 · Boundaries and anti-patterns<br/>when, when not, how it fails"]
  s4["4 · Architecture decision matrix<br/>options side by side"]
  s5["5 · Python, .NET and Azure<br/>code you can run on Monday"]
  s1 --> s2 --> s3 --> s4 --> s5
  s5 -.->|"the next production failure"| s1
```

| Step | Section in each chapter | The question it answers | What you get |
|---|---|---|---|
| **1 · The failure** | The production AI failure | Why would anyone need this? | A DocuMind incident with timestamps and numbers |
| **2 · Under the hood** | Under the hood | How does it actually work? | The mechanism: an analogy first, a diagram second |
| **3 · Boundaries** | Boundaries, trade-offs and anti-patterns | When should I use it, when not, and how does it break? | When to use it, when not, hard limits and failure modes |
| **4 · Decision matrix** | Architecture decision matrix | Which option should I pick? | Options compared on cost, latency, quality and effort |
| **5 · Implementation** | Python, C# and Azure implementation | How do I build it? | Python and C# (.NET 10), the OpenAI v1 client, managed identity, a production checklist |

Every chapter then closes with war stories, an interview corner that links to the three interview banks, key takeaways and sources with arXiv IDs and Microsoft Learn links.

Step 3 is where this track earns its keep. Most RAG tutorials show you how to make a demo work. Production, design reviews and interviews are won or lost on when a technique *doesn't* work: when HyDE makes retrieval worse, when GraphRAG's indexing bill isn't worth it, when a reranker adds 400 milliseconds for no gain.

You'll meet the site's usual callouts throughout: **🔗 Deep dive** links to another track's exact section, and **Aha!**, **Watch out!**, **Interview tip**, **Try this yourself**, **Mini-challenge** and **War story** mark the insight, the trap, the interview angle, a one-hour experiment, a self-test and a short incident. Here's a mini-challenge to start:

> **Mini-challenge:** DocuMind's prototype used `top 40` and no reranker. The new pipeline uses top 50 candidates but sends only 5 to the model. Why retrieve 50 at all, if only 5 are used?

<details><summary>Answer</summary>

Because the first-stage retrievers (BM25 and vectors) are fast but rough, and the reranker is accurate but slow. Retrieving 50 gives the reranker enough candidates that the truly best passage is very likely among them (high recall). The reranker then picks the 5 that are actually relevant (high precision). Sending all 50 to the model would cost about ten times the input tokens and bury the best passage in the middle. Retrieving only 5 would skip the reranker's chance to fix the first stage's mistakes. Azure AI Search's semantic ranker reranks the top 50 by design.

</details>

## The cross-link map

This track has one rule above all others: **explain the RAG system once, here, and link to the basics and the neighbours where they already live.** When a chapter touches something another track teaches, it recaps it in a sentence or two and links to the exact section, like this:

> 🔗 **Deep dive:** How Entra emits group claims, and what happens when a user is in too many groups to fit in a token, is in [Security Ch 3 · Group overage and token bloat](#sec-entra-authz/h-group-overage-and-token-bloat). [Chapter 10](#rag-memory-security) uses it to resolve the group IDs that security trimming filters on.

Here's which tracks feed which parts of this one:

```mermaid
flowchart LR
  subgraph here["RAG and LLM Applications track"]
    c13["Chapters 1 to 3<br/>LLMs, strategy, context"]
    c47["Chapters 4 to 7<br/>ingestion, chunks, indexes, search"]
    c811["Chapters 8 to 11<br/>agents, tools, memory, production"]
  end
  pb["Azure AI Playbook<br/>the beginner's on-ramp"]
  sec["Security and Identity<br/>OWASP LLM, Entra, managed identity"]
  db["Databases in Depth<br/>Cosmos DB and PostgreSQL"]
  sd["System Design<br/>caching and resilience"]
  az["Azure Infrastructure<br/>private endpoints and DNS"]
  ag["Agentic SDLC<br/>agent security and MCP governance"]
  pb -.->|"basics first"| c13
  pb -.->|"first RAG build"| c47
  sec -.->|"threats and identity"| c811
  db -.->|"vector stores and history"| c47
  sd -.->|"cache and backoff theory"| c811
  az -.->|"private networking"| c811
  ag -.->|"tool and MCP governance"| c811
```

### Azure AI Playbook (beginner) vs this track (depth)

The Azure AI Playbook is the beginner's on-ramp. It follows one product, the AirPure support copilot, from first API call to production, and it explains each idea gently. This track assumes you've met those ideas and goes underneath them. Read the left column first if a term is new; come here for the mechanism, the trade-offs and the failure modes.

| Topic | Azure AI Playbook (beginner) | This track (depth) |
|---|---|---|
| **What an LLM is, tokens and the context window** | [How AI actually thinks · Tokens](#azure-how-ai-thinks/h-2-tokens-the-currency-of-ai); [The context window: the model's desk](#azure-how-ai-thinks/h-3-the-context-window-the-model-s-desk) | Attention and why cost grows with context, the KV cache, lost in the middle, effective vs advertised context, why LLMs miscount ([Ch 1](#rag-llm-internals)) |
| **Calling the model and streaming** | [Calling the model · Streaming](#azure-api-calls/h-part-5-streaming-so-users-see-words-immediately); [Errors, retries and timeouts](#azure-api-calls/h-part-10-errors-retries-and-timeouts) | Time to first token, proxies that buffer SSE, heartbeats, errors that arrive inside an HTTP 200 stream ([Ch 1](#rag-llm-internals), [Ch 11](#rag-multimodal-latency)) |
| **Prompting techniques** | [Prompt engineering · Context placement, length and caching](#azure-prompt-engineering/h-part-4-context-placement-length-and-caching) | Context as a budget: what goes in, in which order, with what provenance; strict schemas and checkable citations; reasoning effort; cache breakpoints ([Ch 3](#rag-context-engineering)) |
| **Token pricing** | [Tokens and cost engineering · One RAG chat turn](#azure-tokens-cost/h-example-2-one-rag-chat-turn); [Every lever that cuts the bill](#azure-tokens-cost/h-part-6-every-lever-that-cuts-the-bill) | DocuMind's £54,000 bill taken apart, lever by lever, with latency as well as cost ([Ch 11](#rag-multimodal-latency), [cheat sheet](#rag-cheatsheet)) |
| **Choosing models and fine-tuning types** | [Choosing and customising models · Fine-tuning, every type](#azure-models/h-part-8-fine-tuning-every-type-explained); [When NOT to fine-tune](#azure-models/h-part-10-when-not-to-fine-tune) | RAG vs long context vs fine-tuning on cost, latency, freshness, citations and access control, for a 50,000-document corpus ([Ch 2](#rag-vs-long-context)) |
| **A first RAG app on Azure AI Search** | [Giving AI your data · Chunking](#azure-rag-search/h-step-2-chunking-how-to-cut-the-cake); [Foundry IQ and agentic retrieval](#azure-rag-search/h-step-11-foundry-iq-and-agentic-retrieval) | Layout-aware ingestion, structure-aware and parent-child chunking, versions and effective dates at 40 million chunks ([Ch 4](#rag-ingestion), [Ch 5](#rag-chunking)) |
| **Embeddings** | [Embeddings in depth · Dimensions](#azure-embeddings/h-3-dimensions-how-many-numbers-do-you-keep); [Changing models](#azure-embeddings/h-9-changing-models-re-embedding-without-downtime) | MRL truncation, cosine vs dot product vs normalisation, vector-space versioning and blue-green re-embedding ([Ch 6](#rag-embeddings-indexes)) |
| **Vector stores** | [Semantic search · Vector stores on Azure](#azure-semantic-search/h-8-vector-stores-on-azure-which-home-for-your-vectors) | HNSW, DiskANN and IVF internals, quantization and rescoring maths, memory sizing, and the AI Search vs Cosmos DB vs pgvector decision ([Ch 6](#rag-embeddings-indexes)) |
| **Hybrid search and reranking** | [Semantic search · Hybrid search](#azure-semantic-search/h-3-hybrid-search); [Reranking](#azure-semantic-search/h-4-reranking-the-expert-second-opinion) | BM25 scoring, RRF maths with k = 60, weights, query transformation and HyDE, cross-encoders vs the semantic ranker ([Ch 7](#rag-hybrid-rerank)) |
| **RAG pattern catalogue** | [RAG patterns · Agentic RAG](#azure-rag-patterns/h-part-5-rag-that-thinks-agentic-rag); [GraphRAG](#azure-rag-patterns/h-part-7-rag-that-sees-the-whole-forest-graphrag); [Long context, CAG and fine-tuning](#azure-rag-patterns/h-part-13-do-you-even-need-rag-long-context-cag-and-fine-tuning) | When each pattern pays for itself: latency, indexing cost and failure modes of agentic retrieval, CRAG, Self-RAG, GraphRAG and RAPTOR ([Ch 8](#rag-agentic-graphrag)) |
| **Tools and agents** | [Building smart AI agents · Tools, the agent's hands](#azure-agents/h-part-1-tools-the-agent-s-hands); [Agent Framework](#azure-agents/h-part-5-build-the-airpure-agent-with-microsoft-agent-framework) | Tool loops on the Responses API, loop budgets, parallel-call failure handling, safe text-to-SQL ([Ch 9](#rag-tool-calling)) |
| **MCP** | [Building smart AI agents · MCP](#azure-agents/h-part-10-mcp-sharing-tools-across-all-your-agents) | The stateless 2026-07-28 spec, `server/discover`, OAuth 2.1 authorisation, APIM's tools-only support ([Ch 9](#rag-tool-calling)) |
| **Multimodal input** | [Beyond text · Content Understanding](#azure-beyond-text/h-content-understanding-the-newer-multimodal-middle-ground) | Multimodal RAG over scanned forms and diagrams: describe, embed or page-image retrieval ([Ch 4](#rag-ingestion), [Ch 11](#rag-multimodal-latency)) |
| **Responsible AI and safety** | [Production-ready · Responsible AI](#azure-production/h-5-responsible-ai-build-it-in-don-t-bolt-it-on); [Content Safety](#azure-production/h-guard-5-content-safety-for-harmful-content) | Where guardrails sit in a RAG pipeline, and refusing when evidence is weak ([Ch 3](#rag-context-engineering), [Ch 8](#rag-agentic-graphrag)) |

> **Watch out!** Some Playbook pages were written before the latest model changes and still name GPT-4o, GPT-4.1 or the o-series as current. As of December 2026, GPT-4o and GPT-4.1 are deprecated, the o-series retired on 2026-11-19, and the current Azure OpenAI flagships are the GPT-6.x and GPT-5.6 families. Use the Playbook for concepts. Use this track's [cheat sheet](#rag-cheatsheet/h-current-model-and-api-facts-as-of-december-2026) for current model and API facts, and check Microsoft Learn before you deploy.

The older [RAG fundamentals primer](#rag-fundamentals) also stays in "Start here" as a short refresher. Treat it as a quick read, not a fact source.

### Security and identity

| Topic | Where it lives | What this track adds |
|---|---|---|
| **Prompt injection, direct and indirect** | [Security Ch 8 · LLM01 Prompt Injection](#sec-owasp-llm/h-llm01-prompt-injection) | Retrieved chunks as untrusted input: delimiting, spotlighting and Prompt Shields document scanning in the pipeline ([Ch 3](#rag-context-engineering), [Ch 9](#rag-tool-calling)) |
| **Vector and embedding weaknesses** | [Security Ch 8 · LLM08 Vector and Embedding Weaknesses](#sec-owasp-llm/h-llm08-vector-and-embedding-weaknesses) | How cross-tenant leakage happens in an index, and the filter-in-query design that prevents it ([Ch 10](#rag-memory-security)) |
| **Tenant-filtered retrieval** | [Security Ch 8 · Tenant-filtered retrieval in Azure AI Search](#sec-owasp-llm/h-tenant-filtered-retrieval-in-azure-ai-search) | The full security-trimming pattern: classic `search.in` filters vs native ACLs with `x-ms-query-source-authorization`, freshness and chunk projection ([Ch 10](#rag-memory-security)) |
| **APIM as the AI gateway** | [Security Ch 8 · APIM as the AI gateway](#sec-owasp-llm/h-apim-as-the-ai-gateway) | Load balancing, circuit breakers on 429, PTU spillover and the semantic cache ([Ch 11](#rag-multimodal-latency)) |
| **Managed identity to Search, OpenAI and Cosmos DB** | [Security Ch 4 · DefaultAzureCredential vs ManagedIdentityCredential](#sec-managed-identity/h-defaultazurecredential-vs-managedidentitycredential) | Every code sample in this track uses it, with no keys |
| **Groups, roles and token claims** | [Security Ch 3 · Scopes, app roles and groups](#sec-entra-authz/h-scopes-app-roles-and-groups-three-different-questions); [Group overage and token bloat](#sec-entra-authz/h-group-overage-and-token-bloat) | Resolving a user's groups for ACL filters at query time ([Ch 10](#rag-memory-security)) |

### Agents and MCP governance

| Topic | Where it lives | What this track adds |
|---|---|---|
| **Agent threat model and the lethal trifecta** | [Agentic SDLC Ch 11 · The lethal trifecta](#agentic-security/h-the-lethal-trifecta) | The same risk in a customer-facing RAG agent: private data, untrusted content and an exit route ([Ch 9](#rag-tool-calling)) |
| **MCP-specific risks** | [Agentic SDLC Ch 11 · MCP-specific risks](#agentic-security/h-mcp-specific-risks) | Tool descriptions as untrusted text, allow-lists, audience-validated tokens ([Ch 9](#rag-tool-calling)) |
| **Foundry IQ as a knowledge tool** | [Agentic SDLC Ch 4 · Grounding on internal docs: Foundry IQ through MCP](#agentic-context/h-grounding-on-internal-docs-foundry-iq-through-mcp) | Knowledge bases, knowledge sources and the `knowledge_base_retrieve` tool inside a production RAG flow ([Ch 8](#rag-agentic-graphrag)) |

### Databases, caching, infrastructure and decisions

| Topic | Where it lives | What this track adds |
|---|---|---|
| **Cosmos DB modelling for chat history** | [Databases · Embedding vs referencing](#db-cosmos-modeling/h-embedding-vs-referencing) | The conversation and memory document shapes, and when a turn belongs in its own item ([Ch 10](#rag-memory-security)) |
| **Cosmos DB partitioning** | [Databases · Hierarchical partition keys](#db-cosmos-partitioning/h-hierarchical-partition-keys); [429s are a signal, not a failure](#db-cosmos-partitioning/h-429s-are-a-signal-not-a-failure) | Tenant and conversation keys for memory, and Cosmos DB vector indexes as a store option ([Ch 6](#rag-embeddings-indexes), [Ch 10](#rag-memory-security)) |
| **PostgreSQL indexes and pooling** | [Databases · Index types](#db-postgres-scale/h-index-types-the-right-tool-for-the-question); [Why connections must be pooled](#db-postgres-scale/h-why-connections-must-be-pooled-on-the-server) | pgvector HNSW and IVFFlat, pg_diskann, iterative scans for filtered vector queries ([Ch 6](#rag-embeddings-indexes)) |
| **Caching theory** | [System Design · Cache stampede](#sd-caching/h-6-failure-mode-1-the-cache-stampede-thundering-herd); [Azure Managed Redis](#sd-caching/h-azure-managed-redis) | Semantic caching: similarity thresholds, per-tenant partitions, what must never be cached ([Ch 11](#rag-multimodal-latency)) |
| **Rate limiting and backoff** | [System Design · Retries done right](#sd-resilience/h-retries-done-right-backoff-jitter-and-budgets); [Load shedding and admission control](#sd-resilience/h-load-shedding-and-admission-control) | 429s from Azure OpenAI, `Retry-After`, token-based limits and priority lanes ([Ch 11](#rag-multimodal-latency)) |
| **Private endpoints for AI services** | [Azure Infrastructure · The privatelink CNAME chain](#az-private-endpoints-dns/h-the-privatelink-cname-chain); [Disabling public network access](#az-private-endpoints-dns/h-disabling-public-network-access-the-right-way-round) | Which RAG components need private endpoints, and the indexer's shared private link ([Ch 10](#rag-memory-security), [Ch 11](#rag-multimodal-latency)) |
| **Recording the big decisions** | [Enterprise Architecture · ADR (MADR style)](#ea-templates/h-2-adr-madr-style) | DocuMind's "RAG, not fine-tuning" decision record, filled in ([Ch 2](#rag-vs-long-context)) |

### Tracks still to come

Some neighbours aren't written yet, so chapters mention them in plain text only: the upcoming **LLMOps and AI Evaluation** track (offline scoring, LLM-as-judge, CI evaluation gates, online monitoring), **Observability and SRE** (tracing and SLOs for AI requests), **Data Engineering** (the pipelines that land documents before ingestion) and the **Azure Services Field Guide**.

## Master table of contents

| # | Page | One line |
|---|---|---|
| — | [The DocuMind AI story and cross-link map](#rag-story) | The premise, cast, crisis map, platform and every link out of this track (you are here) |
| — | [RAG and LLM architecture cheat sheet](#rag-cheatsheet) | Token rules, decision tables, RRF worked example, patterns, checklists, current facts and rules of thumb |
| — | [RAG fundamentals primer](#rag-fundamentals) | The older short primer, kept as a refresher |
| 1 | [How LLMs actually work](#rag-llm-internals) | Tokens, attention, context windows, sampling, KV cache, streaming and the failure modes every application engineer must know |
| 2 | [RAG vs long context vs fine-tuning](#rag-vs-long-context) | The architect's decision framework, applied to Jayashree's question |
| 3 | [Production prompt and context engineering](#rag-context-engineering) | Context budgets, grounding, citations that code checks, structured outputs, reasoning effort, caching |
| 4 | [Data ingestion and layout-aware parsing](#rag-ingestion) | Tables, columns, scans and figures with Document Intelligence and Content Understanding |
| 5 | [Chunking strategies and metadata enrichment](#rag-chunking) | Structure-aware, parent-child, contextual and late chunking; versions and effective dates |
| 6 | [Embeddings and vector index internals](#rag-embeddings-indexes) | Embedding models, MRL, HNSW, DiskANN, quantization, sizing and choosing a store |
| 7 | [Hybrid search, query transformation and reranking](#rag-hybrid-rerank) | BM25, RRF, HyDE and rewrites, the semantic ranker and cross-encoders |
| 8 | [Agentic RAG, corrective RAG, Self-RAG and GraphRAG](#rag-agentic-graphrag) | Multi-hop retrieval, self-checking pipelines, corpus-wide questions and their costs |
| 9 | [Tool calling, MCP and structured workflows](#rag-tool-calling) | Tool loops, budgets, safe text-to-SQL, MCP and its authorisation |
| 10 | [Conversational memory, multi-tenancy and security-trimmed RAG](#rag-memory-security) | Memory patterns, tenancy models, ACL filters inside the query, GDPR erasure |
| 11 | [Multimodal RAG, latency engineering and production resilience](#rag-multimodal-latency) | Forms and diagrams, the p95 budget, 429 storms, caching, routing and the bill |
| I | [Interview bank · Tier 1](#rag-interview-tier1) | Q1–Q16: tokens, embeddings, chunking, prompts and basic RAG |
| II | [Interview bank · Tier 2](#rag-interview-tier2) | Q17–Q38: hybrid search, reranking, HyDE, parent-child chunking, tools and memory |
| III | [Interview bank · Tier 3](#rag-interview-tier3) | Q39–Q56: GraphRAG, multi-tenant security, lost in the middle, latency and system design |

The whole track on one page:

```mermaid
mindmap
  root((RAG and LLM Applications))
    LLM foundations
      Tokens and attention
      Context windows
      RAG vs long context vs fine-tuning
      Context engineering
    Ingestion and indexing
      Layout-aware parsing
      Chunking and metadata
      Embeddings and MRL
      HNSW DiskANN and quantization
    Retrieval
      BM25 and hybrid search
      RRF and reranking
      Query transformation
      Agentic RAG and GraphRAG
    Production
      Tool calling and MCP
      Memory and tenancy
      Security trimming
      Latency cost and resilience
```

## Choose your reading path

Start from what you need this month:

```mermaid
flowchart TB
  q{"What do you need first?"}
  p1["Application engineer<br/>1, 3, 5, 7, cheat sheet,<br/>then 9 and 10"]
  p2["Architect<br/>story, 2, 6, 8, 10, 11,<br/>then cheat sheet"]
  p3["Search engineer<br/>4, 5, 6, 7,<br/>then 8"]
  p4["Interview soon<br/>cheat sheet, then<br/>the three banks"]
  q -->|"I build the app"| p1
  q -->|"I design the platform"| p2
  q -->|"I own retrieval quality"| p3
  q -->|"I have an interview"| p4
```

| You are | Read in this order | Why |
|---|---|---|
| **An application engineer** | This page → [1](#rag-llm-internals) → [3](#rag-context-engineering) → [5](#rag-chunking) → [7](#rag-hybrid-rerank) → [cheat sheet](#rag-cheatsheet) → [9](#rag-tool-calling) → [10](#rag-memory-security) | You write orchestration, prompts and tools: start with what the model does with your context. |
| **An architect** | This page → [2](#rag-vs-long-context) → [6](#rag-embeddings-indexes) → [8](#rag-agentic-graphrag) → [10](#rag-memory-security) → [11](#rag-multimodal-latency) → [cheat sheet](#rag-cheatsheet) → [Tier 3](#rag-interview-tier3) | Strategy, store, tenancy and cost are expensive to reverse: read the decision matrices first. |
| **A search or IR engineer** | [4](#rag-ingestion) → [5](#rag-chunking) → [6](#rag-embeddings-indexes) → [7](#rag-hybrid-rerank) → [8](#rag-agentic-graphrag) | You own recall and precision, from parsing to reranking. |
| **Preparing for an interview** | [Cheat sheet](#rag-cheatsheet) → [Tier 1](#rag-interview-tier1) → [Tier 2](#rag-interview-tier2) → [Tier 3](#rag-interview-tier3), dipping into chapters when an answer feels thin | Interviewers probe the pairs people confuse: RAG vs fine-tuning, BM25 vs vectors, bi-encoder vs cross-encoder, filter before vs after retrieval. |

**A ten-day interview plan** (about an hour a day):

| Day | Read | Practise out loud |
|---|---|---|
| 1 | This page and the cheat sheet's token rules and decision tables | Choose RAG, long context or fine-tuning for five scenarios, in under a minute each |
| 2 | Chapter 1 | Explain lost in the middle, temperature and why an LLM miscounts invoice lines |
| 3 | Chapters 2 and 3 | Defend "RAG, not fine-tuning" to a CEO; design a citation check |
| 4 | Chapters 4 and 5 | Chunk a contract so a clause stays with its exception; explain parent-child chunking |
| 5 | Tier 1 bank | Every answer in under two minutes |
| 6 | Chapters 6 and 7 | Size an index for 40 million chunks; compute an RRF score by hand |
| 7 | Chapters 8 and 9 | Say when GraphRAG is worth its indexing bill; design a safe text-to-SQL tool |
| 8 | Tier 2 bank | Three minutes per answer, trade-offs first |
| 9 | Chapters 10 and 11 | Explain why trimming after retrieval leaks; cut a p95 from 15 seconds to under 4 |
| 10 | Tier 3 bank | One full scenario: design DocuMind's platform for 120 tenants, as if presenting to Anand |

> **Try this yourself:** Before you read Chapter 1, write down DocuMind's 20 most common questions and the passage that answers each one. That's a golden set. Run the prototype's pipeline against it and count how often the right passage is in the top 5 (recall@5). Every chapter after this one changes that number. Keep the spreadsheet.

## Vocabulary

| Term | Plain meaning | Taught in |
|---|---|---|
| **Token** | The unit a model reads and writes: a word, part of a word or a punctuation mark. Roughly four characters of English. | [Ch 1](#rag-llm-internals) |
| **Context window** | The total tokens a model can handle in one request, shared by input, output and reasoning | [Ch 1](#rag-llm-internals) |
| **Lost in the middle** | Models use information at the start and end of a long context better than in the middle (Liu et al., 2023) | [Ch 1](#rag-llm-internals), [Ch 3](#rag-context-engineering) |
| **RAG** | Retrieval-augmented generation: find relevant passages first, then ask the model to answer from them | [Ch 2](#rag-vs-long-context) |
| **Context engineering** | Deciding what goes into the prompt, in what order and with what provenance, within a token budget | [Ch 3](#rag-context-engineering) |
| **Parent-child chunking** | Retrieve small, precise child chunks; send their larger parent section to the model | [Ch 5](#rag-chunking) |
| **Embedding** | A list of numbers that places text in a space where similar meanings sit close together | [Ch 6](#rag-embeddings-indexes) |
| **MRL** | Matryoshka representation learning: embeddings whose first N dimensions still work on their own, so you can truncate them | [Ch 6](#rag-embeddings-indexes) |
| **HNSW** | Hierarchical navigable small world: a layered graph index for ANN search, held in memory | [Ch 6](#rag-embeddings-indexes) |
| **DiskANN** | A graph index designed to keep most of its data on SSD, for very large vector sets | [Ch 6](#rag-embeddings-indexes) |
| **Quantization** | Storing vectors with fewer bits (int8 or 1 bit per dimension) to cut memory, usually with rescoring | [Ch 6](#rag-embeddings-indexes) |
| **BM25** | The classic keyword-ranking formula: rare words that appear often in a short passage score highly | [Ch 7](#rag-hybrid-rerank) |
| **RRF** | Reciprocal rank fusion: each list adds 1 / (k + rank) per document, with k = 60 | [Ch 7](#rag-hybrid-rerank) |
| **Reranker** | A slower, more accurate model that reorders a short candidate list | [Ch 7](#rag-hybrid-rerank) |
| **Semantic ranker** | Azure AI Search's built-in reranker: reorders the top 50 and scores them from 0 to 4 | [Ch 7](#rag-hybrid-rerank) |
| **HyDE** | Hypothetical document embeddings: embed a generated draft answer instead of the question | [Ch 7](#rag-hybrid-rerank) |
| **Recall@k** | The share of questions whose right passage appears in the top k results | Every chapter |
| **MRR** | Mean reciprocal rank: the average of 1 / (position of the first right passage) | Every chapter |
| **Agentic retrieval** | An LLM plans several subqueries, runs them, and merges the results; in Azure, Foundry IQ knowledge bases | [Ch 8](#rag-agentic-graphrag) |
| **CRAG** | Corrective RAG: grade retrieval quality, and correct course (rewrite, search elsewhere or refuse) when it's weak | [Ch 8](#rag-agentic-graphrag) |
| **GraphRAG** | Builds an entity graph and community summaries from the corpus, to answer corpus-wide questions | [Ch 8](#rag-agentic-graphrag) |
| **Tool calling** | The model asks your code to run a named function with JSON arguments; your code runs it and returns the result | [Ch 9](#rag-tool-calling) |
| **MCP** | Model Context Protocol: an open standard for exposing tools to AI applications; spec `2026-07-28` is stateless | [Ch 9](#rag-tool-calling) |
| **Security trimming** | Filtering results to what the asking user may read, inside the search query | [Ch 10](#rag-memory-security) |
| **Semantic cache** | A cache keyed by meaning: a new question close enough to an old one gets the old answer | [Ch 11](#rag-multimodal-latency) |
| **TTFT** | Time to first token: how long the user waits before the answer starts to appear | [Ch 1](#rag-llm-internals), [Ch 11](#rag-multimodal-latency) |
| **PTU** | Provisioned throughput units: reserved model capacity, with spillover to pay-as-you-go when full | [Ch 11](#rag-multimodal-latency) |
| **Golden set** | A small, hand-checked list of questions with their correct passages and answers | Every chapter |

## A promise before you begin

This track won't tell you that RAG "grounds the model" and leave it there. It'll show you where grounding fails: the chunk that never reached the prompt, the right chunk in the wrong position, the citation the model made up, the document the user shouldn't have seen.

It won't pretend DocuMind gets everything right, either. Some fixes make things worse before they make them better, and some expensive ideas lose to cheap ones. That's what real AI engineering looks like: measure, change one thing, measure again.

The goal isn't to memorise HNSW parameters. It's to look at any LLM application and ask, for each arrow: what reaches the model, how do we know it's the right thing, who is allowed to see it, and what happens when it's wrong?

Back to week 1. An invoice added up wrong, a clause cut off at the end of a prompt, and three lines on a whiteboard. Let's start with what the model actually does with the tokens you send it.

**Next:** [Chapter 1 · How LLMs actually work](#rag-llm-internals)

## Sources

- Liu, N. F., Lin, K., Hewitt, J., Paranjape, A., Bevilacqua, M., Petroni, F. and Liang, P., "Lost in the Middle: How Language Models Use Long Contexts", arXiv 2307.03172, 2023 (arxiv.org/abs/2307.03172).
- Cormack, G. V., Clarke, C. L. A. and Büttcher, S., "Reciprocal Rank Fusion outperforms Condorcet and individual Rank Learning Methods", SIGIR 2009 (cormack.uwaterloo.ca/cormacksigir09-rrf.pdf).
- Gao, L., Ma, X., Lin, J. and Callan, J., "Precise Zero-Shot Dense Retrieval without Relevance Labels" (HyDE), arXiv 2212.10496, 2022.
- Asai, A., Wu, Z., Wang, Y., Sil, A. and Hajishirzi, H., "Self-RAG: Learning to Retrieve, Generate, and Critique through Self-Reflection", arXiv 2310.11511, 2023.
- Yan, S.-Q., Gu, J.-C., Zhu, Y. and Ling, Z.-H., "Corrective Retrieval Augmented Generation", arXiv 2401.15884, 2024.
- Edge, D., Trinh, H., Cheng, N., Bradley, J., Chao, A. and others, "From Local to Global: A Graph RAG Approach to Query-Focused Summarization", arXiv 2404.16130, 2024.
- Kusupati, A., Bhatt, G., Rege, A., Wallingford, M., Sinha, A. and others, "Matryoshka Representation Learning", arXiv 2205.13147, 2022.
- Microsoft Learn: Foundry models sold directly by Azure, and the model retirement schedule (learn.microsoft.com/azure/foundry/foundry-models/concepts/models-sold-directly-by-azure; learn.microsoft.com/azure/foundry/openai/concepts/model-retirement-schedule).
- Microsoft Learn: Azure OpenAI v1 API lifecycle and the Responses API (learn.microsoft.com/azure/foundry/openai/api-version-lifecycle; learn.microsoft.com/azure/foundry/openai/how-to/responses).
- Microsoft Learn: hybrid search ranking with RRF, semantic ranking, and agentic retrieval in Azure AI Search (learn.microsoft.com/azure/search/hybrid-search-ranking; learn.microsoft.com/azure/search/semantic-search-overview; learn.microsoft.com/azure/search/agentic-retrieval-overview).
- Microsoft Learn: document-level access control in Azure AI Search (learn.microsoft.com/azure/search/search-document-level-access-overview).
- Microsoft Learn: Document Intelligence layout model and Content Understanding overview (learn.microsoft.com/azure/ai-services/document-intelligence/prebuilt/layout; learn.microsoft.com/azure/ai-services/content-understanding/overview).
- Model Context Protocol specification, revision 2026-07-28, and its changelog (modelcontextprotocol.io/specification/2026-07-28/changelog).
- OWASP Top 10 for LLM Applications 2025 (genai.owasp.org/llm-top-10).
