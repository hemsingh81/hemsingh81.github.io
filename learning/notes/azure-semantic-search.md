---
title: Semantic search and vector stores
track: Azure AI Playbook
date: 2026-12-01
summary: Every way to search on Azure, from keyword and vector to hybrid, reranking and scoring profiles. Also an honest comparison of the vector stores on Azure (AI Search, Cosmos DB, DocumentDB, PostgreSQL, Azure SQL and Redis) and how to choose.
---

The search box in the help centre knows every word of every article. A customer describes a noise in good, clear words, and the box finds nothing. After this page, you can build a search that finds exact codes and free descriptions. You can also choose a home for your vectors on Azure, and measure whether people find what they need.

## Learning objectives

After reading this page, you'll be able to:

- Compare keyword, vector and hybrid search
- Use reranking, boosts and query rewriting
- Choose a vector store on Azure
- Run search safely and size it for your load
- Measure whether search finds the right results

## In short

**Semantic search** means finding things by **meaning**, not only by matching words. Several Azure services can do it. Each one has many settings: keyword or vector, which algorithm, how to filter, whether to rerank.

This page covers **every search option**, with a clear rule for when to use each. Then it compares **every vector store on Azure**, so you can choose the right place for your vectors. [Chapter 3](#azure-rag-search) showed one good setup for RAG. This page shows all the tools.

> **Related tracks:** [RAG and LLM Applications: Ch 7 · Hybrid search, query transformation and reranking](#rag-hybrid-rerank); [RAG and LLM Applications: Ch 6 · Embeddings and vector index internals](#rag-embeddings-indexes).

## Words you need

| Word | Simple meaning |
|---|---|
| Keyword search | Search by the exact words |
| Vector search | Search by meaning, using embeddings |
| Hybrid search | Keyword and vector search together |
| BM25 | The formula that scores keyword matches |
| Analyzer | Rules that split text into searchable words |
| Filter | A yes or no rule that removes results |
| Reranker | A model that reads the top results again and sorts them |
| Boost | An extra push to some results, such as newer ones |
| ANN | Finding almost certainly the nearest vectors, but fast |
| Recall | The share of correct results that search found |
| HNSW | A popular fast method for vector search |
| Index | The store that makes data searchable |
| Partition | A separate part of a database, often one per customer |
| Latency | How long one request takes |

## The hook: the search box that made customers angrier

Monday, 9:05, one week after launch. Kavya opens the search dashboard of the new help centre and expects a quiet week. Instead, the "did this help?" column is full of thumbs-down.

Pankaj has sent three complaints with the subject "Is the search box broken?" It is not broken. It does exactly what it was built to do:

1. A customer types **"E07"**, the error code on their screen, and gets articles about "error-free operation".
2. A customer types **"my purifier sounds like a coffee grinder"** and gets nothing.
3. A customer types **"filter"** and gets 400 results. A 2023 article about an old model that is no longer sold is at the top.

The three complaints are three different failures:

- The first is a **vector search** failure: search by meaning is bad at exact codes.
- The second is a **keyword search** failure: no article uses the words "coffee grinder".
- The third is a **ranking** failure: too many matches, and no idea of date or product.

> **Aha!** There is no single "best search". Keyword search is a **sharpshooter**: perfect for exact words, useless for other wording. Vector search is a **sniffer dog**: it follows meaning, but cannot read a serial number. Great search uses **both**. Then it adds a **judge** (a reranker) and **house rules** (filters and boosts). This page is about building that team.

## The search toolbox at a glance

"Do we need all of these boxes?" asks Kavya. "Only one search method is a must," you say. "The rest we add when a complaint shows that we need it."

```mermaid
flowchart TB
  Q["User query"]
  RW["Optional · query rewriting<br/>spelling, synonyms, expansions"]
  KW["Keyword search<br/>BM25 over analysed text"]
  VEC["Vector search<br/>nearest neighbours: HNSW, KNN or DiskANN"]
  F["Filters<br/>product, status, access groups"]
  FUSE["Fusion<br/>Reciprocal Rank Fusion"]
  RR["Reranking<br/>semantic ranker or a rerank model"]
  BOOST["Boosts<br/>freshness, popularity, product"]
  OUT["Results<br/>with highlights, captions, answers"]
  Q --> RW
  RW --> KW
  RW --> VEC
  F --> KW
  F --> VEC
  KW --> FUSE
  VEC --> FUSE
  FUSE --> RR --> BOOST --> OUT
```

**In plain English:** a search request is a small production line. Each station finds results, removes some, or puts the rest in a new order. You choose which stations you need.

> **Boundary check:** every box you add costs time, money or both. Each box can only use what the earlier boxes passed to it. A reranker cannot move up a document that keyword and vector search never found.

## 1. Keyword search (full-text)

**Keyword search** matches the exact words. It is very good for codes and names.

### The hook

Keyword search is decades old. It still wins every time the user knows the exact word. Error codes, order numbers, model names, part numbers, legal phrases: the sharpshooter never misses these.

### How it works: BM25 in plain words

Azure AI Search scores keyword matches with **BM25**. This formula rewards three things:

1. **The word is in the document.** More times is better, but each extra time counts less. Ten mentions are not ten times better than one.
2. **The word is rare in all documents.** Matching "E07" tells much more than matching "the".
3. **The document is not long and full of extra text.** A short article that says "rattling" twice beats a 50-page manual that says it twice.

**A real-life worked example.** Say the help centre has 20,000 articles (illustrative). "E07" is in 3 of them, and "filter" is in 6,000. A match on "E07" counts much more. So "E07 filter" puts the three error-code articles first, even if a buying guide says "filter" ten times.

But a sharpshooter sees the target. BM25 sees only **terms** (words after processing), and the analyzer decides what the terms are.

**Edge cases and exceptions:**

- **Codes with hyphens are split.** A general analyzer can turn "HEPA-13" into "hepa" and "13". These then also match "HEPA-14" and "13 minutes". Keep codes in a field with the `keyword` analyzer, as Section 7 does.
- **Stop words (very common words) disappear.** A search for "A-55821" may lose the "a" and match only "55821". Usually this is harmless. Check with the Analyze API.
- **Changing the analyzer of an existing field** needs a rebuild, because the old analyzer made the stored terms.

> **Mini-challenge:** a customer searches "rattles" and finds the "Rattling or grinding noise" article. Another searches "rattly" and gets nothing. Why? What is the cheapest fix?

<details><summary>Answer</summary>

The English analyzer reduces "rattles" and "rattling" to the same base word. It does not know the form "rattly". Add it to the synonym map (list of words with the same meaning) with "rattling". Hybrid search would also find it through the vector half.

</details>

### The knobs

| Knob | What it does | AirPure example | Watch out |
|---|---|---|---|
| **Analyzers** | Break text into searchable terms: lower case, remove plurals, handle language rules | `en.microsoft` turns "rattling" and "rattles" into the same base word | Choose per field and language. Changing it needs a rebuild |
| **Custom analyzers** | Your own rules, for example keep "HEPA-13" as one word | Part numbers stay whole | Test with the Analyze API before indexing |
| **Synonym maps** | Treat words as equal at query time | "noisy, loud, rattling" ; "purifier, air cleaner" | Keep the list short and reviewed. Synonyms can widen results too much |
| **Fuzzy search** | Match close spellings | "purifer\~" finds "purifier" | Needs the full Lucene query syntax; slower |
| **Phrase and proximity** | Words together, or near each other | `"filter light"` | Phrases miss text with other wording |
| **Wildcards and prefixes** | Match part of a word | `A-558*` | Can be slow on big indexes |
| **Field weights** | Some fields count more | A title match beats a body match | Set in a scoring profile |
| **Filters** | Hard yes or no rules, not scoring | `product eq 'AirPure 300'` | Field must be marked **filterable** |
| **Facets** | Counts per category for the side panel | "Manuals (12), FAQs (30)" | Field must be **facetable** |
| **Suggesters** | Autocomplete as you type | "air p…" → "AirPure 300" | Define them at index creation |

```python
# Shape only: check names against the SDK version you install.
from azure.identity import DefaultAzureCredential
from azure.search.documents import SearchClient

search = SearchClient("https://srch-airpure-copilot-dev.search.windows.net",
                      "airpure-help-v1", DefaultAzureCredential())

results = search.search(
    search_text="E07 error",
    search_fields=["title", "content"],
    filter="product eq 'AirPure 300' and status eq 'published'",
    facets=["doc_type"],
    highlight_fields="content",
    top=10,
)
for r in results:
    print(r["title"], r["@search.score"], r.get("@search.highlights"))
```

> **Try this yourself:** Run `search.analyze_text` (the Analyze API) on "Rattling HEPA-13 filters" with two different analyzers. Look at the words each one makes. You will quickly understand "my search cannot find HEPA-13" bugs.

## 2. Vector search

**Vector search** matches by meaning. For example, "it hums all night" and "constant noise" share no word, and still belong together.

### The hook

This is the sniffer dog. It turns the query into an embedding (a list of numbers for its meaning). Then it finds the documents whose embeddings are nearest on the map of meaning.

"Sounds like a coffee grinder" finds "rattling or grinding noise", although they share no important word. For more about embeddings, see [Embeddings in depth](#azure-embeddings).

**In plain English:** every article and every query becomes a point on a map. Search returns the articles whose points are closest to the query's point. They do not need the same words.

### Exact vs approximate: the big trade-off

To find the nearest neighbours **exactly**, you must compare the query with **every** vector. That is fine for 10,000 vectors and very slow for 100 million. So vector stores use **approximate nearest neighbour (ANN)** methods. They find *almost certainly* the nearest neighbours, much faster.

| Algorithm | How it works (analogy) | Best for | Watch out |
|---|---|---|---|
| **Exhaustive KNN (flat)** | Visit every house on the map and measure the distance | Small collections, checking the correct answer, filters that leave very little | Slow and costly as data grows |
| **HNSW** | A **road network** with levels: motorways first, then small streets down to the right house | Most workloads; very fast queries in memory | Uses a lot of memory; building takes time |
| **IVF** | Divide the map into **districts** and search only the nearest ones | Large collections in some stores | You must tune how many districts to visit |
| **DiskANN** | A clever graph that mostly stays **on disk**, with compressed vectors in memory | Very large collections with lower memory cost | Which services have it, and its status, differ; check the docs |

Here is the road network behind HNSW, layer by layer. The `m` and `efSearch` settings below control this graph:

```mermaid
flowchart TB
  entry["Query enters at the top"] --> l2["Top layer<br/>few nodes, long links: the motorway"]
  l2 -->|"hop towards the query, then drop down"| l1["Middle layer<br/>more nodes, shorter links"]
  l1 -->|"hop closer, then drop down"| l0["Bottom layer<br/>every vector: the local streets"]
  l0 --> nn["Nearest neighbours<br/>almost certainly the true ones"]
```

> **Aha!** **Recall** is what you pay for speed. Say the exact top 10 has ten documents and your ANN search returns nine of them. Then its recall is 90%. Every ANN setting moves between **"faster"** and **"finds more of the true neighbours"**.

> **Boundary check:** when ANN misses a result, **nobody is told**. Nothing in the response says "I skipped the best match". At 10,000 chunks, exact search is often fast enough. ANN is worth it at hundreds of thousands and more. Measure before you choose.

### HNSW knobs (as named in Azure AI Search)

"So many knobs," says a second developer. "Which one do I turn first?"

"None," you say. "First we count how many right results we miss today. Perhaps it's zero."

| Parameter | Meaning | Turn it up for | Cost |
|---|---|---|---|
| `m` | Links per node in the graph | Better recall | More memory, slower builds |
| `efConstruction` | How hard the builder searches when adding a node | A better graph | Slower indexing |
| `efSearch` | How many candidates a query keeps in mind | Better recall at query time | Slower queries |
| `metric` | `cosine`, `dotProduct`, `euclidean` (or `hamming` for binary) | Match your embedding model | Wrong metric = wrong results |

Azure AI Search has sensible defaults for these. Remember that a few settings need an index rebuild.

> **Try this yourself:** Run 50 queries with `exhaustive=True` (exact KNN), and again with HNSW. Compare the top 10 for each query. The share that matches is your real recall. If it is above 95%, keep the defaults and work on something else.

> **Mini-challenge:** recall compared with exact KNN is 88%. A colleague wants to double `m`. Which setting do you try first, and why?

<details><summary>Answer</summary>

Try `efSearch` first. It is used at query time, so it is cheap to try and easy to undo. `m` changes the graph itself, uses more memory and needs a rebuild. Raise `efSearch` and measure recall and speed again. Only then think about rebuilding.

</details>

### Vector search with filters: pre vs post

Filters and ANN do not work together easily. Think of 1 million vectors, where only 2,000 belong to the "AirPure 300".

"I asked for 10 articles and got 2," says Pankaj. "Are there only 2?"

"No, there are plenty," you say. "The search took the best 10 of all products first. Then it threw 8 of them away." That is the second row:

| Mode | What happens | Risk |
|---|---|---|
| **Pre-filter** (Azure AI Search default) | Apply the filter first, then search what is left | A little slower, but you get all your *k* results |
| **Post-filter** | Search first, then remove results that fail the filter | You ask for 10. Most of the top 10 are other products. You get 2 |

Here are the same 1 million vectors in both ways, asking for 10 results:

```mermaid
flowchart TB
  subgraph pre["Pre-filter · the Azure AI Search default"]
    a1["1 million vectors"] --> a2["Filter first<br/>2,000 AirPure 300 vectors left"]
    a2 --> a3["Nearest-neighbour search<br/>among those 2,000"]
    a3 --> a4["Your full 10 results"]
  end
  subgraph post["Post-filter"]
    b1["1 million vectors"] --> b2["Nearest-neighbour search<br/>top 10 overall"]
    b2 --> b3["Drop the other products"]
    b3 --> b4["Only 2 results left"]
  end
```

> **Watch out!** Some filters leave very little, such as one customer's documents or one product among thousands. Check that you still get enough results. Pre-filtering is the safe default. For a very small filtered set, exact KNN on only those documents can be faster and exact.

**Edge cases and exceptions:**

- **pgvector's HNSW index filters after the index scan.** It filters a list of possible results, sized by `hnsw.ef_search` (40 by default). A strict `WHERE` can give you three rows when you asked for ten. Newer pgvector versions can keep scanning the index until there are enough (iterative index scans). Check which version your server runs.
- **A filter on a field that is not `filterable`** is rejected. That is the good kind of failure. The bad kind is filtering on the wrong field, such as a display name instead of the product id.

### Filtered search needs indexes on the filter fields

A vector index finds near meanings. It doesn't by itself know quickly which documents belong to one customer. For that, the engine needs a second index on the filter field, such as tenant, status or product.

In Azure AI Search, you mark the field as `filterable`. You can't change this later on an existing field, so plan it early or rebuild the index. In Qdrant, you create a **payload index** on the field. A payload is the extra data stored with each vector. For a tenant field, Qdrant has an `is_tenant` setting.

Why it matters: with the index, the engine can count how many points match. It can then choose a good way to search. Without it, the engine may check many points one by one. Searches get slower as the data grows, mostly for small tenants.

1. List every field that your queries filter on.
2. Index those fields before you load the data. Qdrant builds better search links when the indexes exist first.
3. Measure with a small, a middle and a large tenant.
4. Compare the results with an exact search, to see what you miss.

Adding an index to a full collection costs CPU and memory, and the vector index may need a rebuild. Do it outside the busy hours, or build a new collection and switch to it. Don't index every field, because each index takes memory.

### Multi-vector and multi-field queries

You can send **more than one vector query** in one request. For example, one against `title_vector` and one against `content_vector`, or a text query and an image query. Each can have a **weight**, and the results are joined.

Use this when items have several important parts, such as a product with a name, a description and a photo.

> **Boundary check:** weights give small pushes when results are joined. They are not percentages. A title weight of 0.5 does not mean "half as important". Measure the ranking with and without it. Each extra vector query also adds work at query time.

```python
# Shape only: two vector queries plus keywords, fused into one ranking.
from azure.search.documents.models import VectorizableTextQuery

results = search.search(
    search_text="coffee grinder noise",
    vector_queries=[
        VectorizableTextQuery(text="coffee grinder noise", fields="content_vector",
                              k_nearest_neighbors=50, weight=1.0),
        VectorizableTextQuery(text="coffee grinder noise", fields="title_vector",
                              k_nearest_neighbors=50, weight=0.5),
    ],
    top=10,
)
```

## 3. Hybrid search

**Hybrid search** runs keyword and vector search together and joins the results.

### The hook

What if the sharpshooter and the sniffer dog work together? That is hybrid search. Run keyword **and** vector search in one request, then join the two ranked lists.

The join uses **Reciprocal Rank Fusion (RRF)**. [Chapter 3](#azure-rag-search) explains it with the talent show judges. It joins **positions**, not raw scores, because BM25 scores and vector similarity use different scales. For example, a BM25 score of 12 and a similarity of 0.8 say nothing about each other.

| Query | Keyword alone | Vector alone | Hybrid |
|---|---|---|---|
| "E07" | Finds it | Misses | Finds it |
| "sounds like a coffee grinder" | Misses | Finds it | Finds it |
| "E07 grinding noise after delivery" | Partial | Partial | Best of both |

> **Aha!** Hybrid gives a lot of quality for very little effort. For most business content, it beats either method alone. Make it your default. Use only one method when your test gives a reason.

> **Boundary check:** it is not completely free. Vector search always returns its `k` neighbours, useful or not. So for a query with an exact code, the vector half is mostly noise. ([Chapter 3, Step 7](#azure-rag-search/h-step-7-the-query-modes-four-ways-to-search) does the RRF sums by hand.)

> **Mini-challenge:** for "E07", the keyword half puts the right article 1st. The vector half puts an unrelated "error-free operation" article 1st and does not find the right one. With RRF's fixed number of 60, which one wins?

<details><summary>Answer</summary>

Neither. Both score 1/61, so it is a tie. Something else must decide. It can be the semantic ranker, a higher weight on the `error_codes` field that suits keywords, or a lower `weight` on the vector query for code-like input. That is why the example in Section 7 does not rely on fusion alone.

</details>

## 4. Reranking: the expert second opinion

A **reranker** reads the top results again and puts them in a better order.

### The hook

Fast search methods are like a **recruiter looking quickly at CVs**: fast and good enough, but not deep. A **reranker** is the **hiring manager**: slower and more careful, and reads only the short list. You get speed from the first and good judgement from the second.

| Option | How it works | Best for | Watch out |
|---|---|---|---|
| **Azure AI Search semantic ranker** | A Microsoft language model reads the top results (up to 50) again with the query and re-orders them. It gives a **reranker score from 0 to 4**, plus **captions** and **answers** | Almost any text search on Azure AI Search; one setting turns it on | Adds some delay and is billed separately; check language support |
| **Rerank models in the Foundry catalogue** (for example Cohere Rerank v4.0, `-pro` or `-fast`) | You send the query and possible passages; it returns relevance scores | Stores without a built-in reranker (PostgreSQL, Cosmos DB, SQL); many languages | One more API call; check the catalogue for availability |
| **A chat model as judge** | Ask a small chat model "which of these passages answer the question?" | Very special rules for what is relevant | Slowest and most expensive; easy to use too much |
| **Your own trained reranker** | A cross-encoder (a model that reads query and passage together), trained on your clicks or labels | Big search products with a lot of feedback | A real ML project |

But a hiring manager can ask for more CVs. A reranker cannot. If the right article is not in the 50 it receives, nobody will see it.

**A real-life worked example.** For "my purifier sounds like a coffee grinder" (illustrative scores):

| Article | Hybrid rank | Reranker score | Final rank |
|---|---|---|---|
| Rattling or grinding noise | 4 | 3.4 | 1 |
| How loud is turbo mode? | 1 | 1.6 | 2 |
| Coffee-scented filter add-on | 2 | 0.3 | 3 |

The match on the word "coffee" no longer wins.

> **Boundary check:** the semantic ranker reads only a limited part of the important fields of each result (check the current token limits). So put the important text in the title and at the start of the content. It also adds a step to every query. Skip it where an exact keyword match already decides.

> **Mini-challenge:** to save time, a developer sends only the top 5 hybrid results to the semantic ranker, not 50. Recall@5 drops. Why?

<details><summary>Answer</summary>

The ranker can only re-order what it receives. In the example above, the "rattling" article was 4th. For other queries, the right article is 12th or 30th in hybrid order. Before, the ranker moved it up into the top 5. Give it a long enough list.

</details>

### Captions and answers: search that talks back

With the semantic ranker on, Azure AI Search can also return:

- **Captions:** the most useful one or two sentences from each result, with key words highlighted. Very good for a results page.
- **Answers:** when a result has a direct answer, Search takes it out ("The fan and motor are covered for 2 years from delivery"). This is **extractive**: it copies your content and writes no new text.

> **Aha!** Captions and extractive answers give you **80% of the "AI answer" experience without generating any text**. There is no risk of made-up answers, and the cost is much lower. For a help-centre search box, this is often enough.

> **Boundary check:** an extractive answer appears only when one passage states the answer directly. "Can I return a rattling unit after 40 days?" needs the warranty rule **and** the returns rule together. Captions can show both passages. Joining them needs generation (writing new text), which is the job of [Chapter 3](#azure-rag-search).

## 5. Scoring profiles and boosts

### The hook

Back to complaint number three: "filter" returned a 2023 article about a model that is no longer sold. The words matched, but the business rules did not.

**Scoring profiles** let you push rankings with your house rules:

| Function | What it boosts | AirPure use |
|---|---|---|
| **Text weights** | Matches in certain fields | A title match counts three times as much as a body match |
| **Freshness** | Newer documents | Articles updated in the last 12 months move up |
| **Magnitude** | A number, such as popularity or rating | Articles with more "this helped" votes move up |
| **Tag** | Documents whose tags match the tags you send | Boost articles tagged with the customer's own product |
| **Distance** | Geographic closeness | Nearest service centre |

> **Watch out!** Boosts only **push**, but filters **decide**. Never use a boost for something that must be true, such as "only show published articles" or "only show documents this user may see". Those are filters. Access rules always come from the user's session, never from the query text.

How boosts work with hybrid and semantic ranking depends on your API version and settings. Test the final ranking, not each part alone. For example, search for "filter" and look at the ten titles that a customer really sees.

**The everyday analogy:** a supermarket puts this week's bread where your eyes fall first. That is a boost. Removing old milk from the shelf is the law. That is a filter.

**Edge cases and exceptions:**

- **Freshness hurts pages that stay true for years.** The warranty policy has not changed in 18 months. A 365-day freshness boost moves it below newer blog posts, and nobody notices. Boost freshness only on `doc_type` values that get old, or use a "reviewed" date, not "updated".
- **Magnitude boosts need a sensible range.** One very popular article with 40,000 votes can make all other scores look tiny. Limit or group the value before indexing.

> **Mini-challenge:** the 2023 article about the old model still appears for "filter", now in 4th place. Should a stronger boost push it lower?

<details><summary>Answer</summary>

No. If customers must never see old products, that is a rule, so use a filter: `status eq 'published'`, and mark the article as retired at the source. Boosts can only push, and a pushed result can always come back.

</details>

## 6. Query rewriting and expansion

### The hook

Users type badly: "purifer noisey after delivry". It is short, misspelled and unclear. Rewriting the query before you search fixes a lot.

| Technique | What it does | Cost | Best for |
|---|---|---|---|
| **Spelling correction** | Fixes typing mistakes | Very small | Every public search box |
| **Synonym maps** | Adds words with the same meaning at query time | Very small | Known words ("air cleaner" = "purifier") |
| **Generative query rewriting** | A model writes several better versions of the query | A small model call | Short or unclear queries; Azure AI Search offers this with the semantic ranker (check status) |
| **Multi-query** | Search with several rewrites and join the results | Several searches | Broad questions |
| **HyDE** | Search with a fake answer written by a model | A model call | Very short questions (see [Embeddings in depth](#azure-embeddings)) |
| **Conversation condensing** | Use chat history to turn "and what about the filter?" into a complete question | A small model call | Chat and copilots (see [RAG patterns](#azure-rag-patterns)) |
| **Agentic retrieval** | A model plans several small searches, runs them and joins the results | Several calls | Hard questions with several parts |

**Foundry IQ** knowledge bases on Azure AI Search do **agentic retrieval**. They plan small searches, search one or more knowledge sources and return joined results with citations. The main features are generally available in recent REST API versions. Some are still in preview. [Chapter 3](#azure-rag-search) shows how this fits into RAG.

**The everyday analogy:** a good shop assistant hears "the thing that goes in the air machine" and brings a filter. But the assistant can ask before guessing. A rewriter just guesses, and you see the guess only in your logs.

> **Boundary check:** rewriting can change the meaning. "Fan not covered?" rewritten as "fan warranty coverage" loses the word "not". "Correcting" "A-55821" to something else is very bad. Never rewrite codes, ids or quoted phrases. Log the original and the rewrite side by side.

> **Mini-challenge:** the query is "purifer noisey after delivry". Which technique do you try first?

<details><summary>Answer</summary>

Try spelling correction first. It is almost free and gives "purifier noisy after delivery". Synonyms then add "rattling". Hybrid search already handles typing mistakes fairly well, because the vector half sees the meaning. Keep model rewriting for queries that are unclear, not only misspelled.

</details>

## 7. A full walkthrough: the AirPure help-centre search box

Let's fix all three complaints from the start of the page with **search only, without generating text**.

### The index

```python
# Shape only: check names against the SDK version you install.
from azure.identity import DefaultAzureCredential
from azure.search.documents.indexes import SearchIndexClient
from azure.search.documents.indexes.models import (
    SearchIndex, SimpleField, SearchableField, SearchField, SearchFieldDataType,
    VectorSearch, HnswAlgorithmConfiguration, VectorSearchProfile,
    AzureOpenAIVectorizer, AzureOpenAIVectorizerParameters, ScalarQuantizationCompression,
    SemanticSearch, SemanticConfiguration, SemanticPrioritizedFields, SemanticField,
    ScoringProfile, TextWeights, FreshnessScoringFunction, FreshnessScoringParameters,
    SynonymMap,
)
from datetime import timedelta

endpoint = "https://srch-airpure-copilot-dev.search.windows.net"
admin = SearchIndexClient(endpoint, DefaultAzureCredential())

admin.create_or_update_synonym_map(SynonymMap(name="airpure-synonyms", synonyms=[
    "noisy, loud, rattling, grinding, buzzing",
    "purifier, air cleaner, air filter machine",
]))

fields = [
    SimpleField(name="id", type=SearchFieldDataType.String, key=True),
    SearchableField(name="title", type=SearchFieldDataType.String, analyzer_name="en.microsoft",
                    synonym_map_names=["airpure-synonyms"]),
    SearchableField(name="content", type=SearchFieldDataType.String, analyzer_name="en.microsoft",
                    synonym_map_names=["airpure-synonyms"]),
    SearchableField(name="error_codes", type=SearchFieldDataType.Collection(SearchFieldDataType.String),
                    analyzer_name="keyword"),            # "E07" stays exactly "E07"
    SearchField(name="content_vector", type=SearchFieldDataType.Collection(SearchFieldDataType.Single),
                searchable=True, vector_search_dimensions=1024, vector_search_profile_name="vec"),
    SimpleField(name="product", type=SearchFieldDataType.String, filterable=True, facetable=True),
    SimpleField(name="doc_type", type=SearchFieldDataType.String, filterable=True, facetable=True),
    SimpleField(name="status", type=SearchFieldDataType.String, filterable=True),
    SimpleField(name="updated", type=SearchFieldDataType.DateTimeOffset, filterable=True, sortable=True),
    SimpleField(name="url", type=SearchFieldDataType.String),
]

index = SearchIndex(
    name="airpure-help-v1",
    fields=fields,
    vector_search=VectorSearch(
        algorithms=[HnswAlgorithmConfiguration(name="hnsw")],
        compressions=[ScalarQuantizationCompression(compression_name="int8")],
        profiles=[VectorSearchProfile(name="vec", algorithm_configuration_name="hnsw",
                                      compression_name="int8", vectorizer_name="aoai")],
        vectorizers=[AzureOpenAIVectorizer(vectorizer_name="aoai",
            parameters=AzureOpenAIVectorizerParameters(
                resource_url="https://fdy-airpure-copilot-dev.openai.azure.com",
                deployment_name="embed-large", model_name="text-embedding-3-large"))],
    ),
    semantic_search=SemanticSearch(configurations=[SemanticConfiguration(
        name="help",
        prioritized_fields=SemanticPrioritizedFields(
            title_field=SemanticField(field_name="title"),
            content_fields=[SemanticField(field_name="content")]))]),
    scoring_profiles=[ScoringProfile(
        name="fresh-and-titled",
        text_weights=TextWeights(weights={"title": 3, "error_codes": 5, "content": 1}),
        functions=[FreshnessScoringFunction(field_name="updated", boost=2,
            parameters=FreshnessScoringParameters(boosting_duration=timedelta(days=365)))],
    )],
    default_scoring_profile="fresh-and-titled",
)
admin.create_or_update_index(index)
```

> **Watch out!** The vectorizer's `dimensions` must match how you embedded the documents (here 1,024). If documents were embedded at 1,024 and queries at 3,072, the service rejects the query. That is the *good* result. The bad result is two indexes built with different settings, and nobody notices. Keep the embedding settings next to the index name in one config.

> **Boundary check:** `default_scoring_profile` applies the freshness boost to **every** query, also searches for the 18-month-old warranty policy. A default is easy to use. Just remember that it is on.

### The query

```python
# Shape only.
from azure.search.documents import SearchClient
from azure.search.documents.models import VectorizableTextQuery

search = SearchClient(endpoint, "airpure-help-v1", DefaultAzureCredential())

def help_search(text: str, product: str | None):
    flt = "status eq 'published'"
    if product:
        flt += f" and product eq '{product.replace(chr(39), chr(39) * 2)}'"
    results = search.search(
        search_text=text,
        vector_queries=[VectorizableTextQuery(text=text, fields="content_vector", k_nearest_neighbors=50)],
        filter=flt,
        query_type="semantic", semantic_configuration_name="help",
        query_caption="extractive", query_answer="extractive",
        facets=["doc_type"],
        top=10,
    )
    answers = results.get_answers() or []
    hits = []
    for r in results:
        caps = r.get("@search.captions") or []
        hits.append({
            "title": r["title"], "url": r["url"],
            "caption": caps[0].highlights if caps else None,
            "score": r.get("@search.reranker_score"),
        })
    return {"answers": [a.text for a in answers], "hits": hits, "facets": results.get_facets()}
```

### The three complaints, fixed

| Complaint | What fixed it |
|---|---|
| "E07" returned unrelated articles | An `error_codes` field with the `keyword` analyzer and a high text weight; the keyword half of hybrid |
| "Coffee grinder" returned nothing | The vector half of hybrid, plus synonyms for "grinding" |
| "Filter" showed an old article first | A product filter from the customer's account, plus the freshness boost and the semantic ranker |

> **Mini-challenge:** Add a "Did this help?" button. Log the query, the id of the clicked result and the vote (no personal data). After a month, you have a free test set of real queries and good answers.

**Edge cases and exceptions:**

- **Customers with two products.** One `product eq` filter hides half of their answers. Use `search.in(product, 'AirPure 300,AirPure 200', ',')`, built from the account.
- **Visitors who are not signed in** have no product, so `help_search` correctly skips the product filter. Make sure old pages stay out of the top results. Only the `status` filter guarantees this, not the freshness boost or the semantic ranker.

## 8. Vector stores on Azure: which home for your vectors?

> [!TIP]
> Think first about where your data already lives. It often decides which store fits.

### The hook

"Which vector database should we use?" is one of the most argued questions in AI. On Azure, the honest answer is this: **the best vector store is often the database you already run**. The exception is when search quality is your product. Then the best choice is a search engine.

### The big comparison

"Which one is the best?" asks Kavya.

"Tell me first where the tickets are today," you say. Read the "Pick it when" column, and look for the sentence that sounds like your team.

| Store | Search types | Vector index options | Built-in reranking | Pick it when… | Watch out |
|---|---|---|---|---|---|
| **Azure AI Search** | Keyword (BM25), vector, hybrid, semantic ranker, agentic retrieval | HNSW, exhaustive KNN; scalar and binary quantization | **Yes** (semantic ranker) | Search quality matters most; documents come from many sources; you want indexers, skillsets and Foundry IQ | One more service to run and pay for; data is copied into it |
| **Cosmos DB for NoSQL** | Vector, full-text (BM25) and hybrid with RRF, GA since May 2025 | flat, quantizedFlat, DiskANN | No (use a catalogue reranker) | Your app data is already in Cosmos DB; you want vectors **next to** the live data, at global scale | quantizedFlat and DiskANN need at least 1,000 vectors; DiskANN works best above about 50,000 vectors per physical partition |
| **Azure DocumentDB** (formerly Cosmos DB for MongoDB vCore) | Vector, text | IVF, HNSW, DiskANN (check docs) | No | Your team knows MongoDB | Its features differ from Cosmos DB for NoSQL; check carefully |
| **Azure Database for PostgreSQL** | Vector (pgvector), full-text (PostgreSQL), hybrid with SQL | HNSW, IVFFlat (pgvector); DiskANN (pg_diskann) | No (use a catalogue reranker) | Related tables with joins; you like SQL; one database for everything | You build the hybrid joining and reranking yourself |
| **Azure SQL Database** | Vector, full-text, hybrid with T-SQL | Native vector type and distance functions; DiskANN vector index (GA in Azure SQL Database; preview in SQL Server 2025) | No | .NET and SQL Server teams; vectors next to transaction tables | The newest option; check feature status per region |
| **Azure Managed Redis** | Vector, tag and number filters | FLAT, HNSW | No | Very fast responses, **semantic caching**, short-lived data | Memory cost; not the place to keep your main data for a long time |
| **Fabric / OneLake** | Through Azure AI Search or Foundry IQ knowledge sources | Through the search layer | Through AI Search | Your knowledge is already in Fabric | Usually indexed into AI Search, not searched directly |

> **Aha!** See the pattern. **Azure AI Search is a search engine that stores data. The others are databases that can search.** If search quality, ranking, captions and connectors matter most, choose the search engine. If vectors next to your live data and transactions matter most, choose the database.

> **Boundary check:** "use the database you already run" stops being right in three cases. First, search is so heavy that it slows the transactions. Second, you need connectors to many sources. Third, ranking quality is your product. A busy help-centre search on the orders database can slow checkout at the busiest hour.

> **Mini-challenge:** AirPure wants "similar past tickets" for Pankaj. The tickets are in Cosmos DB for NoSQL. They must be deleted within days when a customer asks. Where do the vectors go?

<details><summary>Answer</summary>

Put them next to the tickets, in Cosmos DB, with its vector index. Deleting a ticket deletes its vector in the same step, so there is no second copy to find. The help-centre articles stay in Azure AI Search, because there ranking quality is the product.

</details>

Here is that idea as a map. The positions are opinions based on the table above, not measurements:

```mermaid
quadrantChart
  title Where the vectors live, against search features built in
  x-axis Fewer search features --> More search features
  y-axis Copied into another service --> Next to the live data
  quadrant-1 Few stores sit here
  quadrant-2 Databases that can search
  quadrant-3 Caches and temporary data
  quadrant-4 Search engines that store data
  Azure AI Search: [0.88, 0.15]
  Cosmos DB for NoSQL: [0.42, 0.93]
  Azure Database for PostgreSQL: [0.26, 0.82]
  Azure SQL Database: [0.38, 0.71]
  Azure DocumentDB: [0.2, 0.6]
  Azure Managed Redis: [0.2, 0.25]
```

### Choosing, as a decision tree

```mermaid
flowchart TB
  S["Where should my vectors live?"]
  A{"Is search quality<br/>the core of the product?"}
  B["Azure AI Search<br/>hybrid + semantic ranker + Foundry IQ"]
  C{"Where does the app data<br/>already live?"}
  D["Cosmos DB for NoSQL<br/>vectors next to documents"]
  E["Azure Database for PostgreSQL<br/>pgvector + pg_diskann"]
  F["Azure SQL Database<br/>native vector type"]
  G["Azure DocumentDB<br/>MongoDB-style vector search"]
  H{"Need sub-millisecond<br/>lookups or a semantic cache?"}
  I["Add Azure Managed Redis<br/>as a cache, not the source of truth"]
  S --> A
  A -- "yes" --> B
  A -- "no" --> C
  C -- "Cosmos DB" --> D
  C -- "PostgreSQL" --> E
  C -- "SQL Server or Azure SQL" --> F
  C -- "MongoDB" --> G
  B --> H
  D --> H
  E --> H
  F --> H
  G --> H
  H -- "yes" --> I
```

### Azure AI Search

You have seen it all over this page and in [Chapter 3](#azure-rag-search). It is the most complete search option:

- every query mode, the semantic ranker and quantization;
- indexers that pull from Blob Storage, SQL, Cosmos DB, OneLake and more;
- **Foundry IQ** knowledge bases for agents.

**Pick it when:** the main job is "find the right content" and your documents come from many sources. Or pick it when you want the best ranking with the least code of your own.

> **Boundary check:** it is a **copy**. Indexers update it on a schedule, so it is always a little behind the source. For deletes, you need deletion detection or your own clean-up.

### Cosmos DB for NoSQL

Cosmos DB stores vectors as a field in your JSON documents. You declare a **vector embedding policy** (path, dimensions, distance) and a **vector index** in the indexing policy. Then you query with `VectorDistance()`.

```python
# Shape only: pip install azure-cosmos azure-identity
from azure.cosmos import CosmosClient
from azure.identity import DefaultAzureCredential

client = CosmosClient("https://cosmos-airpure.documents.azure.com", DefaultAzureCredential())
container = client.get_database_client("support").get_container_client("articles")

# The container was created with a policy like:
# vectorEmbeddingPolicy: [{ "path": "/embedding", "dataType": "float32",
#                           "dimensions": 1024, "distanceFunction": "cosine" }]
# indexingPolicy.vectorIndexes: [{ "path": "/embedding", "type": "diskANN" }]

query_vector = embed_all(["sounds like a coffee grinder"], dims=1024)[0]   # helper from "Embeddings in depth"
items = container.query_items(
    query="""
      SELECT TOP 5 c.id, c.title, VectorDistance(c.embedding, @v) AS score
      FROM c
      WHERE c.product = @product AND c.status = 'published'
      ORDER BY VectorDistance(c.embedding, @v)
    """,
    parameters=[{"name": "@v", "value": query_vector},
                {"name": "@product", "value": "AirPure 300"}],
    enable_cross_partition_query=True,
)
for it in items:
    print(it["title"], it["score"])
```

| Index type | How it works | Pick it when |
|---|---|---|
| **flat** | Exact search over full vectors | Small sets, or when exact results matter most |
| **quantizedFlat** | Checks every item, using compressed vectors | Medium sets; needs at least 1,000 vectors |
| **diskANN** | Approximate graph search, mostly on disk | Large sets; best above about 50,000 vectors per physical partition |

The same table as a quick decision:

```mermaid
flowchart TB
  n{"How many vectors?"}
  n -->|"fewer than 1,000, or exact results matter most"| flat["flat<br/>exact search over full vectors"]
  n -->|"1,000 or more"| big{"Above about 50,000<br/>per physical partition?"}
  big -->|"no"| qf["quantizedFlat<br/>exact-style scan, compressed"]
  big -->|"yes"| dann["diskANN<br/>approximate graph, mostly on disk"]
```

Cosmos DB for NoSQL also has **full-text search** and **hybrid search**, which joins vector and full-text positions with RRF in one query. Full-text and hybrid search became GA in May 2025. Check Microsoft Learn for the current limits.

**Pick it when:** the copilot's data (orders, tickets, chat history) is already in Cosmos DB. You want vectors right next to it, with Cosmos DB's global spread and scale.

**Edge cases and exceptions:**

- **A vector query across partitions goes to** every physical partition and costs request units (the Cosmos DB price unit) on each. If most queries stay "within one customer" or "within one product", choose a partition key that sends each one to a single partition.
- **The vector policy is part of the container's design.** Plan dimensions and distance function at the start. For example, a container planned for 1,024 numbers per vector doesn't fit a model that gives 1,536. Check the current docs to see which parts you can change later.

### Azure DocumentDB (formerly Cosmos DB for MongoDB vCore)

If your team works with MongoDB, this gives you vector search inside aggregation pipelines (MongoDB's query steps). Vector index kinds include IVF, HNSW and DiskANN (check which your tier has).

```python
# Shape only: pip install pymongo. Check the exact $search stage names in the docs.
pipeline = [
    {"$search": {"cosmosSearch": {"vector": query_vector, "path": "embedding", "k": 5},
                 "returnStoredSource": True}},
    {"$project": {"title": 1, "score": {"$meta": "searchScore"}}},
]
for doc in db.articles.aggregate(pipeline):
    print(doc["title"], doc["score"])
```

**Pick it when:** you already use MongoDB-style APIs and want to keep them.

> **Boundary check:** "MongoDB-compatible" is not "the same". Vector stage names, index kinds and filter support differ from MongoDB Atlas and from Cosmos DB for NoSQL. So examples from other places often need changes.

### Azure Database for PostgreSQL

PostgreSQL with **pgvector** is a favourite for "one database for everything". Add the **pg_diskann** extension (add-on) for DiskANN indexes on large data. The **azure_ai** extension can even call Azure OpenAI from SQL.

```sql
-- Shape only: check extension availability and names on your server version.
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pg_diskann;

CREATE TABLE help_chunks (
  id        text PRIMARY KEY,
  product   text NOT NULL,
  title     text NOT NULL,
  content   text NOT NULL,
  tsv       tsvector GENERATED ALWAYS AS (to_tsvector('english', title || ' ' || content)) STORED,
  embedding vector(1024) NOT NULL
);

CREATE INDEX ON help_chunks USING diskann (embedding vector_cosine_ops);  -- or: USING hnsw
CREATE INDEX ON help_chunks USING gin (tsv);                               -- full-text

-- Vector search: <=> is cosine distance (lower = closer)
SELECT id, title, embedding <=> $1 AS distance
FROM help_chunks
WHERE product = 'AirPure 300'
ORDER BY embedding <=> $1
LIMIT 5;
```

For hybrid search in PostgreSQL, **you** write the joining. Run the vector query and the full-text query. Then join them by position (RRF) in SQL or in Python:

```python
# Shape only: RRF in a few lines; k=60 is a common constant.
def rrf(*ranked_lists: list[str], k: int = 60) -> list[str]:
    scores: dict[str, float] = {}
    for lst in ranked_lists:
        for rank, doc_id in enumerate(lst, start=1):
            scores[doc_id] = scores.get(doc_id, 0.0) + 1.0 / (k + rank)
    return sorted(scores, key=scores.get, reverse=True)

merged = rrf(vector_ids, fulltext_ids)
```

| pgvector operator | Measures | Index class |
|---|---|---|
| `<=>` | Cosine distance | `vector_cosine_ops` |
| `<->` | Euclidean (L2) distance | `vector_l2_ops` |
| `<#>` | Negative inner product | `vector_ip_ops` |

**Pick it when:** your data is in related tables and you need joins ("chunks for products this customer owns"). You also want to run one known database, not two services.

> **Boundary check:** an approximate index here also loses some recall for speed. The filter warning from "pre vs post" also applies. With `WHERE product = 'AirPure 300'` on a large table, check that you still get five rows. The `azure_ai` extension makes calls from SQL easy. That also makes it easy to put a slow model call inside a transaction. Keep embedding out of the busy request path.

### Azure SQL Database

Azure SQL now has a built-in **vector data type** and functions such as `VECTOR_DISTANCE`. So .NET and SQL Server teams can keep vectors right next to their tables. A **DiskANN-based vector index** gives approximate search for large data.

It is GA in Azure SQL Database (and still preview in SQL Server 2025), and supports insert, update and delete. Check Microsoft Learn for the current limits.

```sql
-- Shape only: check syntax and feature status on Microsoft Learn.
CREATE TABLE dbo.HelpChunks (
    Id        nvarchar(64) PRIMARY KEY,
    Product   nvarchar(64) NOT NULL,
    Title     nvarchar(400) NOT NULL,
    Content   nvarchar(max) NOT NULL,
    Embedding vector(1024) NOT NULL
);

DECLARE @q vector(1024) = CAST(@QueryJson AS vector(1024));

SELECT TOP (5) Id, Title, VECTOR_DISTANCE('cosine', Embedding, @q) AS Distance
FROM dbo.HelpChunks
WHERE Product = N'AirPure 300'
ORDER BY Distance;     -- exact search; use the vector index for large tables
```

**Pick it when:** SQL Server or Azure SQL holds your main data and your team writes T-SQL and C#. You also want the same security, backup and rules for vectors as for the rest of your data.

> **Boundary check:** the sample query is **exact**. It calculates the distance to every row that passes the `WHERE`. That is fine for thousands of chunks per product, but at millions it reads everything. Move to the vector index when the table grows, and measure recall again when you do.

### Azure Managed Redis

Redis keeps everything in memory, so lookups are extremely fast. It supports vector fields with FLAT and HNSW indexes, plus tag and number filters.

Its best use in AI apps is the **semantic cache**. It stores "question vector → answer" for recent questions. Very similar questions then get the answer at once. The semantic caching policies of Azure API Management for Azure OpenAI use Redis for exactly this (see [Chapter 6](#azure-production)).

Here is one semantic cache lookup, step by step:

```mermaid
sequenceDiagram
  participant App as Copilot app
  participant APIM as API Management
  participant R as Azure Managed Redis
  participant AOAI as Azure OpenAI
  Note over App,APIM: general questions only, never ones that depend on who asks
  App->>APIM: how long is the warranty?
  APIM->>R: any recent question with a near-identical vector?
  alt cache hit
    R-->>APIM: the stored answer
    APIM-->>App: answer, instantly
  else cache miss
    APIM->>AOAI: the question
    AOAI-->>APIM: answer
    APIM->>R: store the question vector and the answer
    APIM-->>App: answer
  end
```

**Pick it when:** you need a cache, or very busy, short-lived data. Do not make it your only copy of the knowledge base.

**Edge cases and exceptions:**

- **A loose similarity threshold gives the wrong answer.** "Warranty for the AirPure 200?" is very close to "warranty for the AirPure 300?". If the cache treats them as the same question, the customer gets the 300's answer. Make the threshold stricter and put the product in the cache key.
- **Old answers stay after the policy changes.** The returns policy changes, but cached answers do not. Give entries a short lifetime and clear the cache when a policy changes.

### Fabric and OneLake

"Our reports are in Fabric already," says a sales manager. "Can the copilot just search there?" Usually not directly. Put it into the Azure AI Search index, or connect it as a **knowledge source** for a Foundry IQ knowledge base, and search there.

> **Real-world scenario (illustrative):** A team on PostgreSQL starts a second service only for vectors. Then it spends weeks keeping the two the same: deleted products still appear in search, and permissions become different. Moving the vectors into PostgreSQL with pgvector removes the sync job completely.
>
> A different team builds a public help centre with 20,000 documents in four languages. It does the opposite and moves to Azure AI Search for the semantic ranker and analyzers. Both teams are right for their case.

## 9. Running search in production

### Sizing Azure AI Search

"On Mondays the search is slow," says Kavya. "Do we need more space?"

"No, more hands," you say. "The index is small, but too many people ask at the same time." Space and hands are two different things to buy:

Azure AI Search comes in **tiers** (price levels). Inside a tier, you add:

- **Partitions** for **storage** (and indexing speed). More vectors or documents need more partitions.
- **Replicas** (copies) for **query capacity** and **availability**. Microsoft's SLA (uptime promise) for queries needs at least **two replicas**. For queries and indexing, it needs at least **three**.

Vector storage has its **own limit per partition**, which depends on the tier. Compression is the cheapest way to fit more: fewer dimensions, quantization, or removing the original vectors. Use the Azure pricing calculator and the service limits page for real numbers. Check your index's vector usage in the portal.

**A real-life worked example.** The help centre has 20,000 articles, cut into about 100,000 chunks (illustrative).

- At 1,024 dimensions and 4 bytes each, one vector is about 4 KB.
- 100,000 × 4 KB ≈ 410 MB of vectors.
- Scalar quantization to `int8` keeps one byte per dimension: about 100 MB, plus space for the graph.

This decides how many partitions you need much more than the text does ([Embeddings in depth: storage maths](#azure-embeddings/h-7-storage-maths-compression-and-quantization)).

> **Boundary check:** replicas do not add storage, and partitions do not add availability. A busy but small index needs replicas. A quiet but very big one needs partitions.

### Latency budgets

| Step | Typical contribution | How to trim it |
|---|---|---|
| Embedding the query | Tens to a few hundred ms | Use the built-in vectorizer; cache query vectors for repeated queries |
| Keyword + vector search | Usually a few ms to tens of ms | Right tier, enough replicas, compression |
| Semantic ranker or rerank model | Adds a step you can notice | Rerank fewer results; skip it for exact-code queries |
| Query rewriting | A model call | Only for short or unclear queries |

> **Watch out!** Measure the **whole** search path, from start to end, at your busiest hour. The slowest step is often not the one you expect.

**A real-life worked example.** An illustrative time budget for the help-centre box, measured at the Monday peak:

- query embedding 60 ms
- hybrid search 35 ms
- semantic ranker 180 ms
- network and app 45 ms

The total is 320 ms. The ranker is more than half of it. That is why the list above says "skip it for exact-code queries".

### Security

A note for staff only says how to handle a difficult refund. A customer types "refund", and the note's title appears in the suggestions. Nobody opened it, and it's still out. So think about who may see what, before you think about ranking:

- **Access without keys**, using Microsoft Entra ID and roles (Search Index Data Reader for apps, Search Index Data Contributor for ingestion).
- **Private endpoints**, so the search service cannot be reached from the internet.
- **Security for each document:** store the allowed groups on each document and filter by the **user's groups from their session**, as in [Chapter 3](#azure-rag-search). Azure AI Search also has newer built-in options for Entra-based document permissions. Check their status before you rely on them.
- In databases (PostgreSQL, SQL, Cosmos DB), use the database's own **row-level security** or partition design. Never build filters from text that the model wrote.

> **Boundary check:** security filtering protects **results**, but not everything around them. Facet counts, autocomplete suggestions, a semantic cache and query logs can all show that a staff-only document exists. Check each of them as a customer.

### Measuring search quality

"It feels better now," says Pankaj. "How many customers got nothing yesterday?" asks Kavya. Nobody knows. These five numbers answer such questions:

| Measure | Question it answers | Simple example |
|---|---|---|
| **Recall@k** | "Is a right answer anywhere in the top *k*?" | Right chunk in the top 5 for 47 of 50 questions = 94% |
| **MRR** (mean reciprocal rank) | "How high is the **first** right answer, on average?" | 1st place scores 1, 2nd scores 0.5, 3rd scores 0.33; take the average |
| **NDCG** | "Are the **best** answers near the top, when several answers are right but not equally good?" | A great answer at #1 scores more than at #4 |
| **Zero-result rate** | "How often do users get nothing?" | Find missing content and missing synonyms |
| **Click-through and "did this help?"** | "Do real users find what they need?" | The most honest sign you will ever get |

```python
# Shape only: MRR over a labelled query set.
def mrr(queries, run_search) -> float:
    total = 0.0
    for q in queries:                                  # q = {"text": ..., "expected": {...ids}}
        ids = [h["id"] for h in run_search(q["text"])]
        for rank, doc_id in enumerate(ids, start=1):
            if doc_id in q["expected"]:
                total += 1.0 / rank
                break
    return total / len(queries)
```

> **Try this yourself:** Get last week's 100 most common search queries, and the top 20 queries with **zero results**. The zero-result list is a to-do list: missing articles, missing synonyms, missing error codes.

> **Mini-challenge:** for three labelled queries, the first right answer is at position 1, position 4 and nowhere in the top 10. What is MRR, and what is recall@5?

<details><summary>Answer</summary>

MRR = (1 + 0.25 + 0) / 3 ≈ 0.42. Recall@5 = 2/3 ≈ 0.67. Two of three are found, but one is so low on the page that people will not read it.

</details>

### Why facets and heavy indexing slow queries

Two jobs can make a fast search engine slow: counting for filters, and taking in new documents.

**Facets are counted for every search.** A facet is a filter option with a count, such as "HEPA filter (12)". The engine counts over all documents that match the query, for every facet field you ask for. A wide query such as "filter" matches far more than an exact model number, so it costs far more. Fields with thousands of different values, such as seller name, cost the most. So ask only for the facets that the page shows. Load the rest when the user opens them. Cache the counts for popular wide queries, and lower the number of values returned. To test, replay your real queries with all facets, with none, and with one added at a time. Compare the slowest 5% of response times.

**Indexing competes with queries.** Indexing means adding documents to the index. The engine stores them in small pieces and merges those later. This work uses the same CPU, memory and disk as searching. In Azure AI Search, indexing does not run quietly in the background with lower priority. More replicas (copies) help query load, but each copy also has to take in the new documents. So push documents in steady batches, send only changed fields, and run big rebuilds at quiet times. For a full rebuild, you can fill a second index or service and switch over. If new data must appear all day, size for both loads together. Watch query delay, throttled requests and the age of the newest searchable document.

### When the semantic ranker has to queue

The semantic ranker is a limited service. Each search unit (replicas times partitions) can handle only a few ranking requests at once. Extra ones wait in a short queue, and a full queue refuses them. Check the current limit for your tier.

The number at once matters more than the number each day. For illustration, 30 queries a second arrive, and each one holds a ranking slot for 0.3 seconds. That is about 9 in progress at once. At month end, traffic doubles and the model slows, so slots fill up and a queue grows.

You have two ways out.

- **Send fewer queries to the ranker.** Skip it for exact codes and short lookups. Cache answers for repeated questions. Don't run it for every letter that a user types.
- **Add capacity.** More replicas can serve more queries at once. They cost money all month, unless you add and remove them around the known peak.

Also decide what happens when ranking fails. The plain hybrid results are still useful, so return them. Make sure your code notices that the ranking is missing, and log it.

Watch throttled requests and search delay during the peak, not the daily average. Load test with the month-end pattern before month end arrives. Retrying at once makes a queue longer, so wait and retry only a few times.

### How many search engines should one team run?

Each separate search system needs its own spare capacity, upgrades, backups, security setup and people who understand it. Ten small clusters waste more than one larger one, because each keeps its own spare room.

So start with the team, not with the benchmark. Ask who will patch it, secure it and fix it at night. A small team may be safer with a managed service, even if another engine is a little faster.

To bring many engines together:

1. **Write down what each one must do:** languages, delay, data size, rules on where data lives, and special features.
2. **Group the similar ones.** Most needs are often ordinary.
3. **Choose one default** that covers the group.
4. **Allow exceptions with proof,** such as a test that shows the default misses a real need.
5. **Move one at a time,** and compare results for real queries before you switch.

For illustration, a company has six engines. Four only search documents and can share one service, with separate indexes and access rights. One stays apart because a law keeps its data in one country.

Sharing has a price. A heavy user can slow the others, and one outage hits everyone. Set limits for each user group, and keep critical search apart when you must. Don't merge only to have fewer logos on a drawing.

## 10. Pitfalls hall of fame

Read the middle column as a customer would feel it. For example, somebody with E07 on the screen reads three articles about something else, and then calls Pankaj.

| Pitfall | What happens | Fix |
|---|---|---|
| **Only vector search for codes and ids** | "E07" and "A-55821" are not found | Hybrid search; a field with keyword analysis for codes |
| **Only keyword search for help content** | Questions with other wording find nothing | Hybrid search |
| **Forgetting `filterable`** | You cannot filter by product later without a rebuild | Plan metadata at the start; put versions in index names |
| **Filtering after search with a strict filter** | You ask for 10 results and get 2 | Pre-filter (the default) or exact search on the small set |
| **Tuning HNSW before measuring** | Hours of work, no improvement | Compare with exact KNN first; tune only if recall is low |
| **Boosts used as rules** | An unpublished or forbidden document still appears | Rules are filters; boosts only push |
| **Two copies of the truth** | Search returns deleted or old data | Delete and update chunks in the same job that changes the source; or keep vectors in the source database |
| **No query logs** | No idea what users search for | Log queries (no personal data), clicks and zero-result queries |
| **Choosing a store because it is popular** | A new service to run, sync and secure | Start from where your data and skills already are |

## Where the AirPure Support Copilot stands now

Kavya types "sounds like a coffee grinder" herself, only to see it. The right article is at the top. This is what works behind the box now:

- The **help-centre search box** uses Azure AI Search with hybrid search, synonyms, a keyword field for error codes and the semantic ranker with **captions and extractive answers**. It also uses a product filter and a freshness boost. No text generation is needed.
- The **Copilot's RAG** uses the same index with access-group filters ([Chapter 3](#azure-rag-search)).
- **Order and ticket history** stay in their own database, with vectors next to them for "similar past tickets". So there is no second copy to keep the same.
- A **Redis semantic cache** behind API Management answers the most repeated general questions at once.
- The team checks search quality every week: **recall@5, MRR, zero-result rate and "did this help?" votes**.

Now you can find anything. Next, see every way to turn search into answers in [RAG patterns](#azure-rag-patterns).

## Mini-challenges

1. **Sharpshooter vs sniffer dog.** Run "E07", "coffee grinder noise" and "warranty for a fan that rattles after delivery" in keyword, vector and hybrid modes. Fill in a 3 × 3 table of which mode found the right article.
2. **Recall check.** For 50 queries, compare HNSW results with `exhaustive=True`. What is your real recall? Does HNSW need any tuning?
3. **Filter trap.** Filter to one very small product line (5 documents out of 50,000) and ask for 10 results. Do you get them? Try pre-filtering and post-filtering.
4. **Store swap.** Put the same 1,000 chunks in Azure AI Search and in PostgreSQL with pgvector. Build RRF hybrid search in PostgreSQL. Compare recall@5 and how much code you wrote.
5. **Zero-result hunt.** Write ten real-looking queries that are misspelled or unclear. How many return nothing? Fix them with synonyms, a suggester or query rewriting.

### Check yourself

1. Why does keyword search find "E07" when vector search misses it?

<details><summary>Answer</summary>

"E07" is a rare, exact word, and BM25 rewards that a lot. An embedding holds meaning, and a code has very little meaning to hold.

</details>

2. What does RRF combine, and why not raw scores?

<details><summary>Answer</summary>

Positions. BM25 scores and vector similarity use different scales, so adding them means nothing.

</details>

3. What's the difference between a filter and a boost?

<details><summary>Answer</summary>

A filter decides what may appear. A boost changes the order of what is left. Rules, including access rules, are always filters.

</details>

4. When would you choose PostgreSQL with pgvector over Azure AI Search, and when the reverse?

<details><summary>Answer</summary>

Choose pgvector when the data is in related tables, is already in PostgreSQL and needs joins. Choose Azure AI Search when ranking quality, captions, connectors and many sources matter most.

</details>

5. You ask for 10 results with a filter that matches 5 documents out of 50,000 and get 2 back. What happened?

<details><summary>Answer</summary>

The filter ran after an approximate search (post-filtering), so most of the top results were removed. Filter first, or run exact search on the small set.

</details>

6. A semantic cache answers "warranty for the AirPure 200?" with the 300's answer. What do you change?

<details><summary>Answer</summary>

Make the similarity threshold stricter and put the product in the cache key. Questions that depend on who asks, or on which product, should not share cache entries.

</details>

## Summary

- Keyword search suits exact words; vector search suits meaning.
- Hybrid search is often the safest choice.
- Reranking and boosts improve the order of results.
- A reranker can only reorder what search already found.
- Measure search quality before and after each change.

## Next steps

- [Embeddings in depth](#azure-embeddings)
- [Chapter 3 · Giving AI your data — RAG and Azure AI Search](#azure-rag-search)
- [RAG patterns · every type of RAG system](#azure-rag-patterns)

## Sources

- Microsoft Learn: "Full-text search in Azure AI Search", "Add synonyms", "Analyzers for text processing" and "Lucene query syntax".
- Microsoft Learn: "Vector search in Azure AI Search", "Create a vector query", "Filters in vector queries" and "Relevance in vector search" (HNSW, exhaustive KNN, parameters).
- Microsoft Learn: "Hybrid search using vectors and full text" and "Relevance scoring in hybrid search using Reciprocal Rank Fusion".
- Microsoft Learn: "Semantic ranking in Azure AI Search", "Return a semantic answer" and "Rewrite queries with semantic ranker".
- Microsoft Learn: "Add scoring profiles to boost search scores".
- Microsoft Learn: "Agentic retrieval overview" and "What is Foundry IQ?".
- Microsoft Learn: "Compress vectors using scalar or binary quantization" and "Service limits in Azure AI Search".
- Microsoft Learn: "Vector search in Azure Cosmos DB for NoSQL" and "Hybrid search in Azure Cosmos DB for NoSQL".
- Microsoft Learn: "Integrated vector store in Azure DocumentDB".
- Microsoft Learn: "How to enable and use pgvector on Azure Database for PostgreSQL" and "DiskANN vector index in Azure Database for PostgreSQL".
- Microsoft Learn: "Vector search and vector indexes in the SQL Database Engine" and "Vector data type".
- Microsoft Learn: "Azure Managed Redis vector search" and "Enable semantic caching for Azure OpenAI APIs in Azure API Management".
- Azure Architecture Center: "Choose an Azure service for vector search".
- Robertson and Zaragoza, "The Probabilistic Relevance Framework: BM25 and Beyond" (2009).
- Malkov and Yashunin, "Efficient and robust approximate nearest neighbor search using Hierarchical Navigable Small World graphs" (2016).
- Subramanya et al., "DiskANN: Fast Accurate Billion-point Nearest Neighbor Search on a Single Node" (2019).
- Cormack, Clarke and Büttcher, "Reciprocal Rank Fusion outperforms Condorcet and individual Rank Learning Methods" (2009).
- Qdrant: [Indexing](https://qdrant.tech/documentation/manage-data/indexing/) and [multitenancy](https://qdrant.tech/documentation/manage-data/multitenancy/) (payload indexes, `is_tenant`)
- Microsoft Learn: [Add semantic ranking](https://learn.microsoft.com/en-us/azure/search/semantic-how-to-query-request), "Expected workloads".
- Microsoft Learn: [Service limits](https://learn.microsoft.com/en-us/azure/search/search-limits-quotas-capacity), "Semantic ranker throttling limits"; [Create a search index](https://learn.microsoft.com/en-us/azure/search/search-how-to-create-search-index) (which field attributes need a rebuild).
