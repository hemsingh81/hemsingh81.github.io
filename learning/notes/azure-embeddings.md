---
title: Embeddings in depth
track: Azure AI Playbook
date: 2026-12-01
summary: Everything about embeddings on Azure, from the models you can pick and the dimensions you keep to similarity measures, batching, compression, re-embedding and the many jobs embeddings do beyond RAG.
---

## In short

An **embedding** turns text (or an image) into a list of numbers that captures its **meaning**. Similar meanings get similar numbers. In [Chapter 1](#azure-how-ai-thinks) you met the idea, and in [Chapter 3](#azure-rag-search) you used it to power search. This page goes deep: **which embedding model to choose, how many dimensions to keep, how to compare vectors, how to call the API at scale, what to embed, how to shrink the storage bill, how to switch models safely**, and the surprising number of jobs embeddings do that have nothing to do with chatbots.

> **Related tracks:** [RAG and LLM Applications: Ch 6 · Embeddings and vector index internals](#rag-embeddings-indexes).

## The hook: the 40,000 tickets nobody has read

AirPure's support lead, Nandini, has a problem. There are **40,000 old support tickets** in the system. Somewhere in there are the answers to questions she asks every week:

- "What are customers *actually* complaining about this month?"
- "Is this new ticket a duplicate of one we're already handling?"
- "Which tickets look like the rattling-fan problem from the March batch?"

Nobody can read 40,000 tickets. A keyword search for "rattle" misses "buzzing", "grinding", "sounds like a helicopter" and "vibrates like crazy".

But if every ticket has an embedding, all three questions become **a few lines of code**. Group tickets that sit close together on the map of meaning, and you have your complaint themes. Find the nearest neighbour of a new ticket, and you've found its duplicate. Look for tickets near the "rattling fan" cluster, and you've found the March batch.

> **Aha!** Embeddings aren't just "the thing RAG needs". They're a **universal adapter**: they turn messy human language into numbers, and once something is numbers, you can sort it, group it, compare it, count it and graph it. RAG is just the most famous use.

## 1. What an embedding really is (one level deeper)

### Recap: the map of meaning

An embedding model reads a piece of text and outputs a **vector**: a list of numbers like `[0.012, -0.044, 0.31, …]`. With `text-embedding-3-large`, that list is 3,072 numbers long by default. Each text gets a position on a giant map, and **texts with similar meaning land close together**.

### Deeper: dimensions as "directions of meaning"

A paper map has two directions: north–south and east–west. An embedding map has **thousands** of directions. You can loosely imagine some directions as meaning things like "about hardware vs about money", "angry vs calm" or "question vs statement".

> **Watch out!** That's an analogy, not a fact. In real models, individual dimensions **don't** map neatly to human concepts. Meaning is spread across many dimensions at once. Never build logic like "dimension 412 means anger". Treat the vector as one whole position, and only compare whole positions.

What *is* true:

- **Direction carries the meaning.** Two texts that mean the same thing point in nearly the same direction.
- **The model was trained for this.** Embedding models learn from huge numbers of "these two texts belong together, these two don't" examples, so the geometry reflects meaning.
- **Every model draws its own map.** Coordinates from one model mean nothing on another model's map. You'll see this rule again and again on this page.

### Two kinds of model output you should never confuse

| | Chat model (for example a GPT-5.x or GPT-6.x deployment) | Embedding model (for example `text-embedding-3-large`) |
|---|---|---|
| Input | Messages | Text (or image, for multimodal embedders) |
| Output | New text | A fixed-length list of numbers |
| Used for | Writing, reasoning, extracting | Searching, grouping, comparing |
| Cost driver | Input **and** output tokens | Input tokens only |
| Speed | Seconds | Milliseconds to a few hundred ms |

## 2. Every embedding model option on Azure

> **Aha!** Choosing an embedding model feels like a huge decision, but here's the secret: for most English business text, the mainstream options are all **good enough**. The real wins come from **what** you embed and **how** you search. Pick a sensible default, measure on your own data, and only switch if the numbers say so.

| Option | How you get it | Strengths | Watch out |
|---|---|---|---|
| **Azure OpenAI `text-embedding-3-small`** | Deploy in your Microsoft Foundry resource | Cheap, fast, 1,536 dimensions by default, supports shortening with `dimensions` | Slightly lower quality than `-large` on hard retrieval |
| **Azure OpenAI `text-embedding-3-large`** | Same | Strong quality, 3,072 dimensions by default, shortens well | Bigger vectors mean more storage unless you shorten or compress |
| **Azure OpenAI `text-embedding-ada-002`** (legacy) | Same, on older deployments | Huge amount of existing content uses it | Older generation, no `dimensions` parameter; plan a move to the `text-embedding-3` family. As of December 2026, ada-002 and both `text-embedding-3` models all retire on 9 February 2028, and Learn lists no newer Azure OpenAI embedding model yet. There's no in-place upgrade between embedding models: you re-embed everything |
| **Cohere Embed models** (for example `embed-v-4-0`, GA and sold by Azure; Embed v5 in preview) | Foundry model catalogue | Strong multilingual support, text and image input, separate **query** and **document** modes, output sizes from 256 to 1,536 dimensions on v4 | Different API shape; Cohere's own API offers int8 and binary output, but Learn doesn't confirm it for the Foundry-hosted models. `embed-v-4-0` retires 1 June 2027 and Embed v3 is deprecated, so check the current catalogue |
| **Other catalogue models** (open-weight embedders) | Foundry model catalogue on managed compute | Full control, can run in your own network, fine-tunable | You run and pay for the compute, even when idle |
| **Azure AI Vision multimodal embeddings** | Azure AI Vision (a Foundry Tool) | Puts **images and text on the same map**: search photos with words | Separate service and API; check regions and status on Microsoft Learn |
| **Your own fine-tuned embedder** | Azure Machine Learning | Best fit for very specialised vocabulary | Real ML project: data, training, evaluation, hosting |

### How to choose, in one rule

> Start with **`text-embedding-3-small`** for a pilot (cheap and fast). Move to **`text-embedding-3-large`** if your retrieval eval shows it finds clearly more right answers. Reach for **Cohere** when you need strong multilingual or built-in query/document modes. Reach for **Azure AI Vision** when users search images. Consider an **open or fine-tuned** model only when you have a measured reason.

The same rule as a decision tree:

```mermaid
flowchart TB
  need{"What does the search need?"}
  need -->|"users search images"| vis["Azure AI Vision<br/>multimodal embeddings"]
  need -->|"multilingual, or query and document modes"| coh["Cohere Embed<br/>from the catalogue"]
  need -->|"English business text"| small["Pilot on<br/>text-embedding-3-small"]
  small --> ev{"Eval: does -large find<br/>clearly more right answers?"}
  ev -->|"yes"| large["text-embedding-3-large"]
  ev -->|"no"| stay["Stay on -small"]
  large -.->|"only with a measured reason"| own["Open-weight or<br/>fine-tuned embedder"]
```

> **Watch out!** Model names, versions, regions and retirement dates change often. Always check the **Foundry model catalogue** and the **model retirement** page on Microsoft Learn before you commit, and **pin the version** of the deployment you use.

## 3. Dimensions: how many numbers do you keep?

### The hook

`text-embedding-3-large` gives you 3,072 numbers per chunk. What if you only kept the first 1,024? You'd expect garbage. You get something **surprisingly close to the full quality**, at a third of the storage. Why?

### The Matryoshka idea

The `text-embedding-3` models were trained so that the **most important information sits in the first dimensions**, like Russian Matryoshka dolls: the small doll inside is a complete doll, just less detailed. This training approach comes from research called **Matryoshka Representation Learning**.

So you can ask the API for fewer dimensions directly:

```python
# Shape only: check names against the SDK version you install.
r = client.embeddings.create(
    model="embed-large",          # your deployment name
    input=["The fan makes a loud rattling noise"],
    dimensions=1024,              # ask for a shorter vector
)
print(len(r.data[0].embedding))   # 1024
```

| Choice | Storage per vector (float32) | Typical use |
|---|---|---|
| 3,072 (full `-large`) | about 12 KB | Maximum quality, smaller collections |
| 1,536 | about 6 KB | Good balance; same size as `-small` |
| 1,024 | about 4 KB | Large collections, tight budgets |
| 256 | about 1 KB | First-pass search, followed by rescoring with longer vectors |

> **Try this yourself:** Build two small indexes of the AirPure manual, one with 3,072 dimensions and one with 1,024. Run 30 real questions against both and count how often the right chunk is in the top 5. Write the two numbers down. That's how you decide, not by gut feel.

> **Watch out!** Shortening only works well for models trained for it, like the `text-embedding-3` family. Chopping the end off an `ada-002` vector simply damages it. And **every vector in one index must have the same dimensions**: queries too.

### Normalisation

A **normalised** vector has a length of exactly 1. OpenAI-family embeddings come back normalised. If you shorten a vector yourself (rather than with the `dimensions` parameter), or use a model that doesn't normalise, **normalise it** before storing:

```python
import numpy as np

def normalise(v: list[float]) -> list[float]:
    a = np.asarray(v, dtype=np.float32)
    return (a / np.linalg.norm(a)).tolist()
```

Why it matters: with normalised vectors, the three similarity measures in the next section all agree on the ranking, and you can use the fastest one.

## 4. Similarity: three ways to say "close"

### The hook

"Close on the map" sounds obvious, until you realise there are three different rulers, and on unnormalised vectors they can disagree.

| Measure | What it measures | Range | "More similar" means | Best for |
|---|---|---|---|---|
| **Cosine similarity** | The **angle** between two vectors; ignores length | -1 to 1 | Higher | The safe default for text embeddings |
| **Dot product** | Angle **and** length combined | Any number | Higher | Normalised vectors (then it equals cosine, and it's faster); some recommendation models |
| **Euclidean (L2) distance** | Straight-line distance between the two points | 0 and up | **Lower** | Some image models; when the model's docs say so |
| **Hamming distance** | Number of differing bits | 0 and up | Lower | **Binary** (bit-packed) vectors |

### A tiny worked example

Take three two-dimensional vectors (real ones have thousands of dimensions, but the maths is the same):

- **A** = (1.0, 0.0): "the fan rattles"
- **B** = (0.8, 0.6): "noisy fan vibration" (normalised, length 1)
- **C** = (2.0, 1.5): the same direction as B, but 2.5 times longer

| Pair | Cosine | Dot product | Euclidean |
|---|---|---|---|
| A and B | 0.80 | 0.80 | 0.63 |
| A and C | 0.80 | 2.00 | 1.80 |

> **Aha!** B and C mean the **same thing** (same direction), and cosine agrees: 0.80 for both. But the dot product thinks C is much "more similar" just because it's longer, and Euclidean thinks it's much **farther** away. This is exactly the bug you get when you mix normalised and unnormalised vectors. **Normalise, and all three rulers agree.**

For normalised vectors there's a neat formula: `euclidean² = 2 − 2 × cosine`. In the example, 2 − 1.6 = 0.4, and √0.4 ≈ 0.63. Same ranking, different number.

### How to choose

> Use **cosine** unless your model's documentation says otherwise. If all vectors are normalised, **dot product** gives the same ranking and can be slightly faster. Set the metric in your vector store to **match** your model, and use the same metric everywhere.

In Azure AI Search, you set this on the vector algorithm (`cosine`, `dotProduct`, `euclidean`, or `hamming` for binary vectors). In PostgreSQL with pgvector, you choose it with the operator and index class. More in [Semantic search and vector stores](#azure-semantic-search).

## 5. Calling the embeddings API properly

### The hook

Embedding one sentence is a one-liner. Embedding **200,000 manual chunks** without hitting rate limits, wasting money or silently dropping half of them is engineering.

### One client, reused

Use the same keyless client you built in [Chapter 2](#azure-workbench):

```python
# src/core/clients.py  (shape only: check names against the SDK version you install)
from functools import lru_cache
from openai import OpenAI, AsyncOpenAI
from azure.identity import DefaultAzureCredential, get_bearer_token_provider

ENDPOINT = "https://fdy-airpure-copilot-dev.openai.azure.com/openai/v1/"

@lru_cache
def token_provider():
    return get_bearer_token_provider(DefaultAzureCredential(), "https://ai.azure.com/.default")

@lru_cache
def llm() -> OpenAI:
    return OpenAI(base_url=ENDPOINT, api_key=token_provider(), max_retries=5, timeout=30)

@lru_cache
def allm() -> AsyncOpenAI:
    return AsyncOpenAI(base_url=ENDPOINT, api_key=token_provider(), max_retries=5, timeout=30)
```

### The request and the response

The request is small:

| Field | Meaning |
|---|---|
| `model` | Your **deployment name** (not the model family name) |
| `input` | One string, or a **list** of strings (batching) |
| `dimensions` | Optional: shorten the vector (`text-embedding-3` models only) |
| `encoding_format` | `float` (default) or `base64` (smaller over the wire) |

The response gives you `data` (one item per input, each with `index` and `embedding`) and `usage.prompt_tokens`, the tokens you pay for. There are no output tokens for embeddings.

> **Watch out!** Results come back with an `index` field. Use it to match vectors to inputs, rather than assuming the order. It costs nothing and prevents the nastiest kind of bug: the **wrong vector on the wrong chunk**, which looks completely fine until search quality mysteriously drops.

### Limits you must respect

1. **Tokens per input.** Each input has a maximum length (for the `text-embedding-3` family, about 8K tokens: Learn lists 8,192 per request, and tiktoken-based tools use 8,191). Longer text must be chunked first. Count with `tiktoken`, not with characters.
2. **Inputs per request.** There's a maximum number of items per batch. Check the current limit for your model on Microsoft Learn.
3. **Tokens per minute (TPM) and requests per minute (RPM).** Your deployment has a quota. Go over it and you get **HTTP 429**.

### Batched embedding with token-aware batches

```python
# ingest/embedder.py  (shape only)
import tiktoken
from src.core.clients import llm

ENC = tiktoken.get_encoding("cl100k_base")     # the tokenizer used by text-embedding-3
MAX_TOKENS_PER_INPUT = 8000                     # stay under the model limit
MAX_TOKENS_PER_BATCH = 100_000                  # keep each request modest
MAX_ITEMS_PER_BATCH = 256                       # stay well under the per-request item limit

def batches(texts: list[str]):
    batch, tokens = [], 0
    for i, t in enumerate(texts):
        n = len(ENC.encode(t))
        if n > MAX_TOKENS_PER_INPUT:
            raise ValueError(f"input {i} has {n} tokens: chunk it first")
        if batch and (tokens + n > MAX_TOKENS_PER_BATCH or len(batch) >= MAX_ITEMS_PER_BATCH):
            yield batch
            batch, tokens = [], 0
        batch.append((i, t))
        tokens += n
    if batch:
        yield batch

def embed_all(texts: list[str], deployment: str = "embed-large", dims: int | None = 1024) -> list[list[float]]:
    out: list[list[float] | None] = [None] * len(texts)
    for batch in batches(texts):
        kwargs = {"dimensions": dims} if dims else {}
        r = llm().embeddings.create(model=deployment, input=[t for _, t in batch], **kwargs)
        for item in r.data:                       # match by index, never by position
            original_index = batch[item.index][0]
            out[original_index] = item.embedding
    missing = [i for i, v in enumerate(out) if v is None]
    if missing:
        raise RuntimeError(f"{len(missing)} inputs got no vector")   # log ids, never content
    return out  # type: ignore[return-value]
```

### Retries and rate limits

The `openai` client already retries 429 and 5xx responses with exponential back-off (that's what `max_retries=5` does) and respects the `Retry-After` header. Three extra habits:

- **Throttle yourself** in big ingestion jobs. Don't fire everything at once and let 429s sort it out.
- **Make ingestion resumable.** Store which chunk ids are done, so a crash at 80% doesn't mean starting again.
- **Use a separate deployment** (or a separate quota) for bulk ingestion, so a re-index on Tuesday doesn't slow down live customer questions.

### Async, for speed with manners

```python
# Shape only: concurrent batches with a limit, so you stay under your TPM quota.
import asyncio
from src.core.clients import allm

async def embed_batches_async(text_batches: list[list[str]], deployment="embed-large", concurrency=4):
    gate = asyncio.Semaphore(concurrency)

    async def one(batch: list[str]):
        async with gate:
            r = await allm().embeddings.create(model=deployment, input=batch, dimensions=1024)
            return [d.embedding for d in sorted(r.data, key=lambda d: d.index)]

    return await asyncio.gather(*(one(b) for b in text_batches))
```

### The same call in C#

```csharp
// Shape only: check names against the SDK version you install.
// dotnet add package OpenAI ; dotnet add package Azure.Identity
using Azure.Identity;
using OpenAI;
using OpenAI.Embeddings;
using System.ClientModel.Primitives;

var tokenPolicy = new BearerTokenPolicy(new DefaultAzureCredential(), "https://ai.azure.com/.default");

var embeddings = new EmbeddingClient(
    model: "embed-large",                                     // deployment name
    authenticationPolicy: tokenPolicy,
    options: new OpenAIClientOptions {
        Endpoint = new Uri("https://fdy-airpure-copilot-dev.openai.azure.com/openai/v1/")
    });

var result = await embeddings.GenerateEmbeddingsAsync(
    new[] { "The fan makes a loud rattling noise", "How do I change the filter?" },
    new EmbeddingGenerationOptions { Dimensions = 1024 });

foreach (var e in result.Value)
    Console.WriteLine($"{e.Index}: {e.ToFloats().Length} dims");
```

> **Real-world scenario (illustrative):** Imagine a team that embeds 300,000 product reviews over a weekend with a simple loop and no batching. Monday's bill is fine; Monday's **customers** aren't. The ingestion job used the same deployment as the live chatbot and pushed it into constant 429s all weekend. A separate ingestion deployment and a concurrency limit fix it. This is one of the most common first-month surprises.

## 6. What to embed: the decision that matters most

### The hook

Two teams use the same model and the same vector store. One gets great search, the other gets mush. The difference is almost always **what text they turned into vectors**.

| Strategy | What you embed | Best for | Watch out |
|---|---|---|---|
| **Plain chunk** | The chunk text only | Quick start | A chunk saying "It lasts 2 years" doesn't say **what** lasts 2 years |
| **Contextual chunk** | Title + heading path + chunk text, for example "AirPure 300 manual › Warranty › What is covered: The fan and motor are covered for 2 years…" | Almost every RAG system; the recommended default | Keep the extra header short so it doesn't drown the content |
| **Chunk + generated context** | A one-line, model-written summary of where the chunk sits in the document, plus the chunk | Long, dense documents where headings aren't enough | Costs a model call per chunk at ingestion; check the summaries |
| **Hypothetical questions** | Several questions this chunk answers, each embedded separately and pointing back to the chunk | FAQ-style help where users ask questions | Generated questions need a human spot-check |
| **Summaries** | A summary of a whole document or section | Finding the right **document** first, then searching inside it | Summaries lose details like part numbers |
| **Multi-vector** | Several vectors per item (title, body, questions, summary) | Rich items like products or long articles | More storage; you must merge results (hybrid queries do this for you) |

### Query side: HyDE

**HyDE** (Hypothetical Document Embeddings) flips the idea around. Instead of embedding the user's short question, you ask a small chat model to write a **fake answer**, then embed that. A fake answer *looks like* a real document, so it lands closer to the real documents on the map.

```text
Question:  "fan noise warranty?"
Fake answer (generated, never shown to the user):
  "The AirPure 300 warranty covers the fan and motor against defects such as
   rattling or grinding noises for a set period from delivery."
→ embed the fake answer, search with it, then answer from the REAL chunks found.
```

The same trick in time order:

```mermaid
sequenceDiagram
  participant App as Your code
  participant Small as Small chat model
  participant Emb as Embedding model
  participant S as Vector index
  App->>Small: write a short answer to "fan noise warranty?"
  Small-->>App: a fake answer, never shown to anyone
  App->>Emb: embed the fake answer
  Emb-->>App: vector
  App->>S: search with that vector
  S-->>App: the REAL chunks
  Note over App: answer only from the real chunks
```

> **Watch out!** HyDE adds a model call and some latency to every query, and the fake answer can drift if the question is ambiguous. Use it for short, vague queries, and measure. Never show the fake answer to anyone.

### Queries vs documents: asymmetric models

Some embedding models, like Cohere's, want to know whether you're embedding a **document** or a **search query**, and they produce slightly different vectors for each (an `input_type` setting such as "search_document" or "search_query"). This helps because a short question and a long paragraph that answers it are different kinds of text.

> **Aha!** OpenAI's `text-embedding-3` models are **symmetric**: one mode for everything. Cohere's are **asymmetric**. If you use an asymmetric model, get the mode right on **both** sides, or quality quietly drops.

### Multilingual text and code

- **Multilingual:** modern models put "the fan is rattling" and its Hindi or German translation close together on the same map. So a German customer can find an English manual chunk. Test it with real questions in each language you support.
- **Code:** general embedding models handle code reasonably for "find the function that does X". For serious code search, test a code-focused model from the catalogue.

## 7. Storage maths, compression and quantization

### The hook

Vectors look tiny. They are not. A million chunks at 3,072 float32 dimensions is roughly **12 GB of raw vectors**, before the search graph on top. Vector storage is often the biggest line on an AI search bill.

### The maths

```text
bytes = number_of_vectors × dimensions × bytes_per_number

1,000,000 × 3,072 × 4 bytes (float32) ≈ 12.3 GB
1,000,000 × 1,536 × 4 bytes (float32) ≈  6.1 GB
1,000,000 × 1,024 × 4 bytes (float32) ≈  4.1 GB
```

### Every way to shrink it

| Technique | How it works | Size vs float32 | Quality impact | Watch out |
|---|---|---|---|---|
| **Fewer dimensions** | Use `dimensions` (or truncate a Matryoshka-trained vector) | Proportional | Small, for models trained for it | Only for models designed to shorten |
| **float16 (half precision)** | Store each number in 2 bytes | 50% | Usually negligible | Check your store supports it |
| **Scalar quantization (int8)** | Map each number to a 1-byte integer | About 25% | Small; usually recovered by rescoring | Needs enough data to learn the value range |
| **Binary quantization** | Keep only the sign of each number: 1 bit | About 3% | Noticeable on its own; good with rescoring | Works best on large-dimension models |
| **Product quantization** | Compress groups of dimensions into codes | Large savings | Moderate | Used inside some DiskANN implementations |
| **Drop the original vectors** | Keep only the compressed copy for search | Saves the full-precision copy | No rescoring possible | Decide before you build the index |

### Oversampling and rescoring: getting the quality back

> **Aha!** Compressed vectors are like a **blurry photo** of the map. Search the blurry photo to find, say, the top 50 candidates quickly, then look at those 50 with the **sharp** originals to pick the true top 5. That's **oversampling** (fetch more than you need) plus **rescoring** (re-rank with full precision).

Here's that two-step search:

```mermaid
flowchart LR
  q["Query vector"] --> blur["Search the compressed vectors<br/>fast, a little blurry"]
  blur --> cand["Top 50 candidates<br/>oversampling"]
  cand --> sharp["Re-score those 50 with the<br/>full-precision originals"]
  sharp --> top["The true top 5"]
```

Azure AI Search supports **scalar and binary quantization** in its vector compression settings, with options for **oversampling and rescoring** using the original vectors, plus narrower field types for smaller storage. For models trained for shortening, it can also **truncate dimensions** as part of compression (check that your REST API version supports it). Setting it up is covered in [Semantic search and vector stores](#azure-semantic-search).

```python
# Shape only: Azure AI Search vector compression (check class names against your SDK version).
from azure.search.documents.indexes.models import (
    VectorSearch, HnswAlgorithmConfiguration, VectorSearchProfile,
    ScalarQuantizationCompression, BinaryQuantizationCompression,
)

vector_search = VectorSearch(
    algorithms=[HnswAlgorithmConfiguration(name="hnsw")],
    compressions=[
        ScalarQuantizationCompression(compression_name="int8"),
        BinaryQuantizationCompression(compression_name="binary"),
    ],
    profiles=[
        VectorSearchProfile(name="vec-int8", algorithm_configuration_name="hnsw",
                            compression_name="int8"),
    ],
)
```

### How to choose

> Under a million vectors and a comfortable budget? Store float32 and skip the complexity. Growing fast? Start with **fewer dimensions + scalar quantization with rescoring**. Huge collections? Try **binary quantization with oversampling** and measure recall before and after. Never compress without running your retrieval eval.

## 8. Caching and de-duplication

Embedding the same text twice is paying twice for the same coordinates.

- **Cache by content hash.** Store `sha256(model_version + dimensions + text) → vector`. If the hash exists, reuse the vector.
- **De-duplicate at ingestion.** The same paragraph often appears in five documents (legal footers, safety notices). Embed it once.
- **Skip unchanged chunks** when re-ingesting. Most nights, 99% of your manual hasn't changed.

```python
# Shape only: a tiny embedding cache. In production, use Redis, Cosmos DB or a table.
import hashlib, json

def cache_key(text: str, model: str, dims: int) -> str:
    return hashlib.sha256(f"{model}|{dims}|{text}".encode("utf-8")).hexdigest()

def embed_with_cache(texts: list[str], cache: dict, model="embed-large-v1", dims=1024):
    keys = [cache_key(t, model, dims) for t in texts]
    todo = [(k, t) for k, t in zip(keys, texts) if k not in cache]
    if todo:
        vectors = embed_all([t for _, t in todo], dims=dims)
        for (k, _), v in zip(todo, vectors):
            cache[k] = v
    return [cache[k] for k in keys]
```

> **Watch out!** The cache key **must** include the model version and dimensions. Otherwise, the day you change models, you'll mix vectors from two maps, and search quality will degrade with no error anywhere.

## 9. Changing models: re-embedding without downtime

### The hook

A better embedding model arrives. You want it. But every vector in your index was drawn on the **old** map. You can't mix maps, and you can't take search offline for a day. Here's the safe path.

```mermaid
flowchart TB
  A["1 · Create a new index<br/>airpure-kb-v2 with the new model"]
  B["2 · Backfill<br/>re-embed every chunk into v2"]
  C["3 · Dual-write<br/>new and changed chunks go to v1 and v2"]
  D["4 · Evaluate<br/>run the retrieval eval on both"]
  E{"v2 clearly better?"}
  F["5 · Switch reads to v2<br/>a config setting or index alias"]
  G["6 · Keep v1 for a rollback window<br/>then delete it"]
  H["Stay on v1<br/>write down why"]
  A --> B --> C --> D --> E
  E -- "yes" --> F --> G
  E -- "no" --> H
```

Rules that make it painless:

1. **Version everything:** the index name (`airpure-kb-v2`), the `embed_model` field on every chunk, the deployment name in settings.
2. **Queries must use the same model as the index they search.** Switch the query embedding and the index **together**, in one setting.
3. **Keep the old index for a while** so rollback is one config change.

> **Mini-challenge:** Write down, for your project, the exact setting that controls "which index and which embedding deployment do queries use?". If it's two separate settings that could drift apart, merge them into one.

## 10. Evaluating embeddings: trust your data, not the leaderboard

The **MTEB** (Massive Text Embedding Benchmark) leaderboard ranks embedding models across many public tasks. It's a useful **hint** about which models to try. It is **not** proof that a model will work on AirPure's manuals, written in AirPure's words, searched by AirPure's customers.

The test that matters is yours:

1. Collect **50 to 200 real questions** (from tickets and search logs).
2. For each, write down the **chunk id(s)** that answer it. Include some questions with **no** answer.
3. For each candidate setup (model, dimensions, compression, what-to-embed), measure **recall@k**: how often a right chunk appears in the top *k*.

```python
# eval/embed_eval.py  (shape only)
import numpy as np

def recall_at_k(questions, chunk_ids, chunk_vectors, embed_query, k=5) -> float:
    m = np.asarray(chunk_vectors, dtype=np.float32)          # normalised vectors
    hits = 0
    for q in questions:                                      # q = {"text": ..., "expected": {...ids}}
        qv = np.asarray(embed_query(q["text"]), dtype=np.float32)
        top = np.argsort(-(m @ qv))[:k]                      # dot product = cosine for normalised
        if q["expected"] & {chunk_ids[i] for i in top}:
            hits += 1
    return hits / len(questions)

# for setup in ["small-1536", "large-3072", "large-1024", "large-1024-int8"]:
#     print(setup, recall_at_k(...))
```

> **Real-world scenario (illustrative):** A team is sure it needs the biggest model at full size. Its eval shows `-large` at 1,024 dimensions finds the right chunk almost exactly as often as at 3,072. It keeps 1,024 and cuts vector storage by two thirds. The eval takes an afternoon. Your numbers will differ, which is exactly why you run it.

For full retrieval evaluation, including search modes and rerankers, see [Semantic search and vector stores](#azure-semantic-search) and [Chapter 3](#azure-rag-search).

## 11. Beyond RAG: everything else embeddings can do

### The hook

Back to Nandini and her 40,000 tickets. Here's how embeddings answer every one of her questions, plus a few she hadn't thought of.

| Use | The idea | AirPure example |
|---|---|---|
| **Clustering** | Group points that sit close together | "What are this month's top complaint themes?" |
| **Duplicate detection** | Very close neighbours are probably the same thing | "Is this ticket a repeat of one already open?" |
| **Classification with kNN** | Label a new item by the labels of its nearest labelled neighbours | Issue type without a chat model call |
| **Recommendations** | Suggest items near what the user liked | "Customers who asked about this also read…" |
| **Anomaly detection** | Items far from every cluster are unusual | A brand-new failure mode nobody has seen |
| **Semantic cache keys** | A new question very close to an old one can reuse the old answer | Save a model call for "how long is the warranty?" asked 500 ways |
| **Routing** | Compare a request to example requests for each route | Send billing questions to the billing flow |

### Clustering tickets into themes

```python
# Shape only: pip install scikit-learn numpy
import numpy as np
from sklearn.cluster import KMeans

vectors = np.asarray(embed_all(ticket_texts, dims=1024), dtype=np.float32)
k = 12                                             # try several values and look at the groups
labels = KMeans(n_clusters=k, n_init="auto", random_state=7).fit_predict(vectors)

for c in range(k):
    members = np.where(labels == c)[0]
    print(f"Cluster {c}: {len(members)} tickets")
    # Show a few ids to a person, or ask a chat model to NAME the cluster from 10 samples.
```

> **Aha!** Clustering finds the groups; it doesn't name them. A lovely pattern: take ten tickets from each cluster and ask a chat model "give this group a short name". Now Nandini's dashboard says "Rattling fan after delivery: 1,240 tickets", not "Cluster 7".

The whole find-then-name pattern, end to end:

```mermaid
flowchart LR
  tk["Old tickets"] --> emb["Embed<br/>1,024 dimensions"]
  emb --> km["KMeans<br/>try several values of k"]
  km --> grp["Clusters<br/>numbered, not named"]
  grp --> smp["10 sample tickets<br/>per cluster"]
  smp --> nm["A chat model<br/>names each group"]
  nm --> dash["Nandini's dashboard<br/>Rattling fan after delivery: 1,240 tickets"]
```

### Finding duplicate tickets

```python
# Shape only: flag likely duplicates for a person to confirm.
DUP_THRESHOLD = 0.92        # tune on labelled pairs from your own data

def likely_duplicates(new_vec, open_vecs, open_ids, top=3):
    sims = np.asarray(open_vecs) @ np.asarray(new_vec)       # normalised → cosine
    best = np.argsort(-sims)[:top]
    return [(open_ids[i], float(sims[i])) for i in best if sims[i] >= DUP_THRESHOLD]
```

> **Watch out!** "Very similar" isn't "the same". Two different customers with the same rattling fan write near-identical tickets, but they're **different orders**. Combine the embedding check with exact fields (customer id, order number) before merging anything, and let a person confirm.

Here's the duplicate check with that warning built in:

```mermaid
flowchart TB
  nt["New ticket"] --> emb["Embed it"]
  emb --> near["Compare with open tickets<br/>top 3 by cosine"]
  near --> thr{"Similarity at or above<br/>the threshold, 0.92 here?"}
  thr -->|"no"| newt["Treat it as a new ticket"]
  thr -->|"yes"| exact{"Same customer id<br/>and order number?"}
  exact -->|"no"| diff["Different orders,<br/>not duplicates"]
  exact -->|"yes"| person["A person confirms<br/>before anything is merged"]
```

### kNN classification

If you have a few thousand tickets already labelled with issue types, a new ticket's type can be predicted from its 10 nearest labelled neighbours: a majority vote. It's fast, cheap, explainable ("these 10 similar tickets were all *Damaged / defective*") and needs no chat model call. It's a great **first, cheap step** in a cascade, as described in [Chapter 4](#azure-agents).

### Semantic cache keys

Embed each incoming question. If it's within a tight threshold of a question answered recently, and the answer doesn't depend on the user's own data, reuse the answer. Azure API Management has a **semantic caching** policy for Azure OpenAI that does this for you, backed by Redis. More in [Chapter 6](#azure-production) and [Tokens and cost engineering](#azure-tokens-cost).

> **Watch out!** Never semantic-cache answers that depend on **who** is asking ("where is **my** order?"). Two customers asking the same words need different answers.

### Seeing the map: UMAP and t-SNE

You can't picture 1,024 dimensions, but tools like **UMAP** and **t-SNE** squash them down to 2D for a scatter plot. Colour each dot by issue type, and you'll *see* your support landscape: tight clusters, overlapping topics, lonely outliers.

```python
# Shape only: pip install umap-learn matplotlib
import umap, matplotlib.pyplot as plt

xy = umap.UMAP(n_neighbors=15, min_dist=0.1, metric="cosine", random_state=7).fit_transform(vectors)
plt.scatter(xy[:, 0], xy[:, 1], c=labels, s=4, cmap="tab20")
plt.title("AirPure tickets on the map of meaning")
plt.show()
```

> **Watch out!** 2D pictures distort distances. They're great for **exploring** and for a slide, but never make decisions from the picture alone. Use the real vectors for that.

## 12. Pitfalls hall of fame

| Pitfall | What happens | Fix |
|---|---|---|
| **Mixing models** | Vectors from two maps compared; results look random | One model per index; store `embed_model` on every vector |
| **Unnormalised vectors with dot product** | Long texts "win" just for being long | Normalise, or use cosine |
| **Negation** | "Fan is **not** rattling" lands next to "fan is rattling" | Keyword search and the chat model handle negation; don't rely on vectors alone |
| **Numbers, SKUs, order ids** | "A-55821" and "A-55812" look nearly identical to a vector | Hybrid search with keywords; exact lookups for ids |
| **Very short queries** | "warranty?" carries little meaning | Hybrid search, query rewriting, HyDE |
| **Huge chunks** | One vector averages ten topics into mush | Chunk by structure, keep chunks focused |
| **Wrong vector on wrong chunk** | Silent quality drop | Match by `index`; check counts after every batch |
| **Embedding private data carelessly** | Vectors can leak meaning; they're not anonymised | Treat vectors as sensitive as the text: same access control, same retention |
| **No eval** | "It feels better" | Recall@k on your own questions, every change |

> **Watch out!** People sometimes think embeddings are "just numbers", so they're safe to store anywhere. They aren't. Research has shown that text can be partly **reconstructed** from embeddings. Protect vectors exactly like the text they came from.

## The embedding pipeline at a glance

Here's how AirPure creates, caches and stores embeddings on Azure. Every box with an icon is a real Azure service, shown with Microsoft's official architecture icon. Click **Enlarge** to see it full screen.

```mermaid
flowchart TB
  SRC["Blob Storage<br/>manuals, policies, old tickets"] --> EV["Event Grid<br/>file added or changed"]
  EV --> JOB["Embedding job<br/>Container Apps"]
  JOB --> CACHE["Azure Managed Redis<br/>cache by content hash"]
  JOB --> EMB["Foundry Models<br/>embedding deployment"]
  JOB --> IMG["Azure AI Vision<br/>image embeddings, check status"]
  EMB --> IDX["Azure AI Search<br/>vector and keyword index"]
  IMG --> IDX
  EMB -.->|"or"| PG["PostgreSQL<br/>pgvector"]
  EMB -.->|"or"| COS["Cosmos DB<br/>vector search"]
  Q["Copilot query"] --> EMB
  Q --> IDX
```

## Where the AirPure Support Copilot stands now

- Manual and policy chunks are embedded as **contextual chunks** with `text-embedding-3-large` at **1,024 dimensions**, normalised, with the model version stored on every vector.
- Ingestion uses **token-aware batches**, a **separate deployment** and a **content-hash cache**, so nightly runs only embed what changed.
- A recall@k eval runs on every embedding change, and a **versioned index** makes model upgrades a config switch.
- Bonus: Nandini's dashboard now shows **named complaint clusters** and flags **likely duplicate tickets** for an agent to confirm.

Next, put those vectors to work in the best search setup for your data: [Semantic search and vector stores](#azure-semantic-search). Then explore every RAG design in [RAG patterns](#azure-rag-patterns).

## Mini-challenges

1. **Dimension duel.** Embed 200 AirPure manual chunks at 3,072, 1,024 and 256 dimensions. Measure recall@5 on 30 questions. Where does quality start to fall?
2. **Break it on purpose.** Store half your chunks with one model and half with another, then search. Describe the symptoms, so you'll recognise them in production.
3. **Negation test.** Search for "fan is not noisy" and look at what comes back. Then try hybrid search. What changed?
4. **Cluster and name.** Cluster 1,000 tickets into 10 groups and get a chat model to name each group from 10 samples. Would Nandini agree with the names?
5. **Cache maths.** If 30% of nightly chunks are unchanged duplicates, how many embedding tokens does a content-hash cache save per month? Use your own numbers.

### Check yourself

- Why must queries and documents use the same embedding model?
- When does dot product give the same ranking as cosine similarity?
- What is oversampling, and why does it rescue quantized search?
- Name three uses of embeddings that don't involve a chatbot.

## Sources

- Microsoft Learn: "How to generate embeddings with Azure OpenAI in Microsoft Foundry Models" and "Azure OpenAI in Microsoft Foundry Models: embeddings models" (model list, dimensions, input limits).
- Microsoft Learn: "Model deprecations and retirements" for Azure OpenAI (check before choosing a model version).
- Microsoft Learn: "Vector search in Azure AI Search", "Compress vectors using scalar or binary quantization" and "Configure vector compression and storage" (quantization, rescoring, oversampling, narrow types).
- Microsoft Learn: "Azure AI Vision multimodal embeddings" (image and text on one map).
- Microsoft Learn: Foundry model catalogue pages for Cohere Embed models.
- Azure Architecture Center: "Choose an Azure service for vector search".
- Kusupati et al., "Matryoshka Representation Learning" (2022).
- Gao et al., "Precise Zero-Shot Dense Retrieval without Relevance Labels" (HyDE, 2022).
- Muennighoff et al., "MTEB: Massive Text Embedding Benchmark" (2022).
- Morris et al., "Text Embeddings Reveal (Almost) As Much As Text" (2023): why vectors need the same protection as text.
- McInnes et al., "UMAP: Uniform Manifold Approximation and Projection" (2018).
