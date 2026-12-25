---
title: Chapter 7 · Production vector data pipelines
track: Data Engineering and Data Platforms
date: 2026-12-02
summary: Why a nightly "re-embed everything" job quotes yesterday's prices, wastes tokens and keeps deleted products alive. Then how to replace it with an AI ingestion pipeline that handles only changes, using CDC, content hashing, tombstones and versioning, embedding spread across Azure Databricks with per-worker rate limiting, idempotent upserts and deletes into Azure AI Search and pgvector, freshness SLAs, reconciliation jobs and a zero-downtime migration from products-v1 to products-v2.
---

"The TrailMax is a great tent for two, and it's only $189!" says the chatbot. The answer is friendly and quick. It's also yesterday's price, and the customer has the shop page open next to it.

After this chapter, you can keep an AI search index in step with your real data: new prices in minutes, deleted products really gone, and no work for text that didn't change.

## Learning objectives

After reading this page, you'll be able to:

- Explain why a vector index is a derived table.
- Feed inserts, updates and deletes from a change stream.
- Use content hashing to skip text that didn't change.
- Set and check a freshness promise for each kind of data.
- Move to a new index without downtime.

## In short

A vector index is **a derived table** (a table built from other data). It is a copy of your product catalogue, your loyalty offers and your store policies. The copy is cut into chunks (small pieces) and turned into numbers.

It goes out of date as soon as the source changes. So, like any derived table, it needs inserts, updates and deletes, not a full rebuild every night.

RAG (retrieval-augmented generation) means the model first looks up your data, then answers. Most teams build their first RAG index as a script that rewrites everything once a night. That works for 2,000 products. At 400,000 it fails in three ways at once. OmniRetail hit all three in month 6:

- **Staleness:** prices change during the day. The index only learns at night, if the job finishes.
- **Cost and throttling** (the service slowing you down): hundreds of millions of tokens a night, mostly on unchanged text. Half the run is spent waiting on HTTP 429 ("too many requests") errors.
- **Ghosts:** a job that only upserts (adds or updates) never deletes. So recalled products stay in answers.

The fix uses the same rules you used for `gold.fact_sales`, now for vectors:

- **Change detection:** CDC (change data capture) into silver, then Delta's Change Data Feed. Only changed rows move on.
- **Content hashing** (a short fingerprint of the text): unchanged chunk text never goes to the embedding model.
- **Fast-changing fields kept apart:** price and stock are filterable fields. `merge` updates them. They are never embedded.
- **Tombstones** (delete markers): a delete in the source becomes a clear delete in the index.
- **Versioning:** every chunk records its source version, chunker and model. So an older write that arrives late is refused.
- **Rate-limited embedding:** Spark splits the work. A token bucket (a speed limiter) on each worker keeps the cluster under quota. Random retry waits handle the 429s.
- **Reconciliation:** a separate job compares index and source, and repairs differences.

Key facts to remember (as of December 2026):

- The current GA REST API for Azure AI Search is **`2026-10-01`**. An indexing batch holds at most **1,000 documents** and **16 MB**. Document actions are `upload`, `merge`, `mergeOrUpload` and `delete`.
- Azure OpenAI embedding models (`text-embedding-3-small`, `text-embedding-3-large`, `text-embedding-ada-002`) accept up to **2,048 inputs per call** and about **8K tokens per input**. You **cannot upgrade** between embedding models; changing model means re-embedding everything. All four OpenAI embedding versions retire on **2028-02-09**.
- **pgvector 0.8.7** is current on Azure Database for PostgreSQL flexible server; HNSW on the `vector` type is limited to 2,000 dimensions.

> 🔗 **Deep dive:** this chapter is about the *pipeline*, not the search theory. For more:
>
> - How to cut documents into chunks: [Chunking strategies and metadata enrichment](#rag-chunking).
> - What an embedding is, which model to choose and how HNSW works: [Embeddings and vector index internals](#rag-embeddings-indexes).
> - Hybrid search and reranking: [Hybrid search, query transformation and reranking](#rag-hybrid-rerank).
> - Showing each user only what they may see (security trimming): [Conversational memory, multi-tenancy and security-trimmed RAG](#rag-memory-security).
>
> The Azure AI Playbook's [Step 13: freshness and operations](#azure-rag-search/h-step-13-freshness-and-operations) is a one-page version of the problem this chapter solves at large scale.

## Words you need

| Word | Simple meaning |
|---|---|
| Embedding | A list of numbers that stands for the meaning of some text |
| Vector index | A store that finds text with a similar meaning, using those numbers |
| Chunk | A small piece of a longer text |
| Token | A small part of a word. Models charge per token. |
| RAG | The model looks up your data first, then answers |
| CDC | Change data capture: reading only what changed in a database |
| Upsert | Add the row if it is new, update it if it exists |
| Tombstone | A marker that says "this was deleted" |
| Hash | A short fingerprint of some text. Same text gives the same hash. |
| Idempotent | Safe to repeat. Doing it twice gives the same result as once. |
| HTTP 429 | The error that means "too many requests, slow down" |
| Jitter | A small random extra wait, so clients do not all retry together |
| Drift | Differences that slowly appear between the index and the source |
| SLA | A promise about how fast or how reliable something is |


## The 6:00 AM pipeline failure

Two screenshots start this story. The first idea for a repair sounds sensible. Watch how little it would change.

### Month 6, Monday 6:00 AM: the price check

There was a forum post titled "OmniRetail's bot can't count". It showed two screenshots side by side. The left one was the chatbot: "The TrailMax 2-Person Tent is $189." The right one was the product page, the same evening: "$159, weekend offer." Under them, a customer wrote: "So which one is lying?" In fact, neither was lying. But one of them was reading an old copy.

It is 6:00 AM on the first Monday of month 6. **Nikhil** gets a message from the head of US customer service. On Sunday evening, a customer asked the OmniRetail chatbot the price of the TrailMax 2-Person Tent.

The bot said $189. The website said $159, because a weekend offer started at 9:00 AM on Saturday. The customer asked for the difference back and got it.

Then they posted the screenshots on a camping forum. By Monday, 214 more customers had done the same.

Nikhil owns the chatbot. In month 1 he built its first index, `products-v1` in Azure AI Search. It was a two-week prototype (test version) for 2,000 outdoor products. One notebook loaded the data:

1. Read every row from the product catalogue in Azure SQL.
2. Build one text blob per product: name, description, specifications, care instructions and **"Price: $189.00"**.
3. Split it into chunks, call the embedding model for every chunk, and push every chunk with `mergeOrUpload`.
4. Run nightly at 1:00 AM.

It worked very well. So the business added category after category, until it held the whole catalogue: about 400,000 active products in the US and the UK. Nobody changed the notebook, because nothing was broken.

> **Aha!** The notebook was a perfectly good prototype. Nikhil did nothing wrong by writing it. The real problem: the platform had no way to turn a prototype into a production system. Building that way is the system's job, so now it is your job.

### 7:40 AM: the run that never finished

You open the job history in Lakeflow Jobs with Nikhil and **Nisha**, the platform lead. The nightly run that should have updated Sunday's prices **had not finished**. It started at 1:00 AM on Sunday.

At 7:40 AM on Monday, thirty hours later, it was still running. Saturday's run had finished at 4:10 PM on Saturday. So most weekend chatbot answers came from an index built from Friday night's data.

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

*The prices were always right in Azure SQL. They were wrong in a copy that nobody treated as a copy.*

The job's driver log showed the problem in three lines, repeated tens of thousands of times:

```text
03:14:07 WARN  embed batch 18211 status=429 retry in 1s
03:14:08 WARN  embed batch 18212 status=429 retry in 1s
03:14:08 WARN  embed batch 18209 status=429 retry in 1s
```

Thirty-two Spark tasks were calling one embedding deployment as fast as they could. Each one retried after exactly one second. They throttled each other until almost nothing moved.

### 10:00 AM: the ghost tent

While you are still reading logs, **Rekha**, the governance and privacy lead, sends you a second complaint. A customer asked the bot for "a cheap tent for two". The bot suggested the **BaseCamp Lite**.

But OmniRetail had **recalled and stopped selling it in month 4**, because a pole broke. The product was deleted from the catalogue. It was still in `products-v1`, still used in answers, and still linked to a product page that returned 404.

You count. `products-v1` holds **2.47 million** documents. The catalogue, chunked the same way, should give **2.43 million**. About **38,000** documents belong to products that no longer exist. The notebook only ever called `mergeOrUpload`. It added and overwrote. It never removed anything.

> **Mini-challenge:** Nikhil's first idea is to switch the notebook from `mergeOrUpload` to `upload`, "so each night replaces everything cleanly". Does that remove the ghost tent?

<details><summary>Answer</summary>

No. `upload` replaces the documents the job **sends**. It never touches documents the job does not send.

The BaseCamp Lite is not in the catalogue now, so the notebook never sends it. Its chunks stay in the index, whichever of the two actions you use. To remove something that is gone from the source, you need one of these:

- an explicit `delete`, or
- a new index, built fresh, that you switch to.

</details>

### What the review found

On Tuesday you run a blameless review (find the cause, blame nobody). Nikhil, Nisha, **Suresh** (the DBA), **Seema** (FinOps, who watches cloud cost) and Rekha attend. You start it the way you start every review: "The notebook was the right tool for 2,000 products. The platform let it run unchanged at 400,000. We're fixing the platform."

The findings:

- **Everything is embedded again every night.** The catalogue gives about 2.4 million chunks of about 350 tokens each. That is about **840 million tokens per run**. Compare Sunday's chunk text with Saturday's: only about **0.4%** of chunks really changed.
- **Price is inside the text.** So a price change looks like a content change, even to a perfect pipeline that handles only changes.
- **No rate control.** Say the limit is 1 million tokens per minute (illustrative). Then 840 million tokens need **14 hours even with no waste**. The 32 tasks did not share a plan and retried after a fixed one second. They got less than half that speed.
- **No deletes.** Removed products stayed. So did chunks that should have gone when a description got shorter.
- **No versions and no freshness measure.** Nobody could say what produced a document. Nobody knew the index was 30 hours old until a customer told them.
- **A cost with no owner:** an illustrative **$6,500 per month** in tokens and cluster time. That is about a tenth of the $60K bill from [Chapter 6](#de-warehouse-showdown).

```mermaid
pie title What Sunday's 840 million embedding tokens were spent on
  "Chunks with identical text to Saturday" : 96.6
  "Chunks changed only by the embedded price line" : 3.0
  "Chunks whose real content changed" : 0.4
```

*96.6 per cent of the money bought nothing. Another 3 per cent was spent because of a design mistake: the price should not be in the text.*

### Why "a bigger quota" is the wrong fix

"Can't we ask for more quota?" says Nikhil. "And a bigger cluster?"

"I did the maths," says Seema. If you double the quota:

- the run takes half the hours,
- the bill stays the same,
- the index is still up to a day old,
- the ghost tent stays.

"So we'd be wrong twice as fast," says Nikhil.

The right question is the one you asked about `gold.fact_sales` in [Chapter 1](#de-elt-medallion): **what changed since last time, and what is the smallest correct action for each change?**

- A price change should update one numeric field on the affected documents within minutes, without calling the embedding model.
- A description edit should re-embed the one or two chunks whose text actually changed.
- A deleted product should delete exactly its chunks, and nothing else.
- A new embedding model should go into a new index, next to the old one. Then you switch over with no downtime.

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

*The whole chapter in one picture: for every change, pick the cheapest action that keeps the index correct.*

## Under the hood

Follow one change from the source database to the search index. On the way, it meets a fingerprint, a note about a delete, a version number and a bill.

> [!IMPORTANT]
> Deletes must be explicit. An upload only adds or overwrites what you send, so removed products stay in the index.

### A vector index is a materialised view with an expensive transform

**In plain English:** the index is a copy of your catalogue in a different shape. A copy must stay in step with the original. This copy costs a lot to remake.

Think of the index as the **shelf labels in a large shop**. Every product has a label with a picture, a description and a price. The nightly notebook was like a team that came at 1:00 AM.

They removed every label, printed them all again and put them back. They finished some time the next afternoon. By then, the prices at the till had changed twice.

They also printed labels for products the shop no longer sold, because nobody told them to stop.

A sensible shop works like this:

- The till system sends a **change slip** when something changes.
- If only the price changed, a staff member **replaces the price sticker**. They do not print a new label.
- If the description changed, they print **that one label** again.
- If a product is no longer sold, they **remove its label** and write it down, so nobody puts it back by mistake.
- Once a week, someone **walks through the shop with the stock list** and fixes anything that was missed.

Where this comparison fails: a shop label is simply right or wrong. An index document can have the right words and the wrong price. That is why this chapter handles the two separately.

In data terms, the index is a **materialised view** (a saved query result). Building it calls an embedding model, which is slow, rate-limited and billed per token. Every design choice in this chapter comes from that fact.

"Would you rebuild a Delta table with 2.4 million rows to change 6,800 prices?" asks Nisha.

"Of course not," says Nikhil.

"Then we shouldn't do it to an index either."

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

*The target design. Only changed chunks go to Azure OpenAI. Everything else is normal data engineering that handles only changes.*

> **Boundary check:** because the index is a derived table, you can **rebuild** it. That does not make it **the source of truth**. It can never be more correct than silver. Anything that must be exactly right when asked (a price, a stock count at checkout) still comes from the system of record (the main database).

### Change detection: CDC in, Change Data Feed out

**In plain English:** do not ask the source databases for changes a second time. Silver already knows them. Delta's Change Data Feed lets the vector job read silver's own list of changes.

You already built change capture in [Chapter 2](#de-oltp-ingestion):

- Azure SQL's built-in CDC reads the transaction log into change tables.
- PostgreSQL's logical replication streams the decoded WAL (its change log) through a replication slot.
- Neither one runs the `SELECT * FROM Orders` that used to lock production.

Whichever method you chose, CDC events land in bronze and are merged into silver tables. How log-based capture and replication slots work inside is in [Step 4: change capture and replication](#db-cloud-migrations/h-step-4-change-capture-and-replication) in the Databases track. This chapter starts one step later.

The vector pipeline must **not** read CDC from the source databases a second time. "One reader per log, and the data platform owns it," says Suresh. "A second replication slot just for the AI team doubles the load."

In PostgreSQL, it also makes the database keep more WAL if that reader falls behind. So the vector pipeline reads **silver's Delta Change Data Feed (CDF)**.

CDF is Delta's own change log. Turn it on with `delta.enableChangeDataFeed = true`. Then every commit records:

- the inserted rows,
- the updated rows, before and after (pre-image and post-image),
- the deleted rows.

Each row is tagged with `_change_type`, `_commit_version` and `_commit_timestamp`. A streaming reader saves its position in a checkpoint. Think of a shop. The till writes each change slip once. The office writes them in the stock book. Every department reads **the stock book's change list**, not the till.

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

*The vector job never touches Azure SQL. It reads silver's change list. That list already has the commit version, which the job uses to put changes in order.*

Three details are important:

- **Combine changes before you act.** A sale can change the same product's price three times in one minute. One micro-batch (small group of rows) may hold all three. For each key, keep only the row with the highest `_commit_version`. Acting on all three wastes work. Acting on them in the wrong order is a bug.
- **Silver must really delete.** CDF can only report a delete if silver deleted the row, or marked it with a tombstone flag (see below). If silver's merge ignored source deletes, the vector index can never know about them. This was half of the ghost-tent problem. Silver had `is_active`, but the notebook read the base table, not the flag.
- **Keeping old files is a promise.** `VACUUM` with the default 7-day retention removes older CDF files. If the vector job is stopped for longer than that, it must compare everything against the registry. Write down that plan before you need it.

> **Boundary check:** the CDF is only as complete as silver. It reports what silver committed, in commit order, while the files are kept. It cannot see a delete that silver never applied, or a change older than the retention time.

**Edge cases and exceptions:**

- **Updates that change nothing.** A `MERGE` can rewrite a row with the same values. It still creates pre-image and post-image rows. This does no harm here, because hashing removes them. But it makes "changes per batch" numbers look bigger.
- **Breaking schema changes.** Renaming or dropping a column in silver can stop a streaming CDF reader at that version. Plan silver schema changes with the vector job's owner before you make them.
- **The table is replaced.** If silver is dropped and created again, commit versions start again. The reader's checkpoint then points at a table that no longer exists. Treat that as a full rebuild, not a restart.

> **Mini-challenge:** One micro-batch holds three price updates for product 10452, at commit versions 88410, 88412 and 88411 (the third arrived late in the batch). Which one should the job act on? What happens if it processes all three in file order?

<details><summary>Answer</summary>

Act only on 88412, the highest commit version, after you combine by key. If you process all three in file order, the index ends with 88411's price. That is an older value written last. Combining first is correct, and also cheaper (one merge, not three).

</details>

### Split what changes often from what carries meaning

**In plain English:** embed the words that describe what a product **is**. Keep facts that change every hour (price, stock) in plain fields next to them.

**An everyday example:** a restaurant prints its menu once a season. It writes the day's specials and prices on a chalkboard. Nobody reprints the menu because the price of fish went up.

Where this comparison fails: a diner reads both at once. The chatbot must be told never to quote the chalkboard from memory, and to ask the till.

Before hashing anything, fix the design mistake behind the price problem: **do not embed facts that change often**.

An embedding captures *meaning*. "Lightweight two-person tent" means the same at $189 and at $159. Putting "189" in the text only makes sure the vector is wrong when the price changes. Stock, delivery estimates and sale banners are the same. Split every product's fields like this:

| Kind | Examples | Where it lives in the index | How it is updated | Freshness target |
|---|---|---|---|---|
| **Semantic** | name, description, specifications, care, warranty text | `content` and `content_vector` | re-chunk, re-hash, re-embed only on text change | 60 minutes |
| **Volatile** | price per market, stock, status | filterable fields: `price_usd`, `price_gbp`, `in_stock`, `status` | `merge` of those fields only, no embedding call | 5 minutes |
| **Identity and control** | product ID, region, status, versions, hashes | filterable or retrievable metadata | written with every change | same as the change |

These fast-changing fields stay in the index for filtering ("tents under $200 in stock"). But the bot never **quotes** a price from the index. It calls the live pricing API as a tool ([Tool calling, MCP and structured workflows](#rag-tool-calling)). *The system of record answers money questions. The index answers "which products".*

> **Aha!** Removing "Price: $189.00" from the chunk text helped freshness more than any pipeline work. The 6,800 price changes on Saturday morning would have used **zero** embedding tokens. They would have reached the index in under a minute as a field merge.

> **Boundary check:** the split only works if the source keeps meaning and fast-changing facts apart. A merchandiser may write "now only $159!" in the description. That puts the price back into the embedding, and no pipeline can tell.

**Edge cases and exceptions:**

- **Filters see slightly old prices.** "Tents under $200" filters on the indexed `price_usd`, which may be up to five minutes old. That is fine for finding candidates. The quoted price still comes from the live tool.
- **Fast-changing words that also carry meaning.** "Waterproof" is meaning. "On sale" changes often. "Limited edition" is both. Decide phrase by phrase, write the rule in the description contract (the agreed rules for that text), and let a quality check flag the rest.

### Content hashing: the cheapest embedding is the one you skip

**In plain English:** before you pay to embed a chunk, take a fingerprint of its text. If it matches last time's fingerprint, the meaning is the same, so the old vector is still right.

**An everyday example:** a safety seal on a jar. You do not open and taste every jar. You check that the seal is the one you put on.

Where this comparison fails: someone can fake a seal. A SHA-256 hash, in practice, never matches two different texts by accident. Its real weakness is the opposite.

It also changes when the text changes in ways that **do not** matter. That is why you normalise (clean up) the text first.

Even without price and stock in the text, most CDC events do not change any chunk. Examples: a supplier-code fix, a re-save, a sync that only updates `last_modified`. A **content hash** answers "did this chunk's text change?" cheaply and exactly.

The steps:

1. **Normalise** the chunk text, so small differences with no meaning do not change the hash. Use Unicode NFC, turn runs of spaces into one, trim the ends, and use one line-ending style. Do **not** lowercase or remove punctuation. Those can change meaning, and the embedding model sees them.
2. **Hash** the clean text with SHA-256. Save the hex result as `content_hash`.
3. **Compare** it with the hash in the chunk registry for the same chunk ID. Same hash, no embedding.
4. **Store embeddings by hash and model**, not by chunk ID: `embed_key = sha256(content_hash + "|" + model + "|" + dimensions)`. The same text anywhere in the catalogue is embedded once.

Step 4 matters a lot. The same warranty paragraph is on about 31,000 products. A fabric-care paragraph is on 12,000. By chunk ID, that is 43,000 embedding calls. By content, it is two. [Caching and de-duplication](#azure-embeddings/h-8-caching-and-de-duplication) explains the idea for one app. At platform scale, the cache is a Delta table.

#### Stable chunk IDs

A **chunk ID** says *which* stored hash to compare with. IDs based on position (`10452-0`, `10452-1`...) move when you add a paragraph at the top. Then every comparison fails. For example, the old chunk 0 is now chunk 1, and the job compares it with a different text.

Base IDs on structure instead: product, section and number **within the section**, such as `10452-description-0`. AI Search keys allow only letters, digits, underscores, dashes and equals signs. Encode anything else with base64url.

How to cut and size chunks belongs to the RAG track ([Chunking strategies and metadata enrichment](#rag-chunking)). The pipeline only needs a chunker that is **deterministic**: same input and version, same chunks, byte for byte.

#### A worked example: product 10452 on Monday

Here is the TrailMax tent through one day of changes after the redesign. The hash starts are illustrative.

| Chunk ID | Section | Text, abridged | Hash Sunday | Hash Monday | Action |
|---|---|---|---|---|---|
| `10452-summary-0` | summary | "TrailMax 2-Person Tent. Freestanding, 1.9 kg..." | `3f9a1c07` | `3f9a1c07` | skip |
| `10452-specs-0` | specs | "Packed size 46 x 15 cm. Hydrostatic head..." | `8be2d4a1` | `8be2d4a1` | skip |
| `10452-description-0` | description | "Designed for fast pitching in wind..." | `51c0e9f3` | `51c0e9f3` | skip |
| `10452-description-1` | description | "...now with fully taped seams and..." | `c47a0b5e` | `a7d2b618` | **re-embed** |
| `10452-care-0` | care | "Dry fully before storing..." | `0d44ab92` | (section removed) | **delete** |
| `10452-warranty-0` | warranty | "Five-year frame warranty..." | (did not exist) | `e19f7c3d` | **embed**, but cache hit |
| (fields) | price | `price_usd` 189.00 to 159.00 | | | **merge** field, no embedding |

On Monday, CDF delivered **four** updates to product 10452. They were the price change, a merchandiser's re-save and the description edit. The fourth was a move from a care section to a warranty section. The old notebook would have embedded all five chunks again that night, as it did every night.

It would still have left `10452-care-0` in the index for ever. The new pipeline does three things:

- **one** embedding call (the edited description chunk; the warranty text is already in the cache from 31,000 other products),
- one field merge,
- one delete.

> **Mini-challenge:** The merchandising team wants to add "Free UK delivery over £50" as the last line of every UK product description. What happens to your embedding bill? How would you argue against it?

<details><summary>Answer</summary>

The last chunk of every UK description changes. So every one gets a new hash and a new embedding. That is a one-time cost of about one chunk per UK product. It is fine if you know it is coming and run it through the slow backfill path (bulk reload), not the 5-minute stream.

The better answer is to change the design. A delivery promise is a fact that changes and differs by market, exactly like price. Put it in a field (`delivery_note_gbp`) or in the chatbot's system prompt, not in the embedded text.

Set a contract on the description field ([Chapter 8](#de-quality-governance)): "no prices, promotions or delivery terms". Add a quality check that flags currency symbols in it.

</details>

> **Try this yourself:** Export yesterday's and today's chunk text for one category. Hash both after the clean-up above, and count how many hashes changed. On a quiet day, more than a few per cent means something is wrong: your chunker is not deterministic, or changing facts are still in the text.

> **Boundary check:** a hash tells you the text is the same, not the meaning. If you change the chunker, the clean-up step or the model, you cannot trust old hashes or cached vectors. That is why there are `chunker_version` and the model in `embed_key`. Raise them, and the cache misses on purpose.

**Edge cases and exceptions:**

- **A change to the clean-up step means embedding everything again.** Changing how you handle spaces or Unicode changes every affected hash. Release it as a new `chunker_version` through the backfill path, not the live stream.
- **Same text, different context.** 31,000 products share the warranty paragraph. One cached vector is right. But if you put the product name in front of each chunk, the texts are no longer the same and the cache stops helping. Decide which you want.

### Tombstones: making absence explicit

**In plain English:** when you delete something, leave a note: "this was here, and it is gone". Then every copy can be told to remove it too.

**An everyday example:** a library removes a book. It does not only take the book off the shelf. It marks the catalogue card "withdrawn", with a date.

Then other branches remove their copies, and nobody puts a returned copy back by mistake. Where this comparison fails: the library keeps the card for ever. You must keep a tombstone while any copy may still be catching up.

Do not keep it longer if privacy rules say the record must go.

Pipelines that handle only changes often go wrong with deletes. A delete means a row is **missing**, and a missing row does not move through a pipeline by itself. If silver just removes a row, a job that reads "current products" sees nothing and does nothing. The ghost tent stayed for two months that way.

A **tombstone** says "this existed and is now gone", with a time and a version. It turns a missing row into an event. Keep one in three places:

- **In silver**, as `is_deleted`, `deleted_at` and `deleted_version`. Keep it 35 days, then clean it up.
- **In the CDF**, as a real `DELETE`, or an update that changes `is_deleted`.
- **In the chunk registry** (your own list of what is in the index), marked `deleted` once the index confirms. Then a late upsert cannot bring the product back.

Not every removal is the same:

| Source event | Meaning | Index action |
|---|---|---|
| Product fully deleted or recalled | must never be suggested | `delete` all its chunks within 15 minutes, 5 for safety recalls |
| Product no longer sold, still has reviews and support content | can be discussed, not sold | keep chunks, `merge` `status = discontinued`, chatbot leaves it out of "buy" answers |
| Product temporarily out of stock | still sellable | `merge` `in_stock = false` only |
| Chunk disappeared because the text got shorter | that chunk no longer exists | `delete` that chunk ID only |

Teams often forget the last row. A description may shrink from three chunks to two, and nothing in the source says so. You find the extra chunk only by comparing two lists: **the chunk IDs the product had** (registry) and **the IDs it has now**. This check runs for every product the CDF touches.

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

*The life of one chunk. The `Tombstoned` and `Deleted` states stop a late upsert from bringing a recalled tent back.*

#### A worked example: the BaseCamp Lite, with the new pipeline

Imagine the recall happened after the redesign. Times are illustrative, and the target is the 5-minute safety-recall SLA:

| Time | What happens |
|---|---|
| 10:00:00 | Product data team marks product 20831 recalled; Azure SQL commits the delete |
| 10:00:40 | CDC lands it in bronze; silver sets `is_deleted = true` at commit version 91207 |
| 10:01:30 | The vector job's micro-batch sees the change and classifies it as **gone** |
| 10:01:35 | The registry lists six chunk IDs for 20831; six `delete` actions are pushed |
| 10:01:36 | AI Search returns success for all six; the registry marks them `deleted` at 91207 |
| 10:02:00 | The recall canary no longer finds 20831 in search results |

Two minutes from start to end, with a record of exactly which chunks were removed and why.

> **Boundary check:** a tombstone removes a product from the index. It does not remove it from a saved conversation, a cached answer or a screenshot. For recalls and privacy erasure, the same process must cover the delete path **and** the chatbot's own caches and logs.

**Edge cases and exceptions:**

- **The product comes back.** A recalled tent is fixed and sold again with the same ID. The registry's `Deleted` state must accept a **newer** version and refuse an older one, as the state diagram shows.
- **The tombstone expires.** Silver keeps tombstones for 35 days. A reader that was stopped for longer cannot learn about those deletes from them. The full comparison in reconciliation is the safety net.
- **Mass deletes.** A data error deletes a whole category in silver, and the pipeline correctly deletes 60,000 chunks. Add a guard: if one micro-batch would delete more than a set share of the index, it stops and pages a person.

> **Mini-challenge:** Silver keeps tombstones for 35 days. But with Delta's default `VACUUM` retention, the CDF can only replay about 7 days. The vector job is stopped for 10 days. Which deletes does it miss, and how does it recover?

<details><summary>Answer</summary>

It cannot replay days 1 to 3 from the CDF, so it never sees those changes as events, including deletes. But the tombstones are still in silver (35 days). So a recovery run compares silver, with tombstones, against the registry: a full comparison.

It finds every product that now has a tombstone but is still `indexed`, and deletes its chunks. This is the path the chapter tells you to write down before you need it.

</details>

### Versioning: knowing what produced every document

**In plain English:** label every document with where it came from and how it was made. Then you can tell newer from older. You also know exactly what to rebuild when one step of the recipe changes.

**An everyday example:** a contract with a revision number at the bottom. You get two copies. You do not compare the words; you keep the higher revision. Where this comparison fails: AI Search does not read that number. It keeps the copy that arrived last, so the pipeline must compare.

Every chunk in `products-v2` carries four version facts, in the index and in the registry:

- **`source_version`**: the silver Delta commit version that produced it. It puts changes in order. With time travel (reading an old table version), it links back to the source row.
- **`chunker_version`**: raise it, and every older chunk is marked to be chunked again.
- **`embedding_model`**: model and dimensions (vector length), such as `text-embedding-3-large@1024`. You can compare vectors only when this matches ([Embeddings and vector index internals](#rag-embeddings-indexes)).
- **`index_schema_version`**: which index definition the document was written for.

Versions also solve **ordering**. Azure AI Search applies whatever arrives last, and `merge` has no "only if newer" option. So after a retry, an older description could overwrite a newer one. The pipeline protects against this:

1. Split work by product ID, so one task at a time handles one product's changes.
2. Before pushing a chunk, compare its `source_version` with the registry's. If the registry has a newer version (or a newer tombstone), skip the write.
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

*The registry is the pipeline's memory of what the index holds. Comparing versions there means the newest write wins, not the last one to arrive.*

> **Boundary check:** the guard works only if **every** writer uses it and all versions come from the same counter. Silver's commit version puts changes to silver in order. It says nothing about the order of edits in the source system before CDC saw them.

**Edge cases and exceptions:**

- **Skipped chunks must still move the version forward.** A newer change may leave a chunk's hash the same. Still save the newer `source_version` in the registry (the "record the new version" box in the decision diagram). If not, a late retry with older, different text still looks newer than the registry and gets through. The same applies to the pgvector upsert below.
- **Version counters that start again.** If silver is dropped and created again, commit versions start near zero. The guard then refuses every new write as "older". Treat a new source table as a new index history, and rebuild.

> **Mini-challenge:** A repair job reads a chunk from silver at version 88519 and pushes it at 14:05. At 14:03 the live job had pushed the same chunk at version 88530. The repair job checks the registry first. What happens? What if it had skipped the check?

<details><summary>Answer</summary>

With the check, the registry says 88530. The repair's 88519 is older, so the write is skipped. Without the check, AI Search applies whatever arrives last.

So 88519's older text and vector replace 88530's, until the next change or the nightly reconciliation finds the version difference. This is a small copy of the first war story.

</details>

### The chunk registry: the table that makes it all incremental

**In plain English:** keep your own record of what you put in the index, in a table you can query and join. The index is for searching. The registry is for remembering.

**An everyday example:** a warehouse's stock book. The shelves hold the goods. But you do not count the shelves to know what you own. You read the book, and sometimes walk the shelves to check the book is right.

"Why another table?" asks Nikhil. "The index knows what's in it."

"Then ask it for every document that has no product any more," says Nisha. "It's good at finding the nearest match, not at making a full list."

Vector stores are bad as a source of truth: they limit how far you can page through results, updates take a moment to appear, and they cannot join tables.

The registry is a small Delta table in Unity Catalog, `omni.vector.chunk_registry`, with one row per chunk per index. It comes with an embedding cache and a pipeline state table.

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

*Four tables, all in Delta. You can rebuild the index from them at any time, without calling the embedding model for text it has already seen.*

The registry also makes a **rebuild cheap**. Say someone deletes `products-v2` by accident tomorrow. You can create it again from silver, the registry and the cache in about an hour of uploading, with zero embedding calls. Without the cache, you would need 840 million tokens again.

> **Boundary check:** the registry is what the pipeline believes is in the index. It is not the index. Any write that skips it (a manual fix in the portal, a script) makes it wrong, and only reconciliation will notice.

**Edge cases and exceptions:**

- **Two writers, one registry.** The live job and a backfill both `MERGE` into the registry. If they touch the same files, Delta can raise a write conflict. Clustering on `(index_name, product_id)` and giving writers different products makes this happen less. Retry the failed commit. Never ignore it.
- **The cache holds content.** Cached vectors are found by their text, and the text is stored next to them in the stage tables. If a chunk ever held personal data, an erasure request must cover the cache and stage tables too.

### Distributed chunking and embedding in Azure Databricks

**In plain English:** Spark splits the comparing and embedding across many workers. But the embedding service has one quota, so the workers must share it fairly.

**An everyday example:** sixteen staff share one copier that prints a limited number of pages a minute. More staff do not make the copier faster. They make the queue longer and jams more common. Where this comparison fails: a copier jams silently. Azure OpenAI answers 429 and tells you how long to wait.

A normal day embeds a few thousand chunks, which one process could do. You still want Spark for three reasons:

- comparing millions of registry rows can be done in parallel,
- backfills are millions of chunks,
- the same job must work for a quiet "Tuesday" and a "Black Friday reload" without a rewrite.

The unit that runs in parallel is the **pandas UDF** (your Python function run by Spark). Spark gives a Python worker Arrow batches as pandas Series. Use the iterator form, `Iterator[pd.Series] -> Iterator[pd.Series]`. It is called **once per task**, so the client, login and rate limiter are created once and used again for every batch.

Three numbers control speed:

- **Arrow batch size** (`spark.sql.execution.arrow.maxRecordsPerBatch`, 10,000 rows by default): this controls memory, not the API.
- **API batch size**: the API allows 2,048 inputs per call. But a big request fails as a whole. OmniRetail sends **64 chunks or 24,000 tokens**, whichever comes first.
- **Concurrency**: how many tasks call the API at once. It is about the number of executor cores, unless you limit it with `repartition()`.

Too much concurrency caused the 429 storm. Thirty-two tasks with no shared budget will always go over a quota. There are two ways to control them:

1. **A central gate.** Put Azure API Management in front of Azure OpenAI with a token-limit policy. This is right when many teams share a deployment. It also gives one place to measure use and charge each team. But the gate still answers 429, so tasks still need backoff (wait and retry). Check the current policy names before you copy a sample.
2. **A budget on each worker.** Divide the quota by the number of tasks running at once. Give each task a **token bucket** with its share. No shared data, no extra network step, and it works together with option 1. The code later in this chapter does this.

> **Boundary check:** Spark helps with the comparing and the pushing. For embedding calls, the quota is the limit. Once the running tasks use the whole quota, more workers only add 429s.

### Token buckets and backoff across executors

**In plain English:** give each worker a small allowance that refills steadily. Then together they never ask for more than the quota. When the service says "too much", they slow down for a while.

A token bucket is like a jar that fills with permission at a fixed speed. Each request takes out what it needs (here, tokens of text). If there is not enough, the request waits for the jar to refill.

The size of the jar limits how big a burst (sudden rush) can be. Each worker has two jars, for the two limits Azure OpenAI sets: **tokens per minute** and **requests per minute**.

OmniRetail sizes them like this:

- `share = quota_tpm x 0.8 / concurrent_tasks`. The 0.8 leaves room for the streaming job and counting mistakes.
- With an illustrative 1,000,000 TPM (tokens per minute) and 16 tasks, each gets **50,000 TPM**. That is about 833 tokens a second. So a batch of 22,400 tokens waits about 27 seconds.
- Count with the model's tokenizer (`cl100k_base` in `tiktoken` for text-embedding-3). Guesses from character counts are wrong for text full of numbers and units.

"So we'll never see a 429 again?" asks Nikhil.

"Fewer," says Nisha. "Other clients share this quota, and our counts are only estimates." On a 429 the worker must:

- **Follow the server's hint.** Azure OpenAI sends `retry-after-ms` or `retry-after` headers when it throttles. Wait at least that long.
- **Back off exponentially with full jitter**: wait a random time between zero and `base x 2^attempt`, at most 60 seconds. Then tasks throttled together do not retry together.
- **Slow down for a while.** Cut the refill speed by 20% for each 429, and add back 5% for each quiet minute. This works like TCP's AIMD (slow down fast, speed up slowly). So 16 separate workers find the real capacity without talking to each other.
- **Give up on one batch, not the whole job.** After a fixed number of tries, save the chunk IDs in a retry table and move on.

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

*Every task protects the shared quota by itself. A batch that keeps failing is set aside. It does not make the whole partition start again.*

#### A worked example: one task's bad minute

Task 2 has the illustrative share of 50,000 TPM, about 833 tokens a second:

1. It sends a batch of 22,400 tokens and gets a 429 with `retry-after-ms: 4000`.
2. It cuts its refill speed by 20%: 833 becomes about **667 tokens a second**. It also empties its bucket.
3. Its random backoff for attempt 0 is up to 2 seconds. The server says 4, so it sleeps **4 seconds**.
4. The retry works. The next batch needs 22,400 tokens at 667 a second: about **34 seconds** of waiting, not 27.
5. After each quiet minute, the speed goes up 5%. It takes about **five quiet minutes** to get from 667 back to 833. (1.05 to the power of five is about 1.28, and 1.25 is enough.)

Sixteen tasks doing this on their own settle at what the deployment can really serve, without talking to each other.

> **Boundary check:** buckets are a local **estimate** of the quota. They cannot see other clients on the same deployment, and the service counts tokens its own way. They reduce 429s. You still need backoff.

**Edge cases and exceptions:**

- **No hint in the response.** Some 429 or 503 errors come without `retry-after`. The random backoff must be enough on its own. Never use a fixed one-second retry.
- **One input bigger than the bucket.** A single input of 30,000 tokens can never fit a bucket of 24,000. The code takes at most the bucket size. But such a chunk is a chunker bug: send it to the retry table and fix the chunking.
- **Autoscaling changes the share.** The cluster may grow from 16 to 32 tasks while `CONCURRENT_TASKS` still says 16. Then the shares add up to twice the quota. Fix the number of tasks with `repartition`, as the code does, and alert on the 429 rate.

> **Mini-challenge:** The quota goes up from 1,000,000 to 2,000,000 TPM, but nobody changes `QUOTA_TPM` in the code. What happens to speed and to 429s?

<details><summary>Answer</summary>

Speed stays the same. The buckets still give each task 50,000 TPM, so the pipeline uses about 40% of the new quota, and 429s almost stop. It looks healthy, but it leaves more than half of the paid capacity unused, like the second war story.

Read the quota from the deployment, or alert on how much of it you use.

</details>

> **Watch out!** Do not use Spark's own task retries to retry API calls. Say a task fails after 40 good batches. Spark runs it again from the start and embeds all 40 again. Catch throttling inside the UDF. Return `None` for chunks you gave up on, and send them to a retry table.

### Cost maths

"What does a token cost this month?" asks Nikhil.

"For this decision, it doesn't matter," says Seema. "Look at the last column. One to 400." OmniRetail's illustrative numbers:

| Quantity | Nightly full rebuild | Incremental, typical day | Ratio |
|---|---|---|---|
| Chunks considered | 2,430,000 | 41,000 (products touched by CDF) | 1 : 59 |
| Chunks whose hash changed | n/a, all re-embedded | 9,200 | |
| Chunks actually sent to the model, after cache | 2,430,000 | 6,100 | 1 : 398 |
| Embedding tokens | about 840 million | about 2.1 million | 1 : 400 |
| Time at 800,000 TPM effective | about 17.5 hours | under 3 minutes | |
| Cluster hours per day | 14 to 30 | about 1.5, mostly the diff | |
| Field merges for price and stock | 0 (prices went in the text) | about 70,000 | cheap, no model call |

To turn tokens into money, multiply by your agreed price per million tokens. Then add cluster time at your DBU (Databricks billing unit) and VM rates. In the story, Seema's illustrative figure falls from about **$6,500 a month** to about **$400**.

Most of that is now cluster time for the comparison, not tokens. The $6,100 saved appears again as one line of the $60K cost cuts in [Chapter 8](#de-quality-governance).

Watch out for two cost traps:

- **The backfill is not free.** A new model means embedding about 1.6 million unique chunks again, 560 million tokens. That needs a budget line and a schedule.
- **The comparison can cost more than the embeddings.** Join only the registry rows for the product IDs in the micro-batch (broadcast the keys). Use liquid clustering on `(index_name, product_id)`.

> **Boundary check:** the 1 : 400 ratio is for a **typical day**. It gets smaller when a lot of text really changes (a range relaunch, a new chunker version). The incremental path is never cheaper than the comparison it must run. Budget for the bad days, not only the average.

> **Mini-challenge:** On Black Friday, prices change on 30% of products and descriptions change on 2%. Roughly how many embedding tokens does the incremental pipeline use?

<details><summary>Answer</summary>

Price changes cost **zero** tokens, because they are field merges. Description edits on 2% of about 400,000 products is about 8,000 products. If each edit changes one or two chunks of a product, that is about 8,000 to 16,000 chunks.

At about 350 tokens each, that is 3 to 6 million tokens before cache hits. This is about the same as a normal day today. The old design used 840 million.

</details>

### Writing to the vector store: upsert and delete semantics

**In plain English:** each store has its own rules for "add or replace" and "remove". These rules decide if a retry does no harm or creates a ghost. So read them before you write.

**An everyday example:** you send a box of letters by recorded delivery. The post office signs for each letter separately. One bad address does not send the box back. If you only check that the box arrived, you never find the letter that did not. That is HTTP 207 (mixed results).

Every vector store has some form of "insert or replace by ID" and "delete by ID". The small differences decide if your pipeline is idempotent.

#### Azure AI Search

You push documents in batches of at most 1,000 documents and 16 MB. Each document has an `@search.action`:

| Action | Document exists | Document missing | Use it for |
|---|---|---|---|
| `upload` | replaced entirely | created | full rewrites in a fresh index during backfill |
| `merge` | listed fields updated, others kept | **fails for that document** | volatile fields: price, stock, status |
| `mergeOrUpload` | listed fields updated | created with the listed fields | new or re-embedded chunks |
| `delete` | removed | succeeds, nothing to do | tombstones and orphans |

Two rows hold the most important rules in this section:

- **Use `merge`, not `mergeOrUpload`, for price changes.** Say a product is deleted, and a price change for it arrives two seconds later. `mergeOrUpload` **creates it again**, with a price and no content or vector: a ghost with a price tag. `merge` fails for that document with not-found, and you ignore that.
- **`delete` is idempotent.** Deleting a key that is already gone succeeds. So retrying a batch of deletes does no harm.

Results are **per document**. A batch with two failures can return HTTP 207 with a status for each key. Retry only the failed keys. Update the registry only for successes. If you treat 207 as success, you lose documents and nobody notices. Indexing throttles with 503 or 429. Back off as you do for embeddings.

Set batch size by bytes. A vector with 1,024 dimensions is about 12 KB of JSON, so 1,000 documents come close to the 16 MB limit. OmniRetail pushes **400 per batch** for content and 1,000 for field merges.

**Edge cases and exceptions for Azure AI Search:**

- **A new product's price arrives first.** A `merge` for a chunk that does not exist yet fails with not-found. That is why each micro-batch pushes content first, then merges.
- **Retrying a whole batch that partly failed.** Sending successful `mergeOrUpload` documents again does no harm. Sending a `delete` again does no harm. Sending an old document again after a newer one arrived does harm. Retry only the failed keys.

> **Mini-challenge:** A batch of 400 documents returns HTTP 207 with 398 successes and 2 failures (status 503). The code logs "batch complete" and updates the registry for all 400. What do you find in tomorrow's reconciliation?

<details><summary>Answer</summary>

You find two `hash_mismatch` or `missing_in_index` results. The registry says the index has chunks that never arrived. The repair job fixes them from the cache. But for a day, those two chunks answered with old text, or not at all. Read each document's status, retry the failed keys, and update the registry only for successes.

</details>

#### pgvector on Azure Database for PostgreSQL

Member-offer vectors are in a separate flexible server (`psql-omni-ai`), not in the loyalty OLTP (live transaction) database. Suresh would not let HNSW index builds slow down checkout traffic. PostgreSQL gives you something AI Search does not have: an upsert with a condition.

- `INSERT ... ON CONFLICT (chunk_id) DO UPDATE ... WHERE offer_chunks.source_version < EXCLUDED.source_version` applies the "newest write wins" check inside the database, in one atomic step (all or nothing).
- Load each micro-batch into a staging table (a temporary holding table) with `COPY`. Then upsert and delete from it in **one transaction**, so readers never see half a batch.
- Keep fast-changing fields in a **separate table**. Every `UPDATE` writes a new row version ([PostgreSQL architecture, MVCC and vacuuming](#db-postgres-mvcc)). If the row has a vector and an HNSW index, a non-HOT update also changes the vector index. It leaves dead tuples (old row versions) for autovacuum to clean.

#### Other stores

Qdrant and Pinecone work the same way: upsert by ID, delete by ID or filter. Their consistency, batch limits and delete-by-filter rules differ by version, so check their current docs. The design stays the same: stable IDs, a registry outside the store, versions and reconciliation.

### Freshness SLAs: promise per attribute, measure end to end

**In plain English:** say how old each kind of information is allowed to be. Measure from the moment the source changes to the moment a search can see it.

**An everyday example:** a station's departure board and the printed timetable. Nobody minds if the timetable is a season old. Everyone minds if the board is two minutes wrong.

Where this comparison fails: passengers can see that a train is late. Nobody sees an old index until a customer takes a screenshot. That is why the canary (test product) exists.

"The index should be fresh" is not a requirement. A freshness SLA names an **attribute**, a **delay** and a **percentile**. For example: "99% of price changes are visible in search results within 5 minutes of the source commit". Different attributes need different promises, because the cost of meeting them is very different.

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

*Price, stock and recalls are cheap field updates that affect customers, so they get minutes. Embedding text again costs more and is less urgent, so it gets an hour.*

OmniRetail measures freshness in two ways:

- **Per document.** `indexed_at` minus `source_commit_ts` is the **pipeline lag** (delay). It is cheap and covers every document, but only the part of the path you control.
- **End to end, with a canary.** Every five minutes, a small job changes the price of a hidden test product in Azure SQL. Its `product_id` is 999999001, and every customer-facing filter leaves it out. The job then searches Azure AI Search until the new price appears. That time is the **true freshness**: CDC, silver, the vector job and the index's own refresh. If the canary is late, something is late, even if every dashboard is green.

Both measures go to Log Analytics, with alerts at the SLA limit.

#### A worked example: reading the canary

At 14:00:05 the canary job sets the hidden product's price to 100.00. (The SQL above adds the minute divided by 100, which is zero at the start of the hour.) An illustrative run:

| Step | Clock | Elapsed |
|---|---|---|
| Azure SQL commit | 14:00:05 | 0 s |
| CDC event in bronze | 14:00:41 | 36 s |
| Silver commit, CDF available | 14:01:10 | 65 s |
| Vector job merges `price_usd` | 14:01:52 | 107 s |
| Probe first sees 100.00 | 14:02:00 | **115 s** |

115 seconds against a target of 300 seconds. Say tomorrow's run shows 280 seconds while every component's dashboard is green. The times for each step show you which step got slower.

> **Boundary check:** the canary tests one path, for one hidden product, every five minutes. It proves the pipeline is moving. It cannot prove every document is fresh. Per-document lag and reconciliation cover the rest.

**Edge cases and exceptions:**

- **The canary is seen by customers.** If any customer-facing filter does not leave it out, the bot may recommend it. Exclude it by ID in the chatbot's filters, and test that.
- **Quiet times.** At night, the pipeline may wait between micro-batches. A canary result at 03:00 can look worse than in the day for reasons that do not matter. Alert on the percentile, not on one late reading.

### Reconciliation: trust, but count

**In plain English:** now and then, compare the whole index with what it should contain, and fix the differences. Small errors build up in places the incremental logic never looks.

"We handle every change now," says Nikhil. "What's left to check?"

"The changes that nobody told you about," says Rekha.

Every incremental pipeline drifts (slowly gets things wrong). Causes include a 207 nobody handled, a failed registry update, a manual fix in the portal, or last month's chunker bug. Incremental logic only looks at what changed, so it never sees these. You need a separate job that **compares the whole index with the whole truth** and repairs the difference.

There are three levels of comparison, run at different times:

| Level | What it compares | Frequency | Cost |
|---|---|---|---|
| Counts | documents per category and region in the index vs expected chunk counts from the registry | hourly | a few faceted queries |
| Keys and hashes | the full set of `(chunk_id, content_hash, source_version)` in the index vs the registry and silver | nightly | pages through the whole index |
| Content sample | for a random 0.1% of documents, re-chunk from silver and compare text and vector model | weekly | small |

Reading every key from Azure AI Search needs care. Paging deep with `skip` has a limit. So page with a **range filter on a sortable field** instead.

OmniRetail's index has `product_id` as a filterable, sortable number. The reconciliation job runs one query stream for each range of product IDs, in parallel from Spark. `select` asks only for the key, hash and version.

Check the current paging limits in the docs before you choose the range sizes.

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

*Reconciliation is the walk through the shop with the stock list. Repairs use cached vectors, so fixing drift rarely costs embedding tokens.*

The first nightly run on `products-v1` found:

- 38,214 orphans (documents with no matching product or chunk), including the ghost tent,
- 11,906 documents whose content no longer matched any current chunk,
- 2,377 chunks that were missing.

All later runs are compared with this starting point. The target is fewer than 1,200 differences (0.05%), with no orphan older than 15 minutes for recalled products.

> **Boundary check:** reconciliation finds drift after it happens. It does not stop it. Between runs, a wrong document can stay wrong for up to a day. So it protects against rare leftover errors, not the safety-critical path. Recalls have their own canary and SLA.

**Edge cases and exceptions:**

- **The data keeps changing.** The live job keeps writing while reconciliation reads. Compare only documents whose registry `indexed_at` is more than a few minutes old. If not, you will "find" drift that is only on its way.
- **Repairs that need the model.** If a chunk's vector is not in the cache (it was removed, or the model changed), the repair is not free. Send these through the rate-limited embedding path.

> **Mini-challenge:** The nightly run reports 900 differences (under the 0.05% page limit). All are `orphan_in_index`, and all are for products in one category. Should anyone look?

<details><summary>Answer</summary>

Yes, even with no page. 900 orphans in one category is not random drift. It is a pattern. Maybe a chunker change made that category's descriptions shorter, or a delete path failed for one data feed.

The limit decides when to wake someone, not when to look. Alert when errors gather in one place, not only on the total.

</details>

### Migrating products-v1 to products-v2 without downtime

**In plain English:** build the new index next to the old one, fill it, and keep both up to date. Test the new one. Then switch the chatbot with one setting, and keep the old one ready.

**An everyday example:** you build a new bridge next to the old one. Cars keep using the old bridge while the new one is built and tested. On the day, you move the traffic cones.

The old bridge stays for a week in case something cracks. Where this comparison fails: each car uses one bridge only, but both indexes must receive the same changes. The dual-write period (writing to both) does that.

`products-v1` had to go. It had prices in the text, IDs based on position, no versions, and `text-embedding-ada-002` vectors, which cannot be converted to another model. So you build **`products-v2`** next to it and switch.

This is called blue-green (old and new side by side). You change four things at once, because each needs a rebuild anyway:

- **Model:** `text-embedding-3-large`, shortened to 1,024 dimensions with the `dimensions` parameter. It goes in a `Collection(Edm.Single)` field with HNSW and cosine. Making vectors smaller with scalar or binary quantisation is a search-quality choice for the RAG track. OmniRetail started without it and tested it later.
- **Keys:** chunk IDs based on structure (`10452-description-1`), not position.
- **Fields:** price, stock and status as filterable fields. Every document has `content_hash`, `source_version`, `source_commit_ts`, `chunker_version` and `embedding_model`.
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

*Each state has a test you must pass to leave it. Rollback is one setting change, because v1 keeps getting writes until the end.*

The phases, as run in month 6:

1. **Backfill.** Note silver's version `V0`. Chunk every active product, remove duplicates by hash, and embed the unique chunks on a **separate deployment**, so the live pipeline keeps its quota. At a real speed of 800,000 TPM, 560 million tokens take about 12 hours: two nights. Azure OpenAI's batch option suits large work with no tight deadline. Check which embedding models it supports.
2. **Catch-up and dual-write.** Replay the CDF from `V0`. Then write every change to **both** indexes (`index_name` is part of the registry key).
3. **Shadow** (run v2 alongside, unused by customers). Run the golden set of 300 test questions against both. Reconcile v2 until drift is under 0.05%. How to evaluate is in the [LLMOps and AI Evaluation track](#llmops-story). The data platform owns the pass/fail check.
4. **Cut over.** The chatbot reads its index name from Azure App Configuration, so the switch is one value change. Index aliases are another option; check they are available now.
5. **Hold and retire.** Keep writing to v1 for 7 days so you can go back at once. Then delete it and remove its registry rows.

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

*Three weeks from start to end. The switch itself takes seconds. The dates are only there to draw the chart. The story uses relative time.*

> **Interview tip:** Question: "how do you change embedding models in production?" A weak answer is "embed everything again overnight". A strong answer names four things that make it safe:
>
> - a **new index**, not updates in place (you cannot mix vector spaces),
> - a **dual-write window** fed by the same change stream,
> - a **quality gate** on golden queries before the switch,
> - a **one-line rollback**, because the old index is still being written.

> **Boundary check:** blue-green costs double while it lasts: two indexes, two sets of writes and two sets of registry rows. It also only protects against problems from the switch. A bug in both indexes is still there after you go back.

**Edge cases and exceptions:**

- **Clients that remember the index name.** If chatbot replicas read the setting only at start-up, the "instant" switch waits for a restart. Before switch day, check how App Configuration changes reach running replicas.
- **Writes that differ during dual-write.** If a change succeeds on v2 and fails on v1, going back gives you old data. Reconcile both indexes during the hold, not only v2.

> **Mini-challenge:** Halfway through the backfill, the merchandising team relaunches 5,000 products with new descriptions. Must the backfill start again?

<details><summary>Answer</summary>

No. The backfill embeds silver as it was at `V0`. The relaunch arrives later as CDF changes.

The catch-up phase replays the CDF from `V0` and embeds only those changed chunks into v2, with the version check. Starting again would waste the night you already spent. That is why the phases are "backfill to a version, then replay", not "copy whatever is there".

</details>

### Saved is not the same as indexed

A **vector index** is an extra structure that finds similar vectors quickly. Many stores save your data first and build this structure in the background. After a large load, the data is there but the index may not be.

Think of books that arrive at a library. They are on the shelves before the catalogue lists them.

Until indexing ends, search may scan vectors one by one, or compete with the index builder for processor and memory. So queries are slow, even though the load "succeeded".

In Qdrant, check the collection status. `green` means optimising is done, and `yellow` usually means it still runs. Also compare the number of indexed vectors with the number of points. Small parts may stay unindexed on purpose, below a set **indexing threshold**.

Plan a large load like this:

1. Test with a smaller share and time both loading and indexing.
2. Create the payload indexes before you load, as Qdrant advises.
3. Load in batches. Some stores let you delay indexing until the end; check the current docs.
4. Wait until status and counts are as you expect.
5. Run test searches and check speed and quality.
6. Only then send real traffic.

For a live service, load a new collection beside the old one and switch when it is ready.

The mistake is to report "done" when the last upload call returns. Give the job two states, "loaded" and "ready", and alert if the second takes too long.

## Boundaries, trade-offs and anti-patterns

This pipeline has many parts, and somebody must look after each one. Most small indexes don't need it.

### When to use it

Build a CDC-driven, hash-gated, reconciled vector pipeline when:

- **The source changes during the day and stale answers cost money or trust.**
- **A full rebuild takes longer than your freshness target**, or its tokens are their own line on the bill.
- **Deletes have consequences:** recalls, legal takedowns and privacy erasure need a delete path you can prove.
- **Several stores are fed from the same data**, with one set of versions. For example, products live in Azure AI Search and loyalty offers in pgvector.
- **You expect to change models.** Every embedding model has a retirement date; a registry and cache make the change a planned backfill.

### When NOT to use it

"The HR team wants a chatbot too," says Nikhil. "Shall I give them the same pipeline?"

"How often do their rules change?" asks Nisha.

"Twice a month."

"Then build the index new each time, and go home early."

- **A small, slow-moving corpus.** Two thousand pages of HR policy do not need CDC, a registry and a canary. A scheduled full rebuild into a new index, followed by a switch, is simpler and always consistent. Nikhil's original notebook was right for the prototype.
- **Content that lives in files, not tables.** For documents in Blob Storage or SharePoint, AI Search indexers with integrated vectorization already detect changes and deletions. Parsing is covered in [Data ingestion and layout-aware parsing](#rag-ingestion).
- **When the answer must be exact and current.** No index, however fresh, should be the source for a price or a balance. The same is true for a stock count at checkout or an order status. For example, for "Where is my parcel?", the bot asks the order system. Use a tool call to the system of record. The index helps the model **find** the right product. The system of record says **what is true** right now.
- **When retrieval quality is the real problem.** Bad answers from a fresh index need chunking, ranking or evaluation work, not pipelines. For example, a customer asks for a warm sleeping bag and gets a raincoat, with a perfectly fresh price.

### Hard boundaries and costs

- **No model upgrade in place.** A vector from one embedding model is meaningless next to a vector from another. Changing model, dimensions or even normalisation means a new index and a full re-embed of unique chunks. Plan it like a schema migration, with a budget.
- **Embedding quota is shared and finite**, per region and subscription. Give backfills their own deployment. For example, a big backfill at noon can use up the tokens that today's new products need.
- **AI Search has no conditional writes.** `merge` and `mergeOrUpload` apply in arrival order. Ordering and "only if newer" must be enforced by your pipeline and registry.
- **Batches succeed per document.** HTTP 207 is normal. Code that does not read per-key statuses will lose writes silently.
- **Index limits are tier-dependent.** These are the limits for new services in most regions, at the time of writing. They are 4,096 dimensions per vector field, and 1,000 documents and 16 MB per batch. Vector storage is capped per partition. Check the limits page.
- **Index freshness is not instant.** After a successful push, new documents become searchable after a short delay, usually seconds, but nothing guarantees it. Do not build a test that queries immediately after a write and expects a hit; poll with a timeout, as the canary does.
- **pgvector HNSW and churn.** Frequent updates to rows that carry vectors create dead tuples and HNSW maintenance work. Keep volatile columns out of vector tables and watch autovacuum on the vector table.
- **Hashes only see text.** Hash what you embed; send metadata changes as merges. For example, a tent that becomes `discontinued` keeps the same hash, because its text is the same.

## Tool and architecture showdown

Two questions decide most of it: who moves the data, and where do the vectors live?

### Push from your own pipeline vs pull with an indexer

"Does the index come and get the data, or do we bring it?" asks Vikram.

"Both ways work," you say. Azure AI Search can **pull** from Azure SQL, Cosmos DB, Blob Storage, ADLS Gen2 and others with an **indexer**, running a skillset that chunks and embeds (integrated vectorization). Or your pipeline can **push** documents through the indexing API.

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

Read the second column first. An option that can't see a delete keeps the ghost tent alive.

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

Mosaic AI Vector Search can sync an index from a Delta table with Change Data Feed. Then the platform does much of this pipeline for you (check the current docs). You still own chunking, fast-changing fields, deletes in silver, freshness and reconciliation.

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

*Pull for files, rebuild for slow-changing tables, push for fast-changing tables. The push pipeline is only as good as the CDC under it.*

## Production code and pipeline blueprints

Here is the pipeline in small parts, from the change feed to the nightly check.

> [!CAUTION]
> A late backfill task can bring back deleted content. Make every write path check the version.

Here is the month-6 pipeline, cut down to the parts that teach. It runs as a Lakeflow Job with Unity Catalog. It signs in with the managed identity (an Azure identity with no password) on the Databricks access connector, set up as a Unity Catalog **service credential**.

There are no API keys ([Managed identities and Key Vault](#sec-managed-identity)).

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

Look at what is *not* in `SECTIONS`: price, stock and promotion fields never reach the chunker.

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

The version filter on `upserts` is the "newest write wins" check from earlier. `version_bumps` updates only the registry's `source_version`, with no embedding call. The version filter on `deletes` stops an old tombstone from removing a product that was really created again later.

### 4. Python: the embedding UDF with per-worker token buckets and backoff

This is the part that replaced the 429 storm. Every task builds one client and two buckets (tokens and requests), sized to its share of the deployment's quota.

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

Four choices in this code teach the lesson:

- `repartition(CONCURRENT_TASKS)` makes the concurrency a known number, so each bucket share is right.
- `max_retries=0` on the client stops the SDK from retrying on its own, with its own timing.
- `embed_batch` returns `None` instead of raising an error. So one stubborn batch never makes Spark run a whole partition again.
- Results are written to a staging table before anything reads them twice. A DataFrame that is calculated again would call the model again.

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

Each micro-batch pushes in a fixed order:

1. content upserts,
2. then field merges for every chunk of the changed products (so a new chunk gets its price seconds after it arrives),
3. then deletes.

The results come back as a DataFrame. Only rows with `outcome = 'ok'` (or `gone` for merges and deletes) update the registry, with a Delta `MERGE` on `(index_name, chunk_id)`. The index is written first and the registry second.

If something fails between them, the registry is *behind* the index. The next run or reconciliation repairs that by pushing the same document again. The other order would let the registry claim a write that never happened.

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

The HNSW values are the documented defaults. Tuning, semantic configuration and compression are decisions for the RAG track. The pipeline needs `product_id` sortable and filterable for paging in reconciliation, and every control field present.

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

The `WHERE` on the `DO UPDATE` refuses older versions. It does not skip a row just because the text is unchanged. A newer version is still saved, so that a late retry with an older version loses.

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

A repair task turns orphans into deletes. It rebuilds missing or wrong chunks from silver and the cache, so repairs rarely call the model. Raising an error at the end makes the run fail on purpose, which pages the owner.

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

The search service is deployed with API keys turned off (`disableLocalAuth: true`) and a private endpoint. The Azure OpenAI account also has local authentication turned off. Network isolation for both is in [Private endpoints and the DNS trap](#az-private-endpoints-dns).

### 10. The freshness canary

```sql
-- Azure SQL, every 5 minutes, from a tiny scheduled job with its own managed identity.
UPDATE dbo.ProductPrices
SET    price_usd  = 100.00 + DATEPART(MINUTE, SYSUTCDATETIME()) / 100.0,
       updated_at = SYSUTCDATETIME()
WHERE  product_id = 999999001;              -- hidden canary, excluded from every customer filter
```

A second canary edits the hidden product's description once an hour. This tests the slower path (chunking, hashing and embedding) against its 60-minute SLA. The probe queries `products-v2` with `filter=product_id eq 999999001` and `select=price_usd` every 10 seconds until the new value appears.

It sends the seconds taken to Log Analytics as `vector_freshness_seconds`. The alert fires when the 15-minute p99 is over 300 seconds. If the canary is late but every component looks healthy, first check the gaps between components.

### Production checklist

- [ ] Fast-changing facts (price, stock, promotions, delivery terms) are **fields**, never embedded text. The chatbot gets money values from a live tool call.
- [ ] The vector job reads **silver's Change Data Feed**, not the source databases. It keeps only the latest change per key in each micro-batch.
- [ ] Silver applies source **deletes** as real deletes, or as tombstone flags that appear in the change feed.
- [ ] Chunk IDs are **based on structure** and are valid AI Search keys. The chunker is **deterministic** and versioned. Unchanged **content hashes** never reach the model.
- [ ] An **embedding cache** embeds repeated standard text once, and **orphan detection** deletes chunks that disappeared.
- [ ] Every document carries its versions. Every writer (backfills too) enforces **newest-writer-wins**.
- [ ] Field-only updates use `merge`. Per-document statuses are read, and the registry is written after the index.
- [ ] `repartition` fixes the concurrency. Each worker has **token and request buckets**. 429s follow the retry hint with **full jitter**. SDK retries are off, and failed batches go to a **retry table**.
- [ ] Freshness **SLAs per attribute** are written down, measured per document and **end to end with a canary**, and have alerts.
- [ ] A **reconciliation** job compares keys, hashes and versions every night and pages above 0.05% drift.
- [ ] Model or schema changes go to a **new index**: backfill on a separate deployment, dual-write, shadow testing, then switch with a config setting.
- [ ] Azure OpenAI and Azure AI Search use **managed identity**, with local auth turned off and private endpoints.
- [ ] Embedding cost is tagged to the team that owns it and shows in the chargeback report (cost billed back to teams).

## War stories

The pipeline went live, and everybody relaxed. Then came these three surprises.

> **War story:** *The recall that came back.* Two weeks after the new pipeline went live, the BaseCamp Lite tent came back into chatbot answers for about four minutes. A `products-v2` backfill task had started before the recall tombstone and finished late. The live job had deleted the tent's chunks. The backfill then pushed them again, and did not check the registry. **Lesson:** every writer to an index uses the same registry version check. This includes one-time backfills and repair jobs. No write path is too temporary to need it. A recall canary now runs every minute.

> **War story:** *The polite cluster that was too polite.* After the token buckets were added, a Black Friday catalogue load took eleven hours, not the expected three. The job's cluster was changed from 16 cores to 4, and nobody changed `CONCURRENT_TASKS` from 16. So only 4 tasks ran at a time, and each still had only a 1/16 share of the quota. The pipeline used a quarter of what it paid for. **Lesson:** work out the concurrency from the cluster (or set both in one place). Alert on **how much quota you use**, not only on 429s. Using too little of a quota also costs money and freshness.

> **War story:** *The hash that changed every night.* A month after go-live, Seema's daily report showed embedding tokens going up again: 40 million one day, 90 million the next. Every specification chunk for every product was embedded again every day. The specifications came from a JSON column in Azure SQL. The chunker built the text by looping over a dictionary made from a set of attribute names. In Python, the order of strings in a set is not the same in every process. So "Weight: 1.9 kg, Packed size: 46 x 15 cm" became "Packed size: 46 x 15 cm, Weight: 1.9 kg" on another executor. The hash changed, but the meaning did not. **Lesson:** a content hash is only as good as your ability to produce the same text every time. Sort keys, fix number formats and fix the chunker version. Alert when the share of changed hashes per run goes above normal.

## Interview corner

Practise explaining freshness, deletes and cost with these questions.

More vector-sync scenarios are in [Interview bank · Tier 3](#de-interview-tier3).

**Q1. Your RAG chatbot quotes stale prices and the team wants to re-embed hourly instead of nightly. What do you say?**

Faster embedding only hides the problem and multiplies the cost. Price is a fact that changes often, not meaning. So take it out of the embedded text.

Make it a filterable field that `merge` updates within minutes, fed by silver's Change Data Feed, with no embedding call. Get money values from the pricing system with a tool. Then add content hashing, so text edits only embed changed chunks, and a canary to measure freshness end to end.

**Q2. How do you make sure deleted products disappear from a vector index?**

Treat a delete as an event, not as something missing. Silver keeps a tombstone: a soft-delete flag, or a real delete that shows in the Change Data Feed. The vector job turns it into `delete` actions for every chunk ID the registry lists for that product.

The registry keeps the tombstone with its version, so a late upsert cannot bring it back. I also:

- delete orphaned chunks when a live product's text gets shorter,
- use `merge`, not `mergeOrUpload`, for field updates, so a price change cannot create a deleted document again,
- run nightly reconciliation to find anything in the index that the registry does not know.

Recalls get a shorter SLA and their own canary.

**Q3. Thirty-two Spark tasks are calling one embedding deployment and you're drowning in 429s. Walk me through the fix.**

The cause is too many tasks at once, with no coordination, all retrying together. I fix the number of tasks with `repartition(n)`. Each task gets token and request buckets sized to `quota x 0.8 / n`, created once per task in an iterator pandas UDF.

On a 429 I follow `retry-after-ms`, back off with full jitter, cut that worker's speed by about 20%, and recover slowly (AIMD). I turn SDK retries off. Failed batches go to a retry table, because a Spark task retry embeds the whole partition again.

A shared deployment also gets a token-limit gate in API Management. But first, I add content hashing, so most chunks never reach the API.

**Q4. You need to move from ada-002 to text-embedding-3-large. How?**

Build a new index, because you cannot compare vectors from different models. The steps:

1. Note the silver version.
2. Remove duplicates by content hash, and backfill unique chunks on a separate deployment.
3. Replay the change feed from that version, and write to both indexes.
4. Reconcile the new index and run the golden questions against both.
5. Switch by configuration.
6. Keep writing to v1 for a week, so you can go back. Then remove it.

Use the rebuild to fix keys, fields and compression too.

## Check your understanding

**1. Why does a nightly `mergeOrUpload` of every chunk leave recalled products in the index?**

<details><summary>Answer</summary>

It only adds and overwrites the documents it sends. A deleted product is not sent, so its chunks are never touched. Only an explicit `delete`, started by a tombstone, or a new index removes them.

</details>

**2. A price changes. How many embedding calls should that cost, and why?**

<details><summary>Answer</summary>

None. Price is a fast-changing fact kept in filterable fields and updated with `merge`. The meaning does not change, so the vector does not change. The chatbot gets prices from the live pricing tool anyway.

</details>

**3. Which Azure AI Search action do you use for a stock update, and what goes wrong with `mergeOrUpload` instead?**

<details><summary>Answer</summary>

`merge`. If the product was deleted a moment earlier, `merge` fails for that key, and you ignore it. `mergeOrUpload` would create the document again, with a stock field and no content or vector: a ghost.

</details>

**4. Sixteen tasks share a 1,000,000 TPM deployment with 0.8 headroom. What is each task's share, and what should a task do on a 429 with `retry-after-ms: 3000`?**

<details><summary>Answer</summary>

Each task gets 50,000 TPM. On the 429 it waits at least 3 seconds (longer if its random backoff says so). It cuts its refill speed by about 20% and recovers slowly in quiet minutes.

</details>

**5. You're moving from `text-embedding-ada-002` to `text-embedding-3-large`. Why can't you update the existing index in place?**

<details><summary>Answer</summary>

Vectors from different models are in different spaces and cannot be compared. So a half-moved index gives nonsense. Build a new index, backfill unique chunks, replay changes, write to both, test with golden questions, and switch by configuration.

</details>

**6. Every component dashboard is green, but the freshness canary takes 9 minutes against a 5-minute SLA. Where do you look?**

<details><summary>Answer</summary>

Between the components. The canary's times for each step show which step got slower. It can be CDC into bronze, silver's commit, how often the vector job runs a micro-batch, or the index's own refresh. All components may be green while the canary is late. Then there is usually a queue or a schedule between them.

</details>

## Key takeaways

1. **A vector index is a derived table.** Feed it inserts, updates and deletes from a change stream, not a nightly rebuild.
2. **Do not embed fast-changing facts.** Price, stock and promotions are fields that `merge` updates in minutes. The system of record answers money questions.
3. **Hash before you embed.** Clean the text, hash each chunk with structural IDs, and cache vectors by content and model. Most changes never reach the model.
4. **Make deletes explicit.** Tombstones in silver, deletes by key in the index, orphan checks per product, and a registry that remembers.
5. **Version everything and protect the order.** Every write path, backfills too, uses newest-writer-wins.
6. **Share the quota on purpose.** Fixed concurrency, token buckets per worker, follow retry hints, random backoff, set failures aside.
7. **Promise freshness per attribute and measure it end to end** with a canary.
8. **Reconcile every night.** Every incremental pipeline drifts. The walk through the shop catches it.
9. **Change models with a new index**, a dual-write window, a quality gate and a one-line rollback.

## Next steps

- [Chapter 8: Data contracts, data quality, governance and data FinOps](#de-quality-governance)
- [Interview bank, Tier 3](#de-interview-tier3)
- [Data orchestration and platform cheat sheet](#de-cheatsheet)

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
- Qdrant: [Bulk uploading data](https://qdrant.tech/documentation/operate-and-maintain/bulk-data-import/)
