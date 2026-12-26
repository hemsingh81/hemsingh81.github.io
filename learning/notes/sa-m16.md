---
title: Module 16 answers · Vector Databases and Hybrid Search (Q751–Q800)
track: Solution Architect Interview Encyclopedia
date: 2026-12-11
summary: Full architect answers to the Module 16 scenarios. They cover the search engine under RAG and search: ANN index internals (HNSW, IVF-Flat, exhaustive KNN and DiskANN), quantisation, oversampling and memory sizing, hybrid ranking with BM25, vectors, RRF and semantic reranking, filtering, multi-tenancy and access security, embedding migration and recall measurement, and choosing between Azure AI Search, pgvector, Cosmos DB, Azure SQL, Pinecone and Qdrant. Each answer gives the root cause, the production fix, the trade-offs and a follow-up question from a strict senior interviewer.
---

This page answers 50 interview cases about vector databases and hybrid search. These systems find content by meaning, but poor index, filter or security choices can quietly return wrong results.

## Learning objectives

After reading this page, you'll be able to:

- Choose and tune vector indexes for recall, speed and memory
- Use compression and shorter vectors without losing too much quality
- Combine word search, vector search and reranking well
- Filter results safely when many customers share a search system
- Change embedding models and rebuild indexes without losing data

## In short

This page holds the full answers to Module 16 of the [Solution Architect Interview Encyclopedia](#sa-index-4). The questions ask you to run the search engine under a RAG or search product. The topics are:

- ANN (approximate nearest neighbour, fast "close enough" vector search) index internals.
- Quantisation (storing each vector in fewer bits), oversampling, truncation and memory sizing.
- Hybrid ranking (keyword and vector search together) with BM25, vectors, RRF and semantic reranking.
- Metadata filtering, multi-tenancy (many customers in one system) and access security.
- Embedding migration, drift, re-indexing and measuring recall (the share of right results found).
- Choosing and running the engine.

**All 50 answers are here: Q751–Q800.** The next module continues in [Module 17 answers](#sa-m17). The titles are also listed in [Index Part 4](#sa-index-4/h-module-16-vector-databases-hybrid-search-engines-q751-q800).

Earlier modules: [Module 1 answers](#sa-m01) (compute and serverless), [Module 2 answers](#sa-m02) (AKS and containers), [Module 3 answers](#sa-m03) (cloud networking and hybrid).

[Module 4 answers](#sa-m04) (edge, load balancing and API gateways), [Module 5 answers](#sa-m05) (microservices and distributed patterns), [Module 6 answers](#sa-m06) (messaging and event streaming).

[Module 7 answers](#sa-m07) (GenAI, LLMs and RAG), [Module 8 answers](#sa-m08) (AI agents and Responsible AI), [Module 9 answers](#sa-m09) (.NET runtime and concurrency).

[Module 10 answers](#sa-m10) (.NET web APIs and data access), [Module 11 answers](#sa-m11) (caching and distributed state), [Module 12 answers](#sa-m12) (Azure SQL and SQL Server).

[Module 13 answers](#sa-m13) (PostgreSQL at scale), [Module 14 answers](#sa-m14) (NoSQL and globally distributed databases) and [Module 15 answers](#sa-m15) (cloud data warehouses, Snowflake and analytics).

We checked product behaviour, defaults, limits, versions and retirement dates in December 2026. We used Microsoft Learn and the pgvector, Qdrant, Pinecone and Cohere documentation. The pages we used are listed under Sources.

- Where a scenario assumes something the documentation does not confirm, the answer says so.
- Anything we could not confirm is marked "check the current docs".
- SQL, JSON, Python or C# snippets marked "shape only" show the idea. They are not tested scripts.
- Recall and latency (delay) figures not in a scenario are illustrative.
- No prices are given. All companies and numbers in the scenarios are invented.

## How each answer is built

| Part | What you get |
|---|---|
| **Scenario** | The production situation, word for word from the index. |
| **1. Root cause / core challenge** | What is really happening. The hidden limit or link. How to prove it with a metric, log or query. |
| **2. Production architectural fix** | First reduce the harm, then the lasting fix, then the guardrail (a check that stops it happening again). Exact Azure settings, and a short snippet where it helps. |
| **3. Key trade-offs** | What the fix costs, and when you would choose something else. |
| **Follow-up** | The next question from a strict senior interviewer, with a 2–3 sentence answer. |

> **Interview tip:** Answer out loud before you read. Spend 30 seconds on the root cause and how you would prove it. Spend two minutes on the fix, in order. Spend 30 seconds on trade-offs. Interviewers notice if you choose a bigger machine before you name the real limit.

## ANN index internals: HNSW, IVF-Flat, exhaustive KNN and DiskANN (Q751–Q759)

An **ANN index** finds close vectors quickly by not checking all of them. These cases show how each index type is built, tuned and kept healthy.

### Q751. IVFFlat centroids gone stale at 6 million rows

> **Scenario.** A property website built its pgvector IVFFlat index (vector search index) when listings had 200,000 rows. Now it has 6 million. Recall at 10 (share of right results found) fell from 0.95 to 0.71, while latency is the same. What went out of date in the index? Do you rebuild with more lists, raise probes or move to HNSW?

> **The idea:** An **IVFFlat** index learns its group centres once, when built. As data grows and changes, those groups no longer fit it.

#### Architectural answer

**1. Root cause / core challenge**

IVFFlat is a trained index. It splits vectors into lists (groups), and each list has a centroid (its centre point). At `CREATE INDEX` it runs k-means (a grouping method) once.

This fixes the centroids, and it never trains them again. Every later insert goes into the list with the nearest centroid. That is why the README says to create the index "after the table has some data".

The team probably used the guideline `lists = rows / 1000`, which gave about 200 lists. Then the table grew thirty times. So the average list now holds about 30,000 rows instead of 1,000.

The centroids still describe the 2024 data: the old cities, the old property types and the old description template. Some new listings are far from every centroid. They pile into a few lists at the edge.

Their true neighbours are now split across several lists. A probe is one list that a query searches. A fixed number of probes no longer covers these neighbours.

Latency that stays flat is the clue. If each query did more work as the table grew, latency would rise. The data is uneven. Typical queries still search normal-sized lists. So the misses happen where the data changed.

**How to prove it:**

- Sample about 200 real query vectors. On a replica (a read-only copy), compute the exact top 10. Use `SET LOCAL enable_indexscan = off`, which is the README's way to force exact search. Compare this with the index's results.
- Group recall by the age of the correct listings. Recall may be about 0.95 for listings older than the index and far lower for newer ones. Then the centroids are stale.
- Compare `EXPLAIN (ANALYZE, BUFFERS)` buffer counts (pages read) with the old baseline. If they are flat while rows grew 30×, the queries are not reading the new data.

**2. Production architectural fix**

1. **Today: raise probes per transaction.** Use `SET LOCAL ivfflat.probes`. Raise it step by step and measure recall each time. The default depends on the version you actually run:
   - Azure Database for PostgreSQL flexible server lists pgvector 0.8.7, and Learn's examples show one probe by default.
   - pgvector 1.0.0 (released 2026-12-08) changed the default to `sqrt(lists)`. More probes give more recall but add latency. No probe count fixes centroids that were trained on the wrong data.
2. **Lasting fix A: train again.** Build a new IVFFlat index with `CREATE INDEX CONCURRENTLY` (writes are not blocked). Start from the README's guide for more than 1M rows: `lists = sqrt(rows)`, so √6,000,000 ≈ 2,450. Then start probes at `sqrt(lists)` ≈ 50 and tune by measuring. Drop the old index only after the new one passes.
3. **Lasting fix B: move to HNSW** (a graph index). This suits a table that keeps growing and changing. HNSW has no training step. New rows extend the graph, so there are no old centroids to drift from. The README says it has a better balance of speed and recall. The costs are slower builds and more memory.
   - pgvector 0.8.0 and later add iterative index scans (the search continues until enough rows match). They help filtered queries such as `city = ... AND price < ...`.
   - Version 1.0 turns them on by default for HNSW. On Azure's 0.8.7 they are off until you set `hnsw.iterative_scan` yourself.
4. **Guardrail.** Every night, run a recall check on 200 fixed queries against exact search. Alert below 0.90. Record the row count at build time. Plan a retrain or review each time the table doubles.

```sql
-- shape only: recall@10 for one sampled query vector :q
BEGIN;
SET LOCAL enable_indexscan = off;                  -- exact search
CREATE TEMP TABLE truth AS
  SELECT id FROM listings ORDER BY embedding <=> :q LIMIT 10;
COMMIT;
BEGIN;
SET LOCAL ivfflat.probes = 50;
SELECT count(*) / 10.0 AS recall_at_10
FROM (SELECT id FROM listings ORDER BY embedding <=> :q LIMIT 10) a
JOIN truth USING (id);
COMMIT;
-- retrain without blocking writes
CREATE INDEX CONCURRENTLY listings_emb_ivf_v2 ON listings
  USING ivfflat (embedding vector_cosine_ops) WITH (lists = 2450);
```

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| More probes only | Minutes to apply, no rebuild | Latency grows with probes. Stale centroids remain |
| Retrain IVFFlat | Fast build, low memory | Drifts again as the market changes. Needs a retrain rule |
| HNSW | Better recall at the same latency. No training | Slower build, more memory. Tune `hnsw.ef_search` |

Choose IVFFlat retraining only if build memory is tight and the data mix stays stable. A listings table with new regions every quarter is neither. So plan for HNSW.

#### Follow-up question and quick answer

> **Follow-up:** Why not always use exact search? 6 million rows is not very many.
>
> **Quick answer:** On a replica, exact search over 6 million vectors with parallel full scans may be fine for offline reference results. But it reads the whole table on every query, which is too slow for a portal. Use exact search to measure, not to serve users.

> 🔗 **Go deeper:** [pgvector HNSW, iterative scans and pgdiskann](#rag-embeddings-indexes/h-7-postgresql-pgvector-hnsw-iterative-scans-and-pgdiskann) · [Measure HNSW recall against exhaustive search](#rag-embeddings-indexes/h-3-python-measure-hnsw-recall-against-exhaustive-search)

### Q752. HNSW m, efConstruction and efSearch for long-tail recall

> **Scenario.** A news site's archive search in Azure AI Search uses HNSW with the default `m` of 4. Recall at 10 for rare queries is 0.82, editors want 0.95 and the p95 limit is 120 ms. Which of `m`, `efConstruction` and `efSearch` do you change? What does each cost, and how do you prove the gain?

> **The idea:** **HNSW** is a graph of near neighbours. More links and wider searches find more true matches, but cost memory, build time or speed.

#### Architectural answer

**1. Root cause / core challenge**

The details in the title are correct. Learn (which now names the service "Foundry IQ (Azure AI Search)") gives these HNSW settings:

- `m` (links per node): default 4, range 4–10.
- `efConstruction` (search width while building): default 400, range 100–1,000.
- `efSearch` (search width while querying): default 500, range 100–1,000.

So the archive runs the thinnest graph the service allows. Long-tail (rare) queries land in areas with few documents. With only four links per node, the search reaches dead ends there.

So a wider search list mostly looks at the same nearby nodes again. `efSearch` is already at 500 for a k (number of results) of 10. So `m` and `efConstruction` are more likely to help.

The real trap is different. "Recall 0.82" can mean two numbers:

- **ANN recall:** how many of the exact nearest neighbours HNSW returns.
- **Relevance recall:** how many of the articles the editors want appear at all.

Exact search may also score only about 0.84 against the editors' labels. Then no HNSW setting reaches 0.95. The problem is in the embeddings, or keyword matching is missing.

**How to prove it:** run the labelled query set twice on the same index. Run it once normally and once with `"exhaustive": true`. Learn says HNSW fields accept that flag and then run exhaustive KNN (compare with every vector) at query time. This gives you correct results without a second index.

**2. Production architectural fix**

1. **Build the test set.** Take about 500 long-tail queries with editor labels, spread across how often they are asked. For each query, record recall against the labels and recall against exhaustive KNN.
2. **If exact search passes 0.95, tune the graph.** Know what each setting costs:
   - **`m` (index time):** more links per node. Learn says each link costs roughly 8–10 bytes per document, and the extra memory grows with `m`. At 1,536 dimensions, `m = 4` adds about 1% to vector memory. So 8 or 10 uses little vector quota but slows indexing.
   - **`efConstruction` (index time):** a better graph. It costs indexing time only, with no extra memory or query cost.
   - **`efSearch` (query time):** a wider search per query. It adds latency to every query and uses no memory.
3. **Build a second index.** Changing `m` or `efConstruction` changes the graph, so you must reindex. Learn's list of changes that need no rebuild does not include changing an existing field's algorithm. New vector settings are allowed only on new fields, so you still send every vector again.
   - Create `archive-v2` with the new profile and load it.
   - Then point the index alias (a stable name that apps use) at it. The alias is GA in API version 2026-10-01. Learn says the alias update can take up to 10 seconds to spread.
   - Learn does not say whether you can change `efSearch` alone in place. Test it on a copy before you rely on it.
4. **Test all combinations.** Try `m` {4, 8, 10} × `efConstruction` {400, 800} × `efSearch` {500, 800, 1,000} on the same tier and replica count. Measure with production-level load. Choose the cheapest setting with recall of 0.95 or better and p95 (95% of queries are faster) within 120 ms.
5. **If exact search scores too low,** HNSW tuning will not help. Add hybrid BM25 (keyword ranking) with RRF (a way to merge two ranked lists) and the semantic ranker. Long-tail news queries are often names and rare words.
6. **Guardrail.** Run the test set every night and on every index version. Alert if recall changes.

```json
// shape only: candidate profile for archive-v2, plus an evaluation query
"algorithms": [{ "name": "hnsw-m8", "kind": "hnsw",
  "hnswParameters": { "m": 8, "efConstruction": 800,
                      "efSearch": 800, "metric": "cosine" } }]

{ "vectorQueries": [{ "kind": "vector", "vector": [/* query embedding */],
    "fields": "bodyVector", "k": 10, "exhaustive": true }],
  "select": "id" }
```

**3. Key trade-offs**

- **`m`:** the biggest recall gain in thin areas. Small memory cost at high dimensions. Needs a full reindex.
- **`efConstruction`:** you pay once, at indexing time. It costs nothing at query time, so raise it first in every rebuild.
- **`efSearch`:** adds latency to every query under load. This setting uses up the 120 ms budget.
- **Quantised fields:** the graph takes a larger share of memory. Check vector quota per partition again before raising `m`.

#### Follow-up question and quick answer

> **Follow-up:** Editors say the new index "feels worse" on popular queries. But recall on rare queries reached 0.95. What happened?
>
> **Quick answer:** You tuned on the long-tail set only. Popular queries may now rank results in a different order, even with the same recall. Keep a popular-query set in the same tests. Compare NDCG (a score for ranking order) as well as recall, and require both to pass before you switch the alias.

> 🔗 **Go deeper:** [HNSW knobs (as named in Azure AI Search)](#azure-semantic-search/h-hnsw-knobs-as-named-in-azure-ai-search) · [The golden-set check: recall@k and MRR](#rag-hybrid-rerank/h-6-the-golden-set-check-recall-k-and-mrr)

### Q753. HNSW build of 40 million rows outgrowing memory

> **Scenario.** A government records agency starts an HNSW build on 40 million 1,536-dimension `vector` rows in Azure Database for PostgreSQL flexible server. It runs 30 hours, passes the release window and causes heavy swapping to disk. Why so slow? How do you plan memory, parallel workers and the build next time?

> **The idea:** Building an HNSW graph is fast while it fits in build memory. Once it spills to disk, each new entry needs slow random reads.

#### Architectural answer

**1. Root cause / core challenge**

pgvector builds HNSW fastest when the whole graph fits in `maintenance_work_mem` (memory for index builds). When it no longer fits, pgvector shows a notice such as `hnsw graph no longer fits into maintenance_work_mem after 100000 tuples`.

It adds that building "will take significantly more time". The rest of the build then adds rows one by one into pages on disk. Each insert walks the graph using random disk reads.

Now the maths:

- One 1,536-dimension `vector` is 1,536 × 4 bytes, about 6 KB.
- 40 million of them come to about 246 GB, before the graph links.
- On flexible server, the default `maintenance_work_mem` is set when the server is created, from `82.5 × ln(memoryGiB) + 40` MB.
- For an example 256 GiB server, that is about 500 MB.
- Learn lists the allowed range of the server setting as 1,024–2,097,151 kB, so about 2 GiB.

So the graph no longer fitted after a few tens of thousands of rows. Almost all of the 30 hours ran the slow way.

The "swapping" was this build with random reads. It needed a roughly 250 GB index plus the table, which is more than RAM. So data was pushed out of the database cache and the OS cache again and again, while live traffic also needed them.

**How to prove it:**

- Find the notice in the server log.
- Read `pg_stat_progress_create_index`: the build stays in `loading tuples` for hours.
- Check memory percent and disk IOPS (reads and writes per second) used in Azure Monitor. They should be at the maximum while CPU stays low.

**2. Production architectural fix**

1. **Make each build smaller:**
   - **Half precision** (2 bytes per number). An expression index on `embedding::halfvec(1536)` halves the vector size to about 3 KB a row, roughly 123 GB in total. That is still too large for one build. Measure the recall loss against exact search.
   - **Partition.** Split the table into, for example, 16 range or hash partitions of 2.5 million rows. With `halfvec`, each partition's graph is about 7.7 GB plus links, which can fit in memory.
2. **Build one partition at a time, in planned windows.** Create a parent index `ON ONLY` the partitioned table. Build each partition's index (concurrently if the partition is in use), then `ATTACH PARTITION` it. You can restart each step, so a failure costs one partition, not 30 hours.
3. **Set memory for the session, not the server.** Raise `maintenance_work_mem` only in the build session. Learn's own pg_diskann guide shows `SET maintenance_work_mem = '8GB'`. Check the highest value your server accepts for a session. Never set it so high that the server runs out of memory, as the README warns. Remember that `shared_buffers` takes about a quarter of RAM by default.
4. **Use parallel workers.** `max_parallel_maintenance_workers` defaults to 2. The README example uses 7 plus the leader. You may need to raise `max_parallel_workers` (default 8). Changing `max_worker_processes` needs a server restart.
5. **Use a bigger server for the window.** Scale up for the build and scale down afterwards. The default `maintenance_work_mem` is not calculated again when you resize, so set it yourself.
6. **Load first, index after.** Never build while a bulk load is still running.
7. **Consider other options:**
   - **pg_diskann** (a disk-based index): GA on flexible server, with product quantisation in preview from v0.6.
   - **A dedicated vector engine,** if the 40 million rows keep growing.
8. **Practise first.** Restore a copy, build one partition and time it. Estimate the full table from that, and release only if the result is acceptable.

```sql
-- shape only - check the current docs and your server's limits
SET maintenance_work_mem = '10GB';
SET max_parallel_maintenance_workers = 7;            -- plus leader
CREATE INDEX records_emb_hnsw ON ONLY records
  USING hnsw ((embedding::halfvec(1536)) halfvec_cosine_ops);
CREATE INDEX CONCURRENTLY records_p07_emb ON records_p07
  USING hnsw ((embedding::halfvec(1536)) halfvec_cosine_ops);
ALTER INDEX records_emb_hnsw ATTACH PARTITION records_p07_emb;
SELECT phase, round(100.0 * blocks_done / nullif(blocks_total, 0), 1) AS pct
FROM pg_stat_progress_create_index;
-- queries must use the same expression to hit the index
SELECT id FROM records
ORDER BY embedding::halfvec(1536) <=> $1::halfvec(1536) LIMIT 10;
```

**3. Key trade-offs**

- **`halfvec`:** half the memory and disk, with a small recall loss that you can measure. Every query must cast to the same expression.
- **Partitioning:** builds fit in memory and can be resumed. But a query that cannot skip partitions searches every partition's index and merges the results. Each partition adds latency. Partition on a column that searches already filter on, such as record year or agency.
- **Scaling up for the build:** a short cost, compared with missing the release window.
- **Versions:** flexible server lists pgvector 0.8.7, while the project released 1.0.0 on 2026-12-08. The settings here exist in both, but some defaults differ (iterative scans, IVFFlat probes). Plan for the version Azure actually runs.

#### Follow-up question and quick answer

> **Follow-up:** Can you build the index on a read replica and promote it?
>
> **Quick answer:** No. Replicas are read-only. Index builds run on the primary and copy to replicas through WAL (the change log). Instead, practise the timing on a restored copy, then build on the primary in planned windows, one partition at a time.

> 🔗 **Go deeper:** [Q627. Concurrent index build that waited three hours](#sa-m13/h-q627-concurrent-index-build-that-waited-three-hours) · [pgvector HNSW, iterative scans and pgdiskann](#rag-embeddings-indexes/h-7-postgresql-pgvector-hnsw-iterative-scans-and-pgdiskann)

### Q754. Qdrant yellow status after a 25 million bulk load

> **Scenario.** A travel search site loads 25 million hotel review vectors into Qdrant at once. For six hours after, searches take 3 s, not 40 ms, and the collection shows yellow status, though every item was accepted. What is the engine still doing? How do you bulk load without slowing live search?

> **The idea:** A saved vector isn't always an indexed one. Background work continues after the load, and searches are slow until it finishes.

#### Architectural answer

**1. Root cause / core challenge**

In Qdrant, when a write is confirmed, the point (a vector with its data) is safely stored. It does not mean the point is indexed. Points go into segments (blocks of storage). Background optimisers (cleanup jobs) do the heavy work later:

- The **indexing optimiser** builds an HNSW graph once a segment passes `indexing_threshold`.
- The **merge optimiser** joins small segments into large ones.
- The **vacuum optimiser** removes deleted points.

Qdrant's docs define yellow as "collection is optimizing". It turns green when the waiting work is done.

For those six hours, searches had two problems at once:

- They checked every vector in the unindexed segments, because no graph existed for them yet.
- They shared CPU and disk with the optimisers.

Qdrant's own latency guide shows the same pattern. After a load, searches take hundreds of milliseconds to seconds while the optimisers work through the backlog. The load went into the collection serving live traffic, so users paid for the indexing.

**How to prove it:**

- `GET /collections/{name}` shows `status: yellow` and `indexed_vectors_count` well below `points_count` (Qdrant calls these counts approximate).
- From v1.17, the `/collections/{name}/optimizations` endpoint lists queued and running jobs.
- Node CPU stays at the maximum, and query latency follows the size of the backlog.

**2. Production architectural fix**

1. **Now.** If live clients use this collection, you can limit optimiser threads (`max_optimization_threads`, `max_indexing_threads`). In Qdrant's test, one thread each lowered p95 but made the backlog take about 6.8 times longer. Another option is `prevent_unoptimized` (experimental, from 1.17.1). It hides points in large unindexed segments from search until they are indexed. These "deferred points" are safely stored but not yet searchable. So recent writes are missing from results for a while.
2. **Load into a new collection, never the live one.** Create `reviews_v2` with `indexing_threshold: 0`. The current bulk-import guide recommends this, so nothing is indexed during the load. Older tutorials also showed `m: 0` for the same purpose.
   - Create the payload (metadata) indexes before uploading, so filterable HNSW can add its extra links for filters.
   - Use two to four shards per machine, batches of 64–256 points and two to four parallel upload workers.
   - 25 million vectors may not all fit in RAM (at an example 768 dimensions in float32, that is about 77 GB). Then set the per-vector `memory` tier.
   - Qdrant 1.19 introduced `memory` with the values `pinned`, `cached` and `cold`.
   - It replaces the old flags. `cold` maps to `on_disk: true`, `cached` to `on_disk: false`, and `always_ram: true` on quantised vectors becomes `pinned`.
3. **Turn indexing on again, then wait.** PATCH `indexing_threshold` back. The current guide gives the default as 10,000 KB. Older docs showed 20,000, so check your version. Wait for green and for `indexed_vectors_count` to catch up. The status can show green for a short time before the optimiser starts, so it must stay green.
4. **Check before users see it.** Measure recall against exact search on `reviews_v2`, and warm it up with replayed queries.
5. **Switch in one step.** Send `delete_alias` and `create_alias` in one request. Qdrant applies multiple alias actions as one unit. Every client queries the alias `reviews`, never a collection name.
6. **Keep the build apart.** If both collections share nodes, the optimiser still takes CPU from live search. Build on separate nodes or a separate cluster, or limit the build collection's threads.

```http
# shape only - check the current Qdrant API
PUT /collections/reviews_v2
{ "vectors": { "size": 768, "distance": "Cosine" }, "shard_number": 4,
  "optimizers_config": { "indexing_threshold": 0 } }
# create payload indexes, then upload in batches of 64-256
PATCH /collections/reviews_v2
{ "optimizers_config": { "indexing_threshold": 10000 } }
# wait: status green and indexed_vectors_count caught up
POST /collections/aliases
{ "actions": [
  { "delete_alias": { "alias_name": "reviews" } },
  { "create_alias": { "collection_name": "reviews_v2", "alias_name": "reviews" } } ] }
```

```mermaid
flowchart LR
  C["Create reviews_v2<br/>indexing threshold 0"] --> P["Payload indexes<br/>before upload"]
  P --> U["Bulk upload<br/>batches 64-256"]
  U --> I["Re-enable indexing"]
  I --> G{"Green and indexed<br/>count caught up?"}
  G -->|"no"| I
  G -->|"yes"| R["Recall check<br/>and warm-up"]
  R --> S["One-step alias switch"]
  L["Live clients use<br/>alias reviews"] --> S
```

**3. Key trade-offs**

- **Blue-green collections** (old and new side by side) need double the RAM and disk during the switch. Size the cluster for two copies, or build elsewhere.
- **Indexing off during the load** means the new collection cannot serve queries until it is indexed. That is fine when it is hidden behind an alias, and wrong for a live collection.
- **`prevent_unoptimized`** gives steady latency, but new data appears later. Choose it for constant high-volume loading. Choose a new collection plus an alias switch for full reloads from time to time.

#### Follow-up question and quick answer

> **Follow-up:** After a node restart the collection shows grey, not yellow. Is the data lost?
>
> **Quick answer:** No. Qdrant's docs define grey as optimisation that is waiting, typically after a restart during optimisation. Send any update, for example a PATCH with an empty `optimizers_config`, to start the optimisers again.

> 🔗 **Go deeper:** [Migrating products-v1 to products-v2 without downtime](#de-vector-pipelines/h-migrating-products-v1-to-products-v2-without-downtime) · [Reconciliation: trust, but count](#de-vector-pipelines/h-reconciliation-trust-but-count)

### Q755. Exhaustive KNN for regulated near-duplicate detection

> **Scenario.** A drug research group must find near-duplicate compound records among 300,000 vectors in Azure AI Search. Its regulator treats a missed match as a finding. Do you define an `exhaustiveKnn` field, keep HNSW and set `exhaustive` at query time, or run both? What does each cost?

> **The idea:** **Exact search** compares every vector, so it misses nothing. On a small set it can be affordable, and you can prove it.

#### Architectural answer

**1. Root cause / core challenge**

At 300,000 vectors, exact search is affordable. The important thing is to prove "zero approximate misses" and keep it true.

Assume example 1,536-dimension `Edm.Single` vectors. That is 300,000 × 6 KB ≈ 1.8 GB of raw data. Learn's table puts the extra HNSW memory at about 1% for that dimension with `m = 4`. Learn describes three behaviours:

- An **`exhaustiveKnn` field** compares the query with every vector. It is loaded in pages at query time and uses no vector index quota. But you can never query it with HNSW.
- An **HNSW field** keeps its graph in memory, which counts against quota. It still accepts `"exhaustive": true` on any query.
- **Exhaustive KNN** is also Learn's recommended way to build correct results for recall testing.

A miss can also happen in other ways, with any algorithm:

- **Quantisation or shortened dimensions** on the field. Compressed scoring with rescoring is still approximate, so keep this field uncompressed.
- **A `k` limit.** A compound may have more than `k` near-duplicates.
- **Post-filtering** (filtering after the search). It can remove matches that pre-filtering would keep.
- **The score formula.** For cosine, `@search.score = 1 / (1 + cosine distance)`. So you must convert the regulator's threshold correctly.
- **The embedding itself.** It does not understand chemistry. Two different salts may get close vectors, and a duplicate drawn differently may not.

**2. Production architectural fix**

1. **Use a compliance field that is always exact.** Define `compoundVecExact` with an `exhaustiveKnn` profile and no compression. Nobody can forget a flag. The schema itself shows an auditor that approximate search is impossible on this field. It costs no vector quota.
2. **Add an HNSW field only if chemists need to explore interactively.** Querying it with `exhaustive: true` would also be exact. But a "run both" design stores the vectors twice. That cost is worth it only to keep exploring traffic away from the audited path.
3. **The check for each record.** For each new record, run an exhaustive query with `k = 50` in `preFilter` mode (the default). If the 50th score is still above the threshold, query again with a larger `k` until the last results fall below it. The `threshold` parameter is still in preview, so apply the cut in code.
4. **Run the full comparison offline.** 300,000 queries, each checking 300,000 vectors, is 9 × 10¹⁰ comparisons. Do it as an exact matrix multiply, in blocks, in a batch job. This gives a separate result to compare with the service's own exhaustive results.
5. **Confirm with chemical structure.** Treat vector hits as candidates. A fixed rule checks structure identity (standard identifiers, fingerprint similarity). A person reviews cases close to the threshold. These make the final decision.
6. **Keep evidence.** Log the index version, embedding model version, query parameters, scores and decisions, so you can reproduce any result.

```mermaid
flowchart LR
  N["New compound record"] --> E["Embed with pinned<br/>model version"]
  E --> Q["Exhaustive query<br/>k 50, preFilter"]
  Q --> T{"50th score above<br/>threshold?"}
  T -->|"yes"| K["Re-query with<br/>larger k"]
  K --> T
  T -->|"no"| C["Structure check<br/>and review band"]
  O["Offline all-pairs<br/>exact sweep"] --> C
  C --> L["Evidence log"]
```

**3. Key trade-offs**

| Choice | Exactness | Cost |
|---|---|---|
| `exhaustiveKnn` field | Exact because of the schema | No vector quota. Every query checks every vector |
| HNSW + `exhaustive: true` | Exact only when the flag is set | Graph memory in quota. One field serves both uses |
| Both fields | Exact path kept separate | Vectors stored twice. One more field to keep in step |

At 300,000 vectors, choose the `exhaustiveKnn` field and the offline comparison. Think again only if the data grows towards tens of millions and full scans are too slow.

#### Follow-up question and quick answer

> **Follow-up:** The embedding model will soon be retired. If you embed everything again, must you answer the regulator's question again?
>
> **Quick answer:** Yes. A new model changes every distance, so you must set the threshold again using labelled duplicate pairs. Run the full offline comparison again on the new vectors. Explain any differences, and record both model versions in the evidence log before the switch.

> 🔗 **Go deeper:** [Measure HNSW recall against exhaustive search](#rag-embeddings-indexes/h-3-python-measure-hnsw-recall-against-exhaustive-search) · [Vector search with filters: pre vs post](#azure-semantic-search/h-vector-search-with-filters-pre-vs-post)

### Q756. Nightly delete and re-insert decays an HNSW graph

> **Scenario.** A car sharing marketplace deletes and re-inserts 8% of its 12 million listing vectors in pgvector every night. After three months, HNSW recall fell nine points and the index is twice as big, though row count is the same. What happens inside the graph, and how do you maintain it?

> **The idea:** Deleted entries stay in the graph until it's cleaned. Heavy daily churn makes the index bigger and worse at finding neighbours.

#### Architectural answer

**1. Root cause / core challenge**

Each night, 960,000 rows (8% of 12 million) leave dead tuples (old row versions). And 960,000 new entries join the HNSW graph. The row count stays the same, but the index does not.

- **A delete does not leave the graph.** The dead entry keeps its place and its links until VACUUM (cleanup) processes the index.
- **pgvector's HNSW vacuum is expensive.** It runs in phases.
  - It removes pointers to dead rows (heap TIDs).
  - For every live entry that points at a deleted one, it searches for neighbours again at `ef_construction`. Then it rewrites that entry's neighbour list.
  - Only then does it mark the deleted entries so their space can be used again.

  The README says vacuuming "can take a while" for HNSW and suggests reindexing first.
- **Default autovacuum waits too long.** With a scale factor of 0.2 (check the server's value), the table waits for about 2.4 million dead tuples. That is roughly three nights of changes. Each run then has millions of entries to repair. So it can still be running when the next load starts.
- **Both symptoms follow from this.**
  - Until a vacuum finishes, new entries are added at the end. This explains the doubled size.
  - Searches still walk through dead entries. The table check then removes them, so they waste part of the `hnsw.ef_search` candidate list (default 40).
  - New entries link to neighbours that later disappear. The graph gets damaged, and recall falls.

How to prove it:

- `pg_stat_user_tables` shows high `n_dead_tup`, with `last_autovacuum` runs that are rare or long. `pg_stat_progress_vacuum` shows hours in the index phase.
- `pg_relation_size` on the index grows while `count(*)` stays flat.
- Restore a point-in-time copy and `REINDEX` it. Measure recall@10 against exact search (`SET enable_indexscan = off`) on 500 sampled queries. If the fresh index recovers the nine points, the cause is maintenance, not changing data.

**2. Production architectural fix**

1. **Recover now.** At a quiet time, run `REINDEX INDEX CONCURRENTLY`, then `VACUUM`, as the README advises. Set `maintenance_work_mem` big enough for the graph, leave disk space for a second copy, and watch replica lag. See [Q637](#sa-m13/h-q637-weekly-reindex-lagging-geo-replica-permanent-storage-growth).
2. **Stop the rewriting.** Most of the 8% are listings where price or availability changed, not the text.
   - Move vectors into a narrow `listing_vector` table, keyed by listing, with a content hash (a fingerprint of the text) and the model version.
   - Write a new vector only when the hash changes. Delete only removed cars.
   - Keep columns that change often in the main table, where their updates never touch the HNSW index. On a single table, any non-HOT update (one that PostgreSQL cannot do in place) adds a new entry to every index, including HNSW. In an example, this cuts changes from 8% to about 1%.
3. **Vacuum little and often.** Set autovacuum settings on this table so that it runs after each night's load, not every third night. Add a `pg_cron` VACUUM straight after the job finishes.
4. **Keep queries safe.** Azure runs pgvector 0.8.7, where iterative index scans are off by default (pgvector 1.0 turns them on). Set `hnsw.iterative_scan`. Then a query that loses candidates keeps scanning instead of returning too few results.
5. **Add guardrails.**
   - Run a weekly recall check against exact search.
   - Alert on index bytes per live row.
   - Schedule `REINDEX CONCURRENTLY` when that ratio passes an agreed limit, for example 1.3 times the value after a build (illustrative).

```sql
-- shape only - check the current docs
ALTER TABLE listing_vector SET (
  autovacuum_vacuum_scale_factor = 0,
  autovacuum_vacuum_threshold   = 100000,
  autovacuum_vacuum_cost_delay  = 0);

-- nightly: write a vector only when the listing text changed
INSERT INTO listing_vector (listing_id, content_hash, model_ver, embedding)
SELECT listing_id, content_hash, model_ver, embedding FROM staging_vectors
ON CONFLICT (listing_id) DO UPDATE
SET content_hash = EXCLUDED.content_hash,
    model_ver    = EXCLUDED.model_ver,
    embedding    = EXCLUDED.embedding
WHERE listing_vector.content_hash IS DISTINCT FROM EXCLUDED.content_hash;
```

**3. Key trade-offs**

- **Splitting the table** adds a join to the query and one more table to keep correct. But it removes most of the index changes.
- **REINDEX CONCURRENTLY** needs twice the index space and hours of disk work, and it adds load to replicas. Schedule it from the ratio, not from the calendar.
- **Strong autovacuum on this table** competes with daytime queries. Repairing 100,000 entries each night is far cheaper than repairing 2.4 million at once.

#### Follow-up question and quick answer

> **Follow-up:** Would partitioning the listings table make this easier?
>
> **Quick answer:** For maintenance, yes. Each partition has a small HNSW index to vacuum or rebuild. But a query without a partition filter searches every partition and merges results, which adds latency. Partition only if most searches include the key, such as region.

> 🔗 **Go deeper:** [pgvector HNSW, iterative scans and pg_diskann](#rag-embeddings-indexes/h-7-postgresql-pgvector-hnsw-iterative-scans-and-pgdiskann) · [Split what changes often from what carries meaning](#de-vector-pipelines/h-split-what-changes-often-from-what-carries-meaning) · [Q608. Default autovacuum on a 1.8-billion-row table](#sa-m13/h-q608-default-autovacuum-on-a-1-8-billion-row-table)

### Q757. Quantized flat over 30 million clause vectors

> **Scenario.** A legal search platform puts a `quantizedFlat` vector index on an Azure Cosmos DB for NoSQL container of 30 million clause vectors. Each similarity query now costs thousands of RU, and cases with only a few hundred clauses behave differently. How do you choose `flat`, `quantizedFlat` or `diskANN`, and tune the search list size?

> **The idea:** A flat index checks every compressed vector in its search scope. That's fine for small scopes and very costly for huge ones.

#### Architectural answer

**1. Root cause / core challenge**

`quantizedFlat` is a **brute-force** index. It compares the query with every compressed vector in the query's scope (the set being searched). Learn recommends it when the scope is **50,000 vectors or fewer**, and suggests `diskANN` above that.

- **The big problem.** An unscoped query (with no filter) covers all 30 million vectors, 600 times the guideline. It goes to every physical partition, and each partition scans all of its data. RU (request units, the Cosmos DB cost measure) grows with the number of vectors scanned.
- **Small matters.** With a filter to a few hundred clauses, `quantizedFlat` is cheap. But it still compares *compressed* (product-quantised) vectors, so recall is "slightly less than 100%". For e-discovery (searching documents for a legal case), a missed clause is a defect.
  - If you switch everything to `diskANN`, a narrow matter filter becomes a classic problem. The search must find a few hundred matches in a graph of millions. So you pay more RU or get fewer results.
- **`flat` cannot be used.** It is exact but limited to **505 dimensions**.

How to prove it:

- Log `x-ms-request-charge` for the same query, with and without the matter filter.
- Plot RU against the number of vectors in scope.
- Measure recall for each matter size against brute force. `VectorDistance(..., true)` forces an exact scan.

```mermaid
flowchart TD
  Q["Similarity query"] --> S{"Vectors in scope?"}
  S -->|"few hundred, one matter"| B["Brute force over full vectors<br/>exact, RU limited by matter"]
  S -->|"up to about 50,000"| QF["quantizedFlat with<br/>matter filter"]
  S -->|"over 50,000 or cross-matter"| D["diskANN<br/>tune list multipliers"]
  D --> SH["Matter-scoped at scale:<br/>sharded diskANN on matterId"]
```

**2. Production architectural fix**

1. **Limit the cost now.** Make `TOP N` and a matter filter required in the API. Learn warns that leaving out `TOP N` costs more RU.
2. **Choose the method by scope size.**
   - **Small matters:** brute force over full-precision vectors. It gives exact recall, at a cost that grows with the matter's size.
   - **Large matters and search across matters:** `diskANN`.
   - **Many queries limited to one matter:** test **sharded DiskANN** (a separate graph per key). With `vectorIndexShardKey: ["/matterId"]`, each matter gets its own smaller graph. A `WHERE` on that key targets it, which Learn says lowers RU and improves recall. Check the feature's current status, and test how shards smaller than 1,000 vectors behave.
3. **Tune build settings and query settings separately.**
   - `quantizationByteSize` (1–512, default chosen by the system) sets the size of the compressed code, for both index types. Larger is more accurate, but costs more RU and latency.
   - `indexingSearchListSize` (10–500, default 100; `diskANN` only) is the **build-time** candidate list. Raising it improves the graph, but slows indexing and loading.
   - At query time, `VectorDistance` options do the work:
     - `searchListSizeMultiplier` sets the DiskANN search list.
     - `quantizedVectorListMultiplier` sets the compressed candidate list.
     - `filterPriority` sets how much weight the `WHERE` filter has against the graph search.
   - Try several values of each on a golden set (queries with known correct answers). Plot recall@k against RU.
4. **Move to a new container. Do not edit the old one.** The index policy page says vector policies and indexes are **immutable after creation** (they cannot change), so create a new container.
   - Give it dedicated throughput. Learn says vector search is not supported on accounts with shared throughput.
   - Copy the data from the change feed (the log of changes) at a limited rate. Learn warns that loading over 5 million vectors quickly needs extra build time.
   - Compare both, then switch.
5. **Add guardrails.**
   - Alert on an RU budget for each query.
   - Keep a recall check for each matter size.
   - Log the model version and parameters for every production search.

```json
// shape only - check the current docs
"vectorIndexes": [
  { "path": "/clauseVector", "type": "diskANN",
    "quantizationByteSize": 128, "indexingSearchListSize": 200,
    "vectorIndexShardKey": ["/matterId"] } ]
```

```sql
SELECT TOP 20 c.id, c.clauseRef FROM c
WHERE c.matterId = @matter
ORDER BY VectorDistance(c.clauseVector, @q, false,
  {searchListSizeMultiplier: 10, filterPriority: 0.75})
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Brute force for small matters | Exact, easy to defend | RU grows with matter size |
| `quantizedFlat` | Cheap with a filter | Small loss from compression. Grows in a straight line |
| `diskANN` | Lowest RU at 30 million | Approximate. Results can differ between replicas |
| Sharded DiskANN | Small graph for each matter | Check its status. Untested below 1,000 vectors |

#### Follow-up question and quick answer

> **Follow-up:** The lawyers for the other side ask you to prove that the search found every relevant clause. What do you say?
>
> **Quick answer:** ANN helps to find likely matches. It is not proof: each replica builds its own DiskANN index, so results can differ between runs. For results we hand over, we run an exact brute-force scan inside the matter, log the model and parameters, and report recall measured on a sample.

> 🔗 **Go deeper:** [Cosmos DB: a vector policy and a tenant-scoped query](#rag-embeddings-indexes/h-8-cosmos-db-a-vector-policy-and-a-tenant-scoped-query) · [Q656. Orders keyed by ID fan out for every customer](#sa-m14/h-q656-orders-keyed-by-id-fan-out-for-every-customer) · [Q670. Midday index transformation and a mid-way rollback](#sa-m14/h-q670-midday-index-transformation-and-a-mid-way-rollback)

### Q758. Indexing 3,072 dimensions in PostgreSQL for a risk board

> **Scenario.** A chip maker wants to search 90 million 3,072-dimension design note vectors in PostgreSQL, but pgvector's HNSW cannot index so many dimensions. pg_diskann can, using product quantisation (compressed vectors), still in preview. Do you accept the preview, cut vectors shorter for HNSW, or change engine? How do you defend this to the risk board?

> **The idea:** Indexes have limits on vector size. Lower precision or shorter vectors can fit, so compare them before accepting a preview feature.

#### Architectural answer

**1. Root cause / core challenge**

The claim behind the question is only half right.

- **pgvector does index 3,072 dimensions, at lower precision.** HNSW indexes the `vector` type only up to **2,000 dimensions**. Each index entry must fit on an 8 KB page, and 3,072 float32 values take 12 KB. But the README lists `halfvec` up to **4,000** dimensions and `bit` (binary quantisation, 1 bit per dimension) up to **64,000**. A 3,072-dimension `halfvec` takes 6 KB, so it fits.
- **Azure has the tools.** Azure Database for PostgreSQL runs pgvector 0.8.7 (not the project's 1.0). It has `halfvec` and `binary_quantize`. So there is a GA way to do this without truncating (cutting dimensions).
- **In pg_diskann, the preview part matters.** The extension itself is GA (0.6.6 on PostgreSQL 14–19). But Learn says high-dimension support (up to 16,000) needs **product quantisation, which is in preview**.

The real limit is **memory**, not the number of dimensions:

| Representation | Bytes per vector | 90 million vectors |
|---|---|---|
| float32 `vector` | 12,288 | about 1.1 TB |
| `halfvec(3072)` | 6,144 | about 553 GB |
| `halfvec(1024)`, after truncation | 2,048 | about 184 GB |
| `bit(3072)` | 384 | about 35 GB |

HNSW is fast only in RAM. A 553 GB graph is close to or larger than the biggest server sizes (check current compute options), and takes days to build.

**2. Production architectural fix**

1. **Measure before you choose.**
   - Build a golden set of about 1,000 real engineer queries. Find the exact top 10 for each by brute force on a 5 million-row sample.
   - Score each option on recall@10, p95 latency, RAM and build time.
2. **First choice: GA, inside PostgreSQL.** Build a binary-quantised HNSW **expression index** (an index on a calculated value). Then re-rank the top 200 by full-precision cosine. This is the README's own pattern for keeping large indexes in memory.
   - The index is about 35 GB plus the graph. Full vectors stay in the table and are read only for candidates.
   - Binary suits embeddings centred around zero, such as text-embedding-3, but measure it.
3. **Second choice: truncation.** text-embedding-3-large accepts a `dimensions` parameter (Matryoshka, where the first dimensions carry most meaning). Embed again at 1,024 or 1,536 dimensions, or cut and re-normalise stored vectors. Store them as `halfvec` and score the result. It is cheap to query but loses information for good.
4. **Run pg_diskann with PQ (product quantisation) as a shadow copy, not in production.**
   - Build it on a cloned server. Use `max_neighbors = 96` and `pq_param_num_chunks` of about a third of the dimensions, which Learn recommends for more than 50 million rows.
   - Run real queries against it in parallel. Use it for users only when PQ reaches GA and wins on the golden set.
   - Why be careful: Learn notes that 0.5.x indexes did not work with 0.6.x inserts and needed a `REINDEX`.
5. **Change engine only for a reason other than indexing.** Azure AI Search (binary quantisation with rescoring) and Cosmos DB `diskANN` both accept 4,096 dimensions. But each is one more copy to sync, secure and pay for.
6. **Make every index easy to replace.** Keep the source text and full-precision vectors. Then you can rebuild any index in a known, practised time.

```sql
-- shape only - check the current docs
CREATE INDEX CONCURRENTLY notes_bq_hnsw ON design_notes
  USING hnsw ((binary_quantize(embedding)::bit(3072)) bit_hamming_ops);

SELECT id FROM (
  SELECT id, embedding FROM design_notes
  ORDER BY binary_quantize(embedding)::bit(3072) <~> binary_quantize($1::vector)
  LIMIT 200) c
ORDER BY c.embedding <=> $1::vector LIMIT 10;

-- shadow server only: pg_diskann with product quantisation (preview)
CREATE INDEX notes_diskann ON design_notes USING diskann (embedding vector_cosine_ops)
  WITH (product_quantized = true, pq_param_num_chunks = 1024, max_neighbors = 96);
```

**3. Key trade-offs**

How to present it to the risk board:

| Option | Status | Recall risk | Cost to leave |
|---|---|---|---|
| Binary HNSW plus re-rank | GA | Measured. Re-rank reduces it | Low: drop the index |
| Truncate plus `halfvec` | GA | Information lost for good | Embed 90 million notes again |
| pg_diskann with PQ | Extension GA, PQ preview | Low, but format may change | `REINDEX`, or go back to option 1 |
| Another engine | GA | Depends on the engine | A second platform to run |

- **Preview means preview terms.** Preview features fall under Azure's supplemental preview terms, not the GA promises. So the board should see an exit plan, not a promise.
- **The request to the board:** "ship on GA and test the preview as a shadow copy. Look again when PQ reaches GA or recall falls below the agreed minimum."

#### Follow-up question and quick answer

> **Follow-up:** The board asks: what happens if the PQ preview changes, or is removed, after you start using it?
>
> **Quick answer:** Nothing is permanent. Full vectors stay in the table, and every index is built from them. We test the binary HNSW index definition every quarter and measure the rebuild time. So going back is a planned change of some hours, not a project to embed everything again.

> 🔗 **Go deeper:** [pgvector HNSW, iterative scans and pg_diskann](#rag-embeddings-indexes/h-7-postgresql-pgvector-hnsw-iterative-scans-and-pgdiskann) · [Matryoshka truncation](#rag-embeddings-indexes/h-matryoshka-truncation-smaller-vectors-on-purpose) · [Choosing where vectors live](#rag-embeddings-indexes/h-choosing-where-vectors-live)

### Q759. Song-similarity latency cliff at 30 million tracks

> **Scenario.** A music company's pgvector similar song service answered in 15 ms for months. Then it jumped to 400 ms overnight with no release, on the day the list passed 30 million tracks. CPU is idle and disk reads are 40 times higher. What limit did the index pass, and what are your options?

> **The idea:** An HNSW search makes many hops, one after another. When the index no longer fits in memory, each hop may wait for disk.

#### Architectural answer

**1. Root cause / core challenge**

The HNSW index **grew larger than memory**. Memory here means `shared_buffers` (the database cache) plus the operating system's page cache.

- **Every hop is a page read.** An HNSW search is a chain of steps (hops), and each depends on the one before. Each hop reads an entry's page, compares distances and picks the next neighbour.
- **In memory, hops take microseconds.** While the index was cached, hundreds of hops per query cost very little.
- **On disk, hops wait in line.** Once the index is larger than the cache, some hops become disk reads of a millisecond or more each. They run **one after another**, not in parallel. So the CPU is idle and waits for I/O (disk reads).
- **The way it reads makes a sudden jump.** Graph reads are close to random. There is no small popular part to keep in cache. So once the index is bigger than memory, the share of cache misses jumps. It does not rise slowly.

Example maths:

- 30 million vectors at 512 float32 dimensions is 2 KB each: about 61 GB of vectors.
- With the graph at the default `m` of 16, the index is roughly 65–70 GB.
- A 64 GiB server with about 16 GB of `shared_buffers` can no longer hold it.
- If 100 hops per query miss the cache at 4 ms each, that is the 400 ms you see.

How to prove it:

- `EXPLAIN (ANALYZE, BUFFERS)` with `track_io_timing`: `shared read` replaces `shared hit`, and I/O time explains the latency.
- `pg_statio_user_indexes`: `idx_blks_read` has jumped compared with `idx_blks_hit`. The index's `pg_relation_size` is larger than memory can cache.
- `pg_stat_activity` shows `DataFileRead` waits. Azure Monitor shows higher read IOPS and queue depth, with flat CPU.

```mermaid
flowchart LR
  Q["Similarity query"] --> H["Next graph hop"]
  H --> C{"Page in cache?"}
  C -->|"yes, microseconds"| H
  C -->|"no"| D["Storage read<br/>about 1 to 5 ms"]
  D --> H
  H --> R["Top 20 songs"]
```

**2. Production architectural fix**

1. **Reduce the harm today.**
   - Move to a memory-optimised size. Its RAM should hold the index plus the busy part of the table. This needs a restart, so choose a quiet time. Then load the cache with `pg_prewarm`.
   - More IOPS only makes each miss shorter. pgvector 1.0 adds asynchronous index I/O (reading ahead without waiting), but Azure runs 0.8.7, so do not count on it.
2. **Make the index smaller: the lasting fix.**
   - **`halfvec` expression index:** about half the size. Queries must use the same cast, or the query planner ignores the index.
   - **Binary quantisation with re-ranking:** vector data about 32 times smaller. Re-rank the top 100 using full vectors. The README recommends it to "keep indexes in-memory at scale".
   - **Fewer dimensions**, but only if the song model supports truncation (Matryoshka) or you train it again. Measure recall again in both cases.
3. **Partition only if queries are limited.** Partitioning by market helps only if similarity queries include the market. Otherwise every partition's index is searched, which means more disk reads, not fewer.
4. **pg_diskann** keeps compressed (product-quantised) vectors in memory. It reads full vectors from disk only to re-rank. Learn suggests `max_neighbors` 64 with `product_quantized` for 1–50 million rows. PQ is in preview: test it, but it is not today's fix.
5. **Guardrails.**
   - Alert when index size passes an agreed share of RAM, for example 60% (illustrative).
   - Use catalogue growth to predict when you will reach that limit.
   - Load-test at 1.5 times today's catalogue.

```sql
-- shape only - check the current docs
SELECT pg_size_pretty(pg_relation_size(indexrelid)) AS idx_size,
       idx_blks_hit, idx_blks_read
FROM pg_statio_user_indexes WHERE indexrelname = 'songs_vec_hnsw';

-- about half the size; queries must use the same cast
CREATE INDEX CONCURRENTLY songs_vec_half ON songs
  USING hnsw ((embedding::halfvec(512)) halfvec_cosine_ops);

SELECT id FROM songs
ORDER BY embedding::halfvec(512) <=> $1::halfvec(512) LIMIT 20;
```

**3. Key trade-offs**

| Option | Speed of relief | Recall | Cost and risk |
|---|---|---|---|
| More RAM | Hours | Unchanged | A bigger bill, and the problem returns as data grows |
| `halfvec` | A day, for the index build | Usually almost the same. Measure it | Queries must change to match the cast |
| Binary plus re-rank | Days | Depends on the model. Test it | More query code. Some table reads |
| Partitioning | Weeks | Unchanged | Searches all partitions if queries have no filter |
| pg_diskann PQ | Weeks | High with re-rank | Preview feature |

The usual answer is more RAM this week and `halfvec` this month. Then put the ratio of index size to RAM on the capacity dashboard.

#### Follow-up question and quick answer

> **Follow-up:** Why didn't latency rise slowly as the catalogue grew?
>
> **Quick answer:** HNSW reads its pages almost at random, so there is no popular part for the cache to keep. While the index fits in memory, nearly every hop is found there. Just above that size, a fixed share of hops miss on every query, and those waits add up one after another. A nightly job that empties the cache, such as a backup or a bulk load, can also make the change appear overnight.

> 🔗 **Go deeper:** [Choosing where vectors live](#rag-embeddings-indexes/h-choosing-where-vectors-live) · [Quantisation: making vectors smaller](#rag-embeddings-indexes/h-quantisation-making-vectors-smaller) · [Q638. Five-minute write spikes at the IOPS ceiling](#sa-m13/h-q638-five-minute-write-spikes-at-the-iops-ceiling)

## Quantisation, oversampling, truncation and memory sizing (Q760–Q767)

**Quantisation** stores each vector in fewer bits to save memory. These cases show what that costs in recall and how to check it.

### Q760. Vector quota at 70 percent of the catalogue

> **Scenario.** A video service's catalogue index in Azure AI Search reaches its vector index limit at 70% of the planned titles. The platform team asks for two more partitions. You think the vectors are stored wastefully. Explain `Edm.Half`, scalar quantisation, `stored: false` and cutting dimensions, and what each does to recall and cost.

> **The idea:** Vector indexes live in memory, so bytes per vector decide capacity. Store smaller numbers and fewer copies before adding hardware.

#### Architectural answer

**1. Root cause / core challenge**

The vector index quota is a limit on **memory**, applied to each partition, because HNSW graphs must stay in memory. It is a hard limit: indexing fails once you reach it. Learn's sizing formula is raw size × (1 + algorithm overhead) × (1 + deleted-documents ratio).

An example of how the numbers may look:

- 16 million planned vectors (titles × locales × fields), from text-embedding-3-small at 1,536 dimensions.
- Stored as `Collection(Edm.Single)`: 6,144 bytes per vector.
- An S1 service with two partitions (35 GB each for new services) has a 70 GB quota.
- At 70% of plan, 11.2 million × 6,144 bytes is about 69 GB, before the extra graph memory. That is the limit.
- A catalogue update is a delete plus an insert inside the index, so the deleted-documents ratio adds more.

There are four options to shrink vectors, but only three change the quota:

| Lever | Bytes per vector | 16 million vectors | Effect on vector quota |
|---|---|---|---|
| Today, `Edm.Single` | 6,144 | about 98 GB | Baseline |
| `Edm.Half` | 3,072 | about 49 GB | Halves it |
| Scalar int8 | 1,536 | about 25 GB | A quarter |
| Binary | 192 | about 3 GB | Learn says up to 28 times smaller |
| Binary with `truncationDimension` 1,024 | 128 | about 2 GB | Smallest |
| `stored: false` | Unchanged | Unchanged | **None: disk only** |

How to prove it: `GET /servicestats` shows `vectorIndexSize` use against its quota, and index statistics show `vectorIndexSize` for each index.

**2. Production architectural fix**

1. **Choose the option by measured recall.**
   - **Scalar int8 with rescoring:** int8 stores 1 byte per number, so a quarter of the memory. Rescoring (checking the candidates again) uses the full-precision originals (`preserveOriginals`). Oversampling (fetching extra candidates) defaults to 4.
   - **`Edm.Half`:** half the memory on its own. Once a field is quantised, its main saving is on disk, in the originals kept for rescoring.
   - **Binary:** Learn says it works best above 1,024 dimensions, so it is worth testing at 1,536.
   - **Truncation** (keeping only the first dimensions): only with text-embedding-3 models, only together with scalar or binary quantisation, and at 1,024 or more with binary.
2. **Build a new index.** You cannot change an existing field's type or add compression to it. You also cannot set `stored: false` on a field added to an existing index. So create `catalogue-v2` and switch with an index alias. If the current field is stored, set `retrievable` to true (allowed without a rebuild) and export the vectors. Then you do not pay to embed them again.
3. **Add capacity for the move.** The old and new indexes share the quota until the switch (69 GB plus about 25 GB). Add the two partitions for the week of the move, then remove them.
4. **Set `stored: false` only if your writes allow it.** It saves up to 50% of disk per field and nothing in memory. With it set, a `merge` that leaves out the vector **loses the vector without any error**. If availability updates use `merge`, keep it `true`.
5. **Prove recall.**
   - Compare recall@10 against exhaustive search (`exhaustive: true`) on golden queries, for each locale.
   - Alert when vector quota reaches 70%.

```json
// shape only - check the current docs
{ "name": "synopsisVec", "type": "Collection(Edm.Half)", "searchable": true,
  "retrievable": false, "stored": true, "dimensions": 1536,
  "vectorSearchProfile": "hnsw-sq8" },
"vectorSearch": {
  "algorithms": [{ "name": "hnsw-1", "kind": "hnsw" }],
  "compressions": [{ "name": "sq8", "kind": "scalarQuantization",
    "scalarQuantizationParameters": { "quantizedDataType": "int8" },
    "rescoringOptions": { "enableRescoring": true, "defaultOversampling": 4,
      "rescoreStorageMethod": "preserveOriginals" } }],
  "profiles": [{ "name": "hnsw-sq8", "algorithm": "hnsw-1", "compression": "sq8" }] }
```

**3. Key trade-offs**

| Lever | Recall | Cost |
|---|---|---|
| Two more partitions | Unchanged | Two more search units for every replica, permanently |
| `Edm.Half` | Almost the same. Weaker when data is very similar | One rebuild |
| Scalar plus rescoring | Small loss, mostly recovered | Query CPU for rescoring. Originals use disk |
| Binary, plus truncation | Highest risk. Test it | Least memory. With `discardOriginals`, you cannot undo it |
| `stored: false` | None | Saves disk only. Partial updates can lose data silently |

#### Follow-up question and quick answer

> **Follow-up:** Exhaustive KNN uses no vector quota at all. Why not switch to it?
>
> **Quick answer:** It loads vectors in pages and checks every one in scope on each query. At 16 million vectors, you pay that CPU and latency on every search. Keep it for small, filtered sets and for checking recall, not for the main catalogue.

> 🔗 **Go deeper:** [Quantisation: making vectors smaller](#rag-embeddings-indexes/h-quantisation-making-vectors-smaller) · [Matryoshka truncation](#rag-embeddings-indexes/h-matryoshka-truncation-smaller-vectors-on-purpose) · [HNSW knobs in Azure AI Search](#azure-semantic-search/h-hnsw-knobs-as-named-in-azure-ai-search)

### Q761. Binary quantisation on a 768-dimension embedding

> **Scenario.** A retail bank turns on binary quantisation (1 bit per number) in Azure AI Search for 768-dimension vectors from its own open-source embedding model. Even with rescoring, recall at 10 drops from 0.93 to 0.74. Why does this model suit 1-bit compression poorly? What do you test before giving up?

> **The idea:** **Binary quantisation** keeps one bit per number. It suits some models far better than others, so test it on yours.

#### Architectural answer

**1. Root cause / core challenge**

Binary quantisation keeps **one bit per dimension**. It works only as well as the information in each bit. Two features of this model work against it.

- **Too few bits.** 768 dimensions become 768 bits. Learn says binary quantisation is "particularly effective for embeddings with dimensions greater than 1024". For smaller vectors it recommends testing quality, or trying scalar instead.
- **Bits that rarely change.** Learn also says binary quantisation "performs very well when embeddings are centered around zero". It notes that most popular OpenAI, Cohere and Mistral models are centred. Many self-hosted models are not: some dimensions are always shifted far to one side. If a dimension is positive for 95% of documents, its bit is almost the same everywhere. So the code is in practice much shorter than 768 bits. Then Hamming distances (the count of different bits) are all close together.

Rescoring cannot fix this, because it only **re-orders the candidates that the binary step found**. With the default `defaultOversampling` of 4 and `k` = 10, that is 40 candidates. If a true neighbour is at rank 150 in the binary results, full-precision rescoring never sees it.

Also check `rescoreStorageMethod`. With `discardOriginals`, rescoring uses the binary dot product, not the original floats.

**How to prove it** on a sample of 100,000 documents and 1,000 real queries:

1. For each dimension, check the balance of positive and negative values. Count the dimensions where more than 90% of values have the same sign (an example limit).
2. Calculate **candidate recall**: how many of the exact full-precision top 10 appear in the binary top 40, 100 and 200.

```python
# shape only: offline diagnosis on exported float vectors
import numpy as np
X = np.load("docs_768.npy"); Q = np.load("queries_768.npy")   # float32
pos = (X > 0).mean(axis=0)
skewed = int(((pos > 0.9) | (pos < 0.1)).sum())                # near-constant bits
def bits(a, mu=0.0): return np.packbits((a - mu) > 0, axis=1)
def cand_recall(mu, depth):
    bx, bq = bits(X, mu), bits(Q, mu)
    hits = 0
    for i, q in enumerate(Q):
        truth = np.argsort(-(X @ q))[:10]
        ham = np.unpackbits(bx ^ bq[i], axis=1).sum(axis=1)
        hits += len(set(truth) & set(np.argsort(ham)[:depth]))
    return hits / (10 * len(Q))
print(skewed, cand_recall(0.0, 40), cand_recall(X.mean(axis=0), 40))
```

Candidate recall near 0.74 at 40 candidates means the binary codes are the problem, not rescoring.

**2. Production architectural fix**

1. **Limit the harm.** Keep queries on the existing uncompressed field, or the old index, until a new option passes the test. Compression lives in a **new vector profile on a new field**, so the two can run side by side.
2. **Run these tests, cheapest first,** each against the same full-precision correct results:
   - **Try more oversampling** (4, 10, 20) with `preserveOriginals`. If candidate recall at 200 is high, the model is fine and you fetched too few candidates (see [Q763](#sa-m16/h-q763-oversampling-from-4-to-20)).
   - **Centring.** Subtract the average vector of all documents before indexing, and from every query. Then re-normalise if the metric is `cosine`. This makes useless bits useful. It changes the shape of the vector space, so check that the ranking still agrees with the original floats. The average vector becomes a versioned file of the embedding pipeline, used the same way on both sides.
   - **Scalar quantisation** (`int8`, 4x smaller). This is usually the safe answer for medium dimensions.
   - **A larger or better model.** Choose one with more than 1,024 dimensions, centred output, or Matryoshka training. This means embedding everything again, so it is a migration, not a setting.
3. **Decide using the numbers.** Set a minimum recall at 10 (for example 0.90), a p95 limit, and the vector index quota you need to free. Take the cheapest option that meets all three.
4. **Guardrail.** No compression change ships without a recall report from a query set that covers all groups, attached to the change.

**3. Key trade-offs**

| Option | Size gain | Recall risk | Cost |
|---|---|---|---|
| Binary plus high oversampling | Largest (up to 28x per Learn) | Medium | Query CPU and latency |
| Binary plus centring | Largest | Low to medium | A step to version and use everywhere |
| Scalar `int8` | 4x | Low | Less quota freed |
| New model | Depends | Must be measured again | Embed everything again and switch queries |

Choose binary only when candidate recall with a small number of candidates is already high. Otherwise you pay for the compression in CPU on every query.

#### Follow-up question and quick answer

> **Follow-up:** Centring helped in offline tests. Why not just release it?
>
> **Quick answer:** It is now part of the embedding rules. Every writer and every query path must use the same average vector, and a re-embed or model upgrade needs a new one. Version it with the model and store the version on each document. Alert if a query path skips it, because recall then drops without any error.

> 🔗 **Go deeper:** [Quantisation: making vectors smaller](#rag-embeddings-indexes/h-quantisation-making-vectors-smaller) · [Oversampling and rescoring: getting the quality back](#azure-embeddings/h-oversampling-and-rescoring-getting-the-quality-back)

### Q762. Discarded originals on a binary claims index

> **Scenario.** To save storage, an insurer set `rescoreStorageMethod` to `discardOriginals` on its binary claims index. A year later, the fraud team needs full-precision rescoring and another similarity measure. Nobody can recreate the original vectors, because the source model has retired. What was lost, and how should that choice have been controlled?

> **The idea:** Discarding original vectors saves space and can't be undone. Treat it as a permanent decision with a named approver.

#### Architectural answer

**1. Root cause / core challenge**

Azure AI Search keeps up to three copies of a vector field:

- The **HNSW graph**, here holding binary codes.
- The **source JSON copy**, controlled by `stored`.
- The **original full-precision copy** used for rescoring, controlled by `rescoreStorageMethod`.

`discardOriginals` deleted the third. Learn says setting it "is irreversible" (cannot be undone). Getting that storage back "requires reindexing if you want it back". Rescoring still works, but only with the dot product of the binary embedding, never with the floats.

Three abilities were lost with it:

1. **Full-precision rescoring.** It needs the originals, and reindexing needs vectors.
2. **A new metric** (distance measure). The metric belongs to the algorithm settings. Learn allows new vector settings only on **new** fields, "not existing fields that are already vectorized". A new field needs float vectors to load.
3. **Making the same vectors again.** Every way of creating those floats used the retired model. That vector space itself is gone, so a new model means a new space.

The real failure was in decision rules. A change that cannot be undone was treated as a small storage setting. Nobody counted the value of the option it removed.

**How to prove what is left.** Do this before you accept the loss:

- `GET` the index definition. If `stored` is still `true` (the default), the source JSON copy of every vector exists. Learn says that with `stored: true` you can turn `retrievable` on without a rebuild, so you can read out the floats page by page.
- Search staging blobs, pipeline outputs, lakehouse tables and backups for the embedding arrays.

**2. Production architectural fix**

1. **Rescue the data first.** If `stored` is `true`, set `retrievable` on the vector field. Export every document's vector, key and content hash to Parquet files in a Storage Account. Tag each row with the model name and version, dimensions, normalisation and chunking version. That archive brings back every option: a new field with `preserveOriginals`, a new metric, even another engine.
2. **If nothing is left, embed again.**
   - Build a new index (or new fields) from the source claim text, with a current model and `preserveOriginals`.
   - Run old and new in parallel and compare them on a golden set of fraud cases.
   - Move all queries in one switch, because old and new vectors are in different spaces and cannot be mixed.
   - Until then, the fraud team can raise oversampling on the binary dot-product rescoring, and add keyword search for identifiers.
3. **Control changes that cannot be undone.**
   - Treat these settings as permanent: `stored: false`, `discardOriginals`, the embedding model and dimensions, and anything that throws away source text.
   - Each needs an ADR (a short written decision record). It names the saving, what is lost, the cost to reverse (a full re-embed) and the approval of every user of the data, including fraud and compliance.
4. **Keep what you need to build it again.** Store the source text, chunking settings and model identifier for every chunk (piece of text). Keep a full-precision vector archive in cool or archive storage, which costs far less than the index. Then you can always rebuild the index.
5. **Watch model retirement.** Track the retirement notice of every embedding model you use. Before retirement, embed again or confirm the archive is complete.
6. **Add a CI check.** Keep index JSON in the repo. Fail the pipeline when a permanent setting appears without an ADR reference.

```python
# shape only: CI gate on index definitions kept as code
import json, sys
idx = json.load(open(sys.argv[1])); adr = idx.get("description", "")
risky = [f["name"] for f in idx["fields"] if f.get("stored") is False]
for c in idx.get("vectorSearch", {}).get("compressions", []):
    if c.get("rescoringOptions", {}).get("rescoreStorageMethod") == "discardOriginals":
        risky.append(c["name"])
if risky and "ADR-" not in adr:
    sys.exit(f"Irreversible storage settings {risky} need an ADR reference")
```

**3. Key trade-offs**

- **Storage saved against options lost.** Per Learn, the originals use about as much storage again as the compressed index. An outside archive keeps the option at a small part of that cost, but adds a pipeline to keep in step.
- **Embedding again is the honest fix.** It costs embedding calls, a second index and a switch. It also gives the fraud team a model it can keep.
- **ADRs add work.** Use them only for changes that cannot be undone, or teams will avoid the process.
- **Choose differently** when the index really can be thrown away. That means the source text and model are guaranteed for years, and nobody needs scores for more than ranking.

#### Follow-up question and quick answer

> **Follow-up:** Could you rebuild rough float values from the binary codes? Or could you convert them into a new model's vector space?
>
> **Quick answer:** No, not in a useful way. One bit per dimension loses the size of each value. Any trained converter needs pairs of vectors from the old model, which is retired. Embed again from the source text, and treat the binary index as read-only until the switch.

> 🔗 **Go deeper:** [Versioning: knowing what produced every document](#de-vector-pipelines/h-versioning-knowing-what-produced-every-document) · [Re-embedding without mixing spaces](#rag-embeddings-indexes/h-re-embedding-without-mixing-spaces) · [Introducing Architecture Decision Records](#daily-introduce-change-team/h-scenario-2-introducing-architecture-decision-records-adrs)

### Q763. Oversampling from 4 to 20

> **Scenario.** A ticket resale platform raises query `oversampling` from the default 4 to 20 to get back recall after compression. Recall at 10 gains two points, but p95 latency triples and search CPU doubles at peak. How do you find the right oversampling, and when do you change the compression method instead?

> **The idea:** **Oversampling** fetches extra candidates and scores them again. Each step up costs more work for less extra recall.

#### Architectural answer

**1. Root cause / core challenge**

The default is correct as stated: `defaultOversampling` is 4. Learn defines the work as `k` times the multiplier. With `k` = 10, the query went from **40 candidates to 200**. Each candidate must be:

- found by HNSW over the compressed vectors;
- rescored against the full-precision originals (for scalar quantisation), or with the binary dot product.

So the work per query rose about five times. That alone doubles CPU at peak. Near full capacity, queries wait in line, which turns this into a tripled p95. Watch hybrid and semantic queries too. Learn advises `k` = 50 there, which at 20x means **1,000** candidates per vector query.

The two-point gain says the curve is **flat**. Most of the missing neighbours are not just outside the top 40. Either quantisation pushes them far down the list, or the graph never reaches them. A larger candidate set helps little in both cases. And with 1,000 queries, two points may be random noise.

**How to prove it:**

- Build correct results offline: brute-force, full-precision top 10 for a query set that covers all groups.
- Try oversampling at 2, 4, 6, 8, 10, 12, 16 and 20. Record recall at 10, candidate recall and p95 at replayed peak QPS (queries per second). Calculate a confidence interval for recall (bootstrap, by resampling).
- **Separate the misses.** Repeat with brute force over the *compressed* vectors (offline). If this also misses the same items, the loss is from quantisation. If it finds them, the loss is in the graph. Then change `efSearch`, not oversampling.

```kusto
// shape only: check names against your diagnostic settings
AzureDiagnostics
| where OperationName == "Query.Search"
| summarize p95_ms = percentile(DurationMs, 95), qps = count() / 60.0
    by bin(TimeGenerated, 1m)
| render timechart
```

```mermaid
flowchart TD
  A["Recall below target<br/>after quantisation"] --> B{"Brute force over<br/>compressed vectors<br/>also misses?"}
  B -->|"No"| C["Graph miss:<br/>tune efSearch"]
  B -->|"Yes"| D{"Curve bends at<br/>oversampling 10 or less?"}
  D -->|"Yes"| E["Set default at the bend,<br/>raise per query class"]
  D -->|"No"| F["Change compression:<br/>binary to scalar,<br/>or no quantisation"]
```

**2. Production architectural fix**

1. **Reduce the harm now.** Set the query default back to the highest value that met the p95 SLO (target), for example 4 or 6. This stops the CPU rise.
2. **Pick the bend in the curve, not the maximum.** From the tests, choose the smallest oversampling where the next step gains too little recall for each added millisecond. For example: under 0.5 points of recall at 10 per 10 ms of p95 (illustrative). Set it as `defaultOversampling` in the index, so clients do not each choose their own value.
3. **Set it per query.** `oversampling` on the query overrides the index default. Use a high value only where a miss is expensive, such as seat-map or fraud lookups. Use the default for browsing. Plan peak capacity for the mix, not for the worst type.
4. **Measure what users see.** Results may go through RRF and the semantic ranker's top 50. Then what matters is recall at 50 and end-to-end NDCG, not vector recall at 10. Often the reranker already makes up the two points.
5. **Change compression when the tests say so:**
   - the bend is above about 10 (illustrative), or recall stays below target at any depth;
   - the misses are quantisation misses on a binary field: move to scalar `int8`, or `Edm.Half` without quantisation if the quota allows;
   - the model does not suit binary (see [Q761](#sa-m16/h-q761-binary-quantisation-on-a-768-dimension-embedding)).

   This uses more vector quota. But you get recall with fewer candidates, which is cheaper on every query.
6. **Guardrail.** Treat any change to oversampling, `k` or compression as a capacity change. Run a load replay and a recall report in the pipeline. Alert on p95 and on the percentage of throttled (refused) queries.

**3. Key trade-offs**

- **Oversampling spends CPU per query to save quota.** It suits light traffic or rare important queries. It suits marketplaces with high peaks badly.
- **Scalar instead of binary** frees less quota (4x, while binary shrinks more), but needs little or no oversampling. You pay once in storage, not on every query.
- **Different settings per query type** add routing code and test cases, but keep peak capacity reasonable.
- **Adding replicas** to handle the CPU is the most expensive fix. Do it only when the tests show you really need many candidates.

#### Follow-up question and quick answer

> **Follow-up:** Why not just raise `efSearch` instead?
>
> **Quick answer:** They fix different misses. `efSearch` makes the graph search wider. It helps when brute force over the compressed vectors would have found the neighbour. Oversampling rescores more candidates, so it helps when quantisation ranked it wrongly. Find which miss you have first, then change only that setting.

> 🔗 **Go deeper:** [Oversampling and rescoring: getting the quality back](#azure-embeddings/h-oversampling-and-rescoring-getting-the-quality-back) · [Measure HNSW recall against exhaustive search](#rag-embeddings-indexes/h-3-python-measure-hnsw-recall-against-exhaustive-search)

### Q764. Qdrant 200 million vectors out of RAM

> **Scenario.** A telecom keeps 200 million call note embeddings in Qdrant with every vector in memory, and finance will not sign the bill. Compare scalar quantisation with originals on disk, product quantisation, and binary quantisation with rescoring. Which do you pick, and what proof would you collect first?

> **The idea:** Full vectors can stay on disk while a small compressed copy searches in memory. Test recall on your own data first.

#### Architectural answer

**1. Root cause / core challenge**

The cluster keeps full-precision float32 vectors in RAM, even though search can run on a compressed copy. Example sizing at 1,024 dimensions:

- 200,000,000 × 1,024 × 4 bytes = **819 GB** for raw vectors;
- then add the HNSW graph, payload indexes, and the replication factor (number of copies) on top (twice that at replication 2).

Qdrant's recommended middle setup is **originals cold on disk, quantised copy pinned in RAM, with rescoring**. The docs describe it as a good balance of speed and memory. So the real choice is which compressed copy stays in RAM, and whether rescoring from disk fits the time limit.

The syntax for placing data changed recently. Since **Qdrant 1.19** it is a single `memory` setting:

- `pinned` keeps data in process memory.
- `cached` loads it early into the disk cache.
- `cold` does not load it early.

The docs map the older flags to it:

- `on_disk: true` on vectors is `cold`;
- `always_ram: true` on quantised vectors is `pinned`.

Using the same 819 GB starting point, here is what Qdrant documents for each option:

| Method | Compression | RAM for vectors | Accuracy and speed per Qdrant docs |
|---|---|---|---|
| Scalar `int8` | 4x | \~205 GB | Error "usually less than 1%". Very fast (SIMD) |
| Product (`x16` shown) | up to 64x | \~51 GB at x16 | Loses accuracy. Slower than scalar. High dimensions only |
| Binary 1-bit | 32x | \~26 GB | Up to 40x faster. Best on high-dimension, centred models |
| Binary 1.5 or 2-bit | \~21x or 16x | \~39 or \~51 GB | Between binary and scalar |

The docs also list TurboQuant (1.18 and later). At 16–32x they say binary is faster but TurboQuant has better recall. Include it in your comparison test.

**2. Production architectural fix**

**Collect evidence first:**

1. **Model fit.** Record the number of dimensions and the balance of positive and negative values in each. Binary makes sense only for high dimensions with centred values (the [Q761](#sa-m16/h-q761-binary-quantisation-on-a-768-dimension-embedding) test).
2. **Recall.** Use a golden set of real agent queries. Get full-precision answers with `"quantization": {"ignore": true}`. Measure recall at 10 for each method at oversampling 1, 2 and 4, with rescoring on.
3. **Disk under load.** Rescoring reads `limit × oversampling` originals from disk for each query. Replay peak QPS on the target node type and watch p95 and NVMe (fast SSD) read latency.

**Then choose:**

- **Usual choice: scalar `int8`, pinned, with originals cold and rescoring.** It cuts vector RAM about 4x with the least recall risk and the fewest surprises. It is the right answer when the model has medium dimensions or is not known to suit binary.
- **Choose binary (or 2-bit, or TurboQuant) with rescoring** only if the test shows target recall with oversampling of about 3 or less (illustrative). The extra 8x saving over scalar is real, but only on a suitable model.
- **Avoid product quantisation** here unless memory is the only limit. It loses the most accuracy and is the slowest of the three. The docs suggest it when memory matters most and accuracy and speed matter least.

**Release safely:**

- Create a new collection with the chosen settings and bulk-load it.
- Wait for optimisation to finish (status green), then move the alias.
- Keep the old collection until recall and latency checks pass.

```http
// shape only, Qdrant 1.19+ (older: "on_disk": true, "always_ram": true)
PUT /collections/call_notes_v2
{
  "vectors": { "size": 1024, "distance": "Cosine", "memory": "cold" },
  "quantization_config": {
    "scalar": { "type": "int8", "quantile": 0.99, "memory": "pinned" }
  }
}
// query
{ "query": [0.1, 0.2], "limit": 10,
  "params": { "quantization": { "rescore": true, "oversampling": 2.0 } } }
```

**Guardrail.** Run a nightly recall check against the `ignore: true` results. Alert on p95, disk read latency and free RAM.

**3. Key trade-offs**

- **Scalar with originals on disk.** It cuts RAM 4x and loses almost no recall. Rescoring adds disk reads, so you must have fast local SSDs.
- **Binary.** It gives the biggest saving and fastest search, but depends on the model. A future model change can break it without any error, so the comparison test must run at every change.
- **Product quantisation.** The most compression, but it costs recall and CPU. Keep it for archives that are rarely searched.

#### Follow-up question and quick answer

> **Follow-up:** After the change, p99 latency jumps when rescoring reads data that is not in the cache. What now?
>
> **Quick answer:** First check that the disks are local NVMe, and that oversampling is not adding too many reads. If it continues, set the originals to `cached` so they are loaded at start-up. Or turn off `rescore` for queries where speed is critical and raise oversampling on the quantised copy. Precision is then a little lower for those queries.

> 🔗 **Go deeper:** [Quantisation: making vectors smaller](#rag-embeddings-indexes/h-quantisation-making-vectors-smaller) · [Storage maths, compression and quantization](#azure-embeddings/h-7-storage-maths-compression-and-quantization) · [Where the vectors live](#de-vector-pipelines/h-where-the-vectors-live)

### Q765. DiskANN codebook trained before a new range

> **Scenario.** A home furniture marketplace turns on product quantisation in pg_diskann. It trained the codebook (lookup table) on data from before it launched garden furniture. Recall is fine for sofas and beds but falls to 0.6 for the new range. Why did it fail unevenly? How do you retrain and test codebooks as the catalogue changes?

> **The idea:** A compression **codebook** is learned from sample data. New kinds of content that it never saw are compressed badly.

#### Architectural answer

**1. Root cause / core challenge**

First, check the status: DiskANN for Azure Database for PostgreSQL is GA, but Learn still labels its **quantisation as preview**. It needs pg_diskann 0.6 or later.

Product quantisation works like this:

- It splits each vector into chunks (parts). `pq_param_num_chunks` defaults to automatic. Learn suggests one third of the dimensions.
- It replaces each chunk with the nearest entry in a trained table of centroids (centre points). Learn calls it the PQ pivot table. This table is the codebook.
- Those centroids are trained on `pq_param_training_samples` vectors. The default of 0 means the count is chosen from the table size.

Training happens when the index is built. **Learn does not describe training again on insert.** So treat the codebook as fixed until a rebuild.

The garden range uses a different area of vector space (outdoor, weatherproof, rattan, parasols). The old sample hardly covered it. Its chunks are matched to centroids learned from sofas and beds.

That causes **large quantisation errors in one place**. Many garden items get the same few codes, so their compressed distances no longer show real similarity.

Learn's method for accuracy is to fetch the top 50 by approximate distance, then sort them again by exact distance. That only re-orders candidates that PQ already found. So it cannot bring back the missing garden items.

The problem is uneven because quantisation error depends on how well the *training sample* covered each area, not on today's data.

**How to prove it:**

- Calculate recall at 10 for each category against exact search. You get exact search by turning off index scans inside a transaction.
- Use the migration history to compare the index build date with the date the range was launched.

```sql
-- shape only: one golden query, exact vs index
BEGIN;
SET LOCAL enable_indexscan = off;
SET LOCAL enable_bitmapscan = off;
SELECT id FROM products
ORDER BY embedding <=> $1::vector LIMIT 10;   -- exact top 10
COMMIT;

SELECT id FROM (
  SELECT id, embedding <=> $1::vector AS d FROM products
  ORDER BY embedding <=> $1::vector LIMIT 50) t
ORDER BY d LIMIT 10;                          -- PQ, reranked
-- overlap of the two lists = recall at 10 for this query;
-- group by the query's department to get per-segment recall
```

**2. Production architectural fix**

1. **Reduce the harm for the new range.**
   - Raise `diskann.l_value_is` (search list size) with `SET LOCAL` for garden queries. Make the inner rerank set larger (50 to 200, illustrative).
   - If the range is small, send garden-filtered queries to exact search using a B-tree index on `dept`.
2. **Train again by rebuilding.** Run `REINDEX INDEX CONCURRENTLY` (Learn lists it for pg_diskann). The pivots are then trained on a sample that includes the garden range.
   - Raise `pq_param_training_samples` if a small group might get too few samples. Learn lets you set only the *count*, not which rows are sampled. So a larger proportional sample is the best you can do.
3. **Separate the parts that change.** List-partition the table by department. Each partition has its own index, and so its own codebook. A new department then gets a freshly trained index on day one. Check that pg_diskann supports your partition layout. Queries across departments must merge results from each partition.
4. **Check each group, not the average.**
   - Keep a golden set with a minimum number of queries for each department and each launch group (for example 200, illustrative).
   - Release only if **no group** falls below its minimum. A good average can hide a 0.6.
5. **Automate the retraining.** A nightly check measures recall for each group. Start a rebuild when a new range arrives, when rows added since the build pass your limit, or when any group falls below its minimum. Build the new index concurrently, compare, then drop the old one.

```mermaid
flowchart LR
  A["Catalogue change<br/>or nightly canary"] --> B{"Any segment<br/>below recall floor?"}
  B -->|"No"| C["Keep index"]
  B -->|"Yes"| D["REINDEX CONCURRENTLY<br/>larger training sample"]
  D --> E["Stratified validation<br/>per department"]
  E -->|"Pass"| F["Switch and drop old"]
  E -->|"Fail"| G["Partition segment<br/>or exact fallback"]
```

**3. Key trade-offs**

- **Rebuilds cost time and memory.** Schedule them, and raise compute and `maintenance_work_mem` for that time.
- **Partitioning gives each group its own codebook,** but makes queries across departments and maintenance harder.
- **Exact search for small groups is precise,** but its CPU use grows with the group. It is a temporary step, not the final design.
- **Preview risk.** PQ is still in preview. So keep a plan without PQ, and test each extension upgrade. Version 0.6 already changed the index metadata format.

#### Follow-up question and quick answer

> **Follow-up:** Why not just turn product quantisation off?
>
> **Quick answer:** You can, if the vectors have 2,000 dimensions or fewer and they fit in memory. pgvector HNSW or DiskANN without PQ then has no codebook that can go out of date. Above 2,000 dimensions, Learn says pg_diskann's high-dimension support (up to 16,000) needs PQ on. So you keep PQ and manage retraining.

> 🔗 **Go deeper:** [PostgreSQL: pgvector HNSW, iterative scans and pgdiskann](#rag-embeddings-indexes/h-7-postgresql-pgvector-hnsw-iterative-scans-and-pgdiskann) · [Measure HNSW recall against exhaustive search](#rag-embeddings-indexes/h-3-python-measure-hnsw-recall-against-exhaustive-search)

### Q766. Matryoshka truncation hurts low-resource languages

> **Scenario.** A global online learning company cuts `text-embedding-3-large` from 3,072 to 256 dimensions with `truncationDimension`, shrinking the index twelve times. English results hardly change, but Tamil and Welsh courses lose a third of recall. Why is Matryoshka truncation (cutting vectors short) uneven, and how do you choose dimensions per workload?

> **The idea:** Some models let you cut vectors short and still use them. Quality may drop much more for some languages than others.

#### Architectural answer

**1. Root cause / core challenge**

Matryoshka Representation Learning (MRL) is a training method. It makes each first part of the vector (the first 256, 512, 1,024 numbers, and so on) work as an embedding on its own. The training error is added up over the whole training mix.

So the first dimensions are used for whatever lowers that error most: the patterns of the main languages with lots of data. The details that separate one Tamil or Welsh course from another were learned later.

They sit further along the vector. If you cut at 256, English loses little detail. Languages with little data lose the dimensions that told their documents apart. So their documents end up very close together.

Two more facts make the gap worse:

- **The vendor's claim is about English.** The vendor says `text-embedding-3-large` at 256 dimensions still beats the full `text-embedding-ada-002`. This was measured on MTEB (a mostly English benchmark). No multilingual (MIRACL) figure is given for shortened vectors.
- **There are two losses together.** Azure AI Search, now branded Foundry IQ, accepts `truncationDimension` only together with scalar or binary quantisation. Learn sets the minimum at 256 for `text-embedding-3-large` (512 for the others). It recommends 1,024 or more with binary quantisation, and warns that fewer than 1,000 dimensions makes results worse. "Twelvefold" counts only the dimension cut (3,072 ÷ 256). With quantisation added, the index shrank even more, and so did recall.

**How to prove it:**

- Build a query set with judged answers for each language (illustrative: 200 queries each for English, Tamil and Welsh).
- Measure recall at 10 at 3,072, 1,536, 1,024, 512 and 256 dimensions, using exhaustive KNN. This removes HNSW errors from the comparison.
- Run it once without quantisation and once with it. Then you can separate the effect of cutting from the effect of compression.
- With no labels, compare how many of the top 10 are the same at 256 and at 3,072 dimensions, for each language. A sharp drop for Tamil and Welsh shows the problem before users find it.

**2. Production architectural fix**

1. **Reduce the harm now.**
   - If the compression kept the originals (`rescoreStorageMethod: preserveOriginals`), raise query-time `oversampling` for Tamil and Welsh queries. Rescoring can only re-order candidates that the shortened graph found, so the gain is partial. Check whether rescoring uses the full-length originals.
   - Rely more on the BM25 (keyword) part of a hybrid query, with a language-specific analyser (text processor) where Search has one. Check the analyser list for Welsh.
2. **Use different vectors for different languages.** You cannot add MRL to an existing field, so create new fields:
   - `vec_compact`, cut to 256 or 512, for languages that pass the test;
   - `vec_full` at 1,024 or more, for those that do not.
   Each course fills the field for its language group. The query uses the field that matches the user's language. For search across languages, it searches both and merges.
3. **Choose the dimension from measurements, not a slogan.** For each language group, plot recall against bytes per vector. Take the smallest setting where *every* language stays within an agreed distance of full dimensions (illustrative: two points). Compare options with the same memory budget: scalar quantisation at 1,024 may beat binary at 3,072, or the reverse.
4. **Guardrail.** Run the test for each language in CI for any change to compression, dimension or model. Show search quality by language on the dashboard, so an average cannot hide a small group.

```json
// Field-level compressions; property names checked on Learn, values illustrative
"compressions": [
  { "name": "sq-256",  "kind": "scalarQuantization",
    "scalarQuantizationParameters": { "quantizedDataType": "int8" },
    "rescoringOptions": { "enableRescoring": true, "defaultOversampling": 4,
                          "rescoreStorageMethod": "preserveOriginals" },
    "truncationDimension": 256 },
  { "name": "sq-1024", "kind": "scalarQuantization",
    "scalarQuantizationParameters": { "quantizedDataType": "int8" },
    "rescoringOptions": { "enableRescoring": true, "defaultOversampling": 4,
                          "rescoreStorageMethod": "preserveOriginals" },
    "truncationDimension": 1024 }
]
```

**3. Key trade-offs**

- **Two fields cost memory and indexing work.** You save less than with 256 for everyone, but it is fair to every language.
- **Choosing the field by language** needs reliable language detection. Queries with mixed languages need both fields, which adds latency.
- **Keeping the originals** for rescoring costs storage. But it is the only way to get quality back without embedding again.
- **Choose differently** if the languages with little data are a tiny share of traffic and no contract depends on them. Then one field at 1,024 is simpler than two.

#### Follow-up question and quick answer

> **Follow-up:** Why not truncate the vectors yourself with the API's `dimensions` parameter instead?
>
> **Quick answer:** It is the same MRL first part, so the uneven loss is the same. You would also have to re-normalise yourself, and you lose the full vectors for rescoring. If Search does the cutting, the field keeps `dimensions` at 3,072. So you can later move to a larger `truncationDimension` without calling the model again.

> 🔗 **Go deeper:** [Matryoshka truncation: smaller vectors on purpose](#rag-embeddings-indexes/h-matryoshka-truncation-smaller-vectors-on-purpose) · [Multilingual text and code](#azure-embeddings/h-multilingual-text-and-code) · [Evaluating embeddings: trust your data, not the leaderboard](#azure-embeddings/h-10-evaluating-embeddings-trust-your-data-not-the-leaderboard)

### Q767. Qdrant sizing that ignored optimiser overhead

> **Scenario.** A support software company sized its three-node Qdrant cluster as vectors x dimensions x four bytes, plus 40% spare. At 60% of the planned data, nodes are killed for running out of memory while merging segments. What did the formula miss, and how do you build a sizing model you can trust?

> **The idea:** Raw vector size is only part of the memory. Copies, graphs, compressed versions and background merging need room too.

#### Architectural answer

**1. Root cause / core challenge**

The formula counted one copy of the raw float32 vectors. Qdrant's capacity-planning guide counts many more parts, and the cluster was using most of them.

- **Replication.** Qdrant's own base figure is points × `replication_factor`. With a factor of 2 on three nodes, each node holds about two thirds of the data, not one third. That alone uses up the 40% spare space.
- **Quantised copies.** These are stored *next to* the originals, not instead of them.
- **The HNSW graph.** About points × `m` × 2 × 4 bytes × 1.2, where `m` defaults to 16. That is roughly 150 bytes per point for each named vector.
- **Payloads** (data stored with each vector). Ticket text held in the `cached` tier costs about three times its on-disk size (1.5 × average payload) in RAM.
- **Payload indexes.** Plan about twice the size of the indexed fields. They are `pinned` (kept in process memory) by default.
- **The ID tracker.** About 52 bytes per point.
- **Optimisation, a short extra on top of all this.** An optimiser (merge, vacuum or indexing) rebuilds a segment. Meanwhile the old segments keep serving behind a stand-in (proxy), and new writes go to a separate copy-on-write segment. For a while the old segment and the new one, with its graph, both exist. Several threads across several shards can do this at once.

Qdrant's guide adds about 20% spare for page cache, runtime and optimiser work, and keeps each node under about 80% of physical RAM.

**How to prove it:**

- Compare the times of OOM kills (process stopped for out of memory) with optimiser activity in collection info (`status` yellow, `optimizer_status`, `segments_count`).
- Compare node RSS (memory in use) with its normal level. The gap is the optimiser peak, started by bursts of new data.

**2. Production architectural fix**

1. **Stop the crashes.** Limit loading to Qdrant's advised 64–256 points per batch. Set `max_optimization_threads` to 1, so only one rebuild runs per shard.
2. **Move data out of RAM, on purpose.** Since v1.19, each part has one `memory` setting for where it lives. The values are `pinned` (process memory, never removed), `cached` (memory-mapped, loaded early) or `cold` (memory-mapped, read when needed).
   The old flags (`on_disk`, `always_ram`, `on_disk_payload`) are deprecated (old but still present), not removed. They are not converted automatically, so read the live settings first. Then:
   - Set the original vectors to `memory: "cold"` (the old `on_disk: true`).
   - Keep an int8 scalar-quantised copy in RAM (`pinned`, the old `always_ram: true`), so only rescoring reads disk.
   - Keep payloads `cold` (the old `on_disk_payload: true`).
   - Drop payload indexes on fields you never filter. They default to `pinned`, so they cannot be removed from memory.
   - Change one collection at a time: new quantisation or HNSW settings start long rebuilds.
3. **Calculate memory part by part** (snippet below): each part by memory tier, times the replication factor, plus 20%, against 80% of node RAM.
4. **Check it with real data.** Load a typical 2–5% sample. Record RSS and disk when stable. Then force an optimisation and record the peak. Scale these figures up, and compare with Qdrant's sizing calculator.
5. **Plan for growth.** You cannot change the shard count unless you create the collection again (Qdrant Cloud is the exception). So create enough (for example, 12) to spread over 4 or 6 nodes later.
6. **Guardrail.** Alert at 70% of node memory. Repeat the check at every 20% of data growth, or after any change to model, dimension or payload.

```python
# RAM per node from Qdrant's capacity formulas; inputs illustrative
def ram_per_node_gb(points, dims, rf=2, nodes=3, m=16, payload_avg=2000,
                    orig_cached=False, payload_cached=False, idx_bytes=64):
    base = points * rf
    parts = [base * dims * 4 if orig_cached else 0,  # cold originals: 0
             base * dims * 1,                        # int8 copy, pinned
             base * m * 2 * 4 * 1.2,                 # HNSW graph
             base * payload_avg * 1.5 * 3 if payload_cached else 0,
             base * idx_bytes * 2,                   # payload indexes
             base * 52]                              # ID tracker
    return sum(parts) * 1.2 / nodes / 1e9  # keep under 80% of node RAM
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Originals `cold`, quantised copy pinned | Several times less RAM | Rescoring reads SSD. Qdrant recommends local SSDs with high IOPS |
| Fewer optimisation threads | Lower peak memory | Slower indexing, longer yellow status |
| More nodes | Simple and fast | Cost. Shard layout must allow it |

Choose differently if the data is small and a contract sets a p99 latency limit. Then keeping everything in RAM may cost less than the engineering work.

#### Follow-up question and quick answer

> **Follow-up:** Why did the nodes work at 40% of the data and crash at 60%?
>
> **Quick answer:** Segments grow as the data grows, so each rebuild's temporary copy grows too. Normal use plus the largest rebuilds running at once passed the limit at 60%. That is why you size for the peak, not the average.

> 🔗 **Go deeper:** [Quantisation: making vectors smaller](#rag-embeddings-indexes/h-quantisation-making-vectors-smaller) · [Choosing where vectors live](#rag-embeddings-indexes/h-choosing-where-vectors-live)

## Hybrid ranking: BM25, vectors, RRF and semantic reranking (Q768–Q775)

**Hybrid search** combines matching words with matching meaning. These cases show how the two result lists are merged and reranked.

### Q768. Part numbers diluted by RRF

> **Scenario.** An electronics shop's hybrid search (words plus meaning) ranks accessories above the exact product when shoppers type part numbers such as "XR-5521-B". BM25 word search alone puts that product first. Why does reciprocal rank fusion weaken an exact word match? Do you fix it with vector `weight`, query routing or a separate exact match path?

> **The idea:** **RRF** merges two lists by position, not score. A clear exact match gets no extra credit for being far ahead.

#### Architectural answer

**1. Root cause / core challenge**

RRF uses ranks (positions), not scores. Each leg (one of the two searches) adds 1/(60 + rank). Learn describes a constant of about 60, and its sample hybrid top score of 0.0328 is exactly 2/61.

BM25 may give the product a score of 38 and the next result 9, but merging ignores that gap. Rank 1 is worth the same however far ahead it is.

The vector leg is weak on identifiers. The model splits "XR-5521-B" into small text pieces. So "XR-5521-A", "XR-5520-B" and every accessory whose text says "compatible with XR-5521-B" look almost the same. Accessories also contain the part number, so they rank well in *both* legs.

Here is the maths (illustrative ranks):

| Document | BM25 rank | Vector rank | RRF |
|---|---|---|---|
| Product | 1 | 34 | 1/61 + 1/94 = 0.0270 |
| Case for XR-5521-B | 4 | 1 | 1/64 + 1/61 = 0.0320 |

A document near the top of both lists beats one that is first in only one.

**How to prove it:**

- Set `debug: "vector"` (available in the stable `2026-10-01` API). Each result then shows its text `searchScore` and its vector subscores before merging.
- For queries that look like identifiers, MRR@1 (how often the right item is first) for BM25 alone will beat hybrid. For descriptive queries, hybrid wins.

**2. Production architectural fix**

1. **Add an exact-match path.**
   - Add a `partNumberKey` field that is `filterable`, with a normaliser that makes text lower case and removes hyphens and spaces (check which character filters normalisers support). Then "xr 5521b" and "XR-5521-B" match.
   - Keep the descriptive `compatibleWith` text in its own field.
2. **Choose the path by the shape of the query.**
   - A pattern check plus a lookup in a list of known part numbers classifies the query.
   - If it matches, run the exact filter and **pin** (put) that product first. Then add the hybrid results as "related" items, without the pinned ID.
   - If it does not match, run normal hybrid.
3. **Use vector `weight` only for mixed queries** such as "XR-5521-B charger". Weight defaults to 1.0, must be greater than zero, and applies only to vector legs. The text leg always counts as 1.0.
   - In the table, even a weight of 0.5 leaves the case ahead (0.0238 against 0.0217).
   - The product only catches up at about 0.1. Setting that for all queries would badly harm meaning-based queries.
   - So set it for each type of query, chosen on a golden set.
4. **Do not rely on BM25 boosting.** A scoring profile raises the BM25 *score*, but the product is already rank 1, and RRF ignores the size of the lead.
5. **Guardrail.** Keep a golden set of identifier queries with a required MRR@1 level in CI. Log clicks on pinned and merged results.

```mermaid
flowchart LR
  Q["Shopper query"] --> C{"Identifier<br/>shaped?"}
  C -->|"yes"| X["Exact filter on<br/>partNumberKey"]
  X --> H{"Found?"}
  H -->|"yes"| P["Put product first,<br/>hybrid below as related"]
  H -->|"no"| W["Hybrid, low vector weight"]
  C -->|"no"| N["Normal hybrid"]
```

```json
// shape only - check the current docs for normaliser char filters
{ "name": "partNumberKey", "type": "Edm.String",
  "searchable": false, "filterable": true, "normalizer": "pn_norm" }
// query on a hit: "filter": "partNumberKey eq 'xr5521b'"
```

**3. Key trade-offs**

- **Routing adds a second call** for identifier queries. It is cheap, because it is a filter on a key, but it is one more code path to test.
- **Pinning overrides the merged ranking.** If the part is no longer sold, choose on purpose to pin the part that replaces it.
- **One vector weight for everything** affects every query type. So better results for codes mean worse results for meaning-based queries.
- **Choose differently** if most traffic is identifiers, as at a trade counter. Then keyword search first, with vectors only as a fallback, is simpler.

#### Follow-up question and quick answer

> **Follow-up:** Would semantic query rewriting help shoppers who mistype part numbers?
>
> **Quick answer:** It is risky. Learn warns that rewritten queries might lose the exact words, including product codes, and rewriting is still in preview. Instead, fix typing errors with a fuzzy (near-match) lookup in the part-number list, and show "did you mean".

> 🔗 **Go deeper:** [Why dense vectors miss codes and acronyms](#rag-hybrid-rerank/h-why-dense-vectors-miss-codes-and-acronyms) · [Hybrid search: run both, fuse the ranks](#rag-hybrid-rerank/h-hybrid-search-run-both-fuse-the-ranks) · [Scoring profiles and filters](#rag-hybrid-rerank/h-scoring-profiles-and-filters)

### Q769. Hybrid leg caps hide vegan lasagne

> **Scenario.** A recipe app runs hybrid search for "vegan lasagne" with a diet filter. The vector side returns 50 strong results, while BM25 matches 40,000 documents. Users say good dishes never appear at all. Which defaults limit what each side adds to the merge, and how do you tune `k`, `top` and `maxTextRecallSize`?

> **The idea:** Each side of hybrid search sends only a limited number of candidates to the merge. What's cut off there can't appear.

#### Architectural answer

**1. Root cause / core challenge**

Four limits decide what reaches the screen. The top-level `filter` applies to both legs (the text search and the vector search). The vector leg uses `preFilter` (filter before searching) by default, which is the right choice.

- **Vector leg:** exactly `k` candidates (50 here). A dish at vector rank 51 does not exist for the merge step.
- **Text leg:** at most `maxTextRecallSize` BM25 results. The default is 1,000 and the maximum 10,000, and the parameter is preview-only in `2026-11-01-preview`. Full-text search also stops collecting after 1,000 matches by default. So 39,000 of the 40,000 matches never reach the merge.
- **Merged output:** `top` defaults to 50, and the app then shows 10.

The BM25 list is noisy. `searchMode` defaults to `any`, so every document containing "vegan" matches. Vegan brownies that repeat the word eight times rank above lasagne recipes. Those recipes may be spelt "lasagna", or may never say "vegan", because the filter already handles the diet.

RRF then mixes the two lists by rank (illustrative):

- A relevant dish at vector rank 30, not in BM25, scores 1/90 = 0.0111.
- That is exactly what the brownie at BM25 rank 30 scores.
- About half of the merged top 50 is noise from the text search. So the dish lands near position 60, beyond `top`. Dishes at vector ranks 51 and below never had a chance.

```mermaid
flowchart LR
  Q["vegan lasagne<br/>plus diet filter"] --> T["BM25: 40,000 matches"]
  Q --> V["Vector: k = 50"]
  T --> TC["Capped at 1,000<br/>maxTextRecallSize"]
  TC --> R["RRF fusion"]
  V --> R
  R --> TP["top = 50"]
  TP --> UI["App shows 10"]
```

**How to prove it:**

- For each query in a judged set, record each relevant dish's vector rank and BM25 rank (`debug: "vector"` shows both subscores before merging), and its merged rank.
- Relevant dishes with vector rank above 50, or merged rank above `top`, are the misses.

**2. Production architectural fix**

1. **Clean the text leg first.** It is cheap and GA.
   - Remove diet words from `search`, because the filter already applies them.
   - Use `searchMode: "all"` or phrase boosting, and limit `searchFields` to title and ingredients.
   - Add a synonym map for lasagne and lasagna.
2. **Make the vector leg wider.** Raise `k` to 100–200 (illustrative). Check p95 latency, because HNSW must search more of the graph.
3. **Change `maxTextRecallSize` only on evidence.** Learn advises lowering it when the vector leg does better than the text leg. Raising it adds more weak BM25 results, never vector candidates. Here, a value of 100–300 (illustrative) stops the brownies at the bottom from spoiling the merge. It is preview, so decide whether you accept a preview API in production. The GA option is a higher vector `weight`, such as 1.5–2.
4. **Show honest counts.** Set `countAndFacetMode: "countRetrievableResults"` (preview), so "40,000 results" stops misleading users.
5. **Feed the semantic ranker, if you use it.** It reads at most 50. So make `k` plus the text recall add up to at least 50 after filtering.
6. **Guardrail.** Track recall at `k` for each leg, and merged NDCG@10 for each type of query. Alert on queries where relevant items sit just past the limits.

```json
// 2026-11-01-preview; values illustrative
{ "search": "lasagne", "searchMode": "all", "searchFields": "title,ingredients",
  "filter": "diet/any(d: d eq 'vegan')", "top": 20,
  "hybridSearch": { "maxTextRecallSize": 200, "countAndFacetMode": "countRetrievableResults" },
  "vectorQueries": [ { "kind": "text", "text": "vegan lasagne", "fields": "recipeVector",
                       "k": 150, "weight": 1.5 } ] }
```

**3. Key trade-offs**

- **A larger `k`** costs latency and CPU. The RRF merge also does more work as both lists grow.
- **A smaller text recall** may lose rare exact matches, such as a named recipe. Keep the clean-up in step 1, so the top BM25 results stay accurate.
- **Preview parameters** have no SLA (service promise) and may change. Fix the API version and test before every upgrade.
- **Choose differently** for a structured catalogue: filter on dish type and use vectors only to rank.

#### Follow-up question and quick answer

> **Follow-up:** Would `postFilter` give better results here?
>
> **Quick answer:** No. It filters after taking `k`, so the 50 candidates become even fewer, and `strictPostFilter` (preview) returns at most `k`. Keep `preFilter`, so all 50 from the vector leg are vegan.

> 🔗 **Go deeper:** [Hybrid search: run both, fuse the ranks](#rag-hybrid-rerank/h-hybrid-search-run-both-fuse-the-ranks) · [Vector search with filters: pre vs post](#azure-semantic-search/h-vector-search-with-filters-pre-vs-post) · [Measuring the gains: a small golden set](#rag-hybrid-rerank/h-measuring-the-gains-a-small-golden-set)

### Q770. Semantic ranker cannot reach position 70

> **Scenario.** A B2B industrial parts seller turns on the semantic ranker over hybrid results, and catalogue queries get worse. The best match often sits around position 70 after merging. Why can the ranker not rescue it? How do you prove it with `debug` output? Do you fix the earlier search or add a Cohere reranker?

> **The idea:** A **reranker** only reorders what the first search gives it. If the right answer is below its cut-off, it can't be rescued.

#### Architectural answer

**1. Root cause / core challenge**

The semantic ranker is a second step that looks at only a fixed number of results. Learn is clear:

- Only the top 50 results of the BM25 or RRF ranking go on to semantic ranking.
- The ranker cannot run the query again over all documents.
- For each document it builds a summary of up to about 2,048 tokens (word pieces). It uses the "title", "keywords" and "content" fields of the semantic configuration, in that priority order.

The ranker cannot see a best match at merged position 70. So no ranker setting can move it up.

Relevance got *worse* because of the type of content. Learn says the models work best on normal written text. Catalogue records are very short: a part code, a thread size, a material grade.

Among the 50 candidates, the ranker prefers the ones that read well, such as installation guides and accessory bundles. It ranks them above the exact parts that are mostly specifications. The merge had already pushed the right part down.

Common causes are a long marketing `description` field that drives BM25, and vectors built from repeated standard text that makes every M12 fitting look alike.

**How to prove it:**

1. **Find the limit.**
   - Take a judged set of catalogue queries (illustrative: 300).
   - Run each query *without* `queryType: "semantic"`, at `top: 200`, and record the merged rank of the correct best part.
   - The share of queries with that rank above 50 is what the ranker can never fix. A typical rank near 70 ends the argument.
2. **Find the leg that failed.** Add `debug: "vector"`. Each result's `@search.documentDebugInfo.vectors.subscores` holds the text `searchScore` (BM25) and, for each vector query, its RRF `searchScore` and `vectorSimilarity`, all *before* merging. The right part may have a low BM25 score and no vector entry. Then the text leg pushed it down, and the part never got into the vector leg's top `k`.
3. **Check what the ranker read.** Run with `debug: "semantic"` and check which fields went into the summary. The detail returned differs between API versions, so check the current format.

**2. Production architectural fix**

1. **Reduce the harm.** Turn the semantic ranker off for catalogue-style queries (codes, dimensions, grades). Keep it for questions written in full sentences.
2. **Improve the first search. This is the lasting fix.**
   - Add a scoring profile (field boosts) with text weights on `partName`, `partCode` and `attributes`. Set `searchFields` so that marketing text does not control BM25.
   - Build the vector input again as "name + key attributes + short spec", not the brochure text.
   - Tune vector `weight` and `k` (at least 50) on the judged set.
   - Change the semantic configuration: put the part name in title, attributes in keywords, and the short spec in content.
   - Do not use query rewrite here. It is preview, and Learn warns it can lose exact product codes.
3. **If the right part is regularly between 50 and 200, add an outside reranker.**
   - Use a Cohere rerank model from the Foundry catalogue: Rerank 4.0 is offered there, and Cohere also lists v5. Check what your region offers.
   - Rerank the top 150–200 merged results. Cohere recommends formatting structured records as YAML, which suits spec sheets.
   - Choose the depth from your measurements in step 1 of the proof (recall at each depth), not by guessing.
4. **Guardrail.** Track recall@50 of the merged list for each type of query, because it is the limit for any 50-document ranker. Alert when it drops after an index or model change.

**3. Key trade-offs**

| Option | Helps when | Cost |
|---|---|---|
| Improve the first search | Best match is beyond 200 or varies | Time to tune relevance, maybe a re-index |
| Semantic ranker | Written text, best match already in top 50 | Billed per query. Fixed window of 50 |
| Cohere over 150–200 | Best match is at 50–200 | One more network call, latency that grows with depth, charges per call, another model to manage |

Any reranker can only work with the candidates it gets. So fix recall first and rerank second.

#### Follow-up question and quick answer

> **Follow-up:** Can you just set `top` to 100, so the semantic ranker sees position 70?
>
> **Quick answer:** No. `top` changes what is returned, not what the ranker reads. Only the first 50 are reranked, and items 51–100 stay below them in their merged order. Only a better merge, or an outside reranker that reads deeper, reaches position 70.

> 🔗 **Go deeper:** [Two-stage retrieval: a fast net, then a careful eye](#rag-hybrid-rerank/h-two-stage-retrieval-a-fast-net-then-a-careful-eye) · [Q339. Cup-final fan-out hits semantic ranker limits](#sa-m07/h-q339-cup-final-fan-out-hits-semantic-ranker-limits) · [Scoring profiles and boosts](#azure-semantic-search/h-5-scoring-profiles-and-boosts)

### Q771. Fixed 50/50 sparse-dense weighting in Pinecone

> **Scenario.** A software company adds sparse (keyword-like) vectors to its Pinecone support search, with a fixed 50/50 mix of sparse and dense scores. Error codes and product codes still miss, and idea-based questions now rank worse. How do the two score scales interact? Do you tune the mix per query type, merge by rank or rerank?

> **The idea:** Dense and sparse scores are on different scales. Equal weights don't mean equal influence on the result.

#### Architectural answer

**1. Root cause / core challenge**

Dense vectors capture meaning. Sparse vectors capture words. A 50/50 alpha (weighting value) splits the *query vectors* 50/50.

It does not split the *score* 50/50. In Pinecone's single hybrid index (the legacy Vectors API, `dotproduct` metric only), the weighting works by "scaling the query vectors before sending them to the index". So the score is `0.5 × dense·dense + 0.5 × sparse·sparse`. The two dot products use different scales:

- **Dense.** With normalised embeddings, scores are in a narrow range. The top results often differ by a few hundredths.
- **Sparse.** Trained sparse weights from a model such as `pinecone-sparse-english-v0` (built on DeepImpact) have no upper limit. They grow with query length and word weight, and their range differs from one query to the next.

This breaks the search in two ways:

- **Meaning-based questions.** The sparse part differs by whole numbers while the dense part differs by hundredths. Documents that happen to repeat query words win, and the meaning signal is lost.
- **Codes and SKUs** (product codes). A trained sparse model will probably split an error code into small pieces that similar codes share. The model weights them, and does not match them exactly. Adding sparse vectors never created an exact-match path.

**How to prove it:**

- Log the dense and sparse dot products separately on a judged query set. On meaning-based queries, the sparse part decides the order.
- Call the sparse model with `return_tokens` set to true on a few codes, and look at the pieces it produces.

**2. Production architectural fix**

1. **Label the traffic.** Take about 1,000 logged queries and tag each one: code or SKU, meaning-based, or mixed. Judge the top 10 for each tag.
2. **Build an exact path for identifiers.** Store codes and SKUs as normalised keyword fields: upper case, separators removed, and other spellings added. A query that looks like an identifier runs as an exact filter or a BM25 full-text search on that field. Pinecone's current Documents API offers BM25 full-text search and text-match filters. Its sparse model page now sends general text search to full-text search. Check the Documents API's status and API version before you move.
3. **Merge by rank, not by score.** Run dense and keyword as separate searches, then merge them with RRF in your own code. Pinecone calls the scales "different, incomparable". In the Documents API each request scores by one type, so merging on the client is the documented method.
4. **Weight by query type.** Use RRF weights for each tag. For example, codes might use keyword 3 and dense 1, meaning-based queries keyword 1 and dense 2, and mixed queries equal weights. These numbers are illustrative: tune them on the judged set, not by feeling.
5. **Rerank the merged top 50.** Pinecone hosts rerankers such as `bge-reranker-v2-m3` and `cohere-rerank-4-fast`. A cross-encoder (a model that reads the query and passage together) fixes the order inside the short list. It cannot fix recall, so step 2 comes first.
6. **Guardrail.** Run the judged set in CI. Any change to weights, models or tokenisation must keep recall at 10 for each tag, not just on average.

```python
# Weighted client-side RRF (shape only - check the current SDK)
def rrf(lists, weights, k=60):
    fused = {}
    for hits, w in zip(lists, weights):
        for rank, doc_id in enumerate(hits, start=1):
            fused[doc_id] = fused.get(doc_id, 0) + w / (k + rank)
    return sorted(fused, key=fused.get, reverse=True)

W = {"code": (3, 1), "concept": (1, 2), "mixed": (1, 1)}  # illustrative
lex, dense = search_fulltext(q, top=100), search_dense(q, top=100)
shortlist = rrf([lex, dense], W[classify(q)])[:50]
```

**3. Key trade-offs**

- **Tuning alpha per query** keeps one index and one call. But it still adds scores on scales that change as the data and the model change. So you must tune it again often.
- **RRF** ignores score gaps: a very close result and a clear winner count the same. It is reliable, but it can give a weak second leg too much power.
- **The reranker** improves ordering the most, but adds latency and cost per call. Keep its depth small and its input short.
- **Two searches per query** use more read units. Skip the dense search for clear codes.

#### Follow-up question and quick answer

> **Follow-up:** Why not scale both scores to 0–1 (min-max) and keep one weighted sum?
>
> **Quick answer:** Min-max on each query depends on whatever result happens to be worst in that set. So the same document's weight changes from one query to the next. It can work if you set it up using judged data. But RRF, or a reranker on top, behaves in a stable way with fewer parts.

> 🔗 **Go deeper:** [Why dense vectors miss codes and acronyms](#rag-hybrid-rerank/h-why-dense-vectors-miss-codes-and-acronyms) · [Hybrid search: run both, fuse the ranks](#rag-hybrid-rerank/h-hybrid-search-run-both-fuse-the-ranks) · [Dense vs sparse vectors](#rag-embeddings-indexes/h-dense-vs-sparse-vectors)

### Q772. Language analysers for Arabic and Japanese hybrid

> **Scenario.** A Gulf airline's help centre uses the standard English language analyser on every field. Arabic and Japanese queries rely almost only on vectors, and BM25 noise pushes good answers down. How do you design fields and analysers per language? Does the semantic ranker help, and when do you drop word search?

> **The idea:** Word search depends on how text is split into words, and that differs by language. Each language needs its own analyser.

#### Architectural answer

**1. Root cause / core challenge**

An analyser (text processor) decides what a "term" (searchable word) is. An English analyser gets that wrong for both languages:

- **Japanese.** It has no spaces between words. Learn's own example is a Japanese sentence that a language-agnostic analyser "would likely analyze ... as one token". Whatever pieces come out do not match the words in the query.
- **Arabic.** Words have articles and prefixes attached, and there are spelling differences: alef forms, taa marbuta and diacritics (marks on letters). Without Arabic normalisation and stemming (cutting a word to its root), the same word written two ways never matches.

So BM25 matches pieces of words or misses completely. **RRF then makes this worse.** It merges by rank. So the text leg's rank 1 counts as much as the vector leg's rank 1, even when that text "match" is noise. Good vector results lose places to documents that only shared a word piece.

**How to prove it:**

- Run the Analyze API on real queries with the current analyser and with `ar.microsoft` and `ja.microsoft`, and compare the tokens.
- Run judged queries with `debug` set to `vector` to see what each leg adds. Measure NDCG for vector-only against hybrid, for each language.

**2. Production architectural fix**

1. **Reduce the harm today.** For Arabic and Japanese traffic, raise the vector query's `weight`. Azure AI Search lets you weight vector queries, not the text leg, so this is the setting to use. Or, for a time, send those languages as vector-only queries with the semantic ranker on. Keep English unchanged.
2. **Add a field per language.** Create `content_ar` with `ar.microsoft` (or `ar.lucene`) and `content_ja` with `ja.microsoft` (or `ja.lucene`). The language analyser must go in the `analyzer` property, because `indexAnalyzer` and `searchAnalyzer` do not accept one. You cannot change the analyser on an existing field. But adding new fields needs no rebuild, so fill them through the indexer.
3. **Choose the analyser by testing.** Learn says Microsoft analysers reduce words to their dictionary form and recognise entities (names and places), while Lucene ones are faster. Indexing with Microsoft analysers is on average two to three times slower, and query speed hardly changes. Compare both on your own judged set.
4. **Choose the field when loading and when querying.** Detect each document's language when loading (the Language Detection skill) and write the text only to the matching field. At query time, take the language from the app's language setting (locale), or else detect it, and set `searchFields` to that field. Arabizi (Arabic written in Latin letters) and mixed-script queries need their own tests.
5. **Keep one multilingual vector field** if your embedding model really supports many languages. Check its recall for each language instead of assuming it.
6. **Semantic ranker.** Its models are multilingual. You can define one semantic configuration for each language and pick it with `semanticConfiguration`. It helps with ordering. But it only reranks the top 50 of the merged list. So it cannot bring back an answer that noise has already pushed below 50.
7. **When to remove the keyword leg:**
   - The language has no supported analyser.
   - Queries are long questions in natural language.
   - Judged hybrid NDCG is lower than vector-only for that language.

   Keep BM25 where identifiers matter, such as flight numbers, booking references and fare codes. Put those in a keyword field that does not depend on language and is always searched.

```json
{ "name": "content_ja", "type": "Edm.String", "searchable": true,
  "analyzer": "ja.microsoft" },
{ "name": "content_ar", "type": "Edm.String", "searchable": true,
  "analyzer": "ar.microsoft" },
{ "name": "refcodes", "type": "Edm.String", "searchable": true,
  "analyzer": "keyword" }
```

Query (shape only): `"search": "...", "searchFields": "content_ja,refcodes"`, plus a vector query with `"weight": 1.5` (illustrative).

**3. Key trade-offs**

- **Fields per language** make the index larger and indexing slower, and Microsoft analysers slow indexing further. Index only the languages you really serve.
- **Detecting the query language** often fails on short queries. Prefer the app's language setting, and search all language fields when you are not sure.
- **Going vector-only** gives up exact matching and depends on one embedding model. Keep the identifier field in every query.
- **One index per language** is another option. It keeps BM25 statistics separate and each index is easier to tune, but you run more indexes.

#### Follow-up question and quick answer

> **Follow-up:** One article has Arabic and English versions. Should they be one document or two?
>
> **Quick answer:** Make them one document with language fields when the versions are updated together, so you have one key and one set of permissions. Make them two documents when they change separately or need their own update times. In both cases, filter or route by language, so that an English result never ranks above the Arabic version for an Arabic speaker.

> 🔗 **Go deeper:** [Keyword search (full text)](#azure-semantic-search/h-1-keyword-search-full-text) · [Hybrid search](#azure-semantic-search/h-3-hybrid-search) · [Reranking: the expert second opinion](#azure-semantic-search/h-4-reranking-the-expert-second-opinion)

### Q773. Hybrid search moved to Cosmos DB RRF

> **Scenario.** A games publisher moves hybrid search from Azure AI Search to Azure Cosmos DB for NoSQL with `ORDER BY RANK RRF(...)`, to retire a service. Result order now differs, and RU cost per query rises sharply on its largest partitions. What changed in merging and cost, and how do you compare both side by side?

> **The idea:** The same merge method can give different results when text handling and statistics differ. Compare both on the same queries.

#### Architectural answer

**1. Root cause / core challenge**

Both use RRF, but almost everything that goes into it changed.

- **Text analysis.** AI Search used a Lucene or Microsoft analyser. Cosmos DB uses its own tokenisation (splitting into words), stemming and stop words (ignored common words), set per path in the full-text policy. Its FAQ warns that results can differ for exactly these reasons. Non-English languages are in early preview, and stop words are removed only for English.
- **BM25 statistics.** By default, AI Search calculates statistics inside each shard (`scoringStatistics` is local). The Cosmos .NET SDK runs a global statistics query over the whole container, "regardless of any partition key filters". So the same word gets a different IDF (rarity score) in each.
- **Depth and weights.**
  - AI Search merges the vector leg's `k` with up to 1,000 text matches by default (`maxTextRecallSize`, preview, at most 10,000), uses RRF constant 60, and can weight only vector queries.
  - Cosmos takes a list of weights, one for every part. Its docs do not publish the RRF constant or how deep each part goes. So treat both as unknown until you measure.
- **No L2 ranker** (second-stage reranker). If the old service used the semantic ranker, that step is gone. Cosmos DB's Semantic Reranker is listed as preview on Learn.

**Cost.** According to the .NET SDK source code, a hybrid query does this:

- It runs a global statistics query (document and word counts) on every physical partition.
- Then it runs one ranked query for each scoring function, each sent to all partitions.
- It merges the results on the client.

RU grows roughly with physical partitions × parts × matching documents. The FAQ lists selectivity (how narrow the filter is), indexed words, document count and physical partitions as cost factors. It warns that long phrases in `FullTextScore` are expensive. Your largest partitions hold the most matches for common words such as "patch".

**How to prove it:** record `RequestCharge` and query diagnostics for each query. Compare runs that use the partition key filter with runs that do not.

```mermaid
sequenceDiagram
  participant App as Game API
  participant SDK as Cosmos SDK
  participant P1 as Partition 1
  participant P2 as Partition N
  App->>SDK: TOP 10 ORDER BY RANK RRF
  SDK->>P1: global statistics query
  SDK->>P2: global statistics query
  SDK->>P1: FullTextScore component, top candidates
  SDK->>P2: FullTextScore component, top candidates
  SDK->>P1: VectorDistance component, top candidates
  SDK->>P2: VectorDistance component, top candidates
  SDK->>SDK: fuse ranks with weights
  SDK-->>App: 10 results, summed RU
```

**2. Production architectural fix**

1. **Cut the cost first.**
   - Split phrases into single keywords.
   - Pass the partition key, such as the game title, whenever you know it from the user's context.
   - Reduce the candidates with a `WHERE FullTextContainsAny(...)` filter.
   - Lower `TOP`.
2. **Limit the statistics.** The .NET SDK added a `FullTextScoreScope` option on `QueryRequestOptions` (local or global) in early 2026. Local calculates BM25 statistics only over the partition keys you target. This removes the statistics query to the whole container. Check that your SDK version includes it.
3. **Tune weights on judged data.** Weights only re-order what each leg fetched. They cannot bring back a missed document.
4. **Compare both engines side by side.**
   - Fix a set of about 500 logged queries (illustrative), covering different titles, languages and query types, with graded judgements (scores for how good each result is).
   - Run each leg alone in both engines (BM25 only, vector only), then merged.
   - For each leg and the merged result, record NDCG at 10, recall at 50, overlap at 10, p95 latency and cost per query (RU on Cosmos).
   - Set `scoringStatistics` to global in AI Search, so you compare the analysers and not the statistics.
5. **Guardrail.** Run the judged set in CI and alert on RU per query by partition key. You cannot change the Cosmos vector policy and vector index after you create them. So decide them before the full load.

```sql
SELECT TOP 10 c.id, c.title
FROM c
WHERE c.gameId = @game AND FullTextContainsAny(c.text, @t1, @t2)
ORDER BY RANK RRF(FullTextScore(c.text, @t1, @t2),
                  VectorDistance(c.embedding, @qv), [1, 2])
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Stay on Cosmos | One service fewer. Data, filters and search in one store | More RU per search on large containers. Fewer ways to tune relevance |
| Local statistics | Cheaper, and scores match the title being searched | You cannot compare scores across titles |
| Keep AI Search for heavy traffic | Analysers, the semantic ranker, predictable cost per search unit | The service you wanted to remove stays |

#### Follow-up question and quick answer

> **Follow-up:** The merged results are 30% different in the top 10, but NDCG is the same. Do you stop the migration?
>
> **Quick answer:** No. Overlap shows how different the lists are, not how good they are. Block only if graded NDCG or recall falls more than your agreed limit on any group, especially exact-title and non-English queries.

> 🔗 **Go deeper:** [Cosmos DB for NoSQL](#azure-semantic-search/h-cosmos-db-for-nosql) · [Q656. Orders keyed by ID fan out for every customer](#sa-m14/h-q656-orders-keyed-by-id-fan-out-for-every-customer) · [Measuring search quality](#azure-semantic-search/h-measuring-search-quality)

### Q774. Rerank depth, skips and payback

> **Scenario.** An insurance comparison site adds a cross-encoder reranker over the top 200 hybrid results, and NDCG (ranking quality) rises 9 points. But p95 latency grows from 180 ms to 1.6 s, and the reranker now costs more than search. How do you choose how many to rerank, which queries to skip and whether the gain pays?

> **The idea:** A **cross-encoder** reads each query and document pair, so cost grows with how many you send. Rerank only where it changes the answer.

#### Architectural answer

**1. Root cause / core challenge**

A cross-encoder runs the full model once for each (query, document) pair. So its compute, and roughly its latency, grow with **depth × tokens per pair**. At a depth of 200, the reranker takes about 1.42 s of the 1.6 s p95. There are two hidden kinds of waste:

- **Most of the 200 candidates never matter.** The 9-point gain comes almost entirely from documents already near the top of the hybrid list. Positions 100 to 200 rarely hold the answer, but cost as much to score as positions 1 to 10.
- **Every query pays the same.** Some queries only look for a page ("log in", "renew my policy"), and some are exact (an insurer's name, a policy reference). Their best answer was already at rank 1, so reranking them only adds latency.

**How to prove it:**

- Draw a **recall-at-depth curve**. For every judged query, find the first-search rank of each document that ends up in the reranked top 10. Plot the share found at depth 10, 20, 50, 100 and 200.
- Measure NDCG for each query type (page lookup, exact, exploring) with and without reranking.

**2. Production architectural fix**

1. **Cut the depth where the curve flattens.** If, say, 97% of the gain comes from depth 40 (illustrative), rerank 40. Time for that step falls roughly in proportion, from about 1.42 s to about 0.3 s. Batching means it is not exactly linear, so measure the real number.
2. **Shorten the pairs.** Send the title plus a 200 to 300 token summary of each document, not the full document. Longer input means a longer model run.
3. **Route.** A cheap classifier, using patterns and a small model, sends page-lookup and exact queries straight from hybrid to the page. Also skip reranking when the first search is confident, for example a big score gap between ranks 1 and 2, or an exact field match.
4. **Cache.** Queries on a comparison site repeat a lot ("young driver car insurance"). Cache reranked results by normalised query and filters, with a short TTL (time to keep) so prices and availability stay fresh.
5. **Use a cheaper ranker where it is good enough.**
   - The Azure AI Search semantic ranker is built in, reranks a fixed top 50 and needs no GPU servers.
   - A smaller or "fast" cross-encoder version may also be enough.
   - Test each against the current model on the judged set.
6. **Prove the value with an A/B test (two live groups), not offline NDCG.** Run groups at depth 0, 20, 40 and 200. Measure quote starts, clicks on comparison results and users who leave, along with p95 latency. Value of the reranker = (gain in conversion × value per quote) − (rerank cost + revenue lost to latency). Show this per 1,000 searches, using finance's own figures.

```mermaid
flowchart LR
  Q["User query"] --> C{"Query class?"}
  C -->|"navigational or exact"| H1["Hybrid top 10"]
  C -->|"exploratory"| K{"Cache hit?"}
  K -->|"yes"| R1["Cached ranking"]
  K -->|"no"| H2["Hybrid top 40"]
  H2 --> X["Cross-encoder<br/>title plus summary"]
  X --> R2["Top 10, write cache"]
  H1 --> OUT["Results page"]
  R1 --> OUT
  R2 --> OUT
```

**3. Key trade-offs**

- **Less depth** loses a little NDCG on hard queries. The recall curve tells you how much.
- **Skipping queries** can send a query the wrong way, and a wrong "exact" label shows a worse page. Log how often each type is skipped and check samples.
- **Caching** can show old ranking after a price update. Include the catalogue version in the cache key.
- **A cheaper ranker** may lose some of the 9 points. Accept that if the A/B conversion result stays good.
- Finance may value each NDCG point less than the latency it costs. Then rerank only on journeys where the user is likely to buy.

#### Follow-up question and quick answer

> **Follow-up:** Could you hide the delay by showing hybrid results first, then re-ordering them on screen?
>
> **Quick answer:** Yes, for long result pages. But moving items while the user looks at them reduces trust and makes click data unreliable on a comparison site. Prefer less depth and a cache. Rerank later only below the visible screen, where moving items does not disturb what the user is reading.

> 🔗 **Go deeper:** [Two-stage retrieval: a fast net, then a careful eye](#rag-hybrid-rerank/h-two-stage-retrieval-a-fast-net-then-a-careful-eye) · [Q339. Cup-final fan-out hits semantic ranker limits](#sa-m07/h-q339-cup-final-fan-out-hits-semantic-ranker-limits) · [Latency budgets](#azure-semantic-search/h-latency-budgets)

### Q775. Hub listings from padded descriptions

> **Scenario.** A second-hand goods marketplace finds that a few sellers' listings reach the top 10 for thousands of unrelated vector queries. This began after they padded descriptions with long, general text. Which property of high-dimension search are they using? How do you detect and stop this ranking cheat?

> **The idea:** In high-dimension spaces, some items are close to very many queries. Long, general text can push a listing into that position.

#### Architectural answer

**1. Root cause / core challenge**

The sellers are using **hubness**. In spaces with many dimensions, some points appear in far more nearest-neighbour lists than others. This count is called a point's *k-occurrence*.

A few "hub" points are near neighbours of a large share of queries. Radovanović et al. showed this is a natural property of high-dimensional data, and that points near the centre of the data tend to become hubs.

Padding (extra filler text) creates a hub:

- **Mean-pooled embeddings average every token.** Some listings are mostly general text ("great condition, fast delivery, perfect for home, office, gift..."). Their vector is close to the centre of the whole catalogue.
- **A vector near the centre is fairly similar to almost every query.** For queries with no strong specific match, that is enough to reach the top 10.
- **The item's real content is weakened, not removed.** So it still ranks for its own category too.

This is an attack on the honesty of ranking, not a bug in the engine. Any search that uses only vectors is open to it.

**How to prove it:** replay a sample of real queries, say 50,000 (illustrative), and calculate each listing's k-occurrence at k = 10. Hubs are the small group with very high counts. Confirm with user behaviour.

Views are high, but almost nobody clicks on unrelated queries, and the listing's vector is unusually close to the catalogue average.

**2. Production architectural fix**

1. **Limit the harm.**
   - Lower the rank of listings with abnormal k-occurrence.
   - Allow at most two listings per seller in each top 10. Do this in the application: fetch the top 50, then apply the variety rules.
   - Send flagged sellers to the trust-and-safety team for review.
2. **Control what gets embedded.**
   - Embed the title, category and structured attributes, plus the first few hundred tokens of the description.
   - Remove standard filler text using a phrase list that trust and safety maintain.
   - For long text, chunk it (split into pieces) and score each listing by its best chunk, with one result per listing. Then padding cannot raise the score.
3. **Reduce hubness in scoring.** Choose one of these and check it on judged queries:
   - **Centring:** subtract the catalogue average vector and re-normalise before indexing and querying. This is a new vector space, so re-index everything.
   - **A CSLS-style penalty** applied at rerank: score = 2·cos(q, x) − r(x), where r(x) is the item's average similarity to its nearest sample queries. Calculate r(x) in advance and store it in a field.
4. **Let keyword and pair-based signals have a say.**
   - BM25's length normalisation (`b` defaults to 0.75 in Azure AI Search) lowers the score of long padded text instead of rewarding it.
   - A cross-encoder or the semantic ranker compares the query with the document itself, not with vector positions. So a general description scores low.
5. **Rules and monitoring.**
   - Listing rules: the description must describe the item. Repeated breaking of the rules leads to penalties.
   - Publish a nightly k-occurrence report by seller. Alert when the counts suddenly become much more uneven.
   - Keep the detection limits secret, so sellers cannot adjust their text to avoid them.

```python
# k-occurrence per listing (shape only)
import numpy as np
counts = np.zeros(len(listing_ids), dtype=np.int32)
for q in sample_query_vectors:              # real logged queries
    for idx in ann_search(q, k=10):         # same index and params as prod
        counts[idx] += 1
z = (counts - counts.mean()) / counts.std()
suspects = [listing_ids[i] for i in np.argsort(-z)[:200] if z[i] > 6]  # illustrative
```

**3. Key trade-offs**

- **Seller limits** reduce abuse but also hurt honest large sellers. Apply them to unrelated or unclear queries, not everywhere.
- **Centring and CSLS** need re-indexing or an extra rerank value. They can also change relevance for items that really are broad, such as "bundle" listings.
- **Cutting descriptions** loses real detail on long listings. Best-chunk scoring keeps that detail without rewarding length.
- **Lowering rank from user behaviour** fixes the problem only after traffic arrives, and fake clicks can cheat it. Combine it with click-fraud controls.

#### Follow-up question and quick answer

> **Follow-up:** Would switching to a bigger embedding model fix this?
>
> **Quick answer:** Not reliably. Hubness comes from many dimensions and from averaging, and a larger model can make it stronger. Fix what goes into the embedding, add pair-based reranking and variety rules, and monitor k-occurrence whatever model you use.

> 🔗 **Go deeper:** [Q337. Fourteen regional copies crowd out the answer](#sa-m07/h-q337-fourteen-regional-copies-crowd-out-the-answer) · [What an embedding is, geometrically](#rag-embeddings-indexes/h-what-an-embedding-is-geometrically) · [How BM25 works](#rag-hybrid-rerank/h-how-bm25-works)

## Metadata filtering, multi-tenancy and access security (Q776–Q784)

A search filter decides which documents a caller may see. These cases show how filters affect speed, result counts and privacy.

### Q776. pgvector filters starve HNSW results

> **Scenario.** A classified ads site filters pgvector search by town and category. Small towns get 3 results instead of 20, sometimes none, though hundreds of matching listings exist. Why does filtering after an HNSW scan lose results? Do you use iterative index scans, partial indexes or partitioning?

> **The idea:** A vector index finds nearest items first, and the filter removes many afterwards. A narrow filter can leave almost nothing.

#### Architectural answer

**1. Root cause / core challenge**

The HNSW index does not know about the `WHERE` clause. An HNSW index scan returns the `hnsw.ef_search` nearest candidates (40 by default). The database then removes every row that fails `town_id = … AND category_id = …`. Say a small town holds 0.05% of listings (illustrative). Then you expect about 40 × 0.0005 = 0.02 matching rows among those 40 candidates. The query planner chose HNSW because `ORDER BY embedding <=> $1 LIMIT 20` looks cheap. It cannot see that the filter will remove almost everything.

**Check the version.** Iterative index scans (scans that continue until enough rows match) arrived in pgvector 0.8.0 and are **off by default** in 0.8.x. pgvector 1.0.0 (released 2026-12-08) turns them on by default for HNSW.

But the flexible server extensions page lists `vector` **0.8.7** for PostgreSQL 13–19. So on Azure today you must turn them on yourself.

How to prove it:

- `EXPLAIN (ANALYZE, BUFFERS)` shows `Index Scan using listings_hnsw` with a large `Rows Removed by Filter` and `rows=3`.
- The same query with `SET LOCAL enable_indexscan = off` (exact search) returns all 20.
- `SELECT town_id, category_id, count(*) … GROUP BY 1,2` shows the many rare combinations, which are exactly the ones that fail.

```mermaid
flowchart LR
  Q["Query: town plus category<br/>LIMIT 20"] --> H["HNSW scan<br/>ef_search 40"]
  H --> F["WHERE town and category<br/>removes 37 rows"]
  F --> R["3 rows returned"]
  H -.->|"iterative scan on"| I["Keep scanning until 20 rows<br/>or max_scan_tuples"]
  Q -.->|"rare combination"| B["B-tree on town, category<br/>exact sort by distance"]
```

**2. Production architectural fix**

1. **Reduce the harm with iterative scans.** In each transaction, `SET LOCAL hnsw.iterative_scan = strict_order` (or `relaxed_order`, which is faster but can return rows slightly out of distance order). The scan continues until the `LIMIT` is met. It stops early at `hnsw.max_scan_tuples` (20,000 by default) or at `work_mem` × `hnsw.scan_mem_multiplier` (1 by default).
2. **Know where iterative scans stop helping.** If only 0.05% of rows match, 20,000 visited rows give only about 10 matches. Raising `max_scan_tuples` gives more results but adds latency. Very rare filters need a different path.
3. **Use exact search for rare filters.** Add a B-tree index on `(town_id, category_id)`. The pgvector README says exact indexes work well for conditions that match a low percentage of rows. Sorting a few hundred rows by distance is cheap and has perfect recall. Make the planner choose it:
   - run `ANALYZE`;
   - add `CREATE STATISTICS … (dependencies, mcv) ON town_id, category_id`, because town and category are related;
   - or choose the path in the application, using a small table of counts updated every night.
4. **Partial indexes for the few big categories.** If 15 categories get most traffic, build `CREATE INDEX … USING hnsw (embedding vector_cosine_ops) WHERE category_id = 7` for each. The query condition must match the index condition exactly, or the planner ignores the index.
5. **Partition by region, not town.** Thousands of towns would mean thousands of partitions, so `LIST`-partition by region instead. The database then skips other partitions. Each HNSW graph is smaller, so the town filter removes less. This is a table migration, so plan it.
6. **Guardrail.** Add a test that runs a rare-town query in each region every few minutes. Alert when it returns fewer rows than exact search. Require this test to pass before any pgvector upgrade (the 1.0 default change).

```sql
-- shape only - check the current docs
CREATE INDEX listings_town_cat ON listings (town_id, category_id);
CREATE STATISTICS listings_town_cat_stats (dependencies, mcv)
  ON town_id, category_id FROM listings;

BEGIN;
SET LOCAL hnsw.iterative_scan = strict_order;
SET LOCAL hnsw.max_scan_tuples = 40000;   -- illustrative
SELECT id, title FROM listings
WHERE town_id = $2 AND category_id = $3
ORDER BY embedding <=> $1 LIMIT 20;
COMMIT;
```

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Iterative scan | One setting, no schema change | The slowest queries get slower as filters get rarer, and the scan still has a limit |
| B-tree plus exact | Perfect recall for rare filters | CPU grows with the number of matching rows, so use it only below a limit |
| Partial HNSW | Fast, full-quality results for each category | One graph per value: memory, build time and extra write work |
| Region partitions | Smaller graphs, other partitions skipped | Migration work, and queries across regions merge partitions |

#### Follow-up question and quick answer

> **Follow-up:** When flexible server offers pgvector 1.0, what could get worse?
>
> **Quick answer:** 1.0 turns on HNSW iterative scans by default. The upgrade notes warn that queries with a distance filter in the `WHERE` clause can get slower. Before upgrading, rewrite them as a materialised CTE (a stored temporary result) with the distance filter outside it, or set `hnsw.iterative_scan = off` for that database.

> 🔗 **Go deeper:** [pgvector HNSW, iterative scans and pg_diskann](#rag-embeddings-indexes/h-7-postgresql-pgvector-hnsw-iterative-scans-and-pgdiskann) · [Vector search with filters: pre vs post](#azure-semantic-search/h-vector-search-with-filters-pre-vs-post) · [Filtered indexes](#db-indexing/h-filtered-indexes)

### Q777. Qdrant tenant filters without payload indexes

> **Scenario.** A hiring software company filters every Qdrant search by `tenant_id` and `job_status`. Past 50 million points, p95 latency rises from 30 ms to 900 ms with CPU at maximum. Which payload indexes (indexes on filter fields) are missing? How does filtered graph search break down, and how would you restructure the collection?

> **The idea:** A search engine needs indexes on filter fields to plan well. Without them, filtered vector search gets slow.

#### Architectural answer

**1. Root cause / core challenge**

Qdrant can plan a filtered search well only when the filtered fields have **payload indexes** (indexes on the metadata). Without them, three things go wrong.

- **No count estimate (cardinality estimate).** The planner cannot tell that a tenant holds 8,000 of 50 million points. So it cannot take the cheap path: get that tenant's points from the payload index and compare them all. Qdrant prefers this full comparison when the estimated matching set is below `full_scan_threshold` (in kilobytes).
- **No extra filter links.** Qdrant's filterable HNSW adds extra graph links based on indexed payload values. The docs say those links "can only be generated after payload index creation". Without them, a strict filter leaves most neighbours failing the condition. In the docs' words, the graph "starts to fall apart".
- **Expensive checks.** Each candidate's payload is read and checked one by one. That uses much CPU, and much disk if payloads are on disk.

Growth caused the failure. At 50 million points, a small tenant is a tiny part of the graph. So the search visits a huge number of nodes before it finds enough matches, and CPU stays at the maximum.

How to prove it:

- `GET /collections/{name}` shows an empty or partial `payload_schema`.
- Latency, grouped by tenant size, is worst for the smallest tenants.
- The same query for a tiny tenant becomes fast once its points are read through an index (see step 1 below).

**2. Production architectural fix**

1. **Add the indexes now.**
   - `tenant_id` gets a `keyword` index with `is_tenant: true` (available since v1.11). It stores each tenant's vectors close together.
   - `job_status` gets a `keyword` index.
   - Planning by count improves at once. The extra HNSW links do **not** appear until the graph is rebuilt. Qdrant says payload indexes created after loading need an HNSW rebuild.
2. **Rebuild properly, behind an alias.**
   - Create a new collection and define its payload indexes before loading any data.
   - Every search is inside one tenant, so set `hnsw_config` to `m: 0, payload_m: 16`. This skips the global graph and builds links for each tenant instead. The docs note that `m: 0` is not exact search.
   - Bulk-load, wait for status green, then switch the alias in one step.
3. **Separate the very large tenants.**
   - Use tiered multitenancy (v1.16+): small tenants share a fallback shard. Large ones get their own shards through user-defined sharding.
   - The docs suggest moving a tenant to its own shard at about 20,000 points, with no more than a thousand dedicated shards per cluster.
4. **Filters that match a medium share.** Where the planner still searches through the graph, test ACORN (a per-query option since v1.16). It adds work to each query, so measure it.
5. **Guardrails.**
   - Turn on strict mode (v1.13+) with `unindexed_filtering_retrieve: false`. Then filters on unindexed fields fail quickly instead of slowly getting worse.
   - Keep the collection schema as code in CI.
   - Track a latency SLO for each tenant.

```json
// shape only - check the current docs
PUT /collections/jobs_v2
{ "vectors": { "size": 1024, "distance": "Cosine" },
  "hnsw_config": { "m": 0, "payload_m": 16 },
  "strict_mode_config": { "enabled": true, "unindexed_filtering_retrieve": false } }

PUT /collections/jobs_v2/index
{ "field_name": "tenant_id",
  "field_schema": { "type": "keyword", "is_tenant": true } }

PUT /collections/jobs_v2/index
{ "field_name": "job_status", "field_schema": "keyword" }
```

**3. Key trade-offs**

- **`m: 0` removes the global graph.** Search across tenants (internal analytics, removing duplicates) needs another path, or a separate collection.
- **A rebuild costs** a full reload, double storage during the switch, and optimiser CPU. Run it at a quiet time behind the alias.
- **Dedicated shards** keep busy tenants away from others but use real resources. All small tenants must still fit together in the fallback shard.
- **Payload indexes use RAM.** Index only the fields you filter on.

#### Follow-up question and quick answer

> **Follow-up:** A tenant grows from 5,000 to 3 million points in a month. What happens?
>
> **Quick answer:** In the fallback shard, its points compete with every small tenant, and its own tenant graph grows inside that shard. Watch point counts per tenant. Move the tenant to a dedicated shard when it passes your limit. The docs describe how to move it out of the fallback shard, so requests are routed correctly without code changes.

> 🔗 **Go deeper:** [Multi-tenancy: three ways to share an index](#rag-memory-security/h-multi-tenancy-three-ways-to-share-an-index) · [Q649. Whale tenant pins one node despite rebalancing](#sa-m13/h-q649-whale-tenant-pins-one-node-despite-rebalancing) · [Choosing where vectors live](#rag-embeddings-indexes/h-choosing-where-vectors-live)

### Q778. Choosing the vector filter mode by selectivity

> **Scenario.** An online furniture shop applies a very narrow brand filter to vector queries in Azure AI Search. In post-filter mode, some queries return 2 results, not 10. In pre-filter mode, others get much slower. How do you choose the mode by filter narrowness, and measure before changing the default?

> **The idea:** Filtering before or after the vector search fails in different ways. How narrow the filter is decides which to use.

#### Architectural answer

**1. Root cause / core challenge**

Selectivity means how small a share of documents the filter keeps. Each `vectorFilterMode` value fails in a way you can predict.

- **`postFilter`** (filter after the search). Each shard runs HNSW without the filter, takes its own top `k`, removes brands that do not match, and merges the rest. A brand that is 0.02% of the catalogue (illustrative) is rarely among a shard's nearest 10, so you get 2 results.
- **`preFilter`** (filter before). The filter is applied *during* the graph search, and the search keeps going until it finds `k` matches. You always get `k` results if they exist. But with a very narrow filter it walks much of the graph. Microsoft's own test (1 million vectors, 1,536 dimensions) found pre-filtering about seven times slower once the filter kept less than 2% of documents.
- **`strictPostFilter`** is **preview**. It filters only the overall top `k`, so it is the most likely to return nothing. Microsoft suggests it for faceted navigation (filter menus with counts). It is wrong here.

Also check the default. `preFilter` is the default only for indexes created after about 15 October 2023. Older indexes default to `postFilter`, and you must recreate them to use `preFilter`.

How to prove it:

- For each query, log the brand's document count (one `$count` query with only the filter, or facet counts), the number returned and the time taken.
- Plot latency and "returned less than requested" against selectivity. The two problems appear at opposite ends of the same line.

**2. Production architectural fix**

1. **Build the measuring tool first.**
   - Take about 1,000 real queries from logs, grouped by selectivity (illustrative: under 0.1%, 0.1–2%, 2–30%, over 30%).
   - Get correct results for each by running it with the filter and `"exhaustive": true`. That is exact KNN.
   - Replay against a copy of the index on the **same tier, partitions and replicas** as production, because shard count changes both modes.
   - Record recall@10, how often pages have too few results, p50/p95 latency and search-unit CPU at peak QPS.
2. **Pick a mode for each group, from the data.** The usual result:

   | Bucket | Mode |
   |---|---|
   | Rarest | `preFilter` plus `exhaustive: true`. The docs suggest exhaustive search when a filter has very few matches, and scoring a few hundred vectors is cheap. |
   | Middle | `preFilter`, the default that keeps recall safe. |
   | Broad (over 30%) | `postFilter` with a larger `k` (for example 50) and `top: 10`. Filtering after is faster here, and a broad filter rarely leaves the page short. |

3. **Choose the mode in the code that builds the query.**
   - Keep a cache of brand counts, updated from facet counts.
   - Set `vectorFilterMode`, `k` and `exhaustive` from the group.
   - Release behind a feature flag to part of the traffic, and compare with your measurements.
4. **Guardrails.**
   - Show the rate of short pages on a dashboard.
   - Add check queries for the five rarest brands.
   - Run the measuring tool again before any change to the default, a partition change or a re-index.

```json
// shape only - check the current docs
{ "filter": "brand eq 'b-4412'",
  "vectorFilterMode": "preFilter",
  "vectorQueries": [{ "kind": "vector", "fields": "contentVector",
     "vector": [0.01, -0.02], "k": 10, "exhaustive": true }],
  "top": 10 }
```

**3. Key trade-offs**

- **Pre-filtering everywhere** is correct but expensive on large indexes. You pay for it with extra replicas.
- **Post-filtering with a big `k`** keeps latency flat, but recall still depends on luck. Cost rises almost in a straight line with `k`.
- **Exhaustive for rare filters** is exact, and cheap only while the filtered set stays small. Limit it by count.
- **Choosing per query adds** a cache and logic, and needs a test tool that you keep running.

#### Follow-up question and quick answer

> **Follow-up:** Why not keep `postFilter` and just raise `k` for rare brands?
>
> **Quick answer:** If the brand has no link to the query, you expect about `k` × selectivity matches. At 0.02% you would need `k` of roughly 50,000 per shard to expect 10, which costs more than pre-filtering. A link between brand and query helps, but you cannot rely on it.

> 🔗 **Go deeper:** [Vector search with filters: pre vs post](#azure-semantic-search/h-vector-search-with-filters-pre-vs-post) · [Pre-filtering vs post-filtering](#rag-chunking/h-pre-filtering-vs-post-filtering) · [Measuring the gains: a small golden set](#rag-hybrid-rerank/h-measuring-the-gains-a-small-golden-set)

### Q779. Pinecone tenant leak from a missing filter

> **Scenario.** A contract search software keeps 4,000 customers in one Pinecone index, separated by a `tenant` filter. A new code path forgot the filter and showed one customer's contract text to another. Do you use a namespace per customer, an index per customer or forced filters? How do you prove separation?

> **The idea:** A filter that every code path must remember will one day be forgotten. Build separation into the structure or the access layer.

#### Architectural answer

**1. Root cause / core challenge**

Separation between tenants was a **habit, not an enforced boundary**. A metadata filter is an optional part of a query. Every caller, in every code path, had to remember it, and the new path did not. The developer made an easy mistake that the design allowed.

There is also a cost problem. Pinecone's multitenancy guide notes that with metadata filtering, "searches scan the entire namespace regardless of filters". A namespace is a separate partition of an index. Search cost grows with namespace size: 1 RU per GB in the guide's example. So each tenant pays to search everyone's vectors.

How to find the size of the breach:

- From application logs, list the queries on the new path, the caller's tenant, and the IDs and `tenant` metadata of the results.
- Any result whose tenant differs from the caller's tenant is a data disclosure.
- If you did not log result IDs, tell the DPO (data protection officer). Then you can only estimate the scope by replaying queries, which is weaker evidence.

**2. Production architectural fix**

1. **Limit the harm.**
   - Turn off the path.
   - Add a check after search that removes, and alerts on, any result whose `tenant` differs from the caller's.
   - Start the breach process (under UK or EU GDPR, assess the 72-hour notification to the regulator).
2. **One namespace per tenant.**
   - Pinecone recommends one namespace per tenant. Every read and write goes to exactly one namespace. Namespaces are stored separately, which the docs call physical isolation.
   - 4,000 tenants fit easily: serverless limits are 100 namespaces per index on Starter, 100,000 on Standard and 1,000,000 on Enterprise.
   - To move, write to both old and new, copy each tenant from your source data, compare counts per tenant, then switch reads.
   - Removing a customer becomes "delete the namespace".
3. **Close the default-namespace trap.** A query with no namespace goes to the default namespace (`__default__` in the API. Older SDKs use `""`). Never write there, and alert if its vector count is ever more than zero. Then a forgotten namespace returns nothing: it fails safely.
4. **One index per tenant only for top plans** that pay for dedicated separation, a separate region or separate keys. Index limits are 20 per project on Standard and 200 on Enterprise, so this cannot be the default.
5. **Make the safe path the only path.**
   - Build a `TenantScopedIndex` from the tenant claim in the checked login token. Nothing else can create it.
   - Block direct use of the SDK outside the retrieval module with an architecture test.
   - Pinecone API keys apply to a project, not a namespace. So only the retrieval service holds a key.
6. **Make separation provable.**
   - Add one marker vector (canary) per tenant.
   - All the time, search for every tenant's marker from every other tenant's scope, and alert on any hit.
   - Log tenant, namespace and result IDs for every query.
   - Keep the `tenant` field in metadata as a second check.

```python
# shape only - check the current docs
class TenantScopedIndex:
    def __init__(self, index, claims):
        tid = uuid.UUID(claims["app_tenant_id"])   # from validated token only
        self._index, self._ns, self._tid = index, f"t-{tid}", str(tid)

    def query(self, vector, top_k=10, flt=None):
        res = self._index.query(namespace=self._ns, vector=vector,
                                top_k=top_k, filter=flt, include_metadata=True)
        for m in res.matches:
            if m.metadata.get("tenant") != self._tid:
                raise TenantLeak(self._ns, m.id)   # fail closed, page on-call
        audit.log(self._tid, self._ns, [m.id for m in res.matches])
        return res
```

**3. Key trade-offs**

| Model | Isolation | Cost and operations |
|---|---|---|
| Enforced filter | Logical. One bug causes a leak | Searches scan the whole namespace |
| Namespace per tenant | Physical. Reads touch one namespace | Cheaper per search. Analytics across tenants needs another path |
| Index per tenant | Strongest | Index limits per project, many deployments to manage |

#### Follow-up question and quick answer

> **Follow-up:** The auditor asks you to prove that no other leak happened in the past year. Can you?
>
> **Quick answer:** Only as far as your logs go. Without result IDs for each query, you can only show that known bad paths were not used, not that there were no leaks. From now on, marker tests and per-query audit logs give you continuous evidence. State that limit honestly in the report.

> 🔗 **Go deeper:** [Leak tests: prove it, continuously](#rag-memory-security/h-leak-tests-prove-it-continuously) · [Multi-tenancy: three ways to share an index](#rag-memory-security/h-multi-tenancy-three-ways-to-share-an-index) · [Q334. Index projections drop the permission fields](#sa-m07/h-q334-index-projections-drop-the-permission-fields)

### Q780. OData tenant filter built from a header

> **Scenario.** A field service software shared by many companies builds its Azure AI Search OData filter by joining in a tenant ID from a request header. A security tester widens results to all customers with a special value. What is the weakness? How do you build, enforce and test filters so app code cannot get them wrong?

> **The idea:** Never build a filter from a value the client controls. Take identity from a checked sign-in and encode it safely.

#### Architectural answer

**1. Root cause / core challenge**

There are two faults, one on top of the other.

1. **Broken trust.** The tenant came from a header that the client controls. Even without any injection, a caller could simply send another tenant's ID. Identity must come from something the server checked.
2. **Filter injection,** the same type of attack as SQL injection. The value was put into an OData string without escaping or checking. Characters that end the string let the caller add logic that makes the condition always true. Microsoft's OData reference warns you to escape string constants from user input "especially when using filters to implement security trimming" (hiding results a user may not see).

There is a less obvious trap with `search.in`. Its list of values is one string, split on separator characters (space and comma by default). So an unchecked value with a separator becomes several tenant IDs, even when quotes are escaped. Escaping alone is not enough: **check the format**.

How to prove it:

- Repeat the finding in a test environment.
- In application logs, find tenant headers that do not match the expected format. Count the different tenants in what they returned.

**2. Production architectural fix**

1. **Limit the harm.**
   - Reject any tenant header at the gateway.
   - Fix the builder at once so it accepts only a parsed GUID (standard unique ID).
   - If clients ever held query keys, delete them, because a key holder can send any filter at all.
2. **Take the tenant from the token.**
   - Check the JWT's (signed login token's) issuer, audience, signature and expiry.
   - Map the user to a tenant from your own membership data, or from a custom claim that you issue.
   - Never read it from a header, query string or body.
3. **One filter builder, with types and an allow-list.**
   - Use a `TenantId` value type that can only be created from a GUID and is always written the same way.
   - Still escape single quotes by doubling them.
   - Always produce `tenant_id eq '…' and (…)`. Build user filters from allowed fields and operators in a structured request, never from raw OData.
4. **Enforce it on the server.**
   - Only a search proxy (a service in between) holds **Search Index Data Reader**, through its managed identity.
   - Set `disableLocalAuth: true` so API keys are refused.
   - Add a private endpoint and turn off public network access.
   - Clients call the proxy, never Search.
5. **Stronger separation where it is worth it.** Use one index per tenant for large customers. Where users are Entra identities, consider the built-in permission filtering per document. The user token goes in `x-ms-query-source-authorization`, and pushing ACLs (access lists) into the index is GA in REST API `2026-10-01`.
6. **Tests.**
   - Unit tests send every type of hostile character (quotes, separators, brackets, operators, Unicode look-alikes) and check that each is rejected.
   - Integration marker tests check that each tenant sees only its own marker.
   - An architecture test blocks `SearchClient` outside the proxy.
   - A static-analysis rule reports text joining into `Filter`.
   - Test again with the penetration tester.

```csharp
// shape only - check the current docs
public static string TenantFilter(ClaimsPrincipal user, string? userFilter)
{
    var raw = user.FindFirst("app_tenant_id")?.Value
              ?? throw new UnauthorizedAccessException();
    if (!Guid.TryParseExact(raw, "D", out var tid))
        throw new UnauthorizedAccessException();
    var lit = tid.ToString("D").Replace("'", "''");   // belt and braces
    var scope = $"tenant_id eq '{lit}'";
    return userFilter is null ? scope : $"{scope} and ({userFilter})";
}   // userFilter comes only from the allow-listed builder, never raw input
```

```mermaid
sequenceDiagram
  participant C as Client app
  participant P as Search proxy
  participant E as Entra ID
  participant S as Azure AI Search
  C->>P: query plus bearer token
  P->>E: validate token signing keys
  P->>P: tenant from claim, parse GUID
  P->>P: build tenant_id eq filter
  P->>S: search with managed identity
  S-->>P: results
  P->>P: assert every result tenant
  P-->>C: trimmed results
```

**3. Key trade-offs**

- **A proxy adds a hop and a service to run,** but it is the one place where you can audit the enforcement.
- **Typed builders limit how flexible client filters can be.** Offering a new filter field needs a code change, which is on purpose.
- **Built-in ACLs** remove your own code but tie you to Entra identities and to how fresh the permission sync is.
- **One index per tenant** is the strongest boundary, but index-count limits apply and there is much more to run.

#### Follow-up question and quick answer

> **Follow-up:** A support engineer must search across several tenants. How do you allow this safely?
>
> **Quick answer:** Use a separate endpoint that needs a special role, with temporary access given only when needed. The tenant list comes from a server-side permission store, never from the request. Check each ID is a GUID. Pass the list to `search.in` with a set separator such as `|`. Log every call with the engineer's identity and the tenants searched.

> 🔗 **Go deeper:** [Tenant-filtered retrieval in Azure AI Search](#sec-owasp-llm/h-tenant-filtered-retrieval-in-azure-ai-search) · [Security trimming with group IDs, fail closed](#rag-memory-security/h-4-security-trimming-with-group-ids-fail-closed) · [Multi-tenant token validation checklist](#sec-entra-authz/h-template-2-multi-tenant-token-validation-checklist)

### Q781. BM25 statistics leaking across shared tenants

> **Scenario.** An HR data software company shares one Azure AI Search index across 600 customers with security filters. One customer notices its rare internal project names rank oddly. A review confirms BM25 word statistics cover all customers. What can leak through ranking, and when is an index per customer worth the limit and cost?

> **The idea:** A filter hides documents but may not remove them from word statistics. Ranking can then hint at other customers' content.

#### Architectural answer

**1. Root cause / core challenge**

A security filter decides which documents come back. It does not decide which documents are **counted**. BM25 weights a match by inverse document frequency (how rare the word is) and average field length.

Azure AI Search, now documented as Foundry IQ, calculates those statistics over every document in a shard by default, or over all shards with `scoringStatistics=global`. Learn says clearly that `$filter` expressions, security filters and document-level permissions do not change them. Searchable fields marked `retrievable: false` also count.

The customer's code names rank strangely because other tenants' documents use the same words. So the words are not rare in the shard. The same effect also works the other way, as a side channel (an indirect way to learn secrets):

- **Membership.** A tenant adds its own document with a guessed word, searches for it and watches `@search.score`. A lower score means other tenants' documents contain that word too. In HR data that might be a code name for a reorganisation or a company purchase.
- **Change and count.** Score changes show when another tenant adds or deletes documents with that word, and roughly how many.

It leaks only a little information at a time, but it is real. Counts and facets are not part of the leak, because they include only the filtered documents.

**How to prove it.** In a copy of the index, add marker documents with a made-up word to tenant A. Query with tenant B's filter. Then add and remove A's documents and record how the score changes.

Next, run an admin query with no filter and a tenant facet on the real code names. This shows how many tenants share each word.

**2. Production architectural fix**

1. **Reduce the leak now.**
   - The API layer removes `@search.score`, `@search.rerankerScore` and `@search.features` from responses.
   - Never pass `featuresMode` or `scoringStatistics` through from clients.
   - Never apply one fixed score limit to all tenants. Learn warns against comparing scores across tenants or filters.

   This makes the leak smaller but does not close it. In queries with several words, the order of a tenant's own results can still change.
2. **Group the tenants by risk.** Tenants with sensitive words, regulated data or contract terms about separation get their own index. Learn's own rule: if scoring statistics must reflect only one tenant's content, store that content in a separate index.
3. **Check the limits.**
   - S1 allows 50 indexes per service, and S2 and S3 allow 200 each.
   - S3 HD allows 1,000 indexes per partition, up to 3,000 per service, with at most 100 GB per index.
   - Serverless allows 10,000 indexes, but each index is limited to 10 GB, with 3 GB of vector index.
   - All 600 tenants as indexes means three S3 services, one S3 HD service or one Serverless service.
4. **Use a mixed design.**
   - Small tenants who accept a documented tier with shared statistics stay in the shared index.
   - Sensitive tenants move to their own index.
   - The few largest tenants get their own service.
   - A tenant-placement table maps each tenant to a service and index. The trusted server layer chooses using the tenant from the token, never from the client.
5. **Lock each index to its owner.** Give each app identity **Search Index Data Reader** on its single index only, not on the service.
6. **Add a guardrail.** A nightly test checks that scores in dedicated indexes do not move when shared content changes. Contracts say what the shared tier does not keep separate.

```json
// Diagnostic only, admin identity, shared index
POST /indexes/hr-docs/docs/search?api-version=2026-10-01
{
  "search": "\"Project Kestrel\"",
  "searchFields": "body,title",
  "facets": ["tenantId,count:50"],
  "count": true, "top": 0
}
```

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Shared index, scores removed | Cheapest, one schema | The leak is smaller, not closed |
| Index per tenant on S3 HD | Statistics per tenant, many indexes per service | No outbound shared private link. Indexers run only in the multitenant environment and share 48 hours of run time per day |
| Serverless | Up to 10,000 indexes | 10 GB per index. Cannot move to or from other tiers |
| Service per tenant | Complete separation of work | Highest cost per tenant. Service quotas per region |

Small indexes also give less stable BM25 statistics. So relevance for tiny tenants can get worse even though separation gets better.

#### Follow-up question and quick answer

> **Follow-up:** Would switching to pure vector search remove the leak?
>
> **Quick answer:** Mostly, yes. Vector similarity and the semantic ranker score each query and document as a pair, with no statistics over all documents. But HR users search for exact code names, and BM25 is good at that. In hybrid search, the text leg still feeds RRF, so its ranking carries the same signal. A separate index is the real fix.

> 🔗 **Go deeper:** [Multi-tenancy: three ways to share an index](#rag-memory-security/h-multi-tenancy-three-ways-to-share-an-index) · [How it works: BM25 in plain words](#azure-semantic-search/h-how-it-works-bm25-in-plain-words) · [Tenant-filtered retrieval in Azure AI Search](#sec-owasp-llm/h-tenant-filtered-retrieval-in-azure-ai-search)

### Q782. Tiered Qdrant isolation for clinics and hospital groups

> **Scenario.** A dental software supplier serves 9,000 small clinics and 12 hospital groups from Qdrant. A collection per customer ran out of memory with thousands of tiny graphs. One shared collection lets big customers control latency for all. How do you design levels of separation with tenant-aware indexing and dedicated shards?

> **The idea:** Many tiny collections waste memory, while one shared collection lets big tenants slow everyone. Separate tenants by their size.

#### Architectural answer

**1. Root cause / core challenge**

Both designs draw the boundary between tenants at the wrong level.

**A collection per tenant.** Qdrant's multitenancy guide says each collection "carries its own resource overhead": segments, a write-ahead log, an HNSW graph and optimiser work. You pay that cost 9,012 times, for clinics that hold a few thousand points each.

Qdrant Cloud also limits a cluster to **1,000 collections by default**, and this design needs nine times that.

**One shared collection with default settings.** There is one global HNSW graph. A clinic's query is filtered to its own few thousand points. It must still walk a graph made mostly of hospital-group points.

Without `is_tenant`, each clinic's points are also spread across segments, so one query reads many pages. Bulk loads by the hospital groups start optimiser work in segments that every clinic shares. Their heavy query traffic uses the same CPU.

**How to prove it.**

- Show p95 latency for each tenant, and compare it with optimiser status and with the times when hospital groups load data.
- Count points per tenant. Expect very uneven sizes (illustrative: the 12 groups hold about 60% of all points).
- On the one-collection-per-tenant setup, plot memory use against the number of collections. It rises in steps, almost independent of the number of points.

**2. Production architectural fix**

Use **tiered multitenancy**: one collection where you control the shards, with one shared fallback shard. This needs Qdrant **v1.16.0 or later**.

1. **Create the collection.** Set `sharding_method: custom` and create a shard key named `default` as the shared shard for the 9,000 clinics.
2. **Make indexing aware of tenants.**
   - Add a keyword payload index on `tenant_id` with `is_tenant: true` (v1.11.0 or later), so each tenant's points are stored together.
   - Set HNSW `m: 0` with `payload_m: 16`. This builds a graph for each tenant instead of one global graph.
   - For the smallest clinics, the planner compares all of their points through the payload index, below `full_scan_threshold`. That search is exact and cheap.
3. **Move the big tenants up.** Give each hospital group its own shard key. Do the same for any clinic that passes about **20,000 points** (Qdrant's recommended limit).
   - Create the shard key with `initial_state: Partial`.
   - Run `replicate_points` from `default` to the tenant's key. When the copy finishes, the shard becomes `Active`.
   - Delete the tenant's points from the shared shard.
4. **Send every call through one data-access layer.**
   - Use `ShardKeyWithFallback(target=tenant, fallback="default")` on both writes (upserts) and queries.
   - Always add a `tenant_id` filter that matches the target. Qdrant requires them to match.
   - Take the tenant from the checked login token, never from the request body.
5. **Separate the work onto different machines.**
   - Move the dedicated shards of the heaviest groups to their own nodes, using Qdrant's shard-transfer operations (shape only — check the current docs).
   - Add replicas after moving a tenant: a new dedicated shard starts with `replication_factor` 1.
6. **Add guardrails.**
   - A nightly job moves tenants up, based on point count and query rate.
   - Alert on p95 latency in the shared shard.
   - Plan the number of dedicated shards: Qdrant advises no more than **1,000 per cluster**.

```python
# Shape only - check the current qdrant-client API
client.create_collection("records",
    vectors_config=models.VectorParams(size=1024, distance=models.Distance.COSINE),
    hnsw_config=models.HnswConfigDiff(m=0, payload_m=16),
    sharding_method=models.ShardingMethod.CUSTOM)
client.create_shard_key("records", "default")
client.create_payload_index("records", "tenant_id",
    field_schema=models.KeywordIndexParams(type="keyword", is_tenant=True))

def search(tenant: str, qvec):
    return client.query_points("records", query=qvec, limit=10,
        query_filter=models.Filter(must=[models.FieldCondition(
            key="tenant_id", match=models.MatchValue(value=tenant))]),
        shard_key_selector=models.ShardKeyWithFallback(
            target=tenant, fallback="default"))
```

```mermaid
flowchart LR
  APP["Clinic and hospital apps"] --> DAL["Data-access layer<br/>tenant from token"]
  DAL -->|"target tenant,<br/>fallback default"| COL["Collection records<br/>custom sharding, m 0"]
  COL --> FB["Fallback shard default<br/>9,000 clinics, is_tenant"]
  COL --> H1["Dedicated shard<br/>hospital group 1"]
  COL --> H12["Dedicated shard<br/>hospital group 12"]
  FB -.->|"over 20,000 points:<br/>replicate_points"| H1
```

**3. Key trade-offs**

- **One shard per key.** Both the shared and the dedicated shards must have `shards_number` of 1. So the largest tenant can grow only to the size of one node, plus its replicas. A group that grows past that needs its own collection or cluster.
- **`m: 0` removes the global graph.** Queries across tenants, such as analytics for the whole product, become slow. Run them on a separate copy.
- **Moving a tenant up copies data while live.** It uses disk and network, and you must take care with writes made during the copy.
- **Minimum version.** You need v1.16 or later. Moving away from one collection per tenant is a migration in itself.

#### Follow-up question and quick answer

> **Follow-up:** One hospital group's contract requires its own encryption key and a separate cluster. Does the design break?
>
> **Quick answer:** No. It becomes a third tier. That group gets its own collection or cluster, and the tenant-placement table sends its requests there. The other 11 stay on dedicated shards in the shared collection.

> 🔗 **Go deeper:** [Multi-tenancy: three ways to share an index](#rag-memory-security/h-multi-tenancy-three-ways-to-share-an-index) · [Index internals: four ways to find the nearest point](#rag-embeddings-indexes/h-index-internals-four-ways-to-find-the-nearest-point)

### Q783. Counselling-note embeddings as personal data

> **Scenario.** A mental health counselling platform stores embeddings of session notes. Its data protection officer asks whether these vectors are personal data, since research shows text can be rebuilt from them. How do you classify, encrypt, limit and delete them? Does the answer differ for Azure AI Search, pgvector and Pinecone?

> **The idea:** An **embedding** can reveal much of its original text. Protect and delete vectors as carefully as the notes themselves.

#### Architectural answer

**1. Root cause / core challenge**

The team treated vectors as anonymous numbers. In fact they are a compressed form of the note.

Morris et al. (EMNLP 2023) rebuilt **92% of 32-token inputs exactly** from their embeddings. They also recovered full names from clinical notes. Each vector also sits next to a client ID, a chunk ID and often the chunk text itself. So it can be linked to a person.

The architect's position for the DPO (a way to frame their decision, not legal advice):

- Treat each vector as **personal data, as sensitive as the note**.
- Notes about mental health are health data, so they are in a special category under UK and EU GDPR.
- At best the vector is pseudonymised (names replaced by codes), never anonymous.

It follows that every copy has the same status. That includes the vector store and its replicas, backups, semantic caches, test sets, debug logs and exported datasets.

**How to prove it.** Draw a data map: search the pipelines and logs for every place where embeddings and chunk text are written. Most teams find more copies than the DPO was told about.

**2. Production architectural fix**

1. **Keep less data.**
   - Do not store chunk text in the vector store if the answer can fetch it from the main system, using the caller's own permissions.
   - Identify vectors by a meaningless record ID, not by client name.
   - Ask whether every note type needs embedding at all.
2. **Encrypt with a key you control.**
   - Use customer-managed keys (CMK) in Key Vault or Managed HSM.
   - Where the engine supports a key per object, use one key per practice or per tenant. Then removing that key makes all its data unreadable (crypto-shredding).
3. **Restrict access.**
   - Allow no API keys: use Entra RBAC (role-based access) and managed identities, and private endpoints.
   - Limit results to the counsellor's own clients.
   - Never return vectors to callers.
   - Keep embeddings out of logs and Application Insights.
4. **Keep for a set time.** Vectors follow the note's keeping period. Store the expiry date beside the vector, and run a job that deletes expired data from every store.
5. **Erase.** An erasure request starts a job that runs all the steps. It deletes from the source, the vector store, caches and test sets. Then it reports when backups will expire.

| Control | Azure AI Search | pgvector on flexible server | Pinecone |
|---|---|---|---|
| CMK | Per object, including per index. Set at creation. Cannot be added later | Whole server. Only when the server is created. To add it later, restore a backup to a new server | CMEK through AWS KMS only, on the Enterprise plan, for serverless indexes in AWS regions |
| Crypto-shredding scope | Index, so one index per tenant allows shredding per tenant | Whole server only | One key per project, and it cannot be changed |
| Hide vectors | `retrievable: false`, or `stored: false` | Column permissions and row-level security | Return metadata only (check the API) |
| Delete | Real removal runs in the background within minutes | Dead tuples stay until VACUUM. WAL and backups keep data for the retention period | Delete by ID, filter or namespace. Takes effect after a short delay (eventual consistency) |
| Backups | Rebuild from source (check the current docs) | Point-in-time restore keeps data until retention ends | Backups are not available in CMEK projects. Real removal is not documented, so put it in the DPA (data processing agreement) |

For Azure AI Search, removing the key makes the index unusable, but the cached key can work for up to 60 minutes.

With a namespace per client in Pinecone, or a partition per client in pgvector, erasing a client is one limited operation.

**3. Key trade-offs**

- **Encrypting the vectors yourself in the app breaks ANN search.** So crypto-shredding can only be as fine as the engine's key scope.
- **One index per tenant for shredding** multiplies the number of indexes and the quota needed (see Q781 for the maths).
- **Pinecone on Azure regions** would mean no CMEK, as documented. For special-category data, that may decide which engine you use.
- **`stored: false` cannot be undone.** It saves space and stops vectors being returned. But rescoring and exporting again then need the source and the model.

#### Follow-up question and quick answer

> **Follow-up:** Could we add noise to the embeddings so they stop being personal data?
>
> **Quick answer:** Noise makes it harder to rebuild the text but lowers recall. While the vector is linked to a client record, it is still pseudonymised personal data. In the DPIA (data protection impact assessment), treat noise as a way to reduce risk, not as a change of category.

> 🔗 **Go deeper:** [Forgetting: GDPR by design](#rag-memory-security/h-forgetting-gdpr-by-design) · [LLM08 Vector and Embedding Weaknesses](#sec-owasp-llm/h-llm08-vector-and-embedding-weaknesses) · [Q350. Erasure requests against a fine-tuned model](#sa-m07/h-q350-erasure-requests-against-a-fine-tuned-model)

### Q784. Query key in a single-page app bundle

> **Scenario.** A hotel booking start-up's web app calls Azure AI Search directly with a query key in its JavaScript. A competitor copies the whole index, including agreed hotel rates in a readable field the screen never shows. What went wrong in access design, and how do you put search behind proper identity?

> **The idea:** Anything sent to a browser is public, including a search key. Put your own service, with real sign-in, in front of search.

#### Architectural answer

**1. Root cause / core challenge**

There were three design errors, and each one assumed the one before it was safe:

1. **A secret in a browser is public.** A query key is a secret that works for anyone who holds it. Learn describes it as read-only access to an index's documents collection. It says API keys give access at service level, not permissions based on who is calling. Anyone who reads the bundle (the JavaScript files) is "the app".
2. **The screen does not control access.** The query, not the page, decides what comes back: `$select`, `search=*`, filters and paging. Any field marked `retrievable` can be returned to anyone with the key. So hiding a column in React protected nothing.
3. **Secrets were stored in the search index.** Negotiated rates are business secrets. Even a field that is not retrievable but still filterable or sortable could reveal the values through range filters and ordering.

CORS did not help: it limits browsers, not scraping programs.

**How to prove it.**

- In the search diagnostic logs, look for many `Query.Search` operations from a few client IPs, with wildcard searches and very deep paging.
- Confirm that the rate field appears in the `$select` lists of the responses.

**2. Production architectural fix**

1. **Stop the harm, in this order, within hours.**
   - Set the rate field to `retrievable: false`. This needs no rebuild, and it stops the field being returned to every caller.
   - Release a small backend search endpoint.
   - Delete the exposed query key. Query keys can be deleted, and the SPA (single-page app) then stops working on the old path.
   - Tell the sales and legal teams: the rates are already public.
2. **Move the rates out of the index.** Serve them from the booking service after the user signs in. If search must rank or filter by price, index a rough public price band, never the negotiated rate. Rebuild as a new index and switch with an alias.
3. **Put search behind a backend for the front end.**
   - The SPA calls your API. The API runs in Container Apps with a managed identity that holds **Search Index Data Reader** on that one index only.
   - The API controls the query: a fixed `$select` list, a limited `top`, a limited page depth, no `search=*` without filters, and only allowed filters.
4. **Turn off keys.** Set `disableLocalAuth` to true, so every request with an API key is refused. Enforce it with Azure Policy (check the current built-in name). Then set `publicNetworkAccess` to disabled and add a private endpoint.
5. **Protect the front door.** Use Front Door WAF (web application firewall) with bot protection and rate limits per client. Use APIM quotas for each signed-in user or anonymous session. Signed-in users log in through Entra External ID.
6. **Add guardrails.**
   - Scan the build output for secrets, not only the source code.
   - A schema check that fails any index where a field tagged as commercial is retrievable, filterable or sortable.
   - An alert for unusual query volume from one caller.

```shell
# shape only - check the current az search syntax
az search query-key delete -g rg-search --service-name srch-hotels --key-value "$LEAKED_KEY"
az role assignment create --assignee "$API_MI_PRINCIPAL" --role "Search Index Data Reader" \
  --scope "$SEARCH_ID/indexes/hotels-v2"
az search service update -g rg-search -n srch-hotels --disable-local-auth true
```

```mermaid
sequenceDiagram
  participant SPA as Browser SPA
  participant FD as Front Door WAF
  participant API as Search API with managed identity
  participant ID as Microsoft Entra ID
  participant SR as Azure AI Search private
  SPA->>FD: GET /search?q=lisbon
  FD->>API: rate-limited request
  API->>ID: token for search.azure.com
  ID-->>API: access token
  API->>SR: fixed select, top 20, allow-listed filters
  SR-->>API: display fields only
  API-->>SPA: hotel cards, no rates
```

**3. Key trade-offs**

- **The extra hop adds latency.** Expect a few milliseconds in the same region (illustrative). Cache popular anonymous queries in the API.
- **An API that shapes queries is code you must maintain.** It is also the only place where business rules about what users may see can live.
- **Rate limits slow scraping. They do not stop it.** Public listings can always be copied at some speed. The goal is that only public data can be copied.
- **A private endpoint stops direct debugging from laptops.** Give engineers Search Index Data Reader through PIM (temporary role activation), over a VPN or Bastion.

#### Follow-up question and quick answer

> **Follow-up:** Why not keep calling Search from the browser? Use the user's Entra token and a role limited to this one index.
>
> **Quick answer:** RBAC works per index, not per field or per query type. Any user with the role could still `$select` every retrievable field and page through everything. Calling directly from the browser is acceptable only when the whole index is meant to be public. Even then you lose control of the query and the rate on the server.

> 🔗 **Go deeper:** [Q307. Leaked resource key to Entra-only access](#sa-m07/h-q307-leaked-resource-key-to-entra-only-access) · [The gateway: APIM as a policy enforcement point](#sec-zero-trust/h-the-gateway-apim-as-a-policy-enforcement-point) · [9. Bicep: identity, not keys](#de-vector-pipelines/h-9-bicep-identity-not-keys)

## Embedding migration, drift, re-indexing and recall measurement (Q785–Q793)

**Embeddings** are the number lists that stand for meaning. These cases cover changing models, rebuilding indexes and measuring quality.

### Q785. Embedding retirement with no named successor

> **Scenario.** A housing association plans to move 30 million chunks from `text-embedding-ada-002` to `text-embedding-3-large`. It then learns both retire on the same date in February 2028, with no successor listed yet. Do you move now, wait or switch to a Cohere model, and how do you make the next change cheap?

> **The idea:** Every model will retire, so plan the change as a routine job. Keep the source text and a way to compare models.

#### Architectural answer

**1. Root cause / core challenge**

The facts in the question are correct. The Foundry model retirement schedule lists `text-embedding-ada-002` (versions 1 and 2), `text-embedding-3-small` and `text-embedding-3-large`. All are GA, all retire on **2028-02-09**, and none has a replacement listed.

The lifecycle page explains why no replacement is listed:

- Microsoft names an official replacement roughly **90–120 days before** retirement.
- Embedding models have "extended timelines and are handled differently".
- After retirement, calls return `410 Gone`.
- Retirement dates cannot be extended.

So moving from ada-002 to 3-large gives **no extra time**. You would embed 30 million chunks now and again within about 14 months.

The Cohere option is worse on dates:

- `embed-v-4-0` retires on 2027-06-01.
- Its listed replacements, Cohere-Embed-V5-Fast and V5-Pro, retire on **2027-08-10**, six months before the OpenAI models.
- In Azure AI Search, Embed v5 needs a Custom Web API skill and vectorizer, not the built-in integration.

The real problem is not which model to pick. Changing models is expensive because the data was never set up to be embedded again.

**How to prove the cost.** Add up the tokens per chunk from the chunk register. For example, 30 million chunks at 400 tokens is 12 billion tokens. At 1 million TPM (tokens per minute) that is about 12,000 minutes, so roughly 8 days at full quota.

Every other customer will ask for the same quota in late 2027.

**2. Production architectural fix**

1. **Decide on evidence, not dates.**
   - Build a golden set of about 500 real tenant and repairs queries, with graded relevance (illustrative size).
   - Score the current ada-002 index, 3-large at full and shorter dimensions, a Cohere v5 version and, if you like, a self-hosted open model.
   - Move now **only if** a candidate beats ada-002 by a margin you set in advance, say 5 points of nDCG@10.
2. **Usual choice: wait, but prepare.** Stay on ada-002 and build the tools for the change now. Set a decision date, for example mid-2027. Learn says you do not need to wait for an official replacement.
3. **Fix the embedding deployment to one version.**
   - A silent model change is worse than an outage. New query vectors would be in a different space while stored vectors stay in the old one.
   - Run a daily check that embeds fixed sentences and compares the cosine similarity with saved reference vectors.
4. **Make the next change cheap.**
   - **Keep the source.** Store chunk text, chunk boundaries and a content hash in the data lake, not only in the index.
   - **Record an embedding version** on every document and cache key: model, version, dimensions, preprocessing.
   - **Run blue-green.** Use a second vector field or a new index behind an alias. Write to both during the overlap. Switch `vectorQueries.fields` together with the model that embeds queries.
   - **Make the re-embedding job restartable.** Skip unchanged hashes, and use Batch where the model supports it (check the docs).
   - **Store less.** Matryoshka truncation (`truncationDimension`) and quantisation make 3,072 dimensions affordable: 30 million × 3,072 × 4 bytes is about 369 GB as float32.
5. **Practise going back while the old model still exists.** After 2028-02-09, an old index alone is not a usable fallback, because nothing can embed queries into its space. Finish months early.

```json
// shape only - per-document embedding contract
{ "id": "chunk-88213", "content_hash": "sha256:9f1c...",
  "embedding_contract": "oai-3-large/1/d1024/norm-v2",
  "vec_v1": null, "vec_v2": [0.012, -0.044, "..."] }
```

**3. Key trade-offs**

| Choice | Upside | Downside |
|---|---|---|
| 3-large now | Possibly better recall. Done early | Same 2028 deadline. Two re-embeds |
| Wait and prepare | One migration, to the best model available in 2027 | Quota shortage if you leave it late. You must keep the decision date |
| Cohere v5 | Strong multilingual and compression options | Retires 2027-08-10. Custom integration |
| Self-hosted model | No vendor retirement date | You manage GPUs, patching and scaling |

#### Follow-up question and quick answer

> **Follow-up:** What if Microsoft names a replacement in November 2027 and sets up automatic upgrade?
>
> **Quick answer:** For embeddings, an automatic upgrade to a different model silently stops matching every stored vector. Fix your versions, alert on Service Health notices, and let the daily check catch changes. Plan to switch on your own date, before the platform's date.

> 🔗 **Go deeper:** [Q303. Letting GPT-4o auto-upgrade to gpt-5.1](#sa-m07/h-q303-letting-gpt-4o-auto-upgrade-to-gpt-5-1) · [Re-embedding without mixing spaces](#rag-embeddings-indexes/h-re-embedding-without-mixing-spaces) · [Versioning: knowing what produced every document](#de-vector-pipelines/h-versioning-knowing-what-produced-every-document)

### Q786. Mixed model vectors in a half-migrated index

> **Scenario.** Halfway through moving embedding models, a finance company's search API turns queries into vectors with the new model. It sends them to an index still half full of old-model vectors. Results become useless for 40% of queries, with no error or alert. Why are the two vector spaces incompatible, and how do you switch in stages?

> **The idea:** Each embedding model has its own space, so vectors from two models can't be compared. Equal sizes hide the mistake.

#### Architectural answer

**1. Root cause / core challenge**

Each embedding model learns its own coordinate system. So the cosine between a document from the old model and a query from the new model means nothing. Equal dimension counts hide this.

`text-embedding-ada-002` returns 1,536 numbers, and `text-embedding-3-large` can be shortened to 1,536 with the `dimensions` parameter. The field definition accepts them, and every write succeeds.

There is no error for two reasons:

- **Vector search always returns `k` results.** Learn says this clearly, even when the nearest neighbours are not similar at all. A mismatch shows up as bad ranking, never as an error.
- **Microsoft's advice is to use the same embedding model for queries and documents.** The engine does not enforce it. That is your job.

Why 40%: a query from the new model lands near the re-embedded half of the data, which matches it. Documents not yet moved are placed randomly compared with that query. Queries whose right answers are still old-model vectors fail. The others look fine, which hid the drop.

How to prove it:

- Add `embeddingModel` to `select` and make a table of failing queries. Their top 10 come almost entirely from the new-model half.
- Offline, take 200 labelled queries. Embed each with both models and run an `exhaustive` query against the old-only and new-only subsets. The hit rate stays good when model and subset match, and collapses when they do not.

**2. Production architectural fix**

1. **Stop the damage.** Pause the job that is re-embedding in place. If the old index or field still exists, point queries back to it with the old query model. If vectors were overwritten, send two queries. Send an old-model query filtered to `embeddingModel eq 'v1'`, and a new-model query filtered to `'v2'`. Merge them by **rank** (RRF) in your own code, never by score. This is a temporary fix that doubles query cost.
2. **One index (or one vector field) per model version.** Build `payments-v2` with its own vector profile. Write new and changed documents to both indexes. Fill v2 from the stored **text**, never by converting the old vectors. Q787 explains the double writing and the checking in detail.
3. **Test in the background, then switch index and query model together.** Copy a sample of live traffic to v2. Compare top-10 overlap, and NDCG on the labelled set, for each group. Then switch. Azure AI Search index aliases are in the stable `2026-10-01` API. An alias update can take up to 10 seconds to spread. So the query service should not depend on the alias alone. It reads one settings record, `{index, embeddingDeployment, modelTag}`. Then the index and the query model can never disagree, even while the change spreads.
4. **Guardrails.**
   - Every document carries `embeddingModel`, and each index states its model in settings. The query service refuses to send a query vector with a different model tag.
   - The loading identity can write only to indexes whose tag matches its model.
   - A **relevance check** runs 100–200 known query-and-document pairs every few minutes. It alerts when hit@10 (share with the right document in the top 10) drops below a set minimum. That alert would have fired on day one.

```python
# shape only - check the current SDK
cfg = app_config.get("search:active")      # one record, read atomically
assert cfg.model_tag == embedder.model_tag, "query/index model mismatch"
qv = embedder.embed(text, deployment=cfg.embedding_deployment)
results = search_client(cfg.index).search(
    search_text=None,
    vector_queries=[VectorizedQuery(vector=qv, k_nearest_neighbors=10,
                                    fields="contentVector")],
    select=["id", "title", "embeddingModel"])
assert all(r["embeddingModel"] == cfg.model_tag for r in results)
```

```mermaid
flowchart LR
  cfg["Active record:<br/>index plus model tag"]
  q["Query service"]
  e1["Embedding v1"]
  e2["Embedding v2"]
  i1["Index payments-v1"]
  i2["Index payments-v2"]
  ing["Ingestion dual-write"]
  can["Relevance canary"]
  cfg --> q
  q -->|"before flip"| e1 --> i1
  q -->|"after flip"| e2 --> i2
  ing --> i1
  ing --> i2
  can --> q
```

**3. Key trade-offs**

| Choice | Cost | When to choose differently |
|---|---|---|
| Separate index per model | Twice the storage and quota during the move | A second vector field in the same index is cheaper if the index has spare quota. |
| Write to both while filling | Two embedding calls per change | Skip only if you can replay a change log from a recorded point (Q787). |
| Temporary two-query RRF | Twice the query and embedding cost, with weaker merging | Use it only for days, never as the design. |

#### Follow-up question and quick answer

> **Follow-up:** Can't you train a simple converter from old vectors to new ones, and not embed again?
>
> **Quick answer:** A trained mapping can copy the neighbours roughly for common content. But it loses exactly the precision on rare content that you migrated to get, and you cannot check what it got wrong. If you use it at all, use it as a short bridge and measure it on the labelled set. The lasting fix is to embed again from the stored text.

> 🔗 **Go deeper:** [Re-embedding without mixing spaces](#rag-embeddings-indexes/h-re-embedding-without-mixing-spaces) · [Changing models: re-embedding without downtime](#azure-embeddings/h-9-changing-models-re-embedding-without-downtime)

### Q787. Alias flip strands articles from the backfill window

> **Scenario.** A news collection site re-embeds 80 million articles into a new Qdrant collection before Cohere `embed-v-4-0` retires. After a 12-day backfill, it switches a collection alias. Within hours, readers find that nothing published during the backfill can be found. What did the plan miss? How do you design dual writes and checking?

> **The idea:** A backfill copies the data at one moment, while new changes keep arriving. Write to both indexes until you switch.

#### Architectural answer

**1. Root cause / core challenge**

The backfill (the job that copies old data) copied a **snapshot**, a picture at one moment. But articles arrive as a **stream**, all the time. The job read the article store as it was on day 0 and embedded it into `articles_v5`.

For 12 days, live loading kept writing only to `articles_v4`. Qdrant's alias switch did what it promises: the change happens in one step, so running requests are not affected. So everything published, corrected or deleted after day 0 disappeared or became old at once.

The size of it (illustrative):

- 80 million articles in 12 days is about 6.7 million a day, or roughly 77 embeddings a second.
- At an example 150,000 new articles a day, about 1.8 million articles were missing.
- Worse, articles **corrected** after day 0 show their old text.
- Articles **taken down** appear again, because the snapshot still held them. That is a legal risk, not just a relevance problem.

On timing: Microsoft's Foundry retirement schedule lists `embed-v-4-0` as retiring on **2027-06-01**, with Cohere's v5 embed models as replacements.

How to prove it: count points by `published_at` day in both collections with the exact count API. The lines match until day 0, then the v5 line goes flat.

**2. Production architectural fix**

1. **Reduce the harm now.** If loading still writes to `articles_v4` by name, switch the alias back with one `delete_alias` plus `create_alias` request, applied in one step. Then run a catch-up job. Take every article with `updated_at` at or after day 0 minus one hour, plus every delete since then, and embed and upsert (insert or update) it into v5. If loading writes through the alias, run the catch-up in the other direction.
2. **Make the change log the centre of the design.** Article changes go to an outbox table or a CDC (change data capture) topic, using Event Hubs or Kafka. Keep it longer than the longest backfill.
   - Each collection has its **own consumer (reader) with its own offset** (read position).
   - The v4 consumer runs live. The v5 consumer is created at day 0 and paused until the backfill finishes, then replays from day 0.
   - Upserts and deletes are idempotent (safe to repeat). The point ID comes from the article ID, and each payload has a `content_version`.
   - Writes to the old store and the log go through the outbox, not two separate calls (see Q211).
3. **Check counts before you switch.** For each finished day, compare three numbers: the main source, v4 and v5. Where counts differ, compare ID lists with `scroll`. Check sample versions, and confirm that every deleted ID is absent. The **rule for switching** is:
   - zero differences in finished days;
   - v5 consumer lag under 60 seconds;
   - a passing relevance check on the labelled set.

   Then switch the alias and the query embedding model in one settings change (Q786).
4. **Keep v4 ready.** Run both consumers for a 7-day rollback period (illustrative), so going back loses nothing.
5. **Guardrail: freshness check.** Publish a test article every 5 minutes, search for it through the alias, and alert when it takes longer than the SLA to appear.

```python
# shape only - check the current qdrant-client API
def window_count(coll, day):
    f = models.Filter(must=[models.FieldCondition(
        key="published_at",
        range=models.DatetimeRange(gte=day, lt=day + ONE_DAY))])
    return client.count(collection_name=coll, count_filter=f, exact=True).count

for day in days_since(backfill_start - ONE_DAY):
    src = source_count(day)                    # from the article store
    v4, v5 = window_count("articles_v4", day), window_count("articles_v5", day)
    if not (src == v4 == v5):
        report_mismatch(day, src, v4, v5)      # then diff IDs via scroll
```

```mermaid
sequenceDiagram
  participant Src as Article store
  participant Log as Change log
  participant C4 as Consumer v4
  participant C5 as Consumer v5
  participant Q as Qdrant
  Src->>Log: changes from day 0 onward
  Log->>C4: live, offset current
  C4->>Q: upsert articles_v4
  Note over C5: paused at day 0 offset while backfill runs
  Src->>Q: backfill snapshot into articles_v5
  Log->>C5: replay from day 0
  C5->>Q: upsert and delete articles_v5
  Q-->>Q: reconcile counts, then alias flip
```

**3. Key trade-offs**

- **Replaying the log or writing to both live.** Replay keeps loading simple and embeds each change once per model. But you must keep the log longer than the backfill. Writing to both needs no log history. But it doubles embedding calls on the live path and ties loading speed to two collections.
- **Exact counts cost CPU** on 80 million points. Run them per time period, at quiet times, with a payload index on `published_at`.
- **The rollback period doubles RAM and disk** while it lasts. Make it shorter once relevance is proven.

#### Follow-up question and quick answer

> **Follow-up:** The backfill and the replay can touch the same article. What stops an older version overwriting a newer one?
>
> **Quick answer:** Order the work so the backfill finishes before replay starts. Replay applies changes in log order, so the last write is the newest. If both must run at once, the consumer reads the stored `content_version` and skips older writes. That check is in your code, so test it with events in the wrong order on purpose.

> 🔗 **Go deeper:** [Q211. Dual writes that lose and invent orders](#sa-m05/h-q211-dual-writes-that-lose-and-invent-orders) · [Reconciliation: trust, but count](#de-vector-pipelines/h-reconciliation-trust-but-count) · [Migrating products-v1 to products-v2 without downtime](#de-vector-pipelines/h-migrating-products-v1-to-products-v2-without-downtime)

### Q788. Catalogue drift behind green dashboards

> **Scenario.** A sportswear shop's search clicks fall 18% over six months with no model, code or index change, and every dashboard is green. The catalogue moved to new products and slang the embedding model never saw. How do you detect this drift? Do you re-embed, fine-tune embeddings or rely more on BM25?

> **The idea:** The model stays the same while the words and products change. Watch search quality and behaviour, not just system health.

#### Architectural answer

**1. Root cause / core challenge**

The system has not changed, but the world it describes keeps changing. The embedding model's understanding of meaning was fixed at training time. New brand collaborations, fabric trademarks and shopper slang are split into small word pieces that carry little meaning.

Their vectors land near general neighbours, such as "running jacket" instead of the new trail-shell range.

Two kinds of drift (slow change) add up:

- **Content drift.** New product ranges sit together in thin, poorly separated areas of the vector space.
- **Query drift.** Shoppers type words that are in no document, or that the model does not understand.

Every dashboard measures **service health**: latency, errors and availability. Vector search always returns `k` results, so a poor match still looks like success. Even the golden set stayed green, because it was built from last year's queries and catalogue. It got old together with everything else.

How to prove it: split click-through by **how new the query is**. Measure each query's distance to its nearest neighbour in a set of queries from six months ago. The 18% loss should be almost all in the new group, and in sessions that view the new product ranges.

**2. Production architectural fix**

1. **Measure drift, not just health.** Add these signals per day and per category:
   - **Zero-result rate** on the BM25 leg.
   - **Low-similarity rate**: the share of queries whose top-1 vector score is below the 5th percentile of a baseline month.
   - **Queries unlike past ones (out-of-distribution)**: group (cluster) the query embeddings from a reference period. Then track the share of new queries far from every group centre, plus a population-stability index on group sizes (a measure of how much the mix changed).
   - **Unknown-word rate** compared with last year's catalogue words, with a ranked list of new terms that are growing.
   - **User behaviour by group**: click-through, add-to-basket and search-again rate, split by new and old product ranges and by how new the query is.
2. **Update the labelled set every month.** Sample recent queries across new and familiar ones. Let merchandisers (product staff) judge the combined results. Track NDCG@10 on the **current** set as well as the fixed one.
3. **Cheapest fix first: keywords.**
   - Hybrid search with BM25 matches new trademarks exactly.
   - Azure AI Search **synonym maps** link slang to catalogue words, for example `gorpcore, trail shell, waterproof shell`.
   - They work from the next query with no reindexing. They apply only to free-text queries on searchable text fields, not to the vector leg.
   - When loading new product documents, add category and use-case text, and embed only those documents again.
4. **Then decide about the model using data.** Run the updated labelled set against newer embedding models. If one is clearly better on the new group, migrate with the step-by-step process in Q786 and Q787.
   - In practice, fine-tuning means a model with open weights that you host and train again on click pairs.
   - A lighter option is a query-side adapter. This is a trained linear change applied only to queries, so you do not embed the content again.
   - Either way, drift is now your job: every retraining is another full migration.

| Signal | Alert rule (illustrative) |
|---|---|
| Zero-result rate, BM25 leg | above 2× the 30-day median |
| Low-similarity rate | above 15% of queries for 3 days |
| Out-of-distribution query share | up 5 points month on month |
| NDCG@10, current labelled set | down 3 points |

**3. Key trade-offs**

| Option | Gains | Costs | Choose when |
|---|---|---|---|
| BM25, synonyms and added text | Fast, cheap, no reindex. Exact on names | Manual work to maintain. No help with meaning-based queries | Always, as the first layer |
| Re-embed with a newer model | Broad gain if the model knows the new words | A full migration and the quota to run it | It wins on the updated set |
| Fine-tune or adapter | Largest gain on special business words | You manage training, hosting and repeated re-embeds | The volume justifies an ML team |

#### Follow-up question and quick answer

> **Follow-up:** How do you tell drift apart from a change of season, such as ski season?
>
> **Quick answer:** Compare the same weeks year on year. Track the out-of-distribution share against a reference period from the same season, not the last 30 days. Seasonal queries are new this month but known to the model, so their similarity to neighbours stays good. Real drift shows low similarity and more unknown words together.

> 🔗 **Go deeper:** [Evaluating embeddings: trust your data, not the leaderboard](#azure-embeddings/h-10-evaluating-embeddings-trust-your-data-not-the-leaderboard) · [Why dense vectors miss codes and acronyms](#rag-hybrid-rerank/h-why-dense-vectors-miss-codes-and-acronyms) · [Q344. Abstention that survives reranker score drift](#sa-m07/h-q344-abstention-that-survives-reranker-score-drift)

### Q789. Recall measured against the index itself

> **Scenario.** A card company's search team reports recall at 10 of 0.97. Their "ground truth" (correct answers) came from the same HNSW index with a higher `efSearch`. An internal audit says the number means nothing. Why? How do you build ground truth from exact KNN and human judgement and keep it up to date?

> **The idea:** Comparing an index with itself can't show what it misses. You need exact search results and human judgement.

#### Architectural answer

**1. Root cause / core challenge**

The team measured **how well the index agrees with itself**, not recall. A higher `efSearch` searches more widely over the **same graph**, with the same start points, links and compressed vectors. Both runs miss whatever that index cannot reach, so the error does not show in the number. Four kinds of error hide this way:

- **Graph faults.** Badly connected or unreachable nodes, and areas damaged by deletes, are invisible at any `efSearch`.
- **Compression.** If the field is quantised, both runs rank on the same lossy codes. Rescoring only re-orders the candidates they found.
- **Filters.** The effects of post-filtering and narrow filters are the same in both runs.
- **Earlier faults.** Bad chunking, an old embedding model or mixed vector spaces (Q786) affect the "correct answers" too.

There is a second confusion. Even true recall against **exact KNN** only measures the index: did it return the mathematically nearest vectors? Whether those vectors are the **right answers** for a cardholder's dispute query is another question. The audit needs to know both.

How to prove it: run 500 queries with Azure AI Search's `exhaustive: true`, which runs exhaustive KNN at query time even on an HNSW field. Compare with the production setting. Even better, calculate brute force offline from the stored full-precision vectors.

The real recall is almost always below 0.97. The gap is mostly in thin or heavily filtered areas.

**2. Production architectural fix**

1. **Exact-KNN correct results, calculated outside the index.**
   - Sample 2,000 real production queries (illustrative), covering different products, filter widths and query lengths.
   - Calculate the brute-force top 100 from the **full-precision** vectors in the data lake, with the same security and product filters as production.
   - Engine switches give a second check: `exhaustive` in Azure AI Search, `SET LOCAL enable_indexscan = off` in pgvector, `exact: true` in Qdrant. Before you trust an engine's exact path, check whether it reads compressed or original vectors.
2. **Human relevance answers.**
   - For a part of 500 queries (illustrative), combine the top 20 from BM25, vector, hybrid and exact KNN.
   - Card-operations analysts score each result from 0 to 3 using written rules. Two people judge 10% of them, and you track how often they agree.
   - Before you let an LLM judge (a model that scores results) do more judging, tune it against the human scores.
3. **Report two numbers, each answering its own question:**
   - **ANN recall@10 against exact KNN**: is the index healthy?
   - **NDCG@10 and recall of documents judged relevant**: is search good?
   A drop in the first is a tuning problem. A drop in the second while the first is steady is a model, data or ranking problem.
4. **Keep it up to date.**
   - Every week, calculate exact KNN again for the fixed query sample against a dated copy of the data. It is cheap: queries times documents times dimensions.
   - Replace 10% of the queries each month.
   - Track the **unjudged rate**, the share of top-10 results with no label. Judge more when it passes 10%.
   - Remove deleted documents from the labels.
   - Version every set of correct results by data copy, model tag and date.

```python
# exact recall@k from stored full-precision vectors (illustrative)
import numpy as np
def exact_topk(Q, X, k, mask=None):          # Q, X unit-normalised
    s = Q @ X.T
    if mask is not None:
        s[~mask] = -np.inf                   # same filter as production
    return np.argsort(-s, axis=1)[:, :k]

def recall_at_k(ann_ids, true_ids, k=10):
    return np.mean([len(set(a[:k]) & set(t[:k])) / k
                    for a, t in zip(ann_ids, true_ids)])
```

**3. Key trade-offs**

- **Offline brute force** needs a copy of the full-precision vectors outside the index. Keep them anyway, for rebuilds and rescoring.
- **Human judging is slow and costly.** Use it on a few hundred well-chosen queries. Let tuned LLM judges extend it, but never replace it.
- **Combined labels favour the systems that supplied them.** A new search method finds documents nobody judged. So check the unjudged rate before you trust a comparison.
- **Exhaustive queries cost a lot** on large indexes. Run them at quiet times, or on a replica.

#### Follow-up question and quick answer

> **Follow-up:** Recall against exact KNN is 0.93. Raising it to 0.99 hardly changes NDCG. Is the tuning wasted?
>
> **Quick answer:** For this workload, mostly yes. The missed items are almost as good as the others, and users do not care. Spend the latency budget on hybrid merging or a reranker instead. Keep the exact-KNN number as an alarm, because a sudden fall still shows graph damage or a filter problem.

> 🔗 **Go deeper:** [Python: measure HNSW recall against exhaustive search](#rag-embeddings-indexes/h-3-python-measure-hnsw-recall-against-exhaustive-search) · [Measuring the gains: a small golden set](#rag-hybrid-rerank/h-measuring-the-gains-a-small-golden-set) · [Measuring retrieval, or you're just guessing](#azure-rag-search/h-step-12-measuring-retrieval-or-you-re-just-guessing)

### Q790. Vendor recall charts versus production recall

> **Scenario.** An online ad company compares HNSW, IVF-Flat and DiskANN for 500 million ad embeddings at 4,000 queries a second. Every supplier chart shows 0.99 recall, but live recall is 0.86. Which test choices made the charts misleading? How do you design a test that predicts real behaviour?

> **The idea:** A recall figure holds only for the data, filters, load and settings it was measured with. Test with your own.

#### Architectural answer

**1. Root cause / core challenge**

A recall number is true only for one **set of conditions**: one dataset, set of queries, mix of filters, index state, compression and latency limit. The charts and production were different in almost all of these:

| Chart choice | Production reality |
|---|---|
| Public sets of 1–10 million vectors | 500 million vectors. Graph links, IVF list counts and memory all scale differently |
| Test queries from the same kind of data | Queries are text or audience embeddings searched against creative (advert) embeddings, so they are unlike the indexed data |
| No filters | Advertiser, country, brand-safety and active-budget filters on every query |
| Index built once, then queried | Adverts change daily, with inserts, deletes and tombstones (delete markers) |
| One thread, recall chosen at a generous `ef` or `nprobe` | At 4,000 queries a second with a p99 limit, operators lowered `ef` or `nprobe` until latency fitted |
| Full-precision vectors in RAM, warm cache | Quantised to fit (for example, 500 million times 768 dimensions times 4 bytes is about 1.5 TB raw), with DiskANN reading from SSD while busy |
| Recall@10 against a single index | Query goes to many shards with a small `k` per shard, then results are merged |

Queries unlike the indexed data (out-of-distribution) are a known hard case for graph indexes. The public NeurIPS 2023 big-ANN challenge added a separate track for them (text queries over image embeddings), and also filtered and streaming tracks, for exactly these reasons.

How to prove it: replay one hour of logged production queries, with their filters, against a copy of the data. Calculate exact-KNN results offline (Q789). Then break down recall by how narrow the filter is, query source and advert age. The 0.86 then splits into named causes.

**2. Production architectural fix**

1. **Fix the measuring first.** Run a continuous recall check: sample 0.1% of production queries (illustrative). Calculate their exact top k overnight, with the same filters. Publish recall@k daily for each group.
2. **Design the benchmark (test) to match production:**
   - **Data:** your embeddings at your dimensions and compression. Use the full 500 million, or a series of tests at 10, 50, 100 and 500 million, because recall at fixed settings falls as the data grows.
   - **Queries:** replayed logs from several weeks, including traffic from new campaigns, with the real spread of filter widths.
   - **Correct results:** exact KNN over full precision with filters applied, as in Q789.
   - **Load:** a load generator that sends at a fixed rate without waiting for replies, at 4,000 queries a second plus 50% extra. Run it for hours, with inserts and deletes at the real production rate.
   - **Conditions:** set the latency SLO and the hardware limit first. Then report the recall each engine reaches **at that SLO**. Report it over time, not only at minute one.
   - **Faults:** cold start, losing a node and moving shards, because DiskANN and IVF behave very differently with an empty cache.
3. **Tune from the breakdown.**
   - **Filtered recall:** use the engine's own filtered search, or partition by advertiser.
   - **Constant changes:** schedule compaction (cleanup) or rebuilds.
   - **Compression:** raise oversampling with rescoring.
   - **Many shards:** increase the `k` per shard before merging.
4. **Make it a required check.** No engine version, setting or compression change is released without running this test again.

```yaml
# benchmark runbook (illustrative)
corpus: prod-snapshot-2026-12-01   # 500M, int8 + rescoring
queries: replay/2026-11-*          # with filters, 7% fresh campaigns
truth: exact-knn, full precision, filters applied, k=100
load: {qps: 6000, mode: open-loop, duration: 6h}
churn: {upserts_per_s: 900, deletes_per_s: 400}
slo: {p99_ms: 40}
report: [recall@10 by selectivity, recall@100, p50/p99 over time]
```

**3. Key trade-offs**

- **Testing at production size is expensive.** Hardware, time and a privacy review of replayed queries add up. Testing smaller sizes and estimating is cheaper, but the estimate can miss sudden drops when data no longer fits in memory.
- **Testing at the SLO** may show that no engine reaches 0.95 within the limit. Then you need more hardware, smarter filtering or a reranker that works with lower recall.
- **Different engines win different cases.** HNSW is strong on latency without filters, IVF builds and rebuilds faster, and DiskANN uses less memory. Weigh the cases by real traffic, not by the headline recall.

#### Follow-up question and quick answer

> **Follow-up:** The business says 0.86 recall is fine because income did not fall. Do you still fix it?
>
> **Quick answer:** First find which group loses recall. If the misses are new adverts or small advertisers, total revenue hides an unfair delivery problem that will later make advertisers leave. Set a recall SLO for each group and fix the groups that miss it, not the overall average.

> 🔗 **Go deeper:** [Q667. Five-minute load test that measured burst capacity](#sa-m14/h-q667-five-minute-load-test-that-measured-burst-capacity) · [Index internals: four ways to find the nearest point](#rag-embeddings-indexes/h-index-internals-four-ways-to-find-the-nearest-point)

### Q791. Floating latest tag on an embedding model

> **Scenario.** An energy company runs an open-source embedding model on AKS with a floating `latest` image tag. After a node pool upgrade pulls a newer model, new vectors no longer sit near old ones and duplicate detection silently stops matching. How do you fix the version, fingerprint it and watch for drift at loading?

> **The idea:** A "latest" tag can change the model without warning. Pin an exact version and check that new vectors match old ones.

#### Architectural answer

**1. Root cause / core challenge**

The "model" was whatever `latest` pointed to when a pod started.

- A node-pool upgrade replaces nodes (machines), and new nodes have no saved copy of the image. So every pod downloaded `latest` again and got a newer build.
- Many model servers also download weights at start-up from a model hub branch, not from a fixed commit. So even a fixed image can serve new weights.
- A new revision (weights, and maybe tokeniser, pooling or normalisation) puts vectors in a **different space**. Old and new vectors of the *same* text no longer have a cosine near 1. So the near-duplicate threshold stops matching. There is no error, because the dimensions still match.

**How to prove it:**

- Compare `kubectl get pods -o jsonpath='{..imageID}'` with the digest (exact image fingerprint) recorded before the upgrade, or check the registry's download logs.
- Embed 200 stored texts again with the current pod and calculate cosine against their stored vectors. The same model gives about 0.999 or more (illustrative). Here the values are far below that, and the fall starts exactly at the upgrade.
- The near-duplicate match rate drops in one step at that time, not slowly.

**2. Production architectural fix**

1. **Limit the harm.**
   - Pause near-duplicate writes.
   - Deploy the previous image again **by digest**, if your registry still has it.
   - Every vector written since the upgrade came from the wrong model. Find them by loading time and pod, then embed them again.
2. **Fix the version of everything that affects a vector.**
   - Import the image into your own Azure Container Registry, and deploy it as `image@sha256:...`, never by tag.
   - Put the weights inside the image, or load them from Blob Storage and check them against a list of SHA-256 hashes. If your server downloads from a hub, pass a commit id. Text Embeddings Inference, for example, accepts `--revision` with "a specific commit id".
   - Refuse to start if the hashes do not match.
3. **Give every vector a fingerprint.**
   - Hash the full specification: model id, revision, image digest, weights hash, dtype (number type), pooling, normalisation and dimensions.
   - Store that fingerprint with every vector as a filterable field, and in the chunk register.
   - Loading rejects any vector whose fingerprint differs from the one the index was built for. Queries embed with the same fingerprint, or fail with a clear error.
4. **Check a golden set at deploy and at loading.**
   - Keep a few hundred fixed texts with reference vectors.
   - The readiness probe (the check before a pod gets traffic) embeds them again. The pod stays NotReady if any cosine is below the limit.
   - Each load batch includes one test text, so a change is caught even if a pod changes during the day.
   - Alert on the near-duplicate match rate as a business number.
5. **Block floating tags when deploying.**
   - Turn on Deployment Safeguards, which includes the built-in policy "Kubernetes cluster container images should not include latest image tag". Note that it rejects only `latest` or an empty tag.
   - Add "Kubernetes cluster containers should only use allowed images", with a regex (text pattern) that requires your registry and an `@sha256:` digest.
   - Gatekeeper (the policy checker) lets requests through if it fails, so repeat the check in CI.
6. **Upgrade only on purpose.** A new model is a new fingerprint. It builds a new index and switches blue-green, as in [Q792](#sa-m16/h-q792-blue-green-rebuild-of-a-400-gb-search-index). It never arrives with a node upgrade.

```python
# shape only - adapt to your serving stack
import hashlib, json, numpy as np

SPEC = {"model": "org/embed-model", "revision": "<commit-sha>",
        "image": "myacr.azurecr.io/embed@sha256:<digest>",
        "weights_sha256": "<manifest-hash>", "dtype": "float16",
        "pooling": "mean", "normalised": True, "dims": 1024}
FINGERPRINT = hashlib.sha256(
    json.dumps(SPEC, sort_keys=True).encode()).hexdigest()[:16]

def canary_ok(embed, golden, min_cos=0.999):   # illustrative threshold
    new = np.asarray(embed([g["text"] for g in golden]))
    ref = np.asarray([g["vector"] for g in golden])
    cos = (new * ref).sum(1) / (
        np.linalg.norm(new, axis=1) * np.linalg.norm(ref, axis=1))
    return bool(cos.min() >= min_cos), float(cos.min())
```

**3. Key trade-offs**

- **Weights inside the image** make images large and downloads to new nodes slow. But start-up never depends on a public hub.
- **A strict test limit** can raise false alarms when a GPU driver or dtype changes results very slightly. Set it for each type of hardware, and treat a failure as "investigate", not "page someone".
- **A fingerprint per vector** costs a few bytes. With it, you can find a hidden mix of spaces with one query.
- **Fixing the digest makes patching your job.** Security fixes (CVEs) in the base image need a planned rebuild with a new fingerprint test. A silent tag change is not enough.

#### Follow-up question and quick answer

> **Follow-up:** Security wants weekly base-image patches. Doesn't every rebuild risk a new vector space?
>
> **Quick answer:** Only if the weights or the model code change. The pipeline rebuilds and runs the golden set. If every cosine passes the limit, it records only the new image digest. If any fails, treat the patch as a model upgrade and use blue-green.

> 🔗 **Go deeper:** [Q303. Letting GPT-4o auto-upgrade to gpt-5.1](#sa-m07/h-q303-letting-gpt-4o-auto-upgrade-to-gpt-5-1) · [Versioning: knowing what produced every document](#de-vector-pipelines/h-versioning-knowing-what-produced-every-document) · [Signing and verifying images](#sec-devsecops/h-signing-and-verifying-images)

### Q792. Blue-green rebuild of a 400 GB search index

> **Scenario.** A global job site serves 2,000 queries a second from a 400 GB index. It must change its Azure AI Search vector profile, compression and field types. Most of these changes need a rebuild. How do you run blue-green re-indexing, size the temporary double capacity and switch without old or missing results?

> **The idea:** **Blue-green** means building a second index and switching when it's ready. Plan double capacity and catch up new changes.

#### Architectural answer

**1. Root cause / core challenge**

Learn is clear about what you can change in place on a vector index. You can add new fields, and new vector settings "assigned to new fields but not existing fields that are already vectorized".

You can also switch `retrievable`. Changing a field's data type (for example `Collection(Edm.Single)` to `Collection(Edm.Half)`) needs a full rebuild. Moving a field to compression needs a **new profile on a new field**.

So this is a rebuild. Blue is the current index and green is the new one. Three traps make it risky at this size:

- **Capacity.** For a while, blue and green must both fit inside the service's storage and its **vector index quota**. Both are per partition, and both are hard limits.
- **Competition.** Indexing runs on the same replicas that serve 2,000 queries a second. The service shares work between the two, so the indexing load raises p95.
- **The source.** If any vector field is `stored: false`, the index cannot give its vectors back. Learn's backup samples cannot rebuild from it. Green must be filled from the main source: the data lake, the chunk register or a new embedding run.

Two more traps:

- Writes and deletes that arrive during the backfill (copying) are lost unless something replays them.
- An indexer (Azure's loading job) cannot write to an alias.

**2. Production architectural fix**

1. **Measure green before you build it.** Load a 1% sample into a test index with the new schema. Read `storageSize` and `vectorIndexSize`, then scale them up (illustrative: green at 260 GB because `Edm.Half` plus int8 make the vectors smaller).
2. **Size the overlap.** You need blue plus green plus spare room. Check storage (partitions × the per-partition GB for your tier and creation date). Also check vector quota (for example, 150 GB per S2 partition on services created after May 2024).
   - Add **partitions** for a while if either total is too small.
   - Add **replicas** if a load test shows that indexing pushes p95 past the limit.
   - You may need a different tier, or the competition may be unacceptable. Then build green on a **second service** and switch in the app's settings, because aliases work only inside one service.
3. **Capture changes from time T0.** Record the position in the change feed. Then start a **dual writer** (writes to both) that applies every upsert and delete to both indexes. Put a source `docVersion` field in each document.
4. **Fill green** from a snapshot taken at T0, using push batches of up to 1,000 documents. Read the status of every document (a 207 response means some failed), and retry 503s with increasing waits. Indexers must name `jobs-v8` itself.
5. **Check** before any traffic moves:
   - document counts per country and per category;
   - a sample of 10,000 keys whose `docVersion` matches the source;
   - recall and NDCG on golden queries;
   - copy 1–5% of production queries to green, and compare top-10 overlap and latency.
6. **Switch with the alias.** Aliases are GA in `2026-10-01`, and the app already queries `jobs`.
   - Point the alias at green, then wait at least 10 seconds for the change to spread.
   - Keep writing to blue for the rollback period (with the erasure rules in [Q793](#sa-m16/h-q793-rollback-index-restored-an-erased-customer)).
   - After that period, delete blue. The alias must already point at green, or the delete fails with a 400.
   - Then remove the extra capacity.

```json
PUT /aliases/jobs?api-version=2026-10-01
{ "name": "jobs", "indexes": ["jobs-v8"] }
```

```mermaid
flowchart LR
  SRC["Source of truth<br/>jobs and vectors"] --> CF["Change feed<br/>from watermark T0"]
  CF --> W["Dual writer<br/>upserts and deletes"]
  W --> B["jobs-v7 blue"]
  W --> G["jobs-v8 green"]
  SRC --> BF["Backfill from<br/>snapshot T0"]
  BF --> G
  G --> V{"Counts, versions,<br/>golden queries pass?"}
  V -->|"yes"| AL["Alias jobs to v8"]
  V -->|"no"| FX["Fix and re-run"]
  API["Search API"] --> AL
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Same service plus partitions | One endpoint, switch by alias | Indexing competes with queries |
| Second service | Full separation, tier change possible | Double units during overlap, switch in the app |
| Add a new vector field in place | No full rebuild | Old field stays until a rebuild and keeps using quota |
| Long dual-write period | Instant rollback | Two write paths to run and check |

#### Follow-up question and quick answer

> **Follow-up:** The backfill takes four days. How do you know green missed nothing that changed during them?
>
> **Quick answer:** Compare after you replay the change feed. Compare the lists of keys, and `docVersion` for each key, between the source and green, counting every partition. Deleted keys must be absent. Switch only when there are no differences, or the only ones are events newer than the replay position.

> 🔗 **Go deeper:** [Migrating products-v1 to products-v2 without downtime](#de-vector-pipelines/h-migrating-products-v1-to-products-v2-without-downtime) · [Reconciliation: trust, but count](#de-vector-pipelines/h-reconciliation-trust-but-count) · [Sizing Azure AI Search](#azure-semantic-search/h-sizing-azure-ai-search)

### Q793. Rollback index restored an erased customer

> **Scenario.** A B2B document software company keeps the old search index for 30 days after each blue-green rebuild, for rollback. After a bad release, rolling back briefly brought back documents of a customer who had left and whose data was deleted. How do you keep safe rollback and keep deletion promises?

> **The idea:** An old index kept for rollback still holds old data. Deletions must reach every copy, or be applied before rollback.

#### Architectural answer

**1. Root cause / core challenge**

Erasure was built as a **one-time action** ("delete from the live index and the source"). It must be a **permanent state** ("this tenant's data exists nowhere"). The rollback index was a full copy taken before the erasure, and the erasure job did not cover it.

Moving an alias back brought it into use in seconds, and nothing applied the later deletes to it.

There are two more details:

- **Deletes finish later:** a background process removes documents every few minutes.
- **There is no delete-by-filter:** you delete by key, so the job needs the tenant's list of keys.

**How to prove it:**

- Compare the time of the erasure ticket with the time the rollback index was created.
- Run a `$filter=tenantId eq '...'` count against every index on the service.
- Check application logs to find which users received those documents. Search's own logs do not record who the users are.

**2. Production architectural fix**

1. **Limit the harm and assess.**
   - Use a filter to read out the tenant's keys page by page. Then delete those documents from the now-live index by key.
   - Clean every other copy: older rollback indexes, JSON backups, semantic and answer caches, debug sessions and knowledge stores.
   - Give the DPO the facts: what was visible, for how long and to whom. They decide whether this is a personal data breach under Article 33, with its 72-hour time limit.
2. **Keep an erasure ledger.** This is a table of erasure events that you only add to. It holds a sequence number, the tenant, document keys or hashes, a time and the scope. It holds no document content.
3. **Give every index a watermark** (a progress mark). Each index records the last ledger sequence number it has applied, in a control table.
4. **Check before serving.** Only the pipeline's identity may change aliases (Search Service Contributor; nobody else has it). Before any alias switch, forward or back, the pipeline:
   - replays ledger entries newer than the index's watermark;
   - waits for the background delete to finish;
   - runs test queries for every erased tenant and requires zero results.
5. **Apply deletes to the rollback index too.** The dual writer from the blue-green rebuild (see [Q792](#sa-m16/h-q792-blue-green-rebuild-of-a-400-gb-search-index)) applies every delete to the old index. It does this for as long as the old index is kept. Then the check is a safety net, not the only protection.
6. **Keep copies for less time, and write it down.** Keep rollback copies only as long as releases really need them (illustrative: 7 days, not 30). Write that limit into the retention rules and the customer DPA.
7. **Use crypto-shredding where it fits.** Large tenants can have their own index with their own customer-managed key. Turning the key off makes that whole index unusable. Note the limits:
   - Keys can be cached for up to 60 minutes.
   - Key Vault purge protection, which CMK requires, keeps a deleted key recoverable until its keeping period ends.
   - In shared indexes, you could encrypt the readable text with a key per tenant. The engine still sees searchable words and vectors in plain form. So you still need to delete.
8. **Test it.** A pipeline test adds a made-up tenant, erases it, rolls back and checks for zero results.

```mermaid
sequenceDiagram
  participant P as Release pipeline
  participant G as Serve gate
  participant L as Erasure ledger
  participant R as Rollback index v12
  participant A as Alias docs
  P->>G: request rollback to v12
  G->>R: read applied watermark 880
  G->>L: entries after 880
  L-->>G: tenant t-4471, 310 keys
  G->>R: delete by key, set watermark 912
  G->>R: probe queries for erased tenants
  R-->>G: zero hits
  G->>A: point alias to v12
```

**Points to explain to the DPO** (they decide. You give the facts):

- **Article 17:** erasure must happen "without undue delay".
- **Article 28(3)(g):** as processor (the company handling data for the customer), the SaaS deletes all personal data and "existing copies" when the service ends. The exception is data the law requires it to keep.
- **Backups:** some data protection authorities accept backups that are locked away from use until they are overwritten. A copy that can be put into production in seconds is not locked away from use.

**3. Key trade-offs**

- **The check before serving adds minutes to an urgent rollback.** A slower rollback is better than one that silently breaks erasure.
- **Applying deletes to both** keeps the old index correct, but there is a second write path to monitor.
- **Keeping copies for less time** reduces risk but shortens the time you can roll back. Combine it with canary releases (to a small group first).
- **One index per tenant for crypto-shredding** hits index-count limits (for example, 200 indexes on S2). Use it only for the largest or most regulated tenants.

#### Follow-up question and quick answer

> **Follow-up:** Is the erasure ledger itself a store of personal data that you must erase?
>
> **Quick answer:** Store only tenant ids, meaningless keys or hashes, and times, never content. Keep each entry as long as the oldest copy that might need it, then remove it.

> 🔗 **Go deeper:** [Q333. Withdrawn guidance still quoted after deletion](#sa-m07/h-q333-withdrawn-guidance-still-quoted-after-deletion) · [Tombstones: making absence explicit](#de-vector-pipelines/h-tombstones-making-absence-explicit) · [Forgetting: GDPR by design](#rag-memory-security/h-forgetting-gdpr-by-design)

## Choosing and operating the engine (Q794–Q800)

These cases compare search engines and show the work of running them: deployment, limits, keys and switching over.

### Q794. Engine choice for EU rail passenger search

> **Scenario.** A new EU rail passenger help search needs 60 million vectors, hybrid ranking, rich filters, EU data location and a platform team of four. Compare Azure AI Search, your own Qdrant on AKS, Pinecone, and pgvector or Azure SQL vector search on existing databases. Which do you choose, and what would change your mind?

> **The idea:** The strictest limit often isn't speed but your team. Choose what a small team can secure and run.

#### Architectural answer

**1. Root cause / core challenge**

This is a problem of limits, not a speed contest. The strictest limit is **four people**, who must patch, scale, back up, secure and tune whatever you choose.

First, size the data (illustrative: 1,024 dimensions):

- **float32:** 60 M × 1,024 × 4 bytes ≈ 246 GB of raw vectors, before the graph.
- **int8 scalar quantisation:** about 61 GB.
- **Binary:** about 8 GB, plus originals if you keep them for rescoring.

So compression is part of the choice from the first day.

**Hybrid** means BM25 with real language analysers, because passengers write in many EU languages. It is merged with vectors and ideally reranked. **Residency** (where data stays) covers both the index and the embedding calls.

**2. Production architectural fix**

| Criterion | Azure AI Search | Qdrant on AKS | Pinecone | pgvector / Azure SQL |
|---|---|---|---|---|
| Hybrid | BM25 with language analysers, RRF and the semantic ranker built in | Dense plus sparse or full-text prefetch, merged with RRF or DBSF | Dense plus sparse. You supply the sparse model | You write BM25 or full-text merging in SQL |
| Filters and tenants | OData filters, pre- or post-filter | Payload indexes, tenant-aware | Metadata filters, namespaces | Full SQL |
| 60 M vectors | Quantisation plus partitions. Vector quota per partition | Fits with quantisation and on-disk originals | Serverless | HNSW memory competes with the business transactions (OLTP) |
| EU residency | Stays in the chosen geography | Wherever you run AKS | Confirm the region list | Existing EU servers |
| Ops load for four | Lowest | Highest: stateful cluster, upgrades, snapshots | Low, but another vendor | Low, until it hurts the main database |

Notes on each option:

- **Azure AI Search** (branded "Foundry IQ (Azure AI Search)" on Learn). It stores and processes data inside the chosen geography. Keep personal data out of object names, which can appear in monitoring data outside the region.
- **Qdrant on AKS.** It is the most flexible engine. Hybrid queries arrived in v1.10. But you must manage memory sizing, optimiser behaviour, safe upgrades with PDBs (rules that limit how many pods stop at once) and backups.
- **Pinecone.** Before any data goes in, check the current region list for an Azure EU region. If there is none, an AWS or GCP EU region means an outside data processor on another cloud, plus network costs between clouds.
- **pgvector or Azure SQL.**
  - pgvector's HNSW indexes `vector` only up to 2,000 dimensions (`halfvec` up to 4,000).
  - Azure SQL vector indexes are GA in Azure SQL Database, but there is no built-in semantic ranker.
  - Adding 60 M vectors to a transaction database is how [Q795](#sa-m16/h-q795-pgvector-competing-with-payroll-at-month-end) happens.

**My choice: Azure AI Search** in an EU region, set up like this.

1. Use int8 scalar quantisation with `preserveOriginals` and rescoring. Plan two S2 partitions for spare room (vector quota 150 GB each on services created after May 2024), then check with a 1% sample.
2. Run at least three replicas, which the SLA needs for queries plus indexing.
3. Use a field and analyser for each language, hybrid with RRF, and the semantic ranker over the merged top 50.
4. Embed with an Azure OpenAI deployment that keeps processing in the EU (Data Zone EU or regional; see [Q309](#sa-m07/h-q309-eu-residency-across-global-data-zone-and-regional)).
5. Protect it with private endpoints, Entra RBAC instead of keys, and filters built on the server.
6. Keep an exit plan. Store vectors and their fingerprints in the data lake. Then moving to another engine needs only a re-index, not a re-embed.

**3. Key trade-offs**

- **A managed search service gives relevance features and fewer night-time alerts.** In return you have less control over merging. You also accept its limits: quotas per partition, about 10 seconds for an alias change to spread, and HNSW `m` only from 4 to 10.
- **What would change my mind:**
  - **Qdrant** if the team grows to include people who run stateful systems. Also if you need trained sparse models, your own merging rules or much larger scale, where running it yourself costs less.
  - **pgvector or Azure SQL** if the data were a few million rows that must join with bookings in the same transaction.
  - **Pinecone** if it offers a confirmed Azure EU region and the buying team accepts another processor.
  - **Think again** if the semantic ranker or the needed language analysers are not available in the chosen region.

#### Follow-up question and quick answer

> **Follow-up:** Finance asks why not just put it in the PostgreSQL database you already pay for?
>
> **Quick answer:** At 60 million vectors, the HNSW index competes with the booking work for memory and disk reads. And you would still have to build BM25 merging and reranking yourself. The database licence is already paid, but the engineers' time is not.

> 🔗 **Go deeper:** [The big comparison](#azure-semantic-search/h-the-big-comparison) · [Choosing where vectors live](#rag-embeddings-indexes/h-choosing-where-vectors-live) · [Where the vectors live](#de-vector-pipelines/h-where-the-vectors-live)

### Q795. pgvector competing with payroll at month-end

> **Scenario.** A payroll company adds pgvector search with 20 million vectors to the same flexible server that runs payroll. During month end runs, vector queries fill memory and disk, and payroll batch times double. How do you separate the workloads, and when is a separate vector store right?

> **The idea:** Vector search and business batches want the same memory and disk in opposite ways. Heavy workloads may need separate homes.

#### Architectural answer

**1. Root cause / core challenge**

Two workloads share one database cache, one operating system cache and one IOPS limit, and they read data in opposite ways.

**The size of the vector data (illustrative, at 1,536 dimensions):**

- The vectors alone are about 20 M × 1,536 × 4 bytes ≈ 123 GB.
- An HNSW index holds its own copy of the vectors plus the graph. So the data in regular use is well over 200 GB.

**What goes wrong:**

- **Cache churn** (constant replacing). The HNSW search reads graph pages at random. With more data than RAM, every similarity query pushes payroll's busy pages out of memory.
- **A shared disk limit.** The month-end job then reads those pages back from disk, and both workloads hit the same IOPS limit.
- **More pressure.** A higher `hnsw.ef_search` reads more pages, and parallel workers multiply the effect.

**How to prove it:**

- `pg_stat_statements`: the vector queries are top for `shared_blks_read`.
- `pg_buffercache`: the HNSW index holds most of `shared_buffers` during the run.
- Wait events show `IO:DataFileRead`.
- In Azure Monitor, disk IOPS used is near 100% exactly when similarity traffic is highest.

```sql
-- shape only - check that pg_buffercache is allowed on your server
SELECT c.relname, count(*) * 8 / 1024 AS mb_cached
FROM pg_buffercache b
JOIN pg_class c ON b.relfilenode = pg_relation_filenode(c.oid)
GROUP BY c.relname ORDER BY mb_cached DESC LIMIT 10;

-- immediate guardrails for the search role
ALTER ROLE vector_reader CONNECTION LIMIT 20;
ALTER ROLE vector_reader SET statement_timeout = '2s';
ALTER ROLE vector_reader SET hnsw.ef_search = 40;
```

**2. Production architectural fix**

1. **Protect payroll this month.**
   - Limit the search role's connections, with the role limit and a small PgBouncer pool (connection sharing tool).
   - Set a statement timeout and the default `ef_search` (40).
   - During payroll periods, a feature flag makes similarity search simpler (smaller `k`, or a saved result) so it does not compete.
2. **Move reads to a read replica (a copy).**
   - Azure allows up to five asynchronous replicas, only on General Purpose or Memory Optimized compute.
   - The replica has its own cache and IOPS, so similarity traffic stops pushing payroll pages out.
   - Connect through the reader virtual endpoint.
   - **The limits:**
     - The replica's compute must be the same size as the primary's or larger, which costs money.
     - Index maintenance and any HNSW build or backfill still run on the primary and copy over through WAL.
     - Long queries can be cancelled while changes are applied. `hot_standby_feedback` prevents that, but causes bloat (wasted space) on the primary.
3. **Separate the data permanently.**
   - Move the embedding table (id, tenant, vector) to its own flexible server. Feed it by logical replication (copying row changes) of that one table, or by an outbox.
   - Drop the vector index from the payroll server.
   - Then size the vector server for vectors:
     - Memory Optimized compute.
     - `halfvec`, which halves storage. HNSW supports it up to 4,000 dimensions.
     - Or `pg_diskann` (0.6.x on Azure, next to pgvector 0.8.7 in the extension list). Its product quantisation, still marked preview, uses less memory.
4. **Keep it safe.**
   - Include month-end in the capacity plan.
   - Alert on cache hit ratio and IOPS used.
   - Any new workload on the payroll server must pass a load test at month-end volumes.

**When a separate vector store is right:**

- **Stay on PostgreSQL** while vectors must join with normal rows and row-level security in one transaction, and the data fits in one server's memory budget.
- **Move to Azure AI Search or similar** when you need BM25 hybrid ranking with language analysers or a semantic ranker. Also for hundreds of millions of vectors, or scaling separate from the transaction database.

**3. Key trade-offs**

| Option | Isolation | Cost and risk |
|---|---|---|
| Limit it on the primary | Partial | Cheap, but search is weaker at month-end |
| Read replica | Reads only | A full copy at the same or larger compute. Writes still go to the primary |
| Separate vector server | Full | A sync pipeline, and the two may differ for a short time |
| Dedicated search service | Full, plus hybrid features | A new service, and permissions to copy |

#### Follow-up question and quick answer

> **Follow-up:** The product team says new payslip documents must be searchable within a second. Does the separate server break that?
>
> **Quick answer:** Logical replication delay is usually short but not guaranteed. Measure it at month-end. Show "indexing" on screen until that document version reaches the vector server. Do not put the index back next to payroll.

> 🔗 **Go deeper:** [Q636. HA standby versus one replica for everything](#sa-m13/h-q636-ha-standby-versus-one-replica-for-everything) · [Q611. Hot standby feedback bloats the primary](#sa-m13/h-q611-hot-standby-feedback-bloats-the-primary) · [Azure Database for PostgreSQL](#azure-semantic-search/h-azure-database-for-postgresql)

### Q796. Fresh Pinecone writes missing from search

> **Scenario.** A legal software service on Pinecone lets users upload a document and ask about it at once. For a few seconds or longer, searches miss the new file, and users think the upload failed. Why are new writes not searchable at once? How do you design the product and pipeline around this?

> **The idea:** Some stores make new writes visible only after a delay. Tell the user, or cover the gap in your design.

#### Architectural answer

**1. Root cause / core challenge**

There are two delays, and the product assumes both are zero.

- **Pinecone is eventually consistent** (changes show up after a short delay). The docs say there can be "a slight delay" before new or changed data is visible to queries, and they give no maximum. On serverless, a write goes to a request log with a **log sequence number (LSN)**. Pinecone returns `200 OK` once it is safely stored. An index builder then moves it into a memtable (a table in memory), which every query checks. "Confirmed" means safely stored, not searchable.
- **The app's own pipeline is usually the bigger delay.** Upload to Blob, queue, parse or OCR (read text from scans), chunk, embed, then upsert. The screen says "uploaded" when the file arrives, often seconds before the first upsert is even sent.

How to prove it:

- Record for each document `uploaded_at`, `parsed_at`, `embedded_at` and `upsert_acked_at`, plus the time a test query first returns it.
- Then compare the write's `x-pinecone-request-lsn` with the `x-pinecone-max-indexed-lsn` on later query responses. This shows how much of the delay is yours and how much is Pinecone's.
- These headers exist only for serverless indexes through the Database API.
- Do not use `describe_index_stats` to check readiness. The docs warn that record counts do not show updates, or inserts that are balanced out by deletes.

**2. Production architectural fix**

1. **Show the processing state.** Give each document a state: `uploaded`, `processing`, `searchable`, `failed`. The screen shows "Preparing your document" with progress. A silent miss looks like a failed upload. A visible state looks like work in progress.
2. **Read your own writes in the app, not in the index.** The service that chunked and embedded the document already holds its chunks and vectors. Cache them by document ID for a short time (Azure Managed Redis, or the job's output in Blob). Then:
   - for questions about the new document only, rank its few hundred chunks in the app's memory, or put a short document straight into the prompt;
   - for questions across all documents, merge those chunks with Pinecone results and remove duplicates by chunk ID.
   Apply the same tenant and matter (case) checks to this path as to the index path.
3. **Track readiness by LSN, not by waiting a fixed time.** Record the highest request LSN from the document's upsert batches. A watcher sends a cheap test query to the tenant's namespace. It marks the document `searchable` once max-indexed LSN ≥ that LSN. Then it removes the cache entry. If the LSN has not caught up after a time limit, keep the cache path and raise an alert.
4. **Separate user work and bulk work.** Use one queue for user uploads and another for migrations and backfills. Bulk work must not delay the document a user is waiting for. Use one namespace per customer, as Pinecone suggests for multitenancy.
5. **Guardrails.** Set an SLO on time-to-searchable, measured from upload until the LSN catches up. Add a test document every few minutes, and alert on queue age.

```python
# shape only - check the current docs for header names and SDK access
r = http.post(f"{host}/vectors/upsert", json=batch, headers=auth)
write_lsn = int(r.headers["x-pinecone-request-lsn"])
q = http.post(f"{host}/query", headers=auth, json={
    "namespace": tenant, "vector": probe, "topK": 1,
    "filter": {"doc_id": {"$eq": doc_id}}})
if int(q.headers["x-pinecone-max-indexed-lsn"]) >= write_lsn:
    mark_searchable(doc_id)
```

```mermaid
sequenceDiagram
  participant U as User
  participant App as App API
  participant W as Ingest worker
  participant P as Pinecone
  U->>App: upload contract
  App-->>U: state processing
  W->>P: upsert chunks
  P-->>W: 200 OK with request LSN
  W->>App: cache chunks by doc ID
  U->>App: question about new doc
  App-->>U: answer from cached chunks
  W->>P: probe query
  P-->>W: max indexed LSN caught up
  W->>App: state searchable, evict cache
```

**3. Key trade-offs**

- **Cache path.** Users get answers from the first second. The cost is a second search path that must enforce the same access rules.
- **LSN tracking.** It is exact, but works only with serverless and the Database API. So the logic changes if you move tier or vendor.
- **Honest screen against feeling of speed.** A visible processing state looks a little less smooth but removes the support tickets.
- **When to choose differently:** if users can accept results a few seconds old everywhere, the status display alone may be enough.

#### Follow-up question and quick answer

> **Follow-up:** A user deletes a legally protected document by mistake. Can it still appear in answers for a while?
>
> **Quick answer:** Yes. Deletes are also eventually consistent. Pinecone says even a caught-up LSN does not guarantee the records are unchanged. Before results reach the model, check them against your main records. Drop any chunk whose document is marked deleted or whose matter access has changed.

> 🔗 **Go deeper:** [Freshness SLAs: promise per attribute, measure end to end](#de-vector-pipelines/h-freshness-slas-promise-per-attribute-measure-end-to-end) · [The ingestion pipeline: event-driven, idempotent, replayable](#rag-ingestion/h-the-ingestion-pipeline-event-driven-idempotent-replayable) · [Q335. Matter revocation lags behind indexed ACLs](#sa-m07/h-q335-matter-revocation-lags-behind-indexed-acls)

### Q797. DacPac publish drops the DiskANN index

> **Scenario.** A buying platform's nightly DacPac database deployment to Azure SQL Database removes its DiskANN vector index. Supplier matching queries then silently scan everything, taking 9 s, not 80 ms. Why did the pipeline lose the index, and how do you manage vector indexes outside the database project tools?

> **The idea:** A deployment tool that makes the database match its model can remove what the model can't describe. Manage that index separately.

#### Architectural answer

**1. Root cause / core challenge**

A DacPac (database deployment package) publishes the wanted final state, and that state cannot include the vector index.

- **Learn says clearly that "vector indexes can't be deployed with DacPac".** It also notes a risk with fewer than 100 non-`NULL` vectors. A schema-only DACPAC deployment can then succeed **without creating** the index. DacFx (the deployment engine) will not add it later.
- **SqlPackage removes what the model does not contain.** `DropIndexesNotInSource` defaults to **True**. To the publish engine, an index that exists only in the target is an unwanted difference, so it drops it. `AllowTableRecreation` also defaults to True. So a column change that rebuilds the table loses any object that is not in the model.
- **The failure is silent on purpose.** When `VECTOR_SEARCH` finds no matching ANN index, it shows a warning and runs an exact kNN scan (compares every row). Results stay correct, so there is no error. Latency goes from 80 ms to 9 s.

How to prove it:

- Produce the deploy report (`/DeployReportPath`) or script (`/DeployScriptPath`) for last night's build and look for the `DROP INDEX`.
- After the deploy, `sys.vector_indexes` has no row for the table.
- Query Store shows a plan change for the matching query, starting at the deployment time.

**2. Production architectural fix**

1. **Restore it now.**
   - Create the index again with `CREATE VECTOR INDEX` once the table holds at least 100 non-`NULL` vectors.
   - New indexes use the latest version, which supports all inserts, updates and deletes (DML), so the table stays writable.
   - Queries keep using kNN until the build finishes, so run it at a quiet time.
2. **Stop the publish from dropping it.**
   - Simplest: set `/p:DropIndexesNotInSource=False`. The cost is that unwanted ordinary indexes are no longer cleaned up either.
   - More precise: a deployment contributor (`AdditionalDeploymentContributors`), a plug-in that removes drops of the vector index from the plan.
   - Keep `VerifyDeployment` on. Plan checking warns about losing objects that exist only in the target, such as indexes, when a change would force that.
3. **Manage the index in a step after the publish.** Run a script that is safe to repeat, as its own pipeline stage. Give it a timeout long enough for an index build. Do not hide it inside the DacPac's post-deploy script. The script creates the index if it is missing, checks that its version is 3, and fails the run if it still is not there.
4. **Test the behaviour, not the schema.** After deploy, run a test supplier match and check two things. The plan uses the vector index, and latency is within the limit. A green deployment that leaves a 9 s query has failed.
5. **Monitor between deploys.** Alert on a missing `sys.vector_indexes` row. Also alert on `sys.dm_db_vector_indexes` where `last_background_task_succeeded = 0` or `graph_catchup_pending_percent` stays high.

```sql
-- post-publish stage, shape only - check the current docs
DECLARE @has bit = CASE WHEN EXISTS (
  SELECT 1 FROM sys.vector_indexes v
  JOIN sys.indexes i ON i.object_id = v.object_id AND i.index_id = v.index_id
  WHERE v.object_id = OBJECT_ID(N'dbo.SupplierEmbedding')
    AND i.name = N'vix_supplier') THEN 1 ELSE 0 END;
IF @has = 0 AND (SELECT COUNT(*) FROM dbo.SupplierEmbedding
                 WHERE embedding IS NOT NULL) >= 100
  CREATE VECTOR INDEX vix_supplier ON dbo.SupplierEmbedding (embedding)
    WITH (METRIC = 'cosine', TYPE = 'DiskANN');
IF NOT EXISTS (SELECT 1 FROM sys.vector_indexes
               WHERE object_id = OBJECT_ID(N'dbo.SupplierEmbedding'))
  THROW 50001, 'Vector index missing after deploy', 1;
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| `DropIndexesNotInSource=False` | One flag. Nothing is lost | Unwanted ordinary indexes pile up |
| Deployment contributor | Precise | Your own code to maintain across DacFx upgrades |
| Separate index stage | Clear owner, long timeout | The schema is defined in two places |
| `FORCE_ANN_ONLY` hint | A missing index fails clearly | An outage instead of a slow answer |

Keep the kNN fallback so the system stays available, and make the alert loud.

#### Follow-up question and quick answer

> **Follow-up:** Test environments are rebuilt every night from a BACPAC export. Are they safe?
>
> **Quick answer:** From DacFx 170.5.96, a BACPAC (export of schema and data) includes vector indexes. It creates them after the data loads, if the table has at least 100 qualifying rows. With older DacFx, drop the indexes before export and create them again after import. In both cases, check `sys.vector_indexes` after every import.

> 🔗 **Go deeper:** [Q474. Vector search in Azure SQL or a search service](#sa-m10/h-q474-vector-search-in-azure-sql-or-a-search-service) · [Q569. Forced plan that silently stopped forcing](#sa-m12/h-q569-forced-plan-that-silently-stopped-forcing)

### Q798. Cutting 40 services over to the new vector index

> **Scenario.** A building supplies company moves its quote app on Azure SQL Database to the latest DiskANN vector index version. It wants full data changes and iterative filtering. Every query using the old `TOP_N` argument now fails, and the old index cannot be upgraded. How do you switch 40 services without a search outage?

> **The idea:** When a new index version changes the query syntax, old and new need to run side by side while callers move.

#### Architectural answer

**1. Root cause / core challenge**

The index version and the query syntax are tied together, and you cannot change the version in place.

- **No upgrade in place.** Learn says indexes built with the earlier structure must be dropped and created again. New indexes automatically get version 3. Dropping the old one "immediately disables approximate vector search" until the new one is built.
- **Version 3 rejects `TOP_N`.** It returns Msg 42274 ("does not support explicit TOP_N parameter"). Queries must use `SELECT TOP (N) WITH APPROXIMATE ... ORDER BY distance`. Learn shows `TOP_N` as the syntax for earlier indexes. So treat the two forms as **not interchangeable**. Switching everything at once breaks every service that has not been redeployed.
- **The behaviour changes too.** Old indexes post-filter (filter after search): services asked for a very large `TOP_N` and filtered afterwards. Version 3 filters *during* the search and continues until it has N matching rows. So the same request returns a different, usually better, set of results.
- **New syntax rules:**
  - `ORDER BY` must be on distance only, ascending.
  - `CROSS APPLY` and `GROUP BY` need a subquery.
  - `VECTOR_SEARCH` cannot be used inside a view.
  - If you leave out `WITH APPROXIMATE`, `TOP ... ORDER BY distance` silently becomes an exact kNN scan.

How to measure the size of the work:

- Search Query Store (`sys.query_store_query_text`) and the code for `TOP_N`.
- Read the index version from `JSON_VALUE(build_parameters, '$.Version')` in `sys.vector_indexes`.

**2. Production architectural fix**

1. **Make a list.** Group the 40 services by query pattern: plain top-k, filtered, joined, aggregated, `CROSS APPLY`.
2. **Add a middle layer first, with no change in behaviour.** A stored procedure such as `search.SimilarProducts` takes the query vector, k and the filters. Each service moves to it behind its own feature flag, while the procedure still uses `TOP_N` on the old index. Then remove the services' `SELECT` permission on the embedding tables and give `EXECUTE` only. Then nobody can call `VECTOR_SEARCH` directly again.
3. **Build a second (shadow) table.**
   - Copy the embeddings in batches into `dbo.ProductEmbedding_v3` and create the version 3 index there. It needs at least 100 non-`NULL` rows.
   - Make the catalogue writer write to both tables. The old table is read-only, or uses an out-of-date index under `ALLOW_STALE_VECTOR_INDEX`. So follow its existing load process there.
   - Watch `sys.dm_db_vector_indexes` until `graph_catchup_pending_percent` becomes stable.
4. **Compare in the background.** For a sample of calls, the procedure runs both versions and logs the overlap at k and latency. Agree with the business that filtering during the search is *meant* to change filtered results.
5. **Switch gradually.** Move service by service, or by percentage, through a flag table that the procedure reads. Going back is just a flag change, because the old table and index still exist.
6. **Remove the old path.** When every service has run on version 3 for a full quoting cycle, drop the old table. Forbid `TOP_N` in code review and alert on Msg 42274.

```sql
-- shape only - check the current docs
CREATE OR ALTER PROCEDURE search.SimilarProducts
  @qv VECTOR(1536), @k int, @category nvarchar(50), @useV3 bit
AS
IF @useV3 = 1
  SELECT TOP (@k) WITH APPROXIMATE t.product_id, r.distance
  FROM VECTOR_SEARCH(TABLE = dbo.ProductEmbedding_v3 AS t,
       COLUMN = embedding, SIMILAR_TO = @qv, METRIC = 'cosine') AS r
  WHERE t.category = @category
  ORDER BY r.distance;
ELSE
  SELECT TOP (@k) t.product_id, r.distance
  FROM VECTOR_SEARCH(TABLE = dbo.ProductEmbedding AS t,
       COLUMN = embedding, SIMILAR_TO = @qv, METRIC = 'cosine',
       TOP_N = 200) AS r
  WHERE t.category = @category
  ORDER BY r.distance;
```

**3. Key trade-offs**

- **Double storage during the overlap.** For example, 5 million rows × 1,536 dimensions × 4 bytes is about 31 GB of vectors before index overhead. Check the free storage on your tier.
- **All calls go through the procedure,** which affects latency and change. It is also the only reason 40 teams do not have to deploy on the same night.
- **Writing to both tables can drift apart.** Compare counts and hashes every night until the old table is removed.
- **When to choose differently:** with only a few callers and a quiet time, dropping and creating again, with kNN as fallback, is simpler. With 40 callers it is not.

#### Follow-up question and quick answer

> **Follow-up:** The old index still works. Why not leave it?
>
> **Quick answer:** Learn marks earlier index versions as deprecated and due to be removed. They also keep the table read-only, or out of date, and post-filtering returns short result lists. If you migrate now, you do it on your own schedule with a middle layer, not on the removal date.

> 🔗 **Go deeper:** [Q474. Vector search in Azure SQL or a search service](#sa-m10/h-q474-vector-search-in-azure-sql-or-a-search-service) · [Migrating products-v1 to products-v2 without downtime](#de-vector-pipelines/h-migrating-products-v1-to-products-v2-without-downtime)

### Q799. Re-dimensioning a Cosmos DB vector container

> **Scenario.** A vehicle data company stores driver event embeddings in Azure Cosmos DB for NoSQL and must move from 1,536 to 1,024 dimensions. The vector policy cannot be edited, and a new container cannot join the shared-capacity database used for everything else. What does the move involve, and how do you avoid losing writes?

> **The idea:** Some container settings are fixed once created. Changing them means a new container, a copy and a plan for new writes.

#### Architectural answer

**1. Root cause / core challenge**

- **The settings are fixed for each path.** A container's vector policy sets `path`, `dataType`, `dimensions` and `distanceFunction`. The indexing-policy page says vector policies and indexes are "immutable after creation". The main vector search page, updated November 2026, is less strict. It says you can **add or remove paths**, but you cannot change an existing path's settings. Learn does not agree with itself here, so test in a test account. In both cases, `/embedding` cannot become 1,024-dimensional in place.
- **The throughput limit is real.** Learn's current limitations say vector indexing and search "aren't supported on accounts with Shared Throughput". So the new container needs its own (dedicated) throughput:
  - either as a dedicated-throughput container in that database (first confirm that vector search works in that setup);
  - or in a new database.
- **Writes are lost during the copy, not at the switch.** A one-time export misses writes made while you copy. The change feed (log of changes) in **latest version mode** shows creates and updates but **not deletes**. So deleted events appear again in the new container. **All versions and deletes** mode captures deletes. But it needs continuous backup, starts only from "now" or a checkpoint, and is not supported on accounts that have ever merged partitions.
- **Embedding again takes the longest.** You need 1,024-dimension vectors from a model.
  - If today's vectors come from `text-embedding-3-small` or `text-embedding-3-large`, the `dimensions` parameter gives 1,024 directly.
  - Cutting the stored vectors and re-normalising them may come close. Check that against a re-embedded sample before you trust it.
  - Vectors from `text-embedding-ada-002` must be embedded again from the source text.

**2. Production architectural fix**

1. **Handle deletes first.** Change writers to soft delete (mark as `deleted: true` plus a per-item TTL, a time after which it is removed). Then deletes appear in the change feed as updates. If continuous backup is already on and partitions have never merged, all versions and deletes mode is the other option.
2. **Create the new container with its policy from the start.**
   - Name it `driverEvents_v2`, with dedicated autoscale throughput.
   - Use the same partition key, unless you have a reason to fix it now.
   - Set `/embedding1024` to `float32`, 1,024 dimensions, cosine, with a `diskANN` index.
   - Put the vector path in `excludedPaths` to keep insert RU low.
   - `diskANN` needs at least 1,000 vectors before it stops falling back to a full scan.
3. **Use one method for copying old data and new changes.** Run a change feed processor on the old container from the beginning. For each item it embeds again, then upserts by the same `id` and partition key, and skips anything with an older `_ts` (time stamp). Every write during the copy goes through the same path. So nothing depends on the app writing to both perfectly. Limit the speed by both embedding TPM and target RU. Learn warns that loading more than 5 million vectors in a short time can need extra index build time.
4. **Check.** Compare counts for each partition key, and score recall on both containers against your judged set.
5. **Switch in stages.**
   - Wait until the lag estimator shows nearly zero.
   - Move writers to the new container behind a flag, and let the processor finish the last events.
   - Move readers. Their query embeddings must come from the same model at 1,024 dimensions. Keep model and dimension together in one settings value.
   - For a rollback period, either writers keep writing to the old container too, or run a feed back from new to old.
6. **Remove** the old container after the rollback period.

```mermaid
flowchart LR
  APP["Telematics writers"] --> OLD["Old container<br/>1,536 dims"]
  OLD --> CFP["Change feed processor<br/>re-embed to 1,024"]
  CFP --> NEW["driverEvents_v2<br/>dedicated throughput"]
  CFP --> LEASE["Lease container"]
  APP -.->|"after cut-over"| NEW
  RD["Search API"] -.->|"flag flip"| NEW
```

**3. Key trade-offs**

- **Storage per vector falls by a third.** With `float32`, 1,536 × 4 = 6,144 bytes becomes 1,024 × 4 = 4,096 bytes. Recall may also fall, so measure it.
- **Dedicated throughput** is now a separate cost that you must size, not a share of a pool.
- **Soft deletes** mean readers must filter out `deleted` items until TTL removes them.
- **Change feed forwarding or writing to both.** Forwarding has a delay but one main source. Writing to both from the app is instant, but partial failures need checking and repair.

#### Follow-up question and quick answer

> **Follow-up:** Can you just add `/embedding1024` to the existing container and skip the migration?
>
> **Quick answer:** Only if your test confirms that you can "add a path", because Learn's pages disagree. Even then, you embed every item again through the same change feed and pay one write per document. Removing the old path later is another policy change to test.

> 🔗 **Go deeper:** [Q684. Four leases cap twenty change feed instances](#sa-m14/h-q684-four-leases-cap-twenty-change-feed-instances) · [8. Cosmos DB: a vector policy and a tenant-scoped query](#rag-embeddings-indexes/h-8-cosmos-db-a-vector-policy-and-a-tenant-scoped-query) · [Migrating products-v1 to products-v2 without downtime](#de-vector-pipelines/h-migrating-products-v1-to-products-v2-without-downtime)

### Q800. Leaked Qdrant key shared by 14 services

> **Scenario.** A delivery company's own Qdrant on AKS uses one fixed API key shared by 14 services. The key appears in a public copy of an internal code store. What can an attacker do with it? How do you move to limited tokens, network isolation and key renewal without a search outage?

> **The idea:** One shared admin key gives everyone full control. Use limited, short-lived access for each service and close the network.

#### Architectural answer

**1. Root cause / core challenge**

**What the key allows.** Qdrant's `api_key` is the **admin** key. Anyone who has it can:

- read every collection's points and payloads (shipment, customer or route data);
- upsert points, which puts false data (poisoning) into the RAG answers that depend on search;
- delete points or whole collections;
- change collection settings;
- take snapshots, which is a full copy of the data.

With `jwt_rbac` on (access control using signed tokens), the same key also **signs** JWTs. The docs say anyone who knows it can approve new tokens. So the leak also gives away a key that creates tokens.

**How far it reaches depends on the network.** The Kubernetes Service may be a `LoadBalancer` or be behind public ingress (entry point). Then anyone on the internet can use the key. It may instead be `ClusterIP` only (inside the cluster). Then an attacker first needs a way in, which the files in the fork may help with.

TLS (encryption in transit) is off by default. So inside the cluster the key also travels unencrypted.

**Why it was not rotated (replaced).** One key is shared by 14 services. So replacing it touches 14 deployments at once, and no request can be traced to one service.

How to find out what happened:

- commit and fork dates from Git history;
- ingress and NSG flow logs (network traffic logs) for unknown source IPs;
- unexpected snapshots, collections or point counts.

**2. Production architectural fix**

1. **Limit the harm within hours.**
   - Remove any public path first: remove public ingress, or set `loadBalancerSourceRanges`. That needs no key change.
   - Get the fork taken down, but assume the key has already been copied.
2. **Replace the key without an outage.** Qdrant 1.17 or later supports `alt_api_key`, a second key that "acts identically" to the first:
   - Add the new key as `alt_api_key`, one peer (node) at a time.
   - Move all 14 services to the new key.
   - Make it the `api_key` and remove the old one.
   - Keep both keys on every peer until the change is finished, and keep that time short.
   - On older versions, upgrade first or accept a planned restart of all nodes.
   - Removing the old key also makes any JWTs created with it invalid, because tokens are tied to the key that signed them.
3. **Investigate and repair.** Vectors are built from other data. If you suspect poisoning, rebuild the affected collections from the source systems and switch with an alias. Treat any snapshot taken while the key was exposed as a data breach for the data protection officer.
4. **Limit access.**
   - Turn on `jwt_rbac`.
   - A small token service keeps the admin key in Key Vault, and only that service sees it. It gives each service a short-lived JWT, with `access` set per collection. Many services only read, so they get `r` (read). Only data loading gets `rw` (read and write).
   - Add `value_exists` so you can cancel a token without replacing the key.
   - As a temporary step, `read_only_api_key` immediately reduces what most readers can do.
5. **Separate the network.**
   - Use a `ClusterIP` Service only, with a `NetworkPolicy` that blocks everything by default. It allows port 6333/6334 only from labelled client namespaces.
   - Turn on `enable_tls`, plus `cluster.p2p.enable_tls` between peers.
   - Use a private AKS API server.
6. **Deliver secrets properly.**
   - Use the Key Vault provider for the Secrets Store CSI driver (it mounts secrets as files) with workload identity. Turn on rotation (it checks every 2 minutes by default).
   - Clients must read the mounted file again. Environment variables do not update.
7. **Guardrails.**
   - Turn on secret scanning with push protection (it blocks commits that contain secrets).
   - Turn off public forking of internal repositories.
   - Replace keys on a schedule, so it is a normal task and not an emergency.

```yaml
# Qdrant config during rotation, shape only - check the current docs
service:
  api_key: "new-key-from-key-vault"   # signs JWTs from now on
  alt_api_key: "old-leaked-key"       # remove once clients have moved
  jwt_rbac: true
  enable_tls: true
# JWT payload for a read-only consumer:
# {"exp": 1765500000, "access": [{"collection": "shipments", "access": "r"}]}
```

**3. Key trade-offs**

- **Token service.** It is a new dependency. Cache tokens until shortly before `exp` (expiry time).
- **Short-lived JWTs** limit the damage. Each change of the signing key means all tokens are issued again, which is cheap once automated.
- **NetworkPolicy and TLS** need a CNI (network plug-in) that enforces policy, and certificate management. It is worth it for customer data.
- **When to choose differently:** a managed vector service with Entra RBAC, such as Azure AI Search, removes the shared secret completely, but you must migrate.

#### Follow-up question and quick answer

> **Follow-up:** Could the attacker have created long-lived JWTs before you replaced the key?
>
> **Quick answer:** Yes, if `jwt_rbac` was on. Those tokens stop working when the old key is removed from both `api_key` and `alt_api_key`, because Qdrant does not keep tokens valid across a key change. So the incident ends only when the key change is finished, not when it starts.

> 🔗 **Go deeper:** [Q307. Leaked resource key to Entra-only access](#sa-m07/h-q307-leaked-resource-key-to-entra-only-access) · [Q699. Leaked two-year SAS on 3,000 field devices](#sa-m14/h-q699-leaked-two-year-sas-on-3-000-field-devices) · [Identity is the perimeter](#sec-zero-trust/h-identity-is-the-perimeter)


> **Module 16 is complete.** The answers continue in [Module 17 answers · Data Engineering and Lakehouse Pipelines](#sa-m17).

## Summary

- Every speed or memory saving in a vector index can cost recall, so measure it against exact results.
- Hybrid ranking has candidate limits at each step, and a reranker can't recover what was cut.
- Enforce tenant separation in the design, not by trusting each query to filter.
- Treat vectors and old indexes as sensitive data that must be deleted properly.
- Plan model changes early: pin versions, keep source text and switch in stages.

## Next steps

- [Module 17 answers](#sa-m17)
- [Module 15 answers](#sa-m15)

## Sources

- [pgvector README](https://github.com/pgvector/pgvector)
- [pgvector CHANGELOG (1.0.0, 2026-12-08)](https://github.com/pgvector/pgvector/blob/master/CHANGELOG.md)
- [Optimize performance when using pgvector, Azure Database for PostgreSQL](https://learn.microsoft.com/en-us/azure/postgresql/extensions/how-to-optimize-performance-pgvector)
- [Extensions and versions, Azure Database for PostgreSQL flexible server](https://learn.microsoft.com/en-us/azure/postgresql/extensions/concepts-extensions-versions)
- [Enable and use DiskANN (pg_diskann)](https://learn.microsoft.com/en-us/azure/postgresql/extensions/how-to-use-pgdiskann)
- [Server parameters: resource usage and memory, flexible server](https://learn.microsoft.com/en-us/azure/postgresql/flexible-server/server-parameters-table-resource-usage-memory)
- [Create a vector index, Azure AI Search](https://learn.microsoft.com/en-us/azure/search/vector-search-how-to-create-index)
- [Vector relevance and ranking, Azure AI Search](https://learn.microsoft.com/en-us/azure/search/vector-search-ranking)
- [Vector index size limits, Azure AI Search](https://learn.microsoft.com/en-us/azure/search/vector-search-index-size)
- [Create a vector query, Azure AI Search](https://learn.microsoft.com/en-us/azure/search/vector-search-how-to-query)
- [Update or rebuild an index, Azure AI Search](https://learn.microsoft.com/en-us/azure/search/search-howto-reindex)
- [Create an index alias, Azure AI Search](https://learn.microsoft.com/en-us/azure/search/search-how-to-alias)
- [Qdrant bulk data import](https://qdrant.tech/documentation/operate-and-maintain/bulk-data-import/)
- [Qdrant optimiser and predictable search latency](https://qdrant.tech/documentation/operate-and-maintain/predictable-search-latency/)
- [Qdrant collections: status and aliases](https://qdrant.tech/documentation/concepts/collections/)
- [Qdrant indexing: HNSW parameters](https://qdrant.tech/documentation/concepts/indexing/)
- [Qdrant memory tiers](https://qdrant.tech/documentation/ops-configuration/memory-tiers/)
- [pgvector HNSW vacuum source (hnswvacuum.c)](https://github.com/pgvector/pgvector/blob/master/src/hnswvacuum.c)
- [Azure Cosmos DB integrated vector store](https://learn.microsoft.com/en-us/azure/cosmos-db/vector-search)
- [Azure Cosmos DB indexing policies (vector indexes, quantizationByteSize, indexingSearchListSize)](https://learn.microsoft.com/en-us/azure/cosmos-db/index-policy)
- [Cosmos DB VectorDistance](https://learn.microsoft.com/en-us/cosmos-db/query/vectordistance)
- [Cosmos DB sharded DiskANN](https://learn.microsoft.com/en-us/azure/cosmos-db/gen-ai/sharded-diskann)
- [Azure AI Search service limits (vector quota per partition)](https://learn.microsoft.com/en-us/azure/search/search-limits-quotas-capacity)
- [Azure AI Search vector optimisation options](https://learn.microsoft.com/en-us/azure/search/vector-search-how-to-configure-compression-storage)
- [Azure AI Search scalar and binary quantisation](https://learn.microsoft.com/en-us/azure/search/vector-search-how-to-quantization)
- [Azure AI Search eliminate optional vector instances (stored, rescoreStorageMethod)](https://learn.microsoft.com/en-us/azure/search/vector-search-how-to-storage-options)
- [Azure AI Search truncate dimensions (MRL)](https://learn.microsoft.com/en-us/azure/search/vector-search-how-to-truncate-dimensions)
- [Azure AI Search narrow data types](https://learn.microsoft.com/en-us/azure/search/vector-search-how-to-assign-narrow-data-types)
- [Foundry Models sold by Azure (text-embedding-3 dimensions parameter)](https://learn.microsoft.com/en-us/azure/foundry/foundry-models/concepts/models-sold-directly-by-azure)
- [Qdrant: quantization](https://qdrant.tech/documentation/guides/quantization/)
- [Qdrant 1.19 release notes (memory parameter)](https://qdrant.tech/blog/qdrant-1.19.x/)
- [OpenAI: new embedding models and API updates](https://openai.com/index/new-embedding-models-and-api-updates/)
- [Matryoshka Representation Learning paper](https://arxiv.org/abs/2205.13147)
- [Qdrant capacity planning](https://qdrant.tech/documentation/capacity-planning/)
- [Qdrant optimizer](https://qdrant.tech/documentation/ops-optimization/optimizer/)
- [Qdrant storage](https://qdrant.tech/documentation/concepts/storage/)
- [Qdrant bulk upload](https://qdrant.tech/documentation/manage-data/bulk-upload/)
- [Hybrid search scoring (RRF)](https://learn.microsoft.com/en-us/azure/search/hybrid-search-ranking)
- [Create a hybrid query (maxTextRecallSize, filters, semantic)](https://learn.microsoft.com/en-us/azure/search/hybrid-search-how-to-query)
- [Search Documents REST API 2026-10-01 (debug, subscores, searchMode)](https://learn.microsoft.com/en-us/rest/api/searchservice/documents/search-post?view=rest-searchservice-2026-10-01)
- [Semantic ranking overview](https://learn.microsoft.com/en-us/azure/search/semantic-search-overview)
- [Semantic query rewrite (preview)](https://learn.microsoft.com/en-us/azure/search/semantic-how-to-query-rewrite)
- [Add scoring profiles](https://learn.microsoft.com/en-us/azure/search/index-add-scoring-profiles)
- [Cohere rerank overview](https://docs.cohere.com/docs/rerank-overview)
- [Cohere Rerank 4.0 in Microsoft Foundry](https://techcommunity.microsoft.com/blog/azure-ai-foundry-blog/introducing-cohere-rerank-4-0-in-microsoft-foundry/4477076)
- [Pinecone: hybrid search overview](https://docs.pinecone.io/guides/search/hybrid-search)
- [Pinecone: hybrid search on a single index (legacy)](https://docs.pinecone.io/guides/legacy/vectors-api/hybrid-search-single-index)
- [Pinecone: hybrid search on separate indexes (legacy)](https://docs.pinecone.io/guides/legacy/vectors-api/hybrid-search-separate-indexes)
- [Pinecone: reciprocal rank fusion](https://docs.pinecone.io/guides/search/reciprocal-rank-fusion)
- [Pinecone: Documents API](https://docs.pinecone.io/guides/get-started/documents-api)
- [Pinecone: full-text search](https://docs.pinecone.io/guides/search/full-text-search)
- [Pinecone: pinecone-sparse-english-v0](https://docs.pinecone.io/models/pinecone-sparse-english-v0)
- [Pinecone: rerank results](https://docs.pinecone.io/guides/search/rerank-results)
- [Azure AI Search: language analyzers](https://learn.microsoft.com/en-us/azure/search/index-add-language-analyzers)
- [Azure AI Search: BM25 relevance scoring and scoring statistics](https://learn.microsoft.com/en-us/azure/search/index-similarity-and-scoring)
- [Azure AI Search: configure BM25 parameters](https://learn.microsoft.com/en-us/azure/search/index-ranking-similarity)
- [Cosmos DB: hybrid search](https://learn.microsoft.com/en-us/azure/cosmos-db/gen-ai/hybrid-search)
- [Cosmos DB: full-text search](https://learn.microsoft.com/en-us/azure/cosmos-db/gen-ai/full-text-search)
- [Cosmos DB: full-text search FAQ](https://learn.microsoft.com/en-us/azure/cosmos-db/gen-ai/full-text-search-faq)
- [Cosmos DB: RRF function](https://learn.microsoft.com/en-us/cosmos-db/query/rrf)
- [Cosmos DB: FullTextScore function](https://learn.microsoft.com/en-us/cosmos-db/query/fulltextscore)
- [Cosmos DB: Semantic Reranker (preview)](https://learn.microsoft.com/en-us/azure/cosmos-db/gen-ai/semantic-reranker)
- [Cosmos DB blog: GA of full-text and hybrid search (May 2025)](https://devblogs.microsoft.com/cosmosdb/new-generally-available-and-preview-search-capabilities-in-azure-cosmos-db-for-nosql/)
- [Cosmos .NET SDK PR 4794: hybrid search pipeline and global statistics](https://github.com/Azure/azure-cosmos-dotnet-v3/pull/4794)
- [Cosmos .NET SDK PR 5582: FullTextScoreScope](https://github.com/Azure/azure-cosmos-dotnet-v3/pull/5582)
- [Radovanovic et al., Hubs in Space (JMLR 2010)](https://jmlr.org/papers/v11/radovanovic10a.html)
- [Qdrant multitenancy: is_tenant, m 0 with payload_m, tiered multitenancy](https://qdrant.tech/documentation/guides/multitenancy/)
- [Qdrant ACORN filtered search (v1.16)](https://qdrant.tech/articles/filtered-vector-search-acorn/)
- [Qdrant administration: strict mode](https://qdrant.tech/documentation/operations/administration/)
- [Azure AI Search: vector query filters and vectorFilterMode](https://learn.microsoft.com/en-us/azure/search/vector-search-filters)
- [Azure AI Search: security filter pattern with search.in](https://learn.microsoft.com/en-us/azure/search/search-security-trimming-for-azure-search)
- [Azure AI Search: OData search.in function](https://learn.microsoft.com/en-us/azure/search/search-query-odata-search-in-function)
- [Azure AI Search: OData language overview, escaping string constants](https://learn.microsoft.com/en-us/azure/search/query-odata-filter-orderby-syntax)
- [Azure AI Search: document-level access control](https://learn.microsoft.com/en-us/azure/search/search-document-level-access-overview)
- [Azure AI Search: enable RBAC and disable API keys](https://learn.microsoft.com/en-us/azure/search/search-security-enable-roles)
- [Pinecone: implement multitenancy with namespaces](https://docs.pinecone.io/guides/index-data/implement-multitenancy)
- [Pinecone: object limits (namespaces and indexes by plan)](https://docs.pinecone.io/reference/api/database-limits/object-limits)
- [Pinecone: manage API keys (project-scoped)](https://docs.pinecone.io/guides/projects/manage-api-keys)
- [Pinecone Python SDK: namespaces and the default namespace](https://sdk.pinecone.io/python/how-to/vectors/namespaces.html)
- [Multitenancy and Azure AI Search](https://learn.microsoft.com/en-us/azure/search/search-modeling-multitenant-saas-applications)
- [Azure AI Search API keys](https://learn.microsoft.com/en-us/azure/search/search-security-api-keys)
- [Azure AI Search role-based access](https://learn.microsoft.com/en-us/azure/search/search-security-rbac)
- [Customer-managed keys in Azure AI Search](https://learn.microsoft.com/en-us/azure/search/search-security-manage-encryption-keys)
- [Embedding model migration in Azure AI Search](https://learn.microsoft.com/en-us/azure/search/vector-search-how-to-migrate-embedding-models)
- [Data encryption at rest, PostgreSQL flexible server](https://learn.microsoft.com/en-us/azure/postgresql/security/security-data-encryption)
- [Foundry Models lifecycle and support policy](https://learn.microsoft.com/en-us/azure/foundry/openai/concepts/model-retirements)
- [Foundry model retirement schedule](https://learn.microsoft.com/en-us/azure/foundry/openai/concepts/model-retirement-schedule)
- [Qdrant multitenancy and tiered multitenancy](https://qdrant.tech/documentation/manage-data/multitenancy/)
- [Pinecone CMEK](https://docs.pinecone.io/guides/production/configure-cmek)
- [Pinecone delete data](https://docs.pinecone.io/guides/manage-data/delete-data)
- [Text Embeddings Reveal (Almost) As Much As Text, EMNLP 2023](https://arxiv.org/abs/2310.06816)
- [Azure AI Search: synonym maps](https://learn.microsoft.com/en-us/azure/search/search-synonyms)
- [Qdrant: search parameters (exact, hnsw_ef)](https://qdrant.tech/documentation/search/search/)
- [NeurIPS 2023 big-ANN challenge tracks](https://big-ann-benchmarks.com/neurips23.html)
- [Azure AI Search: data residency and built-in protections](https://learn.microsoft.com/en-us/azure/search/search-security-built-in)
- [AKS Deployment Safeguards](https://learn.microsoft.com/en-us/azure/aks/deployment-safeguards)
- [AKS built-in Azure Policy definitions](https://learn.microsoft.com/en-us/azure/aks/policy-reference)
- [Kubernetes: container images, tags and digests](https://kubernetes.io/docs/concepts/containers/images/)
- [Text Embeddings Inference CLI arguments](https://huggingface.co/docs/text-embeddings-inference/cli_arguments)
- [Azure Database for PostgreSQL: read replicas](https://learn.microsoft.com/en-us/azure/postgresql/flexible-server/concepts-read-replicas)
- [Azure Database for PostgreSQL: extensions by engine](https://learn.microsoft.com/en-us/azure/postgresql/extensions/concepts-extensions-by-engine)
- [SQL Database Engine: vector search and vector indexes](https://learn.microsoft.com/en-us/sql/sql-server/ai/vectors)
- [Qdrant: hybrid queries](https://qdrant.tech/documentation/concepts/hybrid-queries/)
- [Pinecone: indexing overview (namespaces, sparse)](https://docs.pinecone.io/guides/index-data/indexing-overview)
- [GDPR text (Articles 17, 28, 33)](https://eur-lex.europa.eu/eli/reg/2016/679/oj)
- [Pinecone: check data freshness](https://docs.pinecone.io/guides/index-data/check-data-freshness)
- [Pinecone: database architecture](https://docs.pinecone.io/guides/get-started/database-architecture)
- [Pinecone: fetch data](https://docs.pinecone.io/guides/manage-data/fetch-data)
- [CREATE VECTOR INDEX (Transact-SQL)](https://learn.microsoft.com/en-us/sql/t-sql/statements/create-vector-index-transact-sql)
- [VECTOR_SEARCH (Transact-SQL)](https://learn.microsoft.com/en-us/sql/t-sql/functions/vector-search-transact-sql)
- [sys.dm_db_vector_indexes](https://learn.microsoft.com/en-us/sql/relational-databases/system-dynamic-management-objects/sys-dm-db-vector-indexes-transact-sql)
- [SqlPackage Publish properties](https://learn.microsoft.com/en-us/sql/tools/sqlpackage/sqlpackage-publish)
- [Cosmos DB index and query vectors in .NET](https://learn.microsoft.com/en-us/azure/cosmos-db/how-to-dotnet-vector-index-query)
- [Cosmos DB change feed modes](https://learn.microsoft.com/en-us/azure/cosmos-db/change-feed-modes)
- [Azure AI Search Azure OpenAI embedding skill (dimensions)](https://learn.microsoft.com/en-us/azure/search/cognitive-search-skill-azure-openai-embedding)
- [Qdrant security](https://qdrant.tech/documentation/security/)
- [AKS Secrets Store CSI driver](https://learn.microsoft.com/azure/aks/csi-secrets-store-driver)
