---
title: RAG and LLM architecture cheat sheet
track: RAG and LLM Applications
date: 2026-12-02
summary: One page to keep open in design reviews and interviews, with token rules, the RAG vs long context vs fine-tuning decision, choosers for chunking, vector stores, indexes, query transformations and agentic patterns, RRF worked by hand, the reranker pipeline, tool-calling and security-trimming checklists, memory patterns, latency levers, current Azure model and API facts, and 34 rules of thumb.
---

## In short

This is the page DocuMind's engineers keep pinned. It doesn't teach; the chapters do. It **decides**, and every section links to the chapter that explains why.

Four things on this page settle most arguments:

1. **The pipeline numbers.** Top 50 candidates from hybrid search, fused by RRF with k = 60, reranked by a cross-encoder or the semantic ranker (scores 0–4), top 5 to the model. Change a number only after measuring recall@k.
2. **The strategy table.** RAG for knowledge that changes, needs citations or needs access control. Long context for deep reads of one document. Fine-tuning for format, tone and narrow skills, almost never for facts.
3. **The security-trimming rule.** Filter by tenant and permissions *inside* the query, never after.
4. **The rules of thumb.** Thirty-odd sentences DocuMind's design reviews now quote back at each other.

Facts were checked in early December 2026 against Microsoft Learn, the MCP specification and the papers in Sources. They change monthly, so check the current docs before you deploy. All money and savings are illustrative.

## How to use this page

| You're asking | Go to |
|---|---|
| "How many tokens will this cost, and will it fit?" | [Token rules of thumb](#rag-cheatsheet/h-token-rules-of-thumb) |
| "Should we fine-tune, use RAG, or just send everything?" | [RAG vs long context vs fine-tuning](#rag-cheatsheet/h-rag-vs-long-context-vs-fine-tuning) |
| "How big should chunks be?" | [Chunking strategies](#rag-cheatsheet/h-chunking-strategies) |
| "HNSW or DiskANN? Will 40 million vectors fit?" | [Index types and compression](#rag-cheatsheet/h-index-types-and-compression) |
| "How does hybrid search merge two lists?" | [Hybrid search and RRF, worked by hand](#rag-cheatsheet/h-hybrid-search-and-rrf-worked-by-hand) |
| "Which reranker, and where does it sit?" | [The reranker pipeline](#rag-cheatsheet/h-the-reranker-pipeline) |
| "Do we need agentic RAG or GraphRAG?" | [Agentic RAG patterns chooser](#rag-cheatsheet/h-agentic-rag-patterns-chooser) |
| "Is this tool safe to give the model?" | [Tool-calling checklist](#rag-cheatsheet/h-tool-calling-checklist) |
| "How should the bot remember the conversation?" | [Memory patterns](#rag-cheatsheet/h-memory-patterns) |
| "How do we stop users seeing documents they can't open?" | [The security-trimming pattern](#rag-cheatsheet/h-the-security-trimming-pattern) |
| "How do we get p95 under 4 seconds?" | [Latency and cost levers](#rag-cheatsheet/h-latency-and-cost-levers) |
| "Which model and API are current?" | [Current model and API facts](#rag-cheatsheet/h-current-model-and-api-facts-as-of-december-2026) |

## Token rules of thumb

A token is the unit a model reads, writes and bills. If tokens are new to you, the Playbook's [How AI actually thinks · Tokens](#azure-how-ai-thinks/h-2-tokens-the-currency-of-ai) and [Tokens and cost engineering · What a token really is](#azure-tokens-cost/h-part-1-what-a-token-really-is) are the gentle start. These are the numbers an architect works with.

| Rule | Value | Why it matters | Chapter |
|---|---|---|---|
| English text | About 4 characters, or about ¾ of a word, per token | Quick estimates: a 1,000-word page is roughly 1,300 tokens | [Ch 1](#rag-llm-internals) |
| Other languages | Often noticeably more tokens per word than English; measure with the model's tokenizer | DocuMind's German and Polish contracts cost more per page and fill the budget sooner | [Ch 1](#rag-llm-internals) |
| Context window, current flagships | About 1.05 million tokens for GPT-6.x and GPT-5.6, shared by input, output and reasoning; GPT-6.2 lists 922,000 input and 128,000 output | "Fits" isn't the same as "works": accuracy drops long before the limit | [Ch 1](#rag-llm-internals), [Ch 2](#rag-vs-long-context) |
| Context window, small models | 400,000 tokens for `gpt-5.4-mini` and `gpt-5.4-nano` (272,000 input, 128,000 output) | The router's effective window is the smallest model in its pool | [Ch 11](#rag-multimodal-latency) |
| Effective context | Lower than advertised; benchmarks such as RULER find many models degrade well before their limit | Put the evidence that matters at the start or end, and send less of it | [Ch 1](#rag-llm-internals), [Ch 3](#rag-context-engineering) |
| Reasoning tokens | Hidden, but count toward the output cap and are billed as output | A reasoning model can spend thousands of tokens on a one-line FAQ | [Ch 3](#rag-context-engineering) |
| Output cap parameter | `max_output_tokens` (Responses) or `max_completion_tokens` (Chat Completions); `max_tokens` doesn't work on reasoning models | A cap set too low returns an incomplete answer, sometimes with HTTP 200 | [Ch 1](#rag-llm-internals) |
| Prompt caching threshold | At least 1,024 tokens, with the first 1,024 identical | Put fixed instructions and tool definitions first; put the question and chunks last | [Ch 3](#rag-context-engineering) |
| Embedding input | About 8K tokens per input for `text-embedding-3`; up to 2,048 inputs per call | Chunks longer than the embedding limit get truncated or rejected | [Ch 6](#rag-embeddings-indexes) |

### The context budget for one RAG turn

Every request has a budget. Decide it on paper, count it in code, and fail loudly when something essential doesn't fit. This is DocuMind's support-bot budget after the month-2 redesign, about 8,000 tokens in total, all illustrative:

```mermaid
pie showData
  title Support bot context budget per turn, tokens, illustrative
  "System instructions, cached" : 1500
  "Tool definitions, cached" : 800
  "Conversation summary" : 600
  "Last two turns verbatim" : 900
  "Five reranked chunks with headers" : 3000
  "User question" : 100
  "Reserved for the answer" : 1100
```

The prototype sent about 10,300 input tokens per question: 40 chunks in similarity order and no reserve for the answer. The fixed part sits first so it can be cached; the parts that change sit last.

> **Watch out!** Never truncate a prompt "from the end" to make it fit. The end is where the question and the best evidence live. Drop the lowest-ranked chunks first, summarise old turns second, and if the essential evidence still doesn't fit, say so rather than answer. That's the clause 14.4 bug from [Chapter 1](#rag-llm-internals).

## RAG vs long context vs fine-tuning

Jayashree's month-1 question as a table. The options aren't exclusive: DocuMind uses RAG for knowledge and long context for deep reads of one contract.

| Dimension | RAG | Long context (send whole documents) | Fine-tuning |
|---|---|---|---|
| **What it changes** | What the model sees for this question | What the model sees: everything | How the model behaves |
| **Good for** | Large, changing corpora; answers with citations; per-user permissions | Deep analysis of one or a few documents; cross-references inside one contract | Format, tone, classification labels, narrow repeated tasks |
| **Bad for** | Questions about the whole corpus at once ("top themes across 10,000 contracts") without extra patterns | Large corpora: cost and latency grow with every token, on every request | Teaching facts: it's unreliable, unciteable and stale the day after training |
| **Cost per question** | Low: a few thousand tokens plus search | High: hundreds of thousands of tokens, softened by prompt caching for repeated prefixes | Low per call, plus training and hosting costs |
| **Freshness** | Re-index the changed document: minutes | Send the new document: immediate | Retrain: days, and a new evaluation |
| **Citations** | Natural: each chunk has an ID and a source | Possible, but harder to verify | None: the knowledge has no source |
| **Access control** | Filter retrieval by the user's permissions | Only send documents the user may read; easy for one document, hard for many | Impossible: whatever was trained in, every user can extract |
| **GDPR erasure** | Delete the document's chunks | Stop sending the document | Retrain without it |
| **DocuMind verdict** | Default for knowledge search and support | Contract deep-read mode, one contract at a time | Not for facts; maybe later for output style |

```mermaid
flowchart TB
  q1{"Does the answer depend on<br/>facts in your documents?"}
  q2{"Is it one or a few documents<br/>the user may read in full?"}
  q3{"Do you need citations, freshness<br/>or per-user access control?"}
  q4{"Is the gap behaviour:<br/>format, tone, labels?"}
  lc["Long context<br/>send the documents, cache the prefix"]
  rag["RAG<br/>retrieve, rerank, cite"]
  ft["Fine-tune<br/>after prompting fails"]
  pr["Prompting and examples<br/>no retrieval needed"]
  q1 -->|"yes"| q2
  q1 -->|"no"| q4
  q2 -->|"yes"| lc
  q2 -->|"no, a corpus"| q3
  q3 -->|"yes"| rag
  q3 -->|"no, static and small"| lc
  q4 -->|"yes"| ft
  q4 -->|"no"| pr
```

> **Interview tip:** The killer argument against "fine-tune on all 50,000 PDFs" is access control and erasure: a fine-tuned model can't forget one tenant's contract, or hide an HR policy from non-HR users. Say that first, then cost and freshness. [Chapter 2](#rag-vs-long-context) has the full decision record; the Playbook's [Do you even need RAG?](#azure-rag-patterns/h-part-13-do-you-even-need-rag-long-context-cag-and-fine-tuning) is the beginner's version.

## Chunking strategies

A chunk is the unit you retrieve. Too big and it dilutes the embedding and wastes the budget; too small and it loses the context that makes it answerable. The Playbook's [chunking step](#azure-rag-search/h-step-2-chunking-how-to-cut-the-cake) covers the basics. This is the chooser.

| Strategy | How it cuts | Use when | Avoid when |
|---|---|---|---|
| **Fixed size with overlap** | Every N tokens, with an overlap of 10–20% | A quick baseline; uniform text with no structure | Contracts, manuals, anything with headings or clauses |
| **Recursive separators** | Split on paragraphs, then sentences, then words, until under the limit | General prose; a better default than fixed size | Tables and lists, which get split mid-row |
| **Structure-aware** | Split on headings, sections and list items from layout-aware Markdown | Documents with real structure; the best general default | Scanned text with no reliable headings |
| **Clause-aware** | Split on legal numbering (12, 12.1, 12.1(a)) and keep cross-references in metadata | Contracts and regulations | Free-form text |
| **Parent-child (small-to-big)** | Index small child chunks; return their larger parent section to the model | Precise matching but answers that need surrounding context | Very short documents, where the parent is the whole document |
| **Contextual chunk headers** | Prepend the document title, section path and date to each chunk before embedding | Almost always: it's cheap and fixes "which policy is this?" | Never really; just keep headers short |
| **Contextual retrieval** | An LLM writes 50–100 tokens explaining where the chunk sits, prepended before embedding and BM25 | Ambiguous chunks ("the Supplier shall…") in long documents | Huge corpora on a tight ingestion budget, without prompt caching |
| **Late chunking** | Embed the whole document with a long-context embedding model, then pool token vectors per chunk | Chunks that depend on document-wide context | Embedding models without long input; documents longer than the model's window |
| **Page or image level** | One chunk per page image, for visual retrieval | Diagrams, forms, slides, scanned pages | Text-heavy pages where text extraction works |

Starting points, all to be tuned on your golden set:

| Setting | Illustrative starting point | What moves it |
|---|---|---|
| Child chunk size | A few hundred tokens | Smaller for FAQs and error codes; larger for narrative policy text |
| Parent section size | A few thousand tokens | The model's budget and how many parents you send |
| Overlap | 10–20% for fixed or recursive splits; none for structure-aware splits | Overlap patches arbitrary cuts; structure-aware cuts don't need it |
| Metadata on every chunk | Tenant, document ID, version, effective dates, language, section path, ACL groups, embedding model | Every filter you'll ever need must exist at index time |
| AI Search Document Layout skill | `chunkingProperties` in text mode: `maximumLength` 300–50,000 characters, overlap under half the maximum | Shape only — check the current docs before relying on it |

```mermaid
flowchart LR
  doc["Contract PDF<br/>44 pages"]
  layout["Layout to Markdown<br/>headings and clauses"]
  parent["Parent sections<br/>clause 12 with all sub-clauses"]
  child["Child chunks<br/>12.1, 12.2, 12.3"]
  hdr["Contextual header<br/>title, version, clause path"]
  idx["Index<br/>children with parent ID"]
  ask["Query matches child 12.2"]
  send["Model receives parent 12<br/>including the exception in 12.3"]
  doc --> layout --> parent --> child --> hdr --> idx
  idx --> ask --> send
```

> **Aha!** Anthropic's Contextual Retrieval results (September 2024) show why chunk context matters. On a top-20 retrieval-failure metric with a 5.7% baseline, contextual embeddings cut failures by 35% (to 3.7%), adding contextual BM25 cut them by 49% (to 2.9%), and adding a reranker cut them by 67% (to 1.9%). Context, hybrid and reranking stack. [Chapter 5](#rag-chunking) shows how DocuMind generated the context cheaply with prompt caching.

## Vector stores on Azure

The Playbook's [vector store tour](#azure-semantic-search/h-8-vector-stores-on-azure-which-home-for-your-vectors) explains what each is. This is the architect's comparison, as of December 2026.

| Store | Index types | Max dimensions | Hybrid and reranking | Security trimming | Best for | Watch out for |
|---|---|---|---|---|---|---|
| **Foundry IQ (Azure AI Search)** | HNSW (the only ANN algorithm) and exhaustive KNN | 4,096 per vector field | Native BM25 plus vector with RRF; semantic ranker; agentic retrieval | Filters on ACL fields; native document-level ACLs GA in REST `2026-10-01` | Dedicated search over documents; most RAG workloads | Vector index quota per partition; semantic ranker throttling per search unit |
| **Azure Cosmos DB for NoSQL** | `flat` (exact), `quantizedFlat`, `diskANN` | 505 for `flat`; 4,096 for `quantizedFlat` and `diskANN` | Full-text plus vector via `ORDER BY RANK RRF(...)`; no built-in reranker | Your own filters, often on the partition key | Vectors next to operational data: chat memory, user profiles, product records | `quantizedFlat` and `diskANN` need at least 1,000 vectors; vector policies can't be edited in place; not with shared throughput |
| **Azure Database for PostgreSQL** with pgvector | HNSW and IVFFlat; `pg_diskann` (GA) adds DiskANN | 2,000 for `vector` in HNSW; `halfvec` and product quantization go higher (check the docs) | Full-text via `tsvector`; fusion is your SQL; no built-in reranker | Row-level security or your own `WHERE` clauses | Teams already on PostgreSQL; relational filters and joins with vectors | Filtered queries need iterative scans (pgvector 0.8.0 and later); memory sizing; pooling |
| **Azure SQL Database** | DiskANN vector index (GA in Azure SQL Database) | 1,998 float32 or 3,996 float16 in the `VECTOR` type | Full-text plus vectors in T-SQL; no built-in reranker | Row-level security | SQL Server shops; vectors beside transactional data | Index needs at least 100 vectors; older index versions must be recreated; check feature status per deployment type |
| **Azure Managed Redis** | Vector search via the search module | Check the docs | No built-in reranker | Key design | Semantic cache, small hot sets, session memory | Not on the Flash Optimized tier |

```mermaid
quadrantChart
  title Where to keep DocuMind's vectors, illustrative
  x-axis Basic retrieval features --> Rich retrieval features
  y-axis Separate from app data --> Next to app data
  quadrant-1 Rich and close to data
  quadrant-2 Close to data, basic search
  quadrant-3 Cache and hot sets
  quadrant-4 Dedicated search service
  AI Search contracts-v2: [0.9, 0.2]
  AI Search support-kb: [0.85, 0.25]
  Cosmos DB chat memory: [0.45, 0.85]
  PostgreSQL pgvector: [0.5, 0.75]
  Azure SQL DiskANN: [0.4, 0.7]
  Managed Redis cache: [0.2, 0.35]
```

> 🔗 **Deep dive:** If you choose Cosmos DB or PostgreSQL, the modelling and scaling rules still apply. See [Databases · Hierarchical partition keys](#db-cosmos-partitioning/h-hierarchical-partition-keys) and [Databases · Index types: the right tool for the question](#db-postgres-scale/h-index-types-the-right-tool-for-the-question).

## Index types and compression

How the vectors are searched matters more than where they're stored.

| Index | How it works, in one line | Recall | Memory | Where on Azure |
|---|---|---|---|---|
| **Exhaustive KNN / flat** | Compare the query with every vector | Exact | All vectors | AI Search `exhaustiveKnn` (or `"exhaustive": true` per query); Cosmos `flat`; pgvector with no index |
| **HNSW** | A layered graph: start at the top, hop towards the query, descend | High, tunable | Graph plus vectors, held in memory | AI Search, pgvector, Azure Managed Redis |
| **IVFFlat** | Cluster vectors into lists; search only the nearest lists | Good, depends on probes | Lower than HNSW | pgvector |
| **DiskANN** | A graph designed to live mostly on SSD with compressed vectors in memory | High | Low memory per vector | Cosmos `diskANN`, Azure SQL, `pg_diskann` |
| **quantizedFlat** | Exact scan over compressed vectors | High | Compressed | Cosmos DB, up to about 50,000 vectors in scope |

HNSW parameters in Azure AI Search, at the time of writing:

| Parameter | Default | Range | Turn it up when | Cost of turning it up |
|---|---|---|---|---|
| `m` (links per node) | 4 | 4–10 | Recall is low on a large, dense index | More memory, slower builds |
| `efConstruction` | 400 | 100–1,000 | Build quality is poor | Slower indexing |
| `efSearch` | 500 | 100–1,000 | Query recall is low | Slower queries |
| Metric | `cosine` for Azure OpenAI embeddings | `cosine`, `dotProduct`, `euclidean`, `hamming` | Match the metric the model was trained for | Wrong metric silently ranks badly |

Compression options, all available with rescoring:

| Option | What it does | Typical reduction | Notes |
|---|---|---|---|
| **MRL truncation** | Keep only the first N dimensions of a Matryoshka-trained embedding | 3,072 → 1,024 is a 3× cut | `text-embedding-3` models support it via `dimensions` at embedding time or `truncationDimension` in AI Search |
| **Scalar quantization** | float32 → int8 per dimension | About 4× | The safe default for large indexes |
| **Binary quantization** | 1 bit per dimension | Up to 28× in AI Search | Works best above 1,024 dimensions with zero-centred embeddings; always rescore |
| **Rescoring** | Search compressed vectors, then re-rank the top `k × oversampling` with full precision | Recovers most lost recall | AI Search default oversampling is 4; needs HNSW; `discardOriginals` only with binary |
| **`Edm.Half` and `stored: false`** | float16 storage; don't keep a retrievable copy of the vector | Halves storage; removes a copy | You can't return the vector in results if it isn't stored |

### Sizing 40 million chunks

The raw vector maths, before any graph overhead. HNSW's graph adds memory on top, so treat these as lower bounds.

| Dimensions | float32 | float16 | int8 (scalar) | 1-bit (binary) |
|---|---|---|---|---|
| 3,072 (full `text-embedding-3-large`) | 491.5 GB | 245.8 GB | 122.9 GB | 15.4 GB |
| 1,536 | 245.8 GB | 122.9 GB | 61.4 GB | 7.7 GB |
| **1,024 (DocuMind, via MRL)** | **163.8 GB** | **81.9 GB** | **41.0 GB** | **5.1 GB** |

Formula: chunks × dimensions × bytes per dimension. 40,000,000 × 1,024 × 4 bytes = 163.84 billion bytes. At the time of writing, AI Search's vector index quota for newer services in most regions is 35 GB per S1 partition, 150 GB per S2 and 300 GB per S3, and lower on older services. That's why the prototype's settings couldn't survive month 5, and why DocuMind runs 1,024 dimensions with scalar quantization and rescoring. [Chapter 6](#rag-embeddings-indexes) walks through the decision.

> **Watch out!** Never mix vectors from two embedding models, or two `dimensions` settings, in one field: their similarities are meaningless. Record the model on every chunk, re-embed into a new index, and cut over. The Playbook's [Changing models](#azure-embeddings/h-9-changing-models-re-embedding-without-downtime) shows the beginner's version.

## Query transformations

Users don't type the way documents are written. A transformation rewrites the question before search. Most cost an LLM call, so use one only when the golden set says it helps.

| Transformation | What it does | Helps when | Hurts when |
|---|---|---|---|
| **Conversational rewrite** | Turns "and what about the X300?" into a standalone question using chat history | Every multi-turn chat; it's not optional | Never, if the rewrite is logged and checked |
| **Normalisation and expansion** | Expands acronyms and synonyms from a glossary; normalises codes like `ERR 9042 B` to `ERR-9042B` | Domain jargon, product codes, legal abbreviations | The glossary is stale |
| **Multi-query** | Generates several phrasings and searches each, then fuses with RRF | Vague questions; vocabulary mismatch | Precise questions, where variants add noise |
| **HyDE** | Writes a hypothetical answer and embeds that instead of the question | Short questions against long, formal documents | Exact codes and names, which a made-up answer gets wrong; questions the model knows nothing about |
| **Decomposition** | Splits a multi-part question into subquestions and retrieves for each | Multi-hop and comparison questions | Single-fact questions |
| **Routing** | Classifies the question to an index, a tool, or "no retrieval needed" | Several indexes or tools; chit-chat mixed with questions | A single small index |
| **AI Search query rewrite** | The semantic ranker generates up to 10 query variants | Quick wins without your own LLM call | It's preview: check status before production |
| **Agentic retrieval planning** | Foundry IQ plans subqueries from history, runs them in parallel and merges | Complex questions across several sources | Simple FAQs, where it's slower and costlier than one hybrid query |

```mermaid
flowchart LR
  q["User question<br/>plus chat history"]
  rw["Conversational rewrite<br/>standalone question"]
  norm["Normalise codes<br/>expand acronyms"]
  route{"What kind of question?"}
  faq["Single hybrid query<br/>support-kb"]
  multi["Decompose into subqueries<br/>agentic retrieval"]
  agg["Aggregate over many docs<br/>SQL or summary graph"]
  none["No retrieval<br/>greeting or follow-up"]
  q --> rw --> norm --> route
  route -->|"lookup"| faq
  route -->|"multi-hop or compare"| multi
  route -->|"corpus-wide"| agg
  route -->|"chit-chat"| none
```

> **Watch out!** HyDE made DocuMind's error-code questions *worse*: asked about `ERR-9042B`, the model drafted a paragraph about a different error, and its embedding found the wrong article. HyDE helps vague questions and hurts exact ones, which is why [Chapter 7](#rag-hybrid-rerank) keeps a BM25 leg on the original text.

## Hybrid search and RRF, worked by hand

Vectors find meaning; BM25 finds exact words. Hybrid search runs both and fuses them. Azure AI Search, Cosmos DB and many libraries fuse with **reciprocal rank fusion (RRF)**: each result list contributes `1 / (k + rank)` for each document, and the sums give the fused order. Azure AI Search uses k = 60, the constant from Cormack, Clarke and Büttcher's 2009 paper.

RRF ignores the raw scores. That's its strength: BM25 scores and cosine similarities live on different scales, and RRF only needs the ranks.

**The query:** "`ERR-9042B` sync fails after 4.2 update", against `support-kb`, the month-6 query from [Chapter 7](#rag-hybrid-rerank).

| Document | What it is | BM25 rank | Vector rank | BM25 term: 1/(60 + rank) | Vector term: 1/(60 + rank) | RRF score | Fused rank |
|---|---|---|---|---|---|---|---|
| KB-0420 | Sync fails after an update, general | 4 | 1 | 1/64 = 0.01563 | 1/61 = 0.01639 | **0.03202** | 1 |
| KB-1186 | `ERR-9042A`, a licence error | 2 | 6 | 1/62 = 0.01613 | 1/66 = 0.01515 | **0.03128** | 2 |
| KB-5120 | Update rollback | 5 | 4 | 1/65 = 0.01538 | 1/64 = 0.01563 | **0.03101** | 3 |
| KB-1187 | `ERR-9042B`: clear the token cache, don't reinstall | 1 | 9 | 1/61 = 0.01639 | 1/69 = 0.01449 | **0.03089** | 4 |
| KB-2210 | Offline mode sync | — | 2 | 0 | 1/62 = 0.01613 | **0.01613** | 5 |
| KB-3301 | List of error codes | 3 | — | 1/63 = 0.01587 | 0 | **0.01587** | 6 |
| KB-0777 | Sync troubleshooting | — | 3 | 0 | 1/63 = 0.01587 | **0.01587** | 7 |

What to notice:

1. **Agreement wins.** A document that ranks well in only one list (KB-2210, KB-3301, KB-0777) can't catch one that ranks well in both.
2. **The scores are tiny.** One list contributes at most 1/61 ≈ 0.0164, so two lists give at most about 0.0328. Don't compare RRF scores with cosine similarities, or threshold on them.
3. **RRF lifted the exact answer, but not to first.** KB-1187 was 9th in the vector list, and the vector-only prototype sent only the top 5 to the model: the month-6 crisis. Fusion moves it to 4th, inside the top-50 candidate window, still behind three "fairly good on both lists" articles. RRF measures consensus, not relevance; the **reranker** fixes the order (the semantic ranker scored KB-1187 3.61 and put it first).
4. **Weights tilt it.** A per-vector-query `weight` (default 1.0) multiplies that list's terms. Tune it on the golden set.

```mermaid
flowchart LR
  q["Query<br/>ERR-9042B sync fails after 4.2 update"]
  bm["BM25 leg<br/>exact terms, top results"]
  vec["Vector leg<br/>HNSW, k nearest"]
  rrf["RRF, k equals 60<br/>sum of 1 over k plus rank"]
  top["Top 50 fused"]
  sem["Semantic ranker<br/>scores 0 to 4"]
  out["Top 5 to the model"]
  q --> bm --> rrf
  q --> vec --> rrf
  rrf --> top --> sem --> out
```

In Azure AI Search, RRF runs whenever more than one query runs (text plus vector, or several vector fields), and the semantic ranker runs after it. A cosine vector's `@search.score` is 1 / (1 + cosine distance), from 0.333 to 1.00, not the raw cosine. `debug` returns the subscores.

> **Mini-challenge:** A third query leg is added: a second vector field for document titles, on which KB-1187 ranks 1st and KB-0420 ranks 6th. What are the two documents' new RRF scores, and which is first?

<details><summary>Answer</summary>

Add each document's term from the third list. KB-1187 gains 1/61 = 0.01639, so its score is 0.03089 + 0.01639 = **0.04728**. KB-0420 gains 1/66 = 0.01515, so its score is 0.03202 + 0.01515 = **0.04717**. KB-1187 is now first, by 0.00011. With three lists the theoretical maximum is about 3 × 0.0164 = 0.049, which is why hybrid scores grow with the number of fused queries.

</details>

## The reranker pipeline

First-stage retrieval is a wide, cheap net. Reranking is a careful second look at the catch. A bi-encoder (the embedding model) encodes the query and each passage separately, so it's fast but approximate. A cross-encoder reads the query and passage *together*, so it's slow but much more accurate. That's why it only sees the top few dozen.

```mermaid
sequenceDiagram
  autonumber
  participant O as Orchestrator
  participant S as Azure AI Search
  participant R as Semantic ranker
  participant M as Chat model
  O->>S: Hybrid query, tenant and ACL filter, top 50
  S->>S: BM25 leg and vector leg in parallel
  S->>S: Fuse with RRF, k equals 60
  S->>R: Top 50 fused results
  R->>R: Read query and passage together
  R-->>S: rerankerScore 0 to 4 per result
  S-->>O: Results with captions and scores
  O->>O: Drop results below the score floor
  O->>O: Expand children to parents, order best first and last
  O->>M: Top 5 with chunk IDs and headers
  M-->>O: Answer citing chunk IDs
```

| Reranker | What it is | Strengths | Limits | Status, December 2026 |
|---|---|---|---|---|
| **Azure AI Search semantic ranker** | Built-in L2 reranker, multilingual, adapted from Bing | No extra service; captions and answers; `rerankerScore` from 0 to 4 | Top 50 only; text only; about 2,000 tokens per document summarised; per-unit concurrency limits | GA, premium feature with a free monthly allowance |
| **Cohere Rerank v4.0** (`-pro`, `-fast`) | Cross-encoder sold by Azure in Foundry | 14 languages; works with any store | Another network hop and bill; you pass the candidates | GA; v5 in preview |
| **Self-hosted cross-encoder** | An open model on your own compute | Full control; can fine-tune on your domain | You run, scale and patch it | Your responsibility |
| **LLM as reranker** | Ask a chat model to score or order candidates | Can follow nuanced criteria | Slowest and costliest; scores drift | Use sparingly, for small candidate sets |

Semantic ranker scores, read as a scale:

| `rerankerScore` | Meaning, per Microsoft Learn |
|---|---|
| 4 | Highly relevant; answers the question completely |
| 3 | Relevant, but lacks some detail |
| 2 | Somewhat relevant; answers part of it |
| 1 | Related, but answers only a small part |
| 0 | Irrelevant |

> **Watch out!** Microsoft notes that `rerankerScore` distributions can shift with model and infrastructure updates. Set your floor from the golden set, re-check it after updates, and don't build logic on the second decimal place. If nothing passes the floor, the right answer is "I couldn't find that", not a guess. The Playbook's [Reranking: the expert second opinion](#azure-semantic-search/h-4-reranking-the-expert-second-opinion) is the beginner's introduction.

## Agentic RAG patterns chooser

Most questions need one good retrieval. Some need a plan. Pick the cheapest pattern that answers the question class, and route between them. The Playbook's [Agentic RAG](#azure-rag-patterns/h-part-5-rag-that-thinks-agentic-rag) and [GraphRAG](#azure-rag-patterns/h-part-7-rag-that-sees-the-whole-forest-graphrag) sections introduce them.

| Pattern | What it does | Use for | Latency and cost, relative | Failure mode |
|---|---|---|---|---|
| **Single-shot hybrid plus rerank** | One query, one fused list, one rerank | Lookups and most FAQs | Baseline | Misses multi-hop questions |
| **Agentic retrieval (Foundry IQ knowledge base)** | An LLM plans subqueries from history, runs them in parallel across knowledge sources, reranks and merges | Multi-part and cross-source questions | Medium to high; effort `minimal`, `low` or `medium` | Over-planning simple questions; set the effort and a runtime cap |
| **Corrective RAG (CRAG)** | Grades retrieved passages; if weak, rewrites, searches elsewhere or refuses | High-stakes answers where a wrong answer is worse than none | Medium: a grading call | A lenient grader lets weak evidence through |
| **Self-RAG** | A model trained to decide when to retrieve and to critique its own output | Research setting; the idea, not the model, is usually what's adopted | Model-dependent | Needs a specially trained model; most teams approximate it with a grader |
| **Multi-hop agent loop** | Retrieve, read, decide the next query, repeat | Chains: "who signed the contract that replaced the one in dispute?" | High; must be budgeted | Loops; 15-second answers |
| **GraphRAG** | Builds an entity graph and community summaries; global, local, DRIFT and basic search | Corpus-wide themes; "what connects these entities?" | Very high indexing cost; moderate query cost | Indexing bill; stale graphs after updates |
| **RAPTOR** | A tree of recursive summaries over chunks | Questions at mixed levels of detail | High indexing cost | Summaries drift from sources |
| **Filter, then map-reduce** | Metadata filter to the relevant set, summarise each, then combine | "Top 5 themes across 10,000 contracts" when metadata can narrow the set | High but predictable, and batchable | Needs good metadata |
| **Text-to-SQL or a tool** | Query structured data instead of text | Counts, sums, dates, totals | Low | Dangerous queries without guardrails ([checklist](#rag-cheatsheet/h-tool-calling-checklist)) |

Foundry IQ agentic retrieval, at the time of writing: up to 10 knowledge sources per knowledge base on most tiers; `minimal` effort skips LLM planning, while `low` and `medium` plan and pick up to 3 or 5 sources by default; `maxRuntimeInSeconds` 10–600; also exposed as the `knowledge_base_retrieve` MCP tool.

Corrective RAG as a state machine, the way DocuMind's contract bot runs it:

```mermaid
stateDiagram-v2
  [*] --> Retrieve
  Retrieve --> Grade
  Grade --> Generate: evidence strong
  Grade --> Rewrite: evidence ambiguous
  Grade --> Refuse: evidence weak after retry
  Rewrite --> Retrieve: one retry only
  Generate --> CheckCitations
  CheckCitations --> Answer: every citation retrieved
  CheckCitations --> Refuse: unknown citation
  Answer --> [*]
  Refuse --> [*]
```

> **Aha!** Sushma's "top 5 themes across 10,000 contracts" isn't a retrieval question: no top-k list represents 10,000 documents. It needs a pre-computed structure (GraphRAG community summaries, or per-contract summaries) or a batch map-reduce job. [Chapter 8](#rag-agentic-graphrag) prices both.

## Tool-calling checklist

Tools let the model ask your code to do something: look up an order, run a query, create a ticket. The Playbook's [tool-calling round trip](#azure-api-calls/h-part-7-the-tool-calling-round-trip) shows the mechanics. This is the production checklist. Tick every line before a tool ships.

**The API**

- [ ] Use the **Responses API** for tools. Several current reasoning models reject `tools` on Chat Completions, or accept them only with reasoning off.
- [ ] Set `strict: true` on every function definition.
- [ ] Follow the strict-schema rules: every field in `required` (use `["type","null"]` for optional ones), `additionalProperties: false` on every object, no root `anyOf`, at most 100 properties and 5 levels of nesting.
- [ ] Don't rely on `minLength`, `pattern`, `minimum` and similar keywords: strict mode doesn't enforce them. Validate in code.
- [ ] If you need structured outputs as well, set `parallel_tool_calls: false`; the two aren't supported together.

**The tool**

- [ ] **Read-only by default.** A tool that writes, sends, pays or deletes needs a human approval step and an idempotency key.
- [ ] **Least privilege.** Each tool runs with its own identity and the narrowest role: a read-only database role for text-to-SQL, never the application's owner login.
- [ ] **Text-to-SQL guardrails:** a read-only replica or role, an allow-list of views, a parser that rejects anything but `SELECT`, a row limit, a timeout, and tenant filters added by code, not by the model.
- [ ] **Tenant and user context come from the token, not the arguments.** The model must never be able to choose `tenantId`.
- [ ] **Timeouts and errors** return as readable tool results, not exceptions that kill the turn. Return only the fields the model needs.

**The loop**

- [ ] **Budgets:** a maximum number of iterations, a token ceiling per turn and a wall-clock deadline.
- [ ] **Repeat detection:** the same tool with the same arguments twice in a row ends the loop.
- [ ] **Parallel calls:** handle partial failure. Return each call's result or error by its call ID; never drop one silently.
- [ ] **Tool results are untrusted input.** They can carry injected instructions. Delimit them, and scan high-risk sources with Prompt Shields document detection.

**MCP**

- [ ] Target the current spec, `2026-07-28`: stateless, no `initialize` handshake, servers implement `server/discover`.
- [ ] Use stdio locally or Streamable HTTP remotely. HTTP+SSE is deprecated, as are Roots, Sampling and Dynamic Client Registration.
- [ ] Remote servers use OAuth 2.1: publish RFC 9728 protected-resource metadata; clients send the RFC 8707 `resource` parameter with PKCE; validate `iss` per RFC 9207; validate the token audience and never pass tokens through.
- [ ] In APIM, remember MCP support covers **tools only**, not resources or prompts.
- [ ] In Foundry Agent Service, an empty `allowed_tools` list means *all* tools, not none. List them explicitly, and set `require_approval` to `always` for anything that writes.

```mermaid
stateDiagram-v2
  [*] --> Plan
  Plan --> CallTools: model requests tools
  Plan --> Respond: model answers
  CallTools --> CheckBudget
  CheckBudget --> Plan: within budget and no repeat
  CheckBudget --> NeedsApproval: write tool requested
  CheckBudget --> Stop: budget spent or repeat detected
  NeedsApproval --> CallTools: human approves
  NeedsApproval --> Respond: human declines
  Stop --> Respond: explain what was tried
  Respond --> [*]
```

> 🔗 **Deep dive:** Tool governance is a security topic first. See [Security Ch 8 · LLM06 Excessive Agency](#sec-owasp-llm/h-llm06-excessive-agency) and [Agentic SDLC Ch 11 · MCP-specific risks](#agentic-security/h-mcp-specific-risks). [Chapter 9](#rag-tool-calling) builds DocuMind's tools against this checklist.

## Memory patterns

An LLM is stateless. "Memory" is whatever your application chooses to send back each turn. DocuMind's bot forgot after six turns because the prototype kept `history[-12:]`, the last 12 messages (about six turns), in the API's process memory, so a conversation also vanished whenever scale-out sent the next turn to a different replica.

| Pattern | What it keeps | Good for | Cost per turn | Watch out for |
|---|---|---|---|---|
| **Full buffer** | Every message | Short chats | Grows linearly, then hits the budget | The silent-truncation bug in a new place |
| **Sliding window** | Last N turns | Simple bots | Flat | Forgets anything older than N, abruptly |
| **Running summary** | A summary of older turns, plus the last few verbatim | Long support conversations | Flat, plus a periodic summarisation call | Summaries lose exact values; keep IDs and numbers verbatim |
| **Server-side state** | Responses API `previous_response_id`, with compaction | Fewer bytes over the wire; simpler code | Input tokens still count for the whole chain | Stored responses are kept for 30 days by default: a GDPR question |
| **Retrieval memory** | Past turns embedded and searched like documents | Very long histories; "what did we decide last month?" | A search per turn | Retrieved old turns can contradict new facts |
| **Profile or entity memory** | Extracted facts: the user's product, plan, preferred language | Personalisation across sessions | Small | Needs consent, review and a delete path |
| **Task state** | The structured state of a workflow (step, slots filled) | Agents and forms | Small | Belongs in your database, not in the prompt history |

```mermaid
flowchart LR
  turn["New user turn"]
  sess["Azure Managed Redis<br/>session window"]
  sum["Running summary<br/>older turns"]
  prof["Azure Cosmos DB<br/>profile facts per user"]
  rw["Rewrite question<br/>as standalone"]
  ret["Retrieve documents<br/>with ACL filter"]
  build["Build prompt<br/>summary, recent turns, chunks"]
  llm["Chat model"]
  upd["Update summary<br/>and store the turn"]
  turn --> rw
  sess --> rw
  sum --> build
  prof --> build
  rw --> ret --> build --> llm --> upd
  upd --> sess
```

Store conversations partitioned by tenant and user ([Databases · Hierarchical partition keys](#db-cosmos-partitioning/h-hierarchical-partition-keys)), keep the chunk IDs each answer cited rather than the text, and give every memory store an erasure path: a GDPR request reaches conversations, summaries, profile facts, caches and stored responses, not just the index.

## The security-trimming pattern

**The rule:** filter by tenant and permissions *inside* the search query. Never retrieve first and filter afterwards.

DocuMind learned this in month 9. The query filtered by tenant, but permissions were checked in code after retrieval. A regional manager at Tenant A belonged to 230 Entra groups, so the token carried no `groups` claim (overage); the Graph fallback timed out at 09:00, and the trimming code failed open. A restricted HR plan reached the answer, and a later citation check hid its source. Three users saw restricted HR content over nine days.

```mermaid
sequenceDiagram
  autonumber
  participant U as User in Tenant A
  participant E as Microsoft Entra ID
  participant A as Chat API
  participant S as srch-documind-prod
  U->>E: Sign in
  E-->>U: Token with user ID and tenant ID
  U->>A: Question with bearer token
  A->>A: Validate token, take tenant from the token claim
  A->>E: Resolve the user's group IDs if overage
  A->>S: Hybrid query with tenant filter and user token header
  S->>S: Apply tenant filter and document ACLs inside the query
  S-->>A: Top 50 already trimmed, then reranked
  A-->>U: Answer from permitted chunks only
```

The two ways to do it in Azure AI Search:

| | Classic security filters | Native document-level access control |
|---|---|---|
| **Status** | GA, works with any API version | GA in REST `2026-10-01` for ADLS Gen2 ACLs and RBAC, Blob RBAC, SharePoint ACLs and push ACLs; Purview sensitivity labels and OneLake permissions still preview |
| **How permissions get in** | Your ingestion writes group and user IDs into a filterable string collection on every chunk | Indexers read ACLs from the source, or you push them; fields carry `userIds`, `groupIds` or `rbacScope` annotations |
| **How the query is trimmed** | Your app builds an OData filter such as `group_ids/any(g: search.in(g, '...'))` from the user's groups | The app sends the user's delegated Entra token in `x-ms-query-source-authorization`; Search evaluates permissions |
| **Groups** | You resolve the user's groups, including overage | Search resolves them from the token (SharePoint has limits on sites and very large groups) |
| **Freshness** | As fresh as your ingestion | Indexed snapshots; ADLS ACLs refresh roughly daily or on resync; no instant revocation |
| **Chunked indexes** | You copy ACL fields to every chunk | Index projections must project ACL fields onto every chunk |

Tenancy models, side by side:

| Model | Isolation | Cost and limits | Use when |
|---|---|---|---|
| **Shared index, tenant filter** | Logical: one bug in the filter leaks across tenants | Cheapest; one index to manage | Many small tenants with similar schemas |
| **Index per tenant** | Stronger: a query can only touch its own index | Index count limits per service tier (for example 50 on S1, 200 on S2 and S3, at the time of writing) | Fewer, larger tenants, or tenants with custom fields |
| **Service per tenant** | Strongest: separate keys, networks and regions | Highest cost and operational effort | Regulated tenants, data-residency contracts, customer-managed keys |

Security-trimming checklist:

- [ ] Tenant ID comes from the validated token, never from the request body or the model.
- [ ] Every chunk carries tenant and ACL fields at index time. A chunk without them is excluded by default, not included.
- [ ] Filters run in the search query, before ranking. The reranker, the cache and the logs only ever see permitted results.
- [ ] The semantic cache is partitioned by tenant (APIM `vary-by`), and by permission scope when users in one tenant see different documents.
- [ ] Permission filtering doesn't change BM25 statistics, so scores are computed across documents the user can't see. That's fine for ranking, but never show raw scores as "confidence".

> 🔗 **Deep dive:** Vector stores as an attack surface are [Security Ch 8 · LLM08 Vector and Embedding Weaknesses](#sec-owasp-llm/h-llm08-vector-and-embedding-weaknesses), and resolving users' groups is [Security Ch 3 · Group overage and token bloat](#sec-entra-authz/h-group-overage-and-token-bloat). The Playbook's beginner version is [Step 9: access control](#azure-rag-search/h-step-9-access-control-the-leak-you-must-never-ship). [Chapter 10](#rag-memory-security) builds the full pattern.

## Latency and cost levers

In month 10, DocuMind's p95 was 15 seconds and the bill was £54,000. Here's where the 15 seconds went on a typical support question, before the fixes, as traced in [Chapter 11](#rag-multimodal-latency), all illustrative:

```mermaid
pie showData
  title Where a 15-second p95 went, milliseconds, illustrative
  "Output generation, decoding tokens" : 3500
  "Second retrieval hop from the agentic planner" : 3100
  "Waiting in retries and queues" : 2600
  "Query rewrite LLM call" : 1800
  "Prefill and time to first token" : 1700
  "Hybrid search and semantic ranker" : 1400
  "Permission lookup" : 400
  "Query embedding" : 300
  "Prompt assembly" : 200
```

After the fixes, p95 is about 3 seconds end to end, with p95 time to first token about 1.1 seconds (illustrative).

The levers, with **illustrative** effects. Measure each change on its own.

| Lever | What to do | Latency effect, illustrative | Cost effect, illustrative |
|---|---|---|---|
| **Send fewer tokens** | Top 5 reranked chunks instead of 40; summarised memory | Large cut to time to first token | Input tokens down by most of their volume |
| **Prompt caching** | Fixed instructions and tools first, at least 1,024 tokens, unchanged between requests | Faster first token on cache hits | Cached input billed at a discount |
| **Route by difficulty** | Small model for FAQs; flagship for analysis; or the model router | Small models answer faster | Most traffic moves to cheaper models |
| **Lower reasoning effort** | `none` or `low` for lookups, where the model allows it | Fewer hidden tokens before the answer | Fewer output tokens billed |
| **Cap and shape output** | Concise format, `max_output_tokens`, bullet answers | Generation time scales with length | Fewer output tokens |
| **Stream with heartbeats** | Server-sent events, early flush, keep-alive comments | Perceived latency drops to time to first token | None |
| **Semantic cache** | APIM `llm-semantic-cache-lookup` with Azure Managed Redis, partitioned per tenant | Cache hits skip the model entirely | Each hit saves a model call |
| **Skip planning for simple questions** | Route lookups to one hybrid query; use agentic retrieval only for multi-hop | Removes the planning calls | Removes planning tokens |
| **Smooth the 09:00 peak** | APIM token limits per tenant, priority lanes, backoff with jitter, `Retry-After` honoured | Fewer retry storms | Fewer wasted calls |
| **Provisioned throughput with spillover** | PTU for the baseline, spillover to Standard on 429 | Predictable latency at the baseline | Cheaper at steady high volume |

```mermaid
quadrantChart
  title DocuMind's latency and cost levers, illustrative
  x-axis Low effort --> High effort
  y-axis Small saving --> Large saving
  quadrant-1 Plan these
  quadrant-2 Do these first
  quadrant-3 Nice to have
  quadrant-4 Question these
  Fewer chunks: [0.2, 0.9]
  Prompt caching: [0.25, 0.7]
  Model routing: [0.55, 0.85]
  Lower reasoning effort: [0.15, 0.55]
  Semantic cache: [0.5, 0.5]
  Streaming heartbeats: [0.2, 0.3]
  PTU with spillover: [0.75, 0.6]
  Skip planning: [0.4, 0.65]
  Hedged model calls: [0.6, 0.2]
```

APIM facts that matter at 09:00, at the time of writing:

| Feature | Behaviour |
|---|---|
| Backend pools | Up to 30 backends; round-robin, weighted or priority; lower priorities get traffic only when higher ones trip their circuit breakers |
| Circuit breaker | Trips on status codes such as 429; `acceptRetryAfter` honours the backend's `Retry-After`; returns 503 while tripped; not on the Consumption tier |
| `llm-token-limit` | `tokens-per-minute` breach returns 429; `token-quota` breach returns 403; counters are per gateway; streaming always estimates tokens |
| `llm-semantic-cache-lookup` | `score-threshold` from 0.0 to 1.0, lower is stricter; start around 0.05; above 0.2 risks mismatched answers; use `vary-by` per tenant |
| PTU spillover | Overflow goes to a Standard deployment of the same model and version; triggered by 429, some 400s for long context, and 500 or 503 |

> **Watch out!** A semantic cache that ignores language or tenant serves the wrong answer fast. Partition by tenant and permission scope, key on language, and expire entries when the source changes. Caching theory is in [System Design · Cache stampede](#sd-caching/h-6-failure-mode-1-the-cache-stampede-thundering-herd); backoff is in [System Design · Retries done right](#sd-resilience/h-retries-done-right-backoff-jitter-and-budgets).

## Current model and API facts, as of December 2026

Checked against Microsoft Learn and the official specs in early December 2026. These change monthly: check before you deploy.

| Area | Fact | Date or version |
|---|---|---|
| **Flagship chat and reasoning models** | GPT-6.x (`gpt-6.2-astra`, `gpt-6.2-sol`) and GPT-5.6 (`sol`, `terra`, `luna`); about 1.05M-token context | GPT-6.2 released 2026-11-17; GPT-5.6 2026-07-09 |
| **Deprecated models** | GPT-4o and GPT-4.1 are deprecated or legacy, with retirements scheduled into 2027 | Per the retirement schedule |
| **o-series** | o1, o3, o3-mini, o3-pro, o4-mini and o3-deep-research retired; replacements are `gpt-5.6-sol` or `gpt-5.6-terra` | Retired 2026-11-19 |
| **API surface** | The v1 API: `/openai/v1/`, the plain `OpenAI()` client, no `api-version` | Opt-in since August 2025 |
| **Recommended API** | Responses API for Azure OpenAI models; Chat Completions still supported for cross-model compatibility | Current |
| **Retired** | Assistants API (use Foundry Agent Service) and Azure OpenAI "On Your Data" (use Foundry IQ) | On Your Data retired 2026-10-14 |
| **Deprecated SDK** | `azure-ai-inference`; use the OpenAI SDK on `/openai/v1` | Exact retirement date varies by page: check the docs |
| **Tools on reasoning models** | Some GPT-6.x models reject `tools` on Chat Completions; others accept them only with `reasoning_effort: none`. Use Responses for agents. | Current |
| **Reasoning effort** | `none`, `minimal`, `low`, `medium`, `high`, `xhigh`, `max`, depending on the model; `max` only on GPT-6 and GPT-5.6 via Responses | Current |
| **Prompt caching** | 1,024-token minimum; `cached_tokens` in usage; from GPT-5.6, explicit breakpoints, `cache_write_tokens`, TTL of 30 minutes (default) or 12 hours | Cache-write charges for 12-hour writes from 2026-11-01 |
| **Model router** | Version `2025-11-18` GA; balanced, quality and cost modes; Auto and per-request controls in preview | GA retires 2027-05-20 |
| **Embeddings** | `text-embedding-3-large` (3,072 dims) and `-small` (1,536), with `dimensions` shortening; no in-place upgrade between models | Retire 2028-02-09 |
| **Cohere on Azure** | `embed-v-4-0` GA (256–1,536 dims); Embed v5 preview; Rerank v4.0 `-pro` and `-fast` GA, v5 preview | Embed v4 retires 2027-06-01; Rerank v4.0 2027-09-14 |
| **Azure AI Search** | Now "Foundry IQ (Azure AI Search)"; GA REST `2026-10-01`; latest preview `2026-11-01-preview` | Current |
| **Search features** | RRF with k = 60; semantic ranker on top 50, scores 0–4; HNSW defaults m = 4, efConstruction = 400, efSearch = 500; scalar and binary quantization with rescoring | Current |
| **Agentic retrieval** | Knowledge bases and knowledge sources GA in REST `2026-10-01` | GA 2026-10-01 |
| **Document-level ACLs** | Native ACLs GA via `x-ms-query-source-authorization`; Purview labels preview | GA 2026-10-01 |
| **Parsing** | Document Intelligence layout v4.0 (`2024-11-30`) still supported; Content Understanding GA (API `2025-11-01`) | Current |
| **Cosmos DB** | `flat` up to 505 dimensions; `quantizedFlat` and `diskANN` up to 4,096; full-text and hybrid RRF GA | Hybrid GA May 2025 |
| **Frameworks** | Microsoft Agent Framework 1.0 GA, successor to Semantic Kernel (maintenance mode) and AutoGen; LangChain and LangGraph 1.0; GraphRAG 3.3.0 | Agent Framework GA 2026-04-03; LangGraph 1.0 October 2025 |
| **MCP** | Spec `2026-07-28`: stateless, `server/discover`; HTTP+SSE, Roots, Sampling and DCR deprecated; OAuth 2.1 with RFC 9728, 8707 and 9207; under the Linux Foundation's Agentic AI Foundation | Current |
| **APIM and MCP** | Exposes MCP tools only, not resources or prompts | Current |

```mermaid
timeline
  title The changes this page depends on
  2025 : v1 API opt-in in August : LangChain and LangGraph 1.0 in October : Model router GA version in November
  Early 2026 : Agent Framework 1.0 GA in April : GraphRAG 3.0 in January
  Mid 2026 : GPT-5.6 in July : MCP spec 2026-07-28
  Autumn 2026 : GPT-6 from September : Search REST 2026-10-01 GA with agentic retrieval and ACLs : On Your Data retired in October
  November 2026 : o-series retired : GPT-6.2 released
```

> **Watch out!** Model names and parameter rules change monthly. The Azure AI Playbook's [Choosing and customising models](#azure-models) and [Calling the model](#azure-api-calls) pages were brought in line with this table in December 2026, but Microsoft Learn is always the final word before you deploy.

## Rules of thumb

**Strategy and context**

1. Retrieval is the product. If the right passage doesn't reach the model, nothing downstream can save the answer.
2. Measure recall@k on a golden set of 50–200 real questions before you tune a prompt, and after every change.
3. RAG for knowledge, long context for one document read deeply, fine-tuning for behaviour. Never fine-tune to add facts.
4. A model that can't forget can't honour an erasure request or an access rule. That ends most fine-tuning debates.
5. Count tokens before you send. Drop the lowest-ranked chunks first; never truncate from the end.
6. Put the best evidence first and last. The middle of a long prompt is where answers get lost.
7. Fixed content first, variable content last: it's both the caching rule and the lost-in-the-middle rule.
8. The model reads; code decides. Sums, dates, versions, permissions and validation happen in code.

**Ingestion and chunking**

9. Garbage in, confident garbage out. Fix parsing before chunking, and chunking before embeddings.
10. Use layout-aware parsing for anything with tables, columns or scans. Plain text extraction flattens the meaning.
11. Cut on structure, not character counts. A clause belongs with its sub-clauses and its exceptions.
12. Index small, send big: child chunks for matching, parent sections for answering.
13. Every chunk carries tenant, ACLs, version, effective dates, language, section path and embedding model. Filters you forget at index time don't exist at query time.

**Embeddings and indexes**

14. Never mix embedding models or dimension settings in one vector field. Re-embed into a new index and cut over.
15. Size the index before you choose the tier: chunks × dimensions × bytes, plus graph overhead.
16. Truncate with MRL and quantize to int8 before you buy more partitions; always rescore.

**Retrieval and reranking**

17. Hybrid by default. Vectors miss exact codes, SKUs, names and clause numbers; BM25 doesn't.
18. RRF measures agreement, not relevance. Let a reranker fix the order.
19. Retrieve wide, rerank narrow: about 50 candidates in, about 5 out.
20. Set the reranker floor from data, and refuse when nothing clears it.
21. HyDE helps vague questions and hurts exact ones. Keep a keyword leg on the original text.
22. Route before you plan. Most questions need one retrieval, not an agent.
23. Aggregation isn't retrieval. "Across all 10,000 contracts" needs a pre-built structure or a batch job.

**Answers, tools and memory**

24. No citation, no answer. Check that every cited ID was actually retrieved.
25. Use strict structured outputs for anything code will parse, and validate what the schema can't.
26. Tools are read-only until a human says otherwise. Writes need approval and an idempotency key.
27. The model never chooses the tenant. Identity comes from the token.
28. Every loop has a budget: iterations, tokens and seconds.
29. Memory is a design choice, not a buffer. Summarise old turns, keep numbers verbatim, and give every store a delete path.

**Security and production**

30. Trim inside the query. A post-filter is a leak waiting for a second code path.
31. Test revocation, not just access: how long until a removed user stops seeing the document?
32. Time to first token is the latency users feel; total tokens is the cost you pay. Optimise both, separately.
33. Treat 429s as a capacity signal: honour `Retry-After`, back off with jitter, and shape traffic per tenant at the gateway.
34. Model names, API versions and limits change monthly. Write them down with a date, and check before you ship.

## Sources

- Liu, N. F. and others, "Lost in the Middle: How Language Models Use Long Contexts", arXiv 2307.03172, 2023.
- Hsieh, C.-P. and others (NVIDIA), "RULER: What's the Real Context Size of Your Long-Context Language Models?", arXiv 2404.06654, 2024.
- Cormack, G. V., Clarke, C. L. A. and Büttcher, S., "Reciprocal Rank Fusion outperforms Condorcet and individual Rank Learning Methods", SIGIR 2009.
- Gao, L., Ma, X., Lin, J. and Callan, J., "Precise Zero-Shot Dense Retrieval without Relevance Labels" (HyDE), arXiv 2212.10496, 2022.
- Asai, A. and others, "Self-RAG: Learning to Retrieve, Generate, and Critique through Self-Reflection", arXiv 2310.11511, 2023.
- Yan, S.-Q., Gu, J.-C., Zhu, Y. and Ling, Z.-H., "Corrective Retrieval Augmented Generation", arXiv 2401.15884, 2024.
- Edge, D. and others, "From Local to Global: A Graph RAG Approach to Query-Focused Summarization", arXiv 2404.16130, 2024; GraphRAG documentation (microsoft.github.io/graphrag).
- Sarthi, P. and others, "RAPTOR: Recursive Abstractive Processing for Tree-Organized Retrieval", arXiv 2401.18059, 2024.
- Günther, M. and others (Jina AI), "Late Chunking: Contextual Chunk Embeddings Using Long-Context Embedding Models", arXiv 2409.04701, 2024.
- Kusupati, A. and others, "Matryoshka Representation Learning", arXiv 2205.13147, 2022.
- Anthropic, "Introducing Contextual Retrieval", 19 September 2024 (anthropic.com/news/contextual-retrieval): top-20 retrieval failure reductions of 35%, 49% and 67%.
- Microsoft Learn (learn.microsoft.com): Foundry models, retirement schedule, reasoning, prompt caching, structured outputs, v1 API and Responses API; Azure AI Search vector search, quantization, hybrid and semantic ranking, agentic retrieval, document-level access and limits; Cosmos DB, Azure SQL and PostgreSQL vector search; Azure Managed Redis; API Management AI gateway policies and MCP support; Azure OpenAI spillover.
- Model Context Protocol specification 2026-07-28, changelog and authorization (modelcontextprotocol.io).
- OWASP Top 10 for LLM Applications 2025 (genai.owasp.org/llm-top-10).
