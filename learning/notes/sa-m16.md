---
title: Module 16 answers · Vector Databases and Hybrid Search (Q751–Q800)
track: Solution Architect Interview Encyclopedia
date: 2026-12-11
summary: Full architectural answers to the Module 16 scenarios on the retrieval engine under RAG and search: ANN index internals (HNSW, IVF-Flat, exhaustive KNN and DiskANN), quantisation, oversampling and memory sizing, hybrid ranking with BM25, vectors, RRF and semantic reranking, filtering, multi-tenancy and access security, embedding migration and recall measurement, and choosing between Azure AI Search, pgvector, Cosmos DB, Azure SQL, Pinecone and Qdrant, each with the root cause, the production fix, the trade-offs and a bar-raiser follow-up.
---

## In short

This page holds the full answers to Module 16 of the [Solution Architect Interview Encyclopedia](#sa-index-4). The questions ask you to run the retrieval engine underneath a RAG or search product: ANN index internals; quantisation, oversampling, truncation and memory sizing; hybrid ranking with BM25, vectors, RRF and semantic reranking; metadata filtering, multi-tenancy and access security; embedding migration, drift, re-indexing and recall measurement; and choosing and operating the engine.

**All 50 answers are here: Q751–Q800.** The titles are also listed in [Index Part 4](#sa-index-4/h-module-16-vector-databases-hybrid-search-engines-q751-q800). Earlier modules: [Module 1 answers](#sa-m01) (compute and serverless), [Module 2 answers](#sa-m02) (AKS and containers), [Module 3 answers](#sa-m03) (cloud networking and hybrid), [Module 4 answers](#sa-m04) (edge, load balancing and API gateways), [Module 5 answers](#sa-m05) (microservices and distributed patterns), [Module 6 answers](#sa-m06) (messaging and event streaming), [Module 7 answers](#sa-m07) (GenAI, LLMs and RAG), [Module 8 answers](#sa-m08) (AI agents and Responsible AI), [Module 9 answers](#sa-m09) (.NET runtime and concurrency), [Module 10 answers](#sa-m10) (.NET web APIs and data access), [Module 11 answers](#sa-m11) (caching and distributed state), [Module 12 answers](#sa-m12) (Azure SQL and SQL Server), [Module 13 answers](#sa-m13) (PostgreSQL at scale), [Module 14 answers](#sa-m14) (NoSQL and globally distributed databases) and [Module 15 answers](#sa-m15) (cloud data warehouses, Snowflake and analytics).

Product behaviour, defaults, limits, versions and retirement dates were checked against Microsoft Learn and the pgvector, Qdrant, Pinecone and Cohere documentation in December 2026, and the pages relied on are listed under Sources. Where a scenario assumes something the documentation does not confirm, the answer says so. Anything that could not be confirmed is marked "check the current docs", and SQL, JSON, Python or C# snippets marked "shape only" show the idea rather than a tested script. Recall and latency figures not in a scenario are illustrative. No prices are given. All companies and numbers in the scenarios are invented.

## How each answer is built

| Part | What you get |
|---|---|
| **Scenario** | The production situation, word for word from the index. |
| **1. Root cause / core challenge** | What is really happening, the hidden limit or coupling, and how to prove it with a metric, log or query. |
| **2. Production architectural fix** | Mitigate first, then the durable fix, then the guardrail, with the exact Azure settings and a short snippet where it helps. |
| **3. Key trade-offs** | What the fix costs and when you would choose differently. |
| **Follow-up** | The bar-raiser's next question, with a 2–3 sentence answer. |

> **Interview tip:** Answer out loud before you read. Spend 30 seconds on the root cause and how you would prove it, two minutes on the fix in order, and 30 seconds on trade-offs. Interviewers notice when you jump to a bigger SKU before naming the real limit.

## ANN index internals: HNSW, IVF-Flat, exhaustive KNN and DiskANN (Q751–Q759)

### Q751. IVFFlat centroids gone stale at 6 million rows

> **Scenario.** A property portal built its pgvector IVFFlat index when the listings table held 200,000 rows. It now holds 6 million, and recall at 10 has slid from 0.95 to 0.71 while latency has not moved. What went stale inside the index, and do you rebuild with more lists, raise probes or move to HNSW?

#### Architectural answer

**1. Root cause / core challenge**

IVFFlat is a trained index. At `CREATE INDEX` it runs k-means once, fixes the list centroids and never retrains them. Every later insert goes into the list whose centroid is nearest. That is why the README says to create the index "after the table has some data".

The guideline the team probably used, `lists = rows / 1000`, gave about 200 lists. Then the table grew thirty-fold, so the average list now holds about 30,000 rows instead of 1,000. The centroids still describe the 2024 data: the old cities, the old property types and the old description template. New listings that sit far from every centroid pile into a few edge lists. Their true neighbours now straddle list boundaries, and a fixed number of probes no longer covers them.

Flat latency is the tell. If the work per query had grown with the table, latency would have risen. The skew means typical queries still probe normal-sized lists, so the misses concentrate where the data changed.

**How to prove it:**

- Sample about 200 real query vectors. Compute exact top 10 on a replica with `SET LOCAL enable_indexscan = off`, the README's way to force exact search, and compare it with the index's results.
- Bucket recall by the age of the listings in the ground truth. If recall is about 0.95 for pre-index listings and far lower for newer ones, the centroids are stale.
- Compare `EXPLAIN (ANALYZE, BUFFERS)` buffer counts with the old baseline. If they are flat while rows grew 30×, the queries are not reading the growth.

**2. Production architectural fix**

1. **Mitigate today: raise probes per transaction.** Use `SET LOCAL ivfflat.probes`, increasing it step by step against the recall harness. The default depends on the version you actually run:
   - Azure Database for PostgreSQL flexible server lists pgvector 0.8.7, and Learn's examples show one probe by default.
   - pgvector 1.0.0 (released 2026-12-08) changed the default to `sqrt(lists)`. More probes trade latency for recall, but no probe count fixes centroids trained on the wrong data.
2. **Durable fix A: retrain.** Build a new IVFFlat index with `CREATE INDEX CONCURRENTLY`, starting from the README's guide for more than 1M rows: `lists = sqrt(rows)`, so √6,000,000 ≈ 2,450. Then start probes at `sqrt(lists)` ≈ 50 and tune with the harness. Drop the old index only after the new one passes.
3. **Durable fix B: move to HNSW.** This is the better home for a table that keeps growing and churning. HNSW has no training step, so inserts extend the graph instead of drifting from old centroids. The README says it has a better speed-recall trade-off, at the cost of slower builds and more memory. pgvector 0.8.0 and later add iterative index scans, which help filtered queries such as `city = ... AND price < ...`. Version 1.0 turns them on by default for HNSW. On Azure's 0.8.7 they are off until you set `hnsw.iterative_scan` yourself.
4. **Guardrail.** Run a nightly recall canary on 200 frozen queries against exact search, and alert below 0.90. Record the row count at build time and schedule a retrain or review whenever the table doubles.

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
| More probes only | Minutes to apply, no rebuild | Latency grows with probes; stale centroids remain |
| Retrain IVFFlat | Fast build, low memory | Drifts again as the market shifts; needs a retrain policy |
| HNSW | Better recall at the same latency; no training | Slower build, larger memory footprint; tune `hnsw.ef_search` |

Pick IVFFlat retraining only if build memory is tight and the data distribution is stable. A listings table with new regions every quarter is neither, so plan for HNSW.

#### Follow-up question and quick answer

> **Follow-up:** Why not run exact search all the time? 6 million rows is not huge.
>
> **Quick answer:** On a replica, exact search over 6 million vectors with parallel sequential scans may be fine for offline ground truth. But it reads the whole table on every query, which breaks a portal's latency budget. Keep exact search as the yardstick, not the serving path.

> 🔗 **Go deeper:** [pgvector HNSW, iterative scans and pgdiskann](#rag-embeddings-indexes/h-7-postgresql-pgvector-hnsw-iterative-scans-and-pgdiskann) · [Measure HNSW recall against exhaustive search](#rag-embeddings-indexes/h-3-python-measure-hnsw-recall-against-exhaustive-search)

### Q752. HNSW m, efConstruction and efSearch for long-tail recall

> **Scenario.** A news publisher's archive search in Azure AI Search runs HNSW with the default `m` of 4. Recall at 10 on long-tail queries is 0.82, editors want 0.95, and the p95 budget is 120 ms. Which of `m`, `efConstruction` and `efSearch` do you change, what does each cost, and how do you prove the gain?

#### Architectural answer

**1. Root cause / core challenge**

The title checks out. Learn (which now names the service "Foundry IQ (Azure AI Search)") gives these HNSW parameters:

- `m`: default 4, range 4–10.
- `efConstruction`: default 400, range 100–1,000.
- `efSearch`: default 500, range 100–1,000.

So the archive runs the sparsest graph the service allows. Long-tail queries land in thin regions of the embedding space. With only four links per node, the greedy walk there hits dead ends, so a wider search list mostly re-explores the same neighbourhood. `efSearch` is already at 500 for a k of 10, so `m` and `efConstruction` are the likelier levers.

The real trap is a different one. "Recall 0.82" mixes two numbers:

- **ANN recall:** how many of the exact nearest neighbours HNSW returns.
- **Relevance recall:** how many of the editors' relevant articles appear at all.

If exact search also scores about 0.84 against the editors' labels, no HNSW setting reaches 0.95. Then the fault lies in the embeddings or the lack of keyword matching.

**How to prove it:** run the labelled query set twice on the same index, once normally and once with `"exhaustive": true`. Learn says HNSW fields accept that flag and run exhaustive KNN at query time. That gives you ground truth without a second index.

**2. Production architectural fix**

1. **Build the yardstick.** Take about 500 long-tail queries, stratified by query frequency, with editor labels. For each query, record recall against the editors' labels and recall against exhaustive KNN.
2. **If exact search clears 0.95, tune the graph.** Know what each knob costs:
   - **`m` (index time):** more links per node. Learn says each link costs roughly 8–10 bytes per document and overhead scales with `m`. At 1,536 dimensions, `m = 4` adds about 1% to vector memory, so going to 8 or 10 is cheap in vector quota but slows indexing.
   - **`efConstruction` (index time):** a better-built graph. It costs indexing time only, with no memory or query penalty.
   - **`efSearch` (query path):** a wider search per query. It costs latency on every query and no memory.
3. **Build side by side.** Changing `m` or `efConstruction` reshapes the graph, so it needs a reindex. Learn's no-rebuild list doesn't include changing an existing field's algorithm. It allows new vector configurations only on new fields, which still means re-pushing every vector. Create `archive-v2` with the new profile and load it. Then repoint the index alias, which is GA in API version 2026-10-01; Learn says the alias update can take up to 10 seconds to propagate. Whether `efSearch` alone can be updated in place isn't stated: test it on a copy before you rely on it.
4. **Run a grid.** Try `m` {4, 8, 10} × `efConstruction` {400, 800} × `efSearch` {500, 800, 1,000} on the same tier and replica count. Measure under production concurrency. Choose the cheapest setting that meets recall of 0.95 or better with p95 within 120 ms.
5. **If exact search falls short,** HNSW tuning won't help. Add hybrid BM25 with RRF and the semantic ranker: long-tail news queries are often names and rare terms.
6. **Guardrail.** Re-run the yardstick nightly and on every index version, and alert on recall drift.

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

- **`m`:** the biggest recall gain in sparse regions, a small memory cost at high dimensions, and a full reindex.
- **`efConstruction`:** paid once, at indexing time. It costs nothing at query time, so raise it first in every rebuild.
- **`efSearch`:** latency on every query, under concurrency. It is the knob that eats the 120 ms budget.
- **Quantised fields:** the graph overhead becomes a larger share of memory. Re-check vector quota per partition before raising `m`.

#### Follow-up question and quick answer

> **Follow-up:** Editors say the new index "feels worse" on popular queries even though long-tail recall reached 0.95. What happened?
>
> **Quick answer:** You tuned on the long-tail set only. Head queries may now differ in ranking, not recall. Keep a head-query set in the same harness, compare NDCG as well as recall, and gate the alias swap on both.

> 🔗 **Go deeper:** [HNSW knobs (as named in Azure AI Search)](#azure-semantic-search/h-hnsw-knobs-as-named-in-azure-ai-search) · [The golden-set check: recall@k and MRR](#rag-hybrid-rerank/h-6-the-golden-set-check-recall-k-and-mrr)

### Q753. HNSW build of 40 million rows outgrowing memory

> **Scenario.** A public-sector records agency starts an HNSW build on 40 million 1,536-dimension `vector` rows in Azure Database for PostgreSQL flexible server. It runs for 30 hours, overruns the release window and drives the server into heavy swapping. Why was it so slow, and how do you plan memory, parallel workers and build strategy next time?

#### Architectural answer

**1. Root cause / core challenge**

pgvector builds HNSW fastest when the whole graph fits in `maintenance_work_mem`. When it stops fitting, pgvector warns with a notice such as `hnsw graph no longer fits into maintenance_work_mem after 100000 tuples`, adding that building "will take significantly more time". The rest of the build then inserts tuple by tuple into on-disk pages, each insert walking the graph through random reads.

Do the arithmetic. One 1,536-dimension `vector` is 1,536 × 4 bytes, about 6 KB. 40 million of them come to about 246 GB before the graph links. On flexible server, the default `maintenance_work_mem` is set at provisioning from `82.5 × ln(memoryGiB) + 40` MB. For an illustrative 256 GiB server, that is about 500 MB. Learn lists the server parameter's allowed range as 1,024–2,097,151 kB, about 2 GiB. So the graph overflowed after a few tens of thousands of rows, and almost all of the 30 hours ran in the slow path.

The "swapping" was this random-read build. Its working set (a roughly 250 GB index plus the table) was larger than RAM, so the build thrashed shared buffers and the OS cache while it competed with live traffic.

**How to prove it:**

- Find the notice in the server log.
- Read `pg_stat_progress_create_index`: the build sits in `loading tuples` for hours.
- Check memory percent and disk IOPS consumed in Azure Monitor: they should be pinned while CPU sits low.

**2. Production architectural fix**

1. **Shrink what one build must hold:**
   - **Half precision.** An expression index on `embedding::halfvec(1536)` halves the vector bytes to about 3 KB a row, roughly 123 GB in total. That is still too large for one build. Measure the recall loss against exact search.
   - **Partition.** Split the table into, for example, 16 range or hash partitions of 2.5 million rows. With `halfvec`, each partition's graph is about 7.7 GB plus links, which can fit in memory.
2. **Build per partition, inside windows.** Create a parent index `ON ONLY` the partitioned table. Build each partition's index (concurrently if the partition is live), then `ATTACH PARTITION` it. Each step is restartable, so a failure costs one partition, not 30 hours.
3. **Set memory per session, not per server.** Raise `maintenance_work_mem` only in the build session. Learn's own pg_diskann guide shows `SET maintenance_work_mem = '8GB'`. Confirm the ceiling your server accepts at session level. Never set it so high that it exhausts server memory, as the README warns, and remember `shared_buffers` takes about a quarter of RAM by default.
4. **Use parallel workers.** `max_parallel_maintenance_workers` defaults to 2; the README example uses 7 plus the leader. You may need to raise `max_parallel_workers` (default 8), and `max_worker_processes` needs a server restart.
5. **Scale for the window.** Scale compute up for the build and back down afterwards. The default `maintenance_work_mem` is not recalculated when you rescale, so set it yourself.
6. **Load first, index after.** Never build while a bulk load is still running.
7. **Consider the alternatives:**
   - **pg_diskann:** GA on flexible server, with product quantisation in preview from v0.6.
   - **A dedicated engine,** if 40 million rows keep growing.
8. **Rehearse.** Restore a copy, build one partition, time it, extrapolate to the full table and gate the release on the result.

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

- **`halfvec`:** half the memory and disk, with a small, measurable recall loss. Every query must cast to the same expression.
- **Partitioning:** builds that fit in memory and can be resumed. A query that can't prune partitions scans every partition's index and merges the results, which adds latency per partition. Partition on a column that searches already filter on, such as record year or agency.
- **Scaling up for the build:** a short-lived cost against a missed release window.
- **Versions:** flexible server lists pgvector 0.8.7, while upstream released 1.0.0 on 2026-12-08. The settings here exist in both, but defaults differ (iterative scans, IVFFlat probes). Plan against the version Azure actually runs.

#### Follow-up question and quick answer

> **Follow-up:** Can you build the index on a read replica and promote it?
>
> **Quick answer:** No. Replicas are read-only, and index builds run on the primary and replicate through WAL. Instead, build on a restored copy to rehearse timing, and on the primary inside planned windows, one partition at a time.

> 🔗 **Go deeper:** [Q627. Concurrent index build that waited three hours](#sa-m13/h-q627-concurrent-index-build-that-waited-three-hours) · [pgvector HNSW, iterative scans and pgdiskann](#rag-embeddings-indexes/h-7-postgresql-pgvector-hnsw-iterative-scans-and-pgdiskann)

### Q754. Qdrant yellow status after a 25 million bulk load

> **Scenario.** A travel aggregator bulk-loads 25 million hotel-review vectors into Qdrant. For six hours afterwards, searches take 3 s instead of 40 ms and the collection shows a yellow status, although every point was acknowledged. What is the engine still doing, and how do you load bulk data without degrading live search?

#### Architectural answer

**1. Root cause / core challenge**

In Qdrant, an acknowledged write means the point is durable. It doesn't mean the point is indexed. Points land in segments, and background optimisers do the expensive work afterwards:

- The **indexing optimiser** builds an HNSW graph once a segment passes `indexing_threshold`.
- The **merge optimiser** consolidates small segments into large ones.
- The **vacuum optimiser** cleans up deleted points.

Qdrant's docs define yellow as "collection is optimizing". It turns green when the backlog is done.

For those six hours, searches did two kinds of bad work at once:

- They scanned the unindexed segments by brute force, because no graph existed for them yet.
- They competed with the optimisers for CPU and disk.

Qdrant's own latency guide shows the same pattern: post-load searches taking hundreds of milliseconds to seconds while the optimisers drained the backlog. The load was pointed at the collection serving live traffic, so users paid for the indexing.

**How to prove it:**

- `GET /collections/{name}` shows `status: yellow` and `indexed_vectors_count` well below `points_count` (Qdrant calls these counts approximate).
- From v1.17, the `/collections/{name}/optimizations` endpoint lists queued and running jobs.
- Node CPU stays pinned while query latency tracks the backlog.

**2. Production architectural fix**

1. **Now.** If live clients use this collection, you can cap optimiser threads (`max_optimization_threads`, `max_indexing_threads`). In Qdrant's benchmark, one thread each lowered p95 but made the drain about 6.8 times longer. Alternatively, `prevent_unoptimized` (experimental, from 1.17.1) keeps points from over-threshold unindexed segments out of search until they are indexed. Those "deferred points" are durable but not yet searchable, so recent writes drop out of results for a while.
2. **Load into a new collection, never the live one.** Create `reviews_v2` with `indexing_threshold: 0`, which the current bulk-import guide recommends so nothing is indexed mid-load. Older tutorials also showed `m: 0` for the same purpose. Create the payload indexes before uploading, so filterable HNSW can add its filter-aware links. Use two to four shards per machine, batches of 64–256 points and two to four parallel upload workers. If 25 million vectors won't all fit in RAM (at an illustrative 768 dimensions in float32, that is about 77 GB), set the per-vector `memory` tier:
   - Qdrant 1.19 introduced `memory` with the values `pinned`, `cached` and `cold`.
   - It replaces the old flags: `cold` maps to `on_disk: true`, `cached` to `on_disk: false`, and `always_ram: true` on quantised vectors resolves to `pinned`.
3. **Re-enable indexing, then wait.** PATCH `indexing_threshold` back. The current guide gives the default as 10,000 KB; older docs showed 20,000, so check your version. Wait for green and a caught-up `indexed_vectors_count`. A status can read green briefly before the optimiser starts, so require it to stay green.
4. **Validate before exposure.** Run the recall harness against exact search on `reviews_v2`, and warm it with replayed queries.
5. **Swap atomically.** Send `delete_alias` and `create_alias` in one request. Qdrant performs multiple alias actions atomically. Every client queries the alias `reviews`, never a collection name.
6. **Isolate the build.** If both collections share nodes, the optimiser still steals CPU from live search. Build on separate nodes or a separate cluster, or cap the build collection's threads.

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
  R --> S["Atomic alias swap"]
  L["Live clients use<br/>alias reviews"] --> S
```

**3. Key trade-offs**

- **Blue-green collections double the RAM and disk** during the cut-over. Size the cluster for two copies, or build elsewhere.
- **Indexing off during the load** means the new collection can't serve queries until it is indexed. That is fine when it is hidden behind an alias, and wrong for a live collection.
- **`prevent_unoptimized`** buys smooth latency at the cost of freshness. Choose it for continuous high-volume ingest. Choose a new collection plus an alias swap for periodic full reloads.

#### Follow-up question and quick answer

> **Follow-up:** After a node restart the collection shows grey, not yellow. Is the data lost?
>
> **Quick answer:** No. Qdrant's docs define grey as pending optimisation, typically after a restart during optimisation. Send any update, for example a PATCH with an empty `optimizers_config`, to resume the optimisers.

> 🔗 **Go deeper:** [Migrating products-v1 to products-v2 without downtime](#de-vector-pipelines/h-migrating-products-v1-to-products-v2-without-downtime) · [Reconciliation: trust, but count](#de-vector-pipelines/h-reconciliation-trust-but-count)

### Q755. Exhaustive KNN for regulated near-duplicate detection

> **Scenario.** A pharmaceutical research group must find near-duplicate compound records among 300,000 vectors in Azure AI Search, and its regulator treats an approximate miss as a finding. Do you define an `exhaustiveKnn` field, keep HNSW and set `exhaustive` at query time, or run both, and what does each choice cost you?

#### Architectural answer

**1. Root cause / core challenge**

At 300,000 vectors, exact search is affordable. What matters is that "zero approximate misses" can be proven and stays true.

Assume illustrative 1,536-dimension `Edm.Single` vectors. That is 300,000 × 6 KB ≈ 1.8 GB raw. Learn's table puts HNSW overhead at about 1% for that dimension with `m = 4`. Learn describes three behaviours:

- An **`exhaustiveKnn` field** is a brute-force scan. It is loaded in pages at query time and consumes no vector index quota, but it can never be queried with HNSW.
- An **HNSW field** keeps its graph in memory, which counts against quota, yet still accepts `"exhaustive": true` on any query.
- **Exhaustive KNN** is also Learn's recommended way to build ground truth for recall testing.

Then there are the other ways a miss can slip in, whatever the algorithm:

- **Quantisation or truncated dimensions** on the field. Compressed scoring with oversampled rescoring is still an approximation, so keep this field uncompressed.
- **A `k` cut-off.** A compound may have more than `k` near-duplicates.
- **Post-filtering.** It can drop matches that pre-filtering would keep.
- **The score transform.** For cosine, `@search.score = 1 / (1 + cosine distance)`, so the regulator's threshold must be converted correctly.
- **The embedding itself.** It is not chemistry: two different salts may embed closely, and a duplicate drawn differently may not.

**2. Production architectural fix**

1. **Choose a compliance field that is exact by construction.** Define `compoundVecExact` with an `exhaustiveKnn` profile and no compression. Nobody can forget a flag, because the schema itself shows an auditor that approximate search is impossible on this field. It costs no vector quota.
2. **Add an HNSW field only if chemists need interactive exploration.** Querying it with `exhaustive: true` would also be exact. But a "run both" design pays for storing the vectors twice. It earns that cost only by keeping exploratory traffic away from the audited path.
3. **The per-record check.** For each new record, run an exhaustive query with `k = 50` in `preFilter` mode (the default). If the 50th score is still above the threshold, re-query with a larger `k` until the tail falls below it. The `threshold` parameter is still preview, so apply the cut in code.
4. **The full sweep runs offline.** 300,000 queries, each scanning 300,000 vectors, is 9 × 10¹⁰ comparisons. Do it as a blocked exact matrix multiply in a batch job. This gives an independent result to reconcile with the service's own exhaustive results.
5. **Confirm structurally.** Treat vector hits as candidates. A deterministic structure-identity check (canonical identifiers, fingerprint similarity) and a human review band near the threshold make the final call.
6. **Keep evidence.** Log the index version, embedding model version, query parameters, scores and decisions, so any result can be reproduced.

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
| `exhaustiveKnn` field | Exact by schema | No vector quota; every query is a full scan |
| HNSW + `exhaustive: true` | Exact only when the flag is set | Graph memory in quota; one field serves both uses |
| Both fields | Exact path isolated | Vectors stored twice; one more field to keep in sync |

At 300,000 vectors, choose the `exhaustiveKnn` field and the offline sweep. Revisit only if the corpus grows towards tens of millions and full scans break the throughput budget.

#### Follow-up question and quick answer

> **Follow-up:** The embedding model is due for retirement. Does a re-embed reopen the regulator's question?
>
> **Quick answer:** Yes. A new model changes every distance, so the threshold must be recalibrated against labelled duplicate pairs. Re-run the full offline sweep on the new vectors, reconcile any differences, and record both model versions in the evidence log before cut-over.

> 🔗 **Go deeper:** [Measure HNSW recall against exhaustive search](#rag-embeddings-indexes/h-3-python-measure-hnsw-recall-against-exhaustive-search) · [Vector search with filters: pre vs post](#azure-semantic-search/h-vector-search-with-filters-pre-vs-post)

### Q756. Nightly delete and re-insert decays an HNSW graph

> **Scenario.** A peer-to-peer car marketplace deletes and re-inserts 8% of its 12 million listing vectors in pgvector every night. Three months later, HNSW recall has dropped by nine points and the index is twice its original size, though row counts are flat. What is happening inside the graph, and how do you maintain it?

#### Architectural answer

**1. Root cause / core challenge**

Each night, 960,000 rows (8% of 12 million) leave dead tuples, and 960,000 new elements join the HNSW graph. The row count stays flat, but the index does not.

- **A delete does not leave the graph.** The dead element keeps its place and its edges until VACUUM processes the index.
- **pgvector's HNSW vacuum is expensive.** It runs in phases.
  - It removes heap TIDs.
  - For every live element that points at a deleted one, it re-runs a neighbour search at `ef_construction` and rewrites that element's neighbour list.
  - Only then does it mark the deleted elements so their space can be reused.

  The README says vacuuming "can take a while" for HNSW and suggests reindexing first.
- **Default autovacuum waits too long.** With a scale factor of 0.2 (check the server's value), the table waits for about 2.4 million dead tuples, roughly three nights' churn. Each run then has millions of elements to repair, so it can still be grinding when the next load starts.
- **Both symptoms follow.** Until a vacuum finishes, new elements are appended: the doubled size. Searches still walk dead elements, which the heap check discards, so they waste part of the `hnsw.ef_search` list (default 40). New elements link to neighbours that later vanish. The graph frays, and recall falls.

How to prove it:

- `pg_stat_user_tables` shows high `n_dead_tup`, with rare or long `last_autovacuum` runs. `pg_stat_progress_vacuum` shows hours in the index phase.
- `pg_relation_size` on the index grows while `count(*)` stays flat.
- Restore a point-in-time copy, `REINDEX` it, and measure recall@10 against exact search (`SET enable_indexscan = off`) on 500 sampled queries. If the fresh index recovers the nine points, the cause is maintenance, not data drift.

**2. Production architectural fix**

1. **Recover now.** Off-peak, run `REINDEX INDEX CONCURRENTLY`, then `VACUUM`, as the README advises. Size `maintenance_work_mem` for the graph, leave disk for a second copy, and watch replica lag. See [Q637](#sa-m13/h-q637-weekly-reindex-lagging-geo-replica-permanent-storage-growth).
2. **Stop the churn.** Most of the 8% are listings whose price or availability changed, not their text.
   - Move vectors into a narrow `listing_vector` table, keyed by listing, with a content hash and the model version.
   - Write a new vector only when the hash changes. Delete only delisted cars.
   - Keep volatile columns in the main table, where their updates never touch the HNSW index. On a single table, any non-HOT update adds a new entry to every index, including HNSW. Illustratively, that cuts churn from 8% to about 1%.
3. **Vacuum little and often.** Set per-table autovacuum settings so that it runs after each night's load, not every third night. Add a `pg_cron` VACUUM straight after the job finishes.
4. **Keep queries robust.** Azure runs pgvector 0.8.7, where iterative index scans are off by default (pgvector 1.0 turns them on). Set `hnsw.iterative_scan`, so a query that loses candidates keeps scanning instead of returning short.
5. **Add guardrails.**
   - Run a weekly recall canary against exact search.
   - Alert on index bytes per live row.
   - Schedule `REINDEX CONCURRENTLY` when that ratio drifts past an agreed bound, for example 1.3 times the post-build value (illustrative).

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

- **Splitting the table** costs a join on the query path and one more table to keep consistent, but it removes most of the index churn.
- **REINDEX CONCURRENTLY** needs twice the index space and hours of I/O, and it adds load to replicas. Schedule it from the ratio metric, not the calendar.
- **Aggressive per-table autovacuum** competes with daytime queries. Repairing 100,000 elements each night is far cheaper than repairing 2.4 million at once.

#### Follow-up question and quick answer

> **Follow-up:** Would partitioning the listings table make this easier?
>
> **Quick answer:** For maintenance, yes: each partition has a small HNSW index to vacuum or rebuild. But a query without a partition filter searches every partition and merges results, which costs latency. Partition only if most searches carry the key, such as region.

> 🔗 **Go deeper:** [pgvector HNSW, iterative scans and pg_diskann](#rag-embeddings-indexes/h-7-postgresql-pgvector-hnsw-iterative-scans-and-pgdiskann) · [Split what changes often from what carries meaning](#de-vector-pipelines/h-split-what-changes-often-from-what-carries-meaning) · [Q608. Default autovacuum on a 1.8-billion-row table](#sa-m13/h-q608-default-autovacuum-on-a-1-8-billion-row-table)

### Q757. Quantized flat over 30 million clause vectors

> **Scenario.** An e-discovery platform puts a `quantizedFlat` vector index on an Azure Cosmos DB for NoSQL container of 30 million clause vectors. Each similarity query now costs thousands of RU, and matters with only a few hundred clauses behave differently again. How do you choose between `flat`, `quantizedFlat` and `diskANN`, and tune the search list size?

#### Architectural answer

**1. Root cause / core challenge**

`quantizedFlat` is a **brute-force** index. It compares the query with every compressed vector in the query's scope. Learn recommends it when the scope is **50,000 vectors or fewer**, and suggests `diskANN` above that.

- **The big problem.** An unscoped query covers all 30 million vectors, 600 times the guideline. It fans out to every physical partition, and each partition scans its whole share. RU grows with the number of vectors scanned.
- **The small matters.** Filtered to a few hundred clauses, `quantizedFlat` is cheap. But it is still comparing *compressed* (product-quantised) vectors, so recall is "slightly less than 100%". For e-discovery, a missed clause is a defect.
  - Switch everything to `diskANN` and a selective matter filter becomes the classic filtered-ANN problem: the walk must find a few hundred matches in a graph of millions, so you pay more RU or get fewer results.
- **`flat` is out.** It is exact but limited to **505 dimensions**.

How to prove it:

- Log `x-ms-request-charge` for the same query, with and without the matter filter.
- Plot RU against the number of vectors in scope.
- Measure recall per matter-size band against brute force: `VectorDistance(..., true)` forces an exact scan.

```mermaid
flowchart TD
  Q["Similarity query"] --> S{"Vectors in scope?"}
  S -->|"few hundred, one matter"| B["Brute force over full vectors<br/>exact, RU bounded by matter"]
  S -->|"up to about 50,000"| QF["quantizedFlat with<br/>matter filter"]
  S -->|"over 50,000 or cross-matter"| D["diskANN<br/>tune list multipliers"]
  D --> SH["Matter-scoped at scale:<br/>sharded diskANN on matterId"]
```

**2. Production architectural fix**

1. **Contain the cost now.** Make `TOP N` and a matter filter mandatory in the API; Learn warns that omitting `TOP N` costs more RU.
2. **Route by scope size.**
   - **Small matters:** brute force over full-precision vectors. It gives exact recall, at a cost proportional to the matter's size.
   - **Large matters and cross-matter search:** `diskANN`.
   - **Matter-scoped queries at scale:** evaluate **sharded DiskANN**. With `vectorIndexShardKey: ["/matterId"]`, each matter gets its own smaller graph. A `WHERE` on that key targets it, which Learn says lowers RU and improves recall. Check the feature's current status, and test how shards smaller than 1,000 vectors behave.
3. **Tune build-time and query-time knobs separately.**
   - `quantizationByteSize` (1–512, default chosen by the system) sets the size of the product-quantised code, for both index types. Larger means more accurate, but costs more RU and latency.
   - `indexingSearchListSize` (10–500, default 100; `diskANN` only) is the **build-time** list. Raising it improves graph quality, but slows indexing and ingestion.
   - At query time, `VectorDistance` options do the work:
     - `searchListSizeMultiplier` sets the DiskANN search list;
     - `quantizedVectorListMultiplier` sets the quantised candidate list;
     - `filterPriority` weights the `WHERE` filter against the graph walk.
   - Sweep each on a golden set; plot recall@k against RU.
4. **Migrate. Don't edit in place.** The index policy page says vector policies and indexes are **immutable after creation**, so create a new container. Give it dedicated throughput: Learn says vector search isn't supported on accounts with shared throughput. Backfill from the change feed at a throttled rate (Learn warns that ingesting over 5 million vectors quickly needs extra build time), compare both, then cut over.
5. **Add guardrails.**
   - Alert on per-query RU budgets.
   - Keep a recall canary for each matter-size band.
   - Log model version and parameters for every production search.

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
| Brute force for small matters | Exact, defensible | RU grows with matter size |
| `quantizedFlat` | Cheap when scoped | Slight quantisation loss; scales linearly |
| `diskANN` | Lowest RU at 30 million | Approximate; results can vary between replicas |
| Sharded DiskANN | Small, focused graphs per matter | Check its status; untested below 1,000 vectors |

#### Follow-up question and quick answer

> **Follow-up:** Opposing counsel asks you to prove that the search found every responsive clause. What do you say?
>
> **Quick answer:** ANN is a triage tool, not proof: each replica builds its own DiskANN index, so results can vary between runs. For production sets we run an exact brute-force scan within the matter, log the model and parameters, and report measured recall on a validation sample.

> 🔗 **Go deeper:** [Cosmos DB: a vector policy and a tenant-scoped query](#rag-embeddings-indexes/h-8-cosmos-db-a-vector-policy-and-a-tenant-scoped-query) · [Q656. Orders keyed by ID fan out for every customer](#sa-m14/h-q656-orders-keyed-by-id-fan-out-for-every-customer) · [Q670. Midday index transformation and a mid-way rollback](#sa-m14/h-q670-midday-index-transformation-and-a-mid-way-rollback)

### Q758. Indexing 3,072 dimensions in PostgreSQL for a risk board

> **Scenario.** A chip designer wants to search 90 million 3,072-dimension design-note vectors in PostgreSQL, but pgvector's HNSW cannot index that many dimensions. pg_diskann can, using product quantisation that is still in preview. Do you accept the preview, truncate embeddings to fit HNSW, or change engine, and how do you defend that to the risk board?

#### Architectural answer

**1. Root cause / core challenge**

The premise is only half right.

- **pgvector does index 3,072 dimensions, at lower precision.** HNSW indexes the `vector` type only up to **2,000 dimensions**, because each index tuple must fit on an 8 KB page, and 3,072 float32 values take 12 KB. But the README lists `halfvec` up to **4,000** dimensions and `bit` (binary quantisation) up to **64,000**. A 3,072-dimension `halfvec` takes 6 KB, so it fits.
- **Azure ships the tools.** Azure Database for PostgreSQL runs pgvector 0.8.7 (not upstream 1.0), which has `halfvec` and `binary_quantize`: a GA path without truncating.
- **The preview is load-bearing in pg_diskann.** The extension itself is GA (0.6.6 on PostgreSQL 14–19). But Learn says high-dimension support (up to 16,000) needs **product quantisation, which is in preview**.

The real constraint is **memory**, not the dimension limit:

| Representation | Bytes per vector | 90 million vectors |
|---|---|---|
| float32 `vector` | 12,288 | about 1.1 TB |
| `halfvec(3072)` | 6,144 | about 553 GB |
| `halfvec(1024)`, after truncation | 2,048 | about 184 GB |
| `bit(3072)` | 384 | about 35 GB |

HNSW is fast only in RAM. A 553 GB graph is at or beyond the largest server sizes (check current compute options), and takes days to build.

**2. Production architectural fix**

1. **Measure before you choose.**
   - Build a golden set of about 1,000 real engineer queries, with exact top-10 ground truth from brute force on a 5 million-row sample.
   - Score each option on recall@10, p95 latency, RAM and build time.
2. **Primary candidate: GA, inside PostgreSQL.** Build a binary-quantised HNSW **expression index**, then re-rank the top 200 by full-precision cosine. This is the README's own pattern for keeping large indexes in memory.
   - The index is about 35 GB plus graph; full vectors stay in the heap, read only for candidates.
   - Binary suits zero-centred embeddings such as text-embedding-3, but measure it.
3. **Second candidate: truncation.** text-embedding-3-large accepts a `dimensions` parameter (Matryoshka). Re-embed at 1,024 or 1,536 dimensions, or slice and re-normalise stored vectors, store as `halfvec`, and score it. It is cheap to query but loses information for good.
4. **pg_diskann with PQ as a shadow, not production.**
   - Build it on a cloned server, using `max_neighbors = 96` and `pq_param_num_chunks` of about a third of the dimensions, which Learn recommends for more than 50 million rows.
   - Run real queries against it in parallel, and promote it only when PQ reaches GA and wins on the golden set.
   - Why the caution: Learn notes 0.5.x indexes weren't forward-compatible with 0.6.x inserts and needed a `REINDEX`.
5. **Change engine only for a reason beyond indexing.** Azure AI Search (binary quantisation with rescoring) and Cosmos DB `diskANN` both take 4,096 dimensions, but each is another copy to sync, secure and pay for.
6. **Make every index disposable.** Keep the source text and full-precision vectors, so any index can be rebuilt within a known, rehearsed time.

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

How to frame it for the risk board:

| Option | Status | Recall risk | Exit cost |
|---|---|---|---|
| Binary HNSW plus re-rank | GA | Measured; mitigated by re-rank | Low: drop the index |
| Truncate plus `halfvec` | GA | Permanent information loss | Re-embed 90 million notes |
| pg_diskann with PQ | Extension GA, PQ preview | Low, but format may change | `REINDEX`; fall back to option 1 |
| Another engine | GA | Engine-specific | A second platform to run |

- **Preview means preview terms.** Preview features are covered by Azure's supplemental preview terms, not the GA commitments, so the board should see an exit plan, not a promise.
- **The ask to the board:** "ship on GA, shadow the preview, revisit when PQ reaches GA or recall falls below the agreed floor."

#### Follow-up question and quick answer

> **Follow-up:** The board asks what happens if the PQ preview changes or is withdrawn after you adopt it.
>
> **Quick answer:** Nothing irreversible: full vectors stay in the table, and every index is derived from them. We keep the binary-HNSW index definition tested every quarter, with a measured rebuild time, so falling back is a planned change taking hours, not a re-embedding project.

> 🔗 **Go deeper:** [pgvector HNSW, iterative scans and pg_diskann](#rag-embeddings-indexes/h-7-postgresql-pgvector-hnsw-iterative-scans-and-pgdiskann) · [Matryoshka truncation](#rag-embeddings-indexes/h-matryoshka-truncation-smaller-vectors-on-purpose) · [Choosing where vectors live](#rag-embeddings-indexes/h-choosing-where-vectors-live)

### Q759. Song-similarity latency cliff at 30 million tracks

> **Scenario.** A music-streaming firm's pgvector song-similarity service answered in 15 ms for months, then jumped to 400 ms overnight with no deployment, on the day the catalogue passed 30 million tracks. CPU is idle and disk reads are up 40-fold. What threshold did the index cross, and what are your options?

#### Architectural answer

**1. Root cause / core challenge**

The HNSW index **outgrew memory**: `shared_buffers` plus the operating system's page cache.

- **Every hop is a page read.** An HNSW search is a chain of dependent hops. Each hop reads an element's page, compares distances and picks the next neighbour.
- **In memory, hops cost microseconds.** While the index was cached, hundreds of hops per query cost very little.
- **On disk, hops queue up.** Once the index exceeds the cache, a share of hops become storage reads of a millisecond or more each, and they run **one after another**, not in parallel. So the CPU sits idle, waiting on I/O.
- **The access pattern makes it a cliff.** Graph access is close to uniformly random, with no small hot set to keep in cache. So the miss rate jumps once the index outgrows memory, instead of rising slowly.

Illustrative arithmetic:

- 30 million vectors at 512 float32 dimensions is 2 KB each: about 61 GB of vectors.
- With the graph at the default `m` of 16, the index is roughly 65–70 GB.
- A 64 GiB server with about 16 GB of `shared_buffers` can no longer hold it.
- If 100 hops per query miss the cache at 4 ms each, that is the 400 ms you see.

How to prove it:

- `EXPLAIN (ANALYZE, BUFFERS)` with `track_io_timing`: `shared read` replaces `shared hit`, and I/O time explains the latency.
- `pg_statio_user_indexes`: `idx_blks_read` has jumped against `idx_blks_hit`; `pg_relation_size` of the index exceeds what memory can cache.
- `pg_stat_activity` shows `DataFileRead` waits; Azure Monitor shows read IOPS and queue depth up, CPU flat.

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

1. **Mitigate today.**
   - Scale to a memory-optimised size whose RAM holds the index plus the hot heap (a restart, so pick a quiet window), then warm the cache with `pg_prewarm`.
   - More IOPS only shortens each miss. Upstream pgvector 1.0 adds asynchronous index I/O, but Azure runs 0.8.7, so don't count on it.
2. **Shrink the index: the durable fix.**
   - **`halfvec` expression index:** about half the size. Queries must use the same cast, or the planner ignores it.
   - **Binary quantisation with re-ranking:** vector data about 32 times smaller; re-rank the top 100 by full vectors. The README recommends it to "keep indexes in-memory at scale".
   - **Fewer dimensions**, but only if the song model supports truncation (Matryoshka) or you retrain it. Re-measure recall either way.
3. **Partition only if queries are scoped.** Partitioning by market helps only if similarity queries carry the market. Otherwise every partition's index is searched, which means more I/O, not less.
4. **pg_diskann** keeps product-quantised vectors in memory and reads full vectors from disk only to re-rank. Learn suggests `max_neighbors` 64 with `product_quantized` for 1–50 million rows. PQ is in preview: a candidate to test, not today's fix.
5. **Guardrails.**
   - Alert when index size passes an agreed share of RAM, for example 60% (illustrative).
   - Forecast the crossing date from catalogue growth.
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
| More RAM | Hours | Unchanged | A bigger bill, and the cliff returns with growth |
| `halfvec` | A day, for the index build | Usually near-identical; measure | Query changes to match the cast |
| Binary plus re-rank | Days | Depends on the model; test it | More query code; some heap reads |
| Partitioning | Weeks | Unchanged | Fan-out if queries aren't scoped |
| pg_diskann PQ | Weeks | High with re-rank | Preview feature |

The usual answer is more RAM this week and `halfvec` this month. Then put the RAM ratio on the capacity dashboard.

#### Follow-up question and quick answer

> **Follow-up:** Why didn't latency rise gradually as the catalogue grew?
>
> **Quick answer:** HNSW reads its pages almost at random, so there is no hot subset for the cache to keep. Below the memory line nearly every hop hits; just above it, a fixed share of hops miss on every query, and those misses add up one after another. A nightly job that evicted the cache, such as a backup or a bulk load, can also make the change appear overnight.

> 🔗 **Go deeper:** [Choosing where vectors live](#rag-embeddings-indexes/h-choosing-where-vectors-live) · [Quantisation: making vectors smaller](#rag-embeddings-indexes/h-quantisation-making-vectors-smaller) · [Q638. Five-minute write spikes at the IOPS ceiling](#sa-m13/h-q638-five-minute-write-spikes-at-the-iops-ceiling)

## Quantisation, oversampling, truncation and memory sizing (Q760–Q767)

### Q760. Vector quota at 70 percent of the catalogue

> **Scenario.** A video-streaming service's catalogue index in Azure AI Search hits its vector index quota at 70% of the planned title count, and the platform team asks for two more partitions. You suspect the vectors are stored wastefully. Walk through `Edm.Half`, scalar quantisation, `stored: false` and truncation, and what each does to recall and cost.

#### Architectural answer

**1. Root cause / core challenge**

The vector index quota is a **memory** quota, enforced per partition, because HNSW graphs must stay in memory. It is a hard limit: indexing fails once you reach it. Learn's sizing formula is raw size × (1 + algorithm overhead) × (1 + deleted-documents ratio).

An illustrative reconstruction:

- 16 million planned vectors (titles × locales × fields), from text-embedding-3-small at 1,536 dimensions.
- Stored as `Collection(Edm.Single)`: 6,144 bytes per vector.
- An S1 service with two partitions (35 GB each for new services) has a 70 GB quota.
- At 70% of plan, 11.2 million × 6,144 bytes is about 69 GB, before overhead. That is the wall.
- Catalogue updates are deletes plus inserts inside the index, so the deleted-documents ratio adds more.

Of the four levers, only three touch the quota:

| Lever | Bytes per vector | 16 million vectors | Effect on vector quota |
|---|---|---|---|
| Today, `Edm.Single` | 6,144 | about 98 GB | Baseline |
| `Edm.Half` | 3,072 | about 49 GB | Halves it |
| Scalar int8 | 1,536 | about 25 GB | A quarter |
| Binary | 192 | about 3 GB | Learn says up to 28 times smaller |
| Binary with `truncationDimension` 1,024 | 128 | about 2 GB | Smallest |
| `stored: false` | Unchanged | Unchanged | **None: disk only** |

How to prove it: `GET /servicestats` shows `vectorIndexSize` usage against its quota, and index statistics show `vectorIndexSize` for each index.

**2. Production architectural fix**

1. **Pick the lever on recall evidence.**
   - **Scalar int8 with rescoring:** a quarter of the memory. Rescoring uses the full-precision originals (`preserveOriginals`), with oversampling defaulting to 4.
   - **`Edm.Half`:** half the memory on its own. Once a field is quantised, its main saving is on disk, in the originals kept for rescoring.
   - **Binary:** Learn says it works best above 1,024 dimensions, so it's worth testing at 1,536.
   - **Truncation:** only with text-embedding-3 models, only alongside scalar or binary quantisation, and at 1,024 or more with binary.
2. **Build a new index.** You can't change an existing field's type or add compression to it, and you can't set `stored: false` on a field added to an existing index. So create `catalogue-v2` and switch over with an index alias. If the current field is stored, set `retrievable` to true (allowed without a rebuild) and export the vectors, so you don't pay to embed them again.
3. **Rent capacity for the migration.** The old and new indexes share the quota until cut-over (69 GB plus about 25 GB). Add the two partitions for the migration week, then remove them.
4. **Set `stored: false` only if your writes allow it.** It saves up to 50% of disk per field and nothing in memory. With it set, a `merge` that omits the vector **silently loses the vector**. If availability updates use `merge`, keep it `true`.
5. **Prove recall.**
   - Compare recall@10 against exhaustive search (`exhaustive: true`) on golden queries, for each locale.
   - Track the vector quota in an alert at 70%.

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
| `Edm.Half` | Near-identical; weaker on dense, homogeneous data | One rebuild |
| Scalar plus rescoring | Small loss, mostly recovered | Rescoring query CPU; originals add disk |
| Binary, plus truncation | Highest risk; test it | Cheapest memory; with `discardOriginals`, irreversible |
| `stored: false` | None | Disk only; silent loss on partial updates |

#### Follow-up question and quick answer

> **Follow-up:** Exhaustive KNN uses no vector quota at all. Why not switch to it?
>
> **Quick answer:** It loads vectors in pages and scans every one in scope on each query. At 16 million vectors, that is CPU and latency you pay on every search. Keep it for small, filtered scopes and for recall ground truth, not for the main catalogue.

> 🔗 **Go deeper:** [Quantisation: making vectors smaller](#rag-embeddings-indexes/h-quantisation-making-vectors-smaller) · [Matryoshka truncation](#rag-embeddings-indexes/h-matryoshka-truncation-smaller-vectors-on-purpose) · [HNSW knobs in Azure AI Search](#azure-semantic-search/h-hnsw-knobs-as-named-in-azure-ai-search)

### Q761. Binary quantisation on a 768-dimension embedding

> **Scenario.** A retail bank turns on binary quantisation in Azure AI Search for the 768-dimension vectors from its self-hosted open-source embedding model. Even with rescoring on, recall at 10 drops from 0.93 to 0.74. Why is this embedding a poor fit for 1-bit compression, and what would you test before abandoning it?

#### Architectural answer

**1. Root cause / core challenge**

Binary quantisation keeps **one bit per dimension**. That is only as good as how much each bit tells you. Two properties of this model work against it.

- **Too few bits.** 768 dimensions become 768 bits. Learn says binary quantisation is "particularly effective for embeddings with dimensions greater than 1024". For smaller vectors it recommends testing quality, or trying scalar instead.
- **Bits that barely vary.** Learn also says binary quantisation "performs very well when embeddings are centered around zero". It notes that most popular OpenAI, Cohere and Mistral models are centred. Many self-hosted models are not: some dimensions carry a large constant offset. If a dimension is positive for 95% of documents, its bit is nearly the same everywhere. So the *effective* code is far shorter than 768 bits, and Hamming-style distances bunch together.

Rescoring can't rescue this, because it only **reorders the candidates the binary pass found**. With the default `defaultOversampling` of 4 and `k` = 10, that is 40 candidates. If the true neighbours sit at rank 150 in binary space, full-precision rescoring never sees them. Also check `rescoreStorageMethod`. With `discardOriginals`, rescoring uses the binary dot product, not the original floats.

**How to prove it** on a sample of 100,000 documents and 1,000 real queries:

1. Compute per-dimension sign balance. Count the dimensions where more than 90% of values share a sign (an illustrative cut-off).
2. Compute **candidate recall**: how many of the brute-force full-precision top 10 appear in the binary top 40, 100 and 200.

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

Candidate recall near 0.74 at depth 40 means the codes, not rescoring, are the bottleneck.

**2. Production architectural fix**

1. **Contain.** Keep queries on the existing uncompressed field, or the old index, until a variant passes the gate. Compression lives in a **new vector profile on a new field**, so the two can run side by side.
2. **Run this test ladder, cheapest first,** each time against the same full-precision ground truth:
   - **Oversampling sweep** (4, 10, 20) with `preserveOriginals`. If candidate recall at 200 is high, the model is fine and the depth was too shallow (see [Q763](#sa-m16/h-q763-oversampling-from-4-to-20)).
   - **Centring.** Subtract the corpus mean vector before indexing, and from every query. Then re-normalise if the metric is `cosine`. This turns dead bits into informative ones. It changes the geometry, so check rank agreement with the original floats. The mean vector becomes a versioned artefact of the embedding pipeline, applied identically on both sides.
   - **Scalar quantisation** (`int8`, a 4x reduction). This is usually the safe answer for mid-sized dimensions.
   - **A larger or better-suited model.** Choose one with more than 1,024 dimensions, centred output, or Matryoshka training. This means re-embedding, which is a migration rather than a setting.
3. **Decide on the numbers.** Set a recall at 10 floor (for example 0.90), a p95 budget and the vector index quota you need to free. Take the cheapest variant that clears all three.
4. **Guardrail.** No compression change ships without a recall report from the stratified query set, attached to the change.

**3. Key trade-offs**

| Option | Size gain | Recall risk | Cost |
|---|---|---|---|
| Binary plus deep oversampling | Largest (up to 28x per Learn) | Medium | Query CPU and latency |
| Binary plus centring | Largest | Low to medium | A transform to version and apply everywhere |
| Scalar `int8` | 4x | Low | Less quota freed |
| New model | Depends | Must be re-measured | Full re-embed and query cut-over |

Choose binary only when candidate recall at a modest depth is already high. Otherwise you pay for the compression in CPU on every query.

#### Follow-up question and quick answer

> **Follow-up:** Centring helped offline. Why not simply ship it?
>
> **Quick answer:** It is now part of the embedding contract. Every writer and every query path must apply the same mean vector, and a re-embed or model upgrade needs a new one. Version it with the model, store the version on each document, and alert if a query path skips it, because a missed transform silently degrades recall.

> 🔗 **Go deeper:** [Quantisation: making vectors smaller](#rag-embeddings-indexes/h-quantisation-making-vectors-smaller) · [Oversampling and rescoring: getting the quality back](#azure-embeddings/h-oversampling-and-rescoring-getting-the-quality-back)

### Q762. Discarded originals on a binary claims index

> **Scenario.** To save storage, an insurer set `rescoreStorageMethod` to `discardOriginals` on its binary-quantised claims index. A year later, the fraud team needs full-precision rescoring and a different similarity metric, and nobody can reproduce the original vectors because the source model has been retired. What was lost, and how should that decision have been governed?

#### Architectural answer

**1. Root cause / core challenge**

Azure AI Search keeps up to three copies of a vector field:

- the **HNSW graph**, here holding binary codes;
- the **source JSON copy**, controlled by `stored`;
- the **original full-precision copy** used for rescoring, controlled by `rescoreStorageMethod`.

`discardOriginals` deleted the third. Learn says setting it "is irreversible", and that removing storage "requires reindexing if you want it back". Rescoring still works, but only via the dot product of the binary embedding, never via the floats.

Three capabilities went with it:

1. **Full-precision rescoring.** It needs the originals, and reindexing needs vectors.
2. **A new metric.** The metric belongs to the algorithm configuration. Learn allows new vector configurations only on **new** fields, "not existing fields that are already vectorized". A new field needs float vectors to load.
3. **Reproducibility.** Every way of regenerating those floats ran through the retired model. The embedding space itself is gone, so a new model means a new space.

The real failure was governance. A one-way door was treated as a storage tweak, and nobody priced the option it closed.

**How to prove what survives.** Do this before you accept the loss:

- `GET` the index definition. If `stored` is still `true` (the default), the source JSON copy of every vector exists. Learn says that with `stored: true` you can switch `retrievable` on without a rebuild, so you can page out the floats.
- Search staging blobs, pipeline outputs, lakehouse tables and backups for the embedding arrays.

**2. Production architectural fix**

1. **Salvage first.** If `stored` is `true`, set `retrievable` on the vector field and export every document's vector, key and content hash to Parquet in a Storage Account. Tag each row with the model name and version, dimensions, normalisation and chunking version. That archive restores every option: a new field with `preserveOriginals`, a new metric, even another engine.
2. **If nothing survives, re-embed.**
   - Build a new index (or new fields) with a current model and `preserveOriginals`, from the source claim text.
   - Run old and new in parallel and compare them on a fraud golden set.
   - Cut queries over in one switch, because old and new vectors live in different spaces and can't be mixed.
   - Until then, the fraud team can raise oversampling on the binary dot-product rescoring, and add keyword search for identifiers.
3. **Govern one-way doors.**
   - Classify these settings as irreversible: `stored: false`, `discardOriginals`, the embedding model and dimensions, and anything that discards source text.
   - Each needs an ADR. It names the saving, what is lost, the reversal cost (a full re-embed) and the sign-off of every consumer, fraud and compliance included.
4. **Keep the inputs to recompute.** Store source text, the chunking configuration and the model identifier for every chunk. Keep a full-precision vector archive in cool or archive storage, which costs far less than the index. Then the index is a disposable, rebuildable view.
5. **Watch the model lifecycle.** Track the retirement notice of every embedding model you depend on. Before retirement, either re-embed or confirm the archive is complete.
6. **Make it a CI gate.** Keep index JSON in the repo, and fail the pipeline when an irreversible flag appears without an ADR reference.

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

- **Storage saved vs optionality lost.** The originals cost about as much storage again as the compressed index, per Learn. An external archive keeps the option at a fraction of that, but adds a pipeline to keep in step.
- **Re-embedding is the honest fix.** It costs embedding calls, a parallel index and a cut-over. It also gives the fraud team a model it can keep.
- **ADR friction.** Reserve it for one-way doors, or teams will route around it.
- **Choose differently** when the index really is disposable: the source text and model are guaranteed for years, and no consumer needs scores beyond ranking.

#### Follow-up question and quick answer

> **Follow-up:** Could you reconstruct approximate floats from the binary codes, or map them into a new model's space?
>
> **Quick answer:** No, not usefully. One bit per dimension throws away magnitude, and any learned adapter needs paired vectors from the old model, which is retired. Re-embed from source text instead, and treat the binary index as read-only until the cut-over.

> 🔗 **Go deeper:** [Versioning: knowing what produced every document](#de-vector-pipelines/h-versioning-knowing-what-produced-every-document) · [Re-embedding without mixing spaces](#rag-embeddings-indexes/h-re-embedding-without-mixing-spaces) · [Introducing Architecture Decision Records](#daily-introduce-change-team/h-scenario-2-introducing-architecture-decision-records-adrs)

### Q763. Oversampling from 4 to 20

> **Scenario.** A ticket-resale platform raises query-time `oversampling` from the default of 4 to 20 to win back recall after quantisation. Recall at 10 improves by two points, but p95 latency triples and search CPU doubles at peak. How do you find the right oversampling, and when do you change the compression method instead?

#### Architectural answer

**1. Root cause / core challenge**

The default is confirmed: `defaultOversampling` is 4. Learn defines the work as `k` times the multiplier. With `k` = 10, the query went from **40 candidates to 200**. Each candidate must be:

- found by HNSW over the compressed vectors;
- rescored against the full-precision originals (for scalar quantisation), or via the binary dot product.

So the work per query rose roughly fivefold. That alone doubles CPU at peak. Near saturation, queueing turns it into a tripled p95. Watch for hybrid and semantic queries too. Learn advises `k` = 50 there, which at 20x means **1,000** candidates per vector query.

The two-point gain says the curve is **flat**. Most of the missing neighbours are not just outside the top 40. Either quantisation pushes them far down the list, or the graph never reaches them. A deeper pool buys little either way. And with 1,000 queries, two points may be inside noise.

**How to prove it:**

- Build ground truth offline: brute-force, full-precision top 10 for a stratified query set.
- Sweep oversampling at 2, 4, 6, 8, 10, 12, 16 and 20, recording recall at 10, candidate recall and p95 at replayed peak QPS. Bootstrap a confidence interval on recall.
- **Split the misses.** Repeat the sweep with brute force over the *compressed* vectors (offline). If brute-force compressed misses the same items, the loss is quantisation. If it finds them, the loss is in the graph, and `efSearch` is the lever, not oversampling.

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
  B -->|"Yes"| D{"Recall knee at<br/>oversampling 10 or less?"}
  D -->|"Yes"| E["Set default at knee,<br/>raise per query class"]
  D -->|"No"| F["Change compression:<br/>binary to scalar,<br/>or no quantisation"]
```

**2. Production architectural fix**

1. **Mitigate now.** Set the query default back to the highest value that met the p95 SLO (for example 4 or 6), and stop the CPU climb.
2. **Pick the knee, not the maximum.** From the sweep, choose the smallest oversampling where the next step gains less recall than a threshold you set per added millisecond. For example: under 0.5 points of recall at 10 per 10 ms of p95 (illustrative). Set it as `defaultOversampling` in the index, so clients don't each invent a value.
3. **Make it per query.** `oversampling` on the query overrides the index default. Use a high value only where a miss is expensive, such as seat-map or fraud lookups, and the default for browse traffic. Budget peak capacity for the mix, not for the worst class.
4. **Measure what users see.** If results go through RRF and the semantic ranker's top 50, what matters is recall at 50 and end-to-end NDCG, not vector recall at 10. Often the reranker already covers the two points.
5. **Change compression when the curve says so:**
   - the knee is above about 10 (illustrative), or recall plateaus below target at any depth;
   - the misses are quantisation misses on a binary field: move to scalar `int8`, or `Edm.Half` without quantisation if the quota allows;
   - the model is a poor binary fit (see [Q761](#sa-m16/h-q761-binary-quantisation-on-a-768-dimension-embedding)).

   This costs more vector quota, but buys recall at shallow depth, which is cheaper on every query.
6. **Guardrail.** Treat any change to oversampling, `k` or compression as a capacity change. Run a load replay and a recall report in the pipeline, and alert on p95 and on throttled-query percentage.

**3. Key trade-offs**

- **Oversampling trades CPU per query for quota.** It suits light traffic or rare high-value queries, and suits peak-heavy marketplaces badly.
- **Scalar instead of binary** frees less quota (4x rather than binary's larger reduction), but needs little or no oversampling. The cost is paid once in storage, not on every query.
- **Per-query tiers** add routing logic and test cases, but keep peak capacity sane.
- **Adding replicas** to absorb the CPU is the most expensive fix. Do it only when the curve really needs depth.

#### Follow-up question and quick answer

> **Follow-up:** Why not just raise `efSearch` instead?
>
> **Quick answer:** They fix different misses. `efSearch` widens graph exploration, so it helps when brute force over the compressed vectors would have found the neighbour. Oversampling widens the rescoring pool, so it helps when quantisation mis-ranked it. Diagnose which miss you have first, then turn only that knob.

> 🔗 **Go deeper:** [Oversampling and rescoring: getting the quality back](#azure-embeddings/h-oversampling-and-rescoring-getting-the-quality-back) · [Measure HNSW recall against exhaustive search](#rag-embeddings-indexes/h-3-python-measure-hnsw-recall-against-exhaustive-search)

### Q764. Qdrant 200 million vectors out of RAM

> **Scenario.** A telecom keeps 200 million call-note embeddings in Qdrant with every vector in RAM, and the cluster bill is now one finance will not sign. Compare scalar quantisation with originals on disk, product quantisation, and binary quantisation with rescoring. Which do you pick, and what evidence would you gather first?

#### Architectural answer

**1. Root cause / core challenge**

The cluster keeps full-precision float32 vectors in RAM even though search can run on a compressed copy. Illustrative sizing at 1,024 dimensions:

- 200,000,000 × 1,024 × 4 bytes = **819 GB** for raw vectors;
- then the HNSW graph, payload indexes, and the replication factor on top (twice that at replication 2).

Qdrant's recommended middle setup is **originals cold on disk, quantised copy pinned in RAM, with rescoring**. The docs describe it as a good balance of speed and memory. So the real choice is which compressed copy sits in RAM, and whether rescoring from disk fits the latency budget.

Placement syntax changed recently. Since **Qdrant 1.19** it is a single `memory` setting: `pinned` keeps data on the heap, `cached` pre-loads into the disk cache, and `cold` doesn't pre-load. The docs map the older flags onto it:

- `on_disk: true` on vectors is `cold`;
- `always_ram: true` on quantised vectors is `pinned`.

Using the same 819 GB baseline, here is what Qdrant documents for each option:

| Method | Compression | RAM for vectors | Accuracy and speed per Qdrant docs |
|---|---|---|---|
| Scalar `int8` | 4x | ~205 GB | Error "usually less than 1%"; SIMD-fast |
| Product (`x16` shown) | up to 64x | ~51 GB at x16 | Loses accuracy; slower than scalar; high-dimension only |
| Binary 1-bit | 32x | ~26 GB | Up to 40x faster; best on high-dimension, centred models |
| Binary 1.5 or 2-bit | ~21x or 16x | ~39 or ~51 GB | Between binary and scalar |

The docs also list TurboQuant (1.18 and later). At 16–32x they say binary is faster but TurboQuant has better recall. Include it in the bake-off.

**2. Production architectural fix**

**Gather evidence first:**

1. **Model fit.** Record the dimension count and per-dimension sign balance. Binary only makes sense for high dimensions with centred values (the [Q761](#sa-m16/h-q761-binary-quantisation-on-a-768-dimension-embedding) test).
2. **Recall.** Use a golden set of real agent queries, with full-precision answers produced by `"quantization": {"ignore": true}`. Measure recall at 10 for each method at oversampling 1, 2 and 4, with rescoring on.
3. **Disk under load.** Rescoring reads `limit × oversampling` originals per query from disk. Replay peak QPS on the target node type and watch p95 and NVMe read latency.

**Then choose:**

- **Default pick: scalar `int8`, pinned, with originals cold and rescoring.** It cuts vector RAM about 4x with the least recall risk and the fewest surprises. It is the right answer when the model is mid-dimension or isn't known to suit binary.
- **Pick binary (or 2-bit, or TurboQuant) with rescoring** only if the bake-off shows recall at target with oversampling at or below about 3 (illustrative). The 8x further saving over scalar is real, but only on a suitable model.
- **Avoid product quantisation** here unless memory is the only constraint. It is the most lossy and the slowest of the three; the docs position it for when memory matters most and accuracy and speed matter least.

**Roll out safely:**

- Create a new collection with the chosen config and bulk-load it.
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

**Guardrail.** Run a nightly recall canary against the `ignore: true` baseline, and alert on p95, disk read latency and RAM headroom.

**3. Key trade-offs**

- **Scalar with originals on disk.** It gives a 4x RAM cut and its recall is nearly free. Rescoring adds disk reads, so fast local SSDs are a requirement, not an option.
- **Binary.** It gives the biggest saving and fastest search, but depends on the model. A future model change can silently break it, so the bake-off becomes a standing gate.
- **Product quantisation.** Maximum compression at the cost of recall and CPU; keep it for rarely searched archives.

#### Follow-up question and quick answer

> **Follow-up:** After the change, p99 spikes when rescoring hits cold pages. What now?
>
> **Quick answer:** First check that the disks are local NVMe, and that oversampling isn't inflating the reads. If it persists, set the originals to `cached` so they are warmed at start-up. Or disable `rescore` for latency-critical queries and raise oversampling inside the quantised copy, accepting slightly lower precision there.

> 🔗 **Go deeper:** [Quantisation: making vectors smaller](#rag-embeddings-indexes/h-quantisation-making-vectors-smaller) · [Storage maths, compression and quantization](#azure-embeddings/h-7-storage-maths-compression-and-quantization) · [Where the vectors live](#de-vector-pipelines/h-where-the-vectors-live)

### Q765. DiskANN codebook trained before a new range

> **Scenario.** A home-furnishings marketplace enables product quantisation in pg_diskann, training the codebook on a sample taken before it launched a garden-furniture range. Recall is fine for sofas and beds but falls to 0.6 for the new range. Why did quantisation fail unevenly, and how do you retrain and validate codebooks as the catalogue shifts?

#### Architectural answer

**1. Root cause / core challenge**

First, a status check: DiskANN for Azure Database for PostgreSQL is GA, but Learn still labels its **quantisation as preview**. It needs pg_diskann 0.6 or later.

Product quantisation works like this:

- It splits each vector into chunks. `pq_param_num_chunks` defaults to automatic; Learn suggests one third of the dimensions.
- It replaces each chunk with the nearest entry in a learned table of centroids, which Learn calls the PQ pivot table.
- Those centroids are trained on `pq_param_training_samples` vectors. The default of 0 means the count is chosen from the table size.

Training happens when the index is built. **Learn doesn't describe retraining on insert**, so treat the codebook as frozen until a rebuild.

The garden range occupies a region of embedding space (outdoor, weatherproof, rattan, parasols) that the old sample hardly covered. Its chunks snap to centroids learned from sofas and beds. That causes **large, concentrated quantisation error**: garden items collapse onto a few codes, and their compressed distances stop reflecting real similarity. Learn's accuracy pattern is to fetch the top 50 by approximate distance, then re-sort by exact distance. That only reorders candidates PQ already found, so it can't recover the missing garden items.

The failure is uneven because quantisation error depends on how densely the *training sample* covered each region. Not on today's data.

**How to prove it:**

- Compute recall at 10 per category against exact search, which you get by disabling index scans in a transaction.
- Compare the index build date with the range launch date, using migration history.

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

1. **Mitigate for the new range.**
   - Raise `diskann.l_value_is` with `SET LOCAL` for garden queries, and widen the inner rerank window (50 to 200, illustrative).
   - If the range is small, route garden-filtered queries to exact search over a B-tree on `dept`.
2. **Retrain by rebuilding.** Run `REINDEX INDEX CONCURRENTLY` (Learn lists it for pg_diskann) so the pivots are retrained on a sample that now includes the garden range.
   - Raise `pq_param_training_samples` if a small segment risks being under-represented. Learn exposes only the *count*, not which rows are sampled, so proportional coverage is the best you can force.
3. **Isolate shifting segments.** List-partition the table by department. Each partition has its own index, and so its own codebook. A new department then gets a freshly trained index on day one. Check that pg_diskann supports your partitioning layout. Accept that cross-department queries merge per-partition results.
4. **Validate by segment, not on average.**
   - Keep a stratified golden set with a minimum number of queries per department and per launch cohort (for example 200, illustrative).
   - The release gate is that **no segment** falls below its floor. A healthy mean can hide a 0.6.
5. **Automate the retrain loop.** A nightly canary measures per-segment recall. A rebuild is triggered by a new range, by rows inserted since the build passing a threshold you set, or by any segment breaching its floor. Build the new index concurrently, compare, then drop the old one.

```mermaid
flowchart LR
  A["Catalogue change<br/>or nightly canary"] --> B{"Any segment<br/>below recall floor?"}
  B -->|"No"| C["Keep index"]
  B -->|"Yes"| D["REINDEX CONCURRENTLY<br/>larger training sample"]
  D --> E["Stratified validation<br/>per department"]
  E -->|"Pass"| F["Swap and drop old"]
  E -->|"Fail"| G["Partition segment<br/>or exact fallback"]
```

**3. Key trade-offs**

- **Rebuilds cost time and memory.** Schedule them, and scale compute and `maintenance_work_mem` for the window.
- **Partitioning gives each segment its own codebook,** but complicates queries that span departments, and maintenance.
- **Exact fallback for small segments is precise,** but its CPU grows with the segment. It is a bridge, not a destination.
- **Preview risk.** PQ is still preview, so keep a non-PQ fallback plan, and test each extension upgrade, since 0.6 already changed the index metadata format.

#### Follow-up question and quick answer

> **Follow-up:** Why not just turn product quantisation off?
>
> **Quick answer:** You can, if the vectors have 2,000 dimensions or fewer and the memory fits. pgvector HNSW or non-PQ DiskANN then avoids codebook drift entirely. Above 2,000 dimensions, Learn ties pg_diskann's high-dimension support (up to 16,000) to PQ being on, so you keep PQ and manage retraining instead.

> 🔗 **Go deeper:** [PostgreSQL: pgvector HNSW, iterative scans and pgdiskann](#rag-embeddings-indexes/h-7-postgresql-pgvector-hnsw-iterative-scans-and-pgdiskann) · [Measure HNSW recall against exhaustive search](#rag-embeddings-indexes/h-3-python-measure-hnsw-recall-against-exhaustive-search)

### Q766. Matryoshka truncation hurts low-resource languages

> **Scenario.** A global e-learning provider truncates `text-embedding-3-large` from 3,072 to 256 dimensions with `truncationDimension`, cutting index size twelvefold. English results barely change, but Tamil and Welsh courses lose a third of their recall. Why does Matryoshka truncation degrade unevenly, and how do you choose the dimension for each workload?

#### Architectural answer

**1. Root cause / core challenge**

Matryoshka Representation Learning (MRL) trains the model so that each prefix of the vector (the first 256, 512, 1,024 numbers, and so on) works as an embedding on its own. The training loss is summed over the whole training mix. The first dimensions are therefore spent on whatever reduces that loss most: the patterns of the dominant, high-resource languages. The distinctions that separate one Tamil or Welsh course from another were learned later and live further down the vector. Cut at 256 and English loses little detail, while the low-resource languages lose the dimensions that told their documents apart. The result is that their neighbours crowd together.

Two more facts make the gap worse:

- **The headline claim is English-centric.** The vendor's statement that `text-embedding-3-large` at 256 dimensions still beats the full `text-embedding-ada-002` is made on MTEB. No multilingual (MIRACL) figure is given for shortened vectors.
- **Two losses are stacked.** Azure AI Search, now branded Foundry IQ, accepts `truncationDimension` only together with scalar or binary quantisation. Learn sets the floor at 256 for `text-embedding-3-large` (512 for the others). It recommends 1,024 or more with binary quantisation, and warns that fewer than 1,000 dimensions degrades results. "Twelvefold" counts only the dimension cut (3,072 ÷ 256). With quantisation on top, the index shrank even further, and so did recall.

**How to prove it:**

- Build a judged query set per language (illustrative: 200 queries each for English, Tamil and Welsh).
- Measure recall at 10 at 3,072, 1,536, 1,024, 512 and 256 dimensions, using exhaustive KNN. That takes HNSW approximation out of the comparison.
- Run it once without quantisation and once with it, so you can separate the effect of truncation from the effect of compression.
- With no labels, compare top-10 overlap between 256 and 3,072 dimensions for each language. A sharp drop in overlap for Tamil and Welsh shows the problem before users find it.

**2. Production architectural fix**

1. **Mitigate now.**
   - If the compression kept the originals (`rescoreStorageMethod: preserveOriginals`), raise query-time `oversampling` for Tamil and Welsh queries. Rescoring can only reorder candidates the truncated graph found, so the gain is partial. Check whether rescoring uses the full-length originals.
   - Lean on the BM25 leg of a hybrid query, with a language-specific analyser where Search offers one. Check the analyser list for Welsh.
2. **Split the vector by workload.** MRL can't be added to an existing field, so create new fields:
   - `vec_compact` truncated to 256 or 512, for languages that pass the evaluation;
   - `vec_full` at 1,024 or more, for those that don't.
   Each course fills the field for its language group. The query targets the field that matches the user's language, and fuses both for cross-lingual search.
3. **Choose the dimension with a curve, not a slogan.** For each language group, plot recall against bytes per vector. Take the smallest setting at which *every* language stays within an agreed tolerance of full dimensions (illustrative: two points). Compare options at an equal memory budget: scalar quantisation at 1,024 may beat binary at 3,072, or the reverse.
4. **Guardrail.** Run the per-language evaluation in CI for any change to compression, dimension or model. Show search quality by language on the dashboard, so an average can't hide a minority.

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

- **Two fields cost memory and indexing work.** The saving is smaller than one global 256, but it is honest for every language.
- **Routing by language** needs reliable language detection. Mixed-language queries need both fields, which means more latency.
- **Keeping the originals** for rescoring costs storage, but it is the only way to win quality back without re-embedding.
- **Choose differently** if the low-resource languages are a tiny share of traffic with no contractual weight. Then a single field at 1,024 is simpler than two.

#### Follow-up question and quick answer

> **Follow-up:** Why not truncate the vectors yourself with the API's `dimensions` parameter instead?
>
> **Quick answer:** It is the same MRL prefix, so the uneven loss is identical, and you then own re-normalisation and lose the full vectors for rescoring. Letting Search truncate keeps `dimensions` at 3,072 on the field, so you can later move to a larger `truncationDimension` without calling the model again.

> 🔗 **Go deeper:** [Matryoshka truncation: smaller vectors on purpose](#rag-embeddings-indexes/h-matryoshka-truncation-smaller-vectors-on-purpose) · [Multilingual text and code](#azure-embeddings/h-multilingual-text-and-code) · [Evaluating embeddings: trust your data, not the leaderboard](#azure-embeddings/h-10-evaluating-embeddings-trust-your-data-not-the-leaderboard)

### Q767. Qdrant sizing that ignored optimiser overhead

> **Scenario.** A customer-support SaaS sized its three-node Qdrant cluster as vectors times dimensions times four bytes, plus 40% headroom. At 60% of the planned corpus, nodes are being killed for running out of memory during segment optimisation. What did the formula leave out, and how do you build a sizing model you can trust?

#### Architectural answer

**1. Root cause / core challenge**

The formula sized one copy of the raw float32 vectors. Qdrant's capacity-planning guide sizes many more components, and the cluster was paying for most of them.

- **Replication.** Qdrant's own base figure is points × `replication_factor`. With a factor of 2 on three nodes, each node holds about two thirds of the data, not one third. That alone uses up the 40% headroom.
- **Quantised copies.** These are stored *alongside* the originals, not instead of them.
- **The HNSW graph.** About points × `m` × 2 × 4 bytes × 1.2, where `m` defaults to 16. That is roughly 150 bytes per point for each named vector.
- **Payloads.** Ticket text held in the `cached` tier costs about three times its on-disk size (1.5 × average payload) in RAM.
- **Payload indexes.** Budget about twice the indexed fields. They are `pinned` (on the heap) by default.
- **The ID tracker.** About 52 bytes per point.
- **Optimisation, a transient on top of all this.** While an optimiser (merge, vacuum or indexing) rebuilds a segment, the old segments sit behind a proxy and keep serving, and writes go to a copy-on-write segment. For a while the old segment and the new one, with its graph, exist together, and several threads across several shards can do this at once.

Qdrant's guide adds about 20% headroom for page cache, runtime and optimiser work, and keeps each node under about 80% of physical RAM.

**How to prove it:**

- Line up OOM-kill times with optimiser activity in collection info (`status` yellow, `optimizer_status`, `segments_count`).
- Compare node RSS with the steady-state figure; the gap is the optimiser peak, triggered by ingestion bursts.

**2. Production architectural fix**

1. **Stop the bleeding.** Throttle ingestion to Qdrant's advised 64–256 points per batch, and set `max_optimization_threads` to 1 so only one rebuild runs per shard.
2. **Move bytes out of RAM, deliberately.** Since v1.19, one `memory` parameter per component sets placement: `pinned` (heap, never evicted), `cached` (memory-mapped, pre-warmed) or `cold` (memory-mapped, read on demand).
   The old flags (`on_disk`, `always_ram`, `on_disk_payload`) are deprecated, not removed, and aren't converted automatically, so read the live configuration first. Then:
   - Set the original vectors to `memory: "cold"` (the old `on_disk: true`).
   - Pin an int8 scalar-quantised copy in RAM (`pinned`, the old `always_ram: true`), so only rescoring reads disk.
   - Keep payloads `cold` (the old `on_disk_payload: true`).
   - Drop payload indexes on fields you never filter. They default to `pinned`, so they can't be evicted.
   - Change one collection at a time: new quantisation or HNSW settings trigger long rebuilds.
3. **Build a component model** (snippet below): each component by memory tier, times the replication factor, plus 20%, against 80% of node RAM.
4. **Calibrate it on real data.** Load a representative 2–5% sample. Record RSS and disk at steady state, then force an optimisation and record the peak. Extrapolate, and cross-check with Qdrant's sizing calculator.
5. **Plan growth.** Shard count is fixed unless you recreate the collection (Qdrant Cloud excepted), so create enough (for example, 12) to spread over 4 or 6 nodes later.
6. **Guardrail.** Alert at 70% of node memory. Re-run the calibration at every 20% of corpus growth, or after any change to model, dimension or payload.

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
| Originals `cold`, quantised copy pinned | Several times less RAM | Rescoring reads SSD; Qdrant recommends local SSDs with high IOPS |
| Fewer optimisation threads | Lower peak memory | Slower indexing, longer yellow status |
| More nodes | Simple and fast | Cost; shard layout must allow it |

Choose differently if the corpus is small and p99 latency is contractual: all-RAM may then cost less than the engineering.

#### Follow-up question and quick answer

> **Follow-up:** Why did the nodes survive at 40% of the corpus and die at 60%?
>
> **Quick answer:** Segments grow with the corpus, so each rebuild's temporary copy grows too. Steady-state use plus the largest concurrent rebuild crossed the limit at 60%, which is why you size for the peak, not the average.

> 🔗 **Go deeper:** [Quantisation: making vectors smaller](#rag-embeddings-indexes/h-quantisation-making-vectors-smaller) · [Choosing where vectors live](#rag-embeddings-indexes/h-choosing-where-vectors-live)

## Hybrid ranking: BM25, vectors, RRF and semantic reranking (Q768–Q775)

### Q768. Part numbers diluted by RRF

> **Scenario.** An electronics retailer's hybrid search ranks accessories above the exact product when shoppers type part numbers such as "XR-5521-B", although BM25 alone puts the product first. Why does reciprocal rank fusion dilute an exact lexical match, and do you fix it with vector `weight`, query routing or a separate exact-match path?

#### Architectural answer

**1. Root cause / core challenge**

RRF uses ranks, not scores. Each leg contributes 1/(60 + rank). Learn describes a constant of about 60, and its sample hybrid top score of 0.0328 is exactly 2/61. BM25 may score the product at 38 and the next result at 9, but fusion throws that gap away: rank 1 is worth the same however far ahead it is.

The vector leg is weak on identifiers. The model splits "XR-5521-B" into sub-word pieces, so "XR-5521-A", "XR-5520-B" and every accessory whose text says "compatible with XR-5521-B" look almost the same. Accessories also contain the part number, so they rank well in *both* legs.

Here is the arithmetic (illustrative ranks):

| Document | BM25 rank | Vector rank | RRF |
|---|---|---|---|
| Product | 1 | 34 | 1/61 + 1/94 = 0.0270 |
| Case for XR-5521-B | 4 | 1 | 1/64 + 1/61 = 0.0320 |

A document near the top of both lists beats one that is first in only one.

**How to prove it:**

- Set `debug: "vector"` (available in the stable `2026-10-01` API). Each result then shows its text `searchScore` and its vector subscores before fusion.
- For identifier-shaped queries, MRR@1 for BM25 alone will beat hybrid, while for descriptive queries hybrid wins.

**2. Production architectural fix**

1. **Add an exact-match path.**
   - Add a `partNumberKey` field that is `filterable`, with a normaliser that lowercases and strips hyphens and spaces (check which character filters normalisers support). Then "xr 5521b" and "XR-5521-B" match.
   - Keep the descriptive `compatibleWith` text in its own field.
2. **Route by query shape.**
   - A pattern check plus a lookup against a dictionary of known part numbers classifies the query.
   - On a hit, run the exact filter and **pin** that product first. Then append the hybrid results as "related" items, excluding the pinned ID.
   - On a miss, run normal hybrid.
3. **Use vector `weight` only for mixed queries** such as "XR-5521-B charger". Weight defaults to 1.0, must be greater than zero, and applies only to vector legs. The text leg stays at an implicit 1.0. In the table, even a weight of 0.5 leaves the case ahead (0.0238 against 0.0217). The product only draws level at about 0.1, which would cripple conceptual queries if you set it globally. Set it per query class, chosen on a golden set.
4. **Don't rely on BM25 boosting.** A scoring profile raises the BM25 *score*, but the product is already rank 1, and RRF ignores the margin.
5. **Guardrail.** Keep a golden set of identifier queries with an MRR@1 gate in CI. Log pinned versus fused clicks.

```mermaid
flowchart LR
  Q["Shopper query"] --> C{"Identifier<br/>shaped?"}
  C -->|"yes"| X["Exact filter on<br/>partNumberKey"]
  X --> H{"Found?"}
  H -->|"yes"| P["Pin product first,<br/>hybrid below as related"]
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
- **Pinning hides fusion's opinion.** If the part is discontinued, pin its successor deliberately rather than by accident.
- **Global vector weighting** is one knob for every query class, so it trades code recall against concept recall.
- **Choose differently** if most traffic is identifiers, as on a trade counter. Then lexical-first, with vectors only as a fallback, is simpler.

#### Follow-up question and quick answer

> **Follow-up:** Would semantic query rewriting help shoppers who mistype part numbers?
>
> **Quick answer:** It is risky. Learn warns that rewritten queries might drop the exact terms, product codes included, and rewriting is still in preview. Fix typos with a fuzzy lookup against the part-number dictionary instead, and show "did you mean".

> 🔗 **Go deeper:** [Why dense vectors miss codes and acronyms](#rag-hybrid-rerank/h-why-dense-vectors-miss-codes-and-acronyms) · [Hybrid search: run both, fuse the ranks](#rag-hybrid-rerank/h-hybrid-search-run-both-fuse-the-ranks) · [Scoring profiles and filters](#rag-hybrid-rerank/h-scoring-profiles-and-filters)

### Q769. Hybrid leg caps hide vegan lasagne

> **Scenario.** A recipe app runs hybrid search for "vegan lasagne" with a dietary filter; the vector leg returns 50 strong candidates while BM25 matches 40,000 documents. Users say relevant dishes that should rank highly never appear at all. Which defaults cap what each leg contributes to fusion, and how do you tune `k`, `top` and `maxTextRecallSize`?

#### Architectural answer

**1. Root cause / core challenge**

Four limits decide what reaches the screen. The top-level `filter` applies to both legs. The vector leg uses `preFilter` by default, which is the right choice.

- **Vector leg:** exactly `k` candidates (50 here). A dish at vector rank 51 doesn't exist as far as fusion is concerned.
- **Text leg:** at most `maxTextRecallSize` BM25 results. The default is 1,000 and the maximum 10,000, and the parameter is preview-only in `2026-11-01-preview`. Full-text search also stops collecting after 1,000 matches by default. So 39,000 of the 40,000 matches never enter fusion.
- **Fusion output:** `top` defaults to 50, and the app then shows 10.

The BM25 list is noisy. `searchMode` defaults to `any`, so every document containing "vegan" matches. Vegan brownies that repeat the word eight times rank above lasagne recipes that are spelt "lasagna" or that never say "vegan", because the filter already carries the diet.

RRF then interleaves the two lists by rank (illustrative):

- A relevant dish at vector rank 30, absent from BM25, scores 1/90 = 0.0111.
- That is exactly what the brownie at BM25 rank 30 scores.
- About half of the fused top 50 is text-only noise, so the dish lands near fused position 60, beyond `top`. Dishes at vector ranks 51 and below never had a chance.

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

- For each query in a judged set, record each relevant dish's vector rank and BM25 rank (`debug: "vector"` shows both subscores before fusion), and its fused rank.
- Relevant dishes with vector rank above 50, or fused rank above `top`, are the misses.

**2. Production architectural fix**

1. **Clean the text leg first.** It is cheap and GA.
   - Strip diet words from `search`, because the filter already enforces them.
   - Use `searchMode: "all"` or phrase boosting, and limit `searchFields` to title and ingredients.
   - Add a synonym map for lasagne and lasagna.
2. **Widen the vector leg.** Raise `k` to 100–200 (illustrative). Check p95 latency, because HNSW must explore more of the graph.
3. **Shrink or widen `maxTextRecallSize` on evidence.** Learn advises decreasing it when the vector leg outperforms the text leg; raising it adds BM25 tail, never vector candidates. Here, a value of 100–300 (illustrative) stops the brownie tail diluting fusion. Because it is preview, decide whether you accept a preview API in production. The GA alternative is a higher vector `weight`, such as 1.5–2.
4. **Make counts honest.** Set `countAndFacetMode: "countRetrievableResults"` (preview), so "40,000 results" stops misleading users.
5. **Feed the semantic ranker, if you use it.** It reads at most 50, so make `k` plus the text recall add up to at least 50 after filtering.
6. **Guardrail.** Track per-leg recall at `k` and fused NDCG@10 per query class. Alert on queries where relevant items sit just beyond the caps.

```json
// 2026-11-01-preview; values illustrative
{ "search": "lasagne", "searchMode": "all", "searchFields": "title,ingredients",
  "filter": "diet/any(d: d eq 'vegan')", "top": 20,
  "hybridSearch": { "maxTextRecallSize": 200, "countAndFacetMode": "countRetrievableResults" },
  "vectorQueries": [ { "kind": "text", "text": "vegan lasagne", "fields": "recipeVector",
                       "k": 150, "weight": 1.5 } ] }
```

**3. Key trade-offs**

- **A larger `k`** costs latency and CPU, and RRF merge work grows with both lists.
- **A smaller text recall** risks losing rare exact matches, such as a named recipe. Keep the clean-up in step 1, so the BM25 head stays precise.
- **Preview parameters** carry no SLA and may change shape. Pin the API version and test before every upgrade.
- **Choose differently** for a structured catalogue: filter on dish type and use vectors only to rank.

#### Follow-up question and quick answer

> **Follow-up:** Would `postFilter` give better results here?
>
> **Quick answer:** No. It filters after taking `k`, so the 50 candidates shrink further, and `strictPostFilter` (preview) returns at most `k`. Keep `preFilter`, so the vector leg's 50 are all vegan.

> 🔗 **Go deeper:** [Hybrid search: run both, fuse the ranks](#rag-hybrid-rerank/h-hybrid-search-run-both-fuse-the-ranks) · [Vector search with filters: pre vs post](#azure-semantic-search/h-vector-search-with-filters-pre-vs-post) · [Measuring the gains: a small golden set](#rag-hybrid-rerank/h-measuring-the-gains-a-small-golden-set)

### Q770. Semantic ranker cannot reach position 70

> **Scenario.** A B2B industrial-parts distributor turns on the semantic ranker over hybrid results, and relevance for catalogue queries gets worse: the best match often sits around position 70 after fusion. Why can the ranker not rescue it, how do you prove it with `debug` output, and do you fix recall upstream or add a Cohere reranker?

#### Architectural answer

**1. Root cause / core challenge**

The semantic ranker is a second stage with a fixed window. Learn is explicit:

- Only the top 50 results of the BM25 or RRF ranking go on to semantic ranking.
- The ranker can't re-run the query over the corpus.
- For each document it builds a summary of up to about 2,048 tokens from the "title", "keywords" and "content" fields of the semantic configuration, in that priority order.

A best match at fused position 70 is invisible to the ranker, so no ranker setting can promote it.

Relevance got *worse* because of the kind of content. Learn says the models work best on prose. Catalogue records are terse: a part code, a thread size, a material grade. Among the 50 candidates, the ranker prefers the ones that read well, such as installation guides and accessory bundles, over spec-dense exact parts. Fusion had already buried the right part. Typical causes are a long marketing `description` field driving BM25, and vectors built from boilerplate that makes every M12 fitting look alike.

**How to prove it:**

1. **Find the ceiling.**
   - Take a judged set of catalogue queries (illustrative: 300).
   - Run each query *without* `queryType: "semantic"`, at `top: 200`, and record the fused rank of the judged best part.
   - The share of queries with that rank above 50 is the ranker's hard ceiling. A median near 70 settles the argument.
2. **Find the leg that failed.** Add `debug: "vector"`. Each result's `@search.documentDebugInfo.vectors.subscores` holds the text `searchScore` (BM25) and, for each vector query, its RRF `searchScore` and `vectorSimilarity`, all *before* fusion. If the right part has a low BM25 score and no vector entry, the text leg buried it, and the part never made the vector leg's top `k`.
3. **Check what the ranker read.** Run with `debug: "semantic"` and check which configured fields fed the summary. The detail returned differs between API versions, so check the current shape.

**2. Production architectural fix**

1. **Mitigate.** Turn the semantic ranker off for catalogue-shaped queries (codes, dimensions, grades), and keep it for questions written in prose.
2. **Fix recall upstream. This is the durable fix.**
   - Add a scoring profile with text weights on `partName`, `partCode` and `attributes`, and set `searchFields` so that marketing copy doesn't dominate BM25.
   - Rebuild the vector input as "name + key attributes + short spec", not the brochure text.
   - Tune vector `weight` and `k` (at least 50) against the judged set.
   - Re-order the semantic configuration: put the part name in title, attributes in keywords, and the short spec in content.
   - Avoid query rewrite here. It is preview, and Learn warns it can drop exact product codes.
3. **If the right part reliably sits between 50 and 200, add an external reranker.**
   - Use a Cohere rerank model from the Foundry catalogue: Rerank 4.0 is offered there, and Cohere also lists v5. Check what your region offers.
   - Rerank the top 150–200 fused results. Cohere recommends formatting structured records as YAML, which suits spec sheets.
   - Choose the depth from the recall-at-depth curve measured in step 1 of the proof, not by instinct.
4. **Guardrail.** Track recall@50 of the fused list per query class, because it is the ceiling for any 50-document ranker. Alert when it drops after an index or model change.

**3. Key trade-offs**

| Option | Helps when | Cost |
|---|---|---|
| Upstream recall fix | Best match sits beyond 200 or varies | Relevance-engineering time, possibly a re-index |
| Semantic ranker | Prose content, best match already in top 50 | Billed per query; fixed 50 window |
| Cohere over 150–200 | Best match sits at 50–200 | Extra network hop, latency that grows with depth, per-call charges, another model to govern |

Any reranker is bounded by its candidate pool, so fix recall first and rerank second.

#### Follow-up question and quick answer

> **Follow-up:** Can you just set `top` to 100 so the semantic ranker sees position 70?
>
> **Quick answer:** No. `top` changes what is returned, not the ranker's window: only the first 50 are reranked, and items 51–100 keep their fused order below them. Only better fusion, or an external reranker with a deeper window, reaches position 70.

> 🔗 **Go deeper:** [Two-stage retrieval: a fast net, then a careful eye](#rag-hybrid-rerank/h-two-stage-retrieval-a-fast-net-then-a-careful-eye) · [Q339. Cup-final fan-out hits semantic ranker limits](#sa-m07/h-q339-cup-final-fan-out-hits-semantic-ranker-limits) · [Scoring profiles and boosts](#azure-semantic-search/h-5-scoring-profiles-and-boosts)

### Q771. Fixed 50/50 sparse-dense weighting in Pinecone

> **Scenario.** A SaaS vendor's Pinecone support search adds sparse vectors for hybrid retrieval with a fixed 50/50 sparse-dense weighting. Error codes and product SKUs still miss, and conceptual questions now rank worse than before. How do sparse and dense score scales interact, and do you tune the weighting per query type, fuse by rank, or rerank?

#### Architectural answer

**1. Root cause / core challenge**

A 50/50 alpha splits the *query vectors* 50/50. It does not split the *score* 50/50. In Pinecone's single hybrid index (the legacy Vectors API, `dotproduct` metric only), the weighting is applied by "scaling the query vectors before sending them to the index". So the score is `0.5 × dense·dense + 0.5 × sparse·sparse`. The two dot products live on different scales:

- **Dense.** With normalised embeddings, scores sit in a narrow band, often a few hundredths apart for the top results.
- **Sparse.** Learned sparse weights from a model such as `pinecone-sparse-english-v0` (built on DeepImpact) are unbounded. They grow with query length and term weight, and their spread differs from one query to the next.

This breaks the search in two ways:

- **Conceptual questions.** The sparse term varies by whole units while the dense term varies by hundredths. Documents that happen to repeat query words win, and the semantic signal is drowned out.
- **Codes and SKUs.** A learned sparse model is likely to split an error code into sub-word pieces that sibling codes share, weighted by the model rather than matched exactly. Adding sparse vectors never created an exact-match path.

**How to prove it:**

- Log the dense and sparse dot products separately on a judged query set; the sparse term sets the order on conceptual queries.
- Call the sparse model with `return_tokens` set to true on a few codes, and look at the fragments it produces.

**2. Production architectural fix**

1. **Label the traffic.** Sample about 1,000 logged queries and tag each one: code or SKU, conceptual, or mixed. Judge the top 10 for each tag.
2. **Build an exact path for identifiers.** Store codes and SKUs as normalised keyword fields: upper case, separators stripped, and aliases added. A query that matches an identifier pattern runs as an exact filter or a BM25 full-text search on that field. Pinecone's current Documents API offers BM25 full-text search and text-match filters, and its sparse model page now points general text retrieval to full-text search. Check the Documents API's status and API version before you migrate.
3. **Fuse by rank, not by score.** Run dense and lexical as separate searches, then merge them with RRF on the client. Pinecone calls the scales "different, incomparable", and in the Documents API each request scores by one type, so client-side fusion is the documented pattern.
4. **Weight by query class.** Apply RRF weights per tag. For example, codes might use lexical 3 and dense 1, conceptual queries lexical 1 and dense 2, and mixed queries equal weights. These numbers are illustrative: tune them on the judged set, not by feel.
5. **Rerank the fused top 50.** Pinecone hosts rerankers such as `bge-reranker-v2-m3` and `cohere-rerank-4-fast`. A cross-encoder reads the query and passage together, which fixes ordering within the shortlist. It cannot fix recall, which is why step 2 comes first.
6. **Guardrail.** Run the judged set in CI. Any change to weights, models or tokenisation must hold recall at 10 per tag, not just on average.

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

- **Tuning alpha per query** keeps a single index and a single call. But it still adds scores on scales that drift as the corpus and the model change, so you have to re-tune it often.
- **RRF** throws away score margins: a near-tie and a landslide count the same. It is robust, but it can promote a weak second leg.
- **The reranker** gives the biggest gain in ordering, but adds latency and cost per call. Keep its depth small and its input short.
- **Two searches per query** cost more read units; skip the dense leg for obvious codes.

#### Follow-up question and quick answer

> **Follow-up:** Why not normalise both scores with min-max and keep a convex combination?
>
> **Quick answer:** Min-max on each query depends on whatever happens to be the worst result in that result set, so the same document's weight changes from one query to the next. It can work if you calibrate it on judged data, but RRF, or a reranker on top, gives you stable behaviour with fewer moving parts.

> 🔗 **Go deeper:** [Why dense vectors miss codes and acronyms](#rag-hybrid-rerank/h-why-dense-vectors-miss-codes-and-acronyms) · [Hybrid search: run both, fuse the ranks](#rag-hybrid-rerank/h-hybrid-search-run-both-fuse-the-ranks) · [Dense vs sparse vectors](#rag-embeddings-indexes/h-dense-vs-sparse-vectors)

### Q772. Language analysers for Arabic and Japanese hybrid

> **Scenario.** A Gulf airline's help centre runs hybrid search with the standard English analyser on every field. Arabic and Japanese queries lean almost entirely on the vector leg, and BM25 noise pushes good answers down. How do you design language-specific fields and analysers, does the semantic ranker help, and when do you drop the lexical leg?

#### Architectural answer

**1. Root cause / core challenge**

An analyser decides what a "term" is, and an English analyser gets that wrong for both languages:

- **Japanese.** It has no spaces between words. Learn's own example is a Japanese sentence that a language-agnostic analyser "would likely analyze ... as one token". Whatever tokens come out don't line up with the words in the query.
- **Arabic.** Words carry attached articles and prefixes, and there are spelling variants: alef forms, taa marbuta and diacritics. Without Arabic normalisation and stemming, the same word written two ways never matches.

So BM25 matches on fragments or misses entirely. **RRF then makes this worse.** It fuses by rank, so the text leg's rank 1 counts as much as the vector leg's rank 1, even when that lexical "match" is noise. Good vector hits lose places to documents that only shared a fragment.

**How to prove it:**

- Run the Analyze API on real queries with the current analyser and with `ar.microsoft` and `ja.microsoft`, and compare the tokens.
- Run judged queries with `debug` set to `vector` to see each leg's contribution, and measure NDCG for vector-only against hybrid, per language.

**2. Production architectural fix**

1. **Mitigate today.** For Arabic and Japanese traffic, raise the vector query's `weight`. Azure AI Search weights vector queries, not the text leg, so this is the lever. Or temporarily send those languages as vector-only queries with the semantic ranker on. Keep English unchanged.
2. **Add a field per language.** Create `content_ar` with `ar.microsoft` (or `ar.lucene`) and `content_ja` with `ja.microsoft` (or `ja.lucene`). The language analyser must go in the `analyzer` property: `indexAnalyzer` and `searchAnalyzer` don't accept one. You can't change the analyser on an existing field, but adding new fields doesn't need a rebuild, so backfill them through the indexer.
3. **Choose the analyser by testing.** Learn says Microsoft analysers lemmatise and recognise entities, while Lucene ones are faster. Indexing with Microsoft analysers is on average two to three times slower, and query speed is hardly affected. Compare both on your own judged set.
4. **Route at ingestion and at query time.** Detect each document's language at ingestion (the Language Detection skill) and write the text only to the matching field. At query time, take the language from the UI locale, falling back to detection, and set `searchFields` to that field. Arabizi and mixed-script queries deserve their own test slice.
5. **Keep one multilingual vector field** if your embedding model is genuinely multilingual. Check its recall for each language rather than assuming it.
6. **Semantic ranker.** Its models are multilingual, and you can define one semantic configuration per language and pick it with `semanticConfiguration`. It helps with ordering. But it only reranks the top 50 of the fused list, so it cannot bring back an answer that noise has already pushed below 50.
7. **When to drop the lexical leg:**
   - The language has no supported analyser.
   - Queries are long natural-language questions.
   - Judged hybrid NDCG is lower than vector-only for that language.

   Keep BM25 wherever identifiers matter, such as flight numbers, booking references and fare codes. Put those in a language-neutral keyword field that always takes part.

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

- **Fields per language** multiply index size and indexing time, and Microsoft analysers make indexing slower. Index only the languages you actually serve.
- **Detecting the query language** gets short queries wrong. Prefer the UI locale, and fall back to searching all language fields when confidence is low.
- **Going vector-only** gives up exact matching and leans on one embedding model. Keep the identifier field in every query.
- **An index per language** instead isolates BM25 statistics and makes each easier to tune, at the cost of more indexes to run.

#### Follow-up question and quick answer

> **Follow-up:** One article has Arabic and English versions. Should they be one document or two?
>
> **Quick answer:** Make them one document with language fields when the versions are maintained together, so you get one key and one set of permissions. Make them two documents when they change independently or need their own freshness. In both cases, filter or route by language so that an English hit never outranks the Arabic version for an Arabic speaker.

> 🔗 **Go deeper:** [Keyword search (full text)](#azure-semantic-search/h-1-keyword-search-full-text) · [Hybrid search](#azure-semantic-search/h-3-hybrid-search) · [Reranking: the expert second opinion](#azure-semantic-search/h-4-reranking-the-expert-second-opinion)

### Q773. Hybrid search moved to Cosmos DB RRF

> **Scenario.** To retire a service, a games publisher moves hybrid search from Azure AI Search to Azure Cosmos DB for NoSQL with `ORDER BY RANK RRF(...)`. Fused rankings now differ, and RU cost per query climbs sharply on its largest partitions. What changed in fusion and cost, and how do you compare both side by side?

#### Architectural answer

**1. Root cause / core challenge**

Both use RRF, but almost every input to it changed.

- **Text analysis.** AI Search used a Lucene or Microsoft analyser; Cosmos DB uses its own tokenisation, stemming and stop words, set per path in the full-text policy, and its FAQ warns results can differ for exactly these reasons. Non-English languages are in early preview, with stop-word removal for English only.
- **BM25 statistics.** By default, AI Search computes statistics within each shard (`scoringStatistics` is local). The Cosmos .NET SDK runs a global statistics query over the whole container, "regardless of any partition key filters". The same term gets a different IDF in each.
- **Depth and weights.**
  - AI Search fuses the vector leg's `k` with up to 1,000 text matches (`maxTextRecallSize`, preview), uses RRF constant 60, and can weight only vector queries.
  - Cosmos takes a weights array for every component. Its docs don't publish the RRF constant or how deep each component goes, so treat both as unknown until you measure.
- **No L2 ranker.** If the old service applied the semantic ranker, that step is gone. Cosmos DB's Semantic Reranker is listed as preview on Learn.

**Cost.** Per the .NET SDK source, the hybrid pipeline runs a global statistics query (document and term counts) on every physical partition, then one ranked component query per scoring function, each fanned out, and fuses on the client. RU grows roughly with physical partitions × components × matching documents. The FAQ names selectivity, indexed terms, document count and physical partitions as cost drivers, and warns that long phrases in `FullTextScore` are expensive. Your largest partitions hold the most matches for common words such as "patch".

**How to prove it:** record `RequestCharge` and query diagnostics for each query, and compare runs that use the partition key filter with runs that don't.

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
   - Split phrases into individual keywords.
   - Pass the partition key, such as the game title, wherever the user's context allows.
   - Narrow the candidates with a `WHERE FullTextContainsAny(...)` filter.
   - Lower `TOP`.
2. **Scope the statistics.** The .NET SDK gained a `FullTextScoreScope` option on `QueryRequestOptions` (local or global) in early 2026. Local computes BM25 statistics only over the partition keys you target, which removes the container-wide statistics fan-out. Check that your SDK version includes it.
3. **Tune weights on judged data.** They reorder only what each leg fetched; they can't recover a missed document.
4. **Compare both engines side by side.**
   - Freeze about 500 logged queries (illustrative), stratified by title, language and query type, with graded judgements.
   - Run each leg on its own in both engines (BM25 only, vector only), then fused.
   - For each leg and the fusion, record NDCG at 10, recall at 50, overlap at 10, p95 latency and cost per query (RU on Cosmos).
   - Set `scoringStatistics` to global in AI Search, so you compare the analysers rather than the statistics.
5. **Guardrail.** Run the judged set in CI and alert on RU per query by partition key. The Cosmos vector policy and vector index can't be changed once created, so settle them before the full load.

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
| Stay on Cosmos | One fewer service; data, filters and search in one store | Higher RU per search on large containers; fewer ways to tune relevance |
| Local statistics | Cheaper, and scores reflect the title in scope | Scores aren't comparable across titles |
| Keep AI Search for heavy traffic | Analysers, the semantic ranker, predictable cost per search unit | The service you wanted to retire stays |

#### Follow-up question and quick answer

> **Follow-up:** Fused results differ by 30% at position 10 but NDCG is equal. Do you block the migration?
>
> **Quick answer:** No. Overlap measures difference, not quality. Block only if graded NDCG or recall falls beyond your agreed tolerance on any slice, especially exact-title and non-English queries.

> 🔗 **Go deeper:** [Cosmos DB for NoSQL](#azure-semantic-search/h-cosmos-db-for-nosql) · [Q656. Orders keyed by ID fan out for every customer](#sa-m14/h-q656-orders-keyed-by-id-fan-out-for-every-customer) · [Measuring search quality](#azure-semantic-search/h-measuring-search-quality)

### Q774. Rerank depth, skips and payback

> **Scenario.** An insurance price-comparison site adds a cross-encoder reranker over the top 200 hybrid results and lifts NDCG by 9 points. But p95 latency rises from 180 ms to 1.6 s, and the reranker now costs more than search itself. How do you choose rerank depth and which queries to skip, and does the gain pay?

#### Architectural answer

**1. Root cause / core challenge**

A cross-encoder runs one full transformer pass for each (query, document) pair. So its compute, and roughly its latency, grow with **depth × tokens per pair**. At a depth of 200, the reranker accounts for about 1.42 s of the 1.6 s p95. Two hidden inefficiencies sit behind that:

- **Most of the 200 candidates never matter.** The 9-point gain comes almost entirely from documents already ranked near the top of the hybrid list. Positions 100 to 200 rarely contain the answer, but they cost as much to score as positions 1 to 10.
- **Every query pays the same.** Navigational queries ("log in", "renew my policy") and exact ones (an insurer's name, a policy reference) already had their best answer at rank 1, so reranking them only adds latency.

**How to prove it:**

- Draw a **recall-at-depth curve**. For every judged query, find the first-stage rank of each document that ends up in the reranked top 10. Plot the share captured at depth 10, 20, 50, 100 and 200.
- Measure NDCG for each query class (navigational, exact, exploratory) with and without reranking.

**2. Production architectural fix**

1. **Cut the depth to the knee of the curve.** If, say, 97% of the gain comes from depth 40 (illustrative), rerank 40. Latency for that step falls roughly in proportion, from about 1.42 s to about 0.3 s. Batching keeps it from being perfectly linear, so measure the real number.
2. **Shorten the pairs.** Send the title plus a 200 to 300 token summary of each document, not the full document. Longer input means a longer forward pass.
3. **Route.** A cheap classifier, using patterns and a small model, sends navigational and exact queries straight from hybrid to the page. Also skip reranking when the first stage is confident, for example a large score margin between ranks 1 and 2 or an exact field match.
4. **Cache.** Comparison-site queries repeat heavily ("young driver car insurance"). Cache reranked results by normalised query and filters, with a short TTL so prices and availability stay fresh.
5. **Use a cheaper ranker where it is good enough.**
   - The Azure AI Search semantic ranker is built in, reranks a fixed top 50 and needs no GPU fleet.
   - A smaller or "fast" cross-encoder variant may also do.
   - Test each against the current model on the judged set.
6. **Prove the payback with an A/B test, not offline NDCG.** Run arms at depth 0, 20, 40 and 200. Measure quote starts, click-through on comparison results and abandonment, along with p95 latency. Value of the reranker = (gain in conversion × value per quote) − (rerank cost + revenue lost to latency). Present this per 1,000 searches, using finance's own figures.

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

- **Shallower depth** gives up a little NDCG on hard queries. The recall curve tells you how much.
- **Skipping queries** risks misrouting, and a wrong "exact" label shows a worse page. Log how often each class is rerouted and sample those queries.
- **Caching** can serve stale ranks after a price update. Key the cache on the catalogue version.
- **A cheaper ranker** may lose some of the 9 points. Accept that if the A/B conversion result holds.
- If finance values each NDCG point less than the latency it costs, keep reranking only on high-intent journeys.

#### Follow-up question and quick answer

> **Follow-up:** Could you hide the latency by showing hybrid results first and reranking in place?
>
> **Quick answer:** Yes, for long result pages, but reordering items in front of the user hurts trust and makes clicks noisy on a comparison site. Prefer a smaller depth and a cache. Use progressive reranking only below the fold, where moving items doesn't disrupt what the user is reading.

> 🔗 **Go deeper:** [Two-stage retrieval: a fast net, then a careful eye](#rag-hybrid-rerank/h-two-stage-retrieval-a-fast-net-then-a-careful-eye) · [Q339. Cup-final fan-out hits semantic ranker limits](#sa-m07/h-q339-cup-final-fan-out-hits-semantic-ranker-limits) · [Latency budgets](#azure-semantic-search/h-latency-budgets)

### Q775. Hub listings from padded descriptions

> **Scenario.** A second-hand goods marketplace finds that a handful of sellers' listings appear in the top 10 for thousands of unrelated vector queries, after those sellers padded their descriptions with long, generic text. What property of high-dimensional search are they exploiting, and how do you detect and defend against this ranking abuse?

#### Architectural answer

**1. Root cause / core challenge**

The sellers are exploiting **hubness**. In high-dimensional spaces, the count of how often each point appears in other points' k-nearest-neighbour lists (its *k-occurrence*) becomes heavily skewed. A few "hub" points turn up as near neighbours of a large share of queries. Radovanović et al. showed this is an inherent property of high-dimensional data, and that points near the centre of the distribution tend to become hubs.

Padding manufactures a hub:

- **Mean-pooled embeddings average every token.** A listing that is mostly generic text ("great condition, fast delivery, perfect for home, office, gift...") embeds close to the centroid of the whole catalogue.
- **A vector near the centroid is moderately similar to almost every query.** For queries with no strong specific match, that is enough to reach the top 10.
- **The item's real content is diluted, not removed,** so it still ranks for its own category as well.

This is an attack on ranking integrity, not a bug in the engine. Any pure-vector top-k is exposed to it.

**How to prove it:** replay a sample of real queries, say 50,000 (illustrative), and compute each listing's k-occurrence at k = 10. Hubs are the long right tail. Confirm with behaviour: impressions are high but click-through on unrelated queries is near zero, and the listing's vector sits unusually close to the catalogue mean.

**2. Production architectural fix**

1. **Contain.**
   - Demote listings with abnormal k-occurrence.
   - Cap results at two listings per seller in each top 10. Do this in the application: fetch the top 50, then apply diversity rules.
   - Send flagged sellers to trust-and-safety review.
2. **Control what gets embedded.**
   - Embed the title, category and structured attributes, plus the first few hundred tokens of the description.
   - Strip boilerplate with a phrase list maintained by trust and safety.
   - For long text, chunk it and score each listing by its best chunk, collapsed to one result per listing, so padding can't raise the score.
3. **Reduce hubness in scoring.** Choose one of these and validate it on judged queries:
   - **Centring:** subtract the catalogue mean and re-normalise before indexing and querying. This is a new vector space, so re-index everything.
   - **A CSLS-style penalty** applied at rerank: score = 2·cos(q, x) − r(x), where r(x) is the item's average similarity to its nearest sample queries. Precompute r(x) as a field.
4. **Let lexical and pairwise signals vote.**
   - BM25's length normalisation (`b` defaults to 0.75 in Azure AI Search) penalises long padded text instead of rewarding it.
   - A cross-encoder or the semantic ranker judges each query against the document, not against geometry, so a generic description scores low.
5. **Policy and monitoring.**
   - Listing rules: the description must describe the item. Repeat offences lead to sanctions.
   - Publish a nightly k-occurrence report by seller, and alert when the distribution's skew jumps.
   - Keep the detector's thresholds private, so sellers can't tune against them.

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

- **Seller caps** cut abuse but also hurt honest large sellers. Apply them to unrelated or low-intent queries rather than everywhere.
- **Centring and CSLS** need re-indexing or an extra rerank feature, and they can shift relevance for legitimately broad items such as "bundle" listings.
- **Truncating descriptions** loses genuine detail on long listings. Best-chunk scoring keeps that detail without rewarding bulk.
- **Behavioural demotion** responds to the problem but needs traffic first, and can be gamed with fake clicks. Pair it with click-fraud controls.

#### Follow-up question and quick answer

> **Follow-up:** Would switching to a bigger embedding model fix this?
>
> **Quick answer:** Not reliably. Hubness comes with high dimensionality and pooling, and a larger model can make it stronger. Fix what goes into the embedding, add pairwise reranking and diversity, and monitor k-occurrence whatever model you use.

> 🔗 **Go deeper:** [Q337. Fourteen regional copies crowd out the answer](#sa-m07/h-q337-fourteen-regional-copies-crowd-out-the-answer) · [What an embedding is, geometrically](#rag-embeddings-indexes/h-what-an-embedding-is-geometrically) · [How BM25 works](#rag-hybrid-rerank/h-how-bm25-works)

## Metadata filtering, multi-tenancy and access security (Q776–Q784)

### Q776. pgvector filters starve HNSW results

> **Scenario.** A classifieds site filters pgvector similarity search by town and category. Queries for small towns return 3 results instead of 20, sometimes none, although hundreds of matching listings exist. Why does filtering after an HNSW scan starve results, and do you use iterative index scans, partial indexes or partitioning?

#### Architectural answer

**1. Root cause / core challenge**

The HNSW index doesn't know about the `WHERE` clause. An HNSW index scan returns the `hnsw.ef_search` nearest candidates (40 by default). The executor then drops every row that fails `town_id = … AND category_id = …`. If a small town holds 0.05% of listings (illustrative), you expect about 40 × 0.0005 = 0.02 matching rows among those 40 candidates. The planner picked HNSW because `ORDER BY embedding <=> $1 LIMIT 20` looks cheap. It cannot see that the filter will discard almost everything.

**Check the version.** Iterative index scans arrived in pgvector 0.8.0 and are **off by default** in 0.8.x. pgvector 1.0.0 (released 2026-12-08) turns them on by default for HNSW. But the flexible server extensions page lists `vector` **0.8.7** for PostgreSQL 13–19. So on Azure today you must switch them on yourself.

How to prove it:

- `EXPLAIN (ANALYZE, BUFFERS)` shows `Index Scan using listings_hnsw` with a large `Rows Removed by Filter` and `rows=3`.
- The same query with `SET LOCAL enable_indexscan = off` (exact search) returns all 20.
- `SELECT town_id, category_id, count(*) … GROUP BY 1,2` shows the long tail of rare combinations, which are exactly the failing ones.

```mermaid
flowchart LR
  Q["Query: town plus category<br/>LIMIT 20"] --> H["HNSW scan<br/>ef_search 40"]
  H --> F["WHERE town and category<br/>removes 37 rows"]
  F --> R["3 rows returned"]
  H -.->|"iterative scan on"| I["Keep scanning until 20 rows<br/>or max_scan_tuples"]
  Q -.->|"rare combination"| B["B-tree on town, category<br/>exact sort by distance"]
```

**2. Production architectural fix**

1. **Mitigate with iterative scans.** Per transaction, `SET LOCAL hnsw.iterative_scan = strict_order` (or `relaxed_order`, which is faster but can return rows slightly out of distance order). The scan keeps going until the `LIMIT` is met. It stops early at `hnsw.max_scan_tuples` (20,000 by default) or at `work_mem` × `hnsw.scan_mem_multiplier` (1 by default).
2. **Know where iterative scans stop helping.** At 0.05% selectivity, 20,000 visited tuples yield only about 10 matches. Raising `max_scan_tuples` trades results for latency. The very rare filters need a different path.
3. **Rare filters go exact.** Add a B-tree on `(town_id, category_id)`. The pgvector README says exact indexes work well for conditions that match a low percentage of rows. Sorting a few hundred rows by distance is cheap and has perfect recall. Make the planner choose it:
   - run `ANALYZE`;
   - add `CREATE STATISTICS … (dependencies, mcv) ON town_id, category_id`, because town and category are correlated;
   - or route explicitly from the application, using a small count table refreshed nightly.
4. **Partial indexes for the few big categories.** If 15 categories carry most traffic, build `CREATE INDEX … USING hnsw (embedding vector_cosine_ops) WHERE category_id = 7` for each. The query predicate must match the index predicate exactly, or the planner ignores the index.
5. **Partition by region, not town.** Thousands of towns would mean thousands of partitions, so `LIST`-partition by region instead. Partition pruning shrinks each HNSW graph, so the town filter discards less. This is a table migration, so schedule it.
6. **Guardrail.** Add a synthetic check that runs a rare-town query per region every few minutes and alerts when it returns fewer rows than exact search. Gate any pgvector upgrade (the 1.0 default change) on that test.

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
| Iterative scan | One setting, no schema change | Tail latency grows as filters get rarer, and the scan is still capped |
| B-tree plus exact | Perfect recall for rare filters | CPU grows with the number of matching rows, so keep it under a threshold |
| Partial HNSW | Fast, full-quality results per category | One graph per value: memory, build time and write amplification |
| Region partitions | Smaller graphs and pruning | Migration work, and cross-region queries merge partitions |

#### Follow-up question and quick answer

> **Follow-up:** When flexible server offers pgvector 1.0, what could regress?
>
> **Quick answer:** 1.0 enables HNSW iterative scans by default. The upgrade notes warn that queries with a distance filter in the `WHERE` clause can slow down. Before upgrading, rewrite them as a materialised CTE with the distance filter outside it, or set `hnsw.iterative_scan = off` for that database.

> 🔗 **Go deeper:** [pgvector HNSW, iterative scans and pg_diskann](#rag-embeddings-indexes/h-7-postgresql-pgvector-hnsw-iterative-scans-and-pgdiskann) · [Vector search with filters: pre vs post](#azure-semantic-search/h-vector-search-with-filters-pre-vs-post) · [Filtered indexes](#db-indexing/h-filtered-indexes)

### Q777. Qdrant tenant filters without payload indexes

> **Scenario.** A recruitment SaaS on Qdrant filters every search by `tenant_id` and `job_status`. As the collection passes 50 million points, p95 latency climbs from 30 ms to 900 ms with CPU pinned. Which payload indexes are missing, how does filtered graph traversal break down, and how would you restructure the collection?

#### Architectural answer

**1. Root cause / core challenge**

Qdrant can only plan a filtered search well when the filtered fields have **payload indexes**. Without them, three things go wrong.

- **No cardinality estimate.** The planner can't tell that a tenant holds 8,000 of 50 million points. It can't take the cheap route: fetch that tenant's points from the payload index and score them with a full scan. Qdrant prefers a full scan when the estimated match set is below `full_scan_threshold` (in kilobytes).
- **No filter-aware edges.** Qdrant's filterable HNSW adds extra graph edges based on indexed payload values. The docs say those edges "can only be generated after payload index creation". Without them, a strict filter leaves most neighbours failing the condition, and in the docs' words the graph "starts to fall apart".
- **Expensive checks.** Each candidate's payload is read and checked one by one. That is CPU-heavy, and disk-heavy if payloads live on disk.

Growth is what pushed it over the edge. At 50 million points, a small tenant is a tiny fraction of the graph. So traversal visits huge numbers of nodes before it finds enough survivors, and CPU pins.

How to prove it:

- `GET /collections/{name}` shows an empty or partial `payload_schema`.
- Latency, grouped by tenant size, is worst for the smallest tenants.
- The same query for a tiny tenant becomes fast once its points are fetched through an index (see step 1 below).

**2. Production architectural fix**

1. **Add the indexes now.**
   - `tenant_id` gets a `keyword` index with `is_tenant: true` (available since v1.11). It co-locates each tenant's vectors in storage.
   - `job_status` gets a `keyword` index.
   - Cardinality-based planning improves at once. The extra HNSW edges do **not** appear until the graph is rebuilt, because Qdrant says payload indexes created after ingestion need an HNSW rebuild.
2. **Rebuild properly, behind an alias.**
   - Create a new collection and define its payload indexes before loading any data.
   - Searches are always within one tenant, so set `hnsw_config` to `m: 0, payload_m: 16`. This skips the global graph and builds per-tenant links instead. The docs note that `m: 0` is not exact search.
   - Bulk-load, wait for status green, then switch the alias atomically.
3. **Separate the whales.**
   - Use tiered multitenancy (v1.16+): small tenants share a fallback shard, and large ones get dedicated shards through user-defined sharding.
   - The docs suggest promoting a tenant at about 20,000 points, and no more than a thousand dedicated shards per cluster.
4. **Mid-selectivity filters.** Test ACORN (a per-query option since v1.16) where the planner still routes through the graph. It costs extra work per query, so measure it.
5. **Guardrails.**
   - Turn on strict mode (v1.13+) with `unindexed_filtering_retrieve: false`, so filters on unindexed fields fail fast instead of degrading quietly.
   - Keep the collection schema as code in CI.
   - Track a per-tenant latency SLO.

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

- **`m: 0` removes the global graph.** Cross-tenant search (internal analytics, de-duplication) needs another path, or a separate collection.
- **A rebuild costs** a full re-ingest, double storage during the switch, and optimiser CPU. Run it off-peak behind the alias.
- **Dedicated shards** isolate noisy tenants but use real resources. The fallback shard must still fit every small tenant within one shard's capacity.
- **Payload indexes use RAM.** Index only the fields you filter on.

#### Follow-up question and quick answer

> **Follow-up:** A tenant grows from 5,000 to 3 million points in a month. What happens?
>
> **Quick answer:** In the fallback shard, its points compete with every small tenant, and its per-tenant graph grows within that shard. Watch per-tenant point counts and promote the tenant to a dedicated shard once it passes your threshold. The docs describe moving it out of the fallback shard, so request routing follows without code changes.

> 🔗 **Go deeper:** [Multi-tenancy: three ways to share an index](#rag-memory-security/h-multi-tenancy-three-ways-to-share-an-index) · [Q649. Whale tenant pins one node despite rebalancing](#sa-m13/h-q649-whale-tenant-pins-one-node-despite-rebalancing) · [Choosing where vectors live](#rag-embeddings-indexes/h-choosing-where-vectors-live)

### Q778. Choosing the vector filter mode by selectivity

> **Scenario.** An online furniture retailer applies a highly selective brand filter to vector queries in Azure AI Search. In post-filter mode some queries return 2 results instead of 10; in pre-filter mode others slow down badly. How do you choose the filter mode by selectivity, and how do you measure the trade-off before changing the default?

#### Architectural answer

**1. Root cause / core challenge**

Each `vectorFilterMode` value fails in a predictable way.

- **`postFilter`.** Each shard runs HNSW without the filter, takes its local top `k`, removes non-matching brands, and merges the rest. A brand that is 0.02% of the catalogue (illustrative) rarely appears among a shard's nearest 10, so you get 2 results.
- **`preFilter`.** The filter is applied *during* traversal, and the graph keeps expanding until `k` matches are found. It guarantees `k` results if they exist. But with a very selective filter it walks much of the graph. Microsoft's own benchmark (1 million vectors, 1,536 dimensions) found pre-filtering about seven times slower once the filter kept less than 2% of documents.
- **`strictPostFilter`** is **preview**. It filters only the global top `k`, so it is the most likely to return nothing. Microsoft positions it for faceted navigation. It is wrong here.

Also check the default. `preFilter` is the default only for indexes created after about 15 October 2023. Older indexes default to `postFilter` and must be recreated to use `preFilter`.

How to prove it:

- Log, per query, the brand's document count (one `$count` query with only the filter, or facet counts), the returned count and the duration.
- Plot latency and "returned less than requested" against selectivity. The two failure modes sit at opposite ends of the same axis.

**2. Production architectural fix**

1. **Build the measuring harness first.**
   - Take about 1,000 real queries from logs, stratified into selectivity buckets (illustrative: under 0.1%, 0.1–2%, 2–30%, over 30%).
   - Get ground truth for each by running it with the filter and `"exhaustive": true`. That is exact KNN.
   - Replay against a copy of the index on the **same tier, partitions and replicas** as production, because shard count changes both modes.
   - Record recall@10, the rate of under-filled pages, p50/p95 latency and search-unit CPU at peak QPS.
2. **Pick a mode per bucket, from the data.** The typical result:

   | Bucket | Mode |
   |---|---|
   | Rarest | `preFilter` plus `exhaustive: true`. The docs suggest exhaustive search when a filter has very few matches, and scoring a few hundred vectors is cheap. |
   | Middle | `preFilter`, the recall-safe default. |
   | Broad (over 30%) | `postFilter` with a larger `k` (for example 50) and `top: 10`. Post-filtering is faster here, and a broad filter rarely starves the page. |

3. **Route in the query builder.**
   - Keep a brand-count cache refreshed from facet counts.
   - Set `vectorFilterMode`, `k` and `exhaustive` from the bucket.
   - Release behind a flag to a share of traffic, and compare against the harness.
4. **Guardrails.**
   - Put the under-filled-page rate on a dashboard.
   - Add canary queries for the five rarest brands.
   - Rerun the harness before any change to the default, a partition change or a re-index.

```json
// shape only - check the current docs
{ "filter": "brand eq 'b-4412'",
  "vectorFilterMode": "preFilter",
  "vectorQueries": [{ "kind": "vector", "fields": "contentVector",
     "vector": [0.01, -0.02], "k": 10, "exhaustive": true }],
  "top": 10 }
```

**3. Key trade-offs**

- **Pre-filter everywhere** is correct but expensive on large indexes. The capacity cost shows up as extra replicas.
- **Post-filter with a big `k`** keeps latency flat, but recall still depends on luck. Raising `k` raises cost almost linearly.
- **Exhaustive for rare filters** is exact and cheap only while the filtered set stays small. Cap it by count.
- **Routing adds** a cache and per-query logic, and needs a test harness that you keep running.

#### Follow-up question and quick answer

> **Follow-up:** Why not keep `postFilter` and just raise `k` for rare brands?
>
> **Quick answer:** If the brand is uncorrelated with the query, you expect about `k` × selectivity matches. At 0.02% you would need `k` of roughly 50,000 per shard to expect 10, which costs more than pre-filtering. Correlation helps, but you can't count on it.

> 🔗 **Go deeper:** [Vector search with filters: pre vs post](#azure-semantic-search/h-vector-search-with-filters-pre-vs-post) · [Pre-filtering vs post-filtering](#rag-chunking/h-pre-filtering-vs-post-filtering) · [Measuring the gains: a small golden set](#rag-hybrid-rerank/h-measuring-the-gains-a-small-golden-set)

### Q779. Pinecone tenant leak from a missing filter

> **Scenario.** A contract-intelligence SaaS keeps 4,000 customers in one Pinecone index, separated by a `tenant` metadata filter. A new code path that forgot the filter showed one customer's contract clauses to another. Do you move to a namespace per tenant, an index per tenant or enforced filters, and how do you make isolation provable?

#### Architectural answer

**1. Root cause / core challenge**

Isolation was a **convention, not a boundary**. A metadata filter is an optional query argument. Every caller, in every code path, had to remember it, and the new path didn't. The developer made an easy mistake that the design made possible.

There is also a cost angle. Pinecone's multitenancy guide notes that with metadata filtering, "searches scan the entire namespace regardless of filters". Search cost scales with namespace size: 1 RU per GB in the guide's example. So each tenant pays to search everyone's vectors.

How to scope the breach:

- From application logs, list the queries on the new path, the caller's tenant, and the IDs and `tenant` metadata of what came back.
- Any result where the returned tenant differs from the caller's tenant is a disclosure.
- If you didn't log result IDs, say so to the DPO. The scope then rests on replaying queries, which is weaker evidence.

**2. Production architectural fix**

1. **Contain.**
   - Disable the path.
   - Add a post-retrieval assertion that drops and alerts on any result whose `tenant` differs from the caller's.
   - Start the breach process (under UK or EU GDPR, assess the 72-hour regulator notification).
2. **Namespace per tenant.**
   - Pinecone recommends one namespace per tenant. Every read and write targets exactly one namespace, and namespaces are stored separately, which the docs call physical isolation.
   - 4,000 tenants fit easily: serverless limits are 100 namespaces per index on Starter, 100,000 on Standard and 1,000,000 on Enterprise.
   - Migrate by dual-writing, backfilling each tenant from your source store, comparing per-tenant counts, then switching reads.
   - Offboarding becomes "delete the namespace".
3. **Close the default-namespace trap.** A query that omits the namespace goes to the default namespace (`__default__` in the API; older SDKs use `""`). Never write there, and alert if its vector count is ever non-zero. A forgotten namespace then returns nothing: it fails closed.
4. **Index per tenant only for top tiers** that buy dedicated isolation, a separate region or separate keys. Index limits are 20 per project on Standard and 200 on Enterprise, so this can't be the default.
5. **Make the safe path the only path.**
   - Build a `TenantScopedIndex` from the validated token's tenant claim. Nothing else can construct it.
   - Ban the raw SDK outside the retrieval module with an architecture test.
   - Pinecone API keys are scoped to a project, not a namespace, so only the retrieval service holds a key.
6. **Make isolation provable.**
   - Seed a canary vector per tenant.
   - Continuously query every tenant's canary from every other tenant's scope, and alert on any hit.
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
| Enforced filter | Logical. One bug from a leak | Searches scan the whole namespace |
| Namespace per tenant | Physical, single-namespace reads | Cheaper per search. Cross-tenant analytics need another path |
| Index per tenant | Strongest | Index limits per project, many deployments to manage |

#### Follow-up question and quick answer

> **Follow-up:** The auditor asks you to prove no other leak happened in the past year. Can you?
>
> **Quick answer:** Only as far as your logs go. Without result IDs per query you can only show the absence of known bad paths, not the absence of leaks. From now on, canary results and per-query audit logs give you continuous evidence. State that limit honestly in the report.

> 🔗 **Go deeper:** [Leak tests: prove it, continuously](#rag-memory-security/h-leak-tests-prove-it-continuously) · [Multi-tenancy: three ways to share an index](#rag-memory-security/h-multi-tenancy-three-ways-to-share-an-index) · [Q334. Index projections drop the permission fields](#sa-m07/h-q334-index-projections-drop-the-permission-fields)

### Q780. OData tenant filter built from a header

> **Scenario.** A multi-tenant field-service SaaS builds its Azure AI Search OData filter by concatenating a tenant ID taken from a request header. A penetration tester widens results to every tenant with a crafted value. What is the vulnerability, and how do you build, enforce and test tenant filters so application code cannot get them wrong?

#### Architectural answer

**1. Root cause / core challenge**

There are two flaws stacked on top of each other.

1. **Broken trust.** The tenant came from a client-controlled header. Even without any injection, a caller could simply send another tenant's ID. Identity must come from something the server verified.
2. **Filter injection,** the same class as SQL injection. The value was pasted into an OData string literal without escaping or validation. Characters that end the literal let the caller append logic that turns the predicate into one that is always true. Microsoft's OData reference warns you to escape string constants from user input "especially when using filters to implement security trimming".

There is a subtler trap with `search.in`. Its value list is a single string split on delimiters (space and comma by default). An unvalidated value containing a delimiter therefore becomes several tenant IDs, even when quotes are escaped. Escaping alone is not enough: **validate the format**.

How to prove it:

- Reproduce the finding in a test environment.
- In application logs, find tenant headers that don't match the expected format, and count the distinct tenants in what they returned.

**2. Production architectural fix**

1. **Contain.**
   - Reject any tenant header at the gateway.
   - Hot-fix the builder to accept only a parsed GUID.
   - If clients ever held query keys, delete them, because a key holder can send any filter at all.
2. **Derive the tenant from the token.**
   - Validate the JWT's issuer, audience, signature and expiry.
   - Map the user to a tenant from your own membership store, or a custom claim you issue.
   - Never read it from a header, query string or body.
3. **One filter builder, typed and allow-listed.**
   - Use a `TenantId` value type that can only be parsed from a GUID and is formatted canonically.
   - Escape single quotes by doubling them anyway.
   - Always produce `tenant_id eq '…' and (…)`, with user filters built from allow-listed fields and operators in a structured request, never raw OData.
4. **Enforce it server-side.**
   - Only a search proxy holds **Search Index Data Reader**, through its managed identity.
   - Set `disableLocalAuth: true` so API keys are refused.
   - Add a private endpoint with public network access disabled.
   - Clients call the proxy, never Search.
5. **Stronger isolation where it pays.** Use an index per tenant for large customers. Where users are Entra identities, consider native document-level permission filtering: the user token goes in `x-ms-query-source-authorization`, and push ACL ingestion is GA in REST API `2026-10-01`.
6. **Tests.**
   - Unit tests feed every hostile character class (quotes, delimiters, parentheses, operators, Unicode look-alikes) and assert rejection.
   - Integration canary tests check that each tenant sees only its own canary.
   - An architecture test bans `SearchClient` outside the proxy.
   - A static-analysis rule flags string concatenation into `Filter`.
   - Retest with the penetration tester.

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

- **A proxy adds a hop and a service to run,** but it is the one place enforcement can be audited.
- **Typed builders limit how flexible client filters can be.** Exposing new filter fields becomes a code change, which is deliberate.
- **Native ACLs** remove custom code but tie you to Entra identities and to permission-sync freshness.
- **An index per tenant** is the strongest boundary, at the cost of index-count limits and operational sprawl.

#### Follow-up question and quick answer

> **Follow-up:** A support engineer must search across several tenants. How do you allow it safely?
>
> **Quick answer:** Use a separate, role-gated endpoint with just-in-time elevation. The tenant list comes from a server-side entitlement store, never the request. Validate each ID as a GUID, pass the list to `search.in` with an explicit delimiter such as `|`, and audit every call with the engineer's identity and the tenants searched.

> 🔗 **Go deeper:** [Tenant-filtered retrieval in Azure AI Search](#sec-owasp-llm/h-tenant-filtered-retrieval-in-azure-ai-search) · [Security trimming with group IDs, fail closed](#rag-memory-security/h-4-security-trimming-with-group-ids-fail-closed) · [Multi-tenant token validation checklist](#sec-entra-authz/h-template-2-multi-tenant-token-validation-checklist)

### Q781. BM25 statistics leaking across shared tenants

> **Scenario.** An HR-analytics SaaS shares one Azure AI Search index across 600 tenants with security filters. A customer notices its rare internal project code names rank oddly, and a review confirms BM25 term statistics span all tenants. What can leak through ranking, and when is an index per tenant worth the quota and cost?

#### Architectural answer

**1. Root cause / core challenge**

A security filter decides which documents come back. It does not decide which documents are **counted**. BM25 weights a match by inverse document frequency (how rare the term is) and average field length. Azure AI Search, now documented as Foundry IQ, computes those statistics over every document in a shard by default, or over all shards with `scoringStatistics=global`. Learn says plainly that `$filter` expressions, security filters and document-level permissions do not change them. Searchable fields marked `retrievable: false` contribute too.

The customer's code names rank oddly because other tenants' documents use the same tokens, so the terms are not rare in the shard. The same mechanism works in reverse, as a side channel:

- **Membership.** A tenant plants its own document containing a guessed term, queries it and watches `@search.score`. A lower score means other tenants' documents contain that term too. In HR data that might be a restructuring or acquisition code name.
- **Change and frequency.** Score shifts show when another tenant adds or deletes documents with that term, and roughly how many.

It is low-bandwidth, but real. Counts and facets are not part of the leak, because they reflect only the filtered documents.

**How to prove it.** In a copy of the index, add canary documents with a synthetic token to tenant A. Query with tenant B's filter, then toggle A's documents and record the score change. Then run an unfiltered admin query with a tenant facet on the real code names, to show how many tenants share each token.

**2. Production architectural fix**

1. **Narrow the channel now.**
   - The API tier strips `@search.score`, `@search.rerankerScore` and `@search.features` from responses.
   - Never forward `featuresMode` or `scoringStatistics`.
   - Never apply a fixed score threshold across tenants; Learn warns against comparing scores across tenants or filters.

   This narrows the channel but does not close it. In multi-term queries, the relative order of a tenant's own results can still move.
2. **Classify the tenants.** Tenants with sensitive vocabularies, regulated data or contractual isolation clauses get their own index. Learn's own rule: if scoring statistics must reflect only one tenant's content, store that content in a separate index.
3. **Do the quota arithmetic.**
   - S1 allows 50 indexes per service, and S2 and S3 allow 200 each.
   - S3 HD allows 1,000 indexes per partition, up to 3,000 per service, with a 100 GB maximum per index.
   - Serverless allows 10,000 indexes, but each index is capped at 10 GB, with 3 GB of vector index.
   - All 600 tenants as indexes means three S3 services, one S3 HD service or one Serverless service.
4. **Go hybrid.**
   - Long-tail tenants who accept a documented shared-statistics tier stay in the shared index.
   - Sensitive tenants move to their own index.
   - The few largest tenants get their own service.
   - A tenant-placement catalogue maps each tenant to a service and index. The trusted tier routes on it, using the tenant from the token, never from the client.
5. **Lock each index to its owner.** Give each workload identity **Search Index Data Reader** scoped to its single index, not to the service.
6. **Add a guardrail.** A nightly canary asserts that dedicated-index scores don't move when shared content changes. Contracts state what the shared tier doesn't isolate.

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
| Shared index, scores stripped | Cheapest, one schema | Side channel narrowed, not closed |
| Index per tenant on S3 HD | Tenant-scoped statistics, dense packing | No outbound shared private link; indexers run only in the multitenant environment and share 48 hours of runtime per day |
| Serverless | Up to 10,000 indexes | 10 GB per index; can't migrate to or from other tiers |
| Service per tenant | Full workload isolation | Highest cost per tenant; service quotas per region |

Small indexes also give noisier BM25 statistics, so relevance on tiny tenants can get worse even as isolation improves.

#### Follow-up question and quick answer

> **Follow-up:** Would switching to pure vector search remove the leak?
>
> **Quick answer:** Mostly, yes. Vector similarity and the semantic ranker score each query and document as a pair, without corpus-wide statistics. But HR users search for exact code names, which is where BM25 earns its place. In hybrid search, the text leg still feeds RRF, so its ranks carry the same signal. Isolation by index is the real fix.

> 🔗 **Go deeper:** [Multi-tenancy: three ways to share an index](#rag-memory-security/h-multi-tenancy-three-ways-to-share-an-index) · [How it works: BM25 in plain words](#azure-semantic-search/h-how-it-works-bm25-in-plain-words) · [Tenant-filtered retrieval in Azure AI Search](#sec-owasp-llm/h-tenant-filtered-retrieval-in-azure-ai-search)

### Q782. Tiered Qdrant isolation for clinics and hospital groups

> **Scenario.** A dental-practice software vendor serves 9,000 small clinics and 12 hospital groups from Qdrant. A collection per tenant exhausted memory with thousands of tiny graphs, while one shared collection lets the big tenants dominate latency. How do you design tiered isolation with tenant-aware indexing and dedicated shards?

#### Architectural answer

**1. Root cause / core challenge**

Both designs put the isolation boundary at the wrong level.

**A collection per tenant.** Qdrant's multitenancy guide says each collection "carries its own resource overhead": segments, a write-ahead log, an HNSW graph and optimiser work. That cost is paid 9,012 times for clinics holding a few thousand points each. Qdrant Cloud also caps a cluster at **1,000 collections by default**, and this design needs nine times that.

**One shared collection, with defaults.** There is one global HNSW graph. A clinic's query, filtered to its own few thousand points, has to traverse a graph made mostly of hospital-group points. Without `is_tenant`, each clinic's points are also scattered across segments, so one query touches many pages. Bulk loads by the hospital groups trigger optimiser work in segments that every clinic shares. Their heavy query traffic competes for the same CPU.

**How to prove it.**

- Break p95 latency down per tenant, and correlate it with optimiser status and with hospital-group ingestion windows.
- Count points per tenant. Expect a heavy skew (illustrative: the 12 groups holding about 60% of all points).
- On the per-collection estate, plot resident memory against collection count: it rises in steps, almost independent of the number of points.

**2. Production architectural fix**

Use **tiered multitenancy**: one collection with user-defined sharding and a shared fallback shard. This needs Qdrant **v1.16.0 or later**.

1. **Create the collection.** Set `sharding_method: custom` and create a shard key named `default` as the fallback for the 9,000 clinics.
2. **Make indexing tenant-aware.**
   - Add a keyword payload index on `tenant_id` with `is_tenant: true` (v1.11.0 or later), so each tenant's points are stored together.
   - Set HNSW `m: 0` with `payload_m: 16`. This builds a graph per tenant instead of one global graph.
   - For the tiniest clinics, the planner falls back to a payload-index full scan below `full_scan_threshold`. That search is exact and cheap.
3. **Promote the big tenants.** Give each hospital group a dedicated shard key, and do the same for any clinic that passes about **20,000 points** (Qdrant's recommended threshold).
   - Create the shard key with `initial_state: Partial`.
   - Run `replicate_points` from `default` to the tenant's key. When the transfer completes, the shard becomes `Active`.
   - Delete the tenant's points from the fallback shard.
4. **Route every call through one data-access layer.**
   - Use `ShardKeyWithFallback(target=tenant, fallback="default")` on both upserts and queries.
   - Always add a `tenant_id` filter that matches the target. Qdrant requires the match.
   - Take the tenant from the authenticated token, never from the request body.
5. **Separate the workloads physically.**
   - Move the dedicated shards for the heaviest groups to their own nodes, using Qdrant's shard-transfer operations (shape only — check the current docs).
   - Raise replication after promotion: a new dedicated shard must start with `replication_factor` 1.
6. **Add guardrails.**
   - A nightly job promotes tenants by point count and query rate.
   - Alert on p95 latency in the fallback shard.
   - Budget the dedicated shards: Qdrant advises no more than **1,000 per cluster**.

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

- **One shard per key.** Both the fallback and the dedicated shards must have `shards_number` of 1. So the largest tenant can grow only as big as one node, plus its replicas. A group that outgrows that needs a collection or a cluster of its own.
- **`m: 0` drops the global graph.** Queries that span tenants, such as vendor-wide analytics, become slow. Run them on a separate copy.
- **Promotion is an online data move.** It costs I/O and needs care with writes made during the transfer.
- **Version floor.** You need v1.16 or later, and the move off per-tenant collections is a migration in itself.

#### Follow-up question and quick answer

> **Follow-up:** One hospital group demands its own encryption key and a separate cluster in its contract. Does the design break?
>
> **Quick answer:** No. It becomes a third tier. That group gets its own collection or cluster, and the tenant-placement catalogue routes it there. The other 11 stay on dedicated shards in the shared collection.

> 🔗 **Go deeper:** [Multi-tenancy: three ways to share an index](#rag-memory-security/h-multi-tenancy-three-ways-to-share-an-index) · [Index internals: four ways to find the nearest point](#rag-embeddings-indexes/h-index-internals-four-ways-to-find-the-nearest-point)

### Q783. Counselling-note embeddings as personal data

> **Scenario.** A mental-health counselling platform stores embeddings of session notes, and its data-protection officer asks whether those vectors are personal data, given research showing text can be reconstructed from embeddings. How do you classify, encrypt, restrict and erase them, and does the answer differ across Azure AI Search, pgvector and Pinecone?

#### Architectural answer

**1. Root cause / core challenge**

The team treated vectors as anonymous maths. They are a lossy encoding of the note.

Morris et al. (EMNLP 2023) recovered **92% of 32-token inputs exactly** from their embeddings. They also recovered full names from clinical notes. Each vector also sits next to a client ID, a chunk ID and often the chunk text itself, so it is linkable to a person.

The architect's position for the DPO (a framing for their decision, not legal advice):

- Treat each vector as **personal data, at the same sensitivity as the note**.
- Notes about mental health are health data, so they fall in a special category under UK and EU GDPR.
- The vector is at best pseudonymised, never anonymous.

The second-order effect is that every copy inherits that status. That includes the vector store and its replicas, backups, semantic caches, evaluation sets, debug logs and exported datasets.

**How to prove it.** Build a data map: grep the pipelines and telemetry for where embeddings and chunk text are written. Most teams find more copies than the DPO was told about.

**2. Production architectural fix**

1. **Minimise.**
   - Don't store chunk text in the vector store if the answer can fetch it from the system of record, under the caller's own authorisation.
   - Key vectors by an opaque record ID, not by client name.
   - Ask whether every note type needs embedding at all.
2. **Encrypt where you hold the key.**
   - Use customer-managed keys in Key Vault or Managed HSM.
   - Where the engine supports a key per object, use one key per practice or per tenant, so revoking that key crypto-shreds that scope.
3. **Restrict.**
   - Allow no API keys: use Entra RBAC and managed identities, and private endpoints.
   - Trim results to the counsellor's caseload.
   - Never return vectors to callers.
   - Keep embeddings out of logs and Application Insights.
4. **Retain.** Vectors follow the note's retention schedule. Store the expiry date beside the vector, and run a purge job that deletes from every store.
5. **Erase.** An erasure request triggers an orchestrator. It deletes from the source, the vector store, caches and evaluation sets, then reports when backups will age out.

| Control | Azure AI Search | pgvector on flexible server | Pinecone |
|---|---|---|---|
| CMK | Per object, including per index. Set at creation; can't be retrofitted | Whole server. Only at server creation; to add it later, restore a backup to a new server | CMEK through AWS KMS only, on the Enterprise plan, for serverless indexes in AWS regions |
| Crypto-shredding scope | Index, so one index per tenant gives per-tenant shredding | Whole server only | One key per project, and it can't be changed |
| Hide vectors | `retrievable: false`, or `stored: false` | Column grants and row-level security | Return metadata only (check the API) |
| Delete | Physical removal runs in the background within minutes | Dead tuples stay until VACUUM; WAL and backups keep data for the retention window | Delete by ID, filter or namespace; consistency is eventual |
| Backups | Rebuild from source (check the current docs) | Point-in-time restore keeps data until retention expires | Backups aren't available in CMEK projects; physical removal isn't documented, so get it in the DPA |

For Azure AI Search, revoking the key leaves the index unusable, but the cached key can work for up to 60 minutes.

A namespace per client in Pinecone, or a partition per client in pgvector, turns erasure into one bounded operation.

**3. Key trade-offs**

- **Application-level encryption of the vectors themselves breaks ANN search.** So crypto-shredding is only ever as fine-grained as the engine's key scope.
- **Index per tenant for shredding** multiplies index count and quota (see Q781 for the arithmetic).
- **Pinecone on Azure regions** would mean no CMEK as documented. For a special-category workload, that may decide the engine.
- **`stored: false` can't be undone.** It saves space and stops vectors being returned, but rescoring and re-export then need the source and the model.

#### Follow-up question and quick answer

> **Follow-up:** Could we add noise to the embeddings so they stop being personal data?
>
> **Quick answer:** Noise makes inversion harder but costs recall. While the vector stays linked to a client record, it remains pseudonymised personal data. Treat noise as a mitigation in the DPIA, not as a reclassification.

> 🔗 **Go deeper:** [Forgetting: GDPR by design](#rag-memory-security/h-forgetting-gdpr-by-design) · [LLM08 Vector and Embedding Weaknesses](#sec-owasp-llm/h-llm08-vector-and-embedding-weaknesses) · [Q350. Erasure requests against a fine-tuned model](#sa-m07/h-q350-erasure-requests-against-a-fine-tuned-model)

### Q784. Query key in a single-page app bundle

> **Scenario.** A hotel-booking start-up's single-page app calls Azure AI Search directly with a query key in its JavaScript bundle. A competitor scrapes the full index, including negotiated hotel rates held in a retrievable field the UI never shows. What went wrong in the access design, and how do you put search behind proper identity?

#### Architectural answer

**1. Root cause / core challenge**

There were three design errors, and each one assumed the previous one held:

1. **A secret in a browser is public.** A query key is a bearer secret. Learn describes it as read-only access to an index's documents collection, and says API keys give service-level access, not caller-aware authorisation. Anyone who reads the bundle is "the app".
2. **The UI is not the access boundary.** The query, not the page, decides what comes back: `$select`, `search=*`, filters and paging. Any field marked `retrievable` can be returned to any key holder, so hiding a column in React protected nothing.
3. **Secrets lived in the search index.** Negotiated rates are commercial secrets. Even if the field had been non-retrievable but still filterable or sortable, range filters and ordering could still reveal the values.

CORS did not help: it constrains browsers, not scrapers.

**How to prove it.**

- In the search diagnostic logs, look for high-volume `Query.Search` operations from a few client IPs, with wildcard searches and deep paging.
- Confirm that the rate field appears in the responses' `$select` lists.

**2. Production architectural fix**

1. **Contain, in this order, in hours.**
   - Set the rate field `retrievable: false`. This needs no rebuild, and it stops the field being returned to every caller.
   - Ship a minimal backend search endpoint.
   - Delete the exposed query key. Query keys can be deleted, and the SPA stops working against the old path.
   - Tell the commercial and legal teams: the rates are already out.
2. **Move the rates out of the index.** Serve them from the booking service after the user authenticates. If search must rank or filter by price, index a coarse public price band, never the negotiated rate. Rebuild through a new index plus an alias.
3. **Put search behind a backend for the front end.**
   - The SPA calls your API. The API runs in Container Apps with a managed identity that holds **Search Index Data Reader** scoped to the single index.
   - The API owns the query shape: a fixed `$select` list, a capped `top`, a bounded page depth, no `search=*` without filters, and only allow-listed filters.
4. **Turn off keys.** Set `disableLocalAuth` to true, so every request that carries an API key is refused. Enforce it with Azure Policy (check the current built-in name). Then set `publicNetworkAccess` to disabled and add a private endpoint.
5. **Protect the edge.** Use Front Door WAF with bot protection and per-client rate limits. Use APIM quotas per signed-in user or per anonymous session. Signed-in users authenticate through Entra External ID.
6. **Add guardrails.**
   - Secret scanning on build output, not just on source.
   - A schema linter that fails any index where a field tagged commercial is retrievable, filterable or sortable.
   - An alert on query-volume anomalies per caller.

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

- **The extra hop adds latency.** Expect a few milliseconds in-region (illustrative). Cache popular anonymous queries at the API.
- **A query-shaping API is code you own.** It is also the only place where business rules about what may be seen can live.
- **Throttling slows scraping; it doesn't stop it.** Public listings will always be scrapable at some rate. The goal is that only public data is scrapable.
- **A private endpoint removes direct debugging from laptops.** Give engineers Search Index Data Reader through PIM, over a VPN or Bastion.

#### Follow-up question and quick answer

> **Follow-up:** Why not keep calling Search from the browser with a user's Entra token and an index-scoped role?
>
> **Quick answer:** RBAC is per index, not per field or per query shape. Any user holding the role could still `$select` every retrievable field and page freely. Browser-direct is acceptable only when the whole index is public by design, and even then you lose server-side shaping and rate control.

> 🔗 **Go deeper:** [Q307. Leaked resource key to Entra-only access](#sa-m07/h-q307-leaked-resource-key-to-entra-only-access) · [The gateway: APIM as a policy enforcement point](#sec-zero-trust/h-the-gateway-apim-as-a-policy-enforcement-point) · [9. Bicep: identity, not keys](#de-vector-pipelines/h-9-bicep-identity-not-keys)

## Embedding migration, drift, re-indexing and recall measurement (Q785–Q793)

### Q785. Embedding retirement with no named successor

> **Scenario.** A housing association plans to move 30 million chunks from `text-embedding-ada-002` to `text-embedding-3-large`, then learns that both retire on the same date in February 2028 and no successor is listed yet. Do you migrate now, wait or switch to a Cohere model, and how do you make the next swap cheap?

#### Architectural answer

**1. Root cause / core challenge**

The premise checks out. The Foundry model retirement schedule lists `text-embedding-ada-002` (versions 1 and 2), `text-embedding-3-small` and `text-embedding-3-large`, all GA, all retiring on **2028-02-09**, all with no replacement listed.

The lifecycle page explains why no replacement is listed:

- Microsoft declares an official replacement roughly **90–120 days before** retirement.
- Embedding models have "extended timelines and are handled differently".
- After retirement, calls return `410 Gone`.
- Retirement dates can't be extended.

So migrating ada-002 to 3-large buys **zero extra runway**. You would re-embed 30 million chunks now and again within about 14 months.

The Cohere option is worse on the calendar:

- `embed-v-4-0` retires on 2027-06-01.
- Its listed replacements, Cohere-Embed-V5-Fast and V5-Pro, retire on **2027-08-10**, six months before the OpenAI models.
- In Azure AI Search, Embed v5 needs a Custom Web API skill and vectorizer, not the native integration.

The real problem is not which model to pick. Swapping models is expensive because nothing about the corpus was built to be re-embedded.

**How to prove the cost.** Sum tokens per chunk from the chunk registry. Illustratively, 30 million chunks at 400 tokens is 12 billion tokens. At 1 million TPM that is about 12,000 minutes, so roughly 8 days of saturated quota. Every other customer will be asking for the same quota in late 2027.

**2. Production architectural fix**

1. **Decide on evidence, not dates.**
   - Build a golden set of about 500 real tenant and repairs queries, with graded relevance (illustrative size).
   - Score the current ada-002 index, 3-large at full and shortened dimensions, a Cohere v5 variant and, optionally, a self-hosted open model.
   - Migrate now **only if** a candidate beats ada-002 by a margin you set in advance, say 5 points of nDCG@10.
2. **Default to "wait actively".** Stay on ada-002 and build the swap machinery now. Set a decision date, for example mid-2027. Learn says you don't need to wait for an official replacement.
3. **Pin the embedding deployment.**
   - A silent model change is worse than an outage. New query vectors would land in a different space while the stored vectors stay in the old one.
   - Run a daily canary that embeds fixed sentences and checks the cosine similarity against stored reference vectors.
4. **Make the next swap cheap.**
   - **Keep the source.** Store chunk text, chunk boundaries and a content hash in the lake, not only in the index.
   - **Record an embedding contract version** on every document and cache key: model, version, dimensions, preprocessing.
   - **Run blue-green.** Use a second vector field or a new index behind an alias. Dual-write during the overlap, and switch `vectorQueries.fields` together with the query embedder.
   - **Make the backfill restartable.** Skip unchanged hashes, and use Batch where the model supports it (check the docs).
   - **Shrink what you store.** Matryoshka truncation (`truncationDimension`) and quantisation keep 3,072 dimensions affordable: 30 million × 3,072 × 4 bytes is about 369 GB as float32.
5. **Rehearse rollback while the old model still exists.** After 2028-02-09, an old index alone isn't a usable rollback, because nothing can embed queries into its space. Finish with months to spare.

```json
// shape only - per-document embedding contract
{ "id": "chunk-88213", "content_hash": "sha256:9f1c...",
  "embedding_contract": "oai-3-large/1/d1024/norm-v2",
  "vec_v1": null, "vec_v2": [0.012, -0.044, "..."] }
```

**3. Key trade-offs**

| Choice | Upside | Downside |
|---|---|---|
| 3-large now | Possibly better recall; done early | Same 2028 deadline; two re-embeds |
| Wait actively | One migration, to the best model available in 2027 | Quota crunch if left late; must hold the decision date |
| Cohere v5 | Strong multilingual and compression options | Retires 2027-08-10; custom integration |
| Self-hosted model | No vendor retirement clock | You own GPUs, patching and scaling |

#### Follow-up question and quick answer

> **Follow-up:** What if Microsoft names a replacement in November 2027 and sets up auto-upgrade?
>
> **Quick answer:** For embeddings, an auto-upgrade into a different model silently breaks compatibility with every stored vector. Pin versions, alert on Service Health advisories, and let the canary catch drift. Plan to cut over on your own date, before the platform's.

> 🔗 **Go deeper:** [Q303. Letting GPT-4o auto-upgrade to gpt-5.1](#sa-m07/h-q303-letting-gpt-4o-auto-upgrade-to-gpt-5-1) · [Re-embedding without mixing spaces](#rag-embeddings-indexes/h-re-embedding-without-mixing-spaces) · [Versioning: knowing what produced every document](#de-vector-pipelines/h-versioning-knowing-what-produced-every-document)

### Q786. Mixed model vectors in a half-migrated index

> **Scenario.** Mid-way through an embedding-model migration, a fintech's search API embeds queries with the new model and sends them to an index still half full of old-model vectors. Relevance collapses for 40% of queries, yet no error or alert fires. Why are the two vector spaces incompatible, and how do you stage the cut-over?

#### Architectural answer

**1. Root cause / core challenge**

Each embedding model learns its own coordinate system, so the cosine between an old-model document and a new-model query measures nothing. Matching dimension counts hide this. `text-embedding-ada-002` returns 1,536 numbers, and `text-embedding-3-large` can be shortened to 1,536 with the `dimensions` parameter. The field schema validates, and every write succeeds.

Nothing errors for two reasons:

- **Vector search always returns `k` results.** Learn states this plainly, even when the nearest neighbours aren't similar at all. A mismatch shows up as a ranking problem, never as an exception.
- **Microsoft's guidance is to use the same embedding model for queries and documents.** Nothing in the engine enforces it. Enforcing it is your job.

Why 40%: a new-model query lands near the re-embedded half of the corpus, which is coherent with it. Documents that haven't been migrated yet scatter at random relative to that query. Queries whose right answers are still old-model vectors fail; the rest look fine, which hid the drop.

How to prove it:

- Add `embeddingModel` to `select` and tabulate failing queries. Their top 10 come almost entirely from the new-model half.
- Offline, take 200 labelled queries. Embed each with both models and run an `exhaustive` query against old-only and new-only subsets. Hit rate holds within a matched pair of model and subset, and collapses across them.

**2. Production architectural fix**

1. **Stop the bleeding.** Pause the in-place re-embedding job. If the old index or field still exists, point queries back at it with the old query model. If vectors were overwritten in place, send an old-model query filtered to `embeddingModel eq 'v1'` and a new-model query filtered to `'v2'`, and fuse them by **rank** (RRF) in the client, never by score. It's a stop-gap that doubles query cost.
2. **One index (or one vector field) per model version.** Build `payments-v2` with its own vector profile. Dual-write new and changed documents to both indexes. Backfill v2 from the stored **text**, never by transforming the old vectors. Q787 covers the dual-write and reconciliation in detail.
3. **Shadow, then flip index and query model together.** Mirror sampled live traffic to v2, compare top-10 overlap and labelled-set NDCG by segment, then switch. Azure AI Search index aliases are in the stable `2026-10-01` API. An alias update can take up to 10 seconds to propagate. So the query service shouldn't depend on the alias alone. It reads one configuration record, `{index, embeddingDeployment, modelTag}`, so the index and the query model can never disagree, even mid-propagation.
4. **Guardrails.**
   - Every document carries `embeddingModel`, and each index declares its model in configuration. The query service refuses to send a query vector whose tag differs.
   - The ingestion identity can write only to indexes whose tag matches its model.
   - A **relevance canary** runs 100–200 known query-to-document pairs every few minutes and alerts when hit@10 drops below a set floor. That alert would have fired on day one.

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
| Separate index per model | Twice the storage and quota during migration | A second vector field in the same index is cheaper if the index has quota headroom. |
| Dual-write during backfill | Two embedding calls per change | Skip only if you can replay a change log from a recorded watermark (Q787). |
| Two-query RRF stop-gap | Twice the query and embedding cost, with weaker fusion | Use it only for days, never as the design. |

#### Follow-up question and quick answer

> **Follow-up:** Can't you learn a linear mapping from old vectors to new ones and skip the re-embed?
>
> **Quick answer:** A learned projection can approximate neighbourhoods for frequent content, but it loses exactly the long-tail precision you migrated for, and you can't audit what it got wrong. Use it, if at all, as a temporary bridge measured on the labelled set. The durable fix is to re-embed from the stored text.

> 🔗 **Go deeper:** [Re-embedding without mixing spaces](#rag-embeddings-indexes/h-re-embedding-without-mixing-spaces) · [Changing models: re-embedding without downtime](#azure-embeddings/h-9-changing-models-re-embedding-without-downtime)

### Q787. Alias flip strands articles from the backfill window

> **Scenario.** A news aggregator re-embeds 80 million articles into a new Qdrant collection ahead of the Cohere `embed-v-4-0` retirement and flips a collection alias after a 12-day backfill. Within hours, readers notice that nothing published during the backfill can be found. What did the plan miss, and how do you design dual-writes and reconciliation?

#### Architectural answer

**1. Root cause / core challenge**

The backfill copied a **snapshot**, but the corpus is a **stream**. The job read the article store as of day 0 and re-embedded it into `articles_v5`. For 12 days, live ingestion kept writing only to `articles_v4`. Qdrant's alias switch did what it promises: the change happens atomically, so concurrent requests aren't affected. So everything published, corrected or deleted after day 0 vanished or went stale in one instant.

The scale of it (illustrative): 80 million articles in 12 days is about 6.7 million a day, or roughly 77 a second of embedding throughput. At an illustrative 150,000 new articles a day, about 1.8 million articles went missing. Worse, **corrections** made after day 0 show their old text, and **takedowns** reappear because the snapshot still held them: a legal exposure, not just a relevance one.

On timing: Microsoft's Foundry retirement schedule lists `embed-v-4-0` as retiring on **2027-06-01**, with Cohere's v5 embed models as replacements.

How to prove it: bucket point counts by `published_at` day in both collections with the exact count API. The curves match until day 0, then the v5 curve flattens.

**2. Production architectural fix**

1. **Mitigate now.** If ingestion still writes to `articles_v4` by name, switch the alias back in one atomic `delete_alias` plus `create_alias` request. Then run a catch-up job: every article with `updated_at` at or after day 0 minus one hour, plus every delete since then, re-embedded and upserted into v5. If ingestion writes through the alias, run the catch-up forward instead.
2. **Make the change log the spine.** Article changes go to an outbox or CDC topic (Event Hubs or Kafka) that is kept longer than the longest backfill. Each collection has its **own consumer with its own offset**. The v4 consumer runs live. The v5 consumer is created at day 0 and paused until the backfill finishes, then replays from day 0. Upserts and deletes are idempotent: the point ID is derived from the article ID, and each payload carries a `content_version`. Writes to the old store and the log go through the outbox, not two independent calls (see Q211).
3. **Reconcile before you flip.** For each closed day window, compare three numbers: the source of truth, v4 and v5. Diff ID sets with `scroll` where counts disagree. Check sampled versions, and confirm that every tombstoned ID is absent. The **flip gate** is zero mismatches in closed windows, v5 consumer lag under 60 seconds, and a labelled-set relevance check. Flip the alias and the query embedding model in one configuration change (Q786).
4. **Keep v4 warm.** Run both consumers through a 7-day rollback window (illustrative), so rollback loses nothing.
5. **Guardrail: freshness canary.** Publish a synthetic article every 5 minutes, search for it through the alias, and alert on time-to-searchable beyond the SLA.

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

- **Log replay vs live dual-write.** Replay keeps ingestion simple and embeds each change once per model, but it needs log retention longer than the backfill. Live dual-write needs no retention, but doubles embedding calls on the hot path and couples ingestion latency to two collections.
- **Exact counts cost CPU** on 80 million points: run them per window, off-peak, with a payload index on `published_at`.
- **The rollback window doubles RAM and disk** for its duration. Shorten it once relevance is proven.

#### Follow-up question and quick answer

> **Follow-up:** The backfill and the replay can touch the same article. What stops an older version overwriting a newer one?
>
> **Quick answer:** Order the work so the backfill finishes before replay starts. Replay applies changes in log order, and the last write is the newest. If both must run at once, the consumer reads the stored `content_version` and skips older writes. That guard lives in your code, so test it with deliberately reordered events.

> 🔗 **Go deeper:** [Q211. Dual writes that lose and invent orders](#sa-m05/h-q211-dual-writes-that-lose-and-invent-orders) · [Reconciliation: trust, but count](#de-vector-pipelines/h-reconciliation-trust-but-count) · [Migrating products-v1 to products-v2 without downtime](#de-vector-pipelines/h-migrating-products-v1-to-products-v2-without-downtime)

### Q788. Catalogue drift behind green dashboards

> **Scenario.** A sportswear retailer's search click-through falls 18% over six months with no model, code or index change, while every dashboard stays green. The catalogue has shifted to new product lines and slang the embedding model never saw. How do you detect query and corpus drift, and do you re-embed, fine-tune embeddings or lean on BM25?

#### Architectural answer

**1. Root cause / core challenge**

The system is frozen, but the world it describes keeps moving. The embedding model's sense of meaning was fixed at training time. New collaboration names, fabric trademarks and shopper slang get split into sub-word fragments that carry little meaning. Their vectors land near generic neighbours, such as "running jacket" in place of the new trail-shell line.

Two drifts compound:

- **Corpus drift.** New product lines cluster in sparse, poorly separated regions of the space.
- **Query drift.** Shoppers type terms that aren't in any document's vocabulary, or that the model doesn't understand.

Every dashboard measures **service health**: latency, errors and availability. Vector search always returns `k` results, so a poor match still looks like a success. Even the golden set stayed green, because it was built from last year's queries and catalogue. It drifted along with everything else.

How to prove it: split click-through by **query novelty**. Measure each query's distance to its nearest neighbour in a reference set of queries from six months ago. The 18% loss should sit almost entirely in the novel bucket and in sessions that view the new product lines.

**2. Production architectural fix**

1. **Instrument drift, not just health.** Add these signals per day and per category:
   - **Zero-result rate** on the BM25 leg.
   - **Low-similarity rate**: the share of queries whose top-1 vector score falls below the 5th percentile of a baseline month.
   - **Out-of-distribution queries**: cluster a reference window of query embeddings, then track the share of new queries far from every centroid, plus a population-stability index on cluster shares.
   - **Out-of-vocabulary rate** against last year's catalogue vocabulary, with a ranked list of rising new terms.
   - **Behaviour by cohort**: click-through, add-to-basket and reformulation rate, split by new versus legacy lines and by novelty bucket.
2. **Refresh the labelled set monthly.** Sample recent queries stratified by novelty, have merchandisers judge the pooled results, and track NDCG@10 on the **current** set alongside the frozen one.
3. **Cheapest fix first: lexical.** Hybrid search with BM25 matches new trademarks literally. Azure AI Search **synonym maps** map slang to catalogue terms, for example `gorpcore, trail shell, waterproof shell`. They're used on the next query with no reindexing. They apply only to free-text queries on searchable string fields, not to the vector leg. Enrich new product documents with category and use-case text at ingestion, and re-embed only those documents.
4. **Then decide on the model with data.** Run the refreshed labelled set against candidate newer embedding models. If one wins clearly on the novel bucket, migrate with the staged process in Q786 and Q787. Fine-tuning realistically means an open-weights model you host and retrain on click pairs. A lighter variant is a query-side adapter, a learned linear transform applied only to queries, which avoids re-embedding the corpus. Either way you now own drift: every retrain is another full migration.

| Signal | Alert rule (illustrative) |
|---|---|
| Zero-result rate, BM25 leg | above 2× the 30-day median |
| Low-similarity rate | above 15% of queries for 3 days |
| Out-of-distribution query share | up 5 points month on month |
| NDCG@10, current labelled set | down 3 points |

**3. Key trade-offs**

| Option | Gains | Costs | Choose when |
|---|---|---|---|
| BM25, synonyms and enrichment | Fast, cheap, no reindex; precise on names | Manual upkeep; no help with concept-level queries | Always, as the first layer |
| Re-embed with a newer model | Broad lift if the model has seen the new vocabulary | A full migration and the quota to run it | It wins on the refreshed set |
| Fine-tune or adapter | Largest gain on domain jargon | You own training, hosting and recurring re-embeds | Volume justifies an ML team |

#### Follow-up question and quick answer

> **Follow-up:** How do you separate drift from a seasonal shift, such as ski season?
>
> **Quick answer:** Compare the same weeks year on year, and track out-of-distribution share against a seasonal reference window rather than the last 30 days. Seasonal queries are new to the month but familiar to the model, so their nearest-neighbour similarity stays healthy. True drift shows low similarity and rising out-of-vocabulary rates together.

> 🔗 **Go deeper:** [Evaluating embeddings: trust your data, not the leaderboard](#azure-embeddings/h-10-evaluating-embeddings-trust-your-data-not-the-leaderboard) · [Why dense vectors miss codes and acronyms](#rag-hybrid-rerank/h-why-dense-vectors-miss-codes-and-acronyms) · [Q344. Abstention that survives reranker score drift](#sa-m07/h-q344-abstention-that-survives-reranker-score-drift)

### Q789. Recall measured against the index itself

> **Scenario.** A card issuer's search team reports recall at 10 of 0.97, measured against "ground truth" produced by the same HNSW index with a higher `efSearch`. An internal audit calls the number meaningless. Why, and how do you build ground truth from exact KNN and human judgements and keep it current?

#### Architectural answer

**1. Root cause / core challenge**

The team measured **self-agreement**, not recall. A higher `efSearch` widens the search over the **same graph**, with the same entry points, links and compressed vectors. Whatever that index can't reach, both runs miss, so the error cancels out of the metric. Four kinds of error hide this way:

- **Graph defects.** Poorly connected or unreachable nodes, and regions degraded by deletes, are invisible at any `efSearch`.
- **Compression.** If the field is quantised, both runs rank on the same lossy codes, and rescoring only reorders the candidates they found.
- **Filters.** Post-filtering and selectivity effects are identical in both runs.
- **Upstream defects.** Bad chunking, a stale embedding model or mixed vector spaces (Q786) affect the "truth" equally.

There's a second confusion. Even true recall against **exact KNN** only measures the index: did it return the mathematically nearest vectors? Whether those vectors are the **right answers** for a cardholder's dispute query is a separate question. The audit needs to know both.

How to prove it: run 500 queries with Azure AI Search's `exhaustive: true`, which runs exhaustive KNN at query time even on an HNSW field. Compare with the production setting. Better still, compute brute force offline from the stored full-precision vectors. The real recall is almost always below 0.97, and the gap concentrates in sparse or heavily filtered regions.

**2. Production architectural fix**

1. **Exact-KNN truth, computed outside the index.**
   - Sample 2,000 real production queries (illustrative), stratified by product, filter selectivity and query length.
   - Compute brute-force top-100 from the **full-precision** vectors in the lake, applying the same security and product filters as production.
   - Engine switches give a second opinion: `exhaustive` in Azure AI Search, `SET LOCAL enable_indexscan = off` in pgvector, `exact: true` in Qdrant. Check whether an engine's exhaustive path reads compressed or original vectors before you call it truth.
2. **Human relevance truth.**
   - For a subset of 500 queries (illustrative), pool the top 20 from BM25, vector, hybrid and exact KNN.
   - Card-operations analysts judge each result on a 0–3 scale under written guidelines. Double-judge 10% and track agreement.
   - Calibrate an LLM judge against the human labels before you let it extend coverage.
3. **Report two metrics, each answering its own question:**
   - **ANN recall@10 against exact KNN**: is the index healthy?
   - **NDCG@10 and recall of judged-relevant documents**: is search good?
   A drop in the first is a tuning problem. A drop in the second with the first steady is a model, data or ranking problem.
4. **Keep it current.**
   - Recompute exact KNN for the fixed query sample weekly against a dated snapshot. It's cheap: queries times corpus times dimensions.
   - Rotate 10% of the queries in each month.
   - Track the **judgement-hole rate**, the share of top-10 results with no label, and re-pool when it exceeds 10%.
   - Purge deleted documents from the labels.
   - Version every truth set by corpus snapshot, model tag and date.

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
- **Human judgement is slow and costly.** Spend it on a stratified few hundred queries and let calibrated LLM judges scale it, never replace it.
- **Pooled labels favour the systems that were pooled.** A new retriever surfaces unjudged documents, so watch the hole rate before you trust a comparison.
- **Exhaustive queries cost a lot** on large indexes. Run them off-peak, or on a replica.

#### Follow-up question and quick answer

> **Follow-up:** Recall against exact KNN is 0.93 but NDCG barely moves when you raise it to 0.99. Is the tuning wasted?
>
> **Quick answer:** For this workload, largely yes. The misses are near-ties that users don't value, so spend the latency budget on hybrid fusion or a reranker instead. Keep the exact-KNN metric as an alarm, because a sudden fall still signals graph damage or a filter regression.

> 🔗 **Go deeper:** [Python: measure HNSW recall against exhaustive search](#rag-embeddings-indexes/h-3-python-measure-hnsw-recall-against-exhaustive-search) · [Measuring the gains: a small golden set](#rag-hybrid-rerank/h-measuring-the-gains-a-small-golden-set) · [Measuring retrieval, or you're just guessing](#azure-rag-search/h-step-12-measuring-retrieval-or-you-re-just-guessing)

### Q790. Vendor recall charts versus production recall

> **Scenario.** An ad-tech firm compares HNSW, IVF-Flat and DiskANN for 500 million creative embeddings at 4,000 queries a second. Every vendor chart shows 0.99 recall, but production recall after launch is 0.86. Which benchmark choices made the charts misleading, and how do you design a benchmark that predicts production behaviour?

#### Architectural answer

**1. Root cause / core challenge**

A recall number belongs to one **operating point**: one dataset, query set, filter mix, index state, compression and latency budget. The charts and production differed on almost every one of these:

| Chart choice | Production reality |
|---|---|
| Public sets of 1–10 million vectors | 500 million vectors; graph degree, IVF list counts and memory all scale differently |
| Queries held out from the same distribution | Queries are text or audience embeddings against creative embeddings, so they're out of distribution |
| No filters | Advertiser, geography, brand-safety and active-budget filters on every query |
| Index built once, then queried | Creatives churn daily, with inserts, deletes and tombstones |
| Single-threaded, recall picked at a generous `ef` or `nprobe` | At 4,000 queries a second within a p99 budget, operators lowered `ef` or `nprobe` until latency fitted |
| Full-precision vectors in RAM, warm page cache | Quantised to fit (illustratively, 500 million times 768 dimensions times 4 bytes is about 1.5 TB raw), with DiskANN reading from SSD under contention |
| Recall@10 against a single index | Sharded fan-out with a small per-shard `k`, merged afterwards |

Out-of-distribution queries are a known hard case for graph indexes. The public NeurIPS 2023 big-ANN challenge added a separate out-of-distribution track (text queries over image embeddings), as well as filtered and streaming tracks, for exactly these reasons.

How to prove it: replay one hour of logged production queries, with their filters, against a snapshot. Compute exact-KNN truth offline (Q789), then slice recall by filter selectivity, query source and creative age. The 0.86 decomposes into named losses.

**2. Production architectural fix**

1. **Fix the measurement first.** Run a continuous recall canary: sample 0.1% of production queries (illustrative), compute exact top-k with the same filters overnight, and publish recall@k daily by slice.
2. **Design the benchmark around production:**
   - **Data:** your embeddings at your dimensions and compression. Use the full 500 million, or a scaling curve at 10, 50, 100 and 500 million, because recall at fixed settings falls as the corpus grows.
   - **Queries:** a replayed log across weeks, including fresh-campaign traffic, with its real filter selectivity distribution.
   - **Truth:** exact KNN over full precision with filters applied, as in Q789.
   - **Load:** an open-loop generator at 4,000 queries a second plus 50% headroom, running for hours, alongside concurrent upserts and deletes at the production churn rate.
   - **Operating point:** fix the latency SLO and the hardware envelope first, then report the recall each engine achieves **at that SLO**. Report it over time, not at minute one.
   - **Faults:** cold start, node loss and shard rebalance, because DiskANN and IVF behave very differently on a cold cache.
3. **Tune from the slices.**
   - **Filtered recall:** use engine-native filtered search, or partition by advertiser.
   - **Churn:** schedule compaction or rebuilds.
   - **Compression:** raise oversampling with rescoring.
   - **Fan-out:** increase the per-shard `k` before the merge.
4. **Make it a gate.** No engine version, parameter or compression change ships without rerunning this benchmark.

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

- **Production-scale benchmarks are expensive.** Hardware, time and a privacy review of replayed queries add up. The scaling-curve shortcut is cheaper, but extrapolation can hide cliffs at memory boundaries.
- **Benchmarking at the SLO** may show that no engine reaches 0.95 within budget. That pushes the decision towards more hardware, smarter filtering or a reranker that tolerates lower recall.
- **Engines win different slices.** HNSW is strong on unfiltered latency, IVF builds and rebuilds faster, and DiskANN lowers memory cost. Weight the slices by real traffic, not by headline recall.

#### Follow-up question and quick answer

> **Follow-up:** The business says 0.86 recall is fine because revenue held. Do you still fix it?
>
> **Quick answer:** Find out which slice loses recall first. If the misses are fresh creatives or small advertisers, revenue hides a fairness and pacing problem that will surface as advertiser churn. Set a per-slice recall SLO and fix the slices that breach it, not the global average.

> 🔗 **Go deeper:** [Q667. Five-minute load test that measured burst capacity](#sa-m14/h-q667-five-minute-load-test-that-measured-burst-capacity) · [Index internals: four ways to find the nearest point](#rag-embeddings-indexes/h-index-internals-four-ways-to-find-the-nearest-point)

### Q791. Floating latest tag on an embedding model

> **Scenario.** An energy utility hosts an open-source embedding model on AKS using a floating `latest` image tag. After a node-pool upgrade pulls a newer model revision, fresh vectors no longer sit near old ones and near-duplicate detection quietly stops matching. How do you pin, fingerprint and monitor embedding models so drift is caught at ingestion?

#### Architectural answer

**1. Root cause / core challenge**

The "model" was whatever `latest` resolved to when a pod started.

- A node-pool upgrade replaces nodes, and new nodes have no cached image. So every pod pulled `latest` again and got a newer build.
- Many serving stacks also download weights at start-up from a model hub branch, not a fixed commit. Even a pinned image can therefore serve new weights.
- A new revision (weights, and perhaps tokeniser, pooling or normalisation) puts vectors in a **different space**. Old and new vectors of the *same* text are no longer near cosine 1, so the near-duplicate threshold stops firing. Nothing errors: the dimensions still match.

**How to prove it:**

- Compare `kubectl get pods -o jsonpath='{..imageID}'` with the digest recorded before the upgrade, or check the registry's pull logs.
- Re-embed 200 stored texts with the current pod and compute cosine against their stored vectors. The same model gives about 0.999 or more (illustrative). Here the values fall well below that, and the fall starts exactly at the upgrade.
- The near-duplicate match rate drops as a step at that time, not as a slope.

**2. Production architectural fix**

1. **Contain.**
   - Pause near-duplicate writes.
   - Redeploy the previous image **by digest**, if your registry still holds it.
   - Every vector written since the upgrade came from the wrong model. Find them by ingestion time and pod, then re-embed them.
2. **Pin everything that shapes a vector.**
   - Import the image into your own Azure Container Registry, and deploy it as `image@sha256:...`, never by tag.
   - Bake the weights into the image, or load them from Blob Storage against a SHA-256 manifest. If your server pulls from a hub, pass a commit id. Text Embeddings Inference, for example, accepts `--revision` with "a specific commit id".
   - Refuse to start if the hashes don't match.
3. **Fingerprint every vector.**
   - Hash the full spec: model id, revision, image digest, weights hash, dtype, pooling, normalisation and dimensions.
   - Store that fingerprint with every vector as a filterable field, and in the chunk registry.
   - Ingestion rejects any vector whose fingerprint differs from the one the index was built for. Queries embed with the same fingerprint, or fail loudly.
4. **Check a golden set at deploy and at ingestion.**
   - Keep a few hundred fixed texts with reference vectors.
   - The readiness probe re-embeds them, and the pod stays NotReady if any cosine falls under the threshold.
   - Each ingestion batch carries one sentinel text, so drift is caught even if a pod changes mid-day.
   - Alert on the near-duplicate match rate as a business metric.
5. **Block floating tags at admission.**
   - Turn on Deployment Safeguards, which includes the built-in policy "Kubernetes cluster container images should not include latest image tag". Note that it rejects only `latest` or a blank tag.
   - Add "Kubernetes cluster containers should only use allowed images", with a regex that requires your registry and an `@sha256:` digest.
   - Gatekeeper fails open, so repeat the check in CI.
6. **Make upgrades deliberate.** A new model is a new fingerprint. It builds a new index and cuts over blue-green, as in [Q792](#sa-m16/h-q792-blue-green-rebuild-of-a-400-gb-search-index). It never rolls in with a node upgrade.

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

- **Baked-in weights** make images large and new-node pulls slow, but start-up never depends on a public hub.
- **A tight canary threshold** can false-alarm when a GPU driver or dtype changes results by tiny amounts. Tune it per hardware, and treat a breach as "investigate" rather than "page".
- **A fingerprint per vector** costs a few bytes and turns a silent mixed-space index into a query.
- **Digest pinning moves patching onto you.** Base-image CVEs need a planned rebuild with a new fingerprint test, not a silent tag move.

#### Follow-up question and quick answer

> **Follow-up:** Security wants weekly base-image patches. Doesn't every rebuild risk a new vector space?
>
> **Quick answer:** Only if weights or inference code change. The pipeline rebuilds, runs the golden set and, if every cosine clears the threshold, records only the new image digest. If any fails, the patch is a model upgrade and goes blue-green.

> 🔗 **Go deeper:** [Q303. Letting GPT-4o auto-upgrade to gpt-5.1](#sa-m07/h-q303-letting-gpt-4o-auto-upgrade-to-gpt-5-1) · [Versioning: knowing what produced every document](#de-vector-pipelines/h-versioning-knowing-what-produced-every-document) · [Signing and verifying images](#sec-devsecops/h-signing-and-verifying-images)

### Q792. Blue-green rebuild of a 400 GB search index

> **Scenario.** A global job board must change its Azure AI Search vector profile, compression and field types on a 400 GB index serving 2,000 queries a second, and most of those changes need a rebuild. How do you run blue-green re-indexing, size the temporary double capacity, and cut over without serving stale or missing results?

#### Architectural answer

**1. Root cause / core challenge**

Learn is explicit about what can change in place on a vector index. You can add new fields, and new vector configurations "assigned to new fields but not existing fields that are already vectorized". You can also flip `retrievable`. Changing a field's data type (for example `Collection(Edm.Single)` to `Collection(Edm.Half)`) requires a full rebuild. Moving a field to compression requires a **new profile on a new field**. So this is a rebuild, and three traps make it dangerous at this scale:

- **Capacity.** For a while, blue and green must both fit inside the service's storage and its **vector index quota**. Both are per partition, and both are hard limits.
- **Contention.** Indexing runs on the same replicas that serve 2,000 queries a second. The service balances the two, so the indexing load lands on p95.
- **The source.** If any vector field is `stored: false`, the index can't give its vectors back. Learn's backup samples can't rebuild from it. Green must be fed from the source of truth: the lake, the chunk registry or a re-embedding run.

Two more trip-ups:

- Writes and deletes that arrive during the backfill are lost unless something replays them.
- An indexer can't target an alias.

**2. Production architectural fix**

1. **Measure green before you build it.** Load a 1% sample into a scratch index with the new schema. Read `storageSize` and `vectorIndexSize`, then scale them up (illustrative: green at 260 GB because `Edm.Half` plus int8 shrink the vectors).
2. **Size the overlap.** You need blue plus green plus headroom, both for storage (partitions × the per-partition GB for your tier and creation date) and for vector quota (for example, 150 GB per S2 partition on services created after May 2024).
   - Add **partitions** temporarily if either total is short.
   - Add **replicas** if a load test shows that indexing pushes p95 over budget.
   - If the tier itself must change, or you can't afford the contention, build green on a **second service**. Then cut over in app configuration, because aliases work within one service.
3. **Capture changes from time T0.** Record the change-feed watermark, then start a **dual writer** that applies every upsert and delete to both indexes. Carry a source `docVersion` field in each document.
4. **Backfill green** from a snapshot taken at T0, with push batches of up to 1,000 documents. Read every per-document status (a 207 response means partial failure), and retry 503s with backoff. Indexers must name `jobs-v8` itself.
5. **Validate** before any traffic moves:
   - document counts per country and per category;
   - a sample of 10,000 keys whose `docVersion` matches the source;
   - recall and NDCG on golden queries;
   - 1–5% of production queries mirrored to green, comparing top-10 overlap and latency.
6. **Cut over with the alias.** Aliases are GA in `2026-10-01`, and the app already queries `jobs`. Re-point the alias, then wait at least 10 seconds for it to propagate. Keep blue under dual-write for the rollback window (with the erasure rules in [Q793](#sa-m16/h-q793-rollback-index-restored-an-erased-customer)). Once that window has closed, delete blue; the alias must already point at green, or the delete fails with a 400. Then remove the temporary capacity.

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
| Same service plus partitions | One endpoint, alias cut-over | Indexing competes with queries |
| Second service | Full isolation, tier change possible | Double units during overlap, app-level switch |
| Add a new vector field in place | No full rebuild | Old field stays until a rebuild, holding quota |
| Long dual-write window | Instant rollback | Two write paths to run and reconcile |

#### Follow-up question and quick answer

> **Follow-up:** The backfill takes four days. How do you know green missed nothing that changed during them?
>
> **Quick answer:** Reconcile after you replay the feed. Compare key sets, and `docVersion` per key, between the source and green, with every partition counted. Tombstoned keys must be absent. Cut over only when the diff is empty, or only explained by in-flight events newer than the replay watermark.

> 🔗 **Go deeper:** [Migrating products-v1 to products-v2 without downtime](#de-vector-pipelines/h-migrating-products-v1-to-products-v2-without-downtime) · [Reconciliation: trust, but count](#de-vector-pipelines/h-reconciliation-trust-but-count) · [Sizing Azure AI Search](#azure-semantic-search/h-sizing-azure-ai-search)

### Q793. Rollback index restored an erased customer

> **Scenario.** A B2B document-management SaaS keeps the previous search index for 30 days after each blue-green re-index as a rollback path. After a bad release, rolling back briefly restored documents for a customer who had left and whose data had been erased. How do you reconcile rollback safety with deletion guarantees?

#### Architectural answer

**1. Root cause / core challenge**

Erasure was built as a **one-off event** ("delete from the live index and the source"), when it must be a **lasting state** ("this tenant's data exists nowhere"). The rollback index, a full copy taken before the erasure, sat outside the job's scope. Re-pointing an alias restored it in seconds, and nothing re-applied the deletions since that copy was taken.

There are two further subtleties:

- **Deletes finish asynchronously:** a background process removes documents every few minutes.
- **There is no delete-by-filter:** you delete by key, so the job needs the tenant's key list.

**How to prove it:**

- Compare the erasure ticket's timestamp with the rollback index's creation time.
- Run a `$filter=tenantId eq '...'` count against every index on the service.
- Check application logs for which users received those documents. Search's own logs don't record identities.

**2. Production architectural fix**

1. **Contain and assess.**
   - Delete the tenant's documents from the now-live index by key, after paging the keys out with a filter.
   - Sweep every other copy: older rollback indexes, JSON backups, semantic and answer caches, debug sessions and knowledge stores.
   - Give the DPO the exposure facts: what was visible, for how long and to whom. They decide whether this is a personal data breach under Article 33, with its 72-hour clock.
2. **Keep an erasure ledger.** This is an append-only table of erasure events: a sequence number, the tenant, document keys or hashes, a timestamp and the scope. It holds no document content.
3. **Give every index a watermark.** Each index records the last ledger sequence it has applied, kept in a control table.
4. **Gate every serve.** Only the pipeline's identity may change aliases (Search Service Contributor; nobody else has it). Before any alias flip, whether cut-over or rollback, the pipeline:
   - replays ledger entries above the index's watermark;
   - waits for the background delete to finish;
   - runs probe queries for every erased tenant and requires zero hits.
5. **Keep the rollback index in sync for deletes.** The dual writer from the blue-green rebuild (see [Q792](#sa-m16/h-q792-blue-green-rebuild-of-a-400-gb-search-index)) applies every delete to the old index too, for its whole retention. Then the gate is a safety net, not the only defence.
6. **Shorten and document retention.** Keep rollback copies only as long as releases really need them (illustrative: 7 days, not 30). Write that limit into the retention schedule and the customer DPA.
7. **Use crypto-shredding where it fits.** Large tenants can get their own index with its own customer-managed key, so disabling the key makes that whole index unusable. Note the limits:
   - Keys can be cached for up to 60 minutes.
   - Key Vault purge protection, which CMK requires, keeps a deleted key recoverable until its retention ends.
   - In shared indexes, encrypting retrievable text with per-tenant keys still leaves searchable terms and vectors in plaintext to the engine. So deletion is still required.
8. **Test it.** A pipeline test seeds a synthetic tenant, erases it, rolls back and asserts zero hits.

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

**Points to frame for the DPO** (they decide; you supply the facts):

- **Article 17:** erasure must happen "without undue delay".
- **Article 28(3)(g):** as processor, the SaaS deletes all personal data and "existing copies" at the end of the services, unless the law requires it to be kept.
- **Backups:** some supervisory authorities accept backups that are put beyond use until they are overwritten. A copy that can be swapped into production in seconds is not beyond use.

**3. Key trade-offs**

- **The serve gate adds minutes to an emergency rollback.** A slower rollback beats one that silently breaks erasure.
- **Dual-applying deletes** keeps the old index honest, at the cost of a second write path to monitor.
- **Shorter retention** reduces exposure but narrows the rollback window; pair it with canary releases.
- **An index per tenant for crypto-shredding** runs into index-count limits (for example, 200 indexes on S2). Keep it for the largest or most regulated tenants.

#### Follow-up question and quick answer

> **Follow-up:** Doesn't the erasure ledger itself become a store of personal data you must erase?
>
> **Quick answer:** Store only tenant ids, opaque keys or hashes, and timestamps, never content. Keep each entry as long as the oldest copy that might need it, then compact it away.

> 🔗 **Go deeper:** [Q333. Withdrawn guidance still quoted after deletion](#sa-m07/h-q333-withdrawn-guidance-still-quoted-after-deletion) · [Tombstones: making absence explicit](#de-vector-pipelines/h-tombstones-making-absence-explicit) · [Forgetting: GDPR by design](#rag-memory-security/h-forgetting-gdpr-by-design)

## Choosing and operating the engine (Q794–Q800)

### Q794. Engine choice for EU rail passenger search

> **Scenario.** An EU rail operator's greenfield passenger-support search needs 60 million vectors, hybrid ranking, rich filters, EU data residency and a platform team of four. Compare Azure AI Search, self-hosted Qdrant on AKS, Pinecone, and pgvector or Azure SQL vector search on its existing databases. Which do you choose, and what would change your mind?

#### Architectural answer

**1. Root cause / core challenge**

This is a constraint problem, not a benchmark contest. The binding constraint is **four people**, who must patch, scale, back up, secure and tune whatever you pick.

First, size the corpus (illustrative: 1,024 dimensions):

- **float32:** 60 M × 1,024 × 4 bytes ≈ 246 GB of raw vectors, before graph overhead.
- **int8 scalar quantisation:** about 61 GB.
- **Binary:** about 8 GB, plus originals if you keep them for rescoring.

So compression is part of the choice from day one.

**Hybrid** means BM25 with real language analysers, because passengers write in many EU languages, fused with vectors and ideally reranked. **Residency** covers both the index and the embedding calls.

**2. Production architectural fix**

| Criterion | Azure AI Search | Qdrant on AKS | Pinecone | pgvector / Azure SQL |
|---|---|---|---|---|
| Hybrid | BM25 with language analysers, RRF and the semantic ranker built in | Dense plus sparse or full-text prefetch, fused with RRF or DBSF | Dense plus sparse; you bring the sparse model | You write BM25 or full-text fusion in SQL |
| Filters and tenants | OData filters, pre- or post-filter | Payload indexes, tenant-aware | Metadata filters, namespaces | Full SQL |
| 60 M vectors | Quantisation plus partitions; vector quota per partition | Fits with quantisation and on-disk originals | Serverless | HNSW memory competes with OLTP |
| EU residency | Stays in the chosen geography | Wherever you run AKS | Confirm the region list | Existing EU servers |
| Ops load for four | Lowest | Highest: stateful cluster, upgrades, snapshots | Low, but another vendor | Low, until it hurts the host database |

Notes on each option:

- **Azure AI Search** (branded "Foundry IQ (Azure AI Search)" on Learn). It stores and processes data within the chosen geography. Keep personal data out of object names, which can reach telemetry outside the region.
- **Qdrant on AKS.** It is the most flexible engine. Hybrid queries arrived in v1.10. But you own memory sizing, optimiser behaviour, PDB-safe upgrades and backups.
- **Pinecone.** Before any data goes in, check the current region list for an Azure EU region. If there is none, choosing an AWS or GCP EU region means a third-party processor on another cloud, plus cross-cloud egress.
- **pgvector or Azure SQL.**
  - pgvector's HNSW indexes `vector` only up to 2,000 dimensions (`halfvec` up to 4,000).
  - Azure SQL vector indexes are GA in Azure SQL Database, but there's no built-in semantic ranker.
  - Bolting 60 M vectors onto a transactional database is how [Q795](#sa-m16/h-q795-pgvector-competing-with-payroll-at-month-end) happens.

**My choice: Azure AI Search** in an EU region, set up as follows.

1. Use int8 scalar quantisation with `preserveOriginals` and rescoring. Plan two S2 partitions for headroom (vector quota 150 GB each on services created after May 2024), then validate with a 1% sample.
2. Run at least three replicas, which the SLA needs for queries plus indexing.
3. Use language-specific fields and analysers, hybrid with RRF, and the semantic ranker over the fused top 50.
4. Embed with an Azure OpenAI deployment that keeps processing in the EU (Data Zone EU or regional; see [Q309](#sa-m07/h-q309-eu-residency-across-global-data-zone-and-regional)).
5. Lock it down with private endpoints, Entra RBAC instead of keys, and filters built server-side.
6. Hold an exit plan. Keep vectors and their fingerprints in the lake, so a move to another engine is a re-index, not a re-embed.

**3. Key trade-offs**

- **Managed search buys relevance features and fewer pages.** In return you accept its limits (per-partition quotas, about 10 seconds for an alias to propagate, a fixed HNSW `m` range of 4 to 10) and less control over fusion.
- **What would change my mind:**
  - **Qdrant** if the team grows to include people who run stateful systems, or if you need learned sparse models, custom fusion or much larger scale, where self-hosting cost wins.
  - **pgvector or Azure SQL** if the corpus were a few million rows that must join transactionally with bookings.
  - **Pinecone** if it offers a confirmed Azure EU region and procurement accepts another processor.
  - **A rethink** if the semantic ranker or the needed language analysers aren't available in the chosen region.

#### Follow-up question and quick answer

> **Follow-up:** Finance asks why not just put it in the PostgreSQL database you already pay for?
>
> **Quick answer:** At 60 million vectors, the HNSW working set fights the booking workload for memory and I/O. And you'd still hand-build BM25 fusion and reranking. The database's licence is already paid for; the engineers' time is not.

> 🔗 **Go deeper:** [The big comparison](#azure-semantic-search/h-the-big-comparison) · [Choosing where vectors live](#rag-embeddings-indexes/h-choosing-where-vectors-live) · [Where the vectors live](#de-vector-pipelines/h-where-the-vectors-live)

### Q795. pgvector competing with payroll at month-end

> **Scenario.** A payroll provider adds pgvector similarity search, with 20 million vectors, to the same Azure Database for PostgreSQL flexible server that runs payroll. During month-end runs, vector queries saturate memory and I/O, and payroll batch times double. How do you isolate the workloads, and when does a separate vector store become the right call?

#### Architectural answer

**1. Root cause / core challenge**

Two workloads share one buffer cache, one OS page cache and one IOPS budget, and they have opposite access patterns.

**The size of the vector data (illustrative, at 1,536 dimensions):**

- The vectors alone are about 20 M × 1,536 × 4 bytes ≈ 123 GB.
- An HNSW index holds its own copy of the vectors plus the graph, so the hot set is well over 200 GB.

**What goes wrong:**

- **Cache churn.** HNSW traversal reads graph pages at random. With more data than RAM, every similarity query evicts payroll's hot pages.
- **A shared I/O ceiling.** The month-end batch then reads those pages back from disk, and both workloads hit the same IOPS limit.
- **Extra pressure.** Higher `hnsw.ef_search` touches more pages, and parallel workers multiply the effect.

**How to prove it:**

- `pg_stat_statements`: the vector statements lead on `shared_blks_read`.
- `pg_buffercache`: the HNSW index holds most of `shared_buffers` during the run.
- Wait events show `IO:DataFileRead`.
- In Azure Monitor, disk IOPS consumed sits near 100% exactly while similarity traffic peaks.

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
   - Cap the search role's connections, through the role limit and a small PgBouncer pool.
   - Set a statement timeout and the default `ef_search` (40).
   - During payroll windows, a feature flag degrades similarity search (smaller `k`, or a cached result) instead of letting it compete.
2. **Move reads to a read replica.**
   - Azure allows up to five asynchronous replicas, on General Purpose or Memory Optimized compute only.
   - Its buffer cache and IOPS are its own, so similarity traffic stops evicting payroll pages.
   - Route through the reader virtual endpoint.
   - **The limits:**
     - Replica compute must be equal to or larger than the primary's, which costs money.
     - Index maintenance and any HNSW build or backfill still run on the primary and replicate through WAL.
     - Long queries can be cancelled during replay, while `hot_standby_feedback` trades that for bloat on the primary.
3. **Separate the data for good.**
   - Move the embedding table (id, tenant, vector) to its own flexible server, fed by logical replication of that one table or by an outbox.
   - Drop the vector index from the payroll server.
   - Then size the vector server for vectors:
     - Memory Optimized compute.
     - `halfvec`, which halves storage; HNSW supports it up to 4,000 dimensions.
     - Or `pg_diskann` (0.6.x on Azure, alongside pgvector 0.8.7 in the extension list), whose product quantisation, still marked preview, shrinks the in-memory footprint.
4. **Guard it.**
   - Put month-end in the capacity model.
   - Alert on buffer hit ratio and IOPS consumed.
   - Require any new workload on the payroll server to pass a load test at month-end volumes.

**When a separate vector store is right:**

- **Stay on PostgreSQL** while vectors must join transactionally with relational rows and row-level security, and the corpus fits one server's memory budget.
- **Move to Azure AI Search or similar** when you need BM25 hybrid ranking with language analysers, a semantic ranker, hundreds of millions of vectors, or scaling independent of the OLTP lifecycle.

**3. Key trade-offs**

| Option | Isolation | Cost and risk |
|---|---|---|
| Throttle on the primary | Partial | Cheap, but degrades search at month-end |
| Read replica | Reads only | A full copy at equal or larger compute; writes still hit the primary |
| Separate vector server | Full | A sync pipeline, plus eventual consistency between the two |
| Dedicated search service | Full, plus hybrid features | A new service, and permissions to mirror |

#### Follow-up question and quick answer

> **Follow-up:** Product insists that new payslip documents are searchable within a second. Does the separate server break that?
>
> **Quick answer:** Logical replication lag is usually short but not guaranteed. Measure it at month-end, and show "indexing" in the UI until the document's version reaches the vector server. Don't put the index back next to payroll.

> 🔗 **Go deeper:** [Q636. HA standby versus one replica for everything](#sa-m13/h-q636-ha-standby-versus-one-replica-for-everything) · [Q611. Hot standby feedback bloats the primary](#sa-m13/h-q611-hot-standby-feedback-bloats-the-primary) · [Azure Database for PostgreSQL](#azure-semantic-search/h-azure-database-for-postgresql)

### Q796. Fresh Pinecone writes missing from search

> **Scenario.** A legal-practice SaaS on Pinecone lets users upload a document and ask about it straight away, but for the first few seconds, sometimes longer, searches miss the new file and users assume the upload failed. Why are fresh writes not immediately searchable, and how do you design the product and pipeline around it?

#### Architectural answer

**1. Root cause / core challenge**

Two delays add up, and the product treats both as zero.

- **Pinecone is eventually consistent.** The docs say there can be "a slight delay" before new or changed data is visible to queries, and they give no upper bound. On serverless, a write goes to a request log with a **log sequence number (LSN)**, and Pinecone returns `200 OK` once it is durable. An index builder then moves it into an in-memory memtable, which every query checks. "Acknowledged" means durable, not searchable.
- **The app's own pipeline is usually the bigger gap.** Upload to Blob, queue, parse or OCR, chunk, embed, then upsert. The UI says "uploaded" when the blob lands, often seconds before the first upsert is even sent.

How to prove it: stamp each document with `uploaded_at`, `parsed_at`, `embedded_at` and `upsert_acked_at`, plus the time a probe query first returns it. Then compare the write's `x-pinecone-request-lsn` with the `x-pinecone-max-indexed-lsn` on later query responses. That shows how much of the gap is yours and how much is Pinecone's. These headers exist only for serverless indexes through the Database API. Don't use `describe_index_stats` as a readiness check: the docs warn that record counts miss updates, and miss inserts that are cancelled out by deletes.

**2. Production architectural fix**

1. **Make processing visible.** Give each document a lifecycle: `uploaded`, `processing`, `searchable`, `failed`. The UI shows "Preparing your document" with progress. A silent miss looks like a failed upload. A visible state looks like work in progress.
2. **Read-your-writes in the app, not the index.** The service that chunked and embedded the document already holds its chunks and vectors. Cache them by document ID for a short while (Azure Managed Redis or the job's output in Blob). Then:
   - for questions scoped to the new document, rank its few hundred chunks in-process, or put a short document straight into the prompt;
   - for questions across the corpus, merge those chunks with Pinecone results and remove duplicates by chunk ID.
   Apply the same tenant and matter checks to this path as to the index path.
3. **Track readiness by LSN, not by sleeping.** Record the highest request LSN from the document's upsert batches. A watcher sends a cheap probe query to the tenant's namespace and flips the document to `searchable` once max-indexed LSN ≥ that LSN. Then it evicts the cache entry. If the LSN hasn't caught up after a timeout, keep the cache path and raise an alert.
4. **Separate interactive and bulk lanes.** Use one queue for user uploads and another for migrations and backfills. Bulk work must not delay the document a user is waiting for. Use one namespace per customer, as Pinecone suggests for multitenancy.
5. **Guardrails.** Set an SLO on time-to-searchable, measured from upload to the LSN catch-up. Add a synthetic canary document every few minutes, and alert on queue age.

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

- **Cache path.** Users get answers from the first second. The cost is a second retrieval path that must enforce the same access rules.
- **LSN tracking.** It is exact, but tied to serverless and the Database API, so the logic changes if you move tier or vendor.
- **Honest UX vs perceived speed.** A visible processing state costs a little polish but removes the support tickets.
- **When to choose differently:** if a few seconds' staleness is acceptable across the board, the status indicator alone may be enough.

#### Follow-up question and quick answer

> **Follow-up:** A user deletes a privileged document by mistake. Can it still appear in answers for a while?
>
> **Quick answer:** Yes. Deletes are eventually consistent too, and Pinecone says even a caught-up LSN doesn't guarantee the records are unchanged. Before results reach the model, check them against your system of record: drop any chunk whose document is tombstoned or whose matter access has changed.

> 🔗 **Go deeper:** [Freshness SLAs: promise per attribute, measure end to end](#de-vector-pipelines/h-freshness-slas-promise-per-attribute-measure-end-to-end) · [The ingestion pipeline: event-driven, idempotent, replayable](#rag-ingestion/h-the-ingestion-pipeline-event-driven-idempotent-replayable) · [Q335. Matter revocation lags behind indexed ACLs](#sa-m07/h-q335-matter-revocation-lags-behind-indexed-acls)

### Q797. DacPac publish drops the DiskANN index

> **Scenario.** A procurement platform's nightly DacPac deployment to Azure SQL Database leaves its DiskANN vector index missing, and supplier-matching queries quietly fall back to full scans that take 9 s instead of 80 ms. Why did the pipeline lose the index, and how do you manage vector indexes outside the schema tooling?

#### Architectural answer

**1. Root cause / core challenge**

The DacPac publishes a desired state, and that state can't include the vector index.

- **Learn says plainly that "vector indexes can't be deployed with DacPac".** It also notes that a schema-only DACPAC deployment can succeed **without creating** the index when the table has fewer than 100 non-`NULL` vectors, and DacFx won't add it later.
- **SqlPackage removes what the model lacks.** `DropIndexesNotInSource` defaults to **True**. To the publish engine, an index that exists only in the target is drift, and it drops it. `AllowTableRecreation` also defaults to True, so a column change that rebuilds the table loses any object that isn't in the model.
- **The failure is quiet by design.** When `VECTOR_SEARCH` finds no matching ANN index, it raises a warning and runs an exact kNN scan. Results stay correct, so nothing errors. Latency goes from 80 ms to 9 s.

How to prove it:

- Produce the deploy report (`/DeployReportPath`) or script (`/DeployScriptPath`) for last night's build and look for the `DROP INDEX`.
- After the deploy, `sys.vector_indexes` has no row for the table.
- Query Store shows a plan change for the matching query, starting at the deployment time.

**2. Production architectural fix**

1. **Restore it now.**
   - Recreate the index with `CREATE VECTOR INDEX` once the table holds at least 100 non-`NULL` vectors.
   - New indexes use the latest version, which supports full DML, so the table stays writable.
   - Queries keep falling back to kNN until the build finishes, so run it off-peak.
2. **Stop the publish from dropping it.**
   - Simplest: set `/p:DropIndexesNotInSource=False`. The cost is that you also stop cleaning up drift in ordinary indexes.
   - Narrower: a deployment contributor (`AdditionalDeploymentContributors`) that removes drops of the vector index from the plan.
   - Keep `VerifyDeployment` on. Plan verification flags the loss of target-only objects, such as indexes, that a change would force.
3. **Own the index in a step after the publish.** Run an idempotent script as its own pipeline stage, with a timeout sized for an index build. Don't hide it inside the DacPac's post-deploy script. The script creates the index if it is missing, checks that its version is 3, and fails the run if it still isn't there.
4. **Smoke-test the path, not the schema.** After deploy, run a canary supplier match and assert two things: the plan uses the vector index, and latency is under budget. A green deployment that leaves a 9 s query is a failed deployment.
5. **Monitor between deploys.** Alert on a missing `sys.vector_indexes` row, and on `sys.dm_db_vector_indexes` where `last_background_task_succeeded = 0` or `graph_catchup_pending_percent` stays high.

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
| `DropIndexesNotInSource=False` | One flag; nothing is lost | Drift in ordinary indexes piles up |
| Deployment contributor | Precise | Custom code to maintain across DacFx upgrades |
| Separate index stage | Clear ownership, long timeout | Two sources of truth for the schema |
| `FORCE_ANN_ONLY` hint | A missing index fails loudly | An outage instead of a slow answer |

Keep the kNN fallback for availability, and make the alert the loud part.

#### Follow-up question and quick answer

> **Follow-up:** Test environments are refreshed nightly from a BACPAC export. Are they safe?
>
> **Quick answer:** From DacFx 170.5.96, a BACPAC carries vector indexes and creates them after the data loads, as long as the table has at least 100 qualifying rows. With older DacFx, drop the indexes before export and recreate them after import. Either way, check `sys.vector_indexes` after every import.

> 🔗 **Go deeper:** [Q474. Vector search in Azure SQL or a search service](#sa-m10/h-q474-vector-search-in-azure-sql-or-a-search-service) · [Q569. Forced plan that silently stopped forcing](#sa-m12/h-q569-forced-plan-that-silently-stopped-forcing)

### Q798. Cutting 40 services over to the new vector index

> **Scenario.** A building-materials supplier's quoting app on Azure SQL Database moves to the latest DiskANN vector index version for full DML and iterative filtering. Every query still using the old `TOP_N` argument now fails, and the old index cannot simply be upgraded. How do you plan the cut-over across 40 services without a search outage?

#### Architectural answer

**1. Root cause / core challenge**

The index version and the query syntax are coupled, and the version can't change in place.

- **No in-place upgrade.** Learn says indexes built with the earlier structure must be dropped and recreated. New indexes automatically get version 3. Dropping the old one "immediately disables approximate vector search" until the new one is built.
- **Version 3 rejects `TOP_N`.** It returns Msg 42274 ("does not support explicit TOP_N parameter"). Queries must use `SELECT TOP (N) WITH APPROXIMATE ... ORDER BY distance`. Learn presents `TOP_N` as the syntax for earlier indexes, so treat the two forms as **not interchangeable**. A big-bang swap breaks every service that hasn't been redeployed.
- **The semantics change too.** Old indexes post-filter: services asked for an oversized `TOP_N` and filtered afterwards. Version 3 filters *during* the search and keeps going until it has N qualifying rows, so the same request returns a different, usually better, result set.
- **New syntax rules:**
  - `ORDER BY` must be on distance only, ascending.
  - `CROSS APPLY` and `GROUP BY` need a subquery.
  - `VECTOR_SEARCH` can't sit in a view.
  - Drop `WITH APPROXIMATE` and `TOP ... ORDER BY distance` silently becomes an exact kNN scan.

How to prove the scope:

- Search Query Store (`sys.query_store_query_text`) and the code for `TOP_N`.
- Read the index version from `JSON_VALUE(build_parameters, '$.Version')` in `sys.vector_indexes`.

**2. Production architectural fix**

1. **Inventory.** Group the 40 services by pattern: plain top-k, filtered, joined, aggregated, `CROSS APPLY`.
2. **Put a compatibility layer in first, with no behaviour change.** A procedure such as `search.SimilarProducts` takes the query vector, k and the filters. Each service moves to it behind its own flag while the procedure still uses `TOP_N` on the old index. Then remove the services' `SELECT` on the embedding tables and grant `EXECUTE` only, so nobody can call `VECTOR_SEARCH` directly again.
3. **Build a shadow table.**
   - Copy the embeddings in batches into `dbo.ProductEmbedding_v3` and create the version 3 index there. It needs at least 100 non-`NULL` rows.
   - Make the catalogue writer write to both tables. The old table is read-only, or uses a stale index under `ALLOW_STALE_VECTOR_INDEX`, so follow its existing load routine there.
   - Watch `sys.dm_db_vector_indexes` until `graph_catchup_pending_percent` settles.
4. **Shadow-compare.** For a sample of calls, the procedure runs both branches and logs overlap at k and latency. Agree with the business that iterative filtering is *meant* to change filtered results.
5. **Flip gradually.** Move service by service, or by percentage, through a flag table the procedure reads. Rollback is a flag change, because the old table and index still exist.
6. **Retire the old path.** Once every service has run on version 3 for a full quoting cycle, drop the old table. Ban `TOP_N` in code review and alert on Msg 42274.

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

- **Double storage during the overlap.** As an illustration, 5 million rows × 1,536 dimensions × 4 bytes is about 31 GB of vectors before index overhead. Check the tier's storage headroom.
- **The procedure is a chokepoint** for latency and for change. It is also the only reason 40 teams don't have to deploy on the same night.
- **Dual writes can drift.** Reconcile counts and hashes nightly until the old table is retired.
- **When to choose differently:** with a handful of callers and a quiet window, a drop and recreate under the kNN fallback is simpler. With 40 callers it isn't.

#### Follow-up question and quick answer

> **Follow-up:** The old index still works. Why not leave it?
>
> **Quick answer:** Learn marks earlier index versions as deprecated and due to be retired. They also keep the table read-only, or stale, and post-filtering returns short result lists. Migrating now happens on your schedule, with a compatibility layer, rather than on the retirement date.

> 🔗 **Go deeper:** [Q474. Vector search in Azure SQL or a search service](#sa-m10/h-q474-vector-search-in-azure-sql-or-a-search-service) · [Migrating products-v1 to products-v2 without downtime](#de-vector-pipelines/h-migrating-products-v1-to-products-v2-without-downtime)

### Q799. Re-dimensioning a Cosmos DB vector container

> **Scenario.** A telematics firm stores driver-event embeddings in Azure Cosmos DB for NoSQL and must move from 1,536 to 1,024 dimensions. The vector policy cannot be edited in place, and a new container cannot join the shared-throughput database it uses for everything else. What does the migration involve, and how do you avoid losing writes?

#### Architectural answer

**1. Root cause / core challenge**

- **The policy is fixed per path.** A container's vector policy sets `path`, `dataType`, `dimensions` and `distanceFunction`. The indexing-policy page says vector policies and indexes are "immutable after creation". The main vector search page, updated November 2026, is softer: you can **add or remove paths**, but you can't change an existing path's settings. Learn disagrees with itself here, so test in a scratch account. Either way, `/embedding` can't become 1,024-dimensional in place.
- **The throughput constraint is real.** Learn's current limitations say vector indexing and search "aren't supported on accounts with Shared Throughput". So the new container needs dedicated throughput:
  - either as a dedicated-throughput container in that database (confirm vector support for that setup first);
  - or in a new database.
- **Writes get lost in the copy, not in the cut-over.** A one-off export misses writes made during the copy. The change feed in **latest version mode** catches creates and updates but **not deletes**, so deleted events come back to life in the new container. **All versions and deletes** mode captures deletes, but it needs continuous backup, starts only from "now" or a checkpoint, and isn't supported on accounts that have ever merged partitions.
- **Re-embedding is the long pole.** You need 1,024-dimension vectors from a model.
  - If today's vectors come from `text-embedding-3-small` or `text-embedding-3-large`, the `dimensions` parameter produces 1,024 natively.
  - Truncating the stored vectors and re-normalising them may come close, but validate that against a re-embedded sample before you trust it.
  - Vectors from `text-embedding-ada-002` must be re-embedded from the source text.

**2. Production architectural fix**

1. **Prepare deletes first.** Switch writers to soft delete (`deleted: true` plus a per-item TTL), so deletes reach the change feed as updates. If continuous backup is already on and partitions have never merged, all versions and deletes mode is the alternative.
2. **Create the target with its policy at creation time.**
   - Name it `driverEvents_v2`, with dedicated autoscale throughput.
   - Use the same partition key, unless you have a reason to fix it now.
   - Set `/embedding1024` to `float32`, 1,024 dimensions, cosine, with a `diskANN` index.
   - Put the vector path in `excludedPaths` to keep insert RU down.
   - `diskANN` needs at least 1,000 vectors before it stops falling back to a full scan.
3. **Backfill and forward with one mechanism.** Run a change feed processor on the old container from the beginning. For each item it re-embeds, then upserts by the same `id` and partition key, skipping anything with an older `_ts`. Every write that lands during the backfill flows through the same path, so nothing depends on a perfect application dual-write. Throttle on both embedding TPM and target RU. Learn warns that ingesting more than 5 million vectors in a short time can need extra index build time.
4. **Validate.** Compare counts per partition key, and score recall on both containers against your judged set.
5. **Cut over in stages.**
   - Wait until the estimator shows lag near zero.
   - Flip writers to the new container behind a flag, and let the processor drain the tail.
   - Flip readers, whose query embeddings must come from the same model at 1,024 dimensions. Pin model and dimension together in one config value.
   - For a rollback window, either keep writers dual-writing to the old container, or run a reverse feed from new to old.
6. **Decommission** the old container after the rollback window.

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

- **Storage drops by a third per vector.** With `float32`, 1,536 × 4 = 6,144 bytes becomes 1,024 × 4 = 4,096 bytes. Recall may also fall, so measure it.
- **Dedicated throughput** is now a separate line item you size, not a share of the pool.
- **Soft deletes** mean readers filter `deleted` until TTL purges the items.
- **Change feed forwarding vs dual-write.** Forwarding has lag but one source of truth. App dual-write is instant, but partial failures need reconciliation.

#### Follow-up question and quick answer

> **Follow-up:** Can you just add `/embedding1024` to the existing container and skip the migration?
>
> **Quick answer:** Only if your test confirms the "add a path" behaviour, because Learn's pages disagree. Even then you re-embed every item through the same change feed and pay a write per document, and removing the old path later is another policy change to test.

> 🔗 **Go deeper:** [Q684. Four leases cap twenty change feed instances](#sa-m14/h-q684-four-leases-cap-twenty-change-feed-instances) · [8. Cosmos DB: a vector policy and a tenant-scoped query](#rag-embeddings-indexes/h-8-cosmos-db-a-vector-policy-and-a-tenant-scoped-query) · [Migrating products-v1 to products-v2 without downtime](#de-vector-pipelines/h-migrating-products-v1-to-products-v2-without-downtime)

### Q800. Leaked Qdrant key shared by 14 services

> **Scenario.** A logistics firm's self-hosted Qdrant on AKS uses one static API key shared by 14 services, and that key turns up in a public fork of an internal repository. What can an attacker do with it, and how do you move to scoped tokens, network isolation and rotation without a search outage?

#### Architectural answer

**1. Root cause / core challenge**

**What the key allows.** Qdrant's `api_key` is the **admin** key. Whoever holds it can:

- read every collection's points and payloads (shipment, customer or route data);
- upsert points, which poisons the RAG answers that rely on retrieval;
- delete points or whole collections;
- change collection configuration;
- take snapshots, which is a bulk copy of the data.

With `jwt_rbac` on, the same key also **signs** JWTs, and the docs say anyone who knows it can authorise new tokens. So the leak hands over a token-minting key too.

**How far it reaches depends on the network.** If the Service is a `LoadBalancer` or sits behind public ingress, anyone on the internet can use the key. If it is `ClusterIP` only, an attacker first needs a foothold, which the fork's manifests may help with. TLS is off by default, so inside the cluster the key also crosses the wire in clear.

**Why it wasn't rotated.** One key shared by 14 services means rotating it touches 14 deployments at once, and no request can be traced back to a service.

How to establish it:

- commit and fork dates from Git history;
- ingress and NSG flow logs for unknown source IPs;
- unexpected snapshots, collections or point counts.

**2. Production architectural fix**

1. **Contain within hours.**
   - Remove any public path first: drop public ingress, or set `loadBalancerSourceRanges`. That needs no key change.
   - Get the fork taken down, but assume the key is already copied.
2. **Rotate without an outage.** Qdrant 1.17 or later supports `alt_api_key`, a second key that "acts identically" to the primary:
   - Roll the new key in as `alt_api_key` one peer at a time.
   - Move all 14 services to the new key.
   - Promote it to `api_key` and remove the old one.
   - Keep both keys on every peer until the rotation is done, and keep that window short.
   - On older versions, upgrade first or accept a coordinated restart.
   - Removing the old key also invalidates any JWTs minted with it, because tokens are tied to the key that signed them.
3. **Investigate and repair.** Vectors are derived data. If you suspect poisoning, rebuild the affected collections from the source systems behind an alias swap. Treat any snapshot taken in the exposure window as a breach event for the data protection officer.
4. **Scope access.**
   - Turn on `jwt_rbac`.
   - A small token service holds the admin key in Key Vault, and only that service sees it. It issues short-lived JWTs per service, with `access` scoped per collection: `r` for the many read-only consumers and `rw` only for ingestion.
   - Add `value_exists` for revocation without rotation.
   - As an interim step, `read_only_api_key` immediately cuts what most readers can do.
5. **Isolate the network.**
   - Use a `ClusterIP` Service only, with a default-deny `NetworkPolicy` that admits port 6333/6334 only from labelled client namespaces.
   - Turn on `enable_tls`, plus `cluster.p2p.enable_tls` between peers.
   - Use a private AKS API server.
6. **Deliver secrets properly.**
   - Use the Key Vault provider for the Secrets Store CSI driver with workload identity, and turn on rotation (it polls every 2 minutes by default).
   - Clients must re-read the mounted file. Environment variables don't refresh.
7. **Guardrails.**
   - Turn on secret scanning with push protection.
   - Turn off public forking of internal repositories.
   - Rotate on a schedule, so rotation is routine rather than an emergency.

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

- **Token service.** A new dependency; cache tokens until shortly before `exp`.
- **Short-lived JWTs** limit the blast radius; each signing-key rotation re-mints all tokens, cheap once automated.
- **NetworkPolicy and TLS** need a policy-enforcing CNI and certificate management; worth it for customer data.
- **When to choose differently:** a managed vector service with Entra RBAC, such as Azure AI Search, removes the shared-secret model altogether, at the cost of a migration.

#### Follow-up question and quick answer

> **Follow-up:** Could the attacker have minted long-lived JWTs before you rotated?
>
> **Quick answer:** Yes, if `jwt_rbac` was on. Those tokens die when the old key leaves both `api_key` and `alt_api_key`, because Qdrant doesn't carry tokens across a key change. That is why completing the rotation, not just starting it, ends the incident.

> 🔗 **Go deeper:** [Q307. Leaked resource key to Entra-only access](#sa-m07/h-q307-leaked-resource-key-to-entra-only-access) · [Q699. Leaked two-year SAS on 3,000 field devices](#sa-m14/h-q699-leaked-two-year-sas-on-3-000-field-devices) · [Identity is the perimeter](#sec-zero-trust/h-identity-is-the-perimeter)


> **Module 16 is complete.** Module 17 (data engineering and lakehouse pipelines, Q801–Q850) comes next; its titles are in [Index Part 4](#sa-index-4/h-module-17-data-engineering-etl-lakehouse-pipelines-q801-q850).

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
