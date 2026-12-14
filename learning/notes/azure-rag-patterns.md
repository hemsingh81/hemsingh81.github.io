---
title: RAG patterns · every type of RAG system
track: Azure AI Playbook
date: 2026-12-01
summary: The complete catalogue of RAG designs, from naive RAG to query rewriting, HyDE, parent-child chunks, reranking, conversational, agentic, corrective, GraphRAG, text-to-SQL, multimodal and long-context options, each with when it wins, what it costs, how to build it on Azure and how to measure it.
---

## In short

[Chapter 3](#azure-rag-search) built one solid RAG system: structure-aware chunks, hybrid search, the semantic ranker and citations checked in code. That baseline answers most questions well. **This page is the catalogue of everything else**: roughly thirty RAG patterns, grouped by *where* in the pipeline they plug in. For each one you get the idea in one picture, when it wins, what it costs you in time and money, how to build it on Azure, and how to prove it helped. The golden rule never changes: **add a pattern only when a measured symptom asks for it.**

> **Related tracks:** [RAG and LLM Applications: Ch 8 · Agentic RAG, corrective RAG, Self-RAG and GraphRAG](#rag-agentic-graphrag); [RAG and LLM Applications: Ch 5 · Chunking strategies and metadata enrichment](#rag-chunking).

## The hook: the bot that passed the demo and failed on Tuesday

The AirPure Support Copilot from Chapter 3 aced its demo. "How often do I change the filter?" Perfect answer, perfect citation. The team celebrated.

Then real customers arrived. Tuesday of launch week, 10:20 a.m.: Sameer has the escalation queue open, and it's filling with transcripts where the copilot said "I couldn't find that" to questions he could answer in his sleep. Nandini leans over his shoulder, scrolls, and says, "It isn't wrong. It's lost." Real customers don't ask demo questions:

- *"It's doing that thing again."* (What thing? It was in the message three turns ago.)
- *"Is the 300 quieter than the 500, and can I swap my filter between them?"* (Two products, two questions, one sentence.)
- *"What are customers complaining about most this month?"* (No single chunk contains that answer. It's spread across 4,000 tickets.)
- *"How many replacements did we send to Germany in March?"* (That answer lives in a database, not a document.)
- *"Here's a photo of the error light. What does it mean?"* (There are no words in a photo.)

Every one of these broke the baseline, and **not one of them is fixed by a better prompt**. Each needs a different RAG *pattern*. That's what this page is: a toolbox, with a label on every drawer saying which problem it fixes.

> **Aha!** RAG isn't one technique. It's a **pipeline with five places you can make it smarter**: the question, the shelf (index), the search, the clean-up after search, and the answer. Almost every famous RAG paper or product feature is just a clever trick at one of those five places. Once you see the five places, the zoo of acronyms (HyDE, CRAG, RAG-Fusion, GraphRAG...) becomes a simple map.

## The map: where each pattern plugs in

```mermaid
flowchart TB
  Q["1 · The question<br/>rewrite, expand, decompose, extract filters"] --> IDX["2 · The shelf<br/>parent-child, sentence window, context headers,<br/>summaries, hypothetical questions, multi-vector"]
  IDX --> S["3 · The search<br/>keyword, vector, hybrid, graph, SQL, web"]
  S --> P["4 · After the search<br/>rerank, compress, dedupe, reorder"]
  P --> G["5 · The answer<br/>bind citations, grade, critique, retry"]
  G --> CTRL["Control loop on top<br/>conversational, agentic, corrective, self-checking"]
  CTRL -.->|"search again"| Q
```

Read the rest of this page with that picture in mind. When something goes wrong, first ask **which of the five places failed**, then open the matching drawer.

> **Watch out!** If you built anything on **Azure OpenAI "On Your Data"** (the `data_sources` option on chat completions, a.k.a. "Azure OpenAI with your data"), it was **retired on 14 October 2026**. Your Azure AI Search index still exists, but the managed ingestion and the built-in answer generation are gone. The replacement paths are a **Foundry IQ knowledge base** (optionally behind Foundry Agent Service) or **classic, app-managed RAG** like Chapter 3. Neither is a drop-in copy of the old feature, so plan a small migration and re-run your evaluation set after it.

## Pattern 0: naive RAG, the honest starting point

Naive RAG is the textbook version from the original RAG paper's family: **embed the question, fetch the top k chunks by vector similarity, paste them into the prompt, generate.**

```mermaid
flowchart TB
  Q["Question"] --> E["Embed the question"]
  E --> V["Vector search, top k"]
  V --> PR["Paste chunks into the prompt"]
  PR --> A["Generate the answer"]
```

| | |
|---|---|
| **Wins when** | Prototyping; small, clean, single-topic document sets |
| **Fails when** | Exact codes ("E07"), part numbers, compound questions, follow-ups, anything needing more than one chunk |
| **Cost / latency** | The cheapest possible |
| **On Azure** | Azure AI Search vector query, or even an in-memory list for a demo |

> **Aha!** Chapter 3's baseline is already **two big steps past naive**: it adds **hybrid** search (keywords catch "A-55821" and "E07") and the **semantic ranker** (an expert second opinion on the top 50). If you skipped those, do them first. They're the best value-for-effort upgrades in all of RAG.

**The everyday analogy:** asking a question in a library by grabbing the five books physically nearest to where you're standing. If you happen to be in the right aisle, it works beautifully. Where the analogy breaks: vector search does "stand" near the right topic most of the time, which is exactly why naive RAG demos so well and fails so quietly on the rest.

> **Boundary check:** naive RAG has no notion of "nothing relevant": it always returns k chunks, so the model always gets something to answer from. Without a relevance threshold, every unanswerable question becomes a confident invention.

Everything below assumes you start from the Chapter 3 baseline: `retrieve(question, user_groups)` returning reranked chunks, and `answer()` producing a grounded, citation-checked result. The snippets reuse the `llm()` and `settings()` helpers from [Chapter 2](#azure-workbench).

---

## Part 1: Fix the question before you search (pre-retrieval)

Customers ask questions the way people talk: vague, compound, full of "it" and "that thing". Search engines want crisp, specific, self-contained queries. The patterns in this part **translate** human questions into good searches.

> **Aha!** Think of a great hotel concierge. A guest says, "Somewhere nice for tonight, not too far, my wife hates fish." The concierge doesn't type that into a search box. They **rewrite** it: "Romantic restaurants within 1 km, vegetarian-friendly, open after 8 pm." Pre-retrieval patterns are your concierge.

### 1. Query rewriting

**The idea:** a small, fast model rewrites the user's question into a clean search query: fixing typos, expanding abbreviations, adding the product name, removing chatter.

*"filtr chnage how offten for the 3oo??"* becomes *"AirPure 300 filter replacement interval"*.

```python
# Shape only: check names against the SDK version you install.
REWRITE_SYSTEM = (
    "Rewrite the customer's message as one short search query for an AirPure "
    "product knowledge base. Fix spelling, expand abbreviations, keep product "
    "names, error codes and order numbers exactly. Output only the query."
)

def rewrite(question: str) -> str:
    r = llm().chat.completions.create(
        model=settings().small_deployment, temperature=0, max_tokens=60,
        messages=[{"role": "system", "content": REWRITE_SYSTEM},
                  {"role": "user", "content": question}])
    return r.choices[0].message.content.strip()
```

| | |
|---|---|
| **Wins when** | Messy, typo-heavy, chatty input; mobile users; non-native speakers |
| **Cost / latency** | One small-model call, usually a few hundred milliseconds |
| **On Azure** | A small model deployment in Foundry. Azure AI Search also offers **generative query rewriting** as part of semantic ranking, which creates several rewrites server-side; check whether it's GA or preview in the API version you target |
| **Measure** | Recall@5 on a "messy questions" slice of your eval set, with and without the rewrite |

> **Watch out!** Rewriters love to "helpfully" change exact strings. If "A-55821" becomes "order A55821", keyword search misses it. Tell the rewriter to keep codes verbatim, and search with **both** the original and the rewritten text (keyword on the original, vector on the rewrite works well).

> **Boundary check:** rewriting fixes **wording**, not **content**. If the manual never mentions bathrooms, no rewrite will find the answer; that's the "not found" path's job.

**Edge cases and exceptions:**

- **The rewriter answers instead of rewriting.** "filter how often" comes back as "Every 6 months." Keep "output only the query" in the prompt, cap `max_tokens`, and reject outputs that don't look like a query.
- **Language lost.** A German message rewritten into English loses the German keyword leg. Keep the original language, or search both ([Part 10](#azure-rag-patterns/h-part-10-rag-in-many-languages)).

### 2. Multi-query and RAG-Fusion

**The idea:** one phrasing of a question finds one neighbourhood of the map of meaning. So generate **three to five different phrasings**, search with each, and merge the lists with **Reciprocal Rank Fusion** (the same "two judges, rank points" trick Azure AI Search uses inside hybrid search). This combination is often called **RAG-Fusion**.

```python
def multi_query(question: str, n: int = 4) -> list[str]:
    r = llm().chat.completions.create(
        model=settings().small_deployment, temperature=0.7,
        messages=[{"role": "system", "content":
                   f"Write {n} different search queries that would find the answer. One per line."},
                  {"role": "user", "content": question}])
    return [question] + [l.strip("-• ").strip() for l in r.choices[0].message.content.splitlines() if l.strip()][:n]

def rrf_merge(result_lists: list[list[dict]], k: int = 60, top: int = 5) -> list[dict]:
    scores, by_id = {}, {}
    for results in result_lists:
        for rank, chunk in enumerate(results):
            scores[chunk["id"]] = scores.get(chunk["id"], 0) + 1 / (k + rank + 1)
            by_id[chunk["id"]] = chunk
    return [by_id[i] for i in sorted(scores, key=scores.get, reverse=True)[:top]]

def fusion_retrieve(question: str, user_groups: list[str]) -> list[dict]:
    return rrf_merge([retrieve(q, user_groups, k=10) for q in multi_query(question)])
```

Here's RAG-Fusion with the default of four extra phrasings. The five searches run in parallel:

```mermaid
flowchart LR
  q["Question"] --> mq["Small model writes<br/>4 other phrasings"]
  q --> s0["Search<br/>the original"]
  mq --> s1["Search<br/>phrasing 1"]
  mq --> s2["Search<br/>phrasing 2"]
  mq --> s3["Search<br/>phrasing 3"]
  mq --> s4["Search<br/>phrasing 4"]
  s0 --> rrf["Reciprocal Rank Fusion<br/>rank points added up"]
  s1 --> rrf
  s2 --> rrf
  s3 --> rrf
  s4 --> rrf
  rrf --> top["Top 5 chunks"]
```

| | |
|---|---|
| **Wins when** | Recall is your problem: the right chunk exists but is phrased very differently from questions |
| **Cost / latency** | One small-model call plus N searches (run them in parallel) |
| **Measure** | Recall@5 and MRR. If recall doesn't move, delete it: it's pure cost |

**Worked example:** RRF with `k = 60`, as in `rrf_merge`. The chunk "check the filter is seated" is rank 1 in the original search and rank 3 for phrasing 2: it scores 1/61 + 1/63, about 0.0323. A chunk that is rank 1 for phrasing 4 only scores 1/61, about 0.0164. Agreement across phrasings beats one lucky top spot, which is the whole point.

> **Boundary check:** multi-query raises recall only when the right chunk exists under different wording. It multiplies search load by five for every question, so it belongs on a slice that needs it, not on every query.

**Edge cases and exceptions:**

- **Phrasings drift off-topic** at `temperature=0.7` ("air quality in bedrooms"). That's why the original question stays in the list; RRF rewards chunks the original also found.
- **A rare, exact code** appears in only one phrasing and gets outvoted. Keep codes in every phrasing, or run hybrid on the original as one of the lists (the code does).

### 3. HyDE: search with a fake answer

**The idea:** questions and answers look different. "How do I stop the rattle?" doesn't sit near "Check that the filter is seated correctly" on the map of meaning. So ask the model to **write a hypothetical answer first** (it may be wrong, that's fine), embed *that*, and search with it. Fake answers look like real answers, so they land in the right neighbourhood. This is **HyDE**, Hypothetical Document Embeddings (Gao et al.).

> **Aha!** It's like describing a book to a librarian by reading them a made-up paragraph that *sounds* like the book. Even if every fact in your paragraph is wrong, the librarian thinks, "Ah, that style, that topic, try shelf 8."

```python
from azure.search.documents.models import VectorizedQuery

def hyde_retrieve(question: str, user_groups: list[str]) -> list[dict]:
    fake = llm().chat.completions.create(
        model=settings().small_deployment, temperature=0, max_tokens=150,
        messages=[{"role": "system", "content": "Write a short passage from a product manual that answers this."},
                  {"role": "user", "content": question}]).choices[0].message.content
    vector = embed([fake])[0]
    results = search.search(
        search_text=question,                                    # keep keywords on the REAL question
        vector_queries=[VectorizedQuery(vector=vector, k_nearest_neighbors=50, fields="content_vector")],
        filter=access_filter(user_groups), query_type="semantic",
        semantic_configuration_name="default", top=5)
    return [to_chunk(r) for r in results]
```

| | |
|---|---|
| **Wins when** | Short or vague questions; very technical documents written in a different "voice" from users |
| **Cost / latency** | One generation (longer than a rewrite) plus one embedding |
| **Watch out** | The fake answer is **only for searching**. Never show it, never pass it to the final prompt as a source |

> **Boundary check:** HyDE needs the model to know roughly what an answer looks like. For AirPure-specific error codes it has never seen, the fake answer points confidently in the wrong direction, and recall can fall.

**Edge cases and exceptions:**

- **Invented specifics.** The fake answer mentions "error E09", which doesn't exist. That's why `search_text` stays on the **real** question: invented codes never reach the keyword leg.
- **Latency on short questions.** A 150-token generation can double time-to-first-search. Measure p95, not just recall.

### 4. Step-back prompting

**The idea:** some questions are too specific to match anything. Ask the model for the **more general question behind it**, search for both, and give the model both sets of results. (From Zheng et al.'s "Take a Step Back" work.)

*"Can I run my AirPure 300 in a bathroom while I shower?"* steps back to *"AirPure 300 operating conditions: humidity and water exposure limits."* The manual has a section on the general question, not the specific one.

| | |
|---|---|
| **Wins when** | "Can I...?" and "What if...?" questions whose answer follows from a general rule |
| **Cost / latency** | One small-model call, two searches |
| **Measure** | Answer correctness on a slice of "applied rule" questions |

**The everyday analogy:** asking a pharmacist "can I take this with grapefruit juice?" They don't look up your exact sentence; they check the general interactions rule for that medicine, then apply it to you. Where the analogy breaks: the pharmacist knows when the general rule has an exception for your case. The model only knows if the exception is in the retrieved text.

> **Boundary check:** the general rule must still be applied to the specific question, and sometimes it doesn't settle it. "Avoid humidity above 85%" doesn't say whether a steamy bathroom exceeds that. The honest answer quotes the rule and says what it doesn't cover.

### 5. Query decomposition

**The idea:** compound questions need several searches. Split *"Is the 300 quieter than the 500, and can I swap filters between them?"* into sub-questions, retrieve for each, then answer with all the evidence together.

```python
SUBQ_SCHEMA = {"type": "object", "additionalProperties": False,
               "properties": {"sub_questions": {"type": "array", "items": {"type": "string"}, "maxItems": 4}},
               "required": ["sub_questions"]}

def decompose(question: str) -> list[str]:
    r = llm().chat.completions.create(
        model=settings().small_deployment, temperature=0,
        messages=[{"role": "system", "content":
                   "Split the question into the minimum number of self-contained sub-questions. "
                   "If it is already a single question, return it unchanged."},
                  {"role": "user", "content": question}],
        response_format={"type": "json_schema",
                         "json_schema": {"name": "subq", "strict": True, "schema": SUBQ_SCHEMA}})
    return json.loads(r.choices[0].message.content)["sub_questions"] or [question]

def decomposed_retrieve(question: str, user_groups: list[str]) -> list[dict]:
    seen, merged = set(), []
    for sq in decompose(question):
        for c in retrieve(sq, user_groups, k=3):
            if c["id"] not in seen:
                seen.add(c["id"]); merged.append(c)
    return merged[:8]
```

| | |
|---|---|
| **Wins when** | Comparisons, "and also" questions, multi-step "how do I X then Y" |
| **Cost / latency** | One planning call plus one search per sub-question |
| **On Azure** | This is exactly what **Foundry IQ agentic retrieval** does for you server-side: plan sub-queries, run them in parallel, merge (Part 5) |
| **Measure** | Keep a "two-source" slice in your eval set (Chapter 3's starter set has ten); check both expected chunks are retrieved |

> **Watch out!** The `maxItems: 4` is not decoration. Without a cap, a model will happily split one question into eleven, and your latency and bill go with it.

**Worked example:** *"Is the 300 quieter than the 500, and can I swap filters between them?"* becomes three sub-questions: noise level of the AirPure 300, noise level of the AirPure 500, filter compatibility between them. Each fetches `k=3`, so up to nine chunks; the shared "comparison table" chunk is found twice and kept once; the list is capped at eight. Both expected chunks for the two-source slice are now present, where a single search found only the 300's spec sheet.

> **Boundary check:** decomposition runs sub-questions independently. When the second depends on the answer to the first ("which model do I own, and what filter does **that** need?"), it needs a sequential loop: agentic RAG ([Part 5](#azure-rag-patterns/h-part-5-rag-that-thinks-agentic-rag)).

**Edge cases and exceptions:**

- **Over-splitting a simple question** wastes searches. The prompt says "return it unchanged", and the eval should include single questions to check it does.
- **The answer drops a part.** Generation answers sub-question 1 and forgets 3. Ask for one answer section per sub-question and check in code that each is present or marked `NOT_FOUND`.

### 6. Self-query: let the model extract filters (safely)

**The idea:** users put filter values in plain language. *"What's the warranty on the AirPure 500 according to the 2026 policy?"* hides two filters: `product = AirPure 500` and `effective_from` in 2026. A small model extracts them into **structured output**, and **your code** turns them into an OData filter.

```python
FILTER_SCHEMA = {"type": "object", "additionalProperties": False,
    "properties": {
        "search_text": {"type": "string"},
        "product": {"type": ["string", "null"], "enum": ["AirPure 300", "AirPure 500", "AirPure Mini", None]},
        "doc_type": {"type": ["string", "null"], "enum": ["manual", "policy", "faq", None]},
    },
    "required": ["search_text", "product", "doc_type"]}

def self_query(question: str, user_groups: list[str]) -> list[dict]:
    f = extract(question, FILTER_SCHEMA)               # strict structured output, temperature 0
    flt = access_filter(user_groups)                   # security part: ALWAYS from the session
    if f["product"]:
        flt += f" and product eq '{f['product']}'"     # safe: value came from an enum
    if f["doc_type"]:
        flt += f" and doc_type eq '{f['doc_type']}'"
    return search_with_filter(f["search_text"], flt)
```

> **Watch out!** This is the one place where the model *does* influence filters, so draw a hard line. The model may choose **narrowing** filters from an **enum you control** (product, document type, date range). It may **never** touch the **security** part of the filter (`access_groups`, customer id). That part is built from the session, always, and is ANDed on top. If the model's filter returns nothing, retry without it rather than answering "not found".

Here's where that hard line sits. The model only touches the narrowing branch; the security branch comes from the session and is always ANDed on:

```mermaid
flowchart TB
  q["Question"] --> ext["Small model extracts filters<br/>from an enum you control"]
  ext --> nar["Narrowing filter<br/>product, document type, date range"]
  sess["Signed-in session"] --> sec["Security filter<br/>access groups, always"]
  nar --> andf["Your code ANDs them"]
  sec --> andf
  andf --> srch["Search"]
  srch --> any{"Any results?"}
  any -->|"yes"| ans["Answer from them"]
  any -->|"no"| retry["Search again with the<br/>security filter only"]
```

**Worked example:** *"What's the warranty on the AirPure 500 according to the policy?"* returns `product = "AirPure 500"`, `doc_type = "policy"`. Code builds `access_filter(...) and product eq 'AirPure 500' and doc_type eq 'policy'`. A customer who writes "the big one" gets `product = null`, because the enum has no such value, and the search simply runs without that narrowing.

**Edge cases and exceptions:**

- **Over-narrowing.** The customer asks about filters in general and the model picks "AirPure 300". Zero or thin results trigger the retry with the security filter only, as in the diagram.
- **A date range** needs typed fields (a year as an integer, checked against a range in code), never free text pasted into OData. Note the schema above extracts only product and document type; add date fields the same way.

> **Boundary check:** self-query only helps when your chunks carry clean metadata. If half the documents have no `product` field, the filter silently hides them. Audit field coverage before you switch it on.

> **Mini-challenge:** match each message to its first pattern: (a) "filtr chnage 3oo??", (b) "Is the Mini cheaper to run than the 300, and is it quieter?", (c) "Can I use it in a caravan?", (d) "warranty terms for the AirPure Mini".

<details><summary>Answer</summary>

(a) Query rewriting. (b) Decomposition: two products, two facts each. (c) Step-back: the manual has general operating conditions, not a caravan section. (d) Self-query: the product name becomes a filter from the enum, so chunks from the 300 manual can't crowd out the Mini's.

</details>

---

## Part 2: Build a smarter shelf (indexing patterns)

Pre-retrieval patterns fix the *question*. Indexing patterns fix the *shelf*: what you store, and how. They cost you at ingestion time (once per document), not on every question, which makes many of them surprisingly cheap.

> **Aha!** There's a tension at the heart of chunking. **Small chunks are easy to find** (they're about one thing, so they match precisely). **Big chunks are easy to understand** (they carry the surrounding context). Most indexing patterns are clever ways to get **both**: search small, read big.

### 7. Small-to-big: parent-child retrieval

**The idea:** index **small child chunks** (a few sentences) for precise matching, but each child points to its **parent** (the whole section). Search the children; hand the model the parents.

```mermaid
flowchart TB
  D["Manual section 8.3<br/>Rattling or grinding noise"] --> P["Parent chunk<br/>whole section, about 600 tokens"]
  P --> C1["Child 1<br/>check filter seating"]
  P --> C2["Child 2<br/>stop using the unit"]
  P --> C3["Child 3<br/>contact support"]
  Q["Question: my purifier is rattling"] --> M["Search matches Child 1"]
  C1 -.-> M
  M --> R["Return Parent to the model"]
```

**On Azure:** Azure AI Search **index projections** (with integrated vectorization) can write each child as its own search document with a `parent_id` field. You can also do it yourself with a push pipeline: store children in the index and parents in Blob Storage, Cosmos DB, or a second index.

```python
def small_to_big(question: str, user_groups: list[str]) -> list[dict]:
    children = retrieve(question, user_groups, k=10)
    parent_ids = list(dict.fromkeys(c["parent_id"] for c in children))[:4]   # dedupe, keep rank order
    return [load_parent(pid) for pid in parent_ids]                          # full sections
```

| | |
|---|---|
| **Wins when** | Long manuals and policies where the answer needs the surrounding paragraph |
| **Cost** | More storage; larger prompts (bigger chunks go to the model) |
| **Watch out** | Citations must point to the **parent** that was shown, and the quote check runs against the parent text |

**Worked example:** ten children come back for "my purifier is rattling". Six share parent 8.3, two share parent 4.1, two are singletons. Deduplicated in rank order and capped at four, the model gets four full sections of about 600 tokens: about 2,400 tokens of context, against about 1,000 for ten bare children (sizes illustrative). You pay more tokens for answers that include the "stop using the unit" warning sitting next to the matched sentence.

> **Boundary check:** small-to-big works only if parents are sensible units. A "section" that runs to 5,000 tokens floods the prompt; split oversized parents at subheadings.

### 8. Sentence window

**The idea:** the small-to-big idea taken to the extreme. Index **single sentences**; at query time, return each matched sentence **plus N sentences either side**.

| | |
|---|---|
| **Wins when** | Dense technical text where one sentence holds the key fact (specs, safety notes) |
| **Cost** | Many more index entries (and embeddings) per document |
| **On Azure** | Store `doc_id` and `position` on each sentence; fetch neighbours with a filter like `doc_id eq 'man-300' and position ge 41 and position le 47` |

**Worked example:** the matched sentence is position 44 of `man-300`, and the window is three either side, which is exactly the 41 to 47 filter in the table. The match says "Do not operate above 85% humidity"; position 45, pulled in by the window, adds "except in Dry mode". Without the window, the answer would have been wrong.

**Edge cases and exceptions:**

- **Windows that cross a heading** pull in the next section's first sentences. Store a section id too, and clip the window to it.
- **Two matches close together** produce overlapping windows. Merge them before sending, or the same sentences appear twice.

### 9. Contextual chunk headers and contextual retrieval

**The idea:** a chunk saying *"It is covered for 2 years"* is useless out of context. Chapter 3 already prepends the **heading path** ("AirPure 300 manual › Warranty › What is covered"). The bigger version: at ingestion, ask a small model to write **one or two sentences explaining where this chunk sits in the whole document**, and embed that context together with the chunk. Some vendors call this "contextual retrieval".

```python
CONTEXT_PROMPT = ("Here is a whole document, then one chunk from it. Write 1-2 sentences that "
                  "situate the chunk within the document, to improve search. Output only the sentences.")

def contextualise(doc_text: str, chunk_text: str) -> str:
    r = llm().chat.completions.create(
        model=settings().small_deployment, temperature=0, max_tokens=80,
        messages=[{"role": "system", "content": CONTEXT_PROMPT},
                  {"role": "user", "content": f"<document>{doc_text}</document>"},   # same prefix every call
                  {"role": "user", "content": f"<chunk>{chunk_text}</chunk>"}])
    return r.choices[0].message.content.strip() + "\n" + chunk_text
```

> **Aha!** Notice the document comes **first** and is identical for every chunk of that document. That's on purpose: Azure OpenAI's **prompt caching** reuses an identical prompt prefix (of at least 1,024 tokens) and bills those cached input tokens at a discount. Process a document's chunks back-to-back and most of the input is cache hits. See [Tokens and cost engineering](#azure-tokens-cost).

| | |
|---|---|
| **Wins when** | Chunks full of pronouns and "see above"; long documents with many similar sections |
| **Cost** | One small-model call **per chunk at ingestion**, then nothing extra per question |
| **Measure** | Recall@5 before and after, on the same eval set. Re-index into a **new versioned index** to compare |

**Worked example:** the chunk *"It is covered for 2 years"* is embedded with *"From the AirPure 500 manual, Warranty section: the motor warranty, separate from the 30-day replacement window."* Now the question "how long is the AirPure 500 motor warranty?" finds it, and "AirPure 300 warranty" no longer does, because the context names the wrong product.

> **Boundary check:** the whole document must fit in the context call. For a 300-page manual, send the section rather than the document. And the generated context is model text: spot-check it, because a wrong context sentence mislabels a chunk forever (until you re-index).

### 10. Summary indexes (hierarchical retrieval)

**The idea:** build **two levels**: a small index of **document summaries**, and the normal chunk index. First find the right *documents* using summaries, then search *chunks* only inside those documents.

> **Aha!** It's how you use a library: first the catalogue ("which books are about warranties?"), then the index at the back of the right book.

The two searches, in order:

```mermaid
flowchart LR
  q["Question"] --> s1["Search 1<br/>the document summaries"]
  s1 --> docs["The right documents<br/>by doc_id"]
  docs --> s2["Search 2<br/>chunks, filtered to those doc_ids"]
  q --> s2
  s2 --> res["Chunks only from<br/>the right documents"]
```

| | |
|---|---|
| **Wins when** | Thousands of similar documents (per-product manuals, per-country policies) where chunks from the wrong document look deceptively relevant |
| **Cost** | One summary per document at ingestion; two searches per question |
| **On Azure** | Two indexes, or one index with a `level` field (`summary` / `chunk`) and a `doc_id` filter on the second search |

> **Boundary check:** the second search can't recover from a wrong first pick. Keep the top three documents rather than one, and fall back to an unfiltered chunk search when the document-level scores are close.

### 11. Hypothetical-question indexing

**The idea:** the mirror image of HyDE. At ingestion, ask a model to write **the three to five questions this chunk answers**, and index those questions (as text and as a vector) alongside the chunk. At query time, **user questions match generated questions**: question-to-question similarity is usually much tighter than question-to-answer.

```python
# At ingestion (shape only)
chunk["questions"] = generate_questions(chunk["content"])          # e.g. "Is the fan covered by warranty?"
chunk["questions_vector"] = embed(["\n".join(chunk["questions"])])[0]

# At query time: search BOTH vector fields in one request
results = search.search(
    search_text=question,
    vector_queries=[VectorizableTextQuery(text=question, k_nearest_neighbors=50, fields="content_vector"),
                    VectorizableTextQuery(text=question, k_nearest_neighbors=50, fields="questions_vector")],
    filter=access_filter(user_groups), query_type="semantic", semantic_configuration_name="default", top=5)
```

| | |
|---|---|
| **Wins when** | FAQ-like use; short user questions against long, formal documents |
| **Cost** | Generation per chunk at ingestion; one extra vector field |
| **Watch out** | Have a person spot-check generated questions; a wrong question teaches the index a wrong association |

**Worked example:** the warranty chunk gets three generated questions, including "Is the fan covered by warranty?". Priya's message, "is a noisy fan covered", is far closer to that question than to the formal clause, so `questions_vector` puts the chunk first while `content_vector` alone ranked it fourth (ranks illustrative).

> **Boundary check:** generated questions cover what the model **expected** people to ask. Real questions from your logs are better seeds: add the most common unanswered ones to the generation prompt as examples.

### 12. Multi-vector: several fingerprints per chunk

**The idea:** one embedding is one fingerprint. A chunk can carry several: one for the **content**, one for the **title/heading path**, one for its **generated questions**, one for an **image caption** (Part 9). Azure AI Search lets a document have **multiple vector fields**, and one query can search several of them at once, fused with RRF, as the snippet above shows. Per-field weights let you favour one fingerprint over another (check the `weight` option on vector queries in your SDK version).

| | |
|---|---|
| **Wins when** | Mixed content (text plus images), or when titles carry most of the meaning |
| **Cost** | More embeddings and storage; slightly slower queries |
| **Measure** | Try each vector field alone, then combined; keep the combination only if recall improves |

> **Boundary check:** every vector field adds embedding cost at ingestion, storage, and a little query time. A field that never moves recall is pure overhead; remove it.

> **Try this yourself:** Take your Chapter 3 index, create `airpure-kb-v2` with a `questions_vector` field, generate questions for 50 chunks, and run your recall@5 eval on both indexes. This one experiment teaches you the whole "measure, then keep or revert" habit.

> **Mini-challenge:** after adding contextual headers in a new index, recall@5 rises from 78% to 86%, but p95 latency at query time is unchanged and the ingestion bill went up. Keep it?

<details><summary>Answer</summary>

Almost certainly yes. Contextual headers cost at ingestion only, once per chunk, and nothing per question, which is why latency didn't move. An eight-point recall gain for a one-off ingestion cost is one of the best trades on this page. Switch the alias to the new index and keep the old one for rollback.

</details>

---

## Part 3: Clean up after the search (post-retrieval)

Search returns candidates. Post-retrieval patterns decide **which candidates the model actually sees, how much of them, and in what order**. It's the difference between handing someone a pile of printouts and handing them a tidy, highlighted briefing.

### 13. Reranking

**The idea:** first-stage search is fast but a bit rough. A **reranker** re-reads the top candidates *together with the question* and re-orders them. Rerankers are **cross-encoders**: they look at question and chunk side by side, which is far more accurate than comparing two separate vectors, but too slow to run on the whole index. So: retrieve 50 cheaply, rerank to the best 5 carefully.

| Option on Azure | What it is | Notes |
|---|---|---|
| **Semantic ranker** (Azure AI Search) | Microsoft's built-in reranker over the top 50 hybrid results, with a 0–4 reranker score | One setting; the default choice ([Chapter 3](#azure-rag-search)) |
| **Rerank models in the Foundry catalogue** | Third-party cross-encoder rerankers (for example `Cohere-rerank-v4.0-pro` and `-fast`, GA and sold by Azure as of December 2026; v5 is in preview) deployed from Microsoft Foundry | Check availability and terms in your region |
| **An LLM as reranker** | Ask a small model to score each chunk 0–3 for relevance | Flexible but slower and pricier; good for experiments |
| **Your own cross-encoder** | An open-source cross-encoder on Azure Machine Learning | Full control, you run it |

> **Aha!** The reranker's score is also your **"not found" detector**. In Chapter 3, chunks below `MIN_RERANKER_SCORE` are dropped, and if none survive, the model isn't even called. Picking that threshold from your eval data is one of the highest-value hours you'll spend on a RAG project.

**The everyday analogy:** hiring. A keyword filter shortlists fifty CVs in seconds; then someone actually reads the best ones against the job description. Where the analogy breaks: the reader can phone a referee; the reranker can only reorder what the shortlist contains.

**Worked example:** choosing `MIN_RERANKER_SCORE` from the eval set (illustrative rates):

| Threshold | Unanswerable questions answered anyway | Answerable questions wrongly refused |
|---|---|---|
| 1.5 | 4% | 2% |
| 2.0 | 1% | 6% |

Which is right depends on the cost of each error. For warranty answers to customers, an invented answer is worse than a handoff to Sameer, so AirPure picks 2.0.

> **Boundary check:** reranking can't rescue a chunk that isn't in the first-stage top 50. If recall@50 is low, fix the question or the shelf first.

### 14. Context compression

**The idea:** a 600-token chunk may contain one useful sentence. **Compression** trims each retrieved chunk to the parts relevant to the question before generation, either by **extracting** relevant sentences (a small model or a scorer picks them) or by **summarising**.

| | |
|---|---|
| **Wins when** | Big parent chunks (Pattern 7), long-context costs, slow answers |
| **Cost** | A small-model call per chunk, or one batched call |
| **Watch out** | **Prefer extraction over summarising.** Extracted sentences are still verbatim, so the citation quote check from Chapter 3 keeps working. A summary is new text, and quotes from it prove nothing |

**The everyday analogy:** a highlighter, not a rewrite. You hand someone the original page with the two relevant lines marked. Where the analogy breaks: a person reading highlights still sees the faint unmarked text around them; the model sees only what you kept.

**Edge cases and exceptions:**

- **The exception sentence gets dropped.** "Covered for 30 days" is kept; "unless the unit was dropped" is not. Keep whole clauses, and keep any sentence that starts with "unless", "except" or "only if".
- **Compression that costs more than it saves.** One small-model call per chunk can outweigh the tokens removed. Batch the chunks into one call, and measure the net.

### 15. Deduplication and diversity (MMR)

**The idea:** five near-identical chunks (the same warranty paragraph copied into the manual, the FAQ and the returns policy) waste four-fifths of your context. **Maximal Marginal Relevance (MMR)** picks chunks that are relevant to the question **and different from the ones already picked**.

```python
import numpy as np

def mmr(query_vec, chunks, vecs, top=5, lam=0.7):
    chosen, rest = [], list(range(len(chunks)))
    sim = lambda a, b: float(np.dot(a, b) / (np.linalg.norm(a) * np.linalg.norm(b)))
    while rest and len(chosen) < top:
        best = max(rest, key=lambda i: lam * sim(query_vec, vecs[i])
                   - (1 - lam) * max((sim(vecs[i], vecs[j]) for j in chosen), default=0))
        chosen.append(best); rest.remove(best)
    return [chunks[i] for i in chosen]
```

Cheaper first step: **dedupe by content hash** at ingestion, and collapse results that share a `doc_id` and section.

**Worked example:** with `lam=0.7`, after the warranty clause from the manual is chosen, two candidates remain. The FAQ copy of that clause has relevance 0.9 but similarity 0.95 to the chosen chunk: 0.7 × 0.9 − 0.3 × 0.95 = 0.345. The returns-policy chunk has relevance 0.8 and similarity 0.3: 0.56 − 0.09 = 0.47. MMR picks the returns chunk, and the context gains a new fact instead of an echo.

> **Boundary check:** diversity can push out a corroborating copy you actually wanted, for example the same rule stated in the current and the archived policy. Tune `lam` on the eval set; a higher value means more relevance and less diversity.

### 16. Ordering: beat "lost in the middle"

**The idea:** research by Liu et al., **"Lost in the Middle"**, found that models use information at the **start and end** of a long context more reliably than information buried in the **middle**. So when you pass many chunks, put the **strongest** first, the **second-strongest** last, and the weakest in the middle.

```python
def edge_order(chunks_best_first: list[dict]) -> list[dict]:
    front, back = [], []
    for i, c in enumerate(chunks_best_first):
        (front if i % 2 == 0 else back).append(c)
    return front + back[::-1]          # 1, 3, 5, ... 6, 4, 2
```

> **Watch out!** The better fix is **fewer chunks**. If you need edge ordering, you're probably passing too much. Five excellent chunks beat twenty mediocre ones on quality *and* cost.

> **Boundary check:** edge ordering depends on your ranking being right. If the strongest chunk is actually rank 3, you've buried the best evidence in the middle on purpose. Fix ranking first.

### 17. Citation binding

**The idea:** generation isn't finished until every claim is **bound** to evidence. Chapter 3 already does the strongest version: numbered sources, a quote per citation, and **a code check that each quote really appears in its source**. Variations worth knowing:

| Variation | How | When |
|---|---|---|
| **Quote check** (Chapter 3) | Exact, normalised substring match | Always; it's cheap and strict |
| **Sentence-level citations** | Every sentence ends with `[Sx]`; code rejects uncited factual sentences | Customer-facing answers |
| **Groundedness detection** | Azure AI Content Safety's groundedness detection checks the answer against the sources and flags ungrounded claims | A second opinion for free-text answers ([Chapter 6](#azure-production)) |
| **Post-hoc attribution** | Generate first, then match each sentence to the best source with embeddings | Legacy answers you can't regenerate |

**Edge cases and exceptions:**

- **Typographic differences.** The source has curly quotes and a non-breaking space; the model writes straight quotes. Normalise both sides (quotes, whitespace, case) before the substring match.
- **A quote that spans two chunks.** It can't match either one. Ask for quotes from a single source each, or check against the parent text (Pattern 7).

> **Mini-challenge:** the context has 20 chunks, including the same warranty paragraph four times, and answers often ignore a key returns-policy chunk sitting at position 11. Which two patterns, in which order?

<details><summary>Answer</summary>

First deduplicate (content hash, then MMR) to remove the echoes, and cut to about five chunks with the reranker threshold. With five chunks, the returns chunk is no longer lost in the middle, and edge ordering is rarely needed at all.

</details>

---

## Part 4: RAG that talks, conversational RAG

> **Aha!** Search engines have no memory. "Does it cover that?" is a perfectly clear question **to a person who heard the last three messages**, and complete nonsense to Azure AI Search. Conversational RAG is mostly about one small, crucial step: turning the follow-up into a **standalone question** before you search.

```mermaid
flowchart TB
  H["Chat history<br/>last few turns or a summary"] --> CQ["Condense step, small model<br/>follow-up becomes a standalone question"]
  F["Follow-up: does it cover that?"] --> CQ
  CQ --> S["Search with the standalone question<br/>does the AirPure 300 warranty cover a rattling fan"]
  S --> G["Generate with sources plus a short history"]
  G --> A["Answer"]
  A --> H
```

```python
CONDENSE = ("Given the conversation and a follow-up message, rewrite the follow-up as ONE "
            "standalone question with all names, products and codes spelled out. Output only the question.")

def standalone_question(history: list[dict], follow_up: str) -> str:
    if not history:
        return follow_up
    convo = "\n".join(f"{m['role']}: {m['content']}" for m in history[-6:])   # last 3 turns
    r = llm().chat.completions.create(
        model=settings().small_deployment, temperature=0, max_tokens=80,
        messages=[{"role": "system", "content": CONDENSE},
                  {"role": "user", "content": f"<conversation>{convo}</conversation>\n<follow_up>{follow_up}</follow_up>"}])
    return r.choices[0].message.content.strip()
```

What else conversational RAG needs:

- **Memory in summaries, not transcripts.** Keep the last few turns verbatim and a short running summary of older ones. Don't drag 40 turns into every prompt.
- **Re-retrieve every turn** with the condensed question. Old sources go stale as the topic shifts.
- **Topic-switch detection:** if the condensed question is about something new, drop the old sources entirely.
- **Scope from the session:** the customer's identity and order access come from the login, not from anything said in the chat ([Chapter 4](#azure-agents) covers chat scope and handoff).

| | |
|---|---|
| **Cost / latency** | One small-model call per turn (skip it on the first turn) |
| **Measure** | Build **multi-turn test cases**: a short scripted conversation plus the expected chunk ids for the final turn |

**The everyday analogy:** a waiter taking over a table mid-meal. Without the handover note ("table 6, the gentleman is allergic to nuts"), "is the dessert safe?" can't be answered. The condense step writes that note before every search. Where the analogy breaks: the waiter's note is about one table; the condense step sees only the last few turns, so anything older must live in the summary.

**Worked example:**

| Turn | Priya writes | Standalone question sent to search |
|---|---|---|
| 1 | "My AirPure 300 rattles." | (first turn, no condense) "My AirPure 300 rattles." |
| 2 | "Does the warranty cover that?" | "Does the AirPure 300 warranty cover a rattling fan?" |
| 3 | "And what about the Mini I bought my mum?" | "Does the AirPure Mini warranty cover a rattling fan?" |

Turn 3 is a topic switch on product, so the turn 2 sources are dropped and the search runs fresh.

> **Boundary check:** the condense step can only resolve references it can see. If "that" points to something twenty turns back that the summary dropped, the standalone question is wrong and retrieval follows it. When the condensed question is low-confidence, ask the customer.

**Edge cases and exceptions:**

- **Two candidates for "it".** "The 300 rattles and the Mini smells. Is it covered?" Tell the condense step to keep both, or to ask which one.
- **Injection through history.** Earlier turns are customer text. Fence the conversation as data in the condense prompt, as the snippet does with tags.

---

## Part 5: RAG that thinks, agentic RAG

Every pattern so far follows a fixed script: rewrite, search, generate. **Agentic RAG** hands the script to the model. The model decides **whether** to search, **what** to search for, **which source** to search (manuals? orders database? web?), looks at the results, and decides whether to **search again** before answering.

> **Aha!** Classic RAG is a student who's handed three pages and told "answer from these". Agentic RAG is a researcher with a library card: they look something up, realise they need a second fact, check another book, then write the answer. Smarter, slower, and you'll want to cap how many books they can borrow.

```mermaid
flowchart TB
  Q["Question"] --> PL["Model plans<br/>do I need to search, and where?"]
  PL -->|"needs knowledge"| T1["Tool: search manuals and policies<br/>Azure AI Search or Foundry IQ"]
  PL -->|"needs account data"| T2["Tool: look up the order<br/>exact lookup, scoped by session"]
  T1 --> EV["Model reads results<br/>is this enough?"]
  T2 --> EV
  EV -->|"not yet, max 3 rounds"| PL
  EV -->|"enough"| A["Grounded answer, citations checked in code"]
  PL -->|"no search needed"| A
```

### Three ways to build it on Azure

**Option A: your own tool loop.** The plain Azure OpenAI v1 API with **tool calling** is enough to build the whole loop yourself, with full control:

```python
# Shape only: check names against the SDK version you install.
TOOLS = [{"type": "function", "function": {
    "name": "search_knowledge",
    "description": "Search AirPure manuals, policies and FAQs. Use for product and policy questions.",
    "parameters": {"type": "object", "additionalProperties": False,
                   "properties": {"query": {"type": "string"}}, "required": ["query"]}}}]

def agentic_answer(question: str, user_groups: list[str], max_rounds: int = 3) -> dict:
    messages = [{"role": "system", "content": AGENT_SYSTEM}, {"role": "user", "content": question}]
    sources: dict[str, str] = {}
    for _ in range(max_rounds):
        # Some newer reasoning models reject `tools` (and `temperature`) on Chat Completions;
        # with those, run this loop on the Responses API instead (see Calling the model).
        r = llm().chat.completions.create(model=settings().chat_deployment, temperature=0,
                                          messages=messages, tools=TOOLS)
        msg = r.choices[0].message
        if not msg.tool_calls:
            break                                              # the model is ready to answer
        messages.append(msg)
        for call in msg.tool_calls:
            q = json.loads(call.function.arguments)["query"]
            chunks = retrieve(q, user_groups)                  # security filter from the SESSION
            block = []
            for c in chunks:
                sid = f"S{len(sources) + 1}"; sources[sid] = c["content"]
                block.append(f"[{sid}] ({c['title']}) {c['content']}")
            messages.append({"role": "tool", "tool_call_id": call.id,
                             "content": "\n".join(block) or "NO_RESULTS"})
    return final_grounded_answer(messages, sources)            # strict schema + Chapter 3's citation check
```

**Option B: Foundry IQ knowledge bases (agentic retrieval).** Instead of writing the planning loop, you define **knowledge sources** (an existing search index, Blob Storage, OneLake and others) and group them in a **knowledge base**. A retrieve call takes the conversation, plans focused sub-queries with a model, runs them **in parallel** with hybrid search and semantic ranking, and returns merged grounding data with references. Agents in Foundry Agent Service can use the knowledge base as a tool, and other apps can call it directly, including over MCP.

```python
# Shape only. The knowledge base "retrieve" endpoint's path, API version and body fields have
# changed between preview and GA. Copy them from Microsoft Learn's agentic retrieval quickstart
# for the API version you target; core features are GA from the 2026-04-01 REST API, others are preview.
import httpx
token = credential.get_token("https://search.azure.com/.default").token
resp = httpx.post(
    f"{SEARCH_ENDPOINT}/knowledgebases/airpure-kb/retrieve?api-version={SEARCH_API_VERSION}",
    headers={"Authorization": f"Bearer {token}"},
    json={"messages": [{"role": "user", "content": [{"type": "text", "text": question}]}]})
grounding = resp.json()     # merged results + references; generate and check citations in YOUR code
```

> **Watch out!** Microsoft's own guidance for teams that can't use preview features is the GA, **extractive** retrieval mode (the knowledge base returns grounding data) with **application-managed answer generation**. That's good news: your Chapter 3 grounding prompt and citation check stay exactly where they are.

**Option C: an agent with a search tool.** In **Foundry Agent Service**, attach Azure AI Search (or a Foundry IQ knowledge base) as a built-in tool, or in **Microsoft Agent Framework** register your `retrieve` function as a tool, exactly as [Chapter 4](#azure-agents) does for `lookup_order`. The agent runtime runs the loop for you.

| | Own loop (A) | Foundry IQ (B) | Agent with tools (C) |
|---|---|---|---|
| Control | Full | Medium | Medium |
| Code | Most | Least | Little |
| Multiple source types | You wire them | Built in | Via tools |
| Best for | Strict, regulated flows | Shared knowledge across many apps and agents | Assistants that also take actions |

| Agentic RAG overall | |
|---|---|
| **Wins when** | Compound and open-ended questions; several knowledge sources; questions that sometimes need no search at all |
| **Cost / latency** | Several model calls and searches per question; **always** cap the rounds |
| **Measure** | Answer correctness, groundedness, **number of tool calls per question** and latency (watch for loops) |

> **Watch out!** Agentic doesn't mean unsupervised. The model chooses *queries*, never *permissions*. Every tool still applies the session's security filter in code, and the final answer still goes through the citation check.

**Worked example:** *"My order A-55821 rattles: is it covered, and how do I send it back?"* Round 1: the model calls `search_knowledge("AirPure 300 warranty rattling fan")` and gets sources S1 to S5. Round 2: it calls `search_knowledge("AirPure returns process")` and gets S6 to S10. Round 3: no tool calls, so the loop breaks and `final_grounded_answer` writes the answer citing S2 and S7, which the citation check confirms. Two tool calls and three model calls where classic RAG made one search and one call; that's the latency bill for a compound question.

> **Boundary check:** an agent decides **when** to search, so it can also decide **not** to, and answer from memory. The citation check catches that (no valid sources, no answer). And the round cap bounds cost; it doesn't guarantee the agent searched for the right thing.

**Edge cases and exceptions:**

- **The cap is hit mid-research.** After three rounds the model still wants to search. `final_grounded_answer` must answer from what it has, or say which part it couldn't find, not loop again.
- **The same query, three times.** Small models sometimes repeat a search with trivial changes. Count near-duplicate queries in code and stop early.

> **Mini-challenge:** for "How often do I change the AirPure 300 filter?", a teammate wants to route every question through the agentic loop "for consistency". What does it cost, and what would you do?

<details><summary>Answer</summary>

Every simple question now pays for at least two model calls and the planning latency, for no quality gain. Do what the AirPure team did in Stage 4: a cheap router sends single-topic questions down the fast Chapter 3 path and only compound or multi-source questions to the agent. Measure both paths separately.

</details>

---

## Part 6: RAG that checks itself, corrective RAG and self-RAG

Two research ideas made a simple point famous: **grade your own homework before you hand it in.**

### Corrective RAG (CRAG)

**The idea** (Yan et al.): after retrieval, a lightweight **grader** labels each chunk *relevant*, *ambiguous* or *irrelevant*. If enough are relevant, carry on. If not, **correct course**: rewrite the query and search again, try another source (the web, a different index), or say "not found".

```mermaid
flowchart TB
  R["Retrieve"] --> GR["Grade each chunk<br/>small model or reranker score"]
  GR -->|"enough relevant"| G["Generate"]
  GR -->|"ambiguous"| RW["Rewrite query and search again<br/>or try another source"]
  GR -->|"nothing relevant"| NF["Honest not found<br/>plus handoff"]
  RW --> GR
```

```python
GRADE_SCHEMA = {"type": "object", "additionalProperties": False,
                "properties": {"grade": {"type": "string", "enum": ["RELEVANT", "AMBIGUOUS", "IRRELEVANT"]}},
                "required": ["grade"]}

def corrective_retrieve(question: str, user_groups: list[str]) -> list[dict]:
    for attempt in range(2):
        chunks = retrieve(question, user_groups, k=8)
        graded = [(c, grade(question, c["content"], GRADE_SCHEMA)) for c in chunks]   # small model
        good = [c for c, g in graded if g == "RELEVANT"]
        if len(good) >= 2:
            return good
        question = rewrite(question)            # one corrective rewrite, then stop
    return good                                 # may be empty: the caller answers "not found"
```

> **Aha!** On Azure you often get most of CRAG for free: the **semantic ranker's score** *is* a relevance grade. Use it first. Add an LLM grader only if your eval shows the reranker threshold isn't enough.

**Worked example:** following `corrective_retrieve`: eight chunks come back for "it's doing that thing with the light". One is graded RELEVANT, so fewer than two: rewrite once to "AirPure 300 indicator light blinking meaning" and search again. This time three are RELEVANT, and they're returned. Had the second attempt also failed, `good` would be short or empty and the caller would answer "not found" with a handoff.

> **Boundary check:** a grader judges relevance, not truth. A relevant chunk from an outdated policy passes every grade. And eight grading calls per question add up; that's why the reranker score comes first.

### Self-RAG and self-critique

**The idea** (Asai et al.): the original Self-RAG trained a model to emit special "reflection" signals: *do I need to retrieve? is this passage relevant? is my answer supported?* In practice, teams approximate it with **a critique step**: after generating, check the answer (citation check, groundedness detection, or a judge prompt), and if it fails, **retry once** with feedback, or fall back to "not found".

| | CRAG | Self-critique |
|---|---|---|
| Checks | The **retrieved chunks** | The **generated answer** |
| Typical check on Azure | Semantic ranker score, small-model grader | Chapter 3 citation check, Content Safety groundedness detection |
| Cost | A grade per chunk (or free with reranker scores) | One extra check per answer; a retry sometimes |
| Watch out | Endless retry loops: cap at one or two | A judge that grades its own model kindly: calibrate it |

> **Mini-challenge:** an answer fails the citation check because one quote doesn't match its source. Self-critique retries once with feedback, and the retry passes. What should you log, and why?

<details><summary>Answer</summary>

Log the failure, the retry and the reason (which citation failed), as counts per day. A rising retry rate is an early warning that retrieval or the prompt has drifted, even while customers still see good answers. Retries hide problems unless you count them.

</details>

---

## Part 7: RAG that sees the whole forest, GraphRAG

Ask the baseline Copilot: *"What are customers complaining about most this quarter?"*

It searches, finds five tickets that mention "complaint", and summarises **those five**. The real answer ("rattling fans after the March firmware update, filter shipping delays in the EU, confusing app pairing") is spread across **thousands** of tickets. No top-5 search can see it.

> **Aha!** Vector RAG is a **magnifying glass**: superb for "find the paragraph that answers this". Some questions need a **satellite photo**: "what are the themes across everything?" GraphRAG builds the satellite photo in advance.

**The idea** (Microsoft Research, Edge et al., *"From Local to Global: A Graph RAG Approach to Query-Focused Summarization"*): at indexing time, a model reads every chunk and extracts **entities** (products, parts, error codes, countries) and **relationships** ("E07 error → occurs after → firmware 2.3"). These form a **knowledge graph**. The graph is then split into **communities** of closely related entities, and the model writes a **summary for each community**, at several levels of detail.

```mermaid
flowchart TB
  T["Tickets, manuals, release notes"] --> X["Extract entities and relationships<br/>model reads every chunk"]
  X --> KG["Knowledge graph"]
  KG --> CM["Detect communities<br/>clusters of related entities"]
  CM --> CS["Write community summaries<br/>at several levels"]
  CS --> GS["Global search<br/>map-reduce over summaries:<br/>what are the main themes?"]
  KG --> LS["Local search<br/>start from an entity and its neighbours:<br/>what is known about error E07?"]
```

| Query mode | Good for | AirPure example |
|---|---|---|
| **Global search** | Themes and trends across the whole collection | "Top complaint themes this quarter?" |
| **Local search** | Everything connected to a specific entity | "What do we know about error E07: causes, affected models, fixes?" |
| Newer modes (for example DRIFT search in the open-source project) | Mixing local detail with global context | Check the project docs for current options |

**On Azure:** Microsoft's **GraphRAG** is an open-source Python project. You point it at your Azure OpenAI deployments (chat and embedding) and storage, run indexing as a batch job (for example in Azure Container Apps jobs or Azure Machine Learning), and query from your app.

```bash
# Shape only: check commands and settings against the GraphRAG version you install.
pip install graphrag
graphrag init --root ./airpure-graph          # creates settings: point them at your Azure OpenAI deployments
# put masked ticket summaries and release notes into ./airpure-graph/input
graphrag index --root ./airpure-graph         # the expensive step: a model reads EVERYTHING
graphrag query --root ./airpure-graph --method global \
  --query "What are the main complaint themes this quarter?"
```

| | |
|---|---|
| **Wins when** | "Themes", "trends", "summarise everything about", "how is X connected to Y" questions; investigations; monthly reports |
| **Cost** | **Indexing is expensive**: a model processes every chunk to extract entities and write summaries. Run it on a batch schedule, on summaries rather than raw text, and estimate the token bill first ([Tokens and cost](#azure-tokens-cost)) |
| **Latency** | Global search does map-reduce over many summaries: seconds, not milliseconds. Great for reports, poor for live chat |
| **Lighter alternatives** | Microsoft Research's **LazyGraphRAG** idea defers most of the expensive summarisation to query time; a simple **entity filter** (extract entities at ingestion into a filterable field) gets you "everything about E07" with plain Azure AI Search; and a nightly **clustering + summary** job over ticket embeddings can answer "top themes" cheaply |

> **Real-world scenario:** The AirPure team doesn't put GraphRAG in the customer chat at all. They run it **monthly** over masked ticket summaries, and a product manager reads the "top themes" report. One run surfaced a cluster linking *rattling*, *firmware 2.3* and *units shipped in March*, which no single ticket revealed. Right tool, right place.

> **Boundary check:** GraphRAG's themes are only as good as its entity extraction, and the graph is a snapshot from the last indexing run. It's for patterns across a collection, not for "what does clause 7.1 say?" lookups, where plain RAG is faster, cheaper and more precise.

**Edge cases and exceptions:**

- **The same entity, many names.** "E07", "error E-07" and "the E7 light" become three nodes and split the evidence. Normalise codes and product names before indexing, or provide an entity list.
- **Personal data in the graph.** Customer names would become entities with relationships. Index masked summaries only, as AirPure does.

> **Mini-challenge:** a product manager asks for "the top complaint themes this month" every Monday, and the monthly GraphRAG run is too slow and too costly to run weekly. What's the lighter option?

<details><summary>Answer</summary>

A weekly clustering job over ticket embeddings, with a small-model summary per cluster, listed in the "lighter alternatives" row above. It answers "top themes" cheaply. Keep GraphRAG monthly for the deeper "how is X connected to Y" questions.

</details>

---

## Part 8: RAG over tables and databases, structured-data RAG

*"How many replacements did we send to Germany in March?"* No document contains that number. It's a **query**, and the answer lives in a database. Vector search over database rows is the classic wrong move: it can't count, sum or filter reliably.

### Text-to-SQL (natural language to SQL)

**The idea:** the model writes a SQL query from the question and a description of the schema; **your code validates it** and runs it read-only; the model explains the result.

```mermaid
flowchart TB
  Q["Question"] --> SC["Model sees only allow-listed views<br/>with column descriptions and examples"]
  SC --> SQ["Model proposes one SELECT"]
  SQ --> VAL["Code validates<br/>parse, SELECT only, allowed views, row limit"]
  VAL -->|"rejected"| NF["Explain or ask to rephrase"]
  VAL -->|"ok"| RUN["Run with a read-only identity<br/>timeout and row cap"]
  RUN --> EX["Model explains the result<br/>shows the query used"]
```

```python
# Shape only: check sqlglot names against the version you install.
import sqlglot
from sqlglot import exp

ALLOWED = {"v_replacements_by_country", "v_orders_summary"}     # curated read-only VIEWS

def validate(sql: str) -> str:
    statements = sqlglot.parse(sql, read="tsql")
    if len(statements) != 1 or not isinstance(statements[0], exp.Select):
        raise ValueError("ONLY_SINGLE_SELECT")
    if statements[0].args.get("into"):                       # T-SQL SELECT ... INTO writes a table
        raise ValueError("SELECT_INTO_NOT_ALLOWED")
    tables = {t.name.lower() for t in statements[0].find_all(exp.Table)}
    if not tables <= ALLOWED:
        raise ValueError(f"TABLE_NOT_ALLOWED")
    return statements[0].limit(200).sql(dialect="tsql")          # force a row cap
```

The non-negotiables:

1. **Read-only identity.** The app's managed identity has `SELECT` on a few **views**, nothing else. Validation is a second lock, not the only lock.
2. **Curated views, not raw tables.** Friendly column names, documented meanings, no private columns.
3. **Row-level security from the session.** For customer-facing questions, a customer's data scope is applied by the database (for example Azure SQL row-level security) or a view parameter set by code, never by the model's `WHERE` clause.
4. **Show your working.** Return the SQL used alongside the answer, so staff can trust or correct it.
5. **Few-shot examples** of question → SQL pairs for your schema improve accuracy more than any prompt trick ([Prompt engineering](#azure-prompt-engineering)).

> **Watch out!** Text-to-SQL is best for **internal analysts and staff**, where a wrong number is caught by a human. For customers, prefer **fixed, parameterised tools** (`get_order_status(order_id)`) over generated SQL. That's the "search to find, exact lookup to decide" rule from [Chapter 4](#azure-agents).

**Worked example:** *"How many replacements did we send to Germany in March?"* The model proposes `SELECT SUM(replacements) FROM v_replacements_by_country WHERE country = 'DE' AND month = '2026-03'`. `validate()` confirms one `SELECT`, only an allowed view, and adds a 200-row cap. The read-only identity runs it, and the answer shows the number with the SQL beside it. Notice the model chose March 2026; the question didn't say which March. The explanation should state that assumption so the analyst can correct it.

**Edge cases and exceptions:**

- **`SELECT ... INTO`** looks like a read but creates a table in T-SQL. The validator now rejects it, and the read-only identity is the backstop.
- **Ambiguous time words** ("last month", "this year") depend on today's date and time zone. Pass the date in the prompt and show the resolved range in the answer.

### Tables inside documents

Price lists and spec sheets live in PDFs as **tables**. Extract them with **Document Intelligence's layout model** (or the Document Layout skill in Azure AI Search), keep them as Markdown tables, keep the **header row with every chunk of rows**, and consider adding a one-line natural-language summary of each table for vector search.

> **Boundary check:** a table chunk without its header row is a list of numbers with no meaning. If a price table spans three pages, repeat the header in every chunk, or the model will happily read a column of filter-life months as prices.

### Hybrid: tools on the database plus RAG on documents

Most real copilots need both. *"My order A-55821 is rattling. Is it still under warranty?"* needs the **delivery date** (database, exact lookup) **and** the **warranty rule** (documents, RAG). Give the agent two tools, a scoped `lookup_order` and `search_knowledge`, and let it combine them (Part 5). The order lookup is exact, the policy is retrieved and cited, and the arithmetic ("delivered 28 days ago, within the 30-day window") is done **in code** or verified by it.

Here's that question in time order, with each fact coming from the right place:

```mermaid
sequenceDiagram
  participant C as Customer
  participant A as Agent
  participant O as lookup_order
  participant K as search_knowledge
  participant Code as Your code
  C->>A: My order A-55821 is rattling. Is it still under warranty?
  A->>O: A-55821, scoped to this customer by the session
  O-->>A: the delivery date, exact
  A->>K: warranty rule for a rattling fan
  K-->>A: policy chunk with a source id
  A->>Code: delivery date and the 30-day window
  Code-->>A: delivered 28 days ago, within the window
  A-->>C: answer, with the policy cited
```

> **Mini-challenge:** a customer asks the chat, "How many AirPure 300s have been returned this year?" Text-to-SQL is available. Should the customer chat use it?

<details><summary>Answer</summary>

No. Text-to-SQL is for internal staff, where a person catches a wrong number. The figure is also commercial information the customer shouldn't get. The customer chat has fixed, scoped tools about **their** orders only; this question gets a polite refusal or a handoff.

</details>

---

## Part 9: RAG beyond text, multimodal RAG

Manuals are full of **diagrams** ("the filter latch is here"), and customers send **photos** ("this light is blinking red"). Text-only RAG is blind to both.

Three ways to make the shelf see:

| Approach | How | On Azure | Best for |
|---|---|---|---|
| **Caption, then search text** | At ingestion, a multimodal chat model describes each image ("Diagram: the filter latch is on the left side panel"); index the description as text | Chat model with image input; newer Azure AI Search skills can crop images out of documents and describe them (some in preview) | Diagrams, screenshots, charts: easy and very effective |
| **Image embeddings** | Embed images and text into the **same** vector space, so a text question can find an image, or a photo can find a manual page | Azure AI Vision **multimodal embeddings** (with a skill and a vectorizer in Azure AI Search) | Photo-to-manual lookups; product catalogues |
| **Layout-aware extraction** | Pull text, tables and figures with their positions and page numbers | Document Intelligence layout; Content Understanding ([Chapter 5](#azure-beyond-text)) | Scanned PDFs, forms, complex layouts |

```python
# Caption an image at ingestion (shape only)
import base64

def caption(image_path: str) -> str:
    b64 = base64.b64encode(open(image_path, "rb").read()).decode()
    r = llm().chat.completions.create(
        model=settings().chat_deployment, temperature=0, max_tokens=150,
        messages=[{"role": "user", "content": [
            {"type": "text", "text": "Describe this product-manual image for search. Name every labelled part."},
            {"type": "image_url", "image_url": {"url": f"data:image/png;base64,{b64}"}}]}])
    return r.choices[0].message.content
```

At answer time, return the **image link** alongside the text citation, so the customer sees the actual diagram, not just a description of it.

> **Watch out!** Images cost tokens too, often a lot ([Chapter 5](#azure-beyond-text) explains why). Caption **once at ingestion**, not on every question. And photos from customers can contain faces, addresses and order labels: treat them as private data.

**The everyday analogy:** a museum audio guide describes each painting so you can find "the one with the red boat" without seeing it. Captions do that for diagrams. Where the analogy breaks: the guide was written by a curator who checked it; your captions are model output, so spot-check them like any other generated text.

> **Boundary check:** a caption captures only what the captioning prompt asked for. If the prompt says "name every labelled part" but the question is about colours of indicator lights, the caption may not mention them. Write the caption prompt from real customer questions.

---

## Part 10: RAG in many languages

AirPure sells in Germany, France and India. A customer writes in German; the manual is in English. What now?

| Option | How | Trade-off |
|---|---|---|
| **Cross-lingual embeddings** | Modern embedding models (including the `text-embedding-3` family) place similar meanings close together across many languages, so a German question can find an English chunk | Simplest; check recall per language in your eval set |
| **Translate the question** | Translate to English with **Azure AI Translator** (or the model), search, answer in the user's language | One extra call; keyword search works again |
| **Translate the content** | Index official translations as separate documents with a `language` field and per-language analyzers in Azure AI Search | Best quality where translations exist; more to maintain |

Rules that save pain: store a `language` field on every chunk; use the right **language analyzer** for keyword search per language field; tell the model *"answer in the user's language, quote sources in their original language"* so the citation check still matches verbatim; and put non-English questions into your eval set (Chapter 3's starter set has a slot for them).

**Worked example:** a German customer asks *"Wie oft muss ich den Filter beim AirPure 300 wechseln?"* The vector leg, with a cross-lingual embedding model, finds the English "filter replacement interval" chunk. The keyword leg, searching German words against an English field, finds nothing, so hybrid is running on one leg. Translating the question for the keyword leg restores both, and the answer is written in German with the quote left in English, so the citation check still matches.

> **Boundary check:** cross-lingual retrieval quality varies by language. Recall that looks fine on average can be poor for one language; measure each one on its own slice.

---

## Part 11: Personalised and permission-aware RAG

Two different ideas often get mixed up:

- **Permission-aware RAG** (security): *what is this user allowed to see?* Covered in depth in [Chapter 3](#azure-rag-search): `access_groups` on every chunk, filters built from the **session**, a test that fails if a customer ever sees a staff chunk. Azure AI Search's built-in **document-level access control** with Microsoft Entra permissions is maturing; check which parts are GA before relying on it, and keep your own test either way.
- **Personalised RAG** (relevance): *what is most useful for this user?* Boost chunks for the **products the customer owns**, their **country's** policies, their **language**, or their **support tier**. Use filters for hard rules ("only policies for Germany") and **scoring profiles** or query-time boosting for soft preferences ("prefer the AirPure 300 manual").

> **Aha!** Permissions are a **wall**: a chunk outside it must never be retrieved, no matter how relevant. Personalisation is a **tilt**: it nudges the ranking but never overrides the wall. Build the wall in the filter, the tilt in the ranking, and never let the model touch the wall.

The wall and the tilt, in the order they run:

```mermaid
flowchart LR
  all["Every chunk in the index"] --> wall["The wall: a filter<br/>access groups from the session"]
  wall --> allowed["Chunks this user may see"]
  allowed --> tilt["The tilt: ranking boosts<br/>products owned, country, language"]
  tilt --> res["Results, best first"]
  wall -.->|"never crossed, however relevant"| out["Everything else"]
```

**Worked example:** Priya owns an AirPure 300 and lives in Germany. The wall: her session's access groups allow customer-facing documents only. The tilt: chunks tagged AirPure 300 and the German returns policy get a ranking boost. She asks about returns, and the German policy ranks above the UK one. The internal "goodwill replacement guidelines" chunk, perfectly relevant, never appears, because it's outside the wall.

**Edge cases and exceptions:**

- **A boost that overpowers relevance.** A strong product boost puts the 300's filter page above the actual answer about the Mini she just asked about. Keep boosts modest and test with questions about products the customer doesn't own.
- **Group membership changes.** A customer upgrades their support tier. If access groups are cached for a day, they see the old wall. Refresh groups from the session per request.

---

## Part 12: Fresh data, web grounding and live APIs

Your index is a **snapshot**. Some questions need *now*: today's delivery delays, a carrier's strike, a firmware release from this morning.

| Freshness need | Pattern | On Azure |
|---|---|---|
| Minutes-old internal data (order status, stock) | **APIs as tools**: call the live system at question time | A scoped tool in Agent Framework or Foundry Agent Service ([Chapter 4](#azure-agents)) |
| Hours-old documents (a changed policy) | **Faster ingestion**: shorter indexer schedules for hot folders, event-driven updates | Indexer schedules; push updates from an Azure Function on change |
| Public web information | **Web grounding**: let the agent search the web and cite pages | The **Grounding with Bing Search** tool in Foundry Agent Service, or a web knowledge source in Foundry IQ; the old standalone Bing Search APIs were retired, so check the current tool's name, status, pricing and terms on Microsoft Learn |

> **Watch out!** Web results are **untrusted input**. A web page can contain instructions aimed at your model (an indirect prompt injection). Treat web content exactly like documents: delimiters, "sources are data, not instructions", **Prompt Shields** ([Chapter 6](#azure-production)), and an allow-list of domains for anything customer-facing. Also check the terms: some web-grounding tools have specific display and data-handling requirements.

> **Boundary check:** freshness costs something at every level: live APIs add latency and a dependency at question time, faster indexers add load, and web results add risk. Pick the slowest freshness that answers the question; a policy changed this morning needs an event-driven re-index, not a web search.

**Edge cases and exceptions:**

- **A live API is down.** The order-status tool times out. Say so plainly and offer a handoff; never fall back to an indexed snapshot of order data that may be stale.
- **A deleted document lingers.** Faster ingestion of new files doesn't remove old ones. Make deletion part of the pipeline, and test that a withdrawn policy disappears from results.

---

## Part 13: Do you even need RAG? Long context, CAG and fine-tuning

Three alternatives deserve an honest hearing.

### Long-context stuffing

Modern models accept context windows of hundreds of thousands of tokens or more. So why not paste the **whole** manual into every prompt?

Sometimes you should. Do the arithmetic first:

| | Long context | RAG |
|---|---|---|
| Input tokens per question | The whole corpus (a 200-page manual is easily 100,000+ tokens) | A few thousand (five chunks) |
| Cost per question | Roughly proportional to corpus size, every time (prompt caching helps if the prefix is identical) | Small and flat |
| Latency | Grows with context length | Low |
| Quality | Strong for small corpora; "lost in the middle" risk for long ones | Depends on retrieval quality |
| Citations and access control | Harder: everything is in, so per-user filtering means per-user prompts | Natural: filter, then cite |

**Rule of thumb:** a small, stable, non-sensitive corpus (a 15-page policy everyone may see) plus low traffic: long context is fine and simpler. A large, changing, permissioned corpus or high traffic: RAG. And measure both on your eval set; don't guess.

**Worked example:** the AirPure manual at about 100,000 tokens, 50 questions a day (illustrative). Long context sends about 5,000,000 input tokens a day; RAG with five chunks of about 600 tokens sends about 150,000, roughly 33 times fewer. Prompt caching narrows the gap only while the prefix is identical and the cache is warm. At 5,000 questions a day the gap is the same ratio on a much bigger bill.

Here's that rule of thumb on two axes. The placements are judgement calls, and traffic matters too, so measure both:

```mermaid
quadrantChart
  title Long context or RAG
  x-axis Small corpus --> Large corpus
  y-axis Stable and open to everyone --> Changing or permissioned
  quadrant-1 RAG
  quadrant-2 RAG, filter first
  quadrant-3 Long context or CAG
  quadrant-4 Usually RAG, measure both
  A fixed FAQ: [0.12, 0.1]
  A short public policy: [0.2, 0.2]
  A long public manual: [0.75, 0.3]
  AirPure support knowledge: [0.72, 0.82]
```

### Cache-augmented generation (CAG)

**The idea** (Chan et al., *"Don't Do RAG"*): for a **small, fixed** knowledge base, preload it into the model's context once and reuse the cached computation for every question, skipping retrieval altogether. On Azure OpenAI the practical version is **prompt caching**: put the fixed knowledge at the **start** of the prompt, identical every time, so cached input tokens are billed at a discount and processed faster. Great for a fixed FAQ; useless for a large or permissioned corpus.

> **Boundary check:** CAG breaks the moment the knowledge changes or differs by user: each change invalidates the cache, and each permission set needs its own prefix. It's an optimisation for small, shared, stable text, nothing more.

### RAG plus fine-tuning (RAFT)

**The idea** (Zhang et al., *"RAFT"*): fine-tune a model on examples that contain the question, **a mix of relevant and distractor documents**, and an answer that **quotes the relevant one** and ignores the distractors. The model gets better at *using* retrieved context in your domain: picking the right chunk, ignoring noise, citing properly.

> **Aha!** Notice what RAFT does **not** do: it doesn't put the *facts* into the model. Facts still come from retrieval. Fine-tuning teaches the **skill of reading**, not the **content**. That's the same rule as Chapter 3: RAG for knowledge, fine-tuning for behaviour. On Azure, fine-tuning lives in Microsoft Foundry ([Choosing and customising models](#azure-models)). Try it only after prompt and retrieval improvements have plateaued and you have a few hundred good training examples.

> **Mini-challenge:** AirPure's warranty policy changes every quarter. A teammate proposes fine-tuning the model on the policy "so we don't need retrieval". What happens next quarter?

<details><summary>Answer</summary>

The model keeps answering from the old policy, confidently and without citations, until someone retrains it. Facts that change belong in retrieval, where an update is a re-index. Fine-tuning (RAFT included) teaches the skill of reading retrieved text, not the content.

</details>

---

## The big comparison table

Quality gains are **typical directions, not promises**. Your eval set decides.

| Pattern | Fixes | Quality gain | Extra latency | Extra cost | Complexity | Best for |
|---|---|---|---|---|---|---|
| Naive vector RAG | No grounding at all | Baseline | — | — | Low | Prototypes |
| Hybrid search | Missed codes, part numbers | High | Very low | Very low | Low | Everyone, by default |
| Semantic ranker | Right chunk ranked too low | High | Low | Low | Low | Everyone, by default |
| Query rewriting | Typos, chatty questions | Medium | Low | Low | Low | Consumer chat |
| Multi-query / RAG-Fusion | Low recall on phrasing | Medium | Medium | Medium | Low | Vague questions |
| HyDE | Question and answer worded differently | Medium | Medium | Medium | Low | Technical docs |
| Step-back | Over-specific questions | Low–Medium | Low | Low | Low | "Can I...?" rules |
| Decomposition | Compound questions | High on those | Medium | Medium | Medium | Comparisons, multi-part |
| Self-query filters | Filter values hidden in text | Medium | Low | Low | Medium | Catalogues, many products |
| Parent-child | Chunks lack context | High | Low | Low | Medium | Long manuals |
| Sentence window | Key facts in single sentences | Medium | Low | Low | Medium | Specs, safety notes |
| Contextual headers | Ambiguous chunks | High | None at query time | Ingestion only | Medium | Large document sets |
| Summary index | Wrong-document matches | Medium | Medium | Ingestion + 1 search | Medium | Thousands of similar docs |
| Hypothetical questions | Short questions vs formal docs | Medium–High | Low | Ingestion only | Medium | FAQ-style support |
| Multi-vector | Mixed signals in one chunk | Medium | Low | Storage | Medium | Text plus images |
| Reranking (beyond built-in) | Ranking precision | Medium | Medium | Medium | Low | High-stakes answers |
| Compression | Long, noisy context | Medium | Medium | Medium | Medium | Parent-child setups |
| Dedup / MMR | Repeated chunks | Low–Medium | Very low | None | Low | Duplicated content |
| Edge ordering | Lost in the middle | Low | None | None | Low | Many chunks per prompt |
| Conversational condense | Follow-ups and pronouns | High in chat | Low | Low | Low | Any chat |
| Agentic RAG | Multi-step, multi-source questions | High on those | High | High | High | Assistants and copilots |
| Corrective RAG | Bad retrieval goes unnoticed | Medium | Medium | Medium | Medium | Noisy corpora |
| Self-critique | Ungrounded answers | Medium | Medium | Medium | Medium | Regulated answers |
| GraphRAG | Whole-corpus themes | High on those | High | High (indexing) | High | Reports, investigations |
| Text-to-SQL | Numbers in databases | High on those | Medium | Low–Medium | High | Internal analytics |
| Multimodal RAG | Images and diagrams | High on those | Low (if captioned at ingestion) | Ingestion | Medium | Manuals, photos |
| Multilingual RAG | Cross-language misses | High on those | Low | Low | Medium | Global products |
| Web grounding | Stale knowledge | High on fresh topics | Medium | Medium | Medium | Current events, public info |
| Long context / CAG | Retrieval misses in small corpora | Varies | High for big context | High per question | Low | Small, stable, public docs |
| RAFT fine-tuning | Poor use of retrieved context | Medium | None | Training | High | Mature systems, plateaued quality |

## The maturity ladder

Climb one rung at a time, and only when the eval set says the rung below is solid.

```mermaid
flowchart TB
  L0["Rung 0 · Naive vector RAG<br/>prototype only"] --> L1["Rung 1 · The Chapter 3 baseline<br/>structure-aware chunks, hybrid, semantic ranker,<br/>checked citations, security filters, not-found"]
  L1 --> L2["Rung 2 · Better questions and shelves<br/>rewrite or condense, contextual headers,<br/>parent-child, hypothetical questions"]
  L2 --> L3["Rung 3 · Self-checking<br/>reranker thresholds, corrective retrieval,<br/>groundedness detection"]
  L3 --> L4["Rung 4 · Agentic<br/>Foundry IQ or an agent with tools,<br/>multiple sources, capped rounds"]
  L4 --> L5["Rung 5 · Specialised engines<br/>GraphRAG for themes, text-to-SQL for numbers,<br/>multimodal for images"]
```

> **Aha!** Most production systems that work well live on **rungs 1 to 3**. Rungs 4 and 5 aren't "better", they're **for different questions**. A copilot that answers warranty questions in 800 ms doesn't need GraphRAG; a monthly trends report doesn't need sub-second latency.

> **Boundary check:** the ladder is an order of dependencies, not a schedule. Skipping rung 1 to reach rung 4 means an agent searching an index with no hybrid search, no threshold and no citation check: a faster way to be wrong.

## Decision guide: symptom → pattern

Start with the Chapter 3 baseline. Then read your eval failures and your "not found" logs, find the symptom, and add the matching pattern. One change at a time, measured before and after.

Before the table, a quick triage to find which drawer to open:

```mermaid
flowchart TB
  fail["A failed eval question"] --> kind{"Where does the answer live?"}
  kind -->|"in a database"| db["Fixed tools,<br/>then text-to-SQL"]
  kind -->|"spread across everything"| th["Clustering and summaries,<br/>then GraphRAG"]
  kind -->|"in images or diagrams"| img["Caption images<br/>at ingestion"]
  kind -->|"in a document"| top50{"Is a right chunk<br/>in the top 50?"}
  top50 -->|"no"| q{"Messy, compound<br/>or a follow-up?"}
  q -->|"yes"| fq["Fix the question<br/>rewrite, decompose, condense"]
  q -->|"no"| fs["Fix the shelf and the search<br/>hybrid, headers, parent-child"]
  top50 -->|"yes"| top5{"In the top 5?"}
  top5 -->|"no"| fr["Fix the ranking<br/>semantic ranker, threshold"]
  top5 -->|"yes"| fa["Fix the answer step<br/>citation check, groundedness"]
```

| Symptom you observe | Likely cause | Try this first | Then this |
|---|---|---|---|
| Misses exact codes, order numbers, part numbers | Vector-only search | Hybrid search | Keep codes verbatim in rewrites |
| Right chunk exists but ranks 8th | Rough first-stage ranking | Semantic ranker + threshold | Extra reranker |
| Typos and chatty questions fail | Messy queries | Query rewriting | Multi-query |
| Short questions miss long formal docs | Question/answer wording gap | Hypothetical-question indexing | HyDE |
| Misses multi-part questions | One search per question | Decomposition | Foundry IQ agentic retrieval |
| Follow-ups like "does it cover that?" fail | No conversation context | Condense to a standalone question | Summary memory |
| Answers lack surrounding detail | Chunks too small | Parent-child | Sentence window |
| Chunks are ambiguous ("it", "this model") | Lost document context | Heading paths, contextual headers | Summary index |
| Wrong product's manual is retrieved | Similar documents compete | Self-query filters | Summary index |
| Same paragraph appears five times | Duplicate content | Dedupe at ingestion | MMR |
| Long answers ignore middle sources | Too much context | Fewer, better chunks | Edge ordering, compression |
| Confident answers from weak sources | No relevance gate | Reranker threshold | Corrective RAG |
| Answers include unsupported claims | No answer check | Citation check in code | Groundedness detection, self-critique |
| "What are the themes / trends?" fails | Answer spread across the corpus | Clustering + summaries | GraphRAG global search |
| "How many / how much?" fails | Answer is in a database | Fixed parameterised tools | Text-to-SQL on curated views |
| Questions about photos or diagrams fail | Text-only index | Caption images at ingestion | Multimodal embeddings |
| Non-English questions fail | Language mismatch | Cross-lingual embeddings, check per-language recall | Translate question or content |
| Answers are out of date | Slow ingestion | Faster schedules, event-driven updates | APIs as tools, web grounding |
| Bills are too high | Too many tokens per question | Fewer chunks, compression, small models for helper steps | Prompt caching, rethink agentic rounds |

> **Watch out!** The most common mistake is the **pattern pile-up**: rewrite + HyDE + multi-query + decomposition + CRAG + agentic, all at once, because each sounded good. Latency triples, costs quadruple, and nobody can tell which piece helped. **One pattern, one measurement, one decision.** Keep a change log ([Chapter 6](#azure-production)).

> **Mini-challenge:** the eval shows "wrong product's manual is retrieved" on 12% of questions and "typos fail" on 3%. You have time for one change this sprint. Which, and what do you measure?

<details><summary>Answer</summary>

Self-query filters (or contextual headers) for the wrong-product problem: it's four times as common. Measure the "right product" rate and recall@5 on that slice before and after, and check the overall score didn't drop. Typo rewriting can wait for the next sprint.

</details>

## Measuring every stage

A RAG system has a **librarian** and a **reader** (Chapter 3). Patterns live in both, so measure both, separately.

| Stage | Metric | What it tells you | How on Azure |
|---|---|---|---|
| Retrieval | **Recall@k / hit rate** | Is a correct chunk in the top k? | Labelled questions + your own harness; Foundry's document-retrieval evaluation computes ranking metrics when you supply labels |
| Retrieval | **MRR / NDCG** | How high do correct chunks rank? | Same labels |
| Context | **Context precision** | How much of what you passed is actually relevant? | A retrieval / relevance evaluator, or a calibrated judge |
| Answer | **Groundedness** | Is every claim supported by the sources? | Code citation check + Foundry's groundedness evaluator or Content Safety groundedness detection |
| Answer | **Relevance / completeness** | Does it actually answer the question, all parts? | Foundry relevance and completeness evaluators, calibrated by hand |
| Answer | **Correctness** | Is it right? | An answer key, written by people |
| Answer | **Citation accuracy** | Do citations point at the right source? | The code check, plus expected source ids |
| Behaviour | **Refusal correctness** | Does it say "not found" when it should? | 15–20% unanswerable questions |
| Operations | Latency p50/p95, tokens and cost per question, tool calls per question | Is it affordable and fast? | Tracing and Application Insights ([Chapter 6](#azure-production)) |

Pattern-specific slices to add to your eval set:

- **Multi-part** questions (for decomposition and agentic RAG).
- **Multi-turn** scripted conversations (for conversational RAG).
- **Messy** questions with typos and slang (for rewriting).
- **Theme** questions with a human-written expected summary (for GraphRAG).
- **Numeric** questions with exact expected values (for text-to-SQL).
- **Image** questions (for multimodal).
- **Non-English** questions (for multilingual).

> **Aha!** Evaluate the **retrieval half** with plain code and labels whenever you can: it's fast, cheap, deterministic and runs in CI on every pull request. Save the model-as-judge evaluators for the **answer half**, and calibrate them on twenty hand-checked examples before you trust them.

> **Boundary check:** stage metrics only mean something if the labels are right. If the "expected chunk" for a question is itself out of date, a better retriever scores worse. Review the labels whenever the documents change.

## The AirPure journey: from naive to GraphRAG

Here's how the AirPure Support Copilot actually climbed the ladder, one measured step at a time. (A worked story: the team's decisions, not benchmark numbers.)

The whole climb at a glance, then the story stage by stage:

```mermaid
timeline
  title The AirPure climb, one measured step at a time
  Stage 1 : Naive vector RAG : great demo, codes failed
  Stage 2 : Hybrid, semantic ranker and checks : honest not found
  Stage 3 : Condense step for follow-ups : contextual headers in airpure-kb-v3
  Stage 4 : Foundry IQ knowledge base : agent tool, capped at three rounds
  Stage 5 : Monthly GraphRAG batch : themes report reviewed by a person
```

**Stage 1 · Naive (the first afternoon).** Vector search over the manual. The demo looked great. The eval set showed the problem: questions with error codes ("E07") and order numbers failed, and three of the unanswerable questions got invented answers.

**Stage 2 · Hybrid + semantic ranker + checks (Chapter 3).** Keyword search caught the codes, the semantic ranker lifted the right chunks into the top 5, and a reranker threshold plus the citation check turned invented answers into honest "not found". Recall@5 on the single-source slice went up, and the unanswerable slice stopped failing. This is where most of the quality came from, and it's where most teams should spend their first weeks.

**Stage 3 · Conversational.** Launch in the website chat revealed the follow-up problem: "does it cover that?" failed every time. Adding the **condense** step (one small-model call) fixed the multi-turn slice. The team also added **contextual chunk headers** after noticing that chunks from the AirPure 300 and 500 manuals were being confused; re-indexing into `airpure-kb-v3` with headers improved the "right product" rate, so v3 became live and v2 stayed for rollback.

**Stage 4 · Agentic with Foundry IQ.** Customers kept asking compound questions ("Is it covered, how do I send it back, and will I get the new model?"). The team moved retrieval to a **Foundry IQ knowledge base** over the existing index plus the returns-policy folder in Blob Storage, using the GA extractive retrieval and keeping **their own** grounded generation and citation check. The agent from Chapter 4 got it as a tool next to the scoped `lookup_order`, with a cap of three rounds. The multi-part slice improved; average latency went up, so simple single-topic questions still use the fast Chapter 3 path, chosen by a cheap router.

**Stage 5 · GraphRAG for monthly trends.** Product managers wanted "what are customers struggling with?" The team did **not** add it to the live chat. A monthly batch job runs GraphRAG over **masked ticket summaries**, and global search produces a themes report that a person reviews. Indexing cost is estimated and budgeted before each run.

What they **didn't** add, and why: HyDE (the hypothetical-question index already fixed the wording gap, and HyDE added latency without moving recall on their eval), RAFT fine-tuning (quality hadn't plateaued; retrieval fixes were still paying off), and long-context stuffing (the corpus is permissioned and changes weekly).

> **Real-world scenario:** Each stage above began with a **symptom in the logs or the eval set**, not with "this paper looks cool". That's the whole method of this page in one sentence.

## Pitfalls hall of fame

| Pitfall | What happens | Do this instead |
|---|---|---|
| Adding patterns without an eval set | No idea what helped; costs climb | Build the eval set first (Chapter 3), one change at a time |
| Rewriter "fixes" order numbers and codes | Keyword search misses them | Keep codes verbatim; search with the original text too |
| Model chooses the security filter (self-query) | Data leaks | Model picks only enum-narrowing filters; security filter from the session, ANDed on top |
| Showing HyDE's fake answer, or using it as a source | Invented "facts" with a citation | Fake answers are for searching only |
| Summarising during compression | Citation quote check can't work | Extract verbatim sentences |
| Agent loops with no cap | Slow, expensive, sometimes endless | Max rounds, max tool calls, timeouts |
| GraphRAG in a live chat | Seconds of latency, big indexing bill | Batch reports, or a lighter entity filter |
| Text-to-SQL on raw tables with a write-capable login | Data damage or leaks | Read-only identity, curated views, parse-and-validate, row caps |
| Captioning images on every question | Huge token bill | Caption once at ingestion |
| Web results trusted like your own docs | Indirect prompt injection | Prompt Shields, delimiters, domain allow-lists |
| Long-context stuffing a permissioned corpus | Users see each other's content | Filter first: RAG |
| Still calling "On Your Data" | Requests fail after its retirement | Migrate to Foundry IQ or app-managed RAG, re-run evals |

## Mini-challenges

1. **Name the drawer.** For each customer message in this page's hook, say which of the five pipeline places failed and which pattern you'd try first.

   <details><summary>Answer</summary>

   "That thing again": the question (condense); the two-product comparison, the question (decomposition); "complaining about most", the search can't see it (clustering, then GraphRAG); "how many replacements", the answer lives in a database (fixed tools or text-to-SQL); the photo, the shelf is text-only (caption images at ingestion).

   </details>

2. **Rewrite safely.** Write a rewrite prompt, then test it on ten messy questions containing order numbers and error codes. How many codes survive unchanged? Fix the prompt until all do.

   <details><summary>Answer</summary>

   Expect a few codes to be "normalised" at first (A-55821 becoming A55821). The fix is an explicit "copy codes exactly" rule with an example, plus searching the original text on the keyword leg, so even a slipped code still matches.

   </details>

3. **Two indexes, one decision.** Build `airpure-kb-v2` with hypothetical-question vectors. Run recall@5 on both indexes over the same 50 questions. Keep or revert, and write one line in a change log explaining why.

   <details><summary>Answer</summary>

   The decision rule matters more than the result. Keep only if recall@5 improves beyond run-to-run noise on the same questions and nothing else gets worse; otherwise revert and write down the numbers, so nobody repeats the experiment blind.

   </details>

4. **Condense test.** Write five three-turn conversations whose last message only makes sense with history ("and the other one?"). Check your condense step produces standalone questions that retrieve the right chunks.

   <details><summary>Answer</summary>

   The usual failures are a pronoun resolved to the wrong product and a topic switch that keeps old sources. Score the retrieved chunk ids for the last turn, not the wording of the condensed question.

   </details>

5. **SQL guardrail.** Feed your `validate()` function these: a `DELETE`, two statements separated by `;`, a `SELECT` from a table not on the allow-list, and a valid query. Does each behave correctly?

   <details><summary>Answer</summary>

   The `DELETE` and the two statements raise `ONLY_SINGLE_SELECT`, the unlisted table raises `TABLE_NOT_ALLOWED`, and the valid query comes back with a row cap. Add a `SELECT ... INTO` case too: it should raise `SELECT_INTO_NOT_ALLOWED`.

   </details>

6. **Long context or RAG?** Your company has a 12-page travel policy that every employee may read, about 50 questions a day. Decide between long context, CAG-style prompt caching and RAG. Write down the token arithmetic that justifies your choice.

   <details><summary>Answer</summary>

   12 pages is roughly 6,000 to 8,000 tokens (illustrative). At 50 questions a day that's about 300,000 to 400,000 input tokens a day, which is modest, and identical prefixes make prompt caching effective. The policy is open to everyone and stable, so long context with caching is simpler than RAG. Revisit if the policy grows or gets permissioned sections.

   </details>

### Check yourself

1. What are the five places in the pipeline where a RAG pattern can plug in?

<details><summary>Answer</summary>

The question, the shelf (index), the search, the clean-up after the search, and the answer, with a control loop (conversational, agentic, corrective) on top.

</details>

2. Why is the semantic ranker's score also a "not found" detector?

<details><summary>Answer</summary>

It measures how well each chunk answers the question. If no chunk clears a threshold chosen from your eval data, there's nothing to answer from, so the model isn't called.

</details>

3. In self-query, which part of the filter may the model influence, and which must it never touch?

<details><summary>Answer</summary>

It may choose narrowing filters from an enum you control (product, document type, date range). It must never touch the security filter, which code builds from the session and ANDs on top.

</details>

4. What does GraphRAG's global search answer that vector search can't, and why is it a poor fit for live chat?

<details><summary>Answer</summary>

Themes and trends spread across the whole collection, which no top-k search can see. It does map-reduce over many community summaries, which takes seconds and costs a lot to index.

</details>

5. Why should compression extract sentences rather than summarise them?

<details><summary>Answer</summary>

Extracted sentences are verbatim, so the citation quote check still works. A summary is new text, and a quote from it proves nothing about the source.

</details>

6. What replaced Azure OpenAI "On Your Data" after its retirement on 14 October 2026?

<details><summary>Answer</summary>

A Foundry IQ knowledge base (optionally behind Foundry Agent Service), or classic, app-managed RAG as in Chapter 3. Neither is a drop-in copy, so re-run your evaluation after migrating.

</details>

7. RAFT fine-tuning teaches the model what, exactly: facts or a skill?

<details><summary>Answer</summary>

A skill: using retrieved context well, picking the right chunk and ignoring distractors. Facts still come from retrieval.

</details>

8. What happens if you remove the reranker threshold "to answer more questions"?

<details><summary>Answer</summary>

Answerable questions refused drop a little, but unanswerable questions start getting answered from weak, irrelevant chunks: confident inventions with citations attached. Choose the threshold from the eval set and the cost of each kind of error.

</details>

## Sources

- Microsoft Learn: "Retrieval Augmented Generation (RAG) in Azure AI Search" and "RAG and generative AI: Azure AI Search"
- Microsoft Learn: "Agentic retrieval overview – Foundry IQ (Azure AI Search)" (learn.microsoft.com/azure/search/agentic-retrieval-overview), "What is Foundry IQ?" and "Foundry IQ FAQ"
- Microsoft Learn: "Using your data with Azure OpenAI in Microsoft Foundry Models (classic)" and the On Your Data API reference (retirement notice, 14 October 2026)
- Microsoft Learn: "Semantic ranking in Azure AI Search", "Hybrid search" and "Relevance scoring in hybrid search using Reciprocal Rank Fusion (RRF)"
- Microsoft Learn: "Index projections" and "Integrated data chunking and embedding in Azure AI Search"
- Microsoft Learn: "Multiple vector fields and multivector queries", "Scoring profiles" and "Security filters for trimming results"
- Microsoft Learn: "Multimodal embeddings with Azure AI Vision" and "Document Intelligence layout model"
- Microsoft Learn: "Grounding with Bing Search" tool in Foundry Agent Service
- Microsoft Learn: "Prompt caching with Azure OpenAI in Microsoft Foundry Models"
- Microsoft Learn: "Evaluate generative AI apps" (retrieval, groundedness, relevance and completeness evaluators) and "Groundedness detection" in Azure AI Content Safety
- Microsoft Research: GraphRAG project and documentation (microsoft.github.io/graphrag); Edge et al., 2024, *From Local to Global: A Graph RAG Approach to Query-Focused Summarization*; the LazyGraphRAG blog post
- Lewis et al., 2020, *Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks*
- Gao et al., 2022, *Precise Zero-Shot Dense Retrieval without Relevance Labels* (HyDE)
- Zheng et al., 2023, *Take a Step Back: Evoking Reasoning via Abstraction in Large Language Models*
- Asai et al., 2023, *Self-RAG: Learning to Retrieve, Generate, and Critique through Self-Reflection*
- Yan et al., 2024, *Corrective Retrieval Augmented Generation* (CRAG)
- Liu et al., 2023, *Lost in the Middle: How Language Models Use Long Contexts*
- Zhang et al., 2024, *RAFT: Adapting Language Model to Domain Specific RAG*
- Chan et al., 2024, *Don't Do RAG: When Cache-Augmented Generation is All You Need for Knowledge Tasks*
- Carbonell and Goldstein, 1998, *The Use of MMR, Diversity-Based Reranking* (maximal marginal relevance)
