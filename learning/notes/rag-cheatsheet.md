---
title: RAG and LLM architecture cheat sheet
track: RAG and LLM Applications
date: 2026-12-02
summary: One page to keep open in design reviews and interviews, with token rules, the RAG vs long context vs fine-tuning decision, choosers for chunking, vector stores, indexes, query transformations and agentic patterns, RRF worked by hand, the reranker pipeline, tool-calling and security-trimming checklists, memory patterns, latency levers, current Azure model and API facts, and 34 rules of thumb.
---

A design review, ten people, one slide. Somebody asks: "How many chunks?" It gets quiet, and everybody looks at you. Keep this page open, and you find the number, the reason and the right chapter before anybody coughs.

## Learning objectives

After reading this page, you'll be able to:

- Estimate tokens and check that a request will fit.
- Choose between RAG, long context and fine-tuning.
- Pick chunking, storage, index and search options.
- Check tools, memory, permissions, delay and cost.

## In short

This is the page DocuMind's engineers keep open all the time. It does not teach; the chapters do. This page **helps you decide**. Every section links to the chapter that explains why.

Four things on this page settle most arguments:

1. **The pipeline numbers.** (A pipeline is a set of steps in order.) Take the top 50 candidates from hybrid search (word search plus meaning search). Merge the lists with RRF (reciprocal rank fusion) with k = 60. Rerank (sort again) with a cross-encoder or the semantic ranker (scores 0–4). Send the top 5 to the model. Change a number only after you measure recall@k (how often the right passage is in the top k).
2. **The strategy table.** Use RAG (find text first, then answer) for knowledge that changes, needs citations or needs access control. Use long context (a very large prompt) for close reading of one document. Use fine-tuning (extra training) for format, tone and narrow skills, almost never for facts.
3. **The security-trimming rule.** (Security trimming means keeping only what the user may read.) Filter by tenant (customer company) and permissions *inside* the query, never after it.
4. **The rules of thumb.** More than thirty short sentences that DocuMind's design reviews now repeat.

The facts were checked in early December 2026 against Microsoft Learn, the MCP specification and the papers in Sources. They change every month, so check the current docs before you deploy. All money and savings are illustrative.

## How to use this page

Start with your question in the first column. Then jump to the section it points to.

> [!TIP]
> Don't learn from this page first. If a row is new to you, read the linked chapter and come back.

| Your question | Go to |
|---|---|
| "How many tokens will this cost, and will it fit?" | [Token rules of thumb](#rag-cheatsheet/h-token-rules-of-thumb) |
| "Should we fine-tune, use RAG, or just send everything?" | [RAG vs long context vs fine-tuning](#rag-cheatsheet/h-rag-vs-long-context-vs-fine-tuning) |
| "How big should chunks be?" | [Chunking strategies](#rag-cheatsheet/h-chunking-strategies) |
| "HNSW or DiskANN? Will 40 million vectors fit?" | [Index types and compression](#rag-cheatsheet/h-index-types-and-compression) |
| "How does hybrid search join two lists?" | [Hybrid search and RRF, worked by hand](#rag-cheatsheet/h-hybrid-search-and-rrf-worked-by-hand) |
| "Which reranker, and where does it go?" | [The reranker pipeline](#rag-cheatsheet/h-the-reranker-pipeline) |
| "Do we need agentic RAG or GraphRAG?" | [Agentic RAG patterns chooser](#rag-cheatsheet/h-agentic-rag-patterns-chooser) |
| "Is it safe to give the model this tool?" | [Tool-calling checklist](#rag-cheatsheet/h-tool-calling-checklist) |
| "How should the bot remember the chat?" | [Memory patterns](#rag-cheatsheet/h-memory-patterns) |
| "How do we stop users seeing documents they cannot open?" | [The security-trimming pattern](#rag-cheatsheet/h-the-security-trimming-pattern) |
| "How do we get p95 (95 of 100 answers) under 4 seconds?" | [Latency and cost levers](#rag-cheatsheet/h-latency-and-cost-levers) |
| "Which model and API are current?" | [Current model and API facts](#rag-cheatsheet/h-current-model-and-api-facts-as-of-december-2026) |

## Token rules of thumb

A token is the small unit a model reads, writes and charges for. If tokens are new to you, start with the Playbook's [How AI actually thinks · Tokens](#azure-how-ai-thinks/h-2-tokens-the-currency-of-ai) and [Tokens and cost engineering · What a token really is](#azure-tokens-cost/h-part-1-what-a-token-really-is). The numbers below are the ones an architect works with. For example, take a contract of 44 pages with 500 words on each page. That's 22,000 words, so about 29,000 tokens.

| Rule | Value | Why it matters | Chapter |
|---|---|---|---|
| English text | One token is about 4 characters, or about ¾ of a word | For quick estimates: a 1,000-word page is roughly 1,300 tokens | [Ch 1](#rag-llm-internals) |
| Other languages | Often many more tokens per word than English. Measure with the model's tokenizer (the tool that splits text into tokens). | DocuMind's German and Polish contracts cost more per page and fill the budget sooner | [Ch 1](#rag-llm-internals) |
| Context window (most text in one request), current top models | About 1.05 million tokens for GPT-6.x and GPT-5.6. Input, output and reasoning share it. GPT-6.2 lists 922,000 input and 128,000 output. | Text that "fits" does not always "work": accuracy drops long before the limit | [Ch 1](#rag-llm-internals), [Ch 2](#rag-vs-long-context) |
| Context window, small models | 400,000 tokens for `gpt-5.4-mini` and `gpt-5.4-nano` (272,000 input, 128,000 output) | For a router (picks a model per request), the real window is that of the smallest model in its group | [Ch 11](#rag-multimodal-latency) |
| Effective context (what works well in practice) | Lower than advertised. Benchmarks (standard tests) such as RULER find that many models get worse well before their limit. | Put the important evidence at the start or end, and send less of it | [Ch 1](#rag-llm-internals), [Ch 3](#rag-context-engineering) |
| Reasoning tokens (the model's thinking) | Hidden, but they count toward the output limit and you pay for them as output | A reasoning model can use thousands of tokens on a one-line FAQ | [Ch 3](#rag-context-engineering) |
| Output limit setting | `max_output_tokens` (Responses) or `max_completion_tokens` (Chat Completions). `max_tokens` does not work on reasoning models. | If the limit is too low, the answer is incomplete, sometimes with HTTP 200 (success) | [Ch 1](#rag-llm-internals) |
| Prompt caching threshold (smallest size the service reuses) | At least 1,024 tokens, and the first 1,024 must be identical | Put fixed instructions and tool definitions first. Put the question and chunks last. | [Ch 3](#rag-context-engineering) |
| Embedding input | About 8K tokens per input for `text-embedding-3`. Up to 2,048 inputs per call. | A chunk longer than the embedding limit is cut or rejected | [Ch 6](#rag-embeddings-indexes) |

### The context budget for one RAG turn

Every request has a token budget (limit). Decide it on paper and count it in code. If something important does not fit, stop with a clear error. This is DocuMind's support bot budget after the month 2 redesign. The total is about 8,000 tokens, all illustrative:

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

The prototype sent about 10,300 input tokens per question: 40 chunks in order of similarity, with no space kept for the answer. Now the fixed part comes first, so it can be cached (saved and reused). The parts that change come last.

> **Watch out!** Never cut a prompt "from the end" to make it fit. The end holds the question and the best evidence. First remove the lowest-ranked chunks. Then summarise old turns. If the important evidence still does not fit, say so instead of answering. This is the clause 14.4 bug from [Chapter 1](#rag-llm-internals).

## RAG vs long context vs fine-tuning

Sunita asked it in month 1: why don't we train a model on everything? Read the last row first. You can use more than one option. For example, "What does our travel policy say about trains?" goes to RAG. "Which clauses in this one contract depend on each other?" goes to long context.

| Dimension | RAG | Long context (send whole documents) | Fine-tuning |
|---|---|---|---|
| **What it changes** | What the model sees for this question | What the model sees: everything | How the model behaves |
| **Good for** | Large sets of documents that change. Answers with citations. Permissions per user. | Deep study of one or a few documents. Links between parts of one contract. | Format, tone, sorting labels, narrow tasks that repeat |
| **Bad for** | Questions about all documents at once ("top themes across 10,000 contracts"), unless you add other patterns | Large sets of documents: cost and latency (delay) grow with every token, on every request | Teaching facts: it is not reliable, has no citation, and is out of date the day after training |
| **Cost per question** | Low: a few thousand tokens plus search | High: hundreds of thousands of tokens. Prompt caching lowers this when the start of the prompt repeats. | Low per call, plus costs for training and hosting |
| **Freshness** | Index the changed document again: minutes | Send the new document: immediate | Train again: days, and a new evaluation (test of quality) |
| **Citations** | Natural: each chunk has an ID and a source | Possible, but harder to check | None: the knowledge has no source |
| **Access control** | Filter the search by the user's permissions | Send only documents the user may read. Easy for one document, hard for many. | Impossible: every user can get out anything that was trained in |
| **GDPR erasure** (deleting data on request) | Delete the document's chunks | Stop sending the document | Train again without it |
| **DocuMind verdict** | The default for knowledge search and support | A mode for close reading, one contract at a time | Not for facts. Maybe later for output style. |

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

> **Interview tip:** How do you argue against "fine-tune on all 50,000 PDFs"? Start with access control and erasure. A fine-tuned model cannot forget one tenant's contract. It cannot hide an HR policy from users outside HR. Then talk about cost and freshness. [Chapter 2](#rag-vs-long-context) has the full decision record. The Playbook's [Do you even need RAG?](#azure-rag-patterns/h-part-13-do-you-even-need-rag-long-context-cag-and-fine-tuning) is the beginner's version.

## Chunking strategies

A chunk is the piece of text that search returns. A chunk that is too big gives a blurred embedding (the numbers that stand for its meaning) and wastes the budget. A chunk that is too small loses the context needed to answer. The Playbook's [chunking step](#azure-rag-search/h-step-2-chunking-how-to-cut-the-cake) covers the basics. Read the last column first, because it says what breaks. For example, cut a price table in the middle of a row, and the model gets a price without its product.

| Strategy | How it cuts | Use when | Avoid when |
|---|---|---|---|
| **Fixed size with overlap** | Every N tokens, repeating 10–20% of the last chunk | You need a quick first version. The text is all alike, with no structure. | Contracts, manuals, anything with headings or clauses |
| **Recursive separators** | Splits on paragraphs, then sentences, then words, until each piece is small enough | General text. Better than fixed size as a default. | Tables and lists, which get cut in the middle of a row |
| **Structure-aware** | Splits on headings, sections and list items, using Markdown that keeps the page layout | Documents with real structure. The best general default. | Scanned text with no reliable headings |
| **Clause-aware** | Splits on legal numbering (12, 12.1, 12.1(a)) and saves cross-references as metadata (data about the chunk) | Contracts and regulations | Free text |
| **Parent-child (small-to-big)** | Indexes small child chunks. Returns their larger parent section to the model. | You need exact matching, but answers need the text around it | Very short documents, where the parent is the whole document |
| **Contextual chunk headers** | Adds the document title, section path and date to the start of each chunk before embedding | Almost always. It is cheap and answers "which policy is this?" | Never really. Just keep headers short. |
| **Contextual retrieval** | An LLM writes 50–100 tokens that say where the chunk sits. They are added before embedding and BM25 (keyword search). | Unclear chunks ("the Supplier shall…") in long documents | Very large document sets with a small loading budget and no prompt caching |
| **Late chunking** | Embeds the whole document with a model that takes long input, then combines the token vectors for each chunk | Chunks that depend on the context of the whole document | Embedding models that cannot take long input. Documents longer than the model's window. |
| **Page or image level** | One chunk per page image, for visual search | Diagrams, forms, slides, scanned pages | Pages that are mostly text, where text reading works |

So how many tokens? These are starting values. Tune all of them on your golden set (checked test questions):

| Setting | Illustrative starting point | What moves it |
|---|---|---|
| Child chunk size | A few hundred tokens | Smaller for FAQs and error codes. Larger for policy text written as a story. |
| Parent section size | A few thousand tokens | The model's budget and how many parents you send |
| Overlap | 10–20% for fixed or recursive splits. None for structure-aware splits. | Overlap repairs cuts made in random places. Structure-aware cuts do not need it. |
| Metadata on every chunk | Tenant, document ID, version, effective dates, language, section path, ACL groups (who may read), embedding model | Every filter you will ever need must exist when you index |
| AI Search Document Layout skill | `chunkingProperties` in text mode: `maximumLength` 300–50,000 characters, overlap under half the maximum | This shows the shape only. Check the current docs before you rely on it. |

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

> **Aha!** Anthropic's Contextual Retrieval results (September 2024) show why context for a chunk matters. They measured how often the right text was missing from the top 20. The starting value was 5.7%.
>
> - Contextual embeddings cut failures by 35% (to 3.7%).
> - Adding contextual BM25 cut them by 49% (to 2.9%).
> - Adding a reranker cut them by 67% (to 1.9%).
>
> Context, hybrid search and reranking each add to the gain. [Chapter 5](#rag-chunking) shows how DocuMind created the context cheaply with prompt caching.

## Vector stores on Azure

The Playbook's [vector store tour](#azure-semantic-search/h-8-vector-stores-on-azure-which-home-for-your-vectors) explains each one. (A vector store holds embeddings and searches them.) No store wins every column, so start with the last two. For example, DocuMind keeps its contract chunks in Azure AI Search, but the chat memory in Cosmos DB, next to the user's data. As of December 2026:

| Store | Index types | Max dimensions | Hybrid and reranking | Security trimming | Best for | Watch out for |
|---|---|---|---|---|---|---|
| **Foundry IQ (Azure AI Search)** | HNSW (the only ANN, or fast near-match, algorithm) and exhaustive KNN (checks every vector) | 4,096 per vector field | Built-in BM25 plus vector with RRF. Semantic ranker. Agentic retrieval (the model plans the searches). | Filters on ACL fields. Built-in document-level ACLs are GA (fully released) in REST `2026-10-01`. | Search made only for documents. Most RAG workloads. | A limit on vector index size per partition. The semantic ranker slows requests per search unit. |
| **Azure Cosmos DB for NoSQL** | `flat` (exact), `quantizedFlat`, `diskANN` | 505 for `flat`. 4,096 for `quantizedFlat` and `diskANN`. | Full-text plus vector through `ORDER BY RANK RRF(...)`. No built-in reranker. | Your own filters, often on the partition key | Vectors stored next to app data: chat memory, user profiles, product records | `quantizedFlat` and `diskANN` need at least 1,000 vectors. You cannot edit vector policies later. They do not work with shared throughput. |
| **Azure Database for PostgreSQL** with pgvector | HNSW and IVFFlat. `pg_diskann` (GA) adds DiskANN. | 2,000 for `vector` in HNSW. `halfvec` and product quantization go higher (check the docs). | Full-text through `tsvector`. You write the merge in SQL. No built-in reranker. | Row-level security or your own `WHERE` clauses | Teams that already use PostgreSQL. Database filters and joins together with vectors. | Filtered queries need iterative scans (searching again until enough match; pgvector 0.8.0 and later). Memory sizing. Connection pooling. |
| **Azure SQL Database** | DiskANN vector index (GA in Azure SQL Database) | 1,998 float32 or 3,996 float16 in the `VECTOR` type | Full-text plus vectors in T-SQL. No built-in reranker. | Row-level security | Teams that use SQL Server. Vectors next to transaction data. | The index needs at least 100 vectors. You must rebuild older index versions. Check the feature status for your deployment type. |
| **Azure Managed Redis** | Vector search through the search module | Check the docs | No built-in reranker | Design of the keys | Semantic cache (reusing answers to similar questions), small busy data sets, session memory | Not on the Flash Optimized tier |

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

> 🔗 **Deep dive:** If you choose Cosmos DB or PostgreSQL, the usual rules for data design and scaling still apply. See [Databases · Hierarchical partition keys](#db-cosmos-partitioning/h-hierarchical-partition-keys) and [Databases · Index types: the right tool for the question](#db-postgres-scale/h-index-types-the-right-tool-for-the-question).

## Index types and compression

How you search the vectors matters more than where you keep them. (Recall here means how many of the true nearest matches the search finds. For example, it finds 9 of the 10 nearest chunks: recall is 90%.)

| Index | How it works, in one line | Recall | Memory | Where on Azure |
|---|---|---|---|---|
| **Exhaustive KNN / flat** | Compares the query with every vector | Exact | All vectors | AI Search `exhaustiveKnn` (or `"exhaustive": true` per query); Cosmos `flat`; pgvector with no index |
| **HNSW** | A graph in layers: start at the top, jump towards the query, then go down | High, can be tuned | Graph plus vectors, kept in memory | AI Search, pgvector, Azure Managed Redis |
| **IVFFlat** | Groups vectors into lists. Searches only the nearest lists. | Good, depends on probes (number of lists searched) | Lower than HNSW | pgvector |
| **DiskANN** | A graph built to live mostly on SSD (disk), with compressed vectors in memory | High | Little memory per vector | Cosmos `diskANN`, Azure SQL, `pg_diskann` |
| **quantizedFlat** | Looks at every vector, but compressed, so a little less than exact | High | Compressed | Cosmos DB, up to about 50,000 vectors in scope |

HNSW parameters in Azure AI Search, at the time of writing:

| Parameter | Default | Range | Turn it up when | Cost of turning it up |
|---|---|---|---|---|
| `m` (links per node) | 4 | 4–10 | Recall is low on a large, dense index | More memory, slower index builds |
| `efConstruction` | 400 | 100–1,000 | The quality of the built index is poor | Slower indexing |
| `efSearch` | 500 | 100–1,000 | Queries have low recall | Slower queries |
| Metric (how to compare vectors) | `cosine` for Azure OpenAI embeddings | `cosine`, `dotProduct`, `euclidean`, `hamming` | Use the metric the model was trained for | A wrong metric ranks badly, with no error |

Compression (making vectors smaller) options. All of them work with rescoring (checking the top results again with full detail):

| Option | What it does | Typical reduction | Notes |
|---|---|---|---|
| **MRL truncation** | Keeps only the first N dimensions (numbers) of a Matryoshka-trained embedding | 3,072 → 1,024 is a 3× cut | `text-embedding-3` models support it through `dimensions` when you embed, or `truncationDimension` in AI Search |
| **Scalar quantization** | Stores each dimension as int8 instead of float32 | About 4× | The safe default for large indexes |
| **Binary quantization** | 1 bit per dimension | Up to 28× in AI Search | Works best above 1,024 dimensions with embeddings centred on zero. Always rescore. |
| **Rescoring** | Searches the compressed vectors, then ranks the top `k × oversampling` again at full precision | Gets back most of the lost recall | AI Search default oversampling is 4. Needs HNSW. Use `discardOriginals` only with binary. |
| **`Edm.Half` and `stored: false`** | float16 storage, and no stored copy of the vector to return | Halves storage and removes a copy | If the vector is not stored, you cannot return it in results |

### Sizing 40 million chunks

This is the maths for the raw vectors only. The HNSW graph uses extra memory, so the real size is bigger than these numbers.

| Dimensions | float32 | float16 | int8 (scalar) | 1-bit (binary) |
|---|---|---|---|---|
| 3,072 (full `text-embedding-3-large`) | 491.5 GB | 245.8 GB | 122.9 GB | 15.4 GB |
| 1,536 | 245.8 GB | 122.9 GB | 61.4 GB | 7.7 GB |
| **1,024 (DocuMind, via MRL)** | **163.8 GB** | **81.9 GB** | **41.0 GB** | **5.1 GB** |

The formula is: chunks × dimensions × bytes per dimension.

- 40,000,000 × 1,024 × 4 bytes = 163.84 billion bytes.

At the time of writing, AI Search gives newer services in most regions a vector index quota (limit) per partition. It is 35 GB on S1, 150 GB on S2 and 300 GB on S3. Older services get less.

So the prototype's settings could not work after month 5. That is why DocuMind uses 1,024 dimensions with scalar quantization and rescoring. [Chapter 6](#rag-embeddings-indexes) explains the decision.

> **Watch out!** Never put vectors from two embedding models, or two `dimensions` settings, in one field. Comparing them means nothing. Save the model name on every chunk. Build a new index with new embeddings, then switch to it. The Playbook's [Changing models](#azure-embeddings/h-9-changing-models-re-embedding-without-downtime) shows the beginner's version.

## Query transformations

Users do not type the way documents are written. A query transformation changes the question before the search. For example, "and the second one?" is clear in a chat, but a search can't do anything with it. Most of them cost one LLM call. Use one only when the golden set shows that it helps.

| Transformation | What it does | Helps when | Hurts when |
|---|---|---|---|
| **Conversational rewrite** | Uses the chat history to turn "and what about the X300?" into a full question | Every chat with more than one turn. You must have it. | Never, if you log and check the rewrite |
| **Normalisation and expansion** | Writes out short forms and synonyms from a glossary. Fixes codes, such as `ERR 9042 B` to `ERR-9042B`. | Special business words, product codes, legal short forms | The glossary is out of date |
| **Multi-query** | Writes the question in several ways, searches each, then merges with RRF | Unclear questions, or users and documents use different words | Exact questions, where extra versions add noise |
| **HyDE** | Writes a pretend answer and embeds that instead of the question | Short questions against long, formal documents | Exact codes and names, which a made-up answer gets wrong. Questions the model knows nothing about. |
| **Decomposition** | Splits a question with several parts into smaller questions, and searches for each | Multi-hop (needs several steps) and comparison questions | Questions about one fact |
| **Routing** | Decides if the question needs an index, a tool, or no search at all | Several indexes or tools. Small talk mixed with questions. | One small index |
| **AI Search query rewrite** | The semantic ranker writes up to 10 versions of the query | Quick gains without your own LLM call | It is in preview: check its status before production |
| **Agentic retrieval planning** | Foundry IQ plans smaller queries from the history, runs them at the same time and merges them | Hard questions across several sources | Simple FAQs, where it is slower and costs more than one hybrid query |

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

> **Watch out!** HyDE made DocuMind's error code questions *worse*. A user asked about `ERR-9042B`. The model wrote a draft about a different error, and the search found the wrong article. HyDE helps unclear questions and harms exact ones. So [Chapter 7](#rag-hybrid-rerank) also runs a BM25 keyword search on the original text.

## Hybrid search and RRF, worked by hand

Vector search finds meaning. BM25 finds exact words. Hybrid search runs both and merges the results. Azure AI Search, Cosmos DB and many libraries merge with **reciprocal rank fusion (RRF)**:

- Each result list gives each document `1 / (k + rank)`. Rank is its position in the list.
- You add these values for each document.
- The sums give the new order.

Azure AI Search uses k = 60. This number comes from the 2009 paper by Cormack, Clarke and Büttcher.

RRF ignores the raw scores. This is its strength. BM25 scores and cosine similarities (vector closeness scores) use different scales. RRF only needs the positions.

**The query:** "`ERR-9042B` sync fails after 4.2 update", on the `support-kb` index. This is the month 6 query from [Chapter 7](#rag-hybrid-rerank).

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

1. **Agreement wins.** A document that ranks well in only one list (KB-2210, KB-3301, KB-0777) cannot beat one that ranks well in both.
2. **The scores are tiny.** One list gives at most 1/61 ≈ 0.0164. So two lists give at most about 0.0328. Do not compare RRF scores with cosine similarities, and do not use a minimum value on them.
3. **RRF moved the exact answer up, but not to first.** KB-1187 was 9th in the vector list. The old prototype used vector search only and sent only the top 5 to the model. That caused the month 6 crisis. Merging moves it to 4th, so it is inside the top 50 candidates. Three articles that are "quite good on both lists" are still above it. RRF measures agreement, not relevance. The **reranker** fixes the order: the semantic ranker gave KB-1187 a score of 3.61 and put it first.
4. **Weights change it.** You can give each vector query a `weight` (default 1.0). It multiplies that list's values. Tune it on the golden set.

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

In Azure AI Search, RRF runs whenever more than one query runs (text plus vector, or several vector fields). The semantic ranker runs after it. For a cosine vector, `@search.score` is 1 / (1 + cosine distance), from 0.333 to 1.00. It is not the raw cosine. `debug` returns the separate scores.

> **Mini-challenge:** You add a third search: a second vector field for document titles. There, KB-1187 ranks 1st and KB-0420 ranks 6th. What are the new RRF scores of the two documents, and which is first?

<details><summary>Answer</summary>

Add each document's value from the third list.

- KB-1187 gets 1/61 = 0.01639 more. Its score is 0.03089 + 0.01639 = **0.04728**.
- KB-0420 gets 1/66 = 0.01515 more. Its score is 0.03202 + 0.01515 = **0.04717**.

KB-1187 is now first, by 0.00011. With three lists the highest possible score is about 3 × 0.0164 = 0.049. So hybrid scores get bigger when you merge more queries.

</details>

## The reranker pipeline

The first search is wide and cheap. Reranking is a careful second look at the results. A bi-encoder (the embedding model) turns the query and each passage into numbers separately.

It is fast but not exact. A cross-encoder reads the query and passage *together*. It is slow but much more accurate. So it only reads the top few dozen.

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

Your store decides a part of this for you. For example, Azure AI Search has its ranker built in. If your vectors are in PostgreSQL, you need one of the other three.

| Reranker | What it is | Strengths | Limits | Status, December 2026 |
|---|---|---|---|---|
| **Azure AI Search semantic ranker** | A built-in second-stage (L2) reranker, for many languages, based on Bing's | No extra service. Captions (key lines) and answers. `rerankerScore` from 0 to 4. | Top 50 only. Text only. Summarises about 2,000 tokens per document. Limits on parallel requests per unit. | GA, a premium feature with a free monthly amount |
| **Cohere Rerank v4.0** (`-pro`, `-fast`) | A cross-encoder sold by Azure in Foundry | 14 languages. Works with any store. | One more network call and bill. You send it the candidates. | GA. v5 is GA too. |
| **Self-hosted cross-encoder** | An open model on your own servers | Full control. You can fine-tune it on your own subject. | You must run it, scale it and update it | Your responsibility |
| **LLM as reranker** | You ask a chat model to score or sort the candidates | Can follow detailed rules | The slowest and most expensive. Scores change over time. | Use rarely, for small sets of candidates |

What the semantic ranker scores mean:

| `rerankerScore` | Meaning, per Microsoft Learn |
|---|---|
| 4 | Very relevant. Answers the question completely. |
| 3 | Relevant, but some detail is missing |
| 2 | Partly relevant. Answers part of it. |
| 1 | Related, but answers only a small part |
| 0 | Not relevant |

> **Watch out!** Microsoft says that the spread of `rerankerScore` values can change when the model or the servers are updated. Set your minimum score from the golden set. Check it again after updates. Do not build logic on the second decimal place. If no result passes the minimum, answer "I couldn't find that". Do not guess. The Playbook's [Reranking: the expert second opinion](#azure-semantic-search/h-4-reranking-the-expert-second-opinion) is the beginner's introduction.

## Agentic RAG patterns chooser

Most questions need one good search. Some need a plan. For example, "What does `ERR-9042B` mean?" needs one search. "Who signed the contract that replaced the old one?" needs two, one after the other. Choose the cheapest pattern that answers that type of question, and send each question to the right pattern. The Playbook's [Agentic RAG](#azure-rag-patterns/h-part-5-rag-that-thinks-agentic-rag) and [GraphRAG](#azure-rag-patterns/h-part-7-rag-that-sees-the-whole-forest-graphrag) sections introduce them.

| Pattern | What it does | Use for | Latency and cost, relative | Failure mode |
|---|---|---|---|---|
| **Single-shot hybrid plus rerank** | One query, one merged list, one rerank | Looking up a fact, and most FAQs | The base level | Misses multi-hop questions |
| **Agentic retrieval (Foundry IQ knowledge base)** | An LLM plans smaller queries from the history, runs them at the same time on knowledge sources, reranks and merges | Questions with several parts or sources | Medium to high. Effort is `minimal`, `low` or `medium`. | Plans too much for simple questions. Set the effort and a time limit. |
| **Corrective RAG (CRAG)** | Scores the found passages. If they are weak, it rewrites the query, searches elsewhere or refuses. | Important answers, where a wrong answer is worse than none | Medium: one scoring call | A scorer that is too easy lets weak evidence pass |
| **Self-RAG** | A model trained to decide when to search and to check its own output | Research. Teams usually copy the idea, not the model. | Depends on the model | Needs a specially trained model. Most teams copy it with a scorer. |
| **Multi-hop agent loop** | Search, read, choose the next query, repeat | Chains: "who signed the contract that replaced the one in dispute?" | High. It needs a budget. | Endless loops. Answers that take 15 seconds. |
| **GraphRAG** | Builds a graph of entities (people, things) and group summaries. Has global, local, DRIFT and basic search. | Themes across all documents. "What connects these entities?" | Very high indexing cost. Medium query cost. | A large indexing bill. Graphs go out of date after updates. |
| **RAPTOR** | A tree of summaries of summaries, built over chunks | Questions at different levels of detail | High indexing cost | Summaries move away from what the sources say |
| **Filter, then map-reduce** | Filter by metadata to the needed set, summarise each one, then combine | "Top 5 themes across 10,000 contracts" when metadata can make the set smaller | High but predictable, and can run as a batch job | Needs good metadata |
| **Text-to-SQL or a tool** | Queries data in tables instead of text | Counts, sums, dates, totals | Low | Dangerous queries without safety rules ([checklist](#rag-cheatsheet/h-tool-calling-checklist)) |

Foundry IQ agentic retrieval, at the time of writing:

- Up to 10 knowledge sources per knowledge base on most tiers.
- `minimal` effort does no LLM planning.
- `low` and `medium` plan, and by default pick up to 3 or 5 sources.
- `maxRuntimeInSeconds` can be 10–600.
- It is also offered as the `knowledge_base_retrieve` MCP tool.

This is Corrective RAG as a state machine (a set of steps and the moves between them), the way DocuMind's contract bot runs it:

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

> **Aha!** Divya asks for the "top 5 themes across 10,000 contracts". This is not a search question: no short list of results can stand for 10,000 documents. It needs something built in advance (GraphRAG group summaries, or one summary per contract), or a batch map-reduce job (work on each part, then combine). [Chapter 8](#rag-agentic-graphrag) gives the cost of both.

## Tool-calling checklist

Tools let the model ask your code to do something: look up an order, run a query, create a ticket. The Playbook's [tool-calling round trip](#azure-api-calls/h-part-7-the-tool-calling-round-trip) shows how it works. This is the list for production. Tick every line before you release a tool. For example, a tool that reads a ticket passes quickly. A tool that closes one also needs a person who says yes.

**The API**

- [ ] Use the **Responses API** for tools. Several current reasoning models refuse `tools` on Chat Completions, or accept them only with reasoning off.
- [ ] Set `strict: true` on every function definition.
- [ ] Follow the rules for strict schemas. Every field is in `required` (use `["type","null"]` for optional ones). `additionalProperties: false` is on every object, and there is no `anyOf` at the root. There are at most 100 properties and 5 levels of nesting.
- [ ] Do not rely on `minLength`, `pattern`, `minimum` and similar words. Strict mode does not enforce them. Check the values in code.
- [ ] If you also need structured outputs (answers in a fixed format), set `parallel_tool_calls: false`. The two are not supported together.

**The tool**

- [ ] **Read-only by default.** Some tools write, send, pay or delete. Such a tool needs approval from a person, and an idempotency key (an ID that makes a repeat harmless).
- [ ] **Least privilege.** Each tool runs with its own identity and the smallest role. For text-to-SQL, use a read-only database role, never the app's owner login.
- [ ] **Text-to-SQL safety rules:** use a read-only copy or role and a list of allowed views. Use a parser that rejects everything except `SELECT`, a row limit and a time limit. Code, not the model, adds the tenant filter.
- [ ] **Tenant and user come from the token (sign-in proof), not the arguments.** The model must never be able to choose `tenantId`.
- [ ] **Time-outs and errors** go back as tool results that can be read, not as exceptions that stop the turn. Return only the fields the model needs.

**The loop**

- [ ] **Budgets:** a largest number of loop steps, a token limit per turn and a time deadline.
- [ ] **Repeat detection:** the same tool with the same arguments twice in a row ends the loop.
- [ ] **Parallel calls:** handle the case where some fail. Return each result or error with its call ID. Never drop one silently.
- [ ] **You cannot trust tool results.** They can contain hidden instructions. Mark where they start and end, and scan risky sources with Prompt Shields document detection.

**MCP**

- [ ] Use the current spec, `2026-07-28`: it is stateless (no session), there is no `initialize` handshake, and servers provide `server/discover`.
- [ ] Use stdio on your own machine or Streamable HTTP for remote servers. HTTP+SSE is deprecated (being removed). So are Roots, Sampling and Dynamic Client Registration.
- [ ] Remote servers use OAuth 2.1. They publish RFC 9728 protected-resource metadata. Clients send the RFC 8707 `resource` parameter with PKCE. Check `iss` as RFC 9207 says. Check the token audience (who it is meant for), and never pass tokens on.
- [ ] Remember that MCP support in APIM covers **tools only**, not resources or prompts.
- [ ] In Foundry Agent Service, an empty `allowed_tools` list means *all* tools, not none. List the tools by name. Set `require_approval` to `always` for anything that writes.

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

> 🔗 **Deep dive:** Control of tools is first a security topic. See [Security Ch 8 · LLM06 Excessive Agency](#sec-owasp-llm/h-llm06-excessive-agency) (giving a model too much power) and [Agentic SDLC Ch 11 · MCP-specific risks](#agentic-security/h-mcp-specific-risks). [Chapter 9](#rag-tool-calling) builds DocuMind's tools with this checklist.

## Memory patterns

An LLM is stateless: it remembers nothing between calls. "Memory" is what your app chooses to send again each turn. DocuMind's bot forgot after six turns because the prototype kept `history[-12:]`.

This means the last 12 messages, about six turns. It kept them in the memory of the API process. So a chat was also lost when the next turn went to a different replica (copy of the server).

In the table, look for what each pattern loses. For example, a summary keeps "the customer has a sync error" and drops `ERR-9042B`. That's the one word that the next search needs.

| Pattern | What it keeps | Good for | Cost per turn | Watch out for |
|---|---|---|---|---|
| **Full buffer** | Every message | Short chats | Grows at a steady rate, then reaches the budget | The silent cutting bug appears in a new place |
| **Sliding window** | The last N turns | Simple bots | Stays the same | Suddenly forgets anything older than N |
| **Running summary** | A summary of older turns, plus the last few word for word | Long support chats | Stays the same, plus a summary call now and then | Summaries lose exact values. Keep IDs and numbers word for word. |
| **Server-side state** | Responses API `previous_response_id`, with compaction (shortening old content) | Less data sent over the network. Simpler code. | You still pay input tokens for the whole chain | Responses are stored for 30 days by default: a GDPR question |
| **Retrieval memory** | Old turns are embedded and searched like documents | Very long histories: "what did we decide last month?" | One search per turn | Old turns that are found can disagree with new facts |
| **Profile or entity memory** | Saved facts: the user's product, plan, preferred language | Personal answers across sessions | Small | Needs the user's consent, review and a way to delete |
| **Task state** | The saved state of a task (current step, fields already filled) | Agents and forms | Small | Keep it in your database, not in the prompt history |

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

Rules for storing chats:

- Partition (group) them by tenant and user ([Databases · Hierarchical partition keys](#db-cosmos-partitioning/h-hierarchical-partition-keys)).
- For each answer, keep the IDs of the cited chunks, not their text.
- Give every memory store a way to delete data. A GDPR request covers chats, summaries, profile facts, caches and stored responses, not just the index.

## The security-trimming pattern

**The rule:** filter by tenant and permissions *inside* the search query. Never search first and filter afterwards.

DocuMind learned this in month 9.

- The query filtered by tenant, but code checked permissions after the search.
- A regional manager at Tenant A was in 230 Entra groups. That is too many for the token, so it had no `groups` claim (this is called overage).
- The app then asked Microsoft Graph for the groups. That call timed out at 09:00.
- The filtering code failed open: when it broke, it let everything through.
- A restricted HR plan got into the answer. A later citation check hid its source.
- Three users saw restricted HR content over nine days.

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

There are two ways to do it in Azure AI Search. Read the row "Freshness" twice. For example, somebody loses access to a folder at noon. Both ways can still show its documents until the new permissions are in the index.

| | Classic security filters | Native document-level access control |
|---|---|---|
| **Status** | GA, works with any API version | GA in REST `2026-10-01` for ADLS Gen2 ACLs and RBAC, Blob RBAC, SharePoint ACLs and push ACLs. Purview sensitivity labels and OneLake permissions are still in preview. |
| **How permissions get in** | Your loading code writes group and user IDs into a filterable list of strings on every chunk | Indexers read ACLs from the source, or you send them. Fields have `userIds`, `groupIds` or `rbacScope` labels. |
| **How the query is filtered** | Your app builds an OData filter from the user's groups, such as `group_ids/any(g: search.in(g, '...'))` | The app sends the user's own Entra token in `x-ms-query-source-authorization`. Search checks the permissions. |
| **Groups** | You find the user's groups yourself, including overage | Search finds them from the token (SharePoint has limits on sites and very large groups) |
| **Freshness** | As fresh as your last load | Copies taken when indexing. ADLS ACLs update about once a day or on resync. Removing access does not work instantly. |
| **Chunked indexes** | You copy the ACL fields to every chunk | Index projections (rules that build chunk records) must put the ACL fields on every chunk |

Ways to separate tenants, side by side. For example, DocuMind has about 120 tenants. With one index each, that's too many for S1, but it fits on S2:

| Model | Isolation | Cost and limits | Use when |
|---|---|---|---|
| **Shared index, tenant filter** | In software only: one bug in the filter leaks data between tenants | The cheapest. One index to manage. | Many small tenants with similar data shapes |
| **Index per tenant** | Stronger: a query can only reach its own index | Each service tier limits the number of indexes (for example 50 on S1, 200 on S2 and S3, at the time of writing) | Fewer, larger tenants, or tenants with their own fields |
| **Service per tenant** | The strongest: separate keys, networks and regions | The highest cost and the most work to run | Tenants under strict rules, contracts on where data is kept, customer-managed keys |

Security-trimming checklist:

- [ ] The tenant ID comes from the checked token, never from the request body or the model.
- [ ] Every chunk has tenant and ACL fields when you index it. A chunk without them is left out by default, not shown.
- [ ] Filters run in the search query, before ranking. The reranker, the cache and the logs only ever see allowed results.
- [ ] The semantic cache is split by tenant (APIM `vary-by`). If users in one tenant see different documents, split it by permission level too.
- [ ] Permission filtering does not change the BM25 word counts. So scores are calculated using documents that the user cannot see. This is fine for ranking, but never show raw scores as "confidence".

> 🔗 **Deep dive:** For attacks on vector stores, see [Security Ch 8 · LLM08 Vector and Embedding Weaknesses](#sec-owasp-llm/h-llm08-vector-and-embedding-weaknesses). For finding users' groups, see [Security Ch 3 · Group overage and token bloat](#sec-entra-authz/h-group-overage-and-token-bloat). The Playbook's beginner version is [Step 9: access control](#azure-rag-search/h-step-9-access-control-the-leak-you-must-never-ship). [Chapter 10](#rag-memory-security) builds the full pattern.

## Latency and cost levers

In month 10, DocuMind's p95 was 15 seconds and the bill was £54,000. Before you look, guess: how much of the 15 seconds was only waiting? [Chapter 11](#rag-multimodal-latency) traced a typical support question, before the fixes. The third slice is time in retries and queues, where nothing happened at all. All numbers are illustrative:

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

After the fixes, p95 is about 3 seconds from start to end. The p95 time to first token (first piece of the answer) is about 1.1 seconds (illustrative).

These are the levers (things you can change). The effects are **illustrative**. Measure each change on its own. For example, 50 agents of one tenant ask the same thing during the morning. With a semantic cache, the model may have to answer it only once.

| Lever | What to do | Latency effect, illustrative | Cost effect, illustrative |
|---|---|---|---|
| **Send fewer tokens** | Send the top 5 reranked chunks instead of 40. Summarise memory. | The first token comes much sooner | Removes most of the input tokens |
| **Prompt caching** | Put fixed instructions and tools first: at least 1,024 tokens, the same in every request | The first token comes sooner when the cache is used | Cached input is cheaper |
| **Route by difficulty** | A small model for FAQs, the biggest model for analysis. Or use the model router. | Small models answer faster | Most traffic moves to cheaper models |
| **Lower reasoning effort** | `none` or `low` for simple lookups, where the model allows it | Fewer hidden tokens before the answer | You pay for fewer output tokens |
| **Limit and shape output** | Short format, `max_output_tokens`, bullet answers | Longer answers take longer to write, so shorter is faster | Fewer output tokens |
| **Stream with heartbeats** | Server-sent events, send data early, keep-alive comments | The wait the user feels drops to the time to first token | None |
| **Semantic cache** | APIM `llm-semantic-cache-lookup` with Azure Managed Redis, split per tenant | A cache hit does not call the model at all | Each hit saves one model call |
| **No planning for simple questions** | Send lookups to one hybrid query. Use agentic retrieval only for multi-hop. | Removes the planning calls | Removes planning tokens |
| **Smooth the 09:00 peak** | APIM token limits per tenant, priority lanes, backoff (wait before retry) with jitter (random extra wait), follow `Retry-After` | Fewer floods of retries | Fewer wasted calls |
| **Provisioned throughput with spillover** | PTU (reserved capacity) for normal load. On 429 ("too many requests"), extra traffic goes to Standard. | Steady latency at normal load | Cheaper when volume is high and steady |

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

These APIM facts matter at 09:00, at the time of writing:

| Feature | Behaviour |
|---|---|
| Backend pools | Up to 30 backends (servers behind APIM). Round-robin (in turn), weighted or priority. Lower priorities get traffic only when higher ones trip their circuit breakers. |
| Circuit breaker (stops calls to a failing service) | Opens on status codes such as 429. `acceptRetryAfter` follows the backend's `Retry-After`. Returns 503 while open. Not on the Consumption tier. |
| `llm-token-limit` | Going over `tokens-per-minute` returns 429. Going over `token-quota` returns 403. Each gateway counts alone. Streaming always estimates tokens. |
| `llm-semantic-cache-lookup` | `score-threshold` from 0.0 to 1.0, where lower is stricter. Start around 0.05. Above 0.2 there is a risk of wrong answers. Use `vary-by` per tenant. |
| PTU spillover | Extra traffic goes to a Standard deployment of the same model and version. It is triggered by 429, some 400s for long context, and 500 or 503. |

> **Watch out!** A semantic cache that ignores language or tenant gives the wrong answer quickly. Split it by tenant and permission level. Include the language in the key. Remove entries when the source changes. Caching theory is in [System Design · Cache stampede](#sd-caching/h-6-failure-mode-1-the-cache-stampede-thundering-herd). Backoff is in [System Design · Retries done right](#sd-resilience/h-retries-done-right-backoff-jitter-and-budgets).

## Current model and API facts, as of December 2026

These facts were checked against Microsoft Learn and the official specs in early December 2026. They change every month: check before you deploy.

| Area | Fact | Date or version |
|---|---|---|
| **Flagship chat and reasoning models** | GPT-6.x (`gpt-6.2-astra`, `gpt-6.2-sol`) and GPT-5.6 (`sol`, `terra`, `luna`); about 1.05M-token context | GPT-6.2 released 2026-11-17; GPT-5.6 2026-07-09 |
| **Deprecated models** | GPT-4o and GPT-4.1 are deprecated or legacy (old). Their retirement dates run into 2027. | Per the retirement schedule |
| **o-series** | o1, o3, o3-mini, o3-pro, o4-mini and o3-deep-research retired; replacements are `gpt-5.6-sol` or `gpt-5.6-terra` | Retired 2026-11-19 |
| **API surface** | The v1 API: `/openai/v1/`, the plain `OpenAI()` client, no `api-version` | Opt-in since August 2025 |
| **Recommended API** | Responses API for Azure OpenAI models; Chat Completions still supported for cross-model compatibility | Current |
| **Retired** | Assistants API (use Foundry Agent Service) and Azure OpenAI "On Your Data" (use Foundry IQ) | On Your Data retired 2026-10-14 |
| **Deprecated SDK** | `azure-ai-inference`; use the OpenAI SDK on `/openai/v1` | Exact retirement date varies by page: check the docs |
| **Tools on reasoning models** | Some GPT-6.x models refuse `tools` on Chat Completions. Others accept them only with `reasoning_effort: none`. Use Responses for agents. | Current |
| **Reasoning effort** | `none`, `minimal`, `low`, `medium`, `high`, `xhigh`, `max`, depending on the model; `max` only on GPT-6 and GPT-5.6 via Responses | Current |
| **Prompt caching** | 1,024-token minimum; `cached_tokens` in usage; from GPT-5.6, explicit breakpoints, `cache_write_tokens`, TTL of 30 minutes (default) or 12 hours | Cache-write charges for 12-hour writes from 2026-11-01 |
| **Model router** | Version `2025-11-18` GA; balanced, quality and cost modes; Auto and per-request controls in preview | GA retires 2027-05-20 |
| **Embeddings** | `text-embedding-3-large` (3,072 dims) and `-small` (1,536), with `dimensions` shortening; no in-place upgrade between models | Retire 2028-02-09 |
| **Cohere on Azure** | `embed-v-4-0` GA (256–1,536 dims); Embed v5 GA; Rerank v4.0 and v5 (`-pro` and `-fast`) GA | Embed v4 retires 2027-06-01; Embed v5 and Rerank v5 2027-08-10; Rerank v4.0 2027-09-14 |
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

> **Watch out!** Model names and setting rules change every month. The Azure AI Playbook pages [Choosing and customising models](#azure-models) and [Calling the model](#azure-api-calls) were updated to match this table in December 2026. But always check Microsoft Learn last, before you deploy.

## Rules of thumb

Two minutes left before the review? Then read only this list. It holds the lessons of the whole track, grouped by topic.

**Strategy and context**

1. Retrieval is the product. If the right passage does not reach the model, no later step can save the answer.
2. Measure recall@k on a golden set of 50–200 real questions before you tune a prompt, and after every change.
3. Use RAG for knowledge, long context for close reading of one document, fine-tuning for behaviour. Never fine-tune to add facts.
4. A model that cannot forget cannot follow a delete request or an access rule. This ends most fine-tuning arguments.
5. Count tokens before you send. Remove the lowest-ranked chunks first. Never cut from the end.
6. Put the best evidence first and last. Answers get lost in the middle of a long prompt.
7. Put fixed content first and changing content last. This follows both the caching rule and the lost-in-the-middle rule.
8. The model reads; code decides. Do sums, dates, versions, permissions and checks in code.

**Ingestion and chunking**

9. Bad input gives bad answers that sound sure. Fix parsing (reading the files) before chunking, and chunking before embeddings.
10. Use layout-aware parsing for anything with tables, columns or scans. Plain text reading loses the meaning.
11. Cut by structure, not by number of characters. A clause stays with its sub-clauses and its exceptions.
12. Index small, send big: child chunks for matching, parent sections for answering.
13. Every chunk has tenant, ACLs, version, effective dates, language, section path and embedding model. A filter you forget at index time does not exist at query time.

**Embeddings and indexes**

14. Never mix embedding models or dimension settings in one vector field. Embed again into a new index and switch.
15. Work out the index size before you choose the tier: chunks × dimensions × bytes, plus space for the graph.
16. Truncate with MRL and quantize to int8 before you buy more partitions. Always rescore.

**Retrieval and reranking**

17. Use hybrid search by default. Vector search misses exact codes, SKUs (product codes), names and clause numbers. BM25 does not.
18. RRF measures agreement, not relevance. Let a reranker fix the order.
19. Search wide, then rerank to a few: about 50 candidates in, about 5 out.
20. Set the reranker minimum score from data. Refuse when nothing passes it.
21. HyDE helps unclear questions and harms exact ones. Keep a keyword search on the original text.
22. Route before you plan. Most questions need one search, not an agent.
23. Adding up is not searching. "Across all 10,000 contracts" needs something built in advance, or a batch job.

**Answers, tools and memory**

24. No citation, no answer. Check that every cited ID was really found by the search.
25. Use strict structured outputs for anything that code will read. Check in code what the schema cannot check.
26. Tools are read-only until a person says otherwise. Writes need approval and an idempotency key.
27. The model never chooses the tenant. Identity comes from the token.
28. Every loop has a budget: steps, tokens and seconds.
29. Memory is a design choice, not just a list of messages. Summarise old turns, keep numbers exactly, and give every store a way to delete.

**Security and production**

30. Filter inside the query. A filter after the search will leak when a second code path appears.
31. Test removing access, not just giving it: how long until a removed user stops seeing the document?
32. Time to first token is the delay users feel. Total tokens are the cost you pay. Improve both, separately.
33. A 429 means you are at capacity. Follow `Retry-After`, back off with jitter, and control traffic per tenant at the gateway.
34. Model names, API versions and limits change every month. Write them down with a date, and check before you release.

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
- Microsoft Learn (learn.microsoft.com): Foundry models, retirement schedule, reasoning, prompt caching, structured outputs, v1 API and Responses API.
  It also covers Azure AI Search vector search, quantization, hybrid and semantic ranking, agentic retrieval, document-level access and limits.
  And Cosmos DB, Azure SQL and PostgreSQL vector search; Azure Managed Redis; API Management AI gateway policies and MCP support; Azure OpenAI spillover.
- Model Context Protocol specification 2026-07-28, changelog and authorization (modelcontextprotocol.io).
- OWASP Top 10 for LLM Applications 2025 (genai.owasp.org/llm-top-10).
