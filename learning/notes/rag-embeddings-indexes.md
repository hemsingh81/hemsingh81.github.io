---
title: Chapter 6 · Embeddings and vector index internals
track: RAG and LLM Applications
date: 2026-12-02
summary: What an embedding is geometrically, dense vs sparse vectors, cosine vs dot product vs Euclidean and why normalisation matters, Matryoshka truncation with the dimensions parameter, the current Azure embedding models, how flat, IVF, HNSW and DiskANN indexes work, scalar and binary quantisation with oversampling and rescoring, the memory maths at 40 million chunks, a zero-downtime re-embedding migration, and how to choose between Azure AI Search, Cosmos DB, PostgreSQL, Azure SQL and Azure Managed Redis.
---

## In short

An **embedding** turns a piece of text into a list of numbers: a point in a space with hundreds or thousands of dimensions, placed so that texts with similar meaning land near each other. A **vector index** is the data structure that finds the nearest points to a query quickly, without comparing the query to every point. Retrieval quality and retrieval cost both live in these two things, and both have sharp edges that don't show up in a demo with 5,000 chunks.

Think of a vast library where books are shelved by *meaning* instead of by title. Every book has coordinates. To answer a question, you work out the question's coordinates and walk to the nearest shelves. Three things can go wrong. You can shelve half the books using one map and the other half using another (**mixed vector spaces**). The library can grow so big that the map no longer fits in the building (**index memory**). And you can measure "nearest" with the wrong ruler (**cosine vs dot product**). DocuMind hits all three in month 5.

This chapter covers:

1. **Geometry**: what an embedding is, why direction matters more than length, and dense vs sparse (BM25, SPLADE) representations.
2. **Similarity metrics**: cosine, dot product and Euclidean distance, when they agree, and why normalisation is the hinge.
3. **Matryoshka (MRL) truncation**: shortening vectors with the `dimensions` parameter, and what you give up.
4. **Current embedding models** on Azure as of December 2026, and their retirement dates.
5. **Index internals**: flat (exhaustive), IVF, HNSW (layers, `m`, `efConstruction`, `efSearch`) and DiskANN.
6. **Quantisation**: scalar (int8) and binary, the memory maths at 40 million chunks, and getting quality back with oversampling and rescoring.
7. **Re-embedding migrations**: dual indexes, backfill, shadow evaluation and an alias switch.
8. **Choosing a vector store**: Azure AI Search, Cosmos DB, PostgreSQL with pgvector or pg_diskann, Azure SQL and Azure Managed Redis.

Key facts to anchor on:

- **Vectors from different models live in different spaces.** You can't compare them, mix them in one field, or "upgrade" them. Changing the model means re-embedding everything. Same dimension count doesn't mean same space.
- Azure OpenAI's `text-embedding-3-large` returns 3,072 dimensions, and the `dimensions` parameter shortens it (Matryoshka). DocuMind uses **1,024**. All Azure OpenAI embedding models, including the `-3` family and ada-002, **retire on 2028-02-09**, and no successor is listed as of late November 2026.
- **Cosine** is the metric to use for Azure OpenAI embeddings in Azure AI Search. For unit-length vectors, cosine, dot product and Euclidean distance all rank results identically. For vectors that aren't unit length, they don't.
- Azure AI Search uses **HNSW** (defaults `m` = 4, `efConstruction` = 400, `efSearch` = 500) or exhaustive KNN. It has no DiskANN. Cosmos DB, PostgreSQL (pg_diskann, GA) and Azure SQL (GA in Azure SQL Database) do.
- At 40 million chunks, full-precision 3,072-dimension vectors need about **492 GB** for the raw vectors alone. At 1,024 dimensions with int8 scalar quantisation, about **41 GB**. With binary quantisation, about **5 GB**. Rescoring with oversampling (default 4×) recovers most of the lost quality.

> 🔗 **Deep dive:** the beginner's on-ramp for this chapter is [Embeddings in depth](#azure-embeddings) (especially [The Matryoshka idea](#azure-embeddings/h-the-matryoshka-idea), [A tiny worked example](#azure-embeddings/h-a-tiny-worked-example) and [7. Storage maths, compression and quantization](#azure-embeddings/h-7-storage-maths-compression-and-quantization)) and [Semantic search and vector stores](#azure-semantic-search) (especially [HNSW knobs (as named in Azure AI Search)](#azure-semantic-search/h-hnsw-knobs-as-named-in-azure-ai-search) and [The big comparison](#azure-semantic-search/h-the-big-comparison)). This chapter is the engineering depth: the internals, the maths and the migration.

## The production AI failure

### Month 5, Monday 08:50: the German answers go strange

The month-4 chunking rebuild is a success. Recall@5 on Mrunal Ghate's golden set has gone from 0.61 to 0.92, and Sushma Karve has signed two more contract-analysis tenants, one in Germany and one in Poland.

On Monday morning, Satish Limaye's support team starts forwarding odd conversations. German-speaking users of the contract assistant are getting answers that cite the right contract but the wrong clauses: a question about notice periods returns the data protection clause; a question about payment terms returns a schedule of definitions. English-speaking users are fine. Nothing is down. Latency is normal. No errors in the logs.

By 11:00, Gitanjali Sathe has a pattern. For German tenants, the vector half of the hybrid query is returning chunks that look almost random. The keyword half (BM25) is still finding good matches, and because hybrid search fuses the two lists with reciprocal rank fusion, the BM25 hits keep the answers *plausible*. That's why nobody noticed for three days. Pure vector search would have failed loudly; hybrid search failed quietly.

### 11:20: two maps in one library

The cause takes another hour to find. In week 3 of month 5, after complaints about German and Polish retrieval quality, Nilesh Bapat had been asked to evaluate Cohere's `embed-v-4-0`, which is sold through Azure and supports ten languages. His offline test on 400 German questions looked promising. The plan agreed at stand-up was: "re-embed the German tenants and see if it helps".

Nilesh wrote a job that read each German tenant's chunks from `contracts-v2`, embedded them with `embed-v-4-0` at 1,024 dimensions, and merged the new vectors back into the same `contentVector` field. He ran it on Friday evening so it would finish over the weekend. It did, without a single error.

The query path was never changed. On Monday, German users' questions were still embedded with `text-embedding-3-large` at 1,024 dimensions and compared against chunk vectors produced by a completely different model.

Both models output 1,024 numbers. The index field was declared as 1,024 dimensions. The schema check passed. But the numbers mean entirely different things. Dimension 17 in one model has nothing to do with dimension 17 in the other. Comparing them is like giving directions in latitude and longitude to someone whose map uses a different projection and grid: the numbers are in the right format, and they take you somewhere arbitrary.

```mermaid
flowchart LR
  subgraph IDX["contracts-v2, one vector field, 1024 dims"]
    E1["English chunks<br/>text-embedding-3-large space"]
    D1["German chunks<br/>embed-v-4-0 space"]
  end
  Q["German question"] --> QE["Query embedded with<br/>text-embedding-3-large"]
  QE -->|"same space: meaningful"| E1
  QE -->|"different space:<br/>similarity is noise"| D1
  D1 --> R["Random-looking<br/>vector results"]
  R --> RRF["RRF with BM25<br/>keeps answers plausible"]
```

> **Aha!** Nothing in the vector index can tell you which model made a vector. A vector is just a list of floats. If you don't record the model on every chunk and check it at query time, the system will happily compare apples with a different species of fruit and return a confident score.

Nilesh was mortified. You were clear in the channel: "He was asked to run an experiment and he ran it. The system had no guard that said 'this field only accepts vectors from model X', no separate index for experiments, and no check on the query side. We'll build all three." The fix for the German tenants was a rollback: re-embed their chunks with `text-embedding-3-large` from the stored text, which took nine hours.

### Wednesday 14:10: the index that wouldn't fit

While the German rollback runs, Pradyumna Kale, the platform and SRE lead, raises a different alarm. Contract volume has grown fast: with the new tenants and the parent-child children from month 4, `contracts-v2` is heading for about 40 million child chunks within the quarter.

The original design, inherited from the prototype, stored full 3,072-dimension float32 vectors. Pradyumna has done the arithmetic:

```text
40,000,000 vectors × 3,072 dimensions × 4 bytes = 491.5 GB of raw vectors
```

That's before the HNSW graph, before keyword indexes, before replicas for availability. Azure AI Search limits the **vector index size per partition** (at the time of writing, for new services in most regions, 35 GB on S1, 150 GB on S2 and 300 GB on S3), and the vector index has to be held in memory to be fast. At full precision, `contracts-v2` would need at least two S3 partitions just for vectors, multiplied by every replica. Pradyumna's illustrative estimate for the search tier alone is more than the rest of the platform combined.

"We're paying to keep 3,072 numbers per chunk in RAM," he says, "and nobody has measured whether we need more than a third of them."

### Thursday 10:00: the metric that ran backwards

The third problem surfaces in the same week. Pradyumna's team has been piloting PostgreSQL with pgvector as a cheaper store for the `support-kb` index, to see whether DocuMind could run small tenants without a search service. Satish's agents testing the pilot report that "it always finds the *least* relevant article".

The query was:

```sql
SELECT id, title FROM support_chunks
ORDER BY embedding <#> $1 DESC     -- intended: highest inner product first
LIMIT 5;
```

pgvector's `<#>` operator returns the **negative** inner product, so that `ORDER BY ... ASC` gives the most similar rows first and the index can be used. Sorting it `DESC` returned the least similar rows, and also stopped the HNSW index from being used, so the query was slow as well as wrong.

When Gitanjali reviews the pilot code, she finds a subtler problem in an AI Search experiment next to it. To save re-embedding cost, someone had shortened existing 3,072-dimension vectors to 1,024 by simply keeping the first 1,024 numbers, and set the experimental index's metric to `dotProduct` "because OpenAI vectors are normalised, so it's the same as cosine and a bit faster". The original vectors *were* unit length. The sliced ones weren't: each kept a different share of its original length. With dot product, chunks whose first 1,024 numbers happened to carry more of the vector's length ranked higher regardless of meaning.

```mermaid
timeline
  title Month 5, three vector problems in one week
  section Week 3
    Friday evening : German chunks re-embedded with embed-v-4-0 into contracts-v2
  section Week 4
    Monday : German answers cite wrong clauses, hybrid masks it
    Monday afternoon : Mixed vector spaces found, rollback re-embed starts
    Wednesday : Index memory forecast hits 492 GB of raw vectors
    Thursday : pgvector pilot sorts inner product the wrong way
    Thursday afternoon : Sliced vectors used with dotProduct
    Friday : Review and the vector platform standard
```

### Friday: the review

Anand Deshmukh, the CTO, wants one standard, not three fixes. The review produces it:

| Finding | Root cause | Standard |
|---|---|---|
| Mixed vector spaces in one field | No record of the model per vector; experiments ran against the production index | `embeddingModel` on every chunk; one model per vector field; query-side guard; experiments in their own index |
| Rollback took nine hours | Re-embedding was improvised | A rehearsed re-embedding migration: dual indexes, backfill, shadow evaluation, alias switch |
| 492 GB of raw vectors forecast | Full 3,072 dimensions at float32, never measured against a smaller setting | 1,024 dimensions via MRL, int8 scalar quantisation, rescoring with oversampling, proven on the golden set |
| Inner product sorted backwards | pgvector operator semantics misunderstood | Use cosine distance `<=>` ascending; code review checklist for operators |
| Sliced vectors used with dot product | Manual truncation without re-normalising | Use the `dimensions` parameter (or re-normalise); use `cosine` unless there's a measured reason not to |
| No decision on where vectors live | Each team picked its own store | A documented choice per workload: AI Search, Cosmos DB, PostgreSQL, Azure SQL or Redis |

Jayashree Mokashi, the CEO, asks the question that frames the chapter: "Why does a list of numbers need this much engineering?" The honest answer is that the numbers are only meaningful relative to the model that made them and the ruler you measure them with, and the index that searches them is a trade between memory, speed and accuracy that you have to choose deliberately. The rest of this chapter is how.

## Under the hood

### What an embedding is, geometrically

An embedding model reads a text and outputs a fixed-length list of numbers, for example 3,072 of them for `text-embedding-3-large`. Treat that list as the coordinates of a point, or equivalently as an arrow from the origin to that point, in a 3,072-dimensional space.

The model was trained so that texts which mean similar things produce arrows pointing in similar **directions**. "The supplier's liability is capped at twelve months' fees" and "Brightwater's total liability can't exceed a year of charges" point almost the same way. "Either party may terminate on 90 days' notice" points somewhere else. Nobody chose what each dimension means; the training process spread meaning across all of them, so you can't read dimension 17 as "legal-ness". You can only compare arrows with each other.

Three properties matter for engineering:

1. **Direction carries the meaning; length mostly doesn't.** Azure OpenAI's embedding models return vectors **normalised to length 1**, so every arrow ends on the surface of a giant sphere, and "similar" means "close together on the sphere". Other models may not normalise; check before you choose a metric.
2. **Scores are relative, not absolute.** Embeddings tend to occupy a narrow cone of the sphere rather than spreading evenly, so even unrelated texts often have cosine similarities well above zero. A cosine of 0.45 isn't "45% relevant". Compare candidates with each other; never treat a raw similarity as a probability or a universal threshold.
3. **A space belongs to one model.** Two models produce two unrelated coordinate systems, even at the same dimension count. Vectors from different models can't be compared, averaged or mixed. This is the whole of the month-5 German incident.

Here's an illustrative two-dimensional projection of a few DocuMind chunks. Real embeddings have 1,024 dimensions, and squashing them to two loses a lot, but the clustering intuition survives:

```mermaid
quadrantChart
  title Illustrative 2D projection of chunk embeddings
  x-axis Commercial terms --> Legal risk
  y-axis Operational --> Financial
  quadrant-1 Liability and indemnity
  quadrant-2 Fees and payment
  quadrant-3 Service operations
  quadrant-4 Data and confidentiality
  Liability cap 12.1: [0.78, 0.82]
  Cap exceptions 12.3: [0.84, 0.7]
  Indemnity 15.1: [0.9, 0.76]
  Payment terms 8.2: [0.3, 0.85]
  Late payment interest: [0.22, 0.74]
  Service levels 6.1: [0.25, 0.25]
  Support hours: [0.15, 0.15]
  Data protection 14.2: [0.8, 0.3]
  Query data leak cap: [0.82, 0.62]
```

The query "is liability capped for a data leak?" lands between the liability cluster and the data-protection cluster, closest to 12.3, which is what you'd want after the month-4 contextual prefixes. The axis labels are an interpretation of the projection, not real dimensions.

### Dense vs sparse vectors

A **dense** vector, like an embedding, has a value in every dimension: 1,024 numbers, almost none of them zero. It captures meaning, paraphrase and cross-language similarity. It's weak on exact tokens it rarely saw in training: error codes like `ERR-9042B`, SKUs, clause numbers, rare surnames.

A **sparse** vector has one dimension per word in a vocabulary (tens of thousands of dimensions), and almost all of them are zero. Only the terms present (or relevant) get a weight.

- **BM25** is the classic sparse representation: a term's weight grows with how often it appears in the chunk (with diminishing returns), shrinks with how common it is across the corpus (inverse document frequency) and is normalised for chunk length. It's not usually stored as a vector, but an inverted index is exactly a sparse-vector index: for each term, the list of chunks with a non-zero weight. It is unbeatable for exact matches, and it's what kept the German answers plausible in the incident.
- **SPLADE** ("SPLADE: Sparse Lexical and Expansion Model for First Stage Ranking", Formal, Piwowarski and Clinchant, arXiv 2107.05720, SIGIR 2021; v2 in arXiv 2109.10086) is a **learned** sparse model. A transformer reads the text and outputs a weight for every vocabulary term, including terms that *aren't* in the text but are implied by it ("terminate" may light up "cancellation"). You get much of BM25's exactness and interpretability, plus some of a dense model's paraphrase handling, and it still runs on an inverted index.

| Representation | Dimensions | Non-zeros | Strength | Weakness |
|---|---|---|---|---|
| Dense embedding | 256–3,072 | All | Meaning, paraphrase, cross-language | Exact codes, rare terms, numbers |
| BM25 | Vocabulary size | Terms in the chunk | Exact terms, IDF weighting, no model | Synonyms, paraphrase, other languages |
| SPLADE | Vocabulary size (about 30,000) | Tens to a few hundred | Exact terms plus learned expansion | Needs a hosted model; vocabulary is the model's |

On Azure, BM25 is built into Azure AI Search, Cosmos DB full-text search and PostgreSQL full-text search. Learned sparse vectors need somewhere to store them: pgvector has a `sparsevec` type (from 0.7.0) that fits SPLADE output, while Azure AI Search has no dedicated learned-sparse field type at the time of writing (check the current docs). In practice, most Azure teams combine BM25 with dense vectors in a **hybrid** query, which is the subject of Chapter 7, and the `ERR-9042B` problem is that chapter's crisis.

### Similarity metrics: three rulers

Given a query vector **q** and a chunk vector **d**:

- **Dot product**: multiply matching coordinates and add them up: q·d. Larger is more similar. It grows with *both* the angle between the arrows and their lengths.
- **Cosine similarity**: the dot product divided by both lengths: q·d / (|q| |d|). It's the cosine of the angle between the arrows, from −1 to 1, and it ignores length entirely. Stores usually index **cosine distance** = 1 − cosine similarity, where smaller is closer.
- **Euclidean (L2) distance**: the straight-line distance between the two points: |q − d|. Smaller is closer. It cares about length *and* direction.

The key identity: if both vectors have length 1, then |q − d|² = 2 − 2 (q·d), and q·d equals the cosine. So **for unit vectors, all three metrics produce exactly the same ranking**. Dot product is then just cosine without the division, which is why some systems prefer it for speed.

When vectors aren't unit length, the rulers disagree. A tiny worked example with three two-dimensional vectors:

```text
a = (3, 4)   length 5          b = (6, 8)   length 10, same direction as a
c = (4, 3)   length 5, slightly different direction

                    a vs b     a vs c     closest to a
cosine similarity   1.00       0.96       b   (same direction)
dot product         50         24         b   (b is long)
euclidean distance  5.00       1.41       c   (c is nearby; b is far out)

after normalising every vector to length 1:
a' = (0.6, 0.8)   b' = (0.6, 0.8)   c' = (0.8, 0.6)
cosine 1.00 / 0.96   dot 1.00 / 0.96   euclidean 0.00 / 0.28    all three say b
```

That's the month-5 sliced-vector bug in miniature. The sliced vectors were like a, b and c: different lengths. With `dotProduct`, long vectors won.

**Rules for DocuMind, and for you:**

- Use **cosine** for Azure OpenAI embeddings in Azure AI Search. It's what the docs recommend, and it's robust if a non-normalised vector ever sneaks in.
- Use **dot product** only when you've verified every vector is unit length (normalise at write time and check it in a test), or when a model's documentation says its scores are designed for dot product.
- Use **Euclidean** mainly for non-text embeddings or models trained for it. For normalised text embeddings it gives the same order as cosine, so there's no benefit.
- Always declare the metric **at index creation** and use the same one at query time. In AI Search the metric is a property of the HNSW or exhaustive algorithm configuration; changing it means rebuilding the index.
- **Know what the score field means.** In Azure AI Search with cosine, `@search.score` is 1 / (1 + cosine distance), in the range 0.333–1.00, not the raw cosine. A score of 0.80 means a cosine distance of 0.25, which is a cosine similarity of 0.75. DocuMind had a "minimum relevance 0.8" threshold that someone had copied from a cosine-similarity tutorial; it was filtering a different quantity from the one its author believed.

pgvector's operators are the other common trap:

| Operator | Returns | Order for "most similar first" | Index operator class |
|---|---|---|---|
| `<->` | Euclidean distance | `ASC` | `vector_l2_ops` |
| `<=>` | Cosine distance (1 − cosine) | `ASC` | `vector_cosine_ops` |
| `<#>` | **Negative** inner product | `ASC` | `vector_ip_ops` |

All three sort ascending. The index is used only when the `ORDER BY` uses the operator that matches the index's operator class, in ascending order, with a `LIMIT`.

### Normalisation: the hinge

Normalising means dividing a vector by its length so it becomes length 1. It's cheap, and it makes the choice of metric stop mattering for ranking. Do it when:

- the model doesn't normalise its output (check the model card or measure a sample);
- you've **truncated** a vector yourself (sliced the first N coordinates), because truncation shortens each vector by a different amount;
- you've **averaged** vectors (for example, to make a document vector from chunk vectors), because an average of unit vectors is shorter than 1.

When you ask Azure OpenAI's `text-embedding-3` models for fewer dimensions with the `dimensions` parameter, the service returns a shortened vector that is already re-normalised; check the current docs if you rely on it, and measure a sample either way (the code section has a three-line check). When you slice stored vectors yourself, you must re-normalise.

### Matryoshka truncation: smaller vectors on purpose

Russian matryoshka dolls nest inside each other: the smallest doll is a complete doll, just less detailed. **Matryoshka Representation Learning** ("Matryoshka Representation Learning", Kusupati, Bhatt, Rege, Wallingford, Sinha and others, arXiv 2205.13147, NeurIPS 2022) trains an embedding model so that the *first* N coordinates of its output are themselves a good embedding, for several values of N. The most important information is packed into the leading dimensions; later dimensions add detail.

`text-embedding-3-small` and `-3-large` are trained this way. That's why the `dimensions` parameter works: ask for 1,024 dimensions of `-3-large`, and you get the leading 1,024 coordinates, re-normalised, which perform far better than you'd expect from a vector a third of the size. OpenAI's launch post for the `-3` models reported that `-3-large` shortened to 256 dimensions still outperformed the full 1,536-dimension `ada-002` on the MTEB benchmark. `ada-002` has no `dimensions` parameter and can't be shortened meaningfully.

Azure AI Search accepts 1–3,072 dimensions for `-3-large` fields and 1–1,536 for `-3-small`. It can also truncate for you: the `truncationDimension` setting on a compression configuration stores a shortened, quantised copy while you keep sending full vectors, which is handy for experiments.

The trade-off is measured, not assumed. Gitanjali ran Mrunal's golden set at four settings (illustrative results):

| `-3-large` dimensions | Raw float32 at 40M | Recall@5 | MRR |
|---|---|---|---|
| 3,072 | 491.5 GB | 0.92 | 0.78 |
| 1,536 | 245.8 GB | 0.92 | 0.78 |
| 1,024 | 163.8 GB | 0.91 | 0.77 |
| 512 | 81.9 GB | 0.87 | 0.72 |

Dropping from 3,072 to 1,024 dimensions cost one point of recall@5 and cut raw vector memory by two-thirds. At 512 the loss became visible. DocuMind standardised on **1,024**, the setting the rest of this track assumes.

> **Watch out!** Truncation changes the space. A 1,024-dimension `-3-large` vector and a 3,072-dimension one are different vectors, and so are 1,024-dimension vectors from `-3-large` and from `-3-small`. Record model **and** dimensions in `embeddingModel` (DocuMind uses `text-embedding-3-large@1024`), and never mix settings in one field.

### The current embedding models on Azure (as of December 2026)

```mermaid
mindmap
  root((Embeddings on Azure))
    Azure OpenAI
      text-embedding-3-large, 3072 dims, MRL
      text-embedding-3-small, 1536 dims, MRL
      ada-002, 1536 dims fixed
      All retire 2028-02-09
    Cohere sold by Azure
      embed-v-4-0 GA, text and image
      Embed v5 Fast and Pro in preview
      Embed v3 deprecated
    Self-hosted
      Open models on managed compute
      Needed for late chunking
      Needed for SPLADE
```

| Model | Status (Dec 2026) | Dimensions | Text input limit | Notes |
|---|---|---|---|---|
| `text-embedding-3-large` | GA; retires 2028-02-09 | 3,072; shorten with `dimensions` | About 8K tokens per input; up to 2,048 inputs per call | DocuMind's model, at 1,024 dimensions |
| `text-embedding-3-small` | GA; retires 2028-02-09 | 1,536; shorten with `dimensions` | Same | Cheaper; good for high-volume, lower-stakes text |
| `text-embedding-ada-002` | GA; retires 2028-02-09 | 1,536, fixed | Same | Legacy; no `dimensions` parameter |
| Cohere `embed-v-4-0` | GA, sold by Azure; retires 2027-06-01 (replaced by v5) | 256, 512, 1,024 or 1,536 | **512 tokens**; images up to 2 megapixels | Ten languages; multimodal |
| Cohere Embed v5 Fast / Pro | **Preview** | 256 to 2,048 | Check the current docs | Text, image and fused text-plus-image input |
| Cohere Embed v3 English / multilingual | Deprecated 2026-11-15; retires 2027-02-15 | 1,024 | — | Migrate off |

Things to take from the table:

- **There's no upgrade path between embedding models.** Every model change, including the forced one before 2028-02-09, is a full re-embedding of the corpus. Build the migration machinery once and rehearse it.
- **Cohere's 512-token text limit is why DocuMind capped children at 400 tokens** in Chapter 5. Longer chunks would be silently truncated.
- **Whether Cohere's int8 and binary output types are available through Foundry** isn't confirmed on Learn at the time of writing; Learn lists dimensions only. Check before you design around them.
- **Preview models aren't for production.** Embed v5's preview has its own retirement date; a preview embedding model you build an index on can force a migration on someone else's schedule.

DocuMind's decision after the German incident was run properly (in its own index, with the query side switched too): `embed-v-4-0` scored within a point of `text-embedding-3-large@1024` on the German and Polish golden questions (illustrative), not enough to justify a model whose retirement date comes eight months earlier. The team stayed on `text-embedding-3-large@1024` and put the money into hybrid search and reranking (Chapter 7), which helped German far more. The beginner's version of model choice is [2. Every embedding model option on Azure](#azure-embeddings/h-2-every-embedding-model-option-on-azure).

### Index internals: four ways to find the nearest point

Finding the exact nearest neighbours means comparing the query with every vector. Every index other than "flat" trades a little accuracy (**recall**: the share of the true nearest neighbours it actually returns) for a lot of speed. That approximate search is called **ANN**, approximate nearest neighbour.

#### Flat (exhaustive) search

Compare the query to every vector and keep the best k. It's exact by definition, needs no build step and no extra memory beyond the vectors, and handles any filter perfectly. Its cost grows linearly: at 40 million chunks and 1,024 dimensions, one query is about 41 billion multiply-adds. Spread over many cores with SIMD instructions that's feasible for occasional queries, but not for hundreds per second.

Where it shows up on Azure:

- **Azure AI Search** `exhaustiveKnn` as an algorithm, or `"exhaustive": true` on a query against an HNSW field. It uses no vector-index quota.
- **Cosmos DB** `flat` index, exact, limited to **505 dimensions**. Above that, Cosmos falls back to a full scan unless you use `quantizedFlat` or `diskANN`.
- Any store **with a selective filter**: if a tenant has 20,000 chunks, exact search over 20,000 vectors is quick, and some engines choose it automatically.

Its most important job in production is as the **ground truth** for measuring ANN recall. DocuMind's nightly check runs 200 sampled queries both ways and alerts if HNSW recall@50 against exhaustive drops below 0.95.

#### IVF: inverted file

**The idea.** Cluster the vectors into `nlist` groups with k-means, each with a centroid. At query time, find the `nprobe` centroids nearest to the query and search only those clusters. It's a post office sorting letters by postcode area first: you only open the sacks for the nearest few areas.

- **Build:** needs a training sample to place the centroids, so build it after the data is loaded.
- **Knobs:** more lists means smaller clusters and faster probes; more probes means better recall and slower queries. pgvector's IVFFlat calls them `lists` and `ivfflat.probes`.
- **Weak spots:** a query near a cluster boundary can miss neighbours in the next cluster; and when the data distribution shifts (a new tenant with a very different vocabulary), the centroids go stale and recall quietly falls until you rebuild.
- **Strengths:** small memory overhead, fast builds.

pgvector offers IVFFlat; Azure AI Search, Cosmos DB and Azure SQL don't use IVF. Most teams on Azure meet it only in pgvector.

#### HNSW: hierarchical navigable small world

**The idea.** Build a graph where each vector is linked to some of its near neighbours. Searching is greedy: start somewhere, hop to whichever neighbour is closer to the query, repeat until no neighbour is closer. A flat graph would need many hops across 40 million points, so HNSW stacks layers like an express train network. The top layer holds a tiny random sample of points with long-range links (the express stops). Each layer below holds more points with shorter links. The bottom layer holds every point.

```mermaid
flowchart TD
  subgraph L2["Layer 2: few points, long links"]
    A2["Entry point"] --> B2["Hop towards query"]
  end
  subgraph L1["Layer 1: more points, medium links"]
    B1["Same point, one layer down"] --> C1["Closer neighbour"]
    C1 --> D1["Closer still"]
  end
  subgraph L0["Layer 0: every point, short links"]
    D0["Same point, bottom layer"] --> E0["Explore efSearch candidates"]
    E0 --> F0["Best k returned"]
  end
  B2 -->|"descend"| B1
  D1 -->|"descend"| D0
```

A query enters at the top, greedily walks to the nearest point it can find on that layer, drops down a layer starting from that point, and repeats. On the bottom layer it widens the search, keeping a candidate list of size `efSearch`, and returns the best k from it.

The three knobs, as Azure AI Search names them:

| Parameter | What it controls | AI Search default | Range | Turn it up when | Cost of turning it up |
|---|---|---|---|---|---|
| `m` | Links per node (bi-directional) | **4** | 4–10 | Recall is too low at high `efSearch`; data is high-dimensional and clustered | More memory per vector; slower builds |
| `efConstruction` | Candidate list size while building the graph | **400** | 100–1,000 | Graph quality is poor (recall plateaus) | Slower indexing |
| `efSearch` | Candidate list size at query time | **500** | 100–1,000 | Recall is too low | Slower queries |

How to tune, in order: measure recall against exhaustive search on a sample of real queries; raise `efSearch` first (cheapest, and in many stores you can change it without rebuilding); then `m` and `efConstruction`, which require a rebuild. DocuMind kept the defaults: nightly recall@50 against exhaustive was 0.97 on `contracts-v2`.

Operational truths about HNSW:

- **It lives in memory.** The vectors and the graph must be in RAM for HNSW to be fast; random graph hops on disk are slow. That's why AI Search has a vector-index quota per partition, and why the memory maths below matters.
- **Graph overhead is modest but real.** In a typical HNSW layout, the bottom layer stores 2 × `m` neighbour IDs per vector, at 4 bytes each, plus a little for the upper layers. With `m` = 4 that's roughly 36 bytes per vector, about 1.4 GB at 40 million; with `m` = 10, roughly 84 bytes, about 3.4 GB (illustrative: AI Search doesn't publish its internal layout).
- **Deletes are tombstones.** Deleting a vector marks it; the graph is repaired over time. Heavy churn degrades recall until maintenance catches up (pgvector does this during `VACUUM`).
- **Filters fight the graph.** A selective pre-filter removes many nodes from the walk, so the greedy search can strand itself. Engines compensate (wider search, falling back to exact search for small filtered sets, iterative scans in pgvector 0.8.0 and later). Test with your real filter selectivity, especially tenant filters.

#### DiskANN

**The idea.** Microsoft Research's DiskANN ("DiskANN: Fast Accurate Billion-point Nearest Neighbor Search on a Single Node", NeurIPS 2019) builds a single-layer graph (the Vamana graph) designed to need few hops, keeps a **compressed** copy of every vector (product quantisation) in memory to steer the walk, and keeps the full-precision vectors and graph on **SSD**. The search walks the graph using the compressed vectors, then reads a handful of full vectors from disk to re-rank the final candidates.

The point is the memory model: RAM holds only the compressed vectors, so an index that would need hundreds of gigabytes of RAM as HNSW can run on a machine with a fraction of that, at the cost of some SSD reads per query.

Where it shows up on Azure:

- **Cosmos DB for NoSQL**: `diskANN` index type, up to 4,096 dimensions, needing at least 1,000 vectors (below that, a full scan). Guidance is `quantizedFlat` up to about 50,000 vectors in a query's scope and `diskANN` above. `searchListSizeMultiplier` in `VectorDistance` trades recall against RU cost.
- **Azure Database for PostgreSQL**: the **pg_diskann** extension, GA (version 0.6.x), with index parameters `max_neighbors` (default 32) and `l_value_ib` (default 100), query settings `diskann.l_value_is` (default 100) and `diskann.iterative_search`, and product quantisation (preview) for up to 16,000 dimensions.
- **Azure SQL Database**: `CREATE VECTOR INDEX ... TYPE = 'DiskANN'`, GA in Azure SQL Database, SQL Managed Instance (Always-up-to-date policy) and Fabric SQL; preview in SQL Server 2025. The latest index version supports full DML and iterative filtering.
- **Not in Azure AI Search**, which uses HNSW or exhaustive KNN only.

```mermaid
quadrantChart
  title Vector index types, memory footprint vs recall at equal latency
  x-axis Low RAM per vector --> High RAM per vector
  y-axis Lower recall --> Higher recall
  quadrant-1 Accurate but RAM hungry
  quadrant-2 The sweet spot
  quadrant-3 Cheap and lossy
  quadrant-4 Avoid
  Flat exact: [0.55, 0.98]
  IVF: [0.45, 0.62]
  HNSW float32: [0.9, 0.9]
  HNSW int8 rescored: [0.4, 0.86]
  HNSW binary rescored: [0.15, 0.78]
  DiskANN with PQ: [0.2, 0.85]
```

Flat search is "exact" but can't hit the same latency at 40 million vectors, which is why it sits on the right edge of what's practical; the positions are qualitative.

### Quantisation: making vectors smaller

**Quantisation** stores each number with fewer bits. It's like describing heights to the nearest centimetre instead of the nearest micrometre: for ranking who's taller, you rarely need the extra precision.

- **Scalar quantisation (int8).** Each float32 coordinate (4 bytes) becomes an 8-bit integer (1 byte), by mapping the range of values seen in each dimension onto 256 levels. About **4× smaller**, with small quality loss. In Azure AI Search it's `scalarQuantization` with `quantizedDataType: int8`, the only option.
- **Binary quantisation.** Each coordinate becomes a single bit: 1 if it's above zero (or the dimension's centre), 0 otherwise. A 1,024-dimension vector becomes 128 bytes, **32× smaller** than float32 for the raw vectors; Azure AI Search quotes "up to 28×" for the vector index as a whole. Distance becomes Hamming distance (count the differing bits), which CPUs compute extremely fast. Quality loss is larger, and it works best with high-dimensional (above about 1,024), zero-centred embeddings.
- **Product quantisation (PQ).** Split the vector into chunks, and replace each chunk with the ID of its nearest entry in a learned codebook. Used inside DiskANN in Cosmos DB and pg_diskann, and by Cosmos DB's `quantizedFlat`.
- **Narrower floats.** float16 (`Edm.Half` in AI Search, `halfvec` in pgvector, float16 `VECTOR` in Azure SQL) halves storage with almost no quality loss. It's a cheap first step.

#### The memory maths at 40 million chunks

All figures are illustrative: raw vector bytes only, before graph overhead, keyword indexes, replicas or the engine's own overhead.

| Setting | Bytes per vector | 40M vectors | Fits in (AI Search, per partition, new services) |
|---|---|---|---|
| 3,072 dims, float32 | 12,288 | **491.5 GB** | More than one S3 partition (300 GB) |
| 1,024 dims, float32 | 4,096 | 163.8 GB | One S3, or two S2 partitions (150 GB each) |
| 1,024 dims, float16 | 2,048 | 81.9 GB | One S2 partition |
| 1,024 dims, int8 | 1,024 | **41.0 GB** | One S2, or two S1 partitions (35 GB each) |
| 1,024 dims, binary | 128 | **5.1 GB** | One S1 partition |
| 3,072 dims, binary | 384 | 15.4 GB | One S1 partition |

Add roughly 1.4 GB for the HNSW graph at `m` = 4. Remember that **replicas multiply** compute and memory for availability (every replica holds a full copy of the index), and that vector quota per partition varies by tier, region and service creation date; quote it as "at the time of writing, for new services in most regions" and check the limits page.

```mermaid
pie showData
  title Vector index memory at 40M chunks, GB, illustrative
  "Prototype, 3072 dims float32" : 491.5
  "MRL 1024 dims float32" : 163.8
  "MRL 1024 dims int8" : 41
  "MRL 1024 dims binary" : 5.1
```

The pie isn't a breakdown of one index; it shows the relative size of each option, and how much of the original footprint each step removes. MRL truncation took two-thirds away; int8 took three-quarters of what was left.

#### Getting quality back: oversampling and rescoring

Quantised vectors rank slightly wrongly. The fix is to search the compressed index for **more** candidates than you need, then re-rank those candidates using full-precision vectors, which are kept on cheaper storage.

In Azure AI Search, `rescoringOptions` on the compression configuration controls this:

- `enableRescoring` (default true).
- `defaultOversampling` (default **4**): the service fetches k × oversampling candidates from the quantised index. A query asking for k = 50 gets 200 candidates.
- `rescoreStorageMethod`: `preserveOriginals` keeps full-precision vectors for rescoring; `discardOriginals` (binary only) drops them and rescores using the full-precision query against the binary document vectors, which is cheaper in storage and less accurate.
- A query-time `oversampling` value overrides the index default.
- Rescoring needs HNSW; exhaustive KNN can't rescore.

```mermaid
sequenceDiagram
  participant App as DocuMind API
  participant S as Azure AI Search
  participant Q as int8 HNSW index in memory
  participant O as Full-precision originals
  App->>S: Vector query k 50, oversampling 4, tenant pre-filter
  S->>Q: HNSW walk with quantised vectors
  Q-->>S: 200 approximate candidates
  S->>O: Fetch originals for 200 candidates
  O-->>S: float32 vectors
  S->>S: Exact cosine on 200, keep best 50
  S-->>App: 50 results, then RRF and semantic ranker
```

DocuMind's results on the golden set (illustrative):

| Configuration | Vector memory | Recall@5 | Notes |
|---|---|---|---|
| 1,024 float32 | 163.8 GB | 0.91 | Reference |
| 1,024 int8, no rescoring | 41.0 GB | 0.89 | Small loss |
| 1,024 int8, rescoring, oversampling 4 | 41.0 GB + originals on disk | **0.91** | Loss recovered; chosen |
| 1,024 binary, rescoring, oversampling 4 | 5.1 GB + originals | 0.88 | German and Polish lost most |
| 1,024 binary, rescoring, oversampling 10 | 5.1 GB + originals | 0.90 | More query latency |

DocuMind chose **int8 with rescoring** for `contracts-v2`: no measurable quality loss, a quarter of the memory, and room for growth on two S2 partitions. Binary stays on the shelf for the day the corpus passes 200 million chunks.

Where the query time goes after the fix (illustrative p50 on `contracts-v2`):

```mermaid
pie showData
  title Retrieval latency at p50, milliseconds, illustrative
  "Embed the query" : 35
  "HNSW walk on int8" : 12
  "Rescoring 200 candidates" : 9
  "BM25 and RRF" : 14
  "Semantic ranker top 50" : 140
  "Network and parent fetch" : 30
```

The vector search itself is a small slice. The semantic ranker dominates, which is why Chapter 11's latency work starts there, not with HNSW parameters.

### Re-embedding without mixing spaces

You'll re-embed the corpus more often than you expect. A new model, a different dimension count, a chunking change from Chapter 5, a fix to the contextual prefixes, and, for every Azure OpenAI embedding customer, the 2028-02-09 retirement. Each one creates a new vector space. The month-5 incident happened because the change was done **in place**. The rule that replaces it: **one index per vector space, and switch between them atomically.**

```mermaid
stateDiagram-v2
  [*] --> Planned
  Planned --> NewIndexCreated: create contracts-v3 with new model tag
  NewIndexCreated --> DualWrite: ingestion writes to v2 and v3
  DualWrite --> Backfill: re-embed history into v3
  Backfill --> ShadowEval: mirror live queries, compare results
  ShadowEval --> Backfill: gaps or recall regression found
  ShadowEval --> Switched: golden set passes, alias points to v3
  Switched --> RolledBack: error rate or quality alarm
  RolledBack --> ShadowEval: fix and retry
  Switched --> Draining: v2 kept read-only for rollback
  Draining --> Retired: rollback window closes, delete v2
  Retired --> [*]
```

The steps:

1. **Create a new index** (`contracts-v3`) with the new vector settings, and record the model tag (`text-embedding-3-large@1024`, or whatever replaces it) in the index's own metadata and on every chunk.
2. **Dual-write.** From this moment, ingestion writes every new or changed chunk to both indexes, each with its own model's vector. Without this, documents uploaded during the backfill would be missing from v3 at switch time.
3. **Backfill.** Re-embed every existing chunk from its stored text (never from the old vector) into v3. This is the long step. Illustrative maths for DocuMind: 40 million chunks at about 300 tokens is 12 billion tokens; at an illustrative quota of 1 million tokens per minute, that's about 8.3 days on one deployment. Spreading the load across deployments in several regions, and running at night when query traffic is low, brings it down to a few days. Check whether batch processing is available for your embedding model and region; and remember the embedding call limits (up to 2,048 inputs per call, about 8K tokens per input).
4. **Shadow evaluation.** Mirror a sample of live queries to v3 (embedding them with the *new* model) and compare: overlap of top-10 results with v2, the golden set's recall@5 and MRR, latency, and errors. Look at the differences by tenant and language; the German incident shows why.
5. **Switch.** Point the query path at v3 in one atomic step. Azure AI Search offers **index aliases** (a stable name that points to an index) that make this a single update; at last check they were a preview feature, so check the current docs. The GA-safe alternative is a configuration pointer, for example a key in Azure App Configuration that both the query service and the query-embedding client read together, so the index and the query model can never disagree.
6. **Keep v2 for rollback**, read-only (stop dual-writing to it after a grace period, or keep dual-writing for the window if rollback must be lossless). DocuMind keeps it for two weeks.
7. **Retire v2** and its quota.

Three guards turn "be careful" into "can't happen":

- **The model tag travels with the vector.** Every chunk has `embeddingModel`; every index records its model; the query service reads the target index's model from configuration and **refuses** to send a query vector from any other model. That one check would have stopped the German incident at the first query.
- **Experiments never write to production indexes.** Experiments get their own index (cheap on a small sample), and the production indexes' write permission belongs only to the ingestion service's managed identity. Nilesh's job would have failed with a 403.
- **Re-embed from text, never transform vectors.** You can't convert vectors between models. Store the chunk text (and the contextual prefix) so a re-embedding is always possible.

> **Interview tip:** when asked "how do you change embedding models?", the strong answer has three words in it early: **new index**, **dual-write** and **alias**. Then talk about backfill throughput, shadow evaluation by segment and a rollback window. Candidates who say "re-embed the documents and update the vectors" have just described the month-5 incident.

### Choosing where vectors live

Azure has five serious homes for vectors. The beginner's overview is [8. Vector stores on Azure: which home for your vectors?](#azure-semantic-search/h-8-vector-stores-on-azure-which-home-for-your-vectors). The engineering view is about index algorithms, limits, hybrid capability, security trimming and what else the store is already doing for you.

**Azure AI Search ("Foundry IQ (Azure AI Search)")**

- **Algorithms:** HNSW (`m` 4–10, default 4; `efConstruction` 100–1,000, default 400; `efSearch` 100–1,000, default 500) and exhaustive KNN. No DiskANN.
- **Metrics:** `cosine`, `dotProduct`, `euclidean`, and `hamming` for binary data.
- **Compression:** scalar (int8) and binary quantisation, rescoring with oversampling (default 4), `truncationDimension` for MRL, `Edm.Half` fields, `stored: false`.
- **Limits:** up to 4,096 dimensions per vector field; vector-index quota per partition by tier (35 GB on S1, 150 GB on S2, 300 GB on S3 for new services in most regions at the time of writing).
- **Retrieval features:** BM25, hybrid with RRF (k = 60), the semantic ranker (reranks the top 50, scores 0–4), agentic retrieval (GA in REST `2026-10-01`), and native document-level access control (GA in `2026-10-01`) using the `x-ms-query-source-authorization` header.
- **Best for:** the main retrieval index of a RAG product, where hybrid search, reranking and security trimming all matter. That's DocuMind's `contracts-v2` and `support-kb`.

**Azure Cosmos DB for NoSQL**

- **Index types:** `flat` (exact, up to **505** dimensions), `quantizedFlat` (up to 4,096) and `diskANN` (up to 4,096). The last two need at least 1,000 vectors; use `quantizedFlat` up to about 50,000 vectors in a query's scope and `diskANN` above.
- **Vector policy:** data types `float32`, `float16`, `int8`, `uint8`; distance `cosine` (default), `dotproduct` or `euclidean`; `quantizerType` `product` (default) or `spherical`.
- **Constraints:** not with shared throughput; vector indexing can't be disabled once enabled; vector policies can't be edited in place (drop and re-add); use `TOP N` on every vector query.
- **Hybrid:** `ORDER BY RANK RRF(FullTextScore(...), VectorDistance(...))`, needs a full-text index. The RRF constant isn't documented.
- **Best for:** vectors that belong next to operational documents, partitioned by tenant or user: conversation memory, per-user notes, agent state. DocuMind uses it for chat memory in Chapter 10. Partition design is everything; see [Partition key design: the three tests](#db-cosmos-partitioning/h-partition-key-design-the-three-tests).

**Azure Database for PostgreSQL (pgvector and pg_diskann)**

- **pgvector 0.8.7** on PostgreSQL 13–19 (0.7.4 on 12). HNSW and IVFFlat. The HNSW limit is 2,000 dimensions for `vector`; `halfvec` allows more (4,000 per pgvector's README; check it). `sparsevec` for learned sparse vectors; `bit` with Hamming distance for binary.
- **Iterative index scans** (from 0.8.0): `hnsw.iterative_scan` = `relaxed_order` or `strict_order` keeps scanning until enough rows pass the `WHERE` clause, fixing filtered queries that used to return too few rows.
- **pg_diskann** (GA, 0.6.x on PG 14–19): DiskANN as a PostgreSQL index, with operators for L2, cosine and inner product, and product quantisation (preview) for up to 16,000 dimensions.
- **Best for:** teams whose data and transactions already live in PostgreSQL and want vectors joined with relational filters in one SQL statement, at tens of millions of vectors on one server. Connection pooling and index maintenance are still your job; see [Index types: the right tool for the question](#db-postgres-scale/h-index-types-the-right-tool-for-the-question) and [Why connections must be pooled on the server](#db-postgres-scale/h-why-connections-must-be-pooled-on-the-server).

**Azure SQL Database**

- **`VECTOR` type:** up to 1,998 dimensions as float32 or 3,996 as float16 (float16 GA in Azure SQL Database, SQL MI and Fabric SQL; preview in SQL Server 2025).
- **DiskANN index:** `CREATE VECTOR INDEX ... WITH (METRIC = 'cosine' | 'dot' | 'euclidean', TYPE = 'DiskANN')`, GA in Azure SQL Database. The latest version supports full DML, iterative filtering, an optimiser choice between ANN and exact search, and built-in quantisation. Query with `SELECT TOP (N) WITH APPROXIMATE ... VECTOR_SEARCH(...)`; older indexes must be dropped and recreated.
- **Constraints:** at least 100 non-NULL vectors; no partitioning; no `TRUNCATE`; DacPac doesn't deploy vector indexes.
- **Best for:** vectors over data that already lives in Azure SQL, with the team's existing T-SQL skills and security model. DocuMind's obligations tracker (deadlines extracted from contracts) uses it to find duplicate obligations.

**Azure Managed Redis**

- **Vector search** through the Search module on the Memory Optimized, Balanced and Compute Optimized tiers. **Not on Flash Optimized**, which has no Search module.
- **Best for:** small, hot, latency-critical vector sets: a semantic cache of recent answers, session-scoped retrieval. APIM's `llm-semantic-cache` policies need it (or another RediSearch-compatible cache), so pick a non-Flash tier. It's memory-priced; don't put 40 million chunks there.

```mermaid
flowchart TD
  START["Where should these vectors live?"] --> H{"Need BM25 hybrid, semantic<br/>reranking and doc-level ACLs?"}
  H -->|"Yes"| SRCH["Azure AI Search"]
  H -->|"No"| OP{"Do the vectors belong to<br/>operational records?"}
  OP -->|"JSON documents, per user or tenant"| COS["Azure Cosmos DB"]
  OP -->|"Relational rows in PostgreSQL"| PG["Azure Database for PostgreSQL"]
  OP -->|"Relational rows in SQL Server family"| SQL["Azure SQL Database"]
  OP -->|"No, a hot cache"| HOT{"Small set, sub-ms reads,<br/>short-lived?"}
  HOT -->|"Yes"| RED["Azure Managed Redis"]
  HOT -->|"No"| SRCH
```

### DocuMind's vector platform after month 5

```mermaid
flowchart LR
  subgraph ING["Ingestion"]
    CH["Chunker and enricher"] --> EMB["Azure OpenAI<br/>text-embedding-3-large, 1024"]
  end
  subgraph QRY["Query path"]
    API["DocuMind API"] --> APIM["API Management"]
    APIM --> QE["Azure OpenAI<br/>query embedding"]
  end
  EMB --> SRCH["Azure AI Search<br/>contracts-v2, support-kb"]
  EMB --> COS["Azure Cosmos DB<br/>chat memory"]
  EMB --> SQL["Azure SQL Database<br/>obligations"]
  QE --> SRCH
  APIM --> RED["Azure Managed Redis<br/>semantic cache"]
  CFG["App Configuration<br/>index pointer and model tag"] -.-> API
  ENTRA["Microsoft Entra ID"] -.->|"managed identity"| API
```

One embedding model and dimension for all text vectors, recorded in App Configuration together with the active index name. Every store gets the same model tag on every vector. When the 2028 retirement comes, the migration machinery is already rehearsed.

## Boundaries, trade-offs and anti-patterns

### When to use it

- **Dense embeddings** for meaning: paraphrase, synonyms, cross-language questions, fuzzy "find things like this".
- **Sparse (BM25 or SPLADE)** alongside dense for exact codes, numbers and names. Almost always, use both (Chapter 7).
- **Cosine** for text embeddings by default.
- **MRL truncation** (the `dimensions` parameter) whenever memory or cost matters, after measuring the quality on your golden set.
- **HNSW** for in-memory ANN at up to hundreds of millions of vectors with enough RAM; **DiskANN** when RAM is the constraint and the store offers it.
- **Exhaustive search** for small filtered scopes and as the ground truth for recall checks.
- **int8 quantisation with rescoring** as the default at scale; **binary with rescoring** when memory dominates and you've measured the loss.

### When NOT to use it

- **Don't use dense vectors alone** for corpora full of identifiers (error codes, part numbers, clause numbers).
- **Don't use `dotProduct`** unless every vector is verifiably unit length.
- **Don't slice vectors yourself** without re-normalising; prefer the `dimensions` parameter.
- **Don't compress before you've measured.** Start at float32 or float16 on a sample, then compress and compare.
- **Don't use binary quantisation on low-dimensional embeddings** (a few hundred dimensions): there aren't enough bits to separate meanings.
- **Don't put a large corpus in Redis** or a tiny one in a dedicated search service; match the store to the scale.
- **Don't use a preview embedding model** for a production index you can't afford to rebuild on someone else's schedule.

### Hard boundaries and failure modes

- **Vector spaces don't mix.** Different models, different dimension settings, even different versions of one model: different spaces. There is no conversion; there is only re-embedding.
- **Same dimension count is not compatibility.** The schema can't catch a wrong model. Only a model tag and a query-side check can.
- **ANN recall is never 100%.** At default settings it's typically in the high 0.9s, but filtered queries, churn and drift lower it. Measure it against exhaustive search, continuously.
- **HNSW needs RAM.** Index memory is roughly vectors plus graph, multiplied by replicas. Quota exceeded means indexing fails, not that queries slow down gracefully.
- **Limits differ by store:** 4,096 dimensions in AI Search and Cosmos DB `quantizedFlat`/`diskANN`; 505 in Cosmos `flat`; 2,000 for pgvector HNSW on `vector`; 1,998 float32 or 3,996 float16 in Azure SQL; 16,000 with pg_diskann product quantisation (preview).
- **Minimum sizes:** Cosmos DB `quantizedFlat` and `diskANN` need 1,000 vectors; Azure SQL's DiskANN needs 100. Below that, you're doing full scans.
- **Policy changes mean rebuilds.** Cosmos DB vector policies can't be edited in place; AI Search metrics and dimensions are fixed per field; pgvector HNSW `m` and `ef_construction` are fixed per index.
- **Scores are store-specific.** AI Search's cosine score is 1 / (1 + distance); pgvector returns raw distances; Cosmos returns similarity for cosine. Never move a threshold between stores.
- **Embedding retirement is a deadline.** All Azure OpenAI embedding models retire on 2028-02-09; a 40-million-chunk re-embed takes days of quota.

> **How to choose:** pick one embedding model and dimension per text domain, tag every vector with it, and guard the query path. Use cosine. Truncate with the `dimensions` parameter and quantise to int8 with rescoring, after measuring both on your golden set. Put the main retrieval index where hybrid search, reranking and security trimming live (Azure AI Search), and put vectors that belong to operational records next to those records. Change models only by building a new index and switching atomically.

## Architecture decision matrix

**Vector store comparison (as of December 2026; check the current docs for limits)**

| | Azure AI Search | Cosmos DB for NoSQL | PostgreSQL (pgvector / pg_diskann) | Azure SQL Database | Azure Managed Redis |
|---|---|---|---|---|---|
| ANN algorithms | HNSW; exhaustive KNN | `quantizedFlat`, `diskANN`; `flat` exact | HNSW, IVFFlat; DiskANN via pg_diskann | DiskANN | Search module (check the docs for algorithms) |
| Max dimensions | 4,096 | 505 (`flat`); 4,096 (others) | 2,000 HNSW `vector`; more with `halfvec`; 16,000 with pg_diskann PQ (preview) | 1,998 float32; 3,996 float16 | Check the docs |
| Quantisation | int8, binary, rescoring, MRL truncation | int8/uint8 types; product or spherical quantiser | `halfvec`, `bit`, `binary_quantize`; PQ in pg_diskann | Built into the latest index version | Check the docs |
| Keyword and hybrid | BM25, RRF, semantic ranker | Full-text, `RRF` in `ORDER BY RANK` | PostgreSQL full-text; RRF in SQL yourself | Full-text; fuse yourself | Text search in the module |
| Filtered vector search | Pre- or post-filter | `WHERE`, partition routing | Iterative scans (0.8.0+); pg_diskann iterative search | Iterative filtering (latest index) | Tag and numeric filters |
| Document-level security | Native ACLs (GA `2026-10-01`) or security filters | Your filters; partition per tenant | Row-level security | Row-level security | Your filters |
| Scale sweet spot | Millions to hundreds of millions | Per-partition scopes; large overall | Tens of millions per server | Tens of millions per database | Thousands to low millions |
| DocuMind workload | `contracts-v2`, `support-kb` | Chat memory | Pilot only | Obligations tracker | Semantic cache |

**Index algorithm comparison**

| | Flat | IVF | HNSW | DiskANN |
|---|---|---|---|---|
| Recall | Exact | Medium to high (`nprobe`) | High (`efSearch`) | High (search list size) |
| Memory | Vectors only | Vectors + small centroid table | Vectors + graph, all in RAM | Compressed vectors in RAM; full vectors and graph on SSD |
| Build | None | k-means training | Slowest (`efConstruction`) | Slow |
| Updates | Trivial | Drift needs rebuilds | Inserts fine; deletes are tombstones | Supported in current Azure versions |
| Filters | Perfect | Fair | Needs engine support | Needs engine support (iterative) |
| Use when | Small scope; ground truth | pgvector, memory-tight, static data | Default in-memory ANN | RAM is the constraint |

**Compression choices at 40M chunks, 1,024 dimensions (illustrative)**

| Option | Raw vectors | Quality vs float32 | Query cost | Choose when |
|---|---|---|---|---|
| float32 | 163.8 GB | Reference | Lowest | Small corpora; measuring |
| float16 | 81.9 GB | Practically identical | Same | First, cheap step |
| int8 + rescoring (oversampling 4) | 41.0 GB | Recovered on DocuMind's golden set | Small rescoring overhead | **Default at scale** |
| Binary + rescoring | 5.1 GB | Small loss; worse for some languages | More oversampling needed | Memory dominates; high dimensions |

**Metric choice**

| Situation | Metric |
|---|---|
| Azure OpenAI or other normalised text embeddings | `cosine` |
| Verified unit-length vectors, performance-critical | `dotProduct` (same ranking as cosine) |
| Model documented for inner product with meaningful lengths | Dot product, as documented |
| Binary vectors | `hamming` |
| Non-text embeddings trained with L2 | `euclidean` |

## Python, C# and Azure implementation

As in every chapter of this track: managed identity everywhere (`DefaultAzureCredential` in development, `ManagedIdentityCredential` in production), no keys, and placeholder deployment names.

### 1. Python: embeddings at 1,024 dimensions, with a model tag and a norm check

```python
import math

from azure.identity import DefaultAzureCredential, get_bearer_token_provider
from openai import OpenAI

token_provider = get_bearer_token_provider(
    DefaultAzureCredential(), "https://cognitiveservices.azure.com/.default"
)
client = OpenAI(base_url="https://<your-resource>.openai.azure.com/openai/v1/", api_key=token_provider)

EMBED_DEPLOYMENT = "<text-embedding-3-large-deployment>"
EMBED_DIMS = 1024
MODEL_TAG = f"text-embedding-3-large@{EMBED_DIMS}"     # stored on every chunk and in config

def embed(texts: list[str]) -> list[list[float]]:
    """Embed up to 2,048 inputs per call; each input must stay under about 8K tokens."""
    resp = client.embeddings.create(model=EMBED_DEPLOYMENT, input=texts, dimensions=EMBED_DIMS)
    vectors = [d.embedding for d in sorted(resp.data, key=lambda d: d.index)]
    for v in vectors:                                   # cheap insurance against surprises
        if len(v) != EMBED_DIMS:
            raise ValueError(f"expected {EMBED_DIMS} dims, got {len(v)}")
        norm = math.sqrt(sum(x * x for x in v))
        if abs(norm - 1.0) > 1e-3:
            raise ValueError(f"vector not unit length (norm {norm:.4f}); check the model or normalise")
    return vectors
```

### 2. Python: the three metrics, and re-normalising a sliced vector

This reproduces the worked example and the month-5 sliced-vector bug.

```python
import numpy as np

a, b, c = np.array([3.0, 4.0]), np.array([6.0, 8.0]), np.array([4.0, 3.0])

def cosine(x, y): return float(x @ y / (np.linalg.norm(x) * np.linalg.norm(y)))
def dot(x, y): return float(x @ y)
def l2(x, y): return float(np.linalg.norm(x - y))

for name, f in [("cosine", cosine), ("dot", dot), ("euclidean", l2)]:
    print(f"{name:9s}  a-b {f(a, b):6.2f}   a-c {f(a, c):6.2f}")
# cosine     a-b   1.00   a-c   0.96
# dot        a-b  50.00   a-c  24.00
# euclidean  a-b   5.00   a-c   1.41

def normalise(v: np.ndarray) -> np.ndarray:
    return v / np.linalg.norm(v)

# Slicing an MRL vector yourself: the prefix is NOT unit length any more.
full = normalise(np.random.default_rng(7).normal(size=3072))
sliced = full[:1024]
print(round(float(np.linalg.norm(sliced)), 3))      # about 0.58, and different for every vector
fixed = normalise(sliced)                           # re-normalise before any dot-product index
```

### 3. Python: measure HNSW recall against exhaustive search

Run this nightly on a sample of real (anonymised) queries. `exhaustive=True` asks AI Search for exact KNN over the same HNSW field.

```python
from azure.identity import DefaultAzureCredential
from azure.search.documents import SearchClient
from azure.search.documents.models import VectorizedQuery

search = SearchClient("https://srch-documind-prod.search.windows.net", "contracts-v2",
                      DefaultAzureCredential())

def top_ids(vec: list[float], flt: str, exhaustive: bool, k: int = 50) -> list[str]:
    q = VectorizedQuery(vector=vec, k_nearest_neighbors=k, fields="contentVector",
                        exhaustive=exhaustive)
    results = search.search(search_text=None, vector_queries=[q], filter=flt,
                            vector_filter_mode="preFilter", select=["id"], top=k)
    return [r["id"] for r in results]

def ann_recall(samples: list[tuple[list[float], str]], k: int = 50) -> float:
    """Share of the exact top-k that HNSW (with int8 + rescoring) also returns."""
    total = 0.0
    for vec, flt in samples:
        exact = set(top_ids(vec, flt, exhaustive=True, k=k))
        approx = set(top_ids(vec, flt, exhaustive=False, k=k))
        total += len(exact & approx) / max(len(exact), 1)
    return total / len(samples)

# Alert if ann_recall(...) < 0.95; break it down by tenant and language as well.
```

Note that exhaustive search over a quantised field compares against the quantised vectors and can't rescore, so for a fair ground truth, keep a small uncompressed copy of the sample or compute exact neighbours offline from the original vectors.

### 4. The vector settings for `contracts-v2`, and a binary experiment (REST)

The `vectorSearch` section of the index from Chapter 5, extended with a second profile for a binary-quantised experimental field. Sent with `api-version=2026-10-01`.

```json
{
  "vectorSearch": {
    "algorithms": [
      { "name": "hnsw-default", "kind": "hnsw",
        "hnswParameters": { "m": 4, "efConstruction": 400, "efSearch": 500, "metric": "cosine" } },
      { "name": "exact", "kind": "exhaustiveKnn",
        "exhaustiveKnnParameters": { "metric": "cosine" } }
    ],
    "compressions": [
      { "name": "int8", "kind": "scalarQuantization",
        "scalarQuantizationParameters": { "quantizedDataType": "int8" },
        "rescoringOptions": { "enableRescoring": true, "defaultOversampling": 4,
                              "rescoreStorageMethod": "preserveOriginals" } },
      { "name": "binary-1024", "kind": "binaryQuantization",
        "truncationDimension": 1024,
        "rescoringOptions": { "enableRescoring": true, "defaultOversampling": 10,
                              "rescoreStorageMethod": "preserveOriginals" } }
    ],
    "profiles": [
      { "name": "hnsw-int8", "algorithm": "hnsw-default", "compression": "int8" },
      { "name": "hnsw-binary-experiment", "algorithm": "hnsw-default", "compression": "binary-1024" }
    ]
  }
}
```

The `binary-1024` compression is for a field that receives **full 3,072-dimension** vectors: the service truncates them to 1,024 (MRL) and binarises them, and keeps the originals for rescoring. It's a cheap way to test truncation and binary together without re-embedding. Property names changed in `2024-11-01-preview`, so older samples break; check the current docs if your API version differs.

### 5. C#: embeddings and a rescored query (.NET 10)

The OpenAI .NET library against the Azure v1 endpoint, authenticated with a bearer-token policy (shape only — check the current docs for the exact helper names in your SDK version), then an Azure AI Search query with an oversampling override.

```csharp
using System.ClientModel.Primitives;
using Azure.Identity;
using Azure.Search.Documents;
using Azure.Search.Documents.Models;
using OpenAI;
using OpenAI.Embeddings;

var credential = new ManagedIdentityCredential(
    ManagedIdentityId.FromUserAssignedClientId(Environment.GetEnvironmentVariable("AZURE_CLIENT_ID")!));

var openAi = new OpenAIClient(
    new BearerTokenPolicy(credential, "https://cognitiveservices.azure.com/.default"),
    new OpenAIClientOptions { Endpoint = new Uri("https://<your-resource>.openai.azure.com/openai/v1/") });

EmbeddingClient embedder = openAi.GetEmbeddingClient("<text-embedding-3-large-deployment>");
const string ModelTag = "text-embedding-3-large@1024";

async Task<ReadOnlyMemory<float>> EmbedQueryAsync(string text, CancellationToken ct)
{
    var result = await embedder.GenerateEmbeddingAsync(
        text, new EmbeddingGenerationOptions { Dimensions = 1024 }, ct);
    return result.Value.ToFloats();
}

var search = new SearchClient(new Uri("https://srch-documind-prod.search.windows.net"), "contracts-v2", credential);

async Task<List<string>> VectorSearchAsync(string question, string filter, string indexModelTag, CancellationToken ct)
{
    // The guard that would have stopped the month-5 incident.
    if (indexModelTag != ModelTag)
        throw new InvalidOperationException($"Index expects {indexModelTag}, query embedder is {ModelTag}.");

    var vector = await EmbedQueryAsync(question, ct);
    var options = new SearchOptions
    {
        Filter = filter,
        Size = 50,
        VectorSearch = new VectorSearchOptions
        {
            FilterMode = VectorFilterMode.PreFilter,
            Queries =
            {
                new VectorizedQuery(vector)
                {
                    KNearestNeighborsCount = 50,
                    Fields = { "contentVector" },
                    Oversampling = 4            // candidates = 50 x 4, rescored at full precision
                }
            }
        }
    };
    options.Select.Add("id");

    var ids = new List<string>();
    var response = await search.SearchAsync<SearchDocument>(null, options, ct);
    await foreach (var r in response.Value.GetResultsAsync())
        ids.Add((string)r.Document["id"]);
    return ids;
}
```

### 6. Python: the migration switch

Dual-write and backfill are ordinary ingestion code pointed at two indexes. The switch is the part that must be atomic: the index name **and** the query model change together, from one configuration key.

```python
import json

from azure.appconfiguration import AzureAppConfigurationClient, ConfigurationSetting
from azure.core import MatchConditions
from azure.identity import DefaultAzureCredential

cfg = AzureAppConfigurationClient("https://appcs-documind-prod.azconfig.io", DefaultAzureCredential())
KEY = "retrieval:contracts:active"

def read_active() -> dict:
    return json.loads(cfg.get_configuration_setting(key=KEY).value)
    # e.g. {"index": "contracts-v2", "embeddingModel": "text-embedding-3-large@1024",
    #       "deployment": "<embedding-deployment>", "dimensions": 1024}

def switch(to_index: str, model_tag: str, deployment: str, dims: int, golden_recall: float) -> None:
    if golden_recall < 0.90:
        raise RuntimeError(f"golden-set recall@5 {golden_recall:.2f} is below the release bar")
    current = cfg.get_configuration_setting(key=KEY)
    new_value = json.dumps({"index": to_index, "embeddingModel": model_tag,
                            "deployment": deployment, "dimensions": dims,
                            "previous": json.loads(current.value)})
    # Optimistic concurrency: fails if someone else changed the key since we read it.
    cfg.set_configuration_setting(
        ConfigurationSetting(key=KEY, value=new_value, etag=current.etag),
        match_condition=MatchConditions.IfNotModified,
    )
```

The query service caches this setting for a short time and reloads it on change, and every query checks that the embedding deployment it's about to call matches `embeddingModel`. Rollback is the same call with the `previous` value. If you use AI Search index aliases instead (preview at last check), still keep the model tag beside the alias so the query side can't drift.

### 7. PostgreSQL: pgvector HNSW, iterative scans and pg_diskann

```sql
CREATE EXTENSION IF NOT EXISTS vector;          -- pgvector 0.8.x on Azure Database for PostgreSQL

CREATE TABLE support_chunks (
    id              text PRIMARY KEY,
    tenant_id       text NOT NULL,
    content         text NOT NULL,
    embedding_model text NOT NULL,              -- 'text-embedding-3-large@1024'
    embedding       vector(1024) NOT NULL
);

-- Cosine distance operator class; m and ef_construction are fixed per index.
CREATE INDEX support_chunks_hnsw ON support_chunks
    USING hnsw (embedding vector_cosine_ops) WITH (m = 16, ef_construction = 128);

-- Query time: wider search, and keep scanning until enough rows pass the filter (0.8.0+).
SET hnsw.ef_search = 100;
SET hnsw.iterative_scan = relaxed_order;

SELECT id, 1 - (embedding <=> $1) AS cosine_similarity
FROM support_chunks
WHERE tenant_id = $2 AND embedding_model = 'text-embedding-3-large@1024'
ORDER BY embedding <=> $1          -- ascending: smallest cosine distance first
LIMIT 5;

-- The month-5 bug: <#> is the NEGATIVE inner product, so DESC returns the least similar rows.
-- ORDER BY embedding <#> $1 DESC   -- wrong
-- ORDER BY embedding <#> $1        -- right (ascending), and only with a vector_ip_ops index

-- DiskANN instead of HNSW, when RAM is the constraint (pg_diskann, GA).
CREATE EXTENSION IF NOT EXISTS pg_diskann CASCADE;
CREATE INDEX support_chunks_diskann ON support_chunks
    USING diskann (embedding vector_cosine_ops) WITH (max_neighbors = 32, l_value_ib = 100);
SET diskann.l_value_is = 100;
```

The HNSW parameters here are pgvector's own (its defaults differ from AI Search's); tune them by measuring recall against an exact query (`SET enable_indexscan = off` on a sample). With `relaxed_order`, results can be slightly out of order; re-sort in a subquery if exact order matters.

### 8. Cosmos DB: a vector policy and a tenant-scoped query

The container's vector embedding policy and indexing policy (shape only for property names — check the current docs):

```json
{
  "vectorEmbeddingPolicy": {
    "vectorEmbeddings": [
      { "path": "/embedding", "dataType": "float32", "distanceFunction": "cosine", "dimensions": 1024 }
    ]
  },
  "indexingPolicy": {
    "vectorIndexes": [ { "path": "/embedding", "type": "diskANN" } ],
    "excludedPaths": [ { "path": "/embedding/*" } ]
  }
}
```

Exclude the vector path from the regular range index: indexing 1,024 numbers per item as ordinary properties wastes RUs on every write. And, as in C#:

```csharp
using Microsoft.Azure.Cosmos;

var cosmos = new CosmosClient("https://cosmos-documind-prod.documents.azure.com:443/", credential);
var memory = cosmos.GetContainer("documind", "chat-memory");     // partition key: /tenantId then /userId

var query = new QueryDefinition(
        "SELECT TOP 5 c.id, c.text, VectorDistance(c.embedding, @q) AS score " +
        "FROM c WHERE c.tenantId = @tenant AND c.userId = @user AND c.embeddingModel = @model " +
        "ORDER BY VectorDistance(c.embedding, @q)")
    .WithParameter("@q", queryVector.ToArray())
    .WithParameter("@tenant", tenantId)
    .WithParameter("@user", userId)
    .WithParameter("@model", "text-embedding-3-large@1024");

using var feed = memory.GetItemQueryIterator<dynamic>(query,
    requestOptions: new QueryRequestOptions { PartitionKey = new PartitionKeyBuilder().Add(tenantId).Add(userId).Build() });
while (feed.HasMoreResults)
    foreach (var item in await feed.ReadNextAsync()) Console.WriteLine(item);
```

`TOP N` is mandatory for vector queries. With cosine, `VectorDistance` returns a similarity, so `ORDER BY` without `DESC` still puts the most similar first; check the docs for your distance function. The partition key keeps the query on one partition; Chapter 10 covers the memory design.

### 9. Azure SQL: a DiskANN index over existing rows (T-SQL)

```sql
ALTER TABLE dbo.Obligations ADD Embedding VECTOR(1024) NULL;   -- float32, max 1,998 dims

CREATE VECTOR INDEX IX_Obligations_Embedding
    ON dbo.Obligations (Embedding)
    WITH (METRIC = 'cosine', TYPE = 'DiskANN');

DECLARE @q VECTOR(1024) = CAST(@QueryJson AS VECTOR(1024));

-- Approximate search with the latest index version (shape only - check the current docs).
SELECT TOP (10) WITH APPROXIMATE o.ObligationId, o.Summary, s.distance
FROM VECTOR_SEARCH(
        TABLE = dbo.Obligations AS o,
        COLUMN = Embedding,
        SIMILAR_TO = @q,
        METRIC = 'cosine') AS s
WHERE o.TenantId = @TenantId
ORDER BY s.distance;
```

The index needs at least 100 non-NULL vectors, and older-version indexes (and the old `TOP_N` argument) must be replaced. Because it's ordinary T-SQL, the tenant filter, row-level security and joins to contract tables all work as usual.

### 10. Azure Managed Redis: a small vector index (shape only)

```python
from redis import Redis
from redis.commands.search.field import TagField, TextField, VectorField
from redis.commands.search.index_definition import IndexDefinition, IndexType

r = Redis(host="<cache>.<region>.redis.azure.net", port=10000, ssl=True,
          username="<managed-identity-object-id>", password="<entra-token>")   # Entra auth: use the redis-entraid helper

r.ft("idx:semcache").create_index(
    fields=[
        TagField("tenant"),
        TextField("prompt"),
        VectorField("vec", "HNSW", {"TYPE": "FLOAT32", "DIM": 1024, "DISTANCE_METRIC": "COSINE"}),
    ],
    definition=IndexDefinition(prefix=["semcache:"], index_type=IndexType.HASH),
)
```

Exact module paths and the Entra authentication helper vary by `redis-py` version: shape only — check the current docs. Use a Memory Optimized, Balanced or Compute Optimized tier; Flash Optimized has no Search module.

### Production checklist

- [ ] One embedding model and dimension per vector field, recorded as a tag (`text-embedding-3-large@1024`) on every chunk and in the index's configuration.
- [ ] The query service checks that its embedding model matches the target index's tag and refuses to query otherwise.
- [ ] Experiments run in their own indexes; only the ingestion service's managed identity can write to production indexes.
- [ ] Every embedding call validates dimension count and vector length (unit norm for Azure OpenAI models).
- [ ] Shortening uses the `dimensions` parameter (or AI Search `truncationDimension`); any manual slicing is followed by re-normalisation.
- [ ] The metric is `cosine` unless a measured, documented reason says otherwise; score thresholds are expressed in the store's own score units.
- [ ] pgvector queries use ascending `ORDER BY` with the operator matching the index's operator class, plus `LIMIT`; `<#>` is understood to be negative inner product.
- [ ] Dimension setting and compression (float16, int8, binary) were chosen by golden-set measurement, with rescoring and oversampling where quantised.
- [ ] Vector memory is forecast (vectors + graph, times replicas) against the tier's vector-index quota, with headroom for growth.
- [ ] Nightly ANN recall check against exhaustive search, broken down by tenant and language, with an alert threshold.
- [ ] Chunk text and contextual prefixes are stored so any re-embedding works from text, never from old vectors.
- [ ] The re-embedding runbook exists (new index, dual-write, backfill, shadow evaluation, atomic switch, rollback window) and has been rehearsed on a sample.
- [ ] Backfill throughput has been estimated against embedding quota, and the 2028-02-09 retirement of Azure OpenAI embedding models is on the roadmap.
- [ ] Each workload's vector store is a documented decision, with its limits (dimensions, minimum vector counts, policy immutability) noted.
- [ ] Redis vector workloads run on a tier with the Search module (not Flash Optimized).

## War stories

> **War story:** *The upgrade that passed every test.* A team switched its query embedder to a newer model version on a Friday, intending to re-embed documents "next sprint". Every integration test passed: the API returned 200s, results came back with scores, and the dimension counts matched. Relevance fell off a cliff, but the dashboards only measured latency and errors. A customer's complaint the following Wednesday was the first signal. **Lesson:** a vector query never fails on a wrong space; it returns confident nonsense. Tag vectors with their model, guard the query side, and monitor a relevance signal (golden-set recall, click-through, "no answer" rate), not just availability.

> **War story:** *The replica nobody counted.* A team sized its search service for the vector index of one copy of the data, then added two replicas before a launch for availability. Memory and cost both tripled, and indexing started failing on a quota they thought they had plenty of headroom on, mid-launch. **Lesson:** vector memory is vectors plus graph, **times replicas**, against a per-partition quota. Do the arithmetic for the production topology, not the development one, and quantise before you scale out.

> **War story:** *The threshold from a tutorial.* A product team added "only answer if the top result scores above 0.8", copied from a cosine-similarity tutorial, to stop low-confidence answers. In their store, the score was 1 / (1 + cosine distance), so 0.8 meant a cosine similarity of 0.75, a different and more permissive bar than intended, and it shifted again when they turned on hybrid search, where scores are RRF sums of about 1/60 per list. **Lesson:** know what your score field means in each query mode. For "should I answer?", use the reranker's calibrated score (the semantic ranker's 0–4) or a model-graded relevance check, not a raw vector score.

## Interview corner

These questions are expanded, with follow-ups, in the [Tier 1 interview bank](#rag-interview-tier1) (embeddings and similarity) and the [Tier 3 interview bank](#rag-interview-tier3) (system design at scale).

**Q1. Cosine, dot product or Euclidean: which do you use, and does it matter?**

For unit-length vectors, it doesn't matter for ranking: Euclidean distance squared is 2 minus 2 times the dot product, and the dot product equals the cosine, so all three order results identically. It matters as soon as vectors aren't unit length, which happens when a model doesn't normalise, when you slice an MRL vector yourself, or when you average vectors. Then dot product favours long vectors and Euclidean favours nearby points regardless of direction. I use cosine for text embeddings by default, dot product only when I've verified normalisation, and I check what the store's score actually reports: in Azure AI Search with cosine it's 1 / (1 + distance), not the cosine itself.

**Q2. You need to change embedding models on a 40-million-chunk index with no downtime. How?**

New index, dual-write, backfill, shadow-evaluate, switch atomically, keep a rollback window. I create a new index with the new model tag; ingestion writes every new or changed chunk to both; a backfill re-embeds history from stored text, sized against quota (40 million chunks at about 300 tokens is 12 billion tokens, days of throughput); I mirror live queries to the new index with the new query embedder and compare golden-set recall by tenant and language; then I switch the index name and query model together, in one configuration change or alias update; and I keep the old index for a couple of weeks. The guard throughout is a model tag on every vector and a query-side check, so a mismatch can't happen silently.

**Q3. Explain HNSW and its parameters.**

It's a layered graph: the top layers hold few points with long links, like express stops, and the bottom layer holds every point with short links. A query walks greedily from the top, dropping a layer each time it can't get closer, and on the bottom layer it explores a candidate list of size `efSearch` before returning the best k. `m` is links per node: more means better recall and more memory. `efConstruction` is the candidate list while building: more means a better graph and slower indexing. In Azure AI Search the defaults are 4, 400 and 500. I tune by measuring recall against exhaustive search, raising `efSearch` first, then `m` and `efConstruction`, which need a rebuild. And I remember it all lives in RAM.

**Q4. Your vector index won't fit in memory at 40 million chunks. What are your options?**

First, measure what quality I actually need. Then: shorten vectors with MRL (3,072 to 1,024 dimensions cut DocuMind's raw vectors from about 492 GB to 164 GB for a point of recall); use float16 (half again); quantise to int8 (a quarter: about 41 GB) or binary (about 5 GB), with rescoring and oversampling to recover quality; drop the retrievable copy of vectors (`stored: false`); and only then add partitions. If RAM is still the constraint and I'm not tied to AI Search's hybrid and reranking features, a DiskANN-based store (Cosmos DB, pg_diskann or Azure SQL) keeps compressed vectors in RAM and full ones on SSD.

**Q5. AI Search, Cosmos DB, pgvector, Azure SQL or Redis for a RAG product?**

The main retrieval index of a document RAG product goes in Azure AI Search, because I want BM25, hybrid RRF, the semantic ranker, native document-level ACLs and quantisation in one service. Vectors that belong to operational records go next to those records: chat memory partitioned by tenant and user in Cosmos DB with DiskANN; rows in PostgreSQL with pgvector or pg_diskann; rows in Azure SQL with its DiskANN index. Redis is for small, hot sets like a semantic cache, on a tier with the Search module. I'd check the hard limits for each: 505 dimensions for Cosmos `flat`, 2,000 for pgvector HNSW on `vector`, 1,998 float32 in Azure SQL, 4,096 in AI Search.

## Key takeaways

1. **An embedding is a direction in one model's space.** Vectors from different models, or different dimension settings, can't be compared, mixed or converted. Tag every vector and guard the query.
2. **Normalise, then the metric stops mattering.** For unit vectors, cosine, dot product and Euclidean rank identically; without normalisation they disagree. Use cosine by default.
3. **MRL makes dimensions a dial.** The `dimensions` parameter shortened DocuMind's vectors from 3,072 to 1,024 for one point of recall and two-thirds less memory.
4. **HNSW is the default, and it lives in RAM.** Know `m`, `efConstruction` and `efSearch` (4, 400 and 500 in AI Search), and measure recall against exhaustive search.
5. **DiskANN trades RAM for SSD reads**, and it's available in Cosmos DB, PostgreSQL and Azure SQL, not in AI Search.
6. **Quantise with rescoring.** int8 cut DocuMind's vector memory to about 41 GB at 40 million chunks with no measured loss; binary goes to about 5 GB with a small loss.
7. **Re-embedding is a migration, not an update.** New index, dual-write, backfill, shadow evaluation, atomic switch, rollback window. Rehearse it before 2028-02-09 forces you to.
8. **Choose stores by workload.** AI Search for the retrieval index; Cosmos DB, PostgreSQL or Azure SQL for vectors that belong to operational data; Redis for hot caches.

## Sources

- Kusupati et al.: [Matryoshka Representation Learning](https://arxiv.org/abs/2205.13147), arXiv 2205.13147, NeurIPS 2022.
- Formal, Piwowarski and Clinchant: [SPLADE: Sparse Lexical and Expansion Model for First Stage Ranking](https://arxiv.org/abs/2107.05720), arXiv 2107.05720; and [SPLADE v2](https://arxiv.org/abs/2109.10086), arXiv 2109.10086.
- Malkov and Yashunin: [Efficient and robust approximate nearest neighbor search using Hierarchical Navigable Small World graphs](https://arxiv.org/abs/1603.09320), arXiv 1603.09320.
- Subramanya et al. (Microsoft Research): [DiskANN: Fast Accurate Billion-point Nearest Neighbor Search on a Single Node](https://www.microsoft.com/en-us/research/publication/diskann-fast-accurate-billion-point-nearest-neighbor-search-on-a-single-node/), NeurIPS 2019.
- Cormack, Clarke and Büttcher: [Reciprocal Rank Fusion outperforms Condorcet and individual Rank Learning Methods](http://cormack.uwaterloo.ca/cormacksigir09-rrf.pdf), SIGIR 2009.
- OpenAI: [New embedding models and API updates](https://openai.com/index/new-embedding-models-and-api-updates/) (the `-3` models and the `dimensions` parameter).
- Microsoft Learn: [Foundry models sold directly by Azure](https://learn.microsoft.com/azure/foundry/foundry-models/concepts/models-sold-directly-by-azure) and [Model retirement schedule](https://learn.microsoft.com/azure/foundry/openai/concepts/model-retirement-schedule).
- Microsoft Learn: [Create a vector index](https://learn.microsoft.com/azure/search/vector-search-how-to-create-index), [Vector relevance and ranking](https://learn.microsoft.com/azure/search/vector-search-ranking) and [Compress vectors using scalar or binary quantization](https://learn.microsoft.com/azure/search/vector-search-how-to-quantization).
- Microsoft Learn: [Hybrid search scoring (RRF)](https://learn.microsoft.com/azure/search/hybrid-search-ranking), [Semantic ranking](https://learn.microsoft.com/azure/search/semantic-search-overview) and [Service limits](https://learn.microsoft.com/azure/search/search-limits-quotas-capacity).
- Microsoft Learn: [Vector search in Azure Cosmos DB for NoSQL](https://learn.microsoft.com/azure/cosmos-db/vector-search) and [Hybrid search with RRF](https://learn.microsoft.com/cosmos-db/query/rrf).
- pgvector: [README and CHANGELOG](https://github.com/pgvector/pgvector) (0.8.7; iterative index scans from 0.8.0).
- Microsoft Learn: [Use pg_diskann on Azure Database for PostgreSQL](https://learn.microsoft.com/azure/postgresql/extensions/how-to-use-pgdiskann) and [Extension versions](https://learn.microsoft.com/azure/postgresql/extensions/concepts-extensions-versions).
- Microsoft Learn: [VECTOR data type](https://learn.microsoft.com/sql/t-sql/data-types/vector-data-type) and [CREATE VECTOR INDEX](https://learn.microsoft.com/sql/t-sql/statements/create-vector-index-transact-sql).
- Microsoft Learn: [Azure Managed Redis overview](https://learn.microsoft.com/azure/redis/overview).
- Azure SDK: [Azure AI Search client library for Python](https://learn.microsoft.com/python/api/overview/azure/search-documents-readme) and [for .NET](https://learn.microsoft.com/dotnet/api/overview/azure/search.documents-readme); [Azure App Configuration client library for Python](https://learn.microsoft.com/python/api/overview/azure/appconfiguration-readme).
