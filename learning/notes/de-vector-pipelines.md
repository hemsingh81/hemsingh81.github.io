---
title: Chapter 7 · Production vector data pipelines
track: Data Engineering and Data Platforms
date: 2026-12-02
summary: Why a nightly "re-embed everything" job quotes yesterday's prices, burns tokens and keeps deleted products alive, and how to replace it with an incremental AI ingestion pipeline built on CDC, content hashing, tombstones and versioning, distributed embedding in Azure Databricks with per-worker rate limiting, idempotent upserts and deletes into Azure AI Search and pgvector, freshness SLAs, reconciliation jobs and a zero-downtime migration from products-v1 to products-v2.
---

## In short

A vector index is **a derived table**. It is a copy of your product catalogue, your loyalty offers and your store policies, cut into chunks and turned into numbers. Like any other derived table it goes stale the moment the source changes, and like any other derived table it needs inserts, updates and deletes, not a nightly rebuild.

Most teams build their first retrieval-augmented generation (RAG) index like their first reporting table: a script that rewrites everything once a night. That works for 2,000 products. At 400,000 it fails three ways at once, and OmniRetail hit all three in month 6: **staleness** (prices change during the day, the index learns at night, if the job finishes), **cost and throttling** (hundreds of millions of tokens a night, mostly on unchanged text, half the run spent waiting on HTTP 429s) and **ghosts** (a job that only upserts never deletes, so recalled products stay in answers).

The fix is the same discipline you used for `gold.fact_sales`, applied to vectors:

- **Change detection:** CDC into silver, then Delta's Change Data Feed, so only changed rows move on.
- **Content hashing:** unchanged chunk text never reaches the embedding model.
- **Volatile fields apart:** price and stock are filterable fields updated by `merge`, never embedded.
- **Tombstones:** a source delete becomes an explicit index delete.
- **Versioning:** every chunk records its source version, chunker and model, so out-of-order writes are refused.
- **Rate-limited embedding:** Spark spreads the work, a token bucket per worker keeps the cluster under quota, and jittered backoff handles the 429s.
- **Reconciliation:** a separate job compares index and source and repairs drift.

Key facts to anchor on (as of December 2026):

- The current GA REST API for Azure AI Search is **`2026-10-01`**. An indexing batch holds at most **1,000 documents** and **16 MB**. Document actions are `upload`, `merge`, `mergeOrUpload` and `delete`.
- Azure OpenAI embedding models (`text-embedding-3-small`, `text-embedding-3-large`, `text-embedding-ada-002`) accept up to **2,048 inputs per call** and about **8K tokens per input**. You **cannot upgrade** between embedding models; changing model means re-embedding everything. All four OpenAI embedding versions retire on **2028-02-09**.
- **pgvector 0.8.7** is current on Azure Database for PostgreSQL flexible server; HNSW on the `vector` type is limited to 2,000 dimensions.

> 🔗 **Deep dive:** this chapter is about the *pipeline*, not the retrieval theory. How to cut documents into chunks is in [Chunking strategies and metadata enrichment](#rag-chunking); what an embedding is, which model to choose and how HNSW works is in [Embeddings and vector index internals](#rag-embeddings-indexes); hybrid search and reranking are in [Hybrid search, query transformation and reranking](#rag-hybrid-rerank); and per-user security trimming is in [Conversational memory, multi-tenancy and security-trimmed RAG](#rag-memory-security). The Azure AI Playbook's [Step 13: freshness and operations](#azure-rag-search/h-step-13-freshness-and-operations) is the one-page version of the problem this chapter solves at scale.

## The 6:00 AM pipeline failure

### Month 6, Monday 6:00 AM: the price check

Two screenshots, side by side, in a forum thread titled "OmniRetail's bot can't count". On the left, the chatbot: "The TrailMax 2-Person Tent is $189." On the right, the product page, same evening: "$159, weekend offer." Underneath, a customer's comment: "So which one is lying?" Neither, strictly. One of them was reading a copy.

At 6:00 AM on the first Monday of month 6, **Abhay Kolhatkar** gets a message from the head of US customer service. A customer had asked the OmniRetail chatbot on Sunday evening how much the TrailMax 2-Person Tent cost. The bot said $189. The website said $159: a weekend promotion that started at 9:00 AM on Saturday. The customer asked for the difference back, got it, and posted the screenshots on a camping forum. By Monday, 214 more had done the same.

Abhay owns the chatbot. He built its first index, `products-v1` in Azure AI Search, in month 1 as a two-week prototype for 2,000 outdoor products. The ingestion was one notebook:

1. Read every row from the product catalogue in Azure SQL.
2. Build one text blob per product: name, description, specifications, care instructions and **"Price: $189.00"**.
3. Split it into chunks, call the embedding model for every chunk, and push every chunk with `mergeOrUpload`.
4. Run nightly at 1:00 AM.

It worked beautifully, so the business expanded it, category by category, to the whole catalogue of about 400,000 active products in the US and the UK. Nobody changed the notebook, because nothing was broken.

> **Aha!** The notebook was a perfectly good prototype. The failure is not that Abhay wrote it; the failure is that the platform had no path for a prototype to grow up. That is the system's job, which makes it your job now.

### 7:40 AM: the run that never finished

You open the job history in Lakeflow Jobs with Abhay and **Vrushali Dandekar**, the platform lead. The nightly run that should have refreshed prices for Sunday **had not finished**. It had started at 1:00 AM on Sunday and was still running at 7:40 AM on Monday, thirty hours later. Saturday's run had finished at 4:10 PM on Saturday, so most of the weekend's chatbot answers came from an index built from Friday night's data.

```mermaid
timeline
  title Month 6, the weekend the chatbot quoted Friday's prices
  section Saturday
    01.00 : Nightly re-embed run starts on 2.4 million chunks
    09.00 : Weekend promotion goes live, 6,800 prices change in Azure SQL
    16.10 : Saturday run finishes, built from Friday night's snapshot
  section Sunday
    01.00 : Sunday run starts and hits HTTP 429 within 20 minutes
    11.00 : Run is 31 percent through, retrying in a tight loop
    19.45 : Chatbot quotes 189 dollars for a 159 dollar tent
  section Monday
    06.00 : US customer service escalates 215 refund claims
    07.40 : Sunday run still running, 64 percent through
    09.30 : Run killed, incident opened
```

*The prices were never wrong in Azure SQL. They were wrong in a copy nobody treated as a copy.*

The job's driver log told the story in three lines that repeated tens of thousands of times:

```text
03:14:07 WARN  embed batch 18211 status=429 retry in 1s
03:14:08 WARN  embed batch 18212 status=429 retry in 1s
03:14:08 WARN  embed batch 18209 status=429 retry in 1s
```

Thirty-two Spark tasks were calling one embedding deployment as fast as they could, each retrying after exactly one second, throttling each other to a near-standstill.

### 10:00 AM: the ghost tent

While you are still reading logs, **Kalpana Bhonsle**, the governance and privacy lead, forwards a second complaint. A customer had asked the bot for "a cheap tent for two" and been recommended the **BaseCamp Lite**, which OmniRetail had **recalled and discontinued in month 4** after a pole failure. The product had been deleted from the catalogue. It was still in `products-v1`, still answering questions, still linking to a product page that returned 404.

You count. `products-v1` holds **2.47 million** documents. The catalogue, chunked the same way, should produce **2.43 million**. About **38,000** documents belong to products that no longer exist. The notebook only ever called `mergeOrUpload`. It added and overwrote; it never removed anything.

> **Mini-challenge:** Abhay's first idea is to switch the notebook from `mergeOrUpload` to `upload`, "so each night replaces everything cleanly". Does that remove the ghost tent?

<details><summary>Answer</summary>

No. `upload` replaces documents the job **sends**; it never touches documents the job doesn't send. The BaseCamp Lite isn't in the catalogue any more, so the notebook never sends it, and its chunks sit in the index untouched by either action. Only an explicit `delete`, or building a fresh index and switching to it, removes something that has disappeared from the source.

</details>

### What the review found

You run a blameless review on Tuesday with Abhay, Vrushali, **Umesh Bendre** (the DBA), **Swati Mhatre** (FinOps) and Kalpana. You open it the way you open every review: "The notebook was the right tool for 2,000 products. The platform let it run unchanged at 400,000. We're fixing the platform."

The findings:

- **Everything is re-embedded every night.** The catalogue produces about 2.4 million chunks of about 350 tokens each, so roughly **840 million tokens per run**. Comparing Sunday's chunk text with Saturday's, only about **0.4%** of chunks actually changed.
- **Price is baked into the text**, so a price change looks like a content change, even to a perfect incremental pipeline.
- **No rate control.** At an illustrative 1 million tokens per minute, 840 million tokens need **14 hours at perfect utilisation**; 32 unco-ordinated tasks with fixed one-second retries got under half that.
- **No deletes**, of products or of chunks that vanished when a description got shorter.
- **No versioning and no freshness measurement.** Nobody could say what produced a document, or that the index was 30 hours stale until a customer did.
- **A cost nobody owned:** an illustrative **$6,500 per month** in tokens and cluster time, about a tenth of the $60K bill from [Chapter 6](#de-warehouse-showdown).

```mermaid
pie title What Sunday's 840 million embedding tokens were spent on
  "Chunks with identical text to Saturday" : 96.6
  "Chunks changed only by the embedded price line" : 3.0
  "Chunks whose real content changed" : 0.4
```

*Ninety-six point six per cent of the spend bought nothing. Another three per cent was spent because of a design mistake: the price did not belong in the text.*

### Why "a bigger quota" is the wrong fix

The obvious proposal is more quota and a bigger cluster. Swati does the arithmetic first: double the quota and you halve the hours but keep the bill, the index is still up to a day stale, and the ghost tent stays.

The right question is the one you asked about `gold.fact_sales` in [Chapter 1](#de-elt-medallion): **what changed since last time, and what is the smallest correct action for each change?**

- A price change should update one numeric field on the affected documents within minutes, without calling the embedding model.
- A description edit should re-embed the one or two chunks whose text actually changed.
- A deleted product should delete exactly its chunks, and nothing else.
- A new embedding model should be rolled out to a new index, side by side, and switched over without downtime.

You write the design goals on the whiteboard:

| Goal | Target for month 6 |
|---|---|
| Price and stock visible in the index | within **5 minutes** of the source commit, for 99% of changes |
| New products searchable | within **30 minutes** |
| Description edits re-embedded | within **60 minutes** |
| Deleted or recalled products gone from answers | within **15 minutes**, and **5 minutes** for safety recalls |
| Embedding tokens per day | under **1%** of a full rebuild |
| Drift between index and source | under **0.05%** of documents, checked nightly |

```mermaid
flowchart LR
  Chg["A change in the<br/>source database"] --> Q1{"Did the row<br/>disappear?"}
  Q1 -->|"yes"| Del["Delete its chunks<br/>by key"]
  Q1 -->|"no"| Q2{"Only price, stock<br/>or status?"}
  Q2 -->|"yes"| Merge["Merge the fields<br/>no embedding call"]
  Q2 -->|"no"| Q3{"Chunk text hash<br/>changed?"}
  Q3 -->|"no"| Skip["Skip, record<br/>the new version"]
  Q3 -->|"yes"| Emb["Embed only<br/>the changed chunks"]
  Emb --> Up["mergeOrUpload<br/>the new chunks"]
  Up --> Orph["Delete chunks that<br/>no longer exist"]
```

*The whole chapter in one picture: for every change, choose the cheapest action that leaves the index correct.*

## Under the hood

### A vector index is a materialised view with an expensive transform

**In plain English:** the index is a copy of your catalogue in a different shape. Copies need to be kept in step with the original, and this copy is unusually costly to remake.

Think of the index as the **shelf labels in a large shop**. Every product has a label with a picture, a description and a price. The nightly notebook was a team that arrived at 1:00 AM, tore down every label in the shop, reprinted all of them and put them back up, finishing some time the next afternoon. Meanwhile the prices on the till had changed twice, and labels for products no longer stocked were reprinted because nobody had told the team to stop.

A sensible shop works differently:

- The till system sends a **change slip** whenever something changes.
- If only the price changed, a member of staff **swaps the price sticker**. They do not reprint the label.
- If the description changed, they reprint **that one label**.
- If a product is withdrawn, they **remove its label** and write it down, so nobody puts it back by mistake.
- Once a week, someone **walks the aisles with the stock list** and fixes anything that slipped through.

Where the analogy breaks: a shop label is either right or wrong. An index can be right for the words and wrong for the price on the same document, which is why this chapter splits the two.

In data terms, the index is a **materialised view** whose transform includes a slow, rate-limited, per-token-billed call to an embedding model. Every design choice in this chapter follows from that. You would never rebuild a 2.4-million-row Delta table to change 6,800 prices; do not rebuild an index that way either.

```mermaid
flowchart LR
  subgraph src["Sources"]
    SQL["Azure SQL Database<br/>catalogue, prices, stock"]
    PG["Azure Database for PostgreSQL<br/>loyalty offers"]
  end
  subgraph lake["Lakehouse on Azure Databricks"]
    Bronze["bronze<br/>raw CDC events"]
    Silver["silver.products<br/>Change Data Feed on"]
    Prep["Vector prep job<br/>chunk, hash, diff"]
    Reg["vector.chunk_registry<br/>Delta table"]
  end
  AOAI["Azure OpenAI<br/>embedding deployment"]
  Search["Azure AI Search<br/>products-v2"]
  Bot["Chatbot<br/>Azure Container Apps"]
  SQL -->|"CDC"| Bronze
  PG -->|"logical replication"| Bronze
  Bronze --> Silver
  Silver -->|"changed rows only"| Prep
  Prep <-->|"compare hashes"| Reg
  Prep -->|"changed chunks only"| AOAI
  Prep -->|"merge, upload, delete"| Search
  Bot --> Search
```

*The target architecture. The only arrow into Azure OpenAI carries changed chunks; everything else is ordinary incremental data engineering.*

> **Boundary check:** treating the index as a derived table makes it **rebuildable**, not **authoritative**. It can never be more correct than silver, and anything that must be exactly right at the moment of a question (a price, a stock count at checkout) still comes from the system of record.

### Change detection: CDC in, Change Data Feed out

**In plain English:** don't ask the shop's tills what changed a second time. Silver already knows; Delta's Change Data Feed lets the vector job read silver's own list of changes.

You already built change capture in [Chapter 2](#de-oltp-ingestion). Azure SQL's native CDC reads the transaction log into change tables, and PostgreSQL's logical replication streams decoded WAL through a replication slot, both without the `SELECT * FROM Orders` that used to lock production. Whatever transport you chose there, CDC events land in bronze and are merged into silver tables. The internals of log-based capture and replication slots are covered in [Step 4: change capture and replication](#db-cloud-migrations/h-step-4-change-capture-and-replication) in the Databases track; this chapter starts one step later.

The vector pipeline must **not** read CDC from the source databases a second time. Umesh was clear: one reader per log, owned by the data platform. A second replication slot "just for the AI team" doubles the load and, in PostgreSQL, the WAL retained if it falls behind. The vector pipeline reads **silver's Delta Change Data Feed (CDF)** instead.

CDF is Delta's own change log. With `delta.enableChangeDataFeed = true`, every commit records inserted, updated (pre-image and post-image) and deleted rows, tagged with `_change_type`, `_commit_version` and `_commit_timestamp`, and a streaming reader keeps its position in a checkpoint. In shop terms: the till writes change slips once, the office files them in the stock book, and every department reads **the stock book's change list**, not the till.

```mermaid
sequenceDiagram
  participant SQL as Azure SQL Database
  participant CDC as CDC transport from Chapter 2
  participant S as silver.products Delta table
  participant CDF as Change Data Feed reader
  participant V as Vector prep job
  SQL->>SQL: UPDATE price 189.00 to 159.00 on product 10452
  SQL->>CDC: log record, LSN 0x0004A1
  CDC->>S: MERGE on product_id, commit version 88412
  S->>CDF: rows with _change_type update_postimage, version 88412
  CDF->>V: micro-batch with product 10452 and 6,799 others
  V->>V: collapse to the latest change per product
  V->>V: classify as price-only change
  V-->>S: nothing written back to silver
```

*The vector job never touches Azure SQL. It reads silver's change list, which already carries the commit version it will use for ordering.*

Three details matter:

- **Collapse before you act.** A promotion can update the same product's price three times in one minute. The micro-batch may hold all three. Keep only the row with the highest `_commit_version` per key; acting on all three is wasted work, and acting on them out of order is a bug.
- **Deletes must be real deletes upstream.** CDF can only report a delete if silver actually deleted the row (or marked it with a tombstone flag, below). If silver's merge logic ignored source deletes, the vector index can never learn about them. This was half of the ghost-tent problem: silver had `is_active` but the notebook read the base table, not the flag.
- **Retention is a contract.** `VACUUM` with the default 7-day retention removes older CDF files. If the vector job is down longer than that, it must fall back to a full diff against the registry. Document that path before you need it.

> **Boundary check:** the CDF is only as complete as silver. It reports what silver committed, in commit order, for as long as the files are retained. A delete silver never applied, or a change from before the retention window, is invisible to it.

**Edge cases and exceptions:**

- **Updates that change nothing.** A `MERGE` that rewrites a row with identical values still emits pre-image and post-image rows. Harmless here, because hashing drops them, but it inflates "changes per batch" metrics.
- **Non-additive schema changes.** Renaming or dropping a column in silver can stop a streaming CDF reader at the version where it happened. Plan silver schema changes with the vector job's owner, not after.
- **The table is replaced.** If silver is dropped and recreated, commit versions start again and the reader's checkpoint points at a table that no longer exists. Treat that as a rebuild, not a restart.

> **Mini-challenge:** One micro-batch holds three price updates for product 10452, at commit versions 88410, 88412 and 88411 (the third arrived late in the batch). Which one should the job act on, and what happens if it processes all three in file order?

<details><summary>Answer</summary>

Only 88412, the highest commit version, after collapsing by key. Processing all three in file order would end with 88411's price in the index: an older value written last. Collapsing first is both cheaper (one merge instead of three) and correct.

</details>

### Split what changes often from what carries meaning

**In plain English:** put words that describe what a product **is** into the embedding, and facts that change by the hour (price, stock) into plain fields beside it.

**The everyday analogy:** a restaurant prints its menu once a season, but writes the day's specials and prices on a chalkboard. Nobody reprints the menu because the fish went up by a pound. Where the analogy breaks: diners read both at once; the chatbot must be told never to quote the chalkboard from memory and to ask the till instead.

Before hashing anything, fix the design mistake that made the price problem unfixable: **do not embed volatile facts**.

An embedding captures *meaning*. "Lightweight two-person tent" means the same at $189 and $159; "189" in the text only guarantees the vector is out of date when the price changes. The same goes for stock, delivery estimates and promotion banners. Split every product's fields:

| Kind | Examples | Where it lives in the index | How it is updated | Freshness target |
|---|---|---|---|---|
| **Semantic** | name, description, specifications, care, warranty text | `content` and `content_vector` | re-chunk, re-hash, re-embed only on text change | 60 minutes |
| **Volatile** | price per market, stock, status | filterable fields: `price_usd`, `price_gbp`, `in_stock`, `status` | `merge` of those fields only, no embedding call | 5 minutes |
| **Identity and control** | product ID, region, status, versions, hashes | filterable or retrievable metadata | written with every change | same as the change |

Volatile fields stay in the index for filtering ("tents under $200 in stock"), but the bot never **quotes** a price from it: it calls the live pricing API as a tool ([Tool calling, MCP and structured workflows](#rag-tool-calling)). *The system of record answers money questions; the index answers "which products".*

> **Aha!** Removing "Price: $189.00" from the chunk text did more for freshness than any amount of pipeline engineering. Six thousand eight hundred price changes on Saturday morning would have cost **zero** embedding tokens and landed in the index in under a minute as a field merge.

> **Boundary check:** the split works only if the boundary between meaning and volatile fact is enforced at the source. A merchandiser who writes "now only $159!" into the description puts the price back into the embedding, and no pipeline can tell.

**Edge cases and exceptions:**

- **Filters see minutes-old prices.** "Tents under $200" filters on the indexed `price_usd`, which may be up to five minutes behind. Fine for finding candidates; the quoted price still comes from the live tool.
- **Volatile words that carry meaning.** "Waterproof" is meaning; "on sale" is volatile. "Limited edition" is both. Decide per phrase, write it into the description contract, and let a quality check flag the rest.

### Content hashing: the cheapest embedding is the one you skip

**In plain English:** before paying to embed a chunk, take a fingerprint of its text. If the fingerprint matches last time's, the meaning hasn't changed, so the old vector is still right.

**The everyday analogy:** a tamper seal on a jar. You don't open and taste every jar on the shelf; you check whether the seal is the one you put on. Where the analogy breaks: a seal can be faked; a SHA-256 hash, for practical purposes, can't collide by accident. Its real weakness is the opposite: it breaks when the text changes in ways that **don't** matter, which is why normalisation comes first.

Even with volatile fields out of the text, most CDC events do not change any chunk: a supplier-code fix, a re-save, a sync touching `last_modified`. A **content hash** answers "did this chunk's text change?" cheaply and exactly.

The recipe:

1. **Normalise** the chunk text so meaningless differences do not change the hash: Unicode NFC, collapse runs of whitespace, trim, and use one line-ending convention. Do **not** lowercase or strip punctuation; those can change meaning, and the embedding model sees them.
2. **Hash** the normalised text with SHA-256. Store the hex digest as `content_hash`.
3. **Compare** with the hash stored in the chunk registry for the same chunk ID. Equal hash, no embedding.
4. **Key the embedding cache by hash and model**, not by chunk ID: `embed_key = sha256(content_hash + "|" + model + "|" + dimensions)`. Identical text anywhere in the catalogue is embedded once.

That last step matters: the same warranty paragraph appears on about 31,000 products and a fabric-care paragraph on 12,000. Keyed by chunk ID that is 43,000 embedding calls; keyed by content, two. [Caching and de-duplication](#azure-embeddings/h-8-caching-and-de-duplication) covers the idea for one app; at platform scale the cache is a Delta table.

#### Stable chunk IDs

A **chunk ID** says *which* stored hash to compare with. Positional IDs (`10452-0`, `10452-1`...) shift when a paragraph is inserted at the top, so every comparison fails. Anchor IDs to structure: product, section and ordinal **within the section**, such as `10452-description-0`. AI Search keys allow only letters, digits, underscores, dashes and equals signs; base64url-encode anything else.

How to cut and size chunks is the RAG track's subject ([Chunking strategies and metadata enrichment](#rag-chunking)). The pipeline only needs the chunker to be **deterministic**: same input and version, same chunks, byte for byte.

#### A worked example: product 10452 on Monday

Here is the TrailMax tent through one day of changes after the redesign. The hash prefixes are illustrative.

| Chunk ID | Section | Text, abridged | Hash Sunday | Hash Monday | Action |
|---|---|---|---|---|---|
| `10452-summary-0` | summary | "TrailMax 2-Person Tent. Freestanding, 1.9 kg..." | `3f9a1c07` | `3f9a1c07` | skip |
| `10452-specs-0` | specs | "Packed size 46 x 15 cm. Hydrostatic head..." | `8be2d4a1` | `8be2d4a1` | skip |
| `10452-description-0` | description | "Designed for fast pitching in wind..." | `51c0e9f3` | `51c0e9f3` | skip |
| `10452-description-1` | description | "...now with fully taped seams and..." | `c47a0b5e` | `a7d2b618` | **re-embed** |
| `10452-care-0` | care | "Dry fully before storing..." | `0d44ab92` | (section removed) | **delete** |
| `10452-warranty-0` | warranty | "Five-year frame warranty..." | (did not exist) | `e19f7c3d` | **embed**, but cache hit |
| (fields) | price | `price_usd` 189.00 to 159.00 | | | **merge** field, no embedding |

Monday's CDF delivered **four** updates to product 10452: the price change, a merchandiser's re-save, the description edit and the care-to-warranty restructure. The old notebook would have re-embedded all five chunks that night, as it did every night whether anything changed or not, and still left `10452-care-0` in the index for ever. The new pipeline makes **one** embedding call (the edited description chunk; the warranty text is already in the cache from 31,000 other products), one field merge and one delete.

> **Mini-challenge:** The merchandising team decides to append "Free UK delivery over £50" as the last line of every product description in the UK. What happens to your embedding bill, and what would you push back with?

<details><summary>Answer</summary>

Every UK description's last chunk changes, so every one of them re-hashes and re-embeds: a one-off spend of roughly one chunk per UK product, which is fine if you know it is coming and run it through the throttled backfill path rather than the 5-minute stream. The better answer is to push back on the design: a delivery promise is a volatile, market-specific fact, exactly like price. It belongs in a field (`delivery_note_gbp`) or in the chatbot's system prompt, not in the embedded text. Put a contract on the description field ([Chapter 8](#de-quality-governance)) that says "no prices, promotions or delivery terms" and a quality check that flags currency symbols in it.

</details>

> **Try this yourself:** Export yesterday's and today's chunk text for one category, hash both with the normalisation above, and count how many hashes changed. If it is more than a few per cent on a quiet day, your chunker is not deterministic or volatile facts are still in the text.

> **Boundary check:** a hash tells you the text is identical, not that the meaning is. Change the chunker, the normaliser or the model and every old hash or cached vector is suspect. That's what `chunker_version` and the model in `embed_key` are for: bump them and the cache misses on purpose.

**Edge cases and exceptions:**

- **A normalisation fix is a full re-embed.** Changing how whitespace or Unicode is handled changes every affected hash. Ship it as a new `chunker_version` through the backfill path, not the live stream.
- **Identical text, different context.** The warranty paragraph is shared by 31,000 products. One cached vector is right; but if your chunks prepend the product name for context, they're no longer identical and the cache stops helping. Decide which you want.

### Tombstones: making absence explicit

**In plain English:** when something is deleted, leave a note saying "this was here, and it's gone", so every copy downstream can be told to remove it too.

**The everyday analogy:** a library withdrawing a book. It doesn't just take the book off the shelf; it stamps the catalogue card "withdrawn", with a date, so branch libraries remove their copies and nobody re-shelves a returned copy by mistake. Where the analogy breaks: the library keeps the card for ever. A tombstone must be kept at least as long as any copy might still be catching up, and no longer if privacy rules require the record to go.

Deletes are where incremental pipelines go wrong, because a delete is the **absence** of a row, and absence does not flow through a pipeline by itself. If silver simply removes a row, a job that reads "current products" sees nothing and does nothing. The ghost tent lived for two months that way.

A **tombstone** says "this existed and is now gone", with a timestamp and a version, turning absence into an event. Keep one in three places:

- **In silver**, as `is_deleted`, `deleted_at` and `deleted_version`, kept 35 days before housekeeping.
- **In the CDF**, as a real `DELETE` or an update that flips `is_deleted`.
- **In the chunk registry**, marked `deleted` once the index confirms, so a late upsert cannot resurrect the product.

Not every disappearance is the same:

| Source event | Meaning | Index action |
|---|---|---|
| Product hard-deleted or recalled | must never be recommended | `delete` all its chunks within 15 minutes, 5 for safety recalls |
| Product discontinued, still has reviews and support content | can be discussed, not sold | keep chunks, `merge` `status = discontinued`, chatbot filters it out of "buy" answers |
| Product temporarily out of stock | still sellable | `merge` `in_stock = false` only |
| Chunk vanished because the text got shorter | that chunk no longer exists | `delete` that chunk ID only |

Teams forget the fourth row. When a description shrinks from three chunks to two, nothing in the source says so; only comparing **the chunk IDs the product had** (registry) with **the IDs it has now** reveals the orphan. That comparison runs for every product the CDF touches.

```mermaid
stateDiagram-v2
  [*] --> Pending: chunk appears in new chunking
  Pending --> Embedded: hash not in cache, model called
  Pending --> Embedded: cache hit, vector reused
  Embedded --> Indexed: index returns success for the key
  Indexed --> Indexed: price or stock merged
  Indexed --> Pending: text hash changed
  Indexed --> Tombstoned: product deleted or chunk orphaned
  Tombstoned --> Deleted: index confirms delete
  Deleted --> Pending: product genuinely re-created with a newer version
  Deleted --> [*]: registry row purged after retention
```

*The life of one chunk. The `Tombstoned` and `Deleted` states are what stop a late upsert from bringing a recalled tent back.*

#### A worked example: the BaseCamp Lite, with the new pipeline

Suppose the recall had happened after the redesign. Times illustrative, against the 5-minute safety-recall SLA:

| Time | What happens |
|---|---|
| 10:00:00 | Product data team marks product 20831 recalled; Azure SQL commits the delete |
| 10:00:40 | CDC lands it in bronze; silver sets `is_deleted = true` at commit version 91207 |
| 10:01:30 | The vector job's micro-batch sees the change and classifies it as **gone** |
| 10:01:35 | The registry lists six chunk IDs for 20831; six `delete` actions are pushed |
| 10:01:36 | AI Search returns success for all six; the registry marks them `deleted` at 91207 |
| 10:02:00 | The recall canary no longer finds 20831 in search results |

Two minutes, end to end, with a record of exactly which chunks went and why.

> **Boundary check:** a tombstone removes a product from the index, not from the model's memory of a conversation, a cached answer or a screenshot. Recalls and privacy erasure need the delete path **plus** the chatbot's own caches and logs to be covered by the same process.

**Edge cases and exceptions:**

- **The product comes back.** A recalled tent is fixed and relaunched under the same ID. The registry's `Deleted` state must accept a **newer** version and refuse an older one, as the state diagram shows.
- **Tombstone outlives its window.** Silver keeps tombstones for 35 days. A consumer that's been down longer can't learn about deletes from them; reconciliation's full diff is the safety net.
- **Mass deletes.** A data error deletes a whole category in silver, and the pipeline faithfully deletes 60,000 chunks. Add a guard: a micro-batch that deletes more than a set share of the index pauses and pages instead.

> **Mini-challenge:** Silver keeps tombstones 35 days, but Delta's default `VACUUM` retention means the CDF can only replay about 7 days. The vector job is down for 10 days. Which deletes does it miss, and how does it recover?

<details><summary>Answer</summary>

It can't replay days 1 to 3 from the CDF, so it can't see those changes as events, deletes included. But the tombstones are still in silver (35 days), so a recovery run compares silver, tombstones included, with the registry: a full snapshot diff. That finds every product that is now tombstoned but still `indexed`, and deletes its chunks. The diff path is the one the chapter says to document before you need it.

</details>

### Versioning: knowing what produced every document

**In plain English:** stamp every document with where it came from and how it was made, so you can tell newer from older and know exactly what to rebuild when a part of the recipe changes.

**The everyday analogy:** a contract with a revision number in the footer. When two copies land on your desk, you don't compare the wording; you keep the higher revision. Where the analogy breaks: AI Search doesn't read the footer. It keeps whichever copy arrived last, so the pipeline has to do the comparing.

Every chunk in `products-v2` carries four version facts, in the index and the registry:

- **`source_version`**: the silver Delta commit version that produced it. It orders changes and links back to the source row through time travel.
- **`chunker_version`**: bumping it marks every older chunk for re-chunking.
- **`embedding_model`**: model and dimensions, such as `text-embedding-3-large@1024`. Vectors are comparable only when this matches ([Embeddings and vector index internals](#rag-embeddings-indexes)).
- **`index_schema_version`**: which index definition the document was written for.

Versions also solve **ordering**. Azure AI Search applies whatever arrives last, with no "only if newer" on `merge`, so after a retry an older description could overwrite a newer one. The guard lives in the pipeline:

1. Partition work by product ID, so one product's changes are handled by one task at a time.
2. Before pushing a chunk, compare its `source_version` with the registry's. If the registry already holds a newer version (or a tombstone with a newer version), drop the write.
3. Update the registry only **after** the index confirms the write.

```mermaid
sequenceDiagram
  participant B1 as Micro-batch 412 retry
  participant B2 as Micro-batch 413
  participant R as chunk_registry
  participant X as Azure AI Search
  B2->>R: read 10452-description-1, registry version 88400
  B2->>X: mergeOrUpload, source_version 88519
  X-->>B2: 200 for the key
  B2->>R: set version 88519, hash a7d2b618
  B1->>R: read 10452-description-1, registry version 88519
  B1->>B1: incoming version 88412 is older, drop the write
  Note over B1,X: without the guard, version 88412 would overwrite 88519
```

*The registry is the pipeline's memory of what the index holds. Comparing versions there turns a last-writer-wins store into a newest-writer-wins one.*

> **Boundary check:** the guard works only if **every** writer uses it and every version comes from the same counter. Silver's commit version orders changes to silver; it says nothing about the order of edits inside the source system before CDC saw them.

**Edge cases and exceptions:**

- **Skipped chunks must still advance the version.** When a newer change leaves a chunk's hash unchanged, record the newer `source_version` in the registry (the "record the new version" box in the decision diagram). Otherwise a delayed retry carrying older, different text still looks newer than the registry and passes the guard. The same applies to the pgvector upsert below.
- **Version counters that restart.** If silver is dropped and recreated, commit versions restart near zero and the guard refuses every new write as "older". Treat a recreated source table as a new index lineage, with a rebuild.

> **Mini-challenge:** A repair job reads a chunk from silver at version 88519 and pushes it at 14:05. At 14:03 the live job had pushed the same chunk at version 88530. The repair job checks the registry first. What happens, and what if it had skipped the check?

<details><summary>Answer</summary>

With the check, the registry says 88530, the repair's 88519 is older, and the write is dropped. Without it, AI Search applies whatever arrives last, so 88519's older text and vector overwrite 88530's until the next change or the nightly reconciliation catches the version mismatch. That's the first war story in miniature.

</details>

### The chunk registry: the table that makes it all incremental

**In plain English:** keep your own ledger of what you've put in the index, in a table you can join and query. The index is for searching; the registry is for remembering.

**The everyday analogy:** a warehouse's stock book. The shelves hold the goods, but you don't count the shelves to know what you own; you read the book, and walk the shelves now and then to check the book is right.

All of this needs a place to live, and it should not be the vector store. Vector stores are good at nearest-neighbour search and bad at being a system of record: they have paging ceilings, eventual consistency and no joins. The registry is a small Delta table in Unity Catalog, `omni.vector.chunk_registry`, with one row per chunk per index, plus an embedding cache and a pipeline state table.

```mermaid
erDiagram
  PRODUCT ||--o{ CHUNK_REGISTRY : "is cut into"
  CHUNK_REGISTRY }o--|| EMBEDDING_CACHE : "reuses vector by embed_key"
  CHUNK_REGISTRY }o--|| INDEX_TARGET : "is written to"
  INDEX_TARGET ||--o{ PIPELINE_STATE : "tracks progress"
  PRODUCT {
    bigint product_id PK
    string status
    bigint source_version
  }
  CHUNK_REGISTRY {
    string index_name PK
    string chunk_id PK
    bigint product_id
    string section
    string content_hash
    string embed_key
    bigint source_version
    string chunker_version
    string state
    timestamp indexed_at
  }
  EMBEDDING_CACHE {
    string embed_key PK
    string embedding_model
    int dimensions
    binary vector
    timestamp created_at
  }
  INDEX_TARGET {
    string index_name PK
    string store
    string embedding_model
    string schema_version
    string role
  }
  PIPELINE_STATE {
    string index_name PK
    bigint last_cdf_version
    timestamp last_success_at
  }
```

*Four tables, all in Delta. The index can be rebuilt from them at any time without calling the embedding model for text it has seen before.*

The registry is also what makes a **rebuild cheap**. If `products-v2` were deleted by accident tomorrow, you could recreate it from silver, the registry and the cache in about an hour of pushing, with zero embedding calls. Without the cache, you would be back to 840 million tokens.

> **Boundary check:** the registry is the pipeline's belief about the index, not the index itself. Any write that bypasses it (a manual portal fix, a script) makes the belief wrong, and only reconciliation notices.

**Edge cases and exceptions:**

- **Two writers, one registry.** The live job and a backfill both `MERGE` into the registry. On overlapping files Delta can raise a concurrent-write conflict; clustering on `(index_name, product_id)` and keeping writers on different products reduces it. Retry the conflicted commit; never ignore it.
- **The cache holds content.** Cached vectors are keyed by text, and the text sits beside them in the stage tables. If a chunk ever held personal data, an erasure request covers the cache and stage tables too.

### Distributed chunking and embedding in Azure Databricks

**In plain English:** Spark spreads the diffing and embedding across many workers, but the embedding service has one quota, so the workers must share it politely.

**The everyday analogy:** sixteen staff photocopying at one shared copier with a limit of so many pages a minute. More staff don't make the copier faster; they make the queue longer and the jams more frequent. Where the analogy breaks: the copier jams quietly, while Azure OpenAI answers 429 and tells you how long to wait.

A normal day embeds a few thousand chunks, which one process could handle. You still want Spark: the diff against millions of registry rows is data-parallel, backfills are millions of chunks, and the same job must scale from "Tuesday" to "Black Friday reload" without a rewrite.

The unit of parallelism is the **pandas UDF**. Spark hands a Python worker Arrow batches as pandas Series. Use the iterator form, `Iterator[pd.Series] -> Iterator[pd.Series]`: it is called **once per task**, so the client, credential and rate limiter are created once and reused for every batch.

Three numbers control throughput:

- **Arrow batch size** (`spark.sql.execution.arrow.maxRecordsPerBatch`, 10,000 rows by default): a memory knob, not an API knob.
- **API batch size**: the API allows 2,048 inputs per call, but big requests fail as a unit. OmniRetail sends **64 chunks or 24,000 tokens**, whichever comes first.
- **Concurrency**: tasks calling the API at once, about the executor core count unless you cap it with `repartition()`.

Concurrency caused the 429 storm: thirty-two tasks with no shared budget will always overrun a quota. Two ways to coordinate them:

1. **A central gate.** Azure API Management in front of Azure OpenAI with a token-limit policy. Right when many teams share a deployment, and a single place for metrics and chargeback, but the gate still answers 429, so tasks still need backoff. Check the current policy names before copying a sample.
2. **A local budget per worker.** Divide the quota by the number of concurrent tasks and give each task a **token bucket** with its share. No shared state, no extra hop, and it composes with option 1. The code later in this chapter does this.

> **Boundary check:** Spark parallelism helps with the diff and the push; for the embedding call, the quota is the ceiling. Past the point where concurrent tasks use the whole quota, more workers add only 429s.

### Token buckets and backoff across executors

**In plain English:** give each worker a small allowance that refills steadily, so together they never ask for more than the quota, and make them slow down for a while when the service says "too much".

A token bucket is a jar that fills with permission at a fixed rate. Each request takes out as many units as it needs (here, tokens of text); if the jar is short, the request waits until it refills. The capacity of the jar sets how big a burst can be. Two jars per worker cover the two limits Azure OpenAI enforces: **tokens per minute** and **requests per minute**.

The sizing rule OmniRetail uses:

- `share = quota_tpm x 0.8 / concurrent_tasks`; the 0.8 leaves room for the streaming job and counting error.
- With an illustrative 1,000,000 TPM and 16 tasks, each gets **50,000 TPM**, about 833 tokens a second, so a 22,400-token batch waits about 27 seconds.
- Count with the model's tokenizer (`cl100k_base` in `tiktoken` for text-embedding-3); character-based estimates drift on text full of numbers and units.

Buckets prevent most 429s, not all: other clients share the quota and your counts are estimates. On a 429 the worker must:

- **Honour the server's hint.** Azure OpenAI sends `retry-after-ms` or `retry-after` headers on throttled responses. Wait at least that long.
- **Back off exponentially with full jitter**: a random wait between zero and `base x 2^attempt`, capped at 60 seconds, so tasks throttled together do not retry together.
- **Slow down for a while.** Cut the refill rate by 20% per 429 and recover 5% per quiet minute. Like TCP's AIMD, this lets 16 independent workers converge on the real capacity without talking.
- **Give up per batch, not per job.** After a fixed number of attempts, park the chunk IDs in a retry table and move on.

```mermaid
sequenceDiagram
  participant T1 as Task 1 bucket 50K TPM
  participant T2 as Task 2 bucket 50K TPM
  participant AO as Azure OpenAI embeddings
  participant RT as Retry table
  T1->>T1: take 22,400 tokens, wait 27 s
  T1->>AO: embed 64 chunks
  AO-->>T1: 200 with 64 vectors
  T2->>AO: embed 64 chunks
  AO-->>T2: 429 with retry-after-ms 4000
  T2->>T2: cut refill rate by 20 percent
  T2->>T2: sleep max of 4 s and jittered backoff
  T2->>AO: embed the same 64 chunks
  AO-->>T2: 200 with 64 vectors
  T2->>AO: next batch after 6 attempts all throttled
  T2->>RT: write 64 chunk IDs for the next run
```

*Every task protects the shared quota on its own. A batch that keeps failing is parked, not allowed to restart the whole partition.*

#### A worked example: one task's bad minute

Task 2 runs with the illustrative share of 50,000 TPM, about 833 tokens a second:

1. It sends a 22,400-token batch and gets a 429 with `retry-after-ms: 4000`.
2. It cuts its refill rate by 20%: 833 becomes about **667 tokens a second**, and empties its bucket.
3. Its jittered backoff for attempt 0 is a random wait up to 2 seconds; the server hint says 4, so it sleeps **4 seconds**.
4. The retry succeeds. The next batch needs 22,400 tokens at 667 a second: about **34 seconds** of waiting instead of 27.
5. After each quiet minute, the rate recovers 5%. It takes about **five quiet minutes** to climb back from 667 to 833 (1.05 to the fifth power is about 1.28, more than the 1.25 needed).

Sixteen tasks doing this independently converge on what the deployment can actually serve, without talking to each other.

> **Boundary check:** buckets are an **estimate** of the quota, enforced locally. They can't see other clients on the same deployment, and the service counts tokens its own way. They reduce 429s; they never make backoff optional.

**Edge cases and exceptions:**

- **No hint in the response.** Some 429s or 503s arrive without `retry-after`. The jittered backoff alone must be enough; never fall back to a fixed one-second retry.
- **One input bigger than the bucket.** A single 30,000-token input can never fit a 24,000-token bucket. The code caps the take at capacity, but such a chunk is a chunker bug: route it to the retry table and fix the chunking.
- **Autoscaling changes the share.** If the cluster scales from 16 to 32 tasks while `CONCURRENT_TASKS` says 16, the shares add up to twice the quota. Fix concurrency with `repartition`, as the code does, and alert on 429 rate.

> **Mini-challenge:** The quota is raised from 1,000,000 to 2,000,000 TPM, but nobody changes `QUOTA_TPM` in the code. What happens to throughput and to 429s?

<details><summary>Answer</summary>

Throughput stays where it was: the buckets still hand out 50,000 TPM per task, so the pipeline uses about 40% of the new quota, and 429s drop to almost nothing. It looks healthy and leaves more than half its paid capacity unused, like the second war story. Read the quota from the deployment, or alert on utilisation.

</details>

> **Watch out!** Do not let Spark's own task retries be your retry policy for API calls. A task that fails after 40 successful batches is re-run from the start, re-embedding all 40. Catch throttling inside the UDF, return `None` for chunks you gave up on, and route them to a retry table.

### Cost maths

You do not need prices to make this decision; you need ratios. OmniRetail's illustrative volumes:

| Quantity | Nightly full rebuild | Incremental, typical day | Ratio |
|---|---|---|---|
| Chunks considered | 2,430,000 | 41,000 (products touched by CDF) | 1 : 59 |
| Chunks whose hash changed | n/a, all re-embedded | 9,200 | |
| Chunks actually sent to the model, after cache | 2,430,000 | 6,100 | 1 : 398 |
| Embedding tokens | about 840 million | about 2.1 million | 1 : 400 |
| Time at 800,000 TPM effective | about 17.5 hours | under 3 minutes | |
| Cluster hours per day | 14 to 30 | about 1.5, mostly the diff | |
| Field merges for price and stock | 0 (prices went in the text) | about 70,000 | cheap, no model call |

To turn tokens into money, multiply by your contracted price per million tokens, then add cluster time at your DBU and VM rates. In the story, Swati's illustrative figure falls from about **$6,500 a month** to about **$400**, most of which is now cluster time for the diff, not tokens. That $6,100 reappears as one line of the $60K walk-down in [Chapter 8](#de-quality-governance).

Two cost traps are worth naming:

- **The backfill is not free.** A new model means re-embedding about 1.6 million unique chunks, 560 million tokens: a budget line and a schedule.
- **The diff can cost more than the embeddings.** Join only the registry rows for the micro-batch's product IDs (broadcast the keys), with liquid clustering on `(index_name, product_id)`.

> **Boundary check:** the 1 : 400 ratio is for a **typical day**. It shrinks on days when lots of text really changes (a range relaunch, a chunker version bump), and the incremental path is never cheaper than the diff it has to run. Budget for the bad days as well as the average.

> **Mini-challenge:** On Black Friday, prices change on 30% of products and descriptions change on 2%. Roughly how many embedding tokens does the incremental pipeline spend?

<details><summary>Answer</summary>

Price changes cost **zero** tokens: they're field merges. Description edits on 2% of about 400,000 products is about 8,000 products. If each edit changes one or two of a product's chunks, that's roughly 8,000 to 16,000 chunks at about 350 tokens, or 3 to 6 million tokens before cache hits. The same order as a normal day today, against 840 million for the old design.

</details>

### Writing to the vector store: upsert and delete semantics

**In plain English:** each store has its own rules for "add or replace" and "remove". The rules decide whether a retry is harmless or creates a ghost, so read them before you write.

**The everyday analogy:** sending a box of letters by recorded delivery. The post office signs for each letter separately, and one bad address doesn't send the box back. If you only check that the box arrived, you never find the letter that didn't. That's HTTP 207.

Every vector store offers some form of "insert or replace by ID" and "delete by ID". The details differ in ways that decide whether your pipeline is idempotent.

#### Azure AI Search

You push documents in batches of up to 1,000 documents and 16 MB, each with an `@search.action`:

| Action | Document exists | Document missing | Use it for |
|---|---|---|---|
| `upload` | replaced entirely | created | full rewrites in a fresh index during backfill |
| `merge` | listed fields updated, others kept | **fails for that document** | volatile fields: price, stock, status |
| `mergeOrUpload` | listed fields updated | created with the listed fields | new or re-embedded chunks |
| `delete` | removed | succeeds, nothing to do | tombstones and orphans |

Two of those rows contain the most important rules in this section:

- **Use `merge`, not `mergeOrUpload`, for price changes.** If a product is deleted and a price change for it lands two seconds later, `mergeOrUpload` **recreates** it with a price and no content or vector: a ghost with a price tag. `merge` fails for that document with not-found, which you ignore.
- **`delete` is idempotent.** Deleting a key that is already gone succeeds, so a retried tombstone batch is harmless.

Results are **per document**: a batch with two failures can return HTTP 207 with a status per key. Retry only the failed keys and update the registry only for successes; treating 207 as success loses documents quietly. Indexing throttles with 503 or 429; back off as for embeddings.

Size batches by bytes: a 1,024-dimension vector is about 12 KB of JSON, so 1,000 documents approach the 16 MB limit. OmniRetail pushes **400 per batch** for content and 1,000 for field merges.

**Edge cases and exceptions for Azure AI Search:**

- **A brand-new product's price arrives first.** A `merge` for a chunk that doesn't exist yet fails with not-found. That's why each micro-batch pushes content first, then merges.
- **A partly failed batch retried whole.** Re-sending successful `mergeOrUpload` documents is harmless; re-sending a `delete` is harmless; re-sending a stale document after a newer one landed is not. Retry only the failed keys.

> **Mini-challenge:** A batch of 400 documents returns HTTP 207 with 398 successes and 2 failures (status 503). The code logs "batch complete" and updates the registry for all 400. What do you find in tomorrow's reconciliation?

<details><summary>Answer</summary>

Two `hash_mismatch` or `missing_in_index` findings: the registry claims chunks the index never received. The repair job fixes them from the cache, but for a day those two chunks answered with old text, or not at all. Read per-document statuses, retry the failed keys and update the registry only for successes.

</details>

#### pgvector on Azure Database for PostgreSQL

Member-offer vectors live in a separate flexible server (`psql-omni-ai`), not the loyalty OLTP database: Umesh would not let HNSW builds compete with checkout traffic. PostgreSQL gives you what AI Search lacks, a conditional upsert:

- `INSERT ... ON CONFLICT (chunk_id) DO UPDATE ... WHERE offer_chunks.source_version < EXCLUDED.source_version` applies the newest-writer-wins guard inside the database, atomically.
- Load each micro-batch into a staging table with `COPY`, then upsert and delete from it in **one transaction**, so readers never see half a batch.
- Keep volatile fields in a **separate table**. Every `UPDATE` writes a new row version ([PostgreSQL architecture, MVCC and vacuuming](#db-postgres-mvcc)); on a row with a vector and an HNSW index, a non-HOT update also touches the vector index and leaves dead tuples for autovacuum.

#### Other stores

Qdrant and Pinecone follow the same pattern: upsert by ID, delete by ID or filter. Their consistency, batch limits and filter-delete semantics differ by version, so check their current docs. The design does not change: deterministic IDs, a registry outside the store, versions and reconciliation.

### Freshness SLAs: promise per attribute, measure end to end

**In plain English:** say how stale each kind of information is allowed to be, and measure it from the moment the source changes to the moment a search can see it.

**The everyday analogy:** a station's departure board versus the printed timetable. Nobody minds the timetable being a season old; everyone minds the board being two minutes out. Where the analogy breaks: passengers can see a late train arrive. Nobody sees a stale index until a customer screenshots it, which is why the canary exists.

"The index should be fresh" is not a requirement. A freshness SLA names an **attribute**, a **lag** and a **percentile**: "99% of price changes are visible in search results within 5 minutes of the source commit". Different attributes deserve different promises, because the cost of meeting them differs by orders of magnitude.

```mermaid
quadrantChart
  title Freshness promise vs cost to keep it, per attribute
  x-axis Cheap to refresh --> Expensive to refresh
  y-axis Staleness is harmless --> Staleness is harmful
  quadrant-1 Engineer carefully
  quadrant-2 Refresh in minutes
  quadrant-3 Refresh daily
  quadrant-4 Refresh rarely
  Price and promo flag: [0.12, 0.92]
  Stock level: [0.18, 0.75]
  Safety recall delete: [0.2, 0.98]
  Product description: [0.7, 0.55]
  New product: [0.6, 0.62]
  Care and warranty text: [0.65, 0.2]
  Full model migration: [0.95, 0.3]
```

*Price, stock and recalls are cheap field updates with real customer impact, so they get minutes. Re-embedding text is expensive and less urgent, so it gets an hour.*

OmniRetail measures freshness two ways:

- **Per document.** `indexed_at` minus `source_commit_ts` is the **pipeline lag**: cheap and complete, but only for the part of the path you control.
- **End to end, with a canary.** Every five minutes a small job changes the price of a hidden canary product in Azure SQL (`product_id` 999999001, excluded from every customer-facing filter) and then queries Azure AI Search for it until the new price appears. The elapsed time is the **true freshness**, through CDC, silver, the vector job and the index's own refresh. If the canary is late, something in the chain is late, even if every component's dashboard is green.

Both go to Log Analytics with alerts at the SLA threshold.

#### A worked example: reading the canary

At 14:00:05 the canary job sets the hidden product's price to 100.00 (the SQL above adds the minute divided by 100, which is zero at the top of the hour). An illustrative run:

| Step | Clock | Elapsed |
|---|---|---|
| Azure SQL commit | 14:00:05 | 0 s |
| CDC event in bronze | 14:00:41 | 36 s |
| Silver commit, CDF available | 14:01:10 | 65 s |
| Vector job merges `price_usd` | 14:01:52 | 107 s |
| Probe first sees 100.00 | 14:02:00 | **115 s** |

115 seconds against a 300-second SLA. If tomorrow's run shows 280 seconds and every component's own dashboard is green, the per-step clocks tell you which hop grew.

> **Boundary check:** the canary measures one path, for one hidden product, every five minutes. It proves the pipeline is moving; it can't prove every document is fresh. Per-document lag and reconciliation cover what the canary can't.

**Edge cases and exceptions:**

- **The canary leaks.** A canary that isn't excluded from every customer-facing filter ends up recommended. Exclude it by ID in the chatbot's filters and test that exclusion.
- **Quiet periods.** Overnight, the pipeline may idle between micro-batches. A canary SLA measured at 03:00 can look worse than daytime for reasons that don't matter; set the alert on the percentile, not one late reading.

### Reconciliation: trust, but count

**In plain English:** now and then, compare the whole index with what it should contain, and fix the differences, because small errors pile up where incremental logic never looks.

Every incremental pipeline drifts: an unhandled 207, a failed registry update, a manual portal fix, last month's chunker bug. Incremental logic only looks at what changed, so it never notices. You need a separate job that **compares the whole index with the whole truth** and repairs the difference.

The comparison has three levels, run at different frequencies:

| Level | What it compares | Frequency | Cost |
|---|---|---|---|
| Counts | documents per category and region in the index vs expected chunk counts from the registry | hourly | a few faceted queries |
| Keys and hashes | the full set of `(chunk_id, content_hash, source_version)` in the index vs the registry and silver | nightly | pages through the whole index |
| Content sample | for a random 0.1% of documents, re-chunk from silver and compare text and vector model | weekly | small |

Reading every key out of Azure AI Search needs care. Deep paging with `skip` has a ceiling, so page with a **range filter on a sortable field** instead: OmniRetail's index has `product_id` as a filterable, sortable numeric field, and the reconciliation job runs one query stream per product ID range, in parallel from Spark, with `select` limited to the key, hash and version. Check the current paging limits in the docs before you size the ranges.

```mermaid
flowchart TB
  Idx["Azure AI Search<br/>keys, hashes, versions"] --> Diff["Full outer join<br/>on chunk_id"]
  Reg["chunk_registry<br/>expected state"] --> Diff
  Sil["silver.products<br/>active products"] --> Reg
  Diff --> Miss["In registry,<br/>missing from index"]
  Diff --> Orph["In index,<br/>unknown to registry"]
  Diff --> Stale["Hash or version<br/>differs"]
  Miss --> Rep["Repair queue<br/>reuses cached vectors"]
  Orph --> Rep
  Stale --> Rep
  Rep --> Alert{"Drift above<br/>0.05 percent?"}
  Alert -->|"yes"| Page["Page the owner<br/>and pause cutovers"]
  Alert -->|"no"| Log["Log metrics<br/>repair silently"]
```

*Reconciliation is the aisle walk with the stock list. Repairs reuse cached vectors, so fixing drift rarely costs embedding tokens.*

The first nightly run on `products-v1` found 38,214 orphans (the ghost tent among them), 11,906 documents whose content no longer matched any current chunk, and 2,377 chunks missing entirely. That is the baseline every future run is measured against: the target is fewer than 1,200 discrepancies (0.05%), with zero orphans older than 15 minutes for recalled products.

> **Boundary check:** reconciliation finds drift after it happens; it doesn't prevent it. Between runs, a drifted document can be wrong for up to a day, so it protects the long tail, not the safety-critical path (recalls have their own canary and SLA).

**Edge cases and exceptions:**

- **A moving target.** The live job keeps writing while reconciliation reads. Compare only documents whose registry `indexed_at` is older than a few minutes, or you'll "find" drift that is just in flight.
- **Repairs that need the model.** A chunk whose vector isn't in the cache (it was evicted, or the model changed) can't be repaired for free. Route those through the throttled embedding path.

> **Mini-challenge:** The nightly run reports 900 discrepancies (under the 0.05% page threshold), all `orphan_in_index`, all for products in one category. Should anyone look?

<details><summary>Answer</summary>

Yes, despite no page. 900 orphans concentrated in one category isn't random drift; it's a pattern, probably a chunker change that shortened that category's descriptions, or a delete path that failed for one feed. The threshold decides when to wake someone, not when to look. Alert on concentration as well as volume.

</details>

### Migrating products-v1 to products-v2 without downtime

**In plain English:** build the new index next to the old one, fill it, keep both up to date, test the new one, then switch the chatbot over with one setting, keeping the old one ready in case.

**The everyday analogy:** building a new bridge beside the old one. Traffic keeps using the old bridge while the new one is built and load-tested; on the day, you move the cones, and the old bridge stays standing for a week in case anything cracks. Where the analogy breaks: both bridges carry the same cars. Both indexes must receive the same changes, which is what the dual-write window is for.

`products-v1` itself had to go: prices in the text, positional IDs, no versions and `text-embedding-ada-002` vectors, which cannot be converted to another model. So you build **`products-v2`** beside it and switch, blue-green, changing four things at once because each needs a rebuild anyway:

- **Model:** `text-embedding-3-large` shortened to 1,024 dimensions with the `dimensions` parameter, in a `Collection(Edm.Single)` field with HNSW and cosine. Whether to compress further with scalar or binary quantisation is a retrieval-quality decision for the RAG track; OmniRetail started uncompressed and tested quantisation later.
- **Keys:** structural chunk IDs (`10452-description-1`) instead of positional ones.
- **Fields:** price, stock and status as filterable fields; `content_hash`, `source_version`, `source_commit_ts`, `chunker_version` and `embedding_model` on every document.
- **Text:** no prices, promotions or delivery terms in `content`.

```mermaid
stateDiagram-v2
  [*] --> Defined: products-v2 schema created
  Defined --> Backfilling: throttled re-embed of unique chunks
  Backfilling --> DualWriting: backfill reaches the CDF version it started from
  DualWriting --> Shadowing: reconciliation clean on v2
  Shadowing --> DualWriting: quality gate failed, fix and retry
  Shadowing --> Live: golden queries pass, owners sign off
  Live --> RolledBack: error budget burned in the first 72 hours
  RolledBack --> Shadowing: config flag points back to v1
  Live --> Retired: v1 kept 7 days, then deleted
  Retired --> [*]
```

*Each state has an exit test. The rollback path is one configuration change, because v1 keeps receiving writes until the end.*

The phases, as run in month 6:

1. **Backfill.** Note silver's version `V0`, chunk every active product, de-duplicate by hash and embed the unique chunks on a **separate deployment** so the live pipeline keeps its quota. At an effective 800,000 TPM, 560 million tokens is about 12 hours: two nights. Azure OpenAI's batch option suits bulk, deadline-tolerant work; check which embedding models it supports.
2. **Catch-up and dual-write.** Replay the CDF from `V0`, then write every change to **both** indexes (`index_name` is part of the registry key).
3. **Shadow.** Run the 300-question golden set against both and reconcile v2 to under 0.05% drift. Evaluation methods belong to the [LLMOps and AI Evaluation track](#llmops-story); the data platform owns the gate.
4. **Cut over.** The chatbot reads its index name from Azure App Configuration, so the switch is a value change. Index aliases are an alternative; check their current availability.
5. **Hold and retire.** Keep writing to v1 for 7 days for instant rollback, then delete it and purge its registry rows.

```mermaid
gantt
  title products-v1 to products-v2, month 6
  dateFormat YYYY-MM-DD
  axisFormat %d %b
  section Build
  Schema and registry changes        :b1, 2026-06-08, 3d
  Backfill night 1                   :b2, after b1, 1d
  Backfill night 2                   :b3, after b2, 1d
  section Converge
  CDF catch-up and dual-write        :c1, after b3, 2d
  Reconciliation to under 0.05 pct   :c2, after b3, 3d
  Shadow golden queries              :c3, after c1, 3d
  section Switch
  Cutover by config flag             :milestone, s1, after c3, 0d
  Hold v1 for rollback               :s2, after c3, 7d
  Retire v1                          :milestone, s3, after s2, 0d
```

*Three weeks end to end, with the switch itself taking seconds. The dates are only there to draw the chart; the story uses relative time.*

> **Interview tip:** When asked "how do you change embedding models in production?", the weak answer is "re-embed everything overnight". The strong answer names the four things that make it safe: a **new index** rather than in-place updates (you cannot mix vector spaces), a **dual-write window** fed by the same change stream, a **quality gate** on golden queries before the switch, and a **one-line rollback** because the old index is still being written.

> **Boundary check:** blue-green doubles cost while it lasts: two indexes, two sets of writes and two registries' worth of rows. It also only protects the switch you planned; a bug that exists in both indexes rolls back to the same bug.

**Edge cases and exceptions:**

- **Clients that cache the index name.** If chatbot replicas read the configuration only at start-up, the "instant" cutover waits for a restart. Check how App Configuration changes reach running replicas before cutover day.
- **Writes that diverge during dual-write.** A change that succeeds on v2 and fails on v1 makes rollback land on stale data. Reconcile both indexes during the hold, not only v2.

> **Mini-challenge:** Halfway through the backfill, the merchandising team relaunches 5,000 products with new descriptions. Does the backfill need to restart?

<details><summary>Answer</summary>

No. The backfill embeds silver as of `V0`; the relaunch arrives later as CDF changes. The catch-up phase replays the CDF from `V0` and re-embeds just those changed chunks into v2, guarded by version. Restarting would waste the night already spent. This is why the phases are "backfill to a version, then replay", not "copy whatever is there".

</details>

## Boundaries, trade-offs and anti-patterns

### When to use it

Build a CDC-driven, hash-gated, reconciled vector pipeline when:

- **The source changes during the day and stale answers cost money or trust.**
- **A full rebuild takes longer than your freshness target**, or its tokens are their own line on the bill.
- **Deletes have consequences:** recalls, legal takedowns and privacy erasure need a delete path you can prove.
- **Several stores are fed from the same data**, with one set of versions.
- **You expect to change models.** Every embedding model has a retirement date; a registry and cache make the change a planned backfill.

### When NOT to use it

- **A small, slow-moving corpus.** Two thousand pages of HR policy that change twice a month do not need CDC, a registry and a canary. A scheduled full rebuild into a new index, followed by a switch, is simpler and always consistent. Abhay's original notebook was right for the prototype.
- **Content that lives in files, not tables.** For documents in Blob Storage or SharePoint, AI Search indexers with integrated vectorization already detect changes and deletions. Parsing is covered in [Data ingestion and layout-aware parsing](#rag-ingestion).
- **When the answer must be exact and current.** No index, however fresh, should be the source for a price, a balance, a stock count at checkout or an order status. Use a tool call to the system of record. The index helps the model **find** the right product; the system of record says **what is true** right now.
- **When retrieval quality is the real problem.** Bad answers from a fresh index need chunking, ranking or evaluation work, not pipelines.

### Hard boundaries and costs

- **No model upgrade in place.** A vector from one embedding model is meaningless next to a vector from another. Changing model, dimensions or even normalisation means a new index and a full re-embed of unique chunks. Plan it like a schema migration, with a budget.
- **Embedding quota is shared and finite**, per region and subscription. Give backfills their own deployment.
- **AI Search has no conditional writes.** `merge` and `mergeOrUpload` apply in arrival order. Ordering and "only if newer" must be enforced by your pipeline and registry.
- **Batches succeed per document.** HTTP 207 is normal. Code that does not read per-key statuses will lose writes silently.
- **Index limits are tier-dependent.** At the time of writing, for new services in most regions: 4,096 dimensions per vector field, 1,000 documents and 16 MB per batch, and vector storage capped per partition. Check the limits page.
- **Index freshness is not instant.** After a successful push, new documents become searchable after a short delay, usually seconds, but nothing guarantees it. Do not build a test that queries immediately after a write and expects a hit; poll with a timeout, as the canary does.
- **pgvector HNSW and churn.** Frequent updates to rows that carry vectors create dead tuples and HNSW maintenance work. Keep volatile columns out of vector tables and watch autovacuum on the vector table.
- **Hashes only see text.** Hash what you embed; send metadata changes as merges.

## Tool and architecture showdown

### Push from your own pipeline vs pull with an indexer

The first decision is who moves the data. Azure AI Search can **pull** from Azure SQL, Cosmos DB, Blob Storage, ADLS Gen2 and others with an **indexer**, running a skillset that chunks and embeds (integrated vectorization). Or your pipeline can **push** documents through the indexing API.

| Question | Pull: indexer plus integrated vectorization | Push: Databricks pipeline |
|---|---|---|
| Change detection | the indexer's change detection policy for the source, for example SQL change tracking or a high-water-mark column | Delta Change Data Feed from silver, after your own CDC |
| Delete detection | a soft-delete column policy, or native for some storage sources | tombstones in silver, orphan detection by registry |
| Chunk-level skip on unchanged text | no; a changed row or file is re-enriched as a whole (check the current docs on enrichment caching) | yes, content hash per chunk |
| Volatile fields without re-embedding | only if they come from a different source row or index projection | yes, `merge` of fields |
| Embedding cache across documents | no | yes, keyed by content hash and model |
| Operational effort | low | medium to high |
| Best fit | documents in storage, simple tables, small teams | large, fast-changing catalogues fed from a lakehouse |

OmniRetail uses **both**: pull for store policies and help articles in Blob Storage, push for the product catalogue and loyalty offers.

### Change detection options

| Option | Catches deletes | Load on the source | Ordering | Best for |
|---|---|---|---|---|
| Timestamp watermark on the source | no | a query per poll | by timestamp, ties are a risk | small tables with soft deletes only |
| Source CDC read directly by the AI job | yes | a second log reader | by log sequence number | not recommended, duplicates Chapter 2's work |
| Delta Change Data Feed on silver | yes, if silver applies them | none on the source | by commit version | the default for lakehouse-backed indexes |
| Full snapshot diff against the registry | yes | a full read of silver | none needed | recovery, reconciliation, sources without CDC |

### Where the vectors live

The RAG track compares stores for retrieval quality and features. From a **pipeline** point of view, the questions are about writes:

| Capability | Azure AI Search | pgvector on Azure Database for PostgreSQL | Mosaic AI Vector Search on Databricks | Qdrant or Pinecone |
|---|---|---|---|---|
| Upsert by key | `mergeOrUpload` | `INSERT ... ON CONFLICT` | managed sync from a Delta table, or direct writes | upsert by ID |
| Partial field update without re-sending the vector | yes, `merge` | yes, `UPDATE` of non-vector columns | depends on index type, check current docs | yes in general, check current docs |
| Conditional "only if newer" | no, enforce in the pipeline | yes, in the `WHERE` of the upsert | managed by sync | check current docs |
| Transactional batch | no, per-document results | yes | managed | check current docs |
| Hybrid keyword plus vector and semantic reranking | yes, built in | possible with full-text search plus your own fusion | check current docs | varies |
| Who runs the sync | you | you | the platform, if you use a Delta-synced index | you |

Mosaic AI Vector Search can sync an index from a Delta table with Change Data Feed, moving much of this pipeline into the platform (check the current docs). You still own chunking, volatile fields, deletes in silver, freshness and reconciliation.

### The decision in one sentence

```mermaid
flowchart TD
  S["New AI index<br/>to keep in sync"] --> Q1{"Is the source<br/>files in storage?"}
  Q1 -->|"yes"| Pull["Indexer with integrated<br/>vectorization, pull"]
  Q1 -->|"no, tables"| Q2{"Changes during<br/>the day matter?"}
  Q2 -->|"no"| Full["Scheduled rebuild into<br/>a new index, then switch"]
  Q2 -->|"yes"| Q3{"Lakehouse already<br/>has CDC into silver?"}
  Q3 -->|"no"| Ch2["Build CDC first,<br/>Chapter 2"]
  Q3 -->|"yes"| Push["Push pipeline: CDF, hash,<br/>registry, reconcile"]
  Ch2 --> Push
```

*Pull for files, rebuild for slow tables, push for fast tables. The push pipeline is only as good as the CDC underneath it.*

## Production code and pipeline blueprints

The month-6 pipeline, trimmed to what teaches, runs as a Lakeflow Job with Unity Catalog. Identity is the managed identity on the Databricks access connector, exposed as a Unity Catalog **service credential**; no API keys exist ([Managed identities and Key Vault](#sec-managed-identity)).

### 1. Spark SQL: Change Data Feed, the registry and the cache

```sql
-- Silver already exists from Chapter 5. Turn on the change feed once.
ALTER TABLE omni.silver.products
  SET TBLPROPERTIES (delta.enableChangeDataFeed = true);

-- One row per chunk per target index. index_name lets v1 and v2 coexist.
CREATE TABLE IF NOT EXISTS omni.vector.chunk_registry (
  index_name       STRING    NOT NULL,
  chunk_id         STRING    NOT NULL,
  product_id       BIGINT    NOT NULL,
  section          STRING    NOT NULL,
  content_hash     STRING    NOT NULL,
  embed_key        STRING    NOT NULL,
  source_version   BIGINT    NOT NULL,
  chunker_version  STRING    NOT NULL,
  state            STRING    NOT NULL,   -- indexed | tombstoned | deleted
  indexed_at       TIMESTAMP
)
CLUSTER BY (index_name, product_id);

-- Vectors keyed by content and model, shared by every product with the same text.
CREATE TABLE IF NOT EXISTS omni.vector.embedding_cache (
  embed_key        STRING        NOT NULL,
  embedding_model  STRING        NOT NULL,
  dimensions       INT           NOT NULL,
  vector           ARRAY<FLOAT>  NOT NULL,
  created_at       TIMESTAMP     NOT NULL
)
CLUSTER BY (embed_key);

-- Chunks we gave up on after repeated throttling; the next run retries them first.
CREATE TABLE IF NOT EXISTS omni.vector.embed_retry (
  embed_key STRING, chunk_id STRING, index_name STRING, failed_at TIMESTAMP, attempts INT
);
```

### 2. PySpark: read the change feed, collapse, chunk and hash

```python
import hashlib, unicodedata
import pandas as pd
from pyspark.sql import functions as F, Window

INDEX = "products-v2"
CHUNKER_VERSION = "2.1.0"
MODEL, DIMS = "text-embedding-3-large", 1024
SECTIONS = ["summary", "specs", "description", "care", "warranty"]
MAX_CHARS = 1500   # chunk sizing is the RAG track's decision; this just packs paragraphs

def normalise(text: str) -> str:
    text = unicodedata.normalize("NFC", text or "")
    return " ".join(text.split())          # collapse whitespace, keep case and punctuation

def chunk_rows(pdf_iter):
    """Deterministic, structural chunking: same input and version, same chunks."""
    for pdf in pdf_iter:
        out = []
        for r in pdf.itertuples(index=False):
            for section in SECTIONS:
                paras = [normalise(p) for p in (getattr(r, section) or "").split("\n\n")]
                paras = [p for p in paras if p]
                buf, ordinal = "", 0
                for p in paras + [None]:
                    if p is None or (buf and len(buf) + len(p) + 1 > MAX_CHARS):
                        if buf:
                            out.append((r.product_id, f"{r.product_id}-{section}-{ordinal}", section, buf,
                                        hashlib.sha256(buf.encode("utf-8")).hexdigest(),
                                        r.source_version, r.source_commit_ts))
                            ordinal += 1
                        buf = p or ""
                    else:
                        buf = f"{buf} {p}" if buf else p
        yield pd.DataFrame(out, columns=["product_id", "chunk_id", "section", "content",
                                         "content_hash", "source_version", "source_commit_ts"])

CHUNK_SCHEMA = ("product_id long, chunk_id string, section string, content string, "
                "content_hash string, source_version long, source_commit_ts timestamp")

def latest_changes(batch_df):
    """Keep the newest change per product inside the micro-batch."""
    w = Window.partitionBy("product_id").orderBy(F.col("_commit_version").desc(),
                                                 F.col("_commit_timestamp").desc())
    return (batch_df
            .filter(F.col("_change_type").isin("insert", "update_postimage", "delete"))
            .withColumn("rn", F.row_number().over(w)).filter("rn = 1").drop("rn")
            .withColumn("source_version", F.col("_commit_version"))
            .withColumn("source_commit_ts", F.col("_commit_timestamp"))
            .withColumn("is_gone", (F.col("_change_type") == "delete") | F.col("is_deleted")))
```

Note what is *not* in `SECTIONS`: price, stock and promotion fields never reach the chunker.

### 3. PySpark: classify every chunk against the registry

```python
def classify(latest, spark):
    keys = latest.select("product_id").distinct()
    registry = (spark.table("omni.vector.chunk_registry")
                .filter((F.col("index_name") == INDEX) & (F.col("state") == "indexed"))
                .join(F.broadcast(keys), "product_id"))          # only rows for touched products

    live = latest.filter(~F.col("is_gone"))
    gone = latest.filter(F.col("is_gone"))

    new_chunks = (live.mapInPandas(chunk_rows, CHUNK_SCHEMA)
                  .withColumn("embed_key", F.sha2(F.concat_ws("|", "content_hash",
                              F.lit(MODEL), F.lit(str(DIMS))), 256)))

    r = registry.select("chunk_id", F.col("content_hash").alias("old_hash"),
                        F.col("source_version").alias("old_version"))
    joined = new_chunks.join(r, "chunk_id", "left")

    upserts = (joined
               .filter(F.col("old_version").isNull() | (F.col("source_version") > F.col("old_version")))
               .filter(F.col("old_hash").isNull() | (F.col("old_hash") != F.col("content_hash"))))

    orphans = (registry.join(live.select("product_id"), "product_id")
               .join(new_chunks.select("chunk_id"), "chunk_id", "left_anti")
               .select("chunk_id", "product_id"))                  # chunk vanished from a live product

    deletes = (registry.join(gone.select("product_id", F.col("source_version").alias("v")), "product_id")
               .filter(F.col("v") >= F.col("source_version"))     # never delete a newer re-creation
               .select("chunk_id", "product_id"))

    field_merges = (new_chunks.select("chunk_id", "product_id")          # one merge per chunk document
                    .join(live.select("product_id", "price_usd", "price_gbp", "in_stock", "status"),
                          "product_id"))
    # Newer change, same text: nothing to re-embed, but the registry must record
    # the newer version, or a stale retry carrying older text could pass the guard.
    version_bumps = (joined
                     .filter(F.col("old_version").isNotNull()
                             & (F.col("source_version") > F.col("old_version"))
                             & (F.col("old_hash") == F.col("content_hash")))
                     .select("chunk_id", "product_id", "source_version"))
    return upserts, orphans.unionByName(deletes), field_merges, version_bumps
```

The version filter on `upserts` is the newest-writer-wins guard from earlier; `version_bumps` updates only the registry's `source_version` (no embedding call); the version filter on `deletes` stops a stale tombstone from removing a product that was genuinely re-created later.

### 4. Python: the embedding UDF with per-worker token buckets and backoff

This is the piece that replaced the 429 storm. Every task builds one client and two buckets (tokens and requests), sized to its share of the deployment's quota.

```python
import os, random, threading, time
from typing import Iterator, List, Optional
import pandas as pd
import tiktoken
from openai import OpenAI, RateLimitError, APITimeoutError, APIConnectionError, InternalServerError
from pyspark.sql.functions import pandas_udf

QUOTA_TPM = 1_000_000        # illustrative: read the real value from the deployment
QUOTA_RPM = 6_000            # illustrative
CONCURRENT_TASKS = 16        # must match the repartition() below
HEADROOM = 0.8               # leave room for the streaming job and estimation error
MAX_INPUTS, MAX_TOKENS = 64, 24_000
MAX_ATTEMPTS = 6

class TokenBucket:
    """Per-worker budget. Multiplicative decrease on 429, slow recovery after quiet minutes."""
    def __init__(self, per_minute: float, capacity: float):
        self.base = per_minute / 60.0
        self.rate = self.base
        self.capacity = capacity
        self.level = capacity
        self.t = time.monotonic()
        self.quiet_since = self.t
        self.lock = threading.Lock()

    def _refill(self) -> None:
        now = time.monotonic()
        self.level = min(self.capacity, self.level + (now - self.t) * self.rate)
        self.t = now
        if self.rate < self.base and now - self.quiet_since > 60:
            self.rate = min(self.base, self.rate * 1.05)
            self.quiet_since = now

    def take(self, n: float) -> None:
        n = min(n, self.capacity)
        while True:
            with self.lock:
                self._refill()
                if self.level >= n:
                    self.level -= n
                    return
                wait = (n - self.level) / self.rate
            time.sleep(min(wait, 5.0))

    def throttled(self) -> None:
        with self.lock:
            self.rate = max(self.base * 0.1, self.rate * 0.8)
            self.level = 0.0
            self.quiet_since = time.monotonic()

def get_service_credential():
    # Shape only: a Unity Catalog service credential backed by the access connector's
    # managed identity, usable from executor code. Check the current Databricks docs
    # for the exact import on your runtime.
    from databricks.service_credentials import getServiceCredentialsProvider
    return getServiceCredentialsProvider("omni-aoai-mi")

def make_client() -> OpenAI:
    from azure.identity import get_bearer_token_provider
    token = get_bearer_token_provider(get_service_credential(),
                                      "https://cognitiveservices.azure.com/.default")
    # v1 endpoint, standard OpenAI client, Entra token refreshed automatically.
    # max_retries=0: our policy, not the SDK's, decides when to retry.
    return OpenAI(base_url=f"{os.environ['AOAI_ENDPOINT']}/openai/v1/",
                  api_key=token, max_retries=0, timeout=60)

def retry_after_seconds(exc) -> float:
    resp = getattr(exc, "response", None)
    if resp is None:
        return 0.0
    if resp.headers.get("retry-after-ms"):
        return float(resp.headers["retry-after-ms"]) / 1000.0
    try:
        return float(resp.headers.get("retry-after", 0))
    except ValueError:
        return 0.0

def embed_batch(client, tpm, rpm, inputs: List[str], n_tokens: int) -> Optional[list]:
    for attempt in range(MAX_ATTEMPTS):
        tpm.take(n_tokens)
        rpm.take(1)
        hint = 0.0
        try:
            r = client.embeddings.create(model=MODEL, input=inputs, dimensions=DIMS)
            return [d.embedding for d in sorted(r.data, key=lambda d: d.index)]
        except RateLimitError as e:
            tpm.throttled()
            rpm.throttled()
            hint = retry_after_seconds(e)
        except (APITimeoutError, APIConnectionError, InternalServerError):
            pass
        backoff = random.uniform(0, min(60.0, 2.0 * (2 ** attempt)))   # full jitter
        time.sleep(max(hint, backoff))
    return None                                                          # park, do not raise

@pandas_udf("array<float>")
def embed_udf(texts: Iterator[pd.Series]) -> Iterator[pd.Series]:
    enc = tiktoken.get_encoding("cl100k_base")
    client = make_client()                                               # once per task
    share = HEADROOM / CONCURRENT_TASKS
    tpm = TokenBucket(QUOTA_TPM * share, capacity=MAX_TOKENS)
    rpm = TokenBucket(QUOTA_RPM * share, capacity=2)
    for s in texts:
        out: List[Optional[list]] = [None] * len(s)
        batch, idx, toks = [], [], 0
        for i, text in enumerate(s.tolist()):
            n = len(enc.encode(text))
            if batch and (len(batch) == MAX_INPUTS or toks + n > MAX_TOKENS):
                for j, v in zip(idx, embed_batch(client, tpm, rpm, batch, toks) or [None] * len(batch)):
                    out[j] = v
                batch, idx, toks = [], [], 0
            batch.append(text); idx.append(i); toks += n
        if batch:
            for j, v in zip(idx, embed_batch(client, tpm, rpm, batch, toks) or [None] * len(batch)):
                out[j] = v
        yield pd.Series(out)

def embed_missing(upserts, spark):
    cache = spark.table("omni.vector.embedding_cache").select("embed_key")
    todo = (upserts.select("embed_key", "content").dropDuplicates(["embed_key"])
            .join(cache, "embed_key", "left_anti")                       # cache hits cost nothing
            .repartition(CONCURRENT_TASKS)                               # caps concurrency
            .withColumn("vector", embed_udf("content")))
    # Materialise once. A cached DataFrame can be evicted and recomputed, which would call the API twice.
    todo.write.mode("overwrite").saveAsTable("omni.vector.embed_stage")
    todo = spark.table("omni.vector.embed_stage")
    (todo.filter("vector IS NOT NULL")
         .select("embed_key", F.lit(MODEL).alias("embedding_model"), F.lit(DIMS).alias("dimensions"),
                 "vector", F.current_timestamp().alias("created_at"))
         .createOrReplaceTempView("new_vectors"))
    spark.sql("""MERGE INTO omni.vector.embedding_cache c USING new_vectors n
                 ON c.embed_key = n.embed_key WHEN NOT MATCHED THEN INSERT *""")
    (todo.filter("vector IS NULL").select("embed_key")
         .join(upserts.select("embed_key", "chunk_id"), "embed_key")
         .select("embed_key", "chunk_id", F.lit(INDEX).alias("index_name"),
                 F.current_timestamp().alias("failed_at"), F.lit(MAX_ATTEMPTS).alias("attempts"))
         .write.mode("append").saveAsTable("omni.vector.embed_retry"))
```

Four choices in this code carry the lesson. `repartition(CONCURRENT_TASKS)` makes the concurrency a known number, so the bucket share is right. `max_retries=0` on the client stops the SDK from retrying behind your back with its own timing. `embed_batch` returns `None` instead of raising, so one stubborn batch never makes Spark re-run a whole partition. And the results are written to a staging table before anything reads them twice, because a recomputed DataFrame would call the model again.

### 5. Python: push to Azure AI Search and read every per-document status

```python
import json, requests

SEARCH = os.environ["SEARCH_ENDPOINT"]          # https://srch-omni-prod.search.windows.net
API_VERSION = "2026-10-01"
CONTENT_BATCH, FIELD_BATCH = 400, 1000          # size by bytes: about 14 KB per content document

def to_action(r) -> dict:
    if r.action == "delete":
        return {"@search.action": "delete", "chunk_id": r.chunk_id}
    if r.action == "merge":                     # volatile fields only, never resurrect a deleted doc
        return {"@search.action": "merge", "chunk_id": r.chunk_id, "price_usd": r.price_usd,
                "price_gbp": r.price_gbp, "in_stock": r.in_stock, "status": r.status}
    return {"@search.action": "mergeOrUpload", "chunk_id": r.chunk_id, "product_id": r.product_id,
            "section": r.section, "content": r.content, "content_vector": list(r.vector),
            "content_hash": r.content_hash, "source_version": r.source_version,
            "source_commit_ts": r.source_commit_ts.isoformat() + "Z",
            "chunker_version": CHUNKER_VERSION, "embedding_model": f"{MODEL}@{DIMS}"}

def post_batch(session, cred, docs: list) -> list:
    url = f"{SEARCH}/indexes/{INDEX}/docs/index?api-version={API_VERSION}"
    pending, results = docs, []
    for attempt in range(MAX_ATTEMPTS):
        token = cred.get_token("https://search.azure.com/.default").token
        resp = session.post(url, json={"value": pending}, timeout=120,
                            headers={"Authorization": f"Bearer {token}"})
        if resp.status_code in (429, 503):
            time.sleep(random.uniform(0, min(60.0, 2.0 * (2 ** attempt))))
            continue
        resp.raise_for_status()                             # 200 or 207 from here on
        by_key = {d["chunk_id"]: d for d in pending}
        retry = []
        for item in resp.json()["value"]:
            doc = by_key[item["key"]]
            if item["status"]:
                results.append((item["key"], doc["@search.action"], "ok"))
            elif doc["@search.action"] == "merge" and item["statusCode"] == 404:
                results.append((item["key"], "merge", "gone"))      # deleted meanwhile: fine
            elif item["statusCode"] in (409, 422, 503):
                retry.append(doc)                                   # transient for this key
            else:
                results.append((item["key"], doc["@search.action"], f"error {item['statusCode']}"))
        if not retry:
            return results
        pending = retry
        time.sleep(random.uniform(0, 2.0 * (2 ** attempt)))
    return results + [(d["chunk_id"], d["@search.action"], "gave up") for d in pending]

def push_partition(pdf_iter):
    session, cred = requests.Session(), get_service_credential()
    for pdf in pdf_iter:
        rows = list(pdf.itertuples(index=False))
        size = FIELD_BATCH if all(r.action == "merge" for r in rows) else CONTENT_BATCH
        out = []
        for i in range(0, len(rows), size):
            out += post_batch(session, cred, [to_action(r) for r in rows[i:i + size]])
        yield pd.DataFrame(out, columns=["chunk_id", "action", "outcome"])
```

Each micro-batch pushes in a fixed order: content upserts first, then field merges for every chunk of the touched products (so a brand-new chunk gets its price seconds after it lands), then deletes. The outcomes come back as a DataFrame. Only rows with `outcome = 'ok'` (or `gone` for merges and deletes) update the registry, with a Delta `MERGE` keyed on `(index_name, chunk_id)`. The index write happens first and the registry write second, so a failure between the two leaves the registry *behind* the index, which the next run or the reconciliation job repairs by re-pushing the same document. The opposite order would leave the registry claiming a write that never happened.

### 6. The products-v2 index definition (REST, 2026-10-01)

```json
{
  "name": "products-v2",
  "fields": [
    { "name": "chunk_id", "type": "Edm.String", "key": true, "filterable": true },
    { "name": "product_id", "type": "Edm.Int64", "filterable": true, "sortable": true },
    { "name": "section", "type": "Edm.String", "filterable": true, "facetable": true },
    { "name": "category", "type": "Edm.String", "filterable": true, "facetable": true },
    { "name": "region", "type": "Collection(Edm.String)", "filterable": true },
    { "name": "content", "type": "Edm.String", "searchable": true },
    { "name": "content_vector", "type": "Collection(Edm.Single)", "searchable": true,
      "retrievable": false, "dimensions": 1024, "vectorSearchProfile": "hnsw-cosine" },
    { "name": "price_usd", "type": "Edm.Double", "filterable": true, "sortable": true },
    { "name": "price_gbp", "type": "Edm.Double", "filterable": true, "sortable": true },
    { "name": "in_stock", "type": "Edm.Boolean", "filterable": true },
    { "name": "status", "type": "Edm.String", "filterable": true },
    { "name": "content_hash", "type": "Edm.String", "filterable": true },
    { "name": "source_version", "type": "Edm.Int64", "filterable": true, "sortable": true },
    { "name": "source_commit_ts", "type": "Edm.DateTimeOffset", "filterable": true, "sortable": true },
    { "name": "chunker_version", "type": "Edm.String", "filterable": true },
    { "name": "embedding_model", "type": "Edm.String", "filterable": true }
  ],
  "vectorSearch": {
    "algorithms": [
      { "name": "hnsw-1", "kind": "hnsw",
        "hnswParameters": { "m": 4, "efConstruction": 400, "efSearch": 500, "metric": "cosine" } }
    ],
    "profiles": [ { "name": "hnsw-cosine", "algorithm": "hnsw-1" } ]
  }
}
```

The HNSW values are the documented defaults; tuning, semantic configuration and compression are RAG-track decisions. The pipeline needs `product_id` sortable and filterable for reconciliation paging, and every control field present.

### 7. PostgreSQL: pgvector upsert and delete with a version guard

```sql
CREATE EXTENSION IF NOT EXISTS vector;
CREATE SCHEMA IF NOT EXISTS loyalty_ai;

CREATE TABLE IF NOT EXISTS loyalty_ai.offer_chunks (
  chunk_id         text         PRIMARY KEY,
  offer_id         bigint       NOT NULL,
  content          text         NOT NULL,
  content_hash     char(64)     NOT NULL,
  embedding        vector(1024) NOT NULL,
  embedding_model  text         NOT NULL,
  source_version   bigint       NOT NULL,
  updated_at       timestamptz  NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS offer_chunks_hnsw
  ON loyalty_ai.offer_chunks USING hnsw (embedding vector_cosine_ops);
CREATE INDEX IF NOT EXISTS offer_chunks_offer ON loyalty_ai.offer_chunks (offer_id);

-- Volatile fields live apart from the vectors, so updating them never touches HNSW.
CREATE TABLE IF NOT EXISTS loyalty_ai.offer_state (
  offer_id        bigint      PRIMARY KEY,
  is_active       boolean     NOT NULL,
  member_tier     text        NOT NULL,
  ends_at         timestamptz,
  source_version  bigint      NOT NULL
);

-- One micro-batch, one transaction. The client COPYs into the two staging tables first.
BEGIN;

INSERT INTO loyalty_ai.offer_chunks AS t
       (chunk_id, offer_id, content, content_hash, embedding, embedding_model, source_version)
SELECT  chunk_id, offer_id, content, content_hash, embedding, embedding_model, source_version
FROM    stage_offer_chunks
ON CONFLICT (chunk_id) DO UPDATE
   SET content         = EXCLUDED.content,
       content_hash    = EXCLUDED.content_hash,
       embedding       = EXCLUDED.embedding,
       embedding_model = EXCLUDED.embedding_model,
       source_version  = EXCLUDED.source_version,
       updated_at      = now()
 WHERE t.source_version < EXCLUDED.source_version;         -- newest writer wins, even when
                                                           -- the text is unchanged: the version
                                                           -- must advance so stale retries lose

DELETE FROM loyalty_ai.offer_chunks AS t
USING  stage_offer_tombstones AS d
WHERE  t.chunk_id = d.chunk_id
  AND  t.source_version <= d.source_version;                -- a stale tombstone deletes nothing

COMMIT;
```

The `WHERE` on the `DO UPDATE` does two jobs: it refuses older versions, and it skips rows whose text has not changed, so an unchanged row does not create a dead tuple and HNSW work for nothing.

### 8. PySpark: the nightly reconciliation job

```python
RANGE = 5_000                                   # product IDs per query stream; size so each stays under the paging limit

def read_index_range(pdf_iter):
    session, cred = requests.Session(), get_service_credential()
    url = f"{SEARCH}/indexes/{INDEX}/docs/search?api-version={API_VERSION}"
    for pdf in pdf_iter:
        rows = []
        for lo in pdf["lo"]:
            skip = 0
            while True:
                token = cred.get_token("https://search.azure.com/.default").token
                body = {"search": "*", "filter": f"product_id ge {lo} and product_id lt {lo + RANGE}",
                        "select": "chunk_id,product_id,content_hash,source_version",
                        "orderby": "product_id asc", "top": 1000, "skip": skip}
                page = session.post(url, json=body, timeout=120,
                                    headers={"Authorization": f"Bearer {token}"}).json()["value"]
                rows += [(d["chunk_id"], d["product_id"], d["content_hash"], d["source_version"]) for d in page]
                if len(page) < 1000:
                    break
                skip += 1000
        yield pd.DataFrame(rows, columns=["chunk_id", "product_id", "idx_hash", "idx_version"])

max_id = spark.table("omni.silver.products").agg(F.max("product_id")).first()[0]
ranges = spark.range(0, max_id + RANGE, RANGE).withColumnRenamed("id", "lo").repartition(32)
in_index = ranges.mapInPandas(read_index_range,
            "chunk_id string, product_id long, idx_hash string, idx_version long")

expected = (spark.table("omni.vector.chunk_registry")
            .filter((F.col("index_name") == INDEX) & (F.col("state") == "indexed")))

diff = (expected.join(in_index.drop("product_id"), "chunk_id", "full_outer")
        .withColumn("drift",
            F.when(F.col("idx_hash").isNull(), "missing_in_index")
             .when(F.col("content_hash").isNull(), "orphan_in_index")
             .when(F.col("idx_hash") != F.col("content_hash"), "hash_mismatch")
             .when(F.col("idx_version") != F.col("source_version"), "version_mismatch"))
        .filter("drift IS NOT NULL"))

diff.write.mode("overwrite").saveAsTable("omni.vector.reconcile_findings")
summary = {r["drift"]: r["count"] for r in diff.groupBy("drift").count().collect()}
total = expected.count()
drift_ratio = sum(summary.values()) / max(total, 1)
print(json.dumps({"index": INDEX, "summary": summary, "drift_ratio": drift_ratio}))
if drift_ratio > 0.0005:
    raise RuntimeError(f"Drift {drift_ratio:.4%} above 0.05% on {INDEX}; repair queued, paging owner")
```

A repair task turns orphans into deletes and rebuilds missing or mismatched chunks from silver and the cache, so repairs rarely call the model. Raising at the end fails the run on purpose, which pages the owner.

### 9. Bicep: identity, not keys

```bicep
// Shape only: check the current API versions and role definition IDs before use.
param searchName string = 'srch-omni-prod'
param openAiName string = 'aoai-omni-prod'
@description('Principal ID of the managed identity on the Databricks access connector')
param connectorPrincipalId string

resource search 'Microsoft.Search/searchServices@2025-05-01' existing = {
  name: searchName
}
resource aoai 'Microsoft.CognitiveServices/accounts@2024-10-01' existing = {
  name: openAiName
}

var searchIndexDataContributor = '8ebe5a00-799e-43f5-93ac-243d3dce84a7'
var cognitiveServicesOpenAIUser = '5e0bd9bd-7b93-4f28-af87-19fc36ad61bd'

resource pushToSearch 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(search.id, connectorPrincipalId, searchIndexDataContributor)
  scope: search
  properties: {
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', searchIndexDataContributor)
    principalId: connectorPrincipalId
    principalType: 'ServicePrincipal'
  }
}

resource callEmbeddings 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(aoai.id, connectorPrincipalId, cognitiveServicesOpenAIUser)
  scope: aoai
  properties: {
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', cognitiveServicesOpenAIUser)
    principalId: connectorPrincipalId
    principalType: 'ServicePrincipal'
  }
}
```

The search service itself is deployed with API keys disabled (`disableLocalAuth: true`) and a private endpoint, and the Azure OpenAI account with local authentication disabled. Network isolation for both is covered in [Private endpoints and the DNS trap](#az-private-endpoints-dns).

### 10. The freshness canary

```sql
-- Azure SQL, every 5 minutes, from a tiny scheduled job with its own managed identity.
UPDATE dbo.ProductPrices
SET    price_usd  = 100.00 + DATEPART(MINUTE, SYSUTCDATETIME()) / 100.0,
       updated_at = SYSUTCDATETIME()
WHERE  product_id = 999999001;              -- hidden canary, excluded from every customer filter
```

A second canary edits the hidden product's description once an hour, which exercises the slower path through chunking, hashing and embedding against its 60-minute SLA. The probe queries `products-v2` with `filter=product_id eq 999999001` and `select=price_usd` every 10 seconds until the new value appears, and sends the elapsed seconds to Log Analytics as `vector_freshness_seconds`. The alert fires when the 15-minute p99 exceeds 300 seconds. When the canary is late and every component looks healthy, the gap between components is where you look first.

### Production checklist

- [ ] Volatile facts (price, stock, promotions, delivery terms) are **fields**, never embedded text, and the chatbot quotes money from a live tool call.
- [ ] The vector job reads **silver's Change Data Feed**, not the source databases, and collapses to the latest change per key in each micro-batch.
- [ ] Silver applies source **deletes** as real deletes or tombstone flags that appear in the change feed.
- [ ] Chunk IDs are **structural** and valid AI Search keys; the chunker is **deterministic** and versioned; unchanged **content hashes** never reach the model.
- [ ] An **embedding cache** de-duplicates boilerplate, and **orphan detection** deletes vanished chunks.
- [ ] Every document carries its versions, and every writer (backfills too) enforces **newest-writer-wins**.
- [ ] Field-only updates use `merge`; per-document statuses are read, and the registry is written after the index.
- [ ] Concurrency is fixed by `repartition`, each worker has **token and request buckets**, 429s honour the retry hint with **full jitter**, SDK retries are off and failed batches go to a **retry table**.
- [ ] Freshness **SLAs per attribute** are written down, measured per document and **end to end with a canary**, and alerted.
- [ ] A **reconciliation** job compares keys, hashes and versions nightly and pages above 0.05% drift.
- [ ] Model or schema changes go to a **new index** with backfill on a separate deployment, dual-write, shadow evaluation and a config-flag cutover.
- [ ] Azure OpenAI and Azure AI Search use **managed identity**, with local auth disabled and private endpoints.
- [ ] Embedding spend is tagged to the owning team and appears in the chargeback report.

## War stories

> **War story:** *The recall that came back.* Two weeks after the new pipeline went live, the BaseCamp Lite tent reappeared in chatbot answers for about four minutes. A `products-v2` backfill task, started before the recall tombstone, finished late and pushed the tent's chunks after the live job had deleted them, without checking the registry. **Lesson:** every writer to an index, including one-off backfills and repair jobs, goes through the same registry version guard. There is no such thing as a write path that is too temporary to need it. A recall canary now runs every minute.

> **War story:** *The polite cluster that was too polite.* After the token buckets went in, a Black Friday catalogue load took eleven hours instead of the expected three. Nobody had changed `CONCURRENT_TASKS` from 16 when the job's cluster was resized from 16 to 4 cores, so only 4 tasks ran at a time, each still holding a 1/16 share of the quota. The pipeline used a quarter of what it paid for. **Lesson:** derive the concurrency from the cluster (or set it in one place with the cluster size) and alert on **quota utilisation**, not just on 429s. Under-using a quota is a cost and freshness bug too.

> **War story:** *The hash that changed every night.* A month after go-live, Swati's daily report showed embedding tokens creeping back up: 40 million one day, 90 million the next. Every specification chunk for every product was re-embedding daily. The specifications came from a JSON column in Azure SQL, and the chunker rendered them by iterating over a dictionary built from a set of attribute names. Set ordering in Python is not stable across processes for strings, so "Weight: 1.9 kg, Packed size: 46 x 15 cm" became "Packed size: 46 x 15 cm, Weight: 1.9 kg" on a different executor, and the hash changed while the meaning did not. **Lesson:** a content hash is only as good as the determinism of the text it hashes. Sort keys, fix number formats, pin the chunker version, and alert when the share of changed hashes per run jumps above its normal band.

## Interview corner

More vector-sync scenarios are in [Interview bank · Tier 3](#de-interview-tier3).

**Q1. Your RAG chatbot quotes stale prices and the team wants to re-embed hourly instead of nightly. What do you say?**

Faster re-embedding treats the symptom and multiplies the cost. Price is a volatile fact, not meaning, so it leaves the embedded text and becomes a filterable field updated by `merge` within minutes, driven by silver's Change Data Feed, with no embedding call. Money is quoted from the pricing system via a tool. Then content hashing so text edits re-embed only changed chunks, and a canary to measure freshness end to end.

**Q2. How do you make sure deleted products disappear from a vector index?**

Make deletion an event, not an absence. Silver keeps a tombstone (a soft-delete flag or a real delete that shows in the Change Data Feed); the vector job turns it into `delete` actions for every chunk ID the registry says that product has; and the registry remembers the tombstone with its version so a late upsert cannot resurrect it. I also delete orphaned chunks when a live product's chunking shrinks, use `merge` rather than `mergeOrUpload` for field updates so a price change cannot recreate a deleted document, and run nightly reconciliation that finds anything still in the index but unknown to the registry. Recalls get a tighter SLA and their own canary.

**Q3. Thirty-two Spark tasks are calling one embedding deployment and you're drowning in 429s. Walk me through the fix.**

Unco-ordinated concurrency plus synchronised retries. I fix concurrency with `repartition(n)` and give each task token and request buckets sized to `quota x 0.8 / n`, created once per task in an iterator pandas UDF. On a 429 I honour `retry-after-ms`, back off with full jitter and cut the worker's rate by about 20%, recovering slowly (AIMD). SDK retries off; failed batches parked in a retry table, because a Spark task retry re-embeds the whole partition. A shared deployment also gets an API Management token-limit gate. And first, content hashing, so most chunks never reach the API.

**Q4. You need to move from ada-002 to text-embedding-3-large. How?**

A new index, because vectors from different models are not comparable. Note the silver version, de-duplicate by content hash, backfill unique chunks on a separate deployment, replay the change feed from that version and dual-write both indexes. Reconcile the new one, run the golden questions against both, cut over by configuration, keep v1 written for a week for rollback, then retire it. Use the rebuild to fix keys, fields and compression too.

## Check your understanding

**1. Why does a nightly `mergeOrUpload` of every chunk leave recalled products in the index?**

<details><summary>Answer</summary>

It only adds and overwrites documents it sends. A deleted product isn't sent, so its chunks are never touched. Only an explicit `delete`, driven by a tombstone, or a fresh index removes it.

</details>

**2. A price changes. How many embedding calls should that cost, and why?**

<details><summary>Answer</summary>

None. Price is a volatile fact kept in filterable fields, updated with `merge`. Its meaning doesn't change, so the vector doesn't either, and the chatbot quotes prices from the live pricing tool anyway.

</details>

**3. Which Azure AI Search action do you use for a stock update, and what goes wrong with `mergeOrUpload` instead?**

<details><summary>Answer</summary>

`merge`. If the product was deleted moments earlier, `merge` fails for that key, which you ignore. `mergeOrUpload` would recreate the document with a stock field and no content or vector: a ghost.

</details>

**4. Sixteen tasks share a 1,000,000 TPM deployment with 0.8 headroom. What is each task's share, and what should a task do on a 429 with `retry-after-ms: 3000`?**

<details><summary>Answer</summary>

50,000 TPM each. On the 429 it waits at least 3 seconds (longer if its jittered backoff says so), cuts its refill rate by about 20% and recovers slowly in quiet minutes.

</details>

**5. You're moving from `text-embedding-ada-002` to `text-embedding-3-large`. Why can't you update the existing index in place?**

<details><summary>Answer</summary>

Vectors from different models live in different spaces and can't be compared, so a half-migrated index returns nonsense. Build a new index, backfill unique chunks, replay changes, dual-write, test against golden questions and cut over by configuration.

</details>

**6. Every component dashboard is green, but the freshness canary takes 9 minutes against a 5-minute SLA. Where do you look?**

<details><summary>Answer</summary>

Between the components. The canary's per-step timestamps show which hop grew: CDC into bronze, silver's commit, the vector job's micro-batch interval or the index's own refresh. Green components with a late canary usually means a queue or schedule between them.

</details>

## Key takeaways

1. **A vector index is a derived table.** Give it inserts, updates and deletes from a change stream, not a nightly rebuild.
2. **Do not embed volatile facts.** Price, stock and promotions are fields updated in minutes by `merge`; the system of record answers money questions.
3. **Hash before you embed.** Normalise, hash per chunk with structural IDs, and cache vectors by content and model. Most changes never reach the model.
4. **Make deletes explicit.** Tombstones in silver, deletes by key in the index, orphan detection per product, and a registry that remembers.
5. **Version everything and guard ordering.** Every write path, backfills included, goes through newest-writer-wins.
6. **Share the quota on purpose.** Fixed concurrency, per-worker token buckets, honoured retry hints, jittered backoff, parked failures.
7. **Promise freshness per attribute and measure it end to end** with a canary.
8. **Reconcile nightly.** Every incremental pipeline drifts; the aisle walk catches it.
9. **Change models with a new index**, a dual-write window, a quality gate and a one-line rollback.

## Sources

- Microsoft Learn: [Add, update or delete documents in Azure AI Search (indexing actions)](https://learn.microsoft.com/azure/search/search-howto-reindex) and [Documents - Index REST API](https://learn.microsoft.com/rest/api/searchservice/documents/)
- Microsoft Learn: [Create a vector index in Azure AI Search](https://learn.microsoft.com/azure/search/vector-search-how-to-create-index) and [Vector search ranking](https://learn.microsoft.com/azure/search/vector-search-ranking)
- Microsoft Learn: [Azure AI Search service limits](https://learn.microsoft.com/azure/search/search-limits-quotas-capacity)
- Microsoft Learn: [Change and deletion detection using indexers](https://learn.microsoft.com/azure/search/search-howto-create-indexers) and [Integrated vectorization](https://learn.microsoft.com/azure/search/vector-search-integrated-vectorization)
- Microsoft Learn: [Azure OpenAI models sold directly by Azure, embedding models](https://learn.microsoft.com/azure/foundry/foundry-models/concepts/models-sold-directly-by-azure) and [Model retirement schedule](https://learn.microsoft.com/azure/foundry/openai/concepts/model-retirement-schedule)
- Microsoft Learn: [Azure OpenAI API version lifecycle and the v1 API](https://learn.microsoft.com/azure/foundry/openai/api-version-lifecycle) and [Azure OpenAI quotas and limits](https://learn.microsoft.com/azure/ai-foundry/openai/quotas-limits)
- Microsoft Learn: [Azure Database for PostgreSQL extension versions](https://learn.microsoft.com/azure/postgresql/extensions/concepts-extensions-versions) and [How to use pg_diskann](https://learn.microsoft.com/azure/postgresql/extensions/how-to-use-pgdiskann)
- Databricks documentation: [Use Delta Lake change data feed](https://learn.microsoft.com/azure/databricks/delta/delta-change-data-feed) and [pandas user-defined functions](https://learn.microsoft.com/azure/databricks/udf/pandas)
- Databricks documentation: [Lakeflow Jobs](https://learn.microsoft.com/azure/databricks/jobs/) and [Unity Catalog service credentials](https://learn.microsoft.com/azure/databricks/connect/unity-catalog/cloud-services/service-credentials)
- Databricks documentation: [Mosaic AI Vector Search](https://learn.microsoft.com/azure/databricks/generative-ai/vector-search)
- Apache Spark: [Structured Streaming programming guide](https://spark.apache.org/docs/latest/streaming/index.html) and [Arrow and pandas UDFs in PySpark](https://spark.apache.org/docs/latest/api/python/tutorial/sql/arrow_pandas.html)
- Delta Lake: [Change data feed](https://docs.delta.io/latest/delta-change-data-feed.html)
- pgvector: [README and CHANGELOG](https://github.com/pgvector/pgvector)
- PostgreSQL documentation: [INSERT ... ON CONFLICT](https://www.postgresql.org/docs/current/sql-insert.html)
- OpenAI: [tiktoken](https://github.com/openai/tiktoken)
- AWS Architecture Blog: [Exponential backoff and jitter](https://aws.amazon.com/blogs/architecture/exponential-backoff-and-jitter/) (the full-jitter analysis applies to any rate-limited API)
- Qdrant and Pinecone documentation on upserts and deletes (check the current versions before relying on any detail)
