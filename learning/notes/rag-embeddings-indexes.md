---
title: Chapter 6 · Embeddings and vector index internals
track: RAG and LLM Applications
date: 2026-12-02
summary: What an embedding is geometrically, dense vs sparse vectors, cosine vs dot product vs Euclidean and why normalisation matters, Matryoshka truncation with the dimensions parameter, the current Azure embedding models, how flat, IVF, HNSW and DiskANN indexes work, scalar and binary quantisation with oversampling and rescoring, the memory maths at 40 million chunks, a zero-downtime re-embedding migration, and how to choose between Azure AI Search, Cosmos DB, PostgreSQL, Azure SQL and Azure Managed Redis.
---

It's Monday morning. The German users complain, the English users are happy, and every light is green. How can a computer be right in one language and wrong in another, without one error? After this chapter, you can find such a fault. And you can choose, size and change a search by meaning without breaking it.

## Learning objectives

After reading this page, you'll be able to:

- Explain what an embedding and a similarity metric are.
- Compare flat, IVF, HNSW and DiskANN indexes.
- Work out how much memory your vectors need.
- Move to a new embedding model without mixing the two.

## In short

An **embedding** turns a piece of text into a list of numbers. The list is a point in a space with hundreds or thousands of dimensions (directions). Texts with similar meaning land near each other.

A **vector index** is a data structure that finds the nearest points to a query quickly. It does not compare the query with every point.

Search quality and search cost both depend on these two things. Both have serious problems that you do not see in a demo with 5,000 chunks (small pieces of text).

Think of a very big library. Books are placed on shelves by *meaning*, not by title. Every book has coordinates (a position on a map). To answer a question, you find the coordinates of the question. Then you walk to the nearest shelves.

Three things can go wrong:

- Half the books are placed using one map, and the other half using another map (**mixed vector spaces**).
- The library grows so big that the map no longer fits in the building (**index memory**).
- You measure "nearest" in the wrong way (**cosine vs dot product**).

DocuMind hits all three in month 5.

This chapter covers:

1. **Geometry**: what an embedding is, why direction matters more than length, and dense vs sparse (BM25, SPLADE) vectors.
2. **Similarity metrics** (ways to measure closeness): cosine, dot product and Euclidean distance, when they agree, and why normalisation decides this.
3. **Matryoshka (MRL) truncation**: making vectors shorter with the `dimensions` parameter, and what you lose.
4. **Current embedding models** on Azure as of December 2026, and the dates they retire.
5. **Index internals**: flat (exhaustive), IVF, HNSW (layers, `m`, `efConstruction`, `efSearch`) and DiskANN.
6. **Quantisation** (storing numbers with fewer bits): scalar (int8) and binary, the memory maths at 40 million chunks, and getting quality back with oversampling and rescoring.
7. **Re-embedding migrations**: two indexes, backfill (filling in old data), shadow evaluation (silent testing) and an alias switch.
8. **Choosing a vector store**: Azure AI Search, Cosmos DB, PostgreSQL with pgvector or pg_diskann, Azure SQL and Azure Managed Redis.

Key facts to remember:

- **Vectors from different models live in different spaces.** You cannot compare them, mix them in one field, or "upgrade" them. If you change the model, you must embed everything again. The same number of dimensions does not mean the same space.
- Azure OpenAI's `text-embedding-3-large` returns 3,072 dimensions. The `dimensions` parameter makes it shorter (Matryoshka). DocuMind uses **1,024**. All Azure OpenAI embedding models, including the `-3` family and ada-002, **retire on 2028-02-09**. No replacement is listed as of late November 2026.
- **Cosine** is the measure to use for Azure OpenAI embeddings in Azure AI Search. For unit-length vectors (length exactly 1), cosine, dot product and Euclidean distance all rank results the same way. For other vectors, they do not.
- Azure AI Search uses **HNSW** (defaults `m` = 4, `efConstruction` = 400, `efSearch` = 500) or exhaustive KNN (compare with every vector). It has no DiskANN. Cosmos DB, PostgreSQL (pg_diskann, GA) and Azure SQL (GA in Azure SQL Database) do.
- At 40 million chunks, full 3,072-dimension vectors need about **492 GB** for the raw vectors alone. At 1,024 dimensions with int8 scalar quantisation, about **41 GB**. With binary quantisation, about **5 GB**. Rescoring with oversampling (default 4×) gets back most of the lost quality.

> 🔗 **Deep dive:** for a beginner start to this chapter, read [Embeddings in depth](#azure-embeddings) (especially [The Matryoshka idea](#azure-embeddings/h-the-matryoshka-idea), [A tiny worked example](#azure-embeddings/h-a-tiny-worked-example) and [7. Storage maths, compression and quantization](#azure-embeddings/h-7-storage-maths-compression-and-quantization)) and [Semantic search and vector stores](#azure-semantic-search) (especially [HNSW knobs (as named in Azure AI Search)](#azure-semantic-search/h-hnsw-knobs-as-named-in-azure-ai-search) and [The big comparison](#azure-semantic-search/h-the-big-comparison)). This chapter goes deeper: how it works inside, the maths and the migration.

## Words you need

| Word | Simple meaning |
|---|---|
| Chunk | A small piece of a document |
| Embedding / vector | A list of numbers that stands for the meaning of a text |
| Dimension | One number in that list |
| Index | A data structure that makes search fast |
| Recall | The share of the right results that the search actually finds |
| Recall@5 | How often the right chunk is in the top 5 results |
| Normalise | Change a vector so that its length is 1 |
| Cosine similarity | A score for how close two directions are |
| BM25 | A classic keyword search score |
| Hybrid search | Keyword search and vector search together |
| ANN | Approximate nearest neighbour: a fast search that may miss a few results |
| Quantisation | Storing each number with fewer bits to save memory |
| Rescoring | Ranking the best candidates again with the exact numbers |
| Tenant | One customer of the product |

## The production AI failure

Be the detective here. Only one language is affected, and the logs are clean. Choose your first suspect before you read the part at 11:20.

### Month 5, Monday 08:50: the German answers go strange

The month-4 chunking rebuild works well. Recall@5 on Rekha's golden set (a list of test questions with known answers) has gone from 0.61 to 0.92. Divya has signed two more contract-analysis tenants, one in Germany and one in Poland.

On Monday morning, Pankaj's support team starts sending on strange conversations. German-speaking users of the contract assistant get answers that name the right contract but the wrong clauses:

- a question about notice periods returns the data protection clause;
- a question about payment terms returns a list of definitions.

English-speaking users are fine. Nothing is down. Latency (response time) is normal. There are no errors in the logs.

"All my lights are green," says Manoj.

"And all my German users are angry," says Pankaj.

By 11:00, Anjali sees a pattern. For German tenants, the vector half of the hybrid query returns chunks that look almost random. The keyword half (BM25) still finds good matches.

Hybrid search joins the two lists with reciprocal rank fusion (a way to merge rankings). So the BM25 hits keep the answers *believable*. That is why nobody noticed for three days. Pure vector search would have failed clearly. Hybrid search failed quietly.

### 11:20: two maps in one library

It takes another hour to find the cause. In week 3 of month 5, users complained about German and Polish search quality. Nikhil was asked to test Cohere's `embed-v-4-0`, which is sold through Azure and supports ten languages.

His offline test on 400 German questions looked good. At stand-up, the team agreed: "re-embed the German tenants and see if it helps".

Nikhil wrote a job. It read each German tenant's chunks from `contracts-v2` and embedded them with `embed-v-4-0` at 1,024 dimensions. Then it merged the new vectors back into the same `contentVector` field. He ran it on Friday evening so it would finish over the weekend. It finished without a single error.

Nobody changed the query path. On Monday, German users' questions were still embedded with `text-embedding-3-large` at 1,024 dimensions. They were compared with chunk vectors made by a completely different model.

Both models output 1,024 numbers. The index field was set to 1,024 dimensions. The schema check passed. But the numbers mean completely different things. Dimension 17 in one model has nothing to do with dimension 17 in the other.

It is like giving latitude and longitude to someone whose map uses a different grid. The numbers look correct, but they take you to a random place.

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

> **Aha!** Nothing in the vector index can tell you which model made a vector. A vector is just a list of numbers. If you do not record the model on every chunk and check it at query time, the system will compare two unrelated things. It will still return a confident score.

Nikhil felt very bad. You said clearly in the channel: "He was asked to run an experiment and he ran it. The system had no guard that said 'this field only accepts vectors from model X'. It had no separate index for experiments, and no check on the query side. We will build all three." The fix for the German tenants was a rollback (going back to the old state).

Their chunks were embedded again with `text-embedding-3-large` from the stored text. This took nine hours.

### Wednesday 14:10: the index that wouldn't fit

The German answers are right again. But Manoj, the platform and SRE lead, raises a different warning. The number of contracts has grown fast. With the new tenants and the parent-child children from month 4, `contracts-v2` will reach about 40 million child chunks within the quarter.

The first design, taken from the prototype, stored full 3,072-dimension float32 vectors (4 bytes per number). Manoj has done the maths:

```text
40,000,000 vectors × 3,072 dimensions × 4 bytes = 491.5 GB of raw vectors
```

That is before the HNSW graph, the keyword indexes, and replicas (extra copies for availability).

- Azure AI Search limits the **vector index size per partition**. At the time of writing, for new services in most regions, this is 35 GB on S1, 150 GB on S2 and 300 GB on S3.
- The vector index must be held in memory to be fast.
- At full precision, `contracts-v2` would need at least two S3 partitions just for vectors, multiplied by every replica.

Manoj's example estimate for the search tier alone is more than the rest of the platform together.

"We are paying to keep 3,072 numbers per chunk in memory," he says, "and nobody has measured whether we need more than a third of them."

### Thursday 10:00: the metric that ran backwards

The third problem appears in the same week. Manoj's team has been testing PostgreSQL with pgvector as a cheaper store for the `support-kb` index. They want to know if DocuMind can run small tenants without a search service. Pankaj's agents test it and report that "it always finds the *least* relevant article".

The query was:

```sql
SELECT id, title FROM support_chunks
ORDER BY embedding <#> $1 DESC     -- intended: highest inner product first
LIMIT 5;
```

pgvector's `<#>` operator returns the **negative** inner product (the dot product with a minus sign). So `ORDER BY ... ASC` gives the most similar rows first, and the index can be used. Sorting it `DESC` returned the least similar rows. It also stopped the HNSW index from being used. So the query was slow as well as wrong.

Anjali reviews the test code. She finds a less obvious problem in an AI Search experiment next to it.

- To save re-embedding cost, someone made existing 3,072-dimension vectors shorter by keeping only the first 1,024 numbers.
- They set the test index's measure to `dotProduct`, "because OpenAI vectors are normalised, so it's the same as cosine and a bit faster".
- The original vectors *were* length 1. The cut vectors were not. Each one kept a different share of its original length.
- With dot product, some chunks ranked higher only because their first 1,024 numbers held more of the length. Meaning did not matter.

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

Vikram, the CTO, wants one standard, not three fixes. The review produces it:

| Finding | Root cause | Standard |
|---|---|---|
| Mixed vector spaces in one field | No record of the model per vector; experiments ran against the production index | `embeddingModel` on every chunk; one model per vector field; query-side guard; experiments in their own index |
| Rollback took nine hours | Re-embedding was improvised | A rehearsed re-embedding migration: dual indexes, backfill, shadow evaluation, alias switch |
| 492 GB of raw vectors forecast | Full 3,072 dimensions at float32, never measured against a smaller setting | 1,024 dimensions via MRL, int8 scalar quantisation, rescoring with oversampling, proven on the golden set |
| Inner product sorted backwards | pgvector operator semantics misunderstood | Use cosine distance `<=>` ascending; code review checklist for operators |
| Sliced vectors used with dot product | Manual truncation without re-normalising | Use the `dimensions` parameter (or re-normalise); use `cosine` unless there's a measured reason not to |
| No decision on where vectors live | Each team picked its own store | A documented choice per workload: AI Search, Cosmos DB, PostgreSQL, Azure SQL or Redis |

Sunita, the CEO, asks the main question of this chapter: "Why does a list of numbers need this much engineering?"

The honest answer has two parts. The numbers only mean something for the model that made them and the measure you use. And the index that searches them trades memory, speed and accuracy. You have to choose that trade on purpose. The rest of this chapter shows how.

## Under the hood

Here you go from one vector to millions of them. An **embedding** is a list of numbers that stands for the meaning of a text.

**Think of it like this:** two maps of the same city can use different grids. A grid point from one map sends you to the wrong street on the other.

> [!IMPORTANT]
> Compare vectors only if the same model made them. Store the model name with every vector.

### What an embedding is, geometrically

An embedding model reads a text and outputs a list of numbers of fixed length. For `text-embedding-3-large`, that can be 3,072 numbers. Think of the list as the coordinates of a point. You can also think of it as an arrow from the centre (origin) to that point, in a 3,072-dimensional space.

The model was trained so that texts with similar meaning make arrows that point in similar **directions**. "The supplier's liability is capped at twelve months' fees" and "Brightwater's total liability can't exceed a year of charges" point almost the same way. "Either party may terminate on 90 days' notice" points somewhere else.

Nobody chose what each dimension means. Training spread the meaning across all of them. So you cannot read dimension 17 as "how legal it is". You can only compare arrows with each other.

Three facts matter for engineering:

1. **Direction holds the meaning. Length mostly does not.** Azure OpenAI's embedding models return vectors **normalised to length 1**. So every arrow ends on the surface of a giant ball, and "similar" means "close together on the ball". Other models may not normalise. Check before you choose a measure.
2. **Scores are relative, not absolute.** Embeddings tend to sit in one narrow part of the ball, not spread evenly. So even unrelated texts often have cosine similarity well above zero. A cosine of 0.45 is not "45% relevant". Compare candidates with each other. Never treat a raw similarity as a probability or as a fixed limit that works everywhere.
3. **A space belongs to one model.** Two models make two unrelated coordinate systems, even with the same number of dimensions. You cannot compare, average or mix vectors from different models. This is exactly what happened in the month-5 German incident.

Here is an example two-dimensional picture of a few DocuMind chunks. Real embeddings have 1,024 dimensions, and reducing them to two loses a lot. But you can still see the idea that similar chunks group together:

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

The query "is liability capped for a data leak?" lands between the liability group and the data-protection group. It is closest to 12.3, which is what you want after the month-4 contextual prefixes (short notes added to each chunk). The axis labels are our reading of the picture, not real dimensions.

### Dense vs sparse vectors

A **dense** vector, like an embedding, has a value in every dimension: 1,024 numbers, almost none of them zero. It captures meaning, different wording and similarity across languages. It is weak on exact words that it rarely saw in training: error codes like `ERR-9042B`, product codes (SKUs), clause numbers, rare surnames.

A **sparse** vector has one dimension per word in a word list (tens of thousands of dimensions). Almost all of them are zero. Only the words that are present (or relevant) get a weight.

- **BM25** is the classic sparse method. A word's weight grows when it appears more often in the chunk (but each extra time adds less). The weight is smaller when the word is common across all documents (inverse document frequency). It is also adjusted for chunk length. BM25 is not usually stored as a vector. But an inverted index (for each word, a list of the chunks that contain it) is in fact a sparse-vector index. Nothing beats it for exact matches. It is what kept the German answers believable in the incident.
- **SPLADE** is a **learned** sparse model. The paper is "SPLADE: Sparse Lexical and Expansion Model for First Stage Ranking" by Formal, Piwowarski and Clinchant. It is arXiv 2107.05720, SIGIR 2021, with v2 in arXiv 2109.10086. An AI model reads the text and outputs a weight for every word in its list. This includes words that are *not* in the text but are suggested by it. For example, "terminate" may also give weight to "cancellation". You get much of BM25's exactness and clear results, plus some of a dense model's skill with different wording. It still runs on an inverted index.

| Representation | Dimensions | Non-zeros | Strength | Weakness |
|---|---|---|---|---|
| Dense embedding | 256–3,072 | All | Meaning, different wording, across languages | Exact codes, rare words, numbers |
| BM25 | Word list size | Words in the chunk | Exact words, IDF weighting, no model | Synonyms, different wording, other languages |
| SPLADE | Word list size (about 30,000) | Tens to a few hundred | Exact words plus learned extra words | Needs a hosted model; the word list is the model's |

On Azure, BM25 is built into Azure AI Search, Cosmos DB full-text search and PostgreSQL full-text search. Learned sparse vectors need a place to be stored:

- pgvector has a `sparsevec` type (from 0.7.0) that fits SPLADE output.
- Azure AI Search has no special field type for learned sparse vectors at the time of writing (check the current docs).

In practice, most Azure teams combine BM25 with dense vectors in a **hybrid** query. That is the subject of Chapter 7, and the `ERR-9042B` problem is that chapter's crisis.

### Similarity metrics: three rulers

You have a query vector **q** and a chunk vector **d**:

- **Dot product**: multiply the matching numbers and add them up: q·d. Larger means more similar. It depends on *both* the angle between the arrows and their lengths.
- **Cosine similarity**: the dot product divided by both lengths: q·d / (|q| |d|). It is the cosine of the angle between the arrows, from −1 to 1. It ignores length completely. Stores usually index **cosine distance** = 1 − cosine similarity, where smaller means closer.
- **Euclidean (L2) distance**: the straight-line distance between the two points: |q − d|. Smaller means closer. It cares about length *and* direction.

One important rule: if both vectors have length 1, then |q − d|² = 2 − 2 (q·d), and q·d equals the cosine. So **for length-1 vectors, all three measures give exactly the same ranking**. Dot product is then just cosine without the division. That is why some systems prefer it for speed.

When vectors are not length 1, the three measures disagree. Here is a tiny example with three two-dimensional vectors:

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

That is a small copy of the month-5 cut-vector bug. The cut vectors were like a, b and c: different lengths. With `dotProduct`, long vectors won.

**Rules for DocuMind, and for you:**

- Use **cosine** for Azure OpenAI embeddings in Azure AI Search. The docs recommend it, and it still works if a vector that is not normalised gets in by mistake.
- Use **dot product** only in two cases. One is when you have checked that every vector is length 1 (normalise when you write, and check it in a test). The other is when a model's documentation says its scores are made for dot product.
- Use **Euclidean** mainly for embeddings that are not text, or for models trained for it. For normalised text embeddings it gives the same order as cosine, so there is no benefit.
- Always set the measure **when you create the index** and use the same one at query time. In AI Search, the measure is part of the HNSW or exhaustive algorithm settings. To change it, you must rebuild the index.
- **Know what the score field means.** In Azure AI Search with cosine, `@search.score` is 1 / (1 + cosine distance). Its range is 0.333–1.00. It is not the raw cosine. A score of 0.80 means a cosine distance of 0.25, which is a cosine similarity of 0.75. DocuMind had a "minimum relevance 0.8" limit that someone copied from a cosine-similarity tutorial. It was filtering a different number from the one the author believed.

pgvector's operators are the other common mistake:

| Operator | Returns | Order for "most similar first" | Index operator class |
|---|---|---|---|
| `<->` | Euclidean distance | `ASC` | `vector_l2_ops` |
| `<=>` | Cosine distance (1 − cosine) | `ASC` | `vector_cosine_ops` |
| `<#>` | **Negative** inner product | `ASC` | `vector_ip_ops` |

All three sort in ascending order (smallest first). The index is used only when all of these are true:

- the `ORDER BY` uses the operator that matches the index's operator class;
- the order is ascending;
- there is a `LIMIT`.

### Normalisation: the hinge

Normalising means dividing a vector by its length, so that it becomes length 1. For example, the arrow (3, 4) has length 5. Divide both numbers by 5, and you get (0.6, 0.8): the same direction, but length 1. It is cheap. After it, the choice of measure no longer changes the ranking. Do it when:

- the model does not normalise its output (check the model card or measure a sample);
- you have **truncated** a vector yourself (kept only the first N numbers), because this makes each vector shorter by a different amount;
- you have **averaged** vectors (for example, to make a document vector from chunk vectors), because an average of length-1 vectors is shorter than 1.

You can ask Azure OpenAI's `text-embedding-3` models for fewer dimensions with the `dimensions` parameter. The service then returns a shorter vector that is already normalised again. Check the current docs if you depend on this, and measure a sample in any case (the code section has a three-line check).

When you cut stored vectors yourself, you must normalise them again.

### Matryoshka truncation: smaller vectors on purpose

Russian matryoshka dolls fit inside each other. The smallest doll is still a complete doll, just with less detail.

**Matryoshka Representation Learning** ("Matryoshka Representation Learning", Kusupati, Bhatt, Rege, Wallingford, Sinha and others, arXiv 2205.13147, NeurIPS 2022) trains an embedding model in a special way. The *first* N numbers of its output are also a good embedding on their own, for several values of N.

The most important information is in the first numbers. Later numbers add detail.

`text-embedding-3-small` and `-3-large` are trained this way. That is why the `dimensions` parameter works. Ask `-3-large` for 1,024 dimensions, and you get the first 1,024 numbers, normalised again. They work much better than you would expect from a vector a third of the size.

OpenAI wrote a launch post for the `-3` models. It reported a test with `-3-large` cut to 256 dimensions. That still did better than the full 1,536-dimension `ada-002` on the MTEB benchmark (a standard test). `ada-002` has no `dimensions` parameter and cannot be made shorter in a useful way.

Azure AI Search accepts 1–3,072 dimensions for `-3-large` fields and 1–1,536 for `-3-small`. It can also cut vectors for you. The `truncationDimension` setting on a compression configuration stores a shorter, quantised copy while you keep sending full vectors. This is useful for experiments.

You must measure the trade-off, not guess it. Anjali ran Rekha's golden set at four settings (example results):

| `-3-large` dimensions | Raw float32 at 40M | Recall@5 | MRR |
|---|---|---|---|
| 3,072 | 491.5 GB | 0.92 | 0.78 |
| 1,536 | 245.8 GB | 0.92 | 0.78 |
| 1,024 | 163.8 GB | 0.91 | 0.77 |
| 512 | 81.9 GB | 0.87 | 0.72 |

Going from 3,072 to 1,024 dimensions cost one point of recall@5 and cut raw vector memory by two-thirds. At 512 the loss was clear to see. DocuMind chose **1,024** as its standard. The rest of this track assumes this setting.

> **Watch out!** Truncation changes the space. A 1,024-dimension `-3-large` vector and a 3,072-dimension one are different vectors. So are 1,024-dimension vectors from `-3-large` and from `-3-small`. Record the model **and** the dimensions in `embeddingModel` (DocuMind uses `text-embedding-3-large@1024`). Never mix settings in one field.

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
      Embed v5 Fast and Pro GA
      Embed v3 deprecated
    Self-hosted
      Open models on managed compute
      Needed for late chunking
      Needed for SPLADE
```

| Model | Status (Dec 2026) | Dimensions | Text input limit | Notes |
|---|---|---|---|---|
| `text-embedding-3-large` | GA; retires 2028-02-09 | 3,072; make shorter with `dimensions` | About 8K tokens per input; up to 2,048 inputs per call | DocuMind's model, at 1,024 dimensions |
| `text-embedding-3-small` | GA; retires 2028-02-09 | 1,536; make shorter with `dimensions` | Same | Cheaper; good for large amounts of less important text |
| `text-embedding-ada-002` | GA; retires 2028-02-09 | 1,536, fixed | Same | Old; no `dimensions` parameter |
| Cohere `embed-v-4-0` | GA, sold by Azure; retires 2027-06-01 (replaced by v5) | 256, 512, 1,024 or 1,536 | **512 tokens**; images up to 2 megapixels | Ten languages; text and images |
| Cohere Embed v5 Fast / Pro | GA, sold by Azure; listed to retire 2027-08-10 | 256 to 2,048 | Check the current docs | Text, image and fused text-plus-image input |
| Cohere Embed v3 English / multilingual | Deprecated 2026-11-15; retires 2027-02-15 | 1,024 | — | Move away from it |

Vikram reads the dates twice. "2028 is far away. Why do we talk about it now?"

"Because on that day, 40 million chunks need new numbers," says Anjali. "I'd like to practise before."

What to learn from the table:

- **You cannot upgrade from one embedding model to another.** Every model change, including the forced one before 2028-02-09, means embedding all your text again. Build the migration tools once and practise with them.
- **Cohere's 512-token text limit is why DocuMind limited child chunks to 400 tokens** in Chapter 5. Longer chunks would be cut off without any warning.
- **It is not confirmed whether you can get Cohere's int8 and binary output types through Foundry.** Microsoft Learn lists dimensions only, at the time of writing. Check before you design around them.
- **Look at the retirement date before you build an index, and don't use preview models in production.** Even Embed v5, which is GA, has a listed retirement date of 2027-08-10. Otherwise you may be forced to migrate on someone else's timetable.

After the German incident, DocuMind tested the model properly (in its own index, with the query side switched too). `embed-v-4-0` scored within a point of `text-embedding-3-large@1024` on the German and Polish golden questions (example figures). That was not enough to choose a model that retires eight months earlier.

The team stayed on `text-embedding-3-large@1024`. They spent the money on hybrid search and reranking (Chapter 7), which helped German much more. For a beginner view of model choice, see [2. Every embedding model option on Azure](#azure-embeddings/h-2-every-embedding-model-option-on-azure).

### Index internals: four ways to find the nearest point

To find the exact nearest neighbours, you compare the query with every vector. Every index except "flat" gives up a little accuracy to get much more speed. The accuracy measure is **recall**: the share of the true nearest neighbours that it actually returns. This kind of search is called **ANN**, approximate nearest neighbour.

#### Flat (exhaustive) search

Compare the query with every vector and keep the best k. It is exact, needs no build step and no extra memory beyond the vectors, and works perfectly with any filter. Its cost grows with the number of vectors.

At 40 million chunks and 1,024 dimensions, one query needs about 41 billion multiply-and-add steps. With many processor cores, that is possible for a few queries, but not for hundreds per second.

Where you find it on Azure:

- **Azure AI Search**: `exhaustiveKnn` as an algorithm, or `"exhaustive": true` on a query against an HNSW field. It uses none of the vector-index quota (your allowed amount).
- **Cosmos DB** `flat` index: exact, limited to **505 dimensions**. Above that, Cosmos scans everything unless you use `quantizedFlat` or `diskANN`.
- Any store **with a strong filter**: if a tenant has 20,000 chunks, exact search over 20,000 vectors is quick. Some engines choose it automatically.

Its most important job in production is to give the **true answer** for measuring ANN recall. DocuMind runs a check every night. It runs 200 sample queries both ways. It sends an alert if HNSW recall@50, compared with exhaustive search, falls below 0.95.

#### IVF: inverted file

**The idea.** Group the vectors into `nlist` groups with k-means (a grouping method). Each group has a centroid (its centre point). At query time, find the `nprobe` centroids nearest to the query, and search only those groups. A post office works the same way. It sorts letters by postcode area first, so you only open the bags for the nearest few areas.

- **Build:** it needs a sample of data to place the centroids, so build it after the data is loaded.
- **Settings:** more lists means smaller groups and faster searches. More probes means better recall and slower queries. pgvector's IVFFlat calls them `lists` and `ivfflat.probes`.
- **Weak points:** a query near the edge of a group can miss neighbours in the next group. Also, the data can change over time (for example, a new tenant with very different words). Then the centroids become out of date, and recall slowly falls until you rebuild.
- **Strengths:** uses little extra memory, and builds fast.

pgvector offers IVFFlat. Azure AI Search, Cosmos DB and Azure SQL do not use IVF. Most teams on Azure only see it in pgvector.

#### HNSW: hierarchical navigable small world

**The idea.** Build a graph where each vector is linked to some of its near neighbours. To search, start somewhere and jump to a neighbour that is closer to the query. Repeat until no neighbour is closer.

With one flat graph, you would need many jumps across 40 million points. So HNSW uses layers, like a train network with fast trains and local trains:

- The top layer has a very small random sample of points, with long links (like express stops).
- Each lower layer has more points, with shorter links.
- The bottom layer has every point.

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

A query starts at the top. It walks to the nearest point it can find on that layer. Then it goes down one layer from that point, and repeats. On the bottom layer it searches more widely. It keeps a list of candidates of size `efSearch` and returns the best k from that list.

The three settings, with the names Azure AI Search uses:

| Parameter | What it controls | AI Search default | Range | Turn it up when | Cost of turning it up |
|---|---|---|---|---|---|
| `m` | Links per point (in both directions) | **4** | 4–10 | Recall is too low even at high `efSearch`; data has many dimensions and forms groups | More memory per vector; slower builds |
| `efConstruction` | Candidate list size while building the graph | **400** | 100–1,000 | Graph quality is poor (recall stops improving) | Slower indexing |
| `efSearch` | Candidate list size at query time | **500** | 100–1,000 | Recall is too low | Slower queries |

How to tune, in this order:

1. Measure recall against exhaustive search on a sample of real queries.
2. Raise `efSearch` first. It is the cheapest, and in many stores you can change it without rebuilding.
3. Then raise `m` and `efConstruction`. These need a rebuild.

DocuMind kept the defaults: nightly recall@50 against exhaustive search was 0.97 on `contracts-v2`.

Facts about running HNSW:

- **It lives in memory.** For HNSW to be fast, the vectors and the graph must be in RAM. Random jumps through a graph on disk are slow. That is why AI Search has a vector-index quota per partition, and why the memory maths below matters.
- **The graph adds some memory, but not much.** In a typical HNSW layout, the bottom layer stores 2 × `m` neighbour IDs per vector, at 4 bytes each. The upper layers add a little. With `m` = 4, that is about 36 bytes per vector, about 1.4 GB at 40 million. With `m` = 10, about 84 bytes, about 3.4 GB. These are example figures, because AI Search does not publish its internal layout.
- **Deletes only mark the vector.** A deleted vector is marked as deleted (a "tombstone"). The graph is repaired over time. Many changes lower recall until the clean-up catches up (pgvector does this during `VACUUM`).
- **Filters make graph search harder.** A strong filter applied first removes many points from the graph. The search can then get stuck. Engines handle this in different ways: searching wider, using exact search for small filtered sets, or repeated scans in pgvector 0.8.0 and later. Test with your real filters, especially tenant filters.

#### DiskANN

**The idea.** DiskANN comes from Microsoft Research ("DiskANN: Fast Accurate Billion-point Nearest Neighbor Search on a Single Node", NeurIPS 2019). It works like this:

- It builds a graph with one layer (the Vamana graph), designed to need few jumps.
- It keeps a **compressed** (made smaller) copy of every vector in memory, using product quantisation. This copy guides the search.
- It keeps the full vectors and the graph on **SSD** (fast disk).
- The search walks the graph with the compressed vectors. Then it reads a few full vectors from disk to rank the last candidates again.

The key point is memory. RAM holds only the compressed vectors. So an index that would need hundreds of gigabytes of RAM with HNSW can run on a machine with much less. The cost is some disk reads for each query.

Where you find it on Azure:

- **Cosmos DB for NoSQL**: `diskANN` index type, up to 4,096 dimensions. It needs at least 1,000 vectors (below that, it scans everything). The advice is `quantizedFlat` up to about 50,000 vectors in one query's scope, and `diskANN` above that. `searchListSizeMultiplier` in `VectorDistance` trades recall against RU cost (RU is Cosmos DB's unit of cost).
- **Azure Database for PostgreSQL**: the **pg_diskann** extension, GA (version 0.6.x). Its index parameters are `max_neighbors` (default 32) and `l_value_ib` (default 100). Its query settings are `diskann.l_value_is` (default 100) and `diskann.iterative_search`. It has product quantisation (preview) for up to 16,000 dimensions.
- **Azure SQL Database**: `CREATE VECTOR INDEX ... TYPE = 'DiskANN'`. It is GA in Azure SQL Database, SQL Managed Instance (Always-up-to-date policy) and Fabric SQL, and in preview in SQL Server 2025. The latest index version supports all data changes (full DML) and iterative filtering.
- **Not in Azure AI Search**, which uses only HNSW or exhaustive KNN.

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

Flat search is "exact", but it cannot reach the same speed at 40 million vectors. That is why it sits at the right edge of what is practical. The positions on the chart are rough, not measured.

### Quantisation: making vectors smaller

**Quantisation** stores each number with fewer bits. It is like writing people's heights to the nearest centimetre instead of a much finer unit. To rank who is taller, you rarely need the extra detail.

- **Scalar quantisation (int8).** Each float32 number (4 bytes) becomes a small whole number (1 byte). The range of values in each dimension is mapped onto 256 levels. The result is about **4× smaller**, with a small loss of quality. In Azure AI Search it is `scalarQuantization` with `quantizedDataType: int8`, the only option.
- **Binary quantisation.** Each number becomes a single bit: 1 if it is above zero (or above the centre of that dimension), 0 if not. A 1,024-dimension vector becomes 128 bytes, **32× smaller** than float32 for the raw vectors. Azure AI Search says "up to 28×" for the whole vector index. Distance becomes Hamming distance (count the bits that differ), which processors calculate very fast. The quality loss is larger. It works best with embeddings that have many dimensions (above about 1,024) and are centred on zero.
- **Product quantisation (PQ).** Cut the vector into parts. Replace each part with the ID of the closest entry in a learned table of examples (a codebook). DiskANN in Cosmos DB and pg_diskann uses it, and so does Cosmos DB's `quantizedFlat`.
- **Smaller floats.** float16 (`Edm.Half` in AI Search, `halfvec` in pgvector, float16 `VECTOR` in Azure SQL) halves storage with almost no quality loss. It is a cheap first step.

#### The memory maths at 40 million chunks

All figures are examples. They count raw vector bytes only, without the graph, keyword indexes, replicas or the engine's own extra memory.

| Setting | Bytes per vector | 40M vectors | Fits in (AI Search, per partition, new services) |
|---|---|---|---|
| 3,072 dims, float32 | 12,288 | **491.5 GB** | More than one S3 partition (300 GB) |
| 1,024 dims, float32 | 4,096 | 163.8 GB | One S3, or two S2 partitions (150 GB each) |
| 1,024 dims, float16 | 2,048 | 81.9 GB | One S2 partition |
| 1,024 dims, int8 | 1,024 | **41.0 GB** | One S2, or two S1 partitions (35 GB each) |
| 1,024 dims, binary | 128 | **5.1 GB** | One S1 partition |
| 3,072 dims, binary | 384 | 15.4 GB | One S1 partition |

Add about 1.4 GB for the HNSW graph at `m` = 4. Remember that **replicas multiply** compute and memory, because every replica holds a full copy of the index. The vector quota per partition depends on tier, region and the date the service was created.

So say "at the time of writing, for new services in most regions" and check the limits page.

```mermaid
pie showData
  title Vector index memory at 40M chunks, GB, illustrative
  "Prototype, 3072 dims float32" : 491.5
  "MRL 1024 dims float32" : 163.8
  "MRL 1024 dims int8" : 41
  "MRL 1024 dims binary" : 5.1
```

This pie chart does not show parts of one index. It shows the size of each option next to the others, and how much each step saves. MRL truncation removed two-thirds. Then int8 removed three-quarters of what was left.

#### Getting quality back: oversampling and rescoring

Quantised vectors rank results a little wrongly. The fix has two steps. First, search the compressed index for **more** candidates than you need. Then rank those candidates again with the full vectors, which are kept on cheaper storage.

In Azure AI Search, `rescoringOptions` on the compression configuration controls this:

- `enableRescoring` (default true).
- `defaultOversampling` (default **4**): the service gets k × oversampling candidates from the quantised index. A query that asks for k = 50 gets 200 candidates.
- `rescoreStorageMethod`: `preserveOriginals` keeps the full vectors for rescoring. `discardOriginals` (binary only) deletes them. It then rescores with the full query vector against the binary document vectors. This needs less storage and is less accurate.
- A `oversampling` value set on the query replaces the index default.
- Rescoring needs HNSW. Exhaustive KNN cannot rescore.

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

DocuMind's results on the golden set (example figures):

| Configuration | Vector memory | Recall@5 | Notes |
|---|---|---|---|
| 1,024 float32 | 163.8 GB | 0.91 | Reference |
| 1,024 int8, no rescoring | 41.0 GB | 0.89 | Small loss |
| 1,024 int8, rescoring, oversampling 4 | 41.0 GB + originals on disk | **0.91** | Loss recovered; chosen |
| 1,024 binary, rescoring, oversampling 4 | 5.1 GB + originals | 0.88 | German and Polish lost most |
| 1,024 binary, rescoring, oversampling 10 | 5.1 GB + originals | 0.90 | More query latency |

DocuMind chose **int8 with rescoring** for `contracts-v2`. There was no quality loss that they could measure, it used a quarter of the memory, and there is room to grow on two S2 partitions. They will keep binary for later, for the day the data passes 200 million chunks.

Where the query time goes after the fix (example p50, the middle value, on `contracts-v2`):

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

The vector search itself is a small part. The semantic ranker takes most of the time. That is why Chapter 11's speed work starts there, not with HNSW settings.

### When a compression codebook goes stale

A **codebook** is the table of example pieces that product quantisation learns from a sample of your vectors. Each vector is then stored as the numbers of the closest examples. In pg_diskann, this training happens when the index is built, so treat the codebook as fixed until you rebuild.

The risk is **data drift**: new data that looks unlike the sample. Say DocuMind trained on English supplier contracts and later loads thousands of German property leases. The codebook has no good examples for them. Many leases get similar codes, so the index can't tell them apart. Nothing raises an error, and the average score may barely move.

Measure recall for each language and document type, not only overall. Compare the index's results with an exact search on the same questions. After a large new kind of data arrives, rebuild the index so the codebook learns from it. Until then, fetch more candidates and rescore them with full vectors. Plan the rebuild time and space in advance. After the rebuild, run the same comparison and check that the weak group has recovered.

### Hubness: vectors that turn up everywhere

**Hubness** means a few vectors appear in the nearest results of very many questions. It is common in spaces with many dimensions. A chunk full of general wording often sits near the middle of the data, so it looks fairly close to almost anything.

In DocuMind, a page of standard wording about "the parties, their rights and obligations" could show up for questions about price, liability and notice. It pushes the real clause down. Someone can also create this on purpose by padding a document with broad text.

To find hubs, run a sample of real questions and count how often each chunk reaches the top 10. Read the chunks with unusually high counts. Then remove repeated boilerplate before embedding, or lower the rank of known filler. Adding keyword search and a reranker also helps, because they judge more than vector distance. Run the count again to confirm the hubs have shrunk. Keep the count on a dashboard, because new documents can create new hubs at any time. Set a level that makes you look at a chunk again.

### Re-embedding without mixing spaces

You will embed your data again more often than you expect. Reasons include:

- a new model;
- a different number of dimensions;
- a chunking change from Chapter 5;
- a fix to the contextual prefixes;
- for every Azure OpenAI embedding customer, the 2028-02-09 retirement.

Each one creates a new vector space. The month-5 incident happened because the change was made **in the same index**. The new rule is: **one index per vector space, and switch between them in one single step.**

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

1. **Create a new index** (`contracts-v3`) with the new vector settings. Record the model tag (`text-embedding-3-large@1024`, or its replacement) in the index's own metadata and on every chunk.
2. **Dual-write** (write to both). From now on, ingestion (loading documents) writes every new or changed chunk to both indexes, each with its own model's vector. Without this, documents uploaded during the backfill would be missing from v3 at switch time.
3. **Backfill.** Embed every existing chunk again from its stored text (never from the old vector) into v3. This is the long step. Example maths for DocuMind:
   - 40 million chunks × about 300 tokens = 12 billion tokens.
   - At an example quota of 1 million tokens per minute, that is about 8.3 days on one deployment.
   - To get it down to a few days, spread the work across deployments in several regions, and run at night when query traffic is low.
   - Check if batch processing is available for your embedding model and region.
   - Remember the embedding call limits (up to 2,048 inputs per call, about 8K tokens per input).
4. **Shadow evaluation.** Send a copy of some live queries to v3 (embedded with the *new* model) and compare. Check how many top-10 results match v2, recall@5 and MRR on the golden set, latency, and errors. Look at the differences by tenant and by language. The German incident shows why.
5. **Switch.** Point the query path at v3 in one single step. Azure AI Search offers **index aliases** (a fixed name that points to an index), so this is one update. At last check they were a preview feature, so check the current docs. The GA-safe choice is a configuration pointer. For example, a key in Azure App Configuration that both the query service and the query-embedding client read together. Then the index and the query model can never disagree.
6. **Keep v2 for rollback**, read-only. Stop writing to it after a short period, or keep writing to both if a rollback must lose nothing. DocuMind keeps it for two weeks.
7. **Delete v2** and free its quota.

Three guards change "please be careful" into "this cannot happen":

- **The model tag stays with the vector.** Every chunk has `embeddingModel`. Every index records its model. The query service reads the target index's model from configuration and **refuses** to send a query vector from any other model. This one check would have stopped the German incident at the first query.
- **Experiments never write to production indexes.** Experiments get their own index (cheap on a small sample). Only the ingestion service's managed identity (an Azure login for a service, with no password) can write to production indexes. Nikhil's job would have failed with a 403 (access denied).
- **Embed again from text. Never convert vectors.** You cannot convert vectors between models. Store the chunk text (and the contextual prefix), so you can always embed again.

> **Interview tip:** you may be asked "how do you change embedding models?" A strong answer uses three terms early: **new index**, **dual-write** and **alias**. Then talk about backfill speed, shadow evaluation by group, and a rollback window. A candidate who says "re-embed the documents and update the vectors" has just described the month-5 incident.

### Choosing where vectors live

Azure has five good places to store vectors. For a beginner overview, see [8. Vector stores on Azure: which home for your vectors?](#azure-semantic-search/h-8-vector-stores-on-azure-which-home-for-your-vectors). The engineering view looks at index algorithms, limits, hybrid search, security trimming (hiding results a user may not see) and what else the store already does for you.

**Azure AI Search ("Foundry IQ (Azure AI Search)")**

- **Algorithms:** HNSW (`m` 4–10, default 4; `efConstruction` 100–1,000, default 400; `efSearch` 100–1,000, default 500) and exhaustive KNN. No DiskANN.
- **Metrics:** `cosine`, `dotProduct`, `euclidean`, and `hamming` for binary data.
- **Compression:** scalar (int8) and binary quantisation, rescoring with oversampling (default 4), `truncationDimension` for MRL, `Edm.Half` fields, `stored: false`.
- **Limits:** up to 4,096 dimensions per vector field. The vector-index quota per partition depends on the tier. It is 35 GB on S1, 150 GB on S2, 300 GB on S3 for new services in most regions at the time of writing.
- **Search features:** BM25, hybrid with RRF (k = 60), and the semantic ranker (ranks the top 50 again, scores 0–4). Also agentic retrieval (GA in REST `2026-10-01`). Also built-in access control for each document (GA in `2026-10-01`) using the `x-ms-query-source-authorization` header.
- **Best for:** the main search index of a RAG product, where hybrid search, reranking and security trimming all matter. For DocuMind, that is `contracts-v2` and `support-kb`.

**Azure Cosmos DB for NoSQL**

- **Index types:** `flat` (exact, up to **505** dimensions), `quantizedFlat` (up to 4,096) and `diskANN` (up to 4,096). The last two need at least 1,000 vectors; use `quantizedFlat` up to about 50,000 vectors in a query's scope and `diskANN` above.
- **Vector policy:** data types `float32`, `float16`, `int8`, `uint8`; distance `cosine` (default), `dotproduct` or `euclidean`; `quantizerType` `product` (default) or `spherical`.
- **Limits:** not allowed with shared throughput. Once vector indexing is on, you cannot turn it off. You cannot edit a vector policy (remove it and add it again). Use `TOP N` on every vector query.
- **Hybrid:** `ORDER BY RANK RRF(FullTextScore(...), VectorDistance(...))`, needs a full-text index. The RRF constant isn't documented.
- **Best for:** vectors that belong next to working documents, split by tenant or user: conversation memory, notes for each user, agent state. DocuMind uses it for chat memory in Chapter 10. How you split the data (partition design) matters most; see [Partition key design: the three tests](#db-cosmos-partitioning/h-partition-key-design-the-three-tests).

**Azure Database for PostgreSQL (pgvector and pg_diskann)**

- **pgvector 0.8.7** on PostgreSQL 13–19 (0.7.4 on 12). HNSW and IVFFlat. The HNSW limit is 2,000 dimensions for `vector`; `halfvec` allows more (4,000 per pgvector's README; check it). `sparsevec` for learned sparse vectors; `bit` with Hamming distance for binary.
- **Iterative index scans** (from 0.8.0): `hnsw.iterative_scan` = `relaxed_order` or `strict_order` keeps scanning until enough rows pass the `WHERE` clause. This fixes filtered queries that used to return too few rows.
- **pg_diskann** (GA, 0.6.x on PG 14–19): DiskANN as a PostgreSQL index. It has operators for L2, cosine and inner product, and product quantisation (preview) for up to 16,000 dimensions.
- **Best for:** teams whose data and transactions are already in PostgreSQL. They want vectors joined with normal filters in one SQL statement, at tens of millions of vectors on one server. You still manage connection pooling and index maintenance. See [Index types: the right tool for the question](#db-postgres-scale/h-index-types-the-right-tool-for-the-question) and [Why connections must be pooled on the server](#db-postgres-scale/h-why-connections-must-be-pooled-on-the-server).

**Azure SQL Database**

- **`VECTOR` type:** up to 1,998 dimensions as float32 or 3,996 as float16. float16 is GA in Azure SQL Database, SQL MI and Fabric SQL, and preview in SQL Server 2025.
- **DiskANN index:** `CREATE VECTOR INDEX ... WITH (METRIC = 'cosine' | 'dot' | 'euclidean', TYPE = 'DiskANN')`, GA in Azure SQL Database. The latest version supports full DML, iterative filtering, automatic choice between ANN and exact search, and built-in quantisation. Query with `SELECT TOP (N) WITH APPROXIMATE ... VECTOR_SEARCH(...)`. You must delete and create older indexes again.
- **Limits:** at least 100 non-NULL vectors; no partitioning; no `TRUNCATE`; DacPac (a database deployment package) does not deploy vector indexes.
- **Best for:** vectors over data that already lives in Azure SQL, using the team's T-SQL skills and security model. DocuMind's obligations tracker (deadlines taken from contracts) uses it to find duplicate obligations.

**Azure Managed Redis**

- **Vector search** through the Search module on the Memory Optimized, Balanced and Compute Optimized tiers. **Not on Flash Optimized**, which has no Search module.
- **Best for:** small vector sets that are used very often and must be very fast. Examples are a semantic cache (saved recent answers, found by meaning), or search within one session. APIM's `llm-semantic-cache` policies need it (or another RediSearch-compatible cache), so choose a tier that is not Flash. You pay for memory, so do not put 40 million chunks there.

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

All text vectors use one embedding model and one dimension size. These are recorded in App Configuration together with the name of the active index. Every store puts the same model tag on every vector. When the 2028 retirement comes, the migration tools are already tested.

> **Why AI Search, and not pgvector, for `support-kb`?** Manoj's test had a good reason: one service less. But support staff type product codes and also ask in free words. AI Search does both and reranks, in one call. With pgvector, you build that part yourself, and DocuMind plans for 40 million chunks in total. **I'd change when** a tenant has a few hundred thousand chunks and the texts are in PostgreSQL already. [Duel in detail](#why-ai/h-ai-search-or-a-vector-database)

### Daily deletes can wear out a vector index

HNSW is a graph that links each vector to its neighbours. Deleting is often lazy: the entry is marked as gone and cleaned up later.

**The everyday analogy:** closed shops stay on an old town map. Walkers still pass their doors, and the map gets harder to use.

So a job that deletes and re-inserts everything each night creates a lot of dead entries. The index can grow bigger, and searches may find worse neighbours. How much depends on the engine and on how soon it cleans up. In Azure AI Search, deleted documents don't free vector space at once. It takes some minutes. To free it right away, you may need to rebuild the index.

Do this:

1. **Update only what changed.** Store a hash (a short fingerprint) of each chunk's text, and skip equal ones. This also saves embedding cost.
2. Use stable IDs, so a change replaces the same entry.
3. Watch index size, document count and recall (the share of true neighbours found).
4. When churn is high, rebuild on a schedule into a new index, check it, then switch.

In PostgreSQL with pgvector, watch vacuum (the cleanup job) and reindex when your measures say so.

For illustration: 1 million chunks, and only 2,000 change each day. A full reload writes 500 times more than needed.

**The mistake:** you check only that the nightly job succeeded, never that search is still as good.

## Boundaries, trade-offs and anti-patterns

This section says when to tune these things and when the defaults are fine.

### When to use it

- **Dense embeddings** for meaning: different wording, synonyms, questions in another language, loose "find things like this". For example, "How do we get out of this contract?" finds the clause "Termination for convenience", without one common word.
- **Sparse (BM25 or SPLADE)** together with dense for exact codes, numbers and names. Almost always, use both (Chapter 7).
- **Cosine** for text embeddings by default.
- **MRL truncation** (the `dimensions` parameter) when memory or cost matters, after you measure quality on your golden set.
- **HNSW** for in-memory ANN up to hundreds of millions of vectors with enough RAM. **DiskANN** when RAM is the limit and the store offers it.
- **Exhaustive search** for small filtered sets, and as the true answer for recall checks.
- **int8 quantisation with rescoring** as the default at large scale. **Binary with rescoring** when memory matters most and you have measured the loss.

### When NOT to use it

Manoj looks at the smallest number in the memory table. "Binary needs 5 GB instead of 41. Why don't we take it?"

"Because German and Polish lost the most in the test," says Anjali. "And the German users have had their bad Monday."

- **Do not use dense vectors alone** for data full of codes (error codes, part numbers, clause numbers).
- **Do not use `dotProduct`** unless you have checked that every vector is length 1.
- **Do not cut vectors yourself** without normalising again. Prefer the `dimensions` parameter.
- **Do not compress before you have measured.** Start with float32 or float16 on a sample. Then compress and compare.
- **Do not use binary quantisation on short embeddings** (a few hundred dimensions). There are not enough bits to tell meanings apart.
- **Do not put a large data set in Redis**, or a tiny one in a separate search service. Match the store to the size.
- **Do not use a preview embedding model** for a production index if you cannot afford to rebuild it when someone else decides.

### Hard boundaries and failure modes

- **Vector spaces do not mix.** Different models, different dimension settings, even different versions of one model are different spaces. You cannot convert. You can only embed again.
- **The same number of dimensions does not mean they are compatible.** The schema cannot catch a wrong model. Only a model tag and a check on the query side can.
- **ANN recall is never 100%.** With default settings it is usually in the high 0.9s. But filtered queries, many changes and data drift (slow change) lower it. Keep measuring it against exhaustive search.
- **HNSW needs RAM.** Index memory is about vectors plus graph, multiplied by replicas. For example, 41 GB in three copies is 123 GB, before you add the graph. If you go over the quota, indexing fails. Queries do not just get a little slower.
- **Limits differ by store:** 4,096 dimensions in AI Search and Cosmos DB `quantizedFlat`/`diskANN`; 505 in Cosmos `flat`. Also 2,000 for pgvector HNSW on `vector`. Also 1,998 float32 or 3,996 float16 in Azure SQL, and 16,000 with pg_diskann product quantisation (preview).
- **Minimum sizes:** Cosmos DB `quantizedFlat` and `diskANN` need 1,000 vectors; Azure SQL's DiskANN needs 100. Below that, you're doing full scans.
- **Policy changes mean rebuilds.** You cannot edit Cosmos DB vector policies. In AI Search, the measure and dimensions are fixed for each field. In pgvector HNSW, `m` and `ef_construction` are fixed for each index.
- **Each store has its own scores.** AI Search's cosine score is 1 / (1 + distance). pgvector returns raw distances. Cosmos returns similarity for cosine. Never copy a score limit from one store to another.
- **Model retirement is a deadline.** All Azure OpenAI embedding models retire on 2028-02-09. Embedding 40 million chunks again takes days of quota.

> **How to choose:**
>
> - Pick one embedding model and dimension for each kind of text. Tag every vector with it, and guard the query path.
> - Use cosine.
> - Make vectors shorter with the `dimensions` parameter and quantise to int8 with rescoring, after you measure both on your golden set.
> - Put the main search index where hybrid search, reranking and security trimming are (Azure AI Search).
> - Put vectors that belong to working records next to those records.
> - Change models only by building a new index and switching in one step.

## Architecture decision matrix

Don't read every cell. Take the one thing that you can't give up, and find its row. For example, DocuMind's contracts need keyword search and document-level security, so the first column wins.

**Vector store comparison (as of December 2026; check the current docs for limits)**

| | Azure AI Search | Cosmos DB for NoSQL | PostgreSQL (pgvector / pg_diskann) | Azure SQL Database | Azure Managed Redis |
|---|---|---|---|---|---|
| ANN algorithms | HNSW; exhaustive KNN | `quantizedFlat`, `diskANN`; `flat` exact | HNSW, IVFFlat; DiskANN via pg_diskann | DiskANN | Search module (check the docs for algorithms) |
| Max dimensions | 4,096 | 505 (`flat`); 4,096 (others) | 2,000 HNSW `vector`; more with `halfvec`; 16,000 with pg_diskann PQ (preview) | 1,998 float32; 3,996 float16 | Check the docs |
| Quantisation | int8, binary, rescoring, MRL truncation | int8/uint8 types; product or spherical quantiser | `halfvec`, `bit`, `binary_quantize`; PQ in pg_diskann | Built into the latest index version | Check the docs |
| Keyword and hybrid | BM25, RRF, semantic ranker | Full-text, `RRF` in `ORDER BY RANK` | PostgreSQL full-text; RRF in SQL yourself | Full-text; fuse yourself | Text search in the module |
| Filtered vector search | Pre- or post-filter | `WHERE`, partition routing | Iterative scans (0.8.0+); pg_diskann iterative search | Iterative filtering (latest index) | Tag and numeric filters |
| Document-level security | Native ACLs (GA `2026-10-01`) or security filters | Your filters; partition per tenant | Row-level security | Row-level security | Your filters |
| Best size range | Millions to hundreds of millions | Scopes of one partition; large in total | Tens of millions per server | Tens of millions per database | Thousands to low millions |
| DocuMind workload | `contracts-v2`, `support-kb` | Chat memory | Pilot only | Obligations tracker | Semantic cache |

**Index algorithm comparison**

| | Flat | IVF | HNSW | DiskANN |
|---|---|---|---|---|
| Recall | Exact | Medium to high (`nprobe`) | High (`efSearch`) | High (search list size) |
| Memory | Vectors only | Vectors + small table of centroids | Vectors + graph, all in RAM | Compressed vectors in RAM; full vectors and graph on SSD |
| Build | None | k-means training | Slowest (`efConstruction`) | Slow |
| Updates | Very easy | Data changes over time need rebuilds | Inserts are fine; deletes are only marked | Supported in current Azure versions |
| Filters | Perfect | Fair | Needs engine support | Needs engine support (iterative) |
| Use when | Small scope; finding the true answer | pgvector, little memory, data that does not change | Default in-memory ANN | RAM is the limit |

**Compression choices at 40M chunks, 1,024 dimensions (illustrative)**

| Option | Raw vectors | Quality vs float32 | Query cost | Choose when |
|---|---|---|---|---|
| float32 | 163.8 GB | Reference | Lowest | Small corpora; measuring |
| float16 | 81.9 GB | Practically identical | Same | First, cheap step |
| int8 + rescoring (oversampling 4) | 41.0 GB | Recovered on DocuMind's golden set | Small rescoring overhead | **Default at scale** |
| Binary + rescoring | 5.1 GB | Small loss; worse for some languages | Needs more oversampling | Memory matters most; many dimensions |

**Metric choice**

| Situation | Metric |
|---|---|
| Azure OpenAI or other normalised text embeddings | `cosine` |
| Checked length-1 vectors, where speed is critical | `dotProduct` (same ranking as cosine) |
| Model documented for inner product where length has meaning | Dot product, as documented |
| Binary vectors | `hamming` |
| Embeddings that are not text, trained with L2 | `euclidean` |

## Python, C# and Azure implementation

The code creates vectors, checks them, searches and switches models. It covers several Azure stores.

As in every chapter of this track: use managed identity everywhere (`DefaultAzureCredential` in development, `ManagedIdentityCredential` in production), no keys, and placeholder deployment names.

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

This code repeats the small example and the month-5 cut-vector bug.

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

Run this every night on a sample of real queries (with personal data removed). `exhaustive=True` asks AI Search for exact KNN over the same HNSW field.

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

Note: exhaustive search over a quantised field compares with the quantised vectors and cannot rescore. So for a fair true answer, keep a small uncompressed copy of the sample, or calculate the exact neighbours offline from the original vectors.

### 4. The vector settings for `contracts-v2`, and a binary experiment (REST)

This is the `vectorSearch` part of the index from Chapter 5. It adds a second profile for a test field that uses binary quantisation. Look for the two profiles: one does the daily work, and the other is only for the test. Send it with `api-version=2026-10-01`.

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

The `binary-1024` compression is for a field that receives **full 3,072-dimension** vectors. The service cuts them to 1,024 (MRL), turns them into bits, and keeps the originals for rescoring. It is a cheap way to test cutting and binary together without embedding again.

Property names changed in `2024-11-01-preview`, so older samples do not work. Check the current docs if your API version is different.

### 5. C#: embeddings and a rescored query (.NET 10)

This uses the OpenAI .NET library with the Azure v1 endpoint, signed in with a bearer-token policy. It shows the shape only, so check the current docs for the exact helper names in your SDK version. Then it runs an Azure AI Search query that changes the oversampling.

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

Dual-write and backfill are normal ingestion code that points at two indexes. Only the switch must happen in one single step: the index name **and** the query model change together, from one configuration key.

"Can't we change one now and the other a minute later?" asks Divya.

"Then for one minute, every question looks at the wrong map," says Anjali. "In all languages."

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

The query service keeps this setting in memory for a short time and reloads it when it changes. Every query checks that the embedding deployment it is about to call matches `embeddingModel`. Rollback is the same call with the `previous` value.

You may use AI Search index aliases instead (preview at last check). Then still keep the model tag next to the alias, so the query side cannot get out of step.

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

These HNSW settings are pgvector's own (its defaults are different from AI Search's). Tune them by measuring recall against an exact query (`SET enable_indexscan = off` on a sample). With `relaxed_order`, results can be slightly out of order. Sort again in a subquery if the exact order matters.

### 8. Cosmos DB: a vector policy and a tenant-scoped query

At the end, look for the tenant in the query. It keeps the search inside one customer's data.

This is the container's vector embedding policy and indexing policy (property names show the shape only — check the current docs):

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

Leave the vector path out of the normal range index. Indexing 1,024 numbers per item as normal properties wastes RUs on every write. Then, as in C#:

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

`TOP N` is required for vector queries. With cosine, `VectorDistance` returns a similarity, so `ORDER BY` without `DESC` still puts the most similar first. Check the docs for your distance function. The partition key keeps the query on one partition. Chapter 10 covers the memory design.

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

The index needs at least 100 non-NULL vectors. You must replace indexes made with older versions (and the old `TOP_N` argument). This is normal T-SQL, so the tenant filter, row-level security and joins to contract tables all work as usual.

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

Exact module paths and the Entra login helper depend on your `redis-py` version: shape only — check the current docs. Use a Memory Optimized, Balanced or Compute Optimized tier. Flash Optimized has no Search module.

### Production checklist

The second point is one small check. For example, it would have ended the German Monday at the first question.

- [ ] One embedding model and dimension per vector field, recorded as a tag (`text-embedding-3-large@1024`) on every chunk and in the index's configuration.
- [ ] The query service checks that its embedding model matches the target index's tag and refuses to query otherwise.
- [ ] Experiments run in their own indexes. Only the ingestion service's managed identity can write to production indexes.
- [ ] Every embedding call checks the number of dimensions and the vector length (length 1 for Azure OpenAI models).
- [ ] Vectors are made shorter with the `dimensions` parameter (or AI Search `truncationDimension`). If you cut by hand, you normalise again.
- [ ] The measure is `cosine` unless a measured, written reason says something else. Score limits use the store's own score units.
- [ ] pgvector queries use ascending `ORDER BY` with the operator that matches the index's operator class, plus `LIMIT`. The team knows `<#>` is the negative inner product.
- [ ] The dimension size and compression (float16, int8, binary) were chosen by measuring on the golden set, with rescoring and oversampling where quantised.
- [ ] Vector memory is estimated (vectors + graph, times replicas) against the tier's vector-index quota, with spare room for growth.
- [ ] A nightly ANN recall check against exhaustive search, split by tenant and language, with an alert limit.
- [ ] Chunk text and contextual prefixes are stored, so you can embed again from text, never from old vectors.
- [ ] The re-embedding guide exists (new index, dual-write, backfill, shadow evaluation, one-step switch, rollback window) and the team has practised it on a sample.
- [ ] Backfill speed has been estimated against the embedding quota, and the 2028-02-09 retirement of Azure OpenAI embedding models is on the roadmap (the future plan).
- [ ] Each workload's vector store is a written decision, with its limits noted (dimensions, minimum number of vectors, policies you cannot edit).
- [ ] Redis vector workloads run on a tier with the Search module (not Flash Optimized).

## War stories

These stories show failures that tests and dashboards can miss.

> [!WARNING]
> A search in the wrong vector space does not raise an error. It returns wrong results that look confident.

> **War story:** *The upgrade that passed every test.* On a Friday, a team switched its query embedder to a newer model version. They planned to embed the documents again "next sprint". Every test passed: the API returned 200 (success), results came back with scores, and the dimension counts matched. But relevance became very bad. The dashboards only measured latency and errors. The first sign was a customer's complaint the next Wednesday. **Lesson:** a vector query never fails because of a wrong space. It returns nonsense that looks confident. Tag vectors with their model, guard the query side, and watch a relevance signal (golden-set recall, clicks, "no answer" rate), not only whether the system is up.

> **War story:** *The replica nobody counted.* A team planned the size of its search service for the vector index of one copy of the data. Then they added two replicas before a launch, for availability. Memory and cost both became three times bigger. During the launch, indexing started failing on a quota they thought had lots of spare room. **Lesson:** vector memory is vectors plus graph, **times replicas**, against a quota for each partition. Do the maths for the production setup, not the development one, and quantise before you add more machines.

> **War story:** *The limit copied from a tutorial.* A product team wanted to stop weak answers. They added "only answer if the top result scores above 0.8", copied from a cosine-similarity tutorial. In their store, the score was 1 / (1 + cosine distance). So 0.8 meant a cosine similarity of 0.75, which was easier to pass than they wanted. It changed again when they turned on hybrid search, where scores are RRF sums of about 1/60 per list. **Lesson:** know what your score field means in each query mode. To decide "should I answer?", use the reranker's tested score (the semantic ranker's 0–4) or ask a model to check relevance. Do not use a raw vector score.

## Interview corner

These questions cover metrics, indexes and memory. Show your maths when you can.

The [Tier 1 interview bank](#rag-interview-tier1) (embeddings and similarity) and the [Tier 3 interview bank](#rag-interview-tier3) (system design at scale) cover these questions in more detail, with follow-ups.

**Q1. Cosine, dot product or Euclidean: which do you use, and does it matter?**

For length-1 vectors, it does not matter for ranking. Euclidean distance squared is 2 minus 2 times the dot product, and the dot product equals the cosine. So all three give the same order.

It matters when vectors are not length 1. This happens when a model does not normalise, when you cut an MRL vector yourself, or when you average vectors. Then dot product prefers long vectors, and Euclidean prefers close points whatever their direction.

I use cosine for text embeddings by default. I use dot product only after I check that vectors are normalised. I also check what the store's score really shows: in Azure AI Search with cosine it is 1 / (1 + distance), not the cosine itself.

**Q2. You need to change embedding models on a 40-million-chunk index with no downtime. How?**

New index, dual-write, backfill, shadow-evaluate, switch in one step, keep a rollback window.

I create a new index with the new model tag. Ingestion writes every new or changed chunk to both. A backfill embeds old data again from stored text. I plan it against quota: 40 million chunks at about 300 tokens is 12 billion tokens, which takes days.

I send copies of live queries to the new index with the new query embedder. I compare golden-set recall by tenant and language. Then I switch the index name and query model together, in one configuration change or alias update. I keep the old index for a couple of weeks.

The guard all the way through is a model tag on every vector and a check on the query side, so a wrong match cannot happen silently.

**Q3. Explain HNSW and its parameters.**

It is a graph with layers. The top layers have few points with long links, like express stops. The bottom layer has every point, with short links.

A query starts at the top and goes down one layer each time it cannot get closer. On the bottom layer it checks a candidate list of size `efSearch`, then returns the best k.

- `m` is links per point: more means better recall and more memory.
- `efConstruction` is the candidate list while building: more means a better graph and slower indexing.

In Azure AI Search the defaults are 4, 400 and 500. I tune by measuring recall against exhaustive search. I raise `efSearch` first, then `m` and `efConstruction`, which need a rebuild. And I remember that all of it lives in RAM.

**Q4. Your vector index won't fit in memory at 40 million chunks. What are your options?**

First, I measure what quality I really need. Then, in order:

1. Make vectors shorter with MRL. Going from 3,072 to 1,024 dimensions cut DocuMind's raw vectors from about 492 GB to 164 GB, for one point of recall.
2. Use float16 (half again).
3. Quantise to int8 (a quarter: about 41 GB) or binary (about 5 GB), with rescoring and oversampling to get quality back.
4. Remove the returnable copy of vectors (`stored: false`).
5. Only then add partitions.

Suppose RAM is still the limit, and I do not need AI Search's hybrid and reranking features. Then I can use a DiskANN-based store (Cosmos DB, pg_diskann or Azure SQL). It keeps compressed vectors in RAM and full ones on SSD.

**Q5. AI Search, Cosmos DB, pgvector, Azure SQL or Redis for a RAG product?**

The main search index of a document RAG product goes in Azure AI Search. It gives BM25, hybrid RRF, the semantic ranker, built-in access control for each document and quantisation in one service.

Vectors that belong to working records go next to those records:

- chat memory, split by tenant and user, in Cosmos DB with DiskANN;
- PostgreSQL rows with pgvector or pg_diskann;
- Azure SQL rows with its DiskANN index.

Redis is for small, busy sets like a semantic cache, on a tier with the Search module. I would check the hard limits of each: 505 dimensions for Cosmos `flat`, 2,000 for pgvector HNSW on `vector`, 1,998 float32 in Azure SQL, 4,096 in AI Search.

## Key takeaways

1. **An embedding is a direction in one model's space.** You cannot compare, mix or convert vectors from different models or different dimension settings. Tag every vector and guard the query.
2. **Normalise, and then the measure does not matter.** For length-1 vectors, cosine, dot product and Euclidean rank the same. Without normalising they disagree. Use cosine by default.
3. **With MRL you can choose the number of dimensions.** The `dimensions` parameter cut DocuMind's vectors from 3,072 to 1,024 for one point of recall and two-thirds less memory.
4. **HNSW is the default, and it lives in RAM.** Know `m`, `efConstruction` and `efSearch` (4, 400 and 500 in AI Search), and measure recall against exhaustive search.
5. **DiskANN uses disk reads to save RAM.** It is in Cosmos DB, PostgreSQL and Azure SQL, not in AI Search.
6. **Quantise with rescoring.** int8 cut DocuMind's vector memory to about 41 GB at 40 million chunks with no measured loss. Binary goes to about 5 GB with a small loss.
7. **Embedding again is a migration, not an update.** New index, dual-write, backfill, shadow evaluation, one-step switch, rollback window. Practise it before 2028-02-09 forces you to.
8. **Choose stores by the job.** AI Search for the search index. Cosmos DB, PostgreSQL or Azure SQL for vectors that belong to working data. Redis for fast caches.

## Check your knowledge

**1. Why can a vector search return nonsense without any error?**

<details><summary>Show answer</summary>

The query and the documents may come from different embedding models. The store still returns results with scores.

</details>

**2. What should you include when you plan vector memory?**

<details><summary>Show answer</summary>

The vectors and the index graph, times the number of replicas. Check it against the quota for each partition, for the production setup.

</details>

**3. Why is a score limit copied from a tutorial risky?**

<details><summary>Show answer</summary>

A score means different things in different stores and query modes. Know what your score field means before you set a limit.

</details>

## Next steps

- [Chapter 7 · Hybrid search, query transformation and reranking](#rag-hybrid-rerank)
- [Chapter 5 · Chunking strategies and metadata enrichment](#rag-chunking)

## Sources

- Microsoft Learn: [Delete documents in a search index](https://learn.microsoft.com/azure/search/search-how-to-delete-documents) (deleted vectors and storage)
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
