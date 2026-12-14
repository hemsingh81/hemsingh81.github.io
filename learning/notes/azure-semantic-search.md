---
title: Semantic search and vector stores
track: Azure AI Playbook
date: 2026-12-01
summary: Every way to search on Azure, from keyword and vector to hybrid, reranking and scoring profiles, plus an honest comparison of the vector stores on Azure (AI Search, Cosmos DB, DocumentDB, PostgreSQL, Azure SQL and Redis) and how to choose.
---

## In short

**Semantic search** means finding things by **meaning**, not just by matching words. On Azure you can do it in several services, and inside each one you have many knobs: keyword or vector, which algorithm, how to filter, whether to rerank. This page covers **every search option** with a clear rule for when to use it, then compares **every vector store on Azure** so you can pick the right home for your vectors. [Chapter 3](#azure-rag-search) showed one good setup for RAG. This page shows the whole toolbox.

> **Related tracks:** [RAG and LLM Applications: Ch 7 · Hybrid search, query transformation and reranking](#rag-hybrid-rerank); [RAG and LLM Applications: Ch 6 · Embeddings and vector index internals](#rag-embeddings-indexes).

## The hook: the search box that made customers angrier

Monday, 9:05, one week after launch. Nandini opens the new help centre's search dashboard expecting a quiet week. Instead the "did this help?" column is a wall of thumbs-down, and Sameer has forwarded three complaints with the subject line "Is the search box broken?" It isn't broken. It's doing exactly what it was built to do:

1. A customer types **"E07"**, the error code on their display, and gets articles about "error-free operation".
2. A customer types **"my purifier sounds like a coffee grinder"** and gets nothing at all.
3. A customer types **"filter"** and gets 400 results, with a 2023 article about a discontinued model at the top.

Three complaints, three different failures:

- The first is a **vector search** failure: meaning-based search is bad at exact codes.
- The second is a **keyword search** failure: no article uses the words "coffee grinder".
- The third is a **ranking** failure: too many matches, no sense of freshness or product.

> **Aha!** There is no single "best search". Keyword search is a **sniper**: perfect for exact words, useless for paraphrases. Vector search is a **bloodhound**: follows the scent of meaning, but can't read a serial number. Great search uses **both**, then adds a **judge** (a reranker) and **house rules** (filters and boosts). This page is about building that team.

## The search toolbox at a glance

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

Every box is optional except one search method. Let's go through them.

**In plain English:** a search request is a small assembly line. Each station either finds candidates, throws some out, or re-orders what's left. You choose which stations your line needs.

> **Boundary check:** every box you add costs latency, money or both, and each one can only work with what the boxes before it passed along. A reranker can't promote a document that keyword and vector search never found.

## 1. Keyword search (full-text)

### The hook

Keyword search is decades old and still wins every time the user knows the exact word. Error codes, order numbers, model names, part numbers, legal phrases: the sniper never misses these.

### How it works: BM25 in plain words

Azure AI Search scores keyword matches with **BM25**, a formula that rewards three things:

1. **The word appears in the document**, more times is better, but with diminishing returns (ten mentions isn't ten times better than one).
2. **The word is rare across all documents.** Matching "E07" is far more telling than matching "the".
3. **The document isn't padded.** A short article that mentions "rattling" twice beats a 50-page manual that mentions it twice.

**A real-life worked example.** Say the help centre has 20,000 articles (illustrative). "E07" appears in 3 of them; "filter" appears in 6,000. A match on "E07" carries far more weight, which is why "E07 filter" puts the three error-code articles first, even if "filter" appears ten times in a buying guide.

Where the sniper analogy breaks: a sniper sees the target. BM25 sees **terms**, and terms are whatever the analyzer made of the text.

**Edge cases and exceptions:**

- **Hyphenated codes get split.** A general-purpose analyzer can turn "HEPA-13" into "hepa" and "13", which then also match "HEPA-14" and "13 minutes". Keep codes in a field with the `keyword` analyzer, as Section 7 does.
- **Stop words vanish.** A query for "A-55821" may lose the "a" entirely and match on "55821" alone. Usually harmless; check with the Analyze API.
- **Changing an analyzer on an existing field** means a rebuild, because the stored terms were made by the old one.

> **Mini-challenge:** a customer searches "rattles" and finds the "Rattling or grinding noise" article. Another searches "rattly" and gets nothing. Why, and what's the cheapest fix?

<details><summary>Answer</summary>

The English analyzer reduces "rattles" and "rattling" to the same root, but "rattly" isn't a form it knows. Add it to the synonym map with "rattling". Hybrid search would also catch it through the vector half.

</details>

### The knobs

| Knob | What it does | AirPure example | Watch out |
|---|---|---|---|
| **Analyzers** | Break text into searchable terms: lowercase, remove plurals, handle language rules | `en.microsoft` turns "rattling" and "rattles" into the same root | Pick per field and per language; changing it means a rebuild |
| **Custom analyzers** | Your own rules, for example keep "HEPA-13" as one token | Part numbers stay intact | Test with the Analyze API before indexing |
| **Synonym maps** | Treat words as equivalent at query time | "noisy, loud, rattling" ; "purifier, air cleaner" | Keep the list short and reviewed; synonyms can widen results too much |
| **Fuzzy search** | Match close spellings | "purifer\~" finds "purifier" | Needs the full Lucene query syntax; slower |
| **Phrase and proximity** | Words together, or near each other | `"filter light"` | Phrases miss reworded text |
| **Wildcards and prefixes** | Partial matches | `A-558*` | Can be slow on big indexes |
| **Field weights** | Some fields matter more | A title match beats a body match | Set in a scoring profile |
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

> **Try this yourself:** Run `search.analyze_text` (the Analyze API) on "Rattling HEPA-13 filters" with two different analyzers. Look at the tokens each produces. You'll instantly understand why "my search can't find HEPA-13" bugs happen.

## 2. Vector search

### The hook

The bloodhound. It turns the query into an embedding and finds the documents whose embeddings sit nearest on the map of meaning. "Sounds like a coffee grinder" finds "rattling or grinding noise" without sharing a single important word. (All about embeddings themselves: [Embeddings in depth](#azure-embeddings).)

**In plain English:** every article and every query becomes a point on a map, and search returns the articles whose points sit closest to the query's point. No shared words needed.

### Exact vs approximate: the big trade-off

To find the nearest neighbours **exactly**, you'd compare the query to **every** vector. That's fine for 10,000 vectors and painful for 100 million. So vector stores use **approximate nearest neighbour (ANN)** algorithms: they find *almost certainly* the nearest neighbours, much faster.

| Algorithm | How it works (analogy) | Best for | Watch out |
|---|---|---|---|
| **Exhaustive KNN (flat)** | Visit every house on the map and measure the distance | Small collections, gold-standard testing, highly selective filters | Slow and costly as data grows |
| **HNSW** | A multi-level **motorway network**: fast highways first, then local streets down to the right house | Most workloads; very fast queries in memory | Memory hungry; builds take time |
| **IVF** | Divide the map into **districts**, only search the nearest districts | Large collections in some stores | Needs tuning of how many districts to visit |
| **DiskANN** | A clever graph designed to live mostly **on disk**, with compressed vectors in memory | Very large collections at lower memory cost | Availability and status differ by service; check docs |

Here's the motorway network behind HNSW, layer by layer. The `m` and `efSearch` knobs below tune exactly this graph:

```mermaid
flowchart TB
  entry["Query enters at the top"] --> l2["Top layer<br/>few nodes, long links: the motorway"]
  l2 -->|"hop towards the query, then drop down"| l1["Middle layer<br/>more nodes, shorter links"]
  l1 -->|"hop closer, then drop down"| l0["Bottom layer<br/>every vector: the local streets"]
  l0 --> nn["Nearest neighbours<br/>almost certainly the true ones"]
```

> **Aha!** **Recall** is the price of speed. If the exact top 10 contains ten documents and your ANN search returns nine of them, its recall is 90%. Every ANN knob is a dial between **"faster"** and **"finds more of the true neighbours"**.

> **Boundary check:** ANN misses are **silent**. Nothing in the response says "I skipped the best match". At 10,000 chunks, exhaustive search is often fast enough and exact; ANN earns its keep in the hundreds of thousands and up. Measure before choosing.

### HNSW knobs (as named in Azure AI Search)

| Parameter | Meaning | Turn it up for | Cost |
|---|---|---|---|
| `m` | Links per node in the graph | Better recall | More memory, slower builds |
| `efConstruction` | How hard the builder searches when adding a node | A better graph | Slower indexing |
| `efSearch` | How many candidates a query keeps in mind | Better recall at query time | Slower queries |
| `metric` | `cosine`, `dotProduct`, `euclidean` (or `hamming` for binary) | Match your embedding model | Wrong metric = wrong results |

Azure AI Search has sensible defaults for these. Change them only after measuring recall on your own queries, and remember that a few settings need an index rebuild.

> **Try this yourself:** Run 50 queries with `exhaustive=True` (exact KNN) and again with HNSW. Compare the top 10 for each query. The overlap is your real recall. If it's above 95%, leave the defaults alone and spend your energy elsewhere.

> **Mini-challenge:** recall against exhaustive KNN is 88%. A colleague wants to double `m`. Which knob do you try first, and why?

<details><summary>Answer</summary>

`efSearch`: it's a query-time setting, cheap to try and easy to undo. `m` changes the graph itself, costs memory and needs a rebuild. Raise `efSearch`, re-measure recall and latency, and only then consider rebuilding.

</details>

### Vector search with filters: pre vs post

Filters and ANN don't naturally get along. Imagine a graph of 1 million vectors where only 2,000 belong to the "AirPure 300".

| Mode | What happens | Risk |
|---|---|---|
| **Pre-filter** (Azure AI Search default) | Apply the filter first, then search among what's left | Slightly slower, but you get your full *k* results |
| **Post-filter** | Search first, then drop results that fail the filter | You ask for 10, the top 10 were mostly other products, you get 2 |

The same 1 million vectors both ways, asking for 10 results:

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

> **Watch out!** With very selective filters (one customer's documents, one product among thousands), check that you still get enough results. Pre-filtering is the safe default. For tiny filtered sets, exhaustive KNN on just those documents can be faster and exact.

**Edge cases and exceptions:**

- **pgvector's HNSW index filters after the index scan**, from a candidate list sized by `hnsw.ef_search` (40 by default). A selective `WHERE` can leave you with three rows when you asked for ten. Newer pgvector versions add iterative index scans; check which version your server runs.
- **A filter on a field that isn't `filterable`** is rejected outright, which is the good failure. The bad one is filtering on the wrong field, such as a display name instead of the product id.

### Multi-vector and multi-field queries

You can send **more than one vector query** in a single request: for example, one against `title_vector` and one against `content_vector`, or a text query plus an image query. Each can have a **weight**, and results are fused. Use it when items have several meaningful parts, like a product with a name, a description and a photo.

> **Boundary check:** weights are relative nudges inside the fusion, not percentages. Weighting the title at 0.5 doesn't mean "half as important"; measure the ranking with and without it. Each extra vector query also adds query-time work.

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

### The hook

What if the sniper and the bloodhound hunted together? That's hybrid search: run keyword **and** vector search in one request, then merge the two ranked lists.

The merge uses **Reciprocal Rank Fusion (RRF)**, which [Chapter 3](#azure-rag-search) explains with the talent-show judges analogy: it combines **ranks**, not raw scores, because BM25 scores and vector similarities live on different scales.

| Query | Keyword alone | Vector alone | Hybrid |
|---|---|---|---|
| "E07" | Finds it | Misses | Finds it |
| "sounds like a coffee grinder" | Misses | Finds it | Finds it |
| "E07 grinding noise after delivery" | Partial | Partial | Best of both |

> **Aha!** Hybrid is the closest thing search has to a free lunch. For most business content, it beats either method alone. Make it your default, and only drop to one method when your eval shows a reason.

> **Boundary check:** the lunch isn't quite free. Vector search always returns its `k` neighbours, relevant or not, so for an exact-code query its half of the fusion is mostly noise. ([Chapter 3, Step 7](#azure-rag-search/h-step-7-the-query-modes-four-ways-to-search) works the RRF sums by hand.)

> **Mini-challenge:** for "E07", the keyword half ranks the right article 1st. The vector half ranks an unrelated "error-free operation" article 1st and the right one nowhere. With RRF's constant of 60, which comes out on top?

<details><summary>Answer</summary>

Neither: both score 1/61, a tie. Something else must break it: the semantic ranker, a higher weight on the keyword-friendly `error_codes` field, or a lower `weight` on the vector query for code-shaped input. That's why the walkthrough in Section 7 doesn't rely on fusion alone.

</details>

## 4. Reranking: the expert second opinion

### The hook

Fast search methods are like a **recruiter scanning CVs**: quick and decent, but shallow. A **reranker** is the **hiring manager**: slower, more careful, and only reads the shortlist. You get speed from the first and judgement from the second.

| Option | How it works | Best for | Watch out |
|---|---|---|---|
| **Azure AI Search semantic ranker** | A Microsoft language model re-reads the top results (up to 50) with the query and re-orders them; gives a **reranker score from 0 to 4**, plus **captions** and **answers** | Almost any text search on Azure AI Search; one setting to turn on | Adds some latency and has its own billing; check language support |
| **Rerank models in the Foundry catalogue** (for example Cohere Rerank v4.0, `-pro` or `-fast`) | You send the query and candidate passages; it returns relevance scores | Stores without a built-in reranker (PostgreSQL, Cosmos DB, SQL); multilingual needs | One more API call; check catalogue availability |
| **A chat model as judge** | Ask a small chat model "which of these passages answer the question?" | Very specialised relevance rules | Slowest and most expensive; easy to overuse |
| **Your own trained reranker** | A cross-encoder fine-tuned on your click or label data | Big search products with lots of feedback | A real ML project |

Where the recruiter analogy breaks: a hiring manager can ask for more CVs. A reranker can't. If the right article isn't in the top 50 it receives, it stays invisible.

**A real-life worked example.** For "my purifier sounds like a coffee grinder" (illustrative scores):

| Article | Hybrid rank | Reranker score | Final rank |
|---|---|---|---|
| Rattling or grinding noise | 4 | 3.4 | 1 |
| How loud is turbo mode? | 1 | 1.6 | 2 |
| Coffee-scented filter add-on | 2 | 0.3 | 3 |

The keyword match on "coffee" no longer wins.

> **Boundary check:** the semantic ranker reads only a limited slice of each result's prioritised fields (check the current token limits), so put the text that matters in the title and the start of the content. It also adds a step to every query, so skip it where an exact keyword match is already decisive.

> **Mini-challenge:** to save latency, a developer sends only the top 5 hybrid results to the semantic ranker instead of 50. Recall@5 drops. Why?

<details><summary>Answer</summary>

The ranker can only re-order what it's given. The "rattling" article sat 4th in the example above, but for other queries the right article sits 12th or 30th in hybrid order, and the ranker used to lift it into the top 5. Give it a deep enough candidate list.

</details>

### Captions and answers: search that talks back

With the semantic ranker on, Azure AI Search can return:

- **Captions:** the most relevant sentence or two from each result, with key phrases highlighted. Perfect for a results page.
- **Answers:** when a result contains a direct answer, Search pulls it out ("The fan and motor are covered for 2 years from delivery"). This is **extractive**: it quotes your content, it doesn't generate new text.

> **Aha!** Captions and extractive answers give you **80% of the "AI answer" experience with zero generation**, zero hallucination risk and a fraction of the cost. For a help-centre search box, that's often all you need.

> **Boundary check:** an extractive answer appears only when one passage states the answer directly. "Can I return a rattling unit after 40 days?" needs the warranty **and** the returns rule together; captions can show both passages, but combining them is generation, which is [Chapter 3](#azure-rag-search)'s job.

## 5. Scoring profiles and boosts

### The hook

Back to complaint number three: "filter" returned a 2023 article about a discontinued model. The content matched, but the business rules didn't.

**Scoring profiles** let you nudge rankings with house rules:

| Function | What it boosts | AirPure use |
|---|---|---|
| **Text weights** | Matches in certain fields | Title matches count three times as much as body matches |
| **Freshness** | Newer documents | Articles updated in the last 12 months rise |
| **Magnitude** | A number, like popularity or rating | Articles with more "this helped" votes rise |
| **Tag** | Documents whose tags match tags you pass in | Boost articles tagged with the customer's own product |
| **Distance** | Geographic closeness | Nearest service centre |

> **Watch out!** Boosts **nudge**; filters **decide**. Never use a boost for something that must be true, like "only show published articles" or "only show documents this user may see". Those are filters, and access rules always come from the user's session, never from the query text.

How boosts interact with hybrid and semantic ranking depends on your API version and settings. Test the final ranking, not each piece in isolation.

**The everyday analogy:** a supermarket puts this week's bread at eye level. That's a boost. Taking out-of-date milk off the shelf is the law. That's a filter.

**Edge cases and exceptions:**

- **Freshness punishes evergreen pages.** The warranty policy hasn't changed in 18 months, so a 365-day freshness boost quietly sinks it below newer blog posts. Boost freshness on `doc_type` values that age, or use a "reviewed" date instead of "updated".
- **Magnitude boosts need a sensible range.** One viral article with 40,000 votes can flatten every other score. Cap or bucket the value before indexing.

> **Mini-challenge:** the discontinued 2023 article still appears for "filter", now in 4th place. Should a stronger boost push it lower?

<details><summary>Answer</summary>

No. If customers must never see discontinued products, that's a rule, so it's a filter: `status eq 'published'`, with the article marked retired at the source. Boosts can only nudge; something nudged can always come back.

</details>

## 6. Query rewriting and expansion

### The hook

Users type badly. "purifer noisey after delivry". Short. Misspelled. Vague. Rewriting the query before searching fixes a surprising amount.

| Technique | What it does | Cost | Best for |
|---|---|---|---|
| **Spelling correction** | Fixes typos | Tiny | Every consumer search box |
| **Synonym maps** | Adds equivalent words at query time | Tiny | Known vocabulary ("air cleaner" = "purifier") |
| **Generative query rewriting** | A model writes several better versions of the query | A small model call | Short or vague queries; Azure AI Search offers this alongside the semantic ranker (check status) |
| **Multi-query** | Search with several rewrites, merge the results | Several searches | Broad questions |
| **HyDE** | Search with a model-written fake answer | A model call | Very short questions (see [Embeddings in depth](#azure-embeddings)) |
| **Conversation condensing** | Turn "and what about the filter?" into a standalone question using chat history | A small model call | Chat and copilots (see [RAG patterns](#azure-rag-patterns)) |
| **Agentic retrieval** | A model plans several sub-queries, runs them and merges results | Several calls | Complex, multi-part questions |

**Agentic retrieval** is what **Foundry IQ** knowledge bases on Azure AI Search do: they plan sub-queries, search one or more knowledge sources and return merged, cited results. Core capabilities are generally available in recent REST API versions, with some features still in preview. [Chapter 3](#azure-rag-search) shows how it fits into RAG.

**The everyday analogy:** a good shop assistant hears "the thingy that goes in the air machine" and fetches a filter. Where the analogy breaks: the assistant asks before guessing. A rewriter just guesses, and you only see its guess in your logs.

> **Boundary check:** rewriting can change meaning. "Fan not covered?" rewritten as "fan warranty coverage" drops the negation; "A-55821" "corrected" to something else is a disaster. Never rewrite codes, ids or quoted phrases, and log the original and the rewrite side by side.

> **Mini-challenge:** the query is "purifer noisey after delivry". Which technique do you try first?

<details><summary>Answer</summary>

Spelling correction: almost free, and it turns this into "purifier noisy after delivery", which synonyms then widen to "rattling". Hybrid search is fairly forgiving of typos already, because the vector half sees the meaning. Save generative rewriting for queries that are vague, not just misspelled.

</details>

## 7. A full walkthrough: the AirPure help-centre search box

Let's fix all three complaints from the hook with **search only, no generation**.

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

> **Watch out!** The vectorizer's `dimensions` must match how you embedded the documents (here 1,024). If documents were embedded at 1,024 and queries at 3,072, the service will refuse the query, which is the *good* outcome. The bad outcome is two indexes built with different settings that nobody notices. Store the embedding settings next to the index name in one config.

> **Boundary check:** `default_scoring_profile` applies the freshness boost to **every** query, including searches for the 18-month-old warranty policy. A default is convenient; just know it's on.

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
| "E07" returned unrelated articles | An `error_codes` field with the `keyword` analyzer and a high text weight; keyword half of hybrid |
| "Coffee grinder" returned nothing | The vector half of hybrid, plus synonyms for "grinding" |
| "Filter" returned an old article first | A product filter from the customer's account, plus the freshness boost and the semantic ranker |

> **Mini-challenge:** Add a "Did this help?" button. Log the query, the clicked result's id and the vote (no personal data). After a month, you'll have a free evaluation dataset of real queries and good answers.

**Edge cases and exceptions:**

- **Customers who own two products.** A single `product eq` filter hides half their answers. Use `search.in(product, 'AirPure 300,AirPure 200', ',')` built from the account.
- **Anonymous visitors** have no product, so `help_search` correctly skips the filter. Make sure the freshness boost and the semantic ranker still keep discontinued pages out of the top, which only the `status` filter guarantees.

## 8. Vector stores on Azure: which home for your vectors?

### The hook

"Which vector database should we use?" is one of the most argued-about questions in AI. On Azure, here's the honest answer: **the best vector store is often the database you already run**, unless search quality is the product, in which case it's a search engine.

### The big comparison

| Store | Search types | Vector index options | Built-in reranking | Pick it when… | Watch out |
|---|---|---|---|---|---|
| **Azure AI Search** | Keyword (BM25), vector, hybrid, semantic ranker, agentic retrieval | HNSW, exhaustive KNN; scalar and binary quantization | **Yes** (semantic ranker) | Search quality matters most; documents from many sources; you want indexers, skillsets and Foundry IQ | Another service to run and pay for; data is copied in |
| **Cosmos DB for NoSQL** | Vector, full-text (BM25) and hybrid with RRF, GA since May 2025 | flat, quantizedFlat, DiskANN | No (use a catalogue reranker) | Your app data already lives in Cosmos DB; you want vectors **next to** the operational data, at global scale | quantizedFlat and DiskANN need at least 1,000 vectors; DiskANN shines above about 50,000 vectors per physical partition |
| **Azure DocumentDB** (formerly Cosmos DB for MongoDB vCore) | Vector, text | IVF, HNSW, DiskANN (check docs) | No | Your team speaks MongoDB | Feature set differs from Cosmos DB for NoSQL; check carefully |
| **Azure Database for PostgreSQL** | Vector (pgvector), full-text (PostgreSQL), hybrid with SQL | HNSW, IVFFlat (pgvector); DiskANN (pg_diskann) | No (use a catalogue reranker) | Relational data with joins; you love SQL; one database for everything | You build hybrid fusion and reranking yourself |
| **Azure SQL Database** | Vector, full-text, hybrid with T-SQL | Native vector type and distance functions; DiskANN vector index (GA in Azure SQL Database; preview in SQL Server 2025) | No | .NET and SQL Server shops; vectors next to transactional tables | Newest of the options; check feature status per region |
| **Azure Managed Redis** | Vector, tag and numeric filters | FLAT, HNSW | No | Ultra-low latency, **semantic caching**, short-lived data | Memory cost; not a long-term system of record |
| **Fabric / OneLake** | Via Azure AI Search or Foundry IQ knowledge sources | Through the search layer | Through AI Search | Your knowledge already lives in Fabric | Usually indexed into AI Search rather than searched directly |

> **Aha!** Notice the pattern: **Azure AI Search is a search engine that stores data; the others are databases that can search.** If search quality, ranking, captions and connectors matter most, choose the search engine. If keeping vectors next to your live data and transactions matters most, choose the database.

> **Boundary check:** "use the database you already run" stops being right when search becomes heavy enough to hurt the transactions, when you need connectors to many sources, or when ranking quality is the product. A search-heavy help centre on the orders database can slow checkout at the busiest hour.

> **Mini-challenge:** AirPure wants "similar past tickets" for Sameer. The tickets live in Cosmos DB for NoSQL, and must be deleted within days of an erasure request. Where do the vectors go?

<details><summary>Answer</summary>

Next to the tickets, in Cosmos DB, using its vector index. Deleting a ticket deletes its vector in the same operation, so there's no second copy to chase. The help-centre articles still live in Azure AI Search, because there ranking quality is the product.

</details>

Here's that pattern as a map. The placements are judgement calls from the table above, not measurements:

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

You've seen it all over this page and in [Chapter 3](#azure-rag-search). It's the most complete search option: every query mode, the semantic ranker, quantization, indexers that pull from Blob Storage, SQL, Cosmos DB, OneLake and more, and **Foundry IQ** knowledge bases for agents.

**Pick it when:** the main job is "find the right content", you have documents from many sources, or you want the richest ranking with the least custom code.

> **Boundary check:** it's a **copy**. Indexers keep it in step on a schedule, which means it's always slightly behind the source, and deletes need deletion detection or your own clean-up.

### Cosmos DB for NoSQL

Cosmos DB stores vectors as a property of your JSON documents. You declare a **vector embedding policy** (path, dimensions, distance) and a **vector index** in the indexing policy, then query with `VectorDistance()`.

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
| **quantizedFlat** | Exact-style scan over compressed vectors | Medium sets; needs at least 1,000 vectors |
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

Cosmos DB for NoSQL also offers **full-text search** and **hybrid search** that fuses vector and full-text ranks with RRF in a query. Full-text and hybrid search went GA in May 2025; check Microsoft Learn for current limits.

**Pick it when:** the copilot's data (orders, tickets, chat history) already lives in Cosmos DB and you want vectors right beside it, with Cosmos DB's global distribution and scale.

**Edge cases and exceptions:**

- **Cross-partition vector queries fan out** to every physical partition and cost request units on each. If most queries are "within one customer" or "within one product", choose a partition key that makes them single-partition.
- **The vector policy is part of the container's design.** Plan dimensions and distance function up front, and check the current docs for which parts can be changed later.

### Azure DocumentDB (formerly Cosmos DB for MongoDB vCore)

If your team thinks in MongoDB, this gives you vector search inside aggregation pipelines, with vector index kinds including IVF, HNSW and DiskANN (check which are available for your tier).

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

**Pick it when:** you're already on MongoDB-style APIs and want to stay there.

> **Boundary check:** "MongoDB-compatible" isn't "identical". Vector stage names, index kinds and filter support differ from MongoDB Atlas and from Cosmos DB for NoSQL, so samples from elsewhere often need changes.

### Azure Database for PostgreSQL

PostgreSQL with **pgvector** is the "one database for everything" favourite. Add the **pg_diskann** extension for DiskANN indexes on large data, and the **azure_ai** extension can even call Azure OpenAI from SQL.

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

Hybrid in PostgreSQL means **you** write the fusion: run the vector query and the full-text query, then merge by rank (RRF) in SQL or in Python:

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

**Pick it when:** your data is relational, you need joins ("chunks for products this customer owns"), and you'd rather run one well-known database than two services.

> **Boundary check:** an approximate index trades recall for speed here too, and the filter caveat from "pre vs post" applies: with `WHERE product = 'AirPure 300'` on a large table, check that you still get five rows back. The `azure_ai` extension makes calls from SQL easy, which also makes it easy to put a slow model call inside a transaction; keep embedding outside the hot path.

### Azure SQL Database

Azure SQL now has a native **vector data type** and functions like `VECTOR_DISTANCE`, so .NET and SQL Server teams can keep vectors right next to their tables. A **DiskANN-based vector index** is available for approximate search at scale; it is GA in Azure SQL Database (and still preview in SQL Server 2025), with insert, update and delete supported; check Microsoft Learn for current limits.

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

**Pick it when:** your system of record is SQL Server or Azure SQL, your team writes T-SQL and C#, and you want vectors under the same security, backup and governance as the rest of your data.

> **Boundary check:** the sample query is **exact**: it computes the distance to every row that passes the `WHERE`. That's fine for thousands of chunks per product and a full scan at millions. Move to the vector index when the table grows, and re-measure recall when you do.

### Azure Managed Redis

Redis keeps everything in memory, so lookups are extremely fast. It supports vector fields with FLAT and HNSW indexes plus tag and numeric filters.

Its killer use in AI apps is the **semantic cache**: store "question vector → answer" for recent questions, and serve near-identical questions instantly. Azure API Management's semantic caching policies for Azure OpenAI use Redis for exactly this (see [Chapter 6](#azure-production)).

Here's one semantic-cache lookup in time order:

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

**Pick it when:** you need a cache or very hot, short-lived data. Don't make it your only copy of the knowledge base.

**Edge cases and exceptions:**

- **A loose similarity threshold serves the wrong answer.** "Warranty for the AirPure 200?" sits very close to "warranty for the AirPure 300?". If the cache treats them as the same question, the customer gets the 300's answer. Tighten the threshold and include the product in the cache key.
- **Stale answers outlive the policy.** When the returns policy changes, cached answers don't. Give entries a short time to live and clear the cache on policy changes.

### Fabric and OneLake

If your knowledge already lives in Microsoft Fabric, you usually don't search it directly for RAG. Index it into Azure AI Search, or connect it as a **knowledge source** for a Foundry IQ knowledge base, and search there.

> **Real-world scenario (illustrative):** A team on PostgreSQL starts a second service just for vectors, then spends weeks keeping the two in sync: deleted products still show up in search, and permissions drift. Moving the vectors into PostgreSQL with pgvector removes the sync job entirely. A different team, building a public help centre over 20,000 documents in four languages, does the opposite and moves to Azure AI Search for the semantic ranker and analyzers. Both are right for their situation.

## 9. Running search in production

### Sizing Azure AI Search

Azure AI Search capacity comes in **tiers**, and within a tier you add:

- **Partitions** for **storage** (and indexing throughput). More vectors or documents → more partitions.
- **Replicas** for **query throughput** and **availability**. Microsoft's SLA for queries needs at least **two replicas**, and for queries plus indexing at least **three**.

Vector storage has its **own quota per partition**, which depends on the tier. Compression (fewer dimensions, quantization, dropping the original vectors) is the cheapest way to fit more. Use the Azure pricing calculator and the service limits page for real numbers, and check your index's vector usage in the portal.

**A real-life worked example.** The help centre has 20,000 articles cut into about 100,000 chunks (illustrative). At 1,024 dimensions and 4 bytes each, that's 100,000 × 4 KB ≈ 410 MB of raw vectors. Scalar quantization to `int8` keeps one byte per dimension: about 100 MB, plus graph overhead. That decides how many partitions you need far more than the text does ([Embeddings in depth: storage maths](#azure-embeddings/h-7-storage-maths-compression-and-quantization)).

> **Boundary check:** replicas don't add storage, and partitions don't add availability. A busy but small index needs replicas; a quiet but huge one needs partitions.

### Latency budgets

| Step | Typical contribution | How to trim it |
|---|---|---|
| Embedding the query | Tens to a few hundred ms | Use the built-in vectorizer; cache query vectors for repeated queries |
| Keyword + vector search | Usually milliseconds to tens of ms | Right tier, enough replicas, compression |
| Semantic ranker or rerank model | Adds a noticeable step | Rerank fewer candidates; skip it for exact-code queries |
| Query rewriting | A model call | Only for short or vague queries |

> **Watch out!** Measure the **whole** search path, end to end, at your busiest hour. The slowest step is rarely the one you suspect.

**A real-life worked example.** An illustrative budget for the help-centre box, measured at the Monday peak: query embedding 60 ms, hybrid search 35 ms, semantic ranker 180 ms, network and app 45 ms. Total 320 ms. The ranker is over half of it, which is why "skip it for exact-code queries" is on the list above.

### Security

- **Keyless access** with Microsoft Entra ID and roles (Search Index Data Reader for apps, Search Index Data Contributor for ingestion).
- **Private endpoints** so the search service isn't reachable from the internet.
- **Document-level security:** store allowed groups on each document and filter by the **user's groups from their session**, as in [Chapter 3](#azure-rag-search). Azure AI Search also has newer native options for Entra-based document permissions; check their status before relying on them.
- In databases (PostgreSQL, SQL, Cosmos DB), use the database's own **row-level security** or partition design, and never build filters from text the model wrote.

> **Boundary check:** security trimming protects **results**, not everything around them. Facet counts, autocomplete suggestions, a semantic cache and query logs can all reveal that a staff-only document exists. Check each of them as a customer.

### Measuring search quality

You can't improve what you don't measure. Five numbers, in plain words:

| Measure | Question it answers | Simple example |
|---|---|---|
| **Recall@k** | "Is a right answer anywhere in the top *k*?" | Right chunk in the top 5 for 47 of 50 questions = 94% |
| **MRR** (mean reciprocal rank) | "How high is the **first** right answer, on average?" | 1st place scores 1, 2nd scores 0.5, 3rd scores 0.33; average them |
| **NDCG** | "Are the **best** answers near the top, allowing several right answers of different quality?" | Rewards a great answer at #1 more than at #4 |
| **Zero-result rate** | "How often do users get nothing?" | Spot missing content and missing synonyms |
| **Click-through and "did this help?"** | "Do real users find what they need?" | The most honest signal you'll ever get |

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

> **Try this yourself:** Pull last week's 100 most common search queries and the top 20 queries that returned **zero results**. The zero-result list is a to-do list: missing articles, missing synonyms, missing error codes.

> **Mini-challenge:** three labelled queries return their first right answer at ranks 1, 4 and nowhere in the top 10. What's MRR, and what's recall@5?

<details><summary>Answer</summary>

MRR = (1 + 0.25 + 0) / 3 ≈ 0.42. Recall@5 = 2/3 ≈ 0.67. Two of three are found, but one is too low on the page to be read.

</details>

## 10. Pitfalls hall of fame

| Pitfall | What happens | Fix |
|---|---|---|
| **Vector-only search for codes and ids** | "E07" and "A-55821" go missing | Hybrid search; a keyword-analysed field for codes |
| **Keyword-only search for help content** | Paraphrased questions find nothing | Hybrid search |
| **Forgetting `filterable`** | You can't filter by product later without a rebuild | Design metadata up front; version index names |
| **Post-filtering a selective filter** | You ask for 10 results and get 2 | Pre-filter (the default) or exhaustive search on the subset |
| **Tuning HNSW before measuring** | Hours spent, nothing improved | Compare with exhaustive KNN first; tune only if recall is low |
| **Boosts used as rules** | An unpublished or forbidden document still appears | Rules are filters; boosts only nudge |
| **Two copies of the truth** | Search returns deleted or changed data | Delete and update chunks in the same job that changes the source; or keep vectors in the source database |
| **No query logs** | No idea what users search for | Log queries (no personal data), clicks and zero-result queries |
| **Choosing a store by hype** | A new service to run, sync and secure | Start from where your data and skills already are |

## Where the AirPure Support Copilot stands now

- The **help-centre search box** uses Azure AI Search with hybrid search, synonyms, a keyword field for error codes, the semantic ranker with **captions and extractive answers**, a product filter and a freshness boost. No generation needed.
- The **Copilot's RAG** uses the same index with access-group filters ([Chapter 3](#azure-rag-search)).
- **Order and ticket history** stay in their operational database, with vectors next to them for "similar past tickets", so there's no second copy to keep in sync.
- A **Redis semantic cache** behind API Management answers the most repeated general questions instantly.
- Search quality is tracked weekly: **recall@5, MRR, zero-result rate and "did this help?" votes**.

Now that you can find anything, see every way to turn search into answers in [RAG patterns](#azure-rag-patterns).

## Mini-challenges

1. **Sniper vs bloodhound.** Run "E07", "coffee grinder noise" and "warranty for a fan that rattles after delivery" in keyword, vector and hybrid modes. Fill in a 3 × 3 table of which mode found the right article.
2. **Recall check.** For 50 queries, compare HNSW results with `exhaustive=True`. What's your real recall? Is any HNSW tuning needed?
3. **Filter trap.** Filter to one tiny product line (5 documents out of 50,000) and ask for 10 results. Do you get them? Try pre- and post-filtering.
4. **Store swap.** Put the same 1,000 chunks in Azure AI Search and in PostgreSQL with pgvector. Implement RRF hybrid in PostgreSQL. Compare recall@5 and the amount of code you wrote.
5. **Zero-result hunt.** Write ten realistic misspelled or vague queries. How many return nothing? Fix them with synonyms, a suggester or query rewriting.

### Check yourself

1. Why does keyword search find "E07" when vector search misses it?

<details><summary>Answer</summary>

"E07" is a rare, exact term, which BM25 rewards heavily. An embedding captures meaning, and a code has very little of it to capture.

</details>

2. What does RRF combine, and why not raw scores?

<details><summary>Answer</summary>

Ranks. BM25 scores and vector similarities live on different scales, so adding them is meaningless.

</details>

3. What's the difference between a filter and a boost?

<details><summary>Answer</summary>

A filter decides what may appear; a boost nudges the order of what's left. Rules, including access rules, are always filters.

</details>

4. When would you choose PostgreSQL with pgvector over Azure AI Search, and when the reverse?

<details><summary>Answer</summary>

pgvector when the data is relational, lives in PostgreSQL already and needs joins. Azure AI Search when ranking quality, captions, connectors and many sources matter most.

</details>

5. You ask for 10 results with a filter that matches 5 documents out of 50,000 and get 2 back. What happened?

<details><summary>Answer</summary>

The filter ran after an approximate search (post-filtering), so most of the top candidates were thrown away. Pre-filter, or run exhaustive search on the small subset.

</details>

6. A semantic cache answers "warranty for the AirPure 200?" with the 300's answer. What do you change?

<details><summary>Answer</summary>

Tighten the similarity threshold and put the product in the cache key. Questions that depend on who asks, or on which product, shouldn't share entries.

</details>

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
