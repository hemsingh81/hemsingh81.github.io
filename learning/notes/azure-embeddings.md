---
title: Embeddings in depth
track: Azure AI Playbook
date: 2026-12-01
summary: All about embeddings on Azure. The models you can pick, the dimensions you keep, ways to compare vectors, batching, compression, re-embedding and the many jobs embeddings do beyond RAG.
---

One customer writes "buzzing". The next one writes "grinding", and a third one hears a helicopter. It's the same noise, but a computer that compares letters sees three different things. After this page, you can turn such texts into numbers that hold their meaning, and choose the right model for it. You can also change that model later without stopping the search.

## Learning objectives

After reading this page, you'll be able to:

- Explain what an embedding is and how vectors are compared
- Choose an embedding model and a number of dimensions
- Embed large amounts of text safely with batches and retries
- Reduce storage with smaller or compressed vectors
- Change models without downtime and test the result

## In short

An **embedding** turns text (or an image) into a list of numbers that holds its **meaning**. Similar meanings get similar numbers. You met the idea in [Chapter 1](#azure-how-ai-thinks) and used it for search in [Chapter 3](#azure-rag-search).

This page goes much deeper:

- which embedding model to choose, and how many dimensions to keep;
- how to compare vectors, and how to call the API for large amounts of text;
- what to embed, and how to make storage cheaper;
- how to change models safely;
- the many jobs embeddings do that have nothing to do with chatbots.

> **Related tracks:** [RAG and LLM Applications: Ch 6 · Embeddings and vector index internals](#rag-embeddings-indexes).

## Words you need

| Word | Simple meaning |
|---|---|
| Embedding | A list of numbers that stands for the meaning of a text or image |
| Vector | That list of numbers |
| Dimension | One number in the list |
| Embedding model | A model that turns text into vectors |
| Cosine similarity | How close two vectors point in the same direction |
| Normalised vector | A vector with length exactly 1 |
| Token | A small piece of text that the model counts |
| Batch | Many inputs sent in one request |
| TPM | Tokens per minute that you are allowed to send |
| Index | The store that makes vectors searchable |
| Quantization | Storing each number with fewer bits to save space |
| Recall@5 | How often a correct chunk is in the top 5 results |
| Re-embedding | Making all the vectors again with a new model |
| Threshold | The minimum score you accept |

## The hook: the 40,000 tickets nobody has read

It is the first Monday of the month, 8:15 a.m. An email from the operations director is at the top of Kavya's inbox: "Top five customer complaints, with numbers, by noon please." AirPure's support lead has a problem. The system has **40,000 old support tickets**. They contain the answers to questions she asks every week:

- "What are customers *actually* complaining about this month?"
- "Is this new ticket a duplicate of one we're already handling?"
- "Which tickets look like the rattling-fan problem from the March batch?"

Nobody can read 40,000 tickets. A keyword search for "rattle" does not find "buzzing", "grinding", "sounds like a helicopter" or "vibrates like crazy".

If every ticket has an embedding, all three questions become **a few lines of code**:

- Group the tickets that are close together on the map of meaning. These are your complaint themes.
- Find the nearest neighbour of a new ticket. This is its possible duplicate.
- Look for tickets near the "rattling fan" group. This finds the March batch.

> **Aha!** Embeddings are not only "the thing RAG needs". They work like a **universal adapter**. They turn untidy human language into numbers. Numbers can be sorted, grouped, compared, counted and drawn. RAG is only the most famous use.

## 1. What an embedding really is (one level deeper)

"So I ask it a question and it writes back?" asks Pankaj. "No," you say. "It never writes a word. You get a list of numbers, and that's all."

### Recap: the map of meaning

An embedding model reads a text and gives back a **vector**: a list of numbers like `[0.012, -0.044, 0.31, …]`. With `text-embedding-3-large`, the list has 3,072 numbers by default. Each text gets a position on a huge map. **Texts with similar meaning are close together**.

### Deeper: dimensions as "directions of meaning"

A paper map has two directions: north–south and east–west. An embedding map has **thousands** of directions. You can imagine that some directions mean things like "about hardware or about money", "angry or calm", or "question or statement".

> **Watch out!** That is only a picture, not a fact. In real models, one dimension does **not** match one human idea. Meaning is spread across many dimensions. Never write logic like "dimension 412 means anger". Treat the vector as one position, and compare only whole positions.

What *is* true:

- **Direction carries the meaning.** Two texts with the same meaning point in almost the same direction.
- **The model was trained for this.** Embedding models learn from a huge number of examples: "these two texts belong together, these two do not". So the positions reflect meaning.
- **Every model draws its own map.** A position from one model means nothing on another model's map. You will see this rule many times on this page.

> **Boundary check:** an embedding holds what a text is **about**, not the exact details of what it **says**. "Refund approved" and "refund refused" are close, because both are about refunds. Use vectors to find possible matches. Let exact fields, keywords or a chat model decide the details. For example, Geeta's "please replace it" and another customer's "please don't replace it" can be close neighbours.

### Two kinds of model output you should never confuse

| | Chat model (for example a GPT-5.x or GPT-6.x deployment) | Embedding model (for example `text-embedding-3-large`) |
|---|---|---|
| Input | Messages | Text (or image, for multimodal embedders) |
| Output | New text | A fixed-length list of numbers |
| Used for | Writing, reasoning, extracting | Searching, grouping, comparing |
| Cost driver | Input **and** output tokens | Input tokens only |
| Speed | Seconds | Milliseconds to a few hundred ms |

**Edge cases and exceptions:**

- **Same text, tiny differences.** If you embed one sentence twice, the last decimal places can differ. Never test for duplicates with exactly equal vectors. Compare similarity, or hash (fingerprint) the text.
- **Empty and junk input.** The API rejects an empty string. A chunk that is only a page footer gets a valid but useless vector. Remove both before you embed.
- **Same length, different maps.** `text-embedding-ada-002` and `text-embedding-3-small` both return 1,536 numbers by default. If you mix them in one index, you get no error. The results are just wrong, and nobody is told.

> **Mini-challenge:** AirPure's 2024 index was built with `ada-002`. A developer changes the query side to `text-embedding-3-small` "for better quality" and does not change the index. What happens on the first search?

<details><summary>Answer</summary>

There is no error. Both make vectors with 1,536 dimensions, so the index accepts the query. But the query is a position on a **different map**.

So the nearest neighbours are almost random. Quality becomes very bad, and the logs show nothing. Only a retrieval test or angry users will tell you. Embed the index again and change both sides together.

</details>

## 2. Every embedding model option on Azure

> **Aha!** Choosing an embedding model seems like a very big decision. But for most English business text, the common options are all **good enough**. The real gains come from **what** you embed and **how** you search. Pick a sensible default, measure on your own data, and change only if the numbers say so.

"Seven options," says Kavya. "Do I have to understand them all?"

"No. Read the last column, and cross out what doesn't fit us," you say. "For example, we don't search photos yet, so one row can wait. And nobody here wants to look after servers."

| Option | How you get it | Strengths | Watch out |
|---|---|---|---|
| **Azure OpenAI `text-embedding-3-small`** | Deploy in your Microsoft Foundry resource | Cheap, fast, 1,536 dimensions by default. You can make vectors shorter with `dimensions` | A little lower quality than `-large` on hard searches |
| **Azure OpenAI `text-embedding-3-large`** | Same | Strong quality, 3,072 dimensions by default, shortens well | Bigger vectors need more storage, unless you shorten or compress them |
| **Azure OpenAI `text-embedding-ada-002`** (legacy) | Same, on older deployments | A very large amount of old content uses it | Older generation, no `dimensions` parameter. Plan a move to the `text-embedding-3` family. As of December 2026, ada-002 and both `text-embedding-3` models all retire on 9 February 2028. Learn lists no newer Azure OpenAI embedding model yet. You cannot upgrade in place between embedding models: you must embed everything again |
| **Cohere Embed models** (for example `embed-v-4-0`, GA and sold by Azure; Embed v5 in preview) | Foundry model catalogue | Strong with many languages. Accepts text and images. Separate **query** and **document** modes. Output sizes from 256 to 1,536 dimensions on v4 | A different API. Cohere's own API offers int8 and binary output, but Learn does not confirm it for the Foundry-hosted models. `embed-v-4-0` retires 1 June 2027 and Embed v3 is deprecated (being phased out), so check the current catalogue |
| **Other catalogue models** (open-weight embedders) | Foundry model catalogue on managed compute | Full control, can run in your own network, can be fine-tuned | You run and pay for the servers, even when they are idle |
| **Azure AI Vision multimodal embeddings** | Azure AI Vision (a Foundry Tool) | Puts **images and text on the same map**, so you can search photos with words | A separate service and API. Check regions and status on Microsoft Learn |
| **Your own fine-tuned embedder** | Azure Machine Learning | Best for very special vocabulary | A real ML project: data, training, testing, hosting |

### How to choose, in one rule

> Start with **`text-embedding-3-small`** for a pilot, because it is cheap and fast. Move to **`text-embedding-3-large`** if your retrieval test shows it finds clearly more right answers. Use **Cohere** when you need strong support for many languages, or built-in query and document modes. Use **Azure AI Vision** when users search images. Think about an **open or fine-tuned** model only when you have a measured reason.

**The everyday analogy:** choosing an embedding model is like choosing one map publisher for a whole library. Any good publisher's maps will guide you. But you cannot mix pages from two map books and expect the grid numbers to match. And changing the publisher later means printing every page again.

The same rule as a decision diagram:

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

> **Watch out!** Model names, versions, regions and retirement dates change often. Before you commit, always check the **Foundry model catalogue** and the **model retirement** page on Microsoft Learn. Also **fix the version** of the deployment you use.

#### Worked example: planning AirPure's re-embed before 2028

Every Azure OpenAI embedding model on Learn retires on 9 February 2028. So AirPure will embed everything again at least once. Here is a rough plan, with illustrative numbers:

| Input | Value |
|---|---|
| Chunks (manuals, policies, old tickets) | 200,000 |
| Average tokens per contextual chunk | 350 |
| Total tokens to embed | 70 million |
| Ingestion deployment quota (illustrative) | 350,000 tokens per minute |
| Minimum time at full quota | 200 minutes, about 3.3 hours |

The time needed is simple to work out:

- 200,000 chunks × 350 tokens = 70 million tokens.
- 70 million ÷ 350,000 tokens per minute = 200 minutes.
- So the job takes about 3.3 hours.

That fits easily in one night. The real cost is the work around it: a second index while both exist, a full retrieval test, and time to go back if needed. Plan that work three months early, not in the last week.

> **Boundary check:** "good enough for English business text" is not the same as "good enough for your text". The best model may be different for short product codes, legal language or your users' languages. The "how to choose" rule also assumes a hosted model. If your data may not leave your own network or servers, only the open-weight row is left.

**Edge cases and exceptions:**

- **The model you want is not in your region.** A deployment in another region adds delay to every query. It may also break data-location rules. Check this before you design.
- **A two-mode model used as a one-mode model.** If you use Cohere without setting the document and query modes, quality drops and there is no error. Set the mode in two places: ingestion and query.
- **A model retires early.** `embed-v-4-0` retires on 1 June 2027, before the OpenAI models. A cheaper or better model with a shorter life can cost more in re-embedding than it saves.

## 3. Dimensions: how many numbers do you keep?

**Dimensions** are how many numbers each vector has. Fewer numbers save space, and this section shows how much quality you keep.

### The hook

`text-embedding-3-large` gives 3,072 numbers per chunk. What if you keep only the first 1,024? You would expect rubbish, as if you read only the first third of every ticket. In fact, you get quality **very close to the full vector**, with a third of the storage. Why?

### The Matryoshka idea

The `text-embedding-3` models were trained to put the **most important information in the first dimensions**. Think of Russian Matryoshka dolls. The small doll inside is a complete doll, only with less detail. This way of training comes from research called **Matryoshka Representation Learning**.

So you can ask the API for fewer dimensions:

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
| 3,072 (full `-large`) | about 12 KB | Best quality, smaller collections |
| 1,536 | about 6 KB | Good balance; same size as `-small` |
| 1,024 | about 4 KB | Large collections, small budgets |
| 256 | about 1 KB | A first quick search, then scoring again with longer vectors |

> **Try this yourself:** Build two small indexes of the AirPure manual, one with 3,072 dimensions and one with 1,024. Ask both 30 real questions. Count how often the right chunk is in the top 5. Write down the two numbers. Decide with these numbers, not with a feeling.

> **Watch out!** Shortening works well only for models trained for it, such as the `text-embedding-3` family. If you cut the end off an `ada-002` vector, you simply damage it. Also, **every vector in one index must have the same number of dimensions**, including query vectors.

#### Worked example: AirPure's storage choice

For the same 200,000 chunks, this counts only the float32 vectors, without the extra space the index needs:

| Dimensions | Calculation | Raw size |
|---|---|---|
| 3,072 | 200,000 x 3,072 x 4 bytes | about 2.46 GB |
| 1,024 | 200,000 x 1,024 x 4 bytes | about 0.82 GB |

AirPure's test showed recall@5 of 0.91 at 3,072 and 0.90 at 1,024 (illustrative). That means one more missed question in a hundred, for two thirds less storage. AirPure keeps 1,024, as "Where the Copilot stands now" says.

> **Boundary check:** shortening loses a little quality and saves a lot of space, but not at a steady rate. Quality is usually good down to a third of the full size. Below that, it drops faster. Use 256 dimensions only as a fast first search, then score again with longer vectors. Azure AI Search also limits the dimensions of a vector field (4,096 at the time of writing; check the current docs).

**Edge cases and exceptions:**

- **The `dimensions` parameter or cutting it yourself.** If you ask the API for 1,024 dimensions, you get a normalised vector. If you cut the first 1,024 numbers yourself, you do not. Normalise it afterwards.
- **A query of the wrong size.** If the index has 1,024-dimension vectors and a query has 3,072, Azure AI Search rejects it. That is the lucky case, because you see an error. The unlucky case is a different model with the same size.

> **Mini-challenge:** you cut stored 1,024-dimension vectors down to 256 for a fast first search. You forget to normalise them, and the index uses dot product. Which chunks move up unfairly?

<details><summary>Answer</summary>

Chunks whose first 256 numbers happen to be large. Cut vectors have different lengths, so the dot product rewards length, not meaning. Normalise after cutting, or use cosine.

</details>

### Normalisation

A **normalised** vector has a length of exactly 1. Embeddings from the OpenAI family come back normalised. Sometimes you shorten a vector yourself (not with the `dimensions` parameter), or use a model that does not normalise. Then **normalise it** before you store it:

```python
import numpy as np

def normalise(v: list[float]) -> list[float]:
    a = np.asarray(v, dtype=np.float32)
    return (a / np.linalg.norm(a)).tolist()
```

With normalised vectors, the three measures in the next section give the same order. So you can use the fastest one.

## 4. Similarity: three ways to say "close"

### The hook

"Close on the map" sounds simple. But there are three different ways to measure it. On vectors that are not normalised, they can disagree.

| Measure | What it measures | Range | "More similar" means | Best for |
|---|---|---|---|---|
| **Cosine similarity** | The **angle** between two vectors. Length does not matter | -1 to 1 | Higher | The safe default for text embeddings |
| **Dot product** | Angle **and** length together | Any number | Higher | Normalised vectors (then it equals cosine and is faster); some recommendation models |
| **Euclidean (L2) distance** | The straight-line distance between two points | 0 and up | **Lower** | Some image models; when the model's docs say so |
| **Hamming distance** | The number of different bits | 0 and up | Lower | **Binary** (bit-packed) vectors |

### A tiny worked example

Take three vectors with two dimensions. Real ones have thousands, but the maths is the same:

- **A** = (1.0, 0.0): "the fan rattles"
- **B** = (0.8, 0.6): "noisy fan vibration" (normalised, length 1)
- **C** = (2.0, 1.5): the same direction as B, but 2.5 times longer

| Pair | Cosine | Dot product | Euclidean |
|---|---|---|---|
| A and B | 0.80 | 0.80 | 0.63 |
| A and C | 0.80 | 2.00 | 1.80 |

The result in words:

- B and C mean the **same thing**, because they point the same way. Cosine gives 0.80 for both.
- The dot product says C is much "more similar", only because C is longer.
- Euclidean distance says C is much **farther** away.

> **Aha!** You get exactly this bug when you mix normalised and other vectors. **Normalise, and all three measures agree.**

For normalised vectors there is a simple formula: `euclidean² = 2 − 2 × cosine`. In the example:

- 2 − 1.6 = 0.4.
- √0.4 ≈ 0.63.
- So the order is the same, only the number is different.

**The everyday analogy:** two hikers leave the same car park. Cosine asks, "Are they walking in the same direction?" Euclidean asks, "How far apart are they now?" The dot product mixes direction with how far each one walked. If everyone walks exactly one kilometre (normalised vectors), all three questions give the same order.

### How to choose

> Use **cosine** unless your model's documents say something else. If all vectors are normalised, **dot product** gives the same order and can be a little faster. Set the measure in your vector store to **match** your model. Use the same measure everywhere.

> **Boundary check:** a similarity score puts things in order. It does not measure truth. A cosine of 0.80 means "closer than 0.75" on **this** model's map, and nothing more. Each model spreads its scores differently. So a threshold set for one model does not work for another.

**Edge cases and exceptions:**

- **A zero vector.** Cosine divides by the vector's length. A vector of only zeros gives a division by zero. A model should not produce it, but a bug or a bad default can. Reject it at ingestion.
- **Scores in a small range.** With some models, unrelated texts score well above zero, and related ones only a little higher. Judge by order, and by a threshold tested on labelled pairs. Never think "0.5 means half similar".

> **Mini-challenge:** the duplicate finder uses `DUP_THRESHOLD = 0.92`, set using `ada-002`. After the move to `text-embedding-3-large`, it suddenly marks almost nothing. Is it a bug?

<details><summary>Answer</summary>

It is not a code bug. The threshold is wrong for the new model. The new model spreads its scores differently, so 0.92 means something else on its map. Set the threshold again on the same labelled pairs of duplicates and non-duplicates. Store the threshold next to the model version, so they change together.

</details>

In Azure AI Search, you set this on the vector algorithm (`cosine`, `dotProduct`, `euclidean`, or `hamming` for binary vectors). In PostgreSQL with pgvector, you choose it with the operator and the index class. There is more in [Semantic search and vector stores](#azure-semantic-search).

## 5. Calling the embeddings API properly

One call is easy, but hundreds of thousands need care. This section covers limits, batches and retries.

### The hook

Embedding one sentence takes one line of code. Embedding **200,000 manual chunks** takes more care. You must avoid rate limits, wasted money and chunks that are lost without any message.

### One client, reused

**The everyday analogy:** sending a company's holiday cards by post. You do not give 200,000 envelopes one at a time. You also do not put them all on the counter at once. You pack them in bags of a size the counter accepts, at a speed the post office can handle. You tick off each bag when they accept it.

Use the same client without keys that you built in [Chapter 2](#azure-workbench):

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

"What do we pay for here?" asks Kavya. "Only for the text that we send in," you say. "Nothing is written, so there is no output to pay for." The request is small:

| Field | Meaning |
|---|---|
| `model` | Your **deployment name** (not the model family name) |
| `input` | One string, or a **list** of strings (batching) |
| `dimensions` | Optional: shorten the vector (`text-embedding-3` models only) |
| `encoding_format` | `float` (default) or `base64` (smaller over the wire) |

The response has two important parts:

- `data`: one item for each input, with `index` and `embedding`.
- `usage.prompt_tokens`: the tokens you pay for.

> **Watch out!** Each result has an `index` field. Use it to match vectors to inputs. Do not assume the order. For example, the vector of "fan rattles" could land on the ticket about a late parcel. The check costs nothing and prevents a very bad bug: the **wrong vector on the wrong chunk**. Everything looks fine until search quality drops for no clear reason.

### Limits you must respect

1. **Tokens per input.** Each input has a maximum length. For the `text-embedding-3` family it is about 8K tokens: Learn lists 8,192 per request, and tools based on tiktoken use 8,191. Cut longer text into chunks first. Count with `tiktoken` (a token counting tool), not by characters.
2. **Inputs per request.** One batch has a maximum number of items. Check the current limit for your model on Microsoft Learn.
3. **Tokens per minute (TPM) and requests per minute (RPM).** Your deployment has a limit, called a quota. If you go over it, you get **HTTP 429** ("too many requests").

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

The `openai` client already retries 429 and 5xx errors. It waits longer each time (exponential back-off) and obeys the `Retry-After` header. That is what `max_retries=5` does. Add three habits:

- **Slow yourself down** in big ingestion jobs. Do not send everything at once and let 429s handle it.
- **Make ingestion able to continue.** Save which chunk ids are done. Then a crash at 80% does not mean starting again.
- **Use a separate deployment** (or a separate quota) for large ingestion jobs. Then building the index again on Tuesday does not slow down live customer questions.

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

> **Real-world scenario (illustrative):** A team embeds 300,000 product reviews over a weekend with a simple loop and no batching. Monday's bill is fine, but Monday's **customers** are not happy. The ingestion job used the same deployment as the live chatbot. It caused constant 429 errors all weekend. A separate ingestion deployment and a limit on parallel calls fix this. This is one of the most common surprises in the first month.

#### Worked example: how many requests is 200,000 chunks?

This uses the batching code above and 350-token chunks (illustrative):

- One full batch is 256 items × 350 tokens = 89,600 tokens.
- That is under the 100,000-token limit, so the item limit decides the batch size.
- 200,000 / 256 = 782 requests, and the last one is only partly full.
- At 350,000 tokens per minute, about four requests fit in a minute.
- So the run takes about 200 minutes, however high you set the number of parallel calls.

Parallel calls help you **reach** the quota. They cannot take you over it.

> **Boundary check:** client retries handle short bursts of 429s. They do not help a job that always needs more than the quota. If your job needs more tokens per minute than the deployment has, retries only make the run longer and fill the logs. Use fewer parallel calls, raise the quota, or accept the longer run.

**Edge cases and exceptions:**

- **One bad input fails the whole batch.** One string that is too long or empty, in a batch of 256, fails all 256. Check inputs before you send. If you get a 400 error, split the batch to find the bad one.
- **A crash after the call, before the save.** You paid for vectors that you did not store. Save vectors and "done" marks together. Then a second run skips only chunks that are really stored.
- **Base64 encoding.** `encoding_format="base64"` makes the response smaller, but you must turn it back into float32. The `openai` Python client already does this by default. If you call HTTP directly, you must do it yourself (check the current SDK behaviour).

> **Mini-challenge:** to finish faster, a teammate raises `concurrency` (number of parallel calls) from 4 to 32 on the same deployment. What happens to the run time?

<details><summary>Answer</summary>

Almost nothing changes, or it gets worse. The quota limits tokens per minute. More parallel calls only give more 429s and retries. To go faster, add quota or a second ingestion deployment.

</details>

## 6. What to embed: the decision that matters most

### The hook

"It lasts 2 years," reads Pankaj from a search result. "What lasts 2 years? The filter? The fan? The guarantee?"

The model can't know it either, because nobody told it. Two teams can use the same model and the same vector store, and only one gets great search. The difference is almost always **which text they turned into vectors**.

| Strategy | What you embed | Best for | Watch out |
|---|---|---|---|
| **Plain chunk** | Only the chunk text | Quick start | A chunk that says "It lasts 2 years" does not say **what** lasts 2 years |
| **Contextual chunk** | Title + heading path + chunk text, for example "AirPure 300 manual › Warranty › What is covered: The fan and motor are covered for 2 years…" | Almost every RAG system; the recommended default | Keep the extra header short, so it does not hide the content |
| **Chunk + generated context** | A one-line summary, written by a model, of where the chunk is in the document, plus the chunk | Long, dense documents where headings are not enough | Costs one model call per chunk at ingestion; check the summaries |
| **Hypothetical questions** | Several questions that this chunk answers. Each is embedded on its own and points back to the chunk | FAQ-style help where users ask questions | A person should check some of the generated questions |
| **Summaries** | A summary of a whole document or section | Finding the right **document** first, then searching inside it | Summaries lose details such as part numbers |
| **Multi-vector** | Several vectors per item (title, body, questions, summary) | Rich items such as products or long articles | More storage. You must join the results (hybrid queries do this for you) |

**The everyday analogy:** a library index card. "Lasts 2 years" on an empty card is useless. "AirPure 300 manual, Warranty, What is covered" at the top tells you what the sentence is about. A contextual chunk is a card with its location written on it.

**Worked example (illustrative):** the question is "How long is the AirPure 300 warranty?".

- The plain chunk "It lasts 2 years from delivery" was 9th.
- Three chunks that name the AirPure 300 came higher.
- With the heading path added at the start, it was 1st.

The model and index settings were the same. Only the embedded **text** changed.

> **Boundary check:** extra context helps only while it is short. A heading path of about twelve words is cheap. If you add a 200-word document summary to every chunk, every vector starts to look like the summary. Then nearby chunks look the same.

### Query side: HyDE

**HyDE** (Hypothetical Document Embeddings) turns the idea around. You do not embed the user's short question. Instead, you ask a small chat model to write a **fake answer**, and you embed that.

"You invent an answer?" asks Pankaj. "And Geeta gets it?"

"She never sees it," you say. "It only *looks like* a page of our manual. So it lands close to the real page on the map. We take the real page and throw the fake one away."

```text
Question:  "fan noise warranty?"
Fake answer (generated, never shown to the user):
  "The AirPure 300 warranty covers the fan and motor
   against defects such as rattling or grinding noises
   for a set period from delivery."
-> embed the fake answer and search with it,
   then answer from the REAL chunks found.
```

The same method, step by step:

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

> **Watch out!** HyDE adds a model call and some delay to every query. If the question is unclear, the fake answer can go the wrong way. Use it for short, unclear questions, and measure the result. Never show the fake answer to anyone. The full pattern is in [RAG patterns: HyDE](#azure-rag-patterns/h-3-hyde-search-with-a-fake-answer).

### Queries vs documents: asymmetric models

Some embedding models, such as Cohere's, ask whether the text is a **document** or a **search query**. They make slightly different vectors for each. You set this with `input_type`, for example "search_document" or "search_query". This helps because a short question and a long paragraph that answers it are different kinds of text.

> **Aha!** OpenAI's `text-embedding-3` models are **symmetric**: they have one mode for everything. Cohere's are **asymmetric**: they have two modes. If you use a two-mode model, set the right mode on **both** sides. If not, quality drops and nobody is told.

### Multilingual text and code

- **Many languages:** modern models put "the fan is rattling" close to its Hindi or German translation on the same map. So a German customer can find a chunk of an English manual. Test this with real questions in each language you support.
- **Code:** general embedding models work fairly well for "find the function that does X". For serious code search, test a model made for code from the catalogue.

## 7. Storage maths, compression and quantization

### The hook

Vectors look very small. They are not. A million chunks at 3,072 float32 dimensions is about **12 GB of vectors**, before you add the search graph. Vector storage is often the biggest cost on an AI search bill.

### The maths

```text
bytes = number_of_vectors x dimensions x bytes_per_number

1,000,000 x 3,072 x 4 bytes (float32) = about 12.3 GB
1,000,000 x 1,536 x 4 bytes (float32) = about  6.1 GB
1,000,000 x 1,024 x 4 bytes (float32) = about  4.1 GB
```

### Every way to shrink it

"Take the smallest one," says Kavya. "3% sounds wonderful."

"Look at the quality column first," you say. "With 3%, you know only plus or minus for each number. It's like a map that shows only left or right."

| Technique | How it works | Size vs float32 | Quality impact | Watch out |
|---|---|---|---|---|
| **Fewer dimensions** | Use `dimensions` (or cut a Matryoshka-trained vector) | In proportion | Small, for models trained for it | Only for models designed to shorten |
| **float16 (half precision)** | Store each number in 2 bytes | 50% | Usually too small to notice | Check that your store supports it |
| **Scalar quantization (int8)** | Turn each number into a 1-byte whole number | About 25% | Small; rescoring usually gets it back | Needs enough data to learn the range of values |
| **Binary quantization** | Keep only the sign (plus or minus) of each number: 1 bit | About 3% | You notice it if used alone; good with rescoring | Works best on models with many dimensions |
| **Product quantization** | Compress groups of dimensions into short codes | Large savings | Medium | Used inside some DiskANN systems |
| **Drop the original vectors** | Keep only the compressed copy for search | Saves the full copy | You cannot rescore | Decide before you build the index |

### Oversampling and rescoring: getting the quality back

> **Aha!** Compressed vectors are like a **blurry photo** of the map. First search the blurry photo and quickly find, for example, the top 50 possible results. Then look at those 50 with the **sharp** originals to choose the true top 5. This is **oversampling** (get more than you need) plus **rescoring** (rank again with full precision).

Here is that two-step search:

```mermaid
flowchart LR
  q["Query vector"] --> blur["Search the compressed vectors<br/>fast, a little blurry"]
  blur --> cand["Top 50 candidates<br/>oversampling"]
  cand --> sharp["Re-score those 50 with the<br/>full-precision originals"]
  sharp --> top["The true top 5"]
```

Azure AI Search supports **scalar and binary quantization** in its vector compression settings. It has options for **oversampling and rescoring** with the original vectors, and smaller field types that use less storage. For models trained for shortening, it can also **cut dimensions** as part of compression (check that your REST API version supports it).

[Semantic search and vector stores](#azure-semantic-search) shows how to set it up. It also covers the graph settings in [HNSW knobs](#azure-semantic-search/h-hnsw-knobs-as-named-in-azure-ai-search).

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

"Do we need any of this?" asks Kavya. For AirPure today, the answer is no.

> Do you have under a million vectors and enough budget? Store float32 and keep it simple. Is your data growing fast? Start with **fewer dimensions + scalar quantization with rescoring**. Do you have a huge collection? Try **binary quantization with oversampling**, and measure recall before and after. Never compress without running your retrieval test.

#### Worked example: AirPure's 200,000 chunks at 1,024 dimensions

| Storage | Bytes per vector | Raw size |
|---|---|---|
| float32 | 4,096 | about 0.82 GB |
| int8 (scalar) | 1,024 | about 0.2 GB |
| Binary | 128 | about 26 MB |

At this size, AirPure does not need compression at all. The table matters when the 40,000 old tickets become 4 million.

> **Boundary check:** rescoring needs the original full vectors. So they are still stored somewhere, only not in the fast in-memory part of the index. The real saving is in memory, not always on disk. The search graph (HNSW links) also adds space on top of the vectors.

**Edge cases and exceptions:**

- **Few dimensions plus binary.** Binary quantization on short vectors (for example 256 dimensions) keeps very few bits per item. Recall can then become very bad. It works best on models with many dimensions.
- **Deleting the originals.** If you delete them, you can never rescore or compress in a new way. You would need to embed again. Decide before you build the index.

> **Mini-challenge:** binary quantization makes AirPure's vector memory about 30 times smaller, but recall@5 drops from 0.90 to 0.81. What do you try before you give up on it?

<details><summary>Answer</summary>

Try oversampling with rescoring. Get more results from the binary vectors and rank them again with the originals. Measure recall again with a few oversampling values. Each step up adds a little delay.

</details>

## 8. Caching and de-duplication

If you embed the same text twice, you pay twice for the same numbers.

> [!IMPORTANT]
> Put the model version and the number of dimensions in your cache key. Otherwise you can reuse vectors that no longer match.

Kavya looks at the nightly job. "Last night we changed one sentence about filters. Why did it work on the whole manual again?" It shouldn't. Three habits stop that:

- **Cache by content hash.** Store `sha256(model_version + dimensions + text) → vector`. If the hash is there, use the stored vector.
- **Remove duplicates at ingestion.** The same paragraph often appears in five documents (legal footers, safety notices). Embed it once.
- **Skip chunks that did not change** when you ingest again. On most nights, 99% of your manual has not changed.

```python
# Shape only: a tiny embedding cache. In production, use Redis, Cosmos DB or a table.
import hashlib, json

def cache_key(text: str, model: str, dims: int) -> str:
    return hashlib.sha256(f"{model}|{dims}|{text}".encode("utf-8")).hexdigest()

def embed_with_cache(texts: list[str], cache: dict, deployment="embed-large",
                     model="embed-large-v1", dims=1024):
    # model = the version label stored on every vector; it must describe the deployment used
    keys = [cache_key(t, model, dims) for t in texts]
    todo = {k: t for k, t in zip(keys, texts) if k not in cache}   # a dict: repeats embedded once
    if todo:
        vectors = embed_all(list(todo.values()), deployment=deployment, dims=dims)
        for k, v in zip(todo, vectors):
            cache[k] = v
    return [cache[k] for k in keys]
```

> **Watch out!** The cache key **must** include the model version and dimensions. If not, on the day you change models, you will mix vectors from two maps. Search quality will drop, with no error anywhere.

**Worked example (illustrative):** AirPure ingests all 200,000 chunks every night. On a normal night, about 1% change. With the content-hash cache, the job embeds about 2,000 chunks, not 200,000. It finishes in minutes, not hours. The other 198,000 chunks only need a quick cache lookup.

> **Boundary check:** the cache saves ingestion cost, not query cost, because customers rarely use exactly the same words. It is also only as correct as its key. If you change the chunking or the header format, every chunk's text changes. Then nothing is found in the cache, and the next run embeds everything.

## 9. Changing models: re-embedding without downtime

A new model makes new vectors that don't match the old ones. This section shows how to switch without stopping search.

> [!CAUTION]
> Never mix vectors from two different models in one index. The results will look random.

### The hook

A better embedding model arrives, and you want it. But every vector in your index was made on the **old** map. You cannot mix maps, and you cannot turn search off for a day. Here is the safe way.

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

Rules that make it easy:

1. **Put versions on everything:** the index name (`airpure-kb-v2`), the `embed_model` field on every chunk, and the deployment name in settings.
2. **Queries must use the same model as the index they search.** Change the query model and the index **together**, in one setting.
3. **Keep the old index for some time**, so going back is one config change.

> **Mini-challenge:** For your project, write down the exact setting that decides "which index and which embedding deployment do queries use?". If these are two settings that could become different, join them into one.

**The everyday analogy:** moving house without sleeping on the floor. You put furniture in the new house first. You keep the old keys until you are sure. Only then do you give them back.

> **Boundary check:** while you write to both, you pay for two indexes and two embedding calls for each changed chunk. Keep that time short. If the test says v2 is not clearly better, the cheapest choice is to stay with v1 and write down why.

## 10. Evaluating embeddings: trust your data, not the leaderboard

The **MTEB** (Massive Text Embedding Benchmark) leaderboard ranks embedding models on many public tasks. It is a useful **hint** about which models to try. It does **not** prove that a model will work on AirPure's manuals, with AirPure's words and AirPure's customers. For example, no public test knows that E07 is one of our error codes.

The test that matters is your own:

1. Collect **50 to 200 real questions** from tickets and search logs.
2. For each one, write down the **chunk id(s)** that answer it. Include some questions with **no** answer.
3. For each setup you want to compare (model, dimensions, compression, what to embed), measure **recall@k**: how often a right chunk is in the top *k*.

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

> **Real-world scenario (illustrative):** A team is sure it needs the biggest model at full size. Its test shows that `-large` at 1,024 dimensions finds the right chunk almost as often as at 3,072. It keeps 1,024 and saves two thirds of the vector storage. The test takes one afternoon. Your numbers will be different, and that is why you run it.

For the full retrieval test, with search modes and rerankers, see [Semantic search and vector stores](#azure-semantic-search) and [Chapter 3](#azure-rag-search).

> **Boundary check:** with 30 questions, one question changes recall@5 by more than 3 points. So 0.90 against 0.87 may be only chance. Use at least 100 questions before you choose between close options. Use the same set every time.

> **Mini-challenge:** the engineer who wrote the chunks also wrote your test questions. Recall@5 is 0.98. Should you celebrate?

<details><summary>Answer</summary>

Not yet. The writer's questions use the same words as the chunks, so they are easy to match. Real customers write "sounds like a helicopter", not "abnormal fan noise". Build the set again from real tickets and search logs, then compare.

</details>

## 11. Beyond RAG: everything else embeddings can do

### The hook

Back to Kavya and her 40,000 tickets. Here is how embeddings answer all her questions, and some she did not think of.

| Use | The idea | AirPure example |
|---|---|---|
| **Clustering** | Group points that are close together | "What are this month's top complaint themes?" |
| **Duplicate detection** | Very close neighbours are probably the same thing | "Is this ticket a repeat of an open one?" |
| **Classification with kNN** | Label a new item using the labels of its nearest labelled neighbours | Find the issue type without a chat model call |
| **Recommendations** | Suggest items close to what the user liked | "Customers who asked about this also read…" |
| **Anomaly detection** | Items far from every group are unusual | A completely new kind of fault |
| **Semantic cache keys** | A new question very close to an old one can reuse the old answer | Save a model call for "how long is the warranty?" asked in 500 ways |
| **Routing** | Compare a request with example requests for each path | Send billing questions to the billing flow |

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

> **Aha!** Clustering finds the groups, but it does not name them. A nice method is this: take ten tickets from each group and ask a chat model to "give this group a short name". Now Kavya's dashboard says "Rattling fan after delivery: 1,240 tickets", not "Cluster 7".

The whole find-then-name method, from start to end:

```mermaid
flowchart LR
  tk["Old tickets"] --> emb["Embed<br/>1,024 dimensions"]
  emb --> km["KMeans<br/>try several values of k"]
  km --> grp["Clusters<br/>numbered, not named"]
  grp --> smp["10 sample tickets<br/>per cluster"]
  smp --> nm["A chat model<br/>names each group"]
  nm --> dash["Kavya's dashboard<br/>Rattling fan after delivery: 1,240 tickets"]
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

> **Watch out!** "Very similar" is not "the same". Two customers with the same rattling fan write almost the same tickets, but they have **different orders**. Before you merge anything, also check exact fields (customer id, order number), and let a person confirm.

> **Boundary check:** clustering always gives groups, even from random data. KMeans makes exactly *k* groups, whether *k* real groups exist or not. Groups are a starting point for a person to read, not results to send to Kavya's director.

Here is the duplicate check with that warning built in:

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

Say you have a few thousand tickets with issue types already labelled. To guess a new ticket's type, look at its 10 nearest labelled neighbours and take the majority vote. It is fast, cheap and easy to explain ("these 10 similar tickets were all *Damaged / defective*").

It needs no chat model call. It is a great **first, cheap step** before more costly steps, as [Chapter 4](#azure-agents) describes.

### Semantic cache keys

Embed each new question. It may be very close to a question answered recently, within a strict threshold. If so, and the answer does not depend on the user's own data, use the old answer again.

Azure API Management has a **semantic caching** policy for Azure OpenAI that does this for you, using Redis. There is more in [Chapter 6](#azure-production) and [Tokens and cost engineering](#azure-tokens-cost).

> **Watch out!** Never use a semantic cache for answers that depend on **who** is asking ("where is **my** order?"). Two customers who use the same words need different answers.

### Seeing the map: UMAP and t-SNE

You cannot picture 1,024 dimensions. Tools such as **UMAP** and **t-SNE** press them down to 2D for a dot chart. Colour each dot by issue type. Then you can *see* your support problems: tight groups, topics that overlap and single dots far away.

```python
# Shape only: pip install umap-learn matplotlib
import umap, matplotlib.pyplot as plt

xy = umap.UMAP(n_neighbors=15, min_dist=0.1, metric="cosine", random_state=7).fit_transform(vectors)
plt.scatter(xy[:, 0], xy[:, 1], c=labels, s=4, cmap="tab20")
plt.title("AirPure tickets on the map of meaning")
plt.show()
```

> **Watch out!** 2D pictures change the distances. They are great for **exploring** and for a slide. Never make decisions from the picture alone. Use the real vectors for that.

## 12. Pitfalls hall of fame

Most of these give no error message. For example, two maps in one index look healthy on every dashboard, and only the customers notice.

| Pitfall | What happens | Fix |
|---|---|---|
| **Mixing models** | Vectors from two maps are compared; results look random | One model per index; store `embed_model` on every vector |
| **Unnormalised vectors with dot product** | Long texts "win" only because they are long | Normalise, or use cosine |
| **Negation** (the word "not") | "Fan is **not** rattling" is close to "fan is rattling" | Keyword search and the chat model handle "not"; do not rely on vectors alone |
| **Numbers, SKUs (product codes), order ids** | "A-55821" and "A-55812" look almost the same to a vector | Hybrid search with keywords; exact lookups for ids |
| **Very short queries** | "warranty?" has little meaning | Hybrid search, rewriting the query, HyDE |
| **Huge chunks** | One vector mixes ten topics and matches none well | Cut by structure, keep chunks about one thing |
| **Wrong vector on wrong chunk** | Quality drops and nobody is told | Match by `index`; check counts after every batch |
| **Embedding private data carelessly** | Vectors can leak meaning; they are not anonymous | Treat vectors as sensitive as the text: same access control, same keeping period |
| **No test** | "It feels better" | Recall@k on your own questions, after every change |

> **Watch out!** Some people think embeddings are "just numbers", so they can be stored anywhere. This is wrong. Research shows that text can be partly **rebuilt** from embeddings. Protect vectors exactly like the text they came from.

## The embedding pipeline at a glance

Look for the cache between the job and the model. A text that didn't change stops there, and costs almost nothing. Every box with an icon is a real Azure service, with Microsoft's official architecture icon. Click **Enlarge** to see it full screen.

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

It's the first Monday of the next month, and the director's email is there again. "Top five complaints?" says Kavya. "I'll have them before my coffee is cold." This is what stands behind it:

- Manual and policy chunks are embedded as **contextual chunks** with `text-embedding-3-large` at **1,024 dimensions**. They are normalised, and every vector stores the model version.
- Ingestion uses **token-aware batches** (batches sized by token count), a **separate deployment** and a **content-hash cache**. So nightly runs embed only what changed.
- A recall@k test runs on every embedding change. A **versioned index** means a model upgrade is one config change.
- Extra: Kavya's dashboard now shows **named complaint groups**. It also marks **likely duplicate tickets** for an agent to confirm.

Next, use these vectors in the best search setup for your data: [Semantic search and vector stores](#azure-semantic-search). Then explore every RAG design in [RAG patterns](#azure-rag-patterns).

## Mini-challenges

1. **Dimension contest.** Embed 200 AirPure manual chunks at 3,072, 1,024 and 256 dimensions. Measure recall@5 on 30 questions. Where does quality start to drop?
2. **Break it on purpose.** Store half your chunks with one model and half with another, then search. Describe what you see, so you can recognise it in production.
3. **Negation test.** Search for "fan is not noisy" and look at the results. Then try hybrid search. What changed?
4. **Cluster and name.** Put 1,000 tickets into 10 groups. Ask a chat model to name each group from 10 samples. Would Kavya agree with the names?
5. **Cache maths.** Say 30% of nightly chunks are unchanged duplicates. How many embedding tokens does a content-hash cache save each month? Use your own numbers.

### Check yourself

1. Why must queries and documents use the same embedding model?

<details><summary>Answer</summary>

Each model draws its own map. A query from one model and documents from another are on different maps. So "nearest" means nothing, and no error tells you.

</details>

2. When does dot product give the same ranking as cosine similarity?

<details><summary>Answer</summary>

When every vector is normalised to length 1. Then the dot product equals the cosine, and it is a little cheaper to calculate.

</details>

3. What is oversampling, and why does it rescue quantized search?

<details><summary>Answer</summary>

Oversampling means getting more results than you need from the compressed vectors, for example 50 for a top 5. Then you score them again with the full original vectors. The rough search finds the right area. The exact scoring picks the true winners.

</details>

4. Name three uses of embeddings that don't involve a chatbot.

<details><summary>Answer</summary>

Any three of these: grouping complaint themes, finding duplicates, kNN classification, recommendations, finding unusual items, semantic cache keys and routing.

</details>

5. AirPure must re-embed 200,000 chunks before February 2028. Which two settings must change together, and how do you roll back?

<details><summary>Answer</summary>

The query embedding deployment and the index it searches, best as one setting. To roll back, point that setting at the old index. Keep that index for a while for this reason.

</details>

## Summary

- An embedding turns text into a list of numbers that holds its meaning.
- Use the same model for your documents and your questions.
- Start with a sensible default and change only when your own tests say so.
- Batch, retry and cache when you embed a lot of text.
- Fewer dimensions and compression save space, so measure the quality too.
- Re-embed into a new index when you change models.

## Next steps

- [Semantic search and vector stores](#azure-semantic-search)
- [Chapter 3 · Giving AI your data — RAG and Azure AI Search](#azure-rag-search)
- [Tokens and cost engineering](#azure-tokens-cost)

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
