---
title: RAG patterns · every type of RAG system
track: Azure AI Playbook
date: 2026-12-01
summary: The full list of RAG designs, from naive RAG to query rewriting, HyDE, parent-child chunks, reranking, conversational, agentic, corrective, GraphRAG, text-to-SQL, multimodal and long-context options. For each: when it wins, what it costs, how to build it on Azure and how to measure it.
---

On Monday, the demo was perfect. On Tuesday, the real customers came, and nobody had shown them the demo questions. After this page, you can find the exact place where a RAG system (search first, then answer) gets lost. And from about thirty patterns, you can pick the one that repairs it.

## Learning objectives

After reading this page, you'll be able to:

- Find which stage of a RAG system failed
- Choose a pattern that matches the problem you measured
- Compare patterns by quality, delay and cost
- Build the patterns with Azure services
- Measure each stage to prove that a change helped

## In short

[Chapter 3](#azure-rag-search) built one solid RAG system: structure-aware chunks, hybrid search, the semantic ranker and citations checked in code. That basic system answers most questions well.

**This page lists everything else**: about thirty RAG patterns, grouped by *where* they fit in the pipeline. For each one you get:

- the idea;
- when it wins;
- what it costs in time and money;
- how to build it on Azure;
- how to prove that it helped.

The golden rule never changes: **add a pattern only when a measured problem asks for it.**

> **Related tracks:** Read [RAG and LLM Applications: Ch 8 · Agentic RAG, corrective RAG, Self-RAG and GraphRAG](#rag-agentic-graphrag). Also read [RAG and LLM Applications: Ch 5 · Chunking strategies and metadata enrichment](#rag-chunking).

## Words you need

| Word | Simple meaning |
|---|---|
| RAG | Search your documents first, then let the model answer from them |
| Pipeline | A chain of steps, one after another |
| Chunk | One small piece of a document |
| Embedding | A list of numbers that stands for the meaning of a text |
| Hybrid search | Keyword and vector search together |
| Reranker | A model that reads the top results again and sorts them |
| Citation | A note that says which source a sentence came from |
| Recall@5 | How often a correct chunk is in the top 5 results |
| Filter | A yes or no rule that removes results |
| Agentic | The model decides the next step itself, in a loop |
| Graph | Things and the links between them |
| Text-to-SQL | The model writes a database query from a question |
| Latency | How long one request takes |
| Multimodal | Works with images and sound, not only text |

## The hook: the bot that passed the demo and failed on Tuesday

Between the applause and the trouble, only one thing changed: the people who asked.

The AirPure Support Copilot from Chapter 3 did very well in its demo. "How often do I change the filter?" Perfect answer, perfect citation. The team celebrated.

Then real customers arrived. It is Tuesday of launch week, 10:20 a.m. Pankaj has the escalation queue (problems passed to people) open.

It is filling with chats where the copilot said "I couldn't find that" to very easy questions. Kavya looks over his shoulder, scrolls, and says, "It isn't wrong. It's lost." Real customers do not ask demo questions:

- *"It's doing that thing again."* (What thing? It was in the message three turns ago.)
- *"Is the 300 quieter than the 500, and can I swap my filter between them?"* (Two products, two questions, one sentence.)
- *"What are customers complaining about most this month?"* (No single chunk has that answer. It is spread over 4,000 tickets.)
- *"How many replacements did we send to Germany in March?"* (That answer is in a database, not a document.)
- *"Here's a photo of the error light. What does it mean?"* (A photo has no words.)

All of these broke the basic system, and **a better prompt fixes none of them**. Each needs a different RAG *pattern*. That is what this page is: a toolbox. Each drawer has a label that says which problem it fixes.

> **Aha!** RAG is not one technique. It is a **pipeline with five places where you can make it smarter**: the question, the store (index), the search, the clean-up after search, and the answer. Almost every famous RAG paper or product feature is a clever method at one of these five places. When you see the five places, all the short names (HyDE, CRAG, RAG-Fusion, GraphRAG...) become a simple map.

## The map: where each pattern plugs in

Each pattern belongs to one of five places. For example, a customer types "3oo" with two letters instead of two zeros. That's a problem of the question, and the best index in the world doesn't repair it.

```mermaid
flowchart TB
  Q["1 · The question<br/>rewrite, expand, decompose, extract filters"] --> IDX["2 · The shelf<br/>parent-child, sentence window, context headers,<br/>summaries, hypothetical questions, multi-vector"]
  IDX --> S["3 · The search<br/>keyword, vector, hybrid, graph, SQL, web"]
  S --> P["4 · After the search<br/>rerank, compress, dedupe, reorder"]
  P --> G["5 · The answer<br/>bind citations, grade, critique, retry"]
  G --> CTRL["Control loop on top<br/>conversational, agentic, corrective, self-checking"]
  CTRL -.->|"search again"| Q
```

Kavya puts her finger on the first failed chat. "So the bot is bad at follow-ups?"

"Look one place earlier," you say. "The customer wrote 'that thing again', and we searched for exactly these words."

"Then it's drawer number 1. The question."

Do it like Kavya. When something goes wrong, first ask **which of the five places failed**. Then open the matching drawer.

> **Watch out!** Did you build anything on **Azure OpenAI "On Your Data"** (the `data_sources` option on chat completions, also called "Azure OpenAI with your data")? It was **retired on 14 October 2026**. Your Azure AI Search index still exists, but the managed ingestion and the built-in answer writing are gone.
>
> There are two replacements: a **Foundry IQ knowledge base** (with Foundry Agent Service if you want), or **classic RAG that your app manages**, like Chapter 3. Neither is an exact copy of the old feature. So plan a small move, and run your test set again after it.

## Pattern 0: naive RAG, the honest starting point

This is the simplest form of RAG. Know it first, because every other pattern fixes one of its weak points.

Naive RAG is the textbook version, close to the original RAG paper. It works like this: **embed the question, get the top k chunks by vector similarity, put them in the prompt, generate.**

```mermaid
flowchart TB
  Q["Question"] --> E["Embed the question"]
  E --> V["Vector search, top k"]
  V --> PR["Paste chunks into the prompt"]
  PR --> A["Generate the answer"]
```

| | |
|---|---|
| **Wins when** | Prototypes; small, clean document sets about one topic |
| **Fails when** | Exact codes ("E07"), part numbers, questions with several parts, follow-ups, anything that needs more than one chunk |
| **Cost / latency** | The cheapest possible |
| **On Azure** | Azure AI Search vector query, or even a list in memory for a demo |

> **Aha!** Chapter 3's basic system is already **two big steps past naive**. It adds **hybrid** search (keywords find "A-55821" and "E07") and the **semantic ranker** (an expert second look at the top 50). If you skipped these, do them first. They give the most value for the effort in all of RAG.

**The everyday analogy:** you ask a question in a library by taking the five books nearest to you. If you are in the right row, it works very well. Vector search usually does "stand" near the right topic. So naive RAG looks great in demos and fails without any warning on the rest.

> **Boundary check:** naive RAG has no idea of "nothing useful". It always returns k chunks, so the model always gets something to answer from. Without a minimum score, every question with no answer becomes a confident made-up answer.

Everything below assumes you start from the Chapter 3 basic system. `retrieve(question, user_groups)` returns reranked chunks. `answer()` gives an answer based on sources, with checked citations. The code examples use the `llm()` and `settings()` helpers from [Chapter 2](#azure-workbench).

---

## Part 1: Fix the question before you search (pre-retrieval)

"Can't we ask the customers to write clear questions?" asks Pankaj.

"We can ask," you say. "And then they write like people."

Customers ask questions the way people talk: unclear, with several parts, full of "it" and "that thing". Search engines want short, exact queries that make sense on their own. The patterns in this part **translate** human questions into good searches.

> **Aha!** Think of a great hotel concierge (the person who helps guests). A guest says, "Somewhere nice for tonight, not too far, my wife hates fish." The concierge does not type that into a search box. They **rewrite** it: "Romantic restaurants within 1 km, vegetarian-friendly, open after 8 pm." Pre-retrieval patterns (steps before search) are your concierge.

### 1. Query rewriting

**The idea:** a small, fast model rewrites the user's question into a clean search query. It fixes typing mistakes, writes short forms in full, adds the product name and removes chat words.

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
| **Wins when** | Untidy, chatty input with many typos; mobile users; users whose first language is different |
| **Cost / latency** | One small-model call, usually a few hundred milliseconds |
| **On Azure** | A small model deployment in Foundry. Azure AI Search also has **generative query rewriting** as part of semantic ranking. It makes several rewrites on the server. Check whether it is GA or preview in your API version |
| **Measure** | Recall@5 on the "untidy questions" part of your test set, with and without rewriting |

> **Watch out!** Rewriters like to "help" by changing exact strings. If "A-55821" becomes "order A55821", keyword search misses it. Tell the rewriter to keep codes exactly. Search with **both** the original and the rewritten text. Keyword on the original and vector on the rewrite works well.

> **Boundary check:** rewriting fixes **wording**, not **content**. If the manual never mentions bathrooms, no rewrite will find the answer. That is the job of the "not found" path.

**Edge cases and exceptions:**

- **The rewriter answers instead of rewriting.** "filter how often" comes back as "Every 6 months." Keep "output only the query" in the prompt and limit `max_tokens`. Reject output that does not look like a query.
- **The language is lost.** If a German message is rewritten in English, you lose the German keyword search. Keep the original language, or search both ([Part 10](#azure-rag-patterns/h-part-10-rag-in-many-languages)).

### 2. Multi-query and RAG-Fusion

**The idea:** one way of asking finds only one area of the map of meaning. So create **three to five other wordings**, search with each, and join the lists with **Reciprocal Rank Fusion**. This is the same "points for position" method that Azure AI Search uses inside hybrid search. The combination is often called **RAG-Fusion**.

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

Here is RAG-Fusion with the default of four extra wordings. The five searches run at the same time:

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
| **Wins when** | Recall is your problem: the right chunk exists but uses very different words from the questions |
| **Cost / latency** | One small-model call plus N searches (run them at the same time) |
| **Measure** | Recall@5 and MRR (how high the first correct chunk is). If recall does not improve, remove it: it only costs money |

**Worked example:** RRF with `k = 60`, as in `rrf_merge`.

- The chunk "check the filter is seated" is 1st in the original search and 3rd for wording 2.
- It scores 1/61 + 1/63, about 0.0323.
- A chunk that is 1st only for wording 4 scores 1/61, about 0.0164.

So agreement between wordings beats one lucky first place. That is the whole point.

> **Boundary check:** multi-query improves recall only when the right chunk exists with other words. It makes five times more search load for every question. So use it only for the questions that need it, not for all.

**Edge cases and exceptions:**

- **Wordings move off the topic** at `temperature=0.7` (more random), for example "air quality in bedrooms". That is why the original question stays in the list. RRF rewards chunks that the original also found.
- **A rare, exact code** appears in only one wording and loses the vote. Keep codes in every wording, or run hybrid search on the original as one of the lists (the code does).

### 3. HyDE: search with a fake answer

**The idea:** questions and answers look different. "How do I stop the rattle?" is not close to "Check that the filter is seated correctly" on the map of meaning. So first ask the model to **write a possible answer** (it may be wrong, that is fine). Embed *that* and search with it. A fake answer looks like a real answer, so it lands in the right area. This is **HyDE**, Hypothetical Document Embeddings (Gao et al.).

> **Aha!** It is like helping a librarian find a book by reading them a made-up paragraph that *sounds* like it. Every fact in your paragraph may be wrong. The librarian still thinks, "That style, that topic, try shelf 8."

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
| **Wins when** | Short or unclear questions; very technical documents written in a different style from users |
| **Cost / latency** | One generation (longer than a rewrite) plus one embedding |
| **Watch out** | The fake answer is **only for searching**. Never show it, and never give it to the final prompt as a source |

> **Boundary check:** HyDE needs the model to know roughly what an answer looks like. For AirPure error codes that it has never seen, the fake answer points the wrong way with confidence, and recall can drop.

**Edge cases and exceptions:**

- **Invented details.** The fake answer mentions "error E09", which does not exist. That is why `search_text` stays on the **real** question. Invented codes never reach the keyword search.
- **Delay on short questions.** Generating 150 tokens can double the time before the first search. Measure p95 (the time that 95 of 100 requests stay under), not only recall.

### 4. Step-back prompting

**The idea:** some questions are too specific to match anything. Ask the model for the **more general question behind it**. Search for both, and give the model both sets of results. This comes from Zheng et al.'s "Take a Step Back" work.

*"Can I run my AirPure 300 in a bathroom while I shower?"* steps back to a general question. It is *"AirPure 300 operating conditions: humidity and water exposure limits."* The manual has a section for the general question, not for the specific one.

| | |
|---|---|
| **Wins when** | "Can I...?" and "What if...?" questions whose answer follows from a general rule |
| **Cost / latency** | One small-model call, two searches |
| **Measure** | Answer correctness on a set of "apply the rule" questions |

**The everyday analogy:** you ask a pharmacist "can I take this with grapefruit juice?" They do not look up your exact sentence. They check the general rule about what mixes badly with that medicine, then apply it to you. But the pharmacist knows when your case is an exception. The model knows only if the exception is in the text it found.

> **Boundary check:** you must still apply the general rule to the specific question, and sometimes the rule does not decide it. "Avoid humidity above 85%" does not say if a steamy bathroom goes over that. The honest answer quotes the rule and says what it does not cover.

### 5. Query decomposition

**The idea:** questions with several parts need several searches. Split *"Is the 300 quieter than the 500, and can I swap filters between them?"* into smaller questions. Search for each, then answer with all the evidence together.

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
| **Wins when** | Comparisons, "and also" questions, "how do I do X and then Y" |
| **Cost / latency** | One planning call plus one search per smaller question |
| **On Azure** | **Foundry IQ agentic retrieval** does exactly this on the server: plan small searches, run them at the same time, join them (Part 5) |
| **Measure** | Keep a "two sources" group in your test set (Chapter 3's first set has ten); check that both expected chunks are found |

> **Watch out!** The `maxItems: 4` matters. Without a limit, a model may split one question into eleven, and your delay and bill grow with it.

**Worked example:** *"Is the 300 quieter than the 500, and can I swap filters between them?"* becomes three smaller questions:

- noise level of the AirPure 300;
- noise level of the AirPure 500;
- can the two use the same filter.

Each gets `k=3`, so up to nine chunks. The shared "comparison table" chunk is found twice and kept once. The list is limited to eight. Both expected chunks for the two-source test are now there. One single search found only the 300's specification sheet.

> **Boundary check:** decomposition runs the smaller questions separately. Sometimes the second needs the answer to the first ("which model do I own, and what filter does **that** need?"). Then you need steps in order: agentic RAG ([Part 5](#azure-rag-patterns/h-part-5-rag-that-thinks-agentic-rag)).

**Edge cases and exceptions:**

- **Splitting a simple question too much** wastes searches. The prompt says "return it unchanged". Your test should include single questions to check this.
- **The answer drops a part.** The model answers question 1 and forgets 3. Ask for one answer section per smaller question. Check in code that each is there or marked `NOT_FOUND`.

### 6. Self-query: let the model extract filters (safely)

**The idea:** users write filter values in normal language. *"What's the warranty on the AirPure 500 according to the 2026 policy?"* hides two filters: `product = AirPure 500` and `effective_from` in 2026. A small model takes them out as **structured output** (fixed JSON). Then **your code** turns them into an OData filter.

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

> **Watch out!** This is the one place where the model *does* affect filters, so set a strict limit. The model may choose filters that **make the search smaller**, from an **enum (fixed list) that you control**: product, document type, date range. It may **never** touch the **security** part of the filter (`access_groups`, customer id). Code always builds that part from the session and adds it with AND. If the model's filter returns nothing, search again without it, and do not answer "not found" yet.

Here is where that limit is. The model only touches the narrowing side. The security side comes from the session and is always added with AND:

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

**Worked example:** *"What's the warranty on the AirPure 500 according to the policy?"* gives `product = "AirPure 500"` and `doc_type = "policy"`. Code builds `access_filter(...) and product eq 'AirPure 500' and doc_type eq 'policy'`. A customer who writes "the big one" gets `product = null`, because the list has no such value. The search then runs without the product filter.

**Edge cases and exceptions:**

- **Filtering too much.** The customer asks about filters in general, and the model picks "AirPure 300". If there are no results or very few, search again with the security filter only, as in the diagram.
- **A date range** needs fields with a type (a year as a whole number, checked against a range in code). Never put free text into OData. The schema above takes only product and document type; add date fields in the same way.

> **Boundary check:** self-query helps only when your chunks have clean labels. If half the documents have no `product` field, the filter hides them without telling anyone. Check how many documents have each field before you switch it on.

> **Mini-challenge:** choose the first pattern for each message. (a) "filtr chnage 3oo??" (b) "Is the Mini cheaper to run than the 300, and is it quieter?" (c) "Can I use it in a caravan?" (d) "warranty terms for the AirPure Mini".

<details><summary>Answer</summary>

(a) Query rewriting. (b) Decomposition: two products, two facts for each. (c) Step-back: the manual has general operating conditions, but no caravan section. (d) Self-query: the product name becomes a filter from the list. Then chunks from the 300 manual cannot push out the Mini's.

</details>

---

## Part 2: Build a smarter shelf (indexing patterns)

The earlier patterns fix the *question*. Indexing patterns fix the *store*: what you save, and how.

"So we load every document again?" asks Kavya. "That sounds expensive."

"You pay at ingestion, once per document," you say. "A pattern from Part 1 costs a little at every question."

"And we have many more questions than documents." So many indexing patterns are surprisingly cheap.

> **Aha!** Chunking has a basic conflict. **Small chunks are easy to find**: they are about one thing, so they match exactly. **Big chunks are easy to understand**: they keep the text around them. Most indexing patterns are clever ways to get **both**: search small, read big.

### 7. Small-to-big: parent-child retrieval

**The idea:** index **small child chunks** (a few sentences) for exact matching. Each child points to its **parent** (the whole section). Search the children, and give the parents to the model.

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

**On Azure:** with integrated vectorization, Azure AI Search **index projections** can save each child as its own search document with a `parent_id` field. You can also do it with your own push pipeline: keep children in the index, and parents in Blob Storage, Cosmos DB or a second index.

```python
def small_to_big(question: str, user_groups: list[str]) -> list[dict]:
    children = retrieve(question, user_groups, k=10)
    parent_ids = list(dict.fromkeys(c["parent_id"] for c in children))[:4]   # dedupe, keep rank order
    return [load_parent(pid) for pid in parent_ids]                          # full sections
```

| | |
|---|---|
| **Wins when** | Long manuals and policies where the answer needs the paragraph around it |
| **Cost** | More storage; bigger prompts (bigger chunks go to the model) |
| **Watch out** | Citations must point to the **parent** that was shown, and the quote check must use the parent text |

**Worked example (sizes illustrative):** ten children come back for "my purifier is rattling".

- Six share parent 8.3, two share parent 4.1, and two have their own parents.
- Remove repeats, keep the order, and stop at four parents.
- The model gets four full sections of about 600 tokens: about 2,400 tokens.
- Ten children alone would be about 1,000 tokens.

You pay for more tokens. In return, the answer includes the "stop using the unit" warning next to the matched sentence.

> **Boundary check:** small-to-big works only if parents are sensible pieces. A "section" of 5,000 tokens fills the prompt. Split very big parents at subheadings.

### 8. Sentence window

**The idea:** small-to-big taken as far as it can go. Index **single sentences**. At query time, return each matched sentence **with N sentences before and after it**.

| | |
|---|---|
| **Wins when** | Dense technical text where one sentence holds the key fact (specifications, safety notes) |
| **Cost** | Many more index entries (and embeddings) per document |
| **On Azure** | Store `doc_id` and `position` on each sentence; fetch neighbours with a filter like `doc_id eq 'man-300' and position ge 41 and position le 47` |

**Worked example:** the matched sentence is number 44 of `man-300`. The window is three on each side, which is the 41 to 47 filter in the table. The match says "Do not operate above 85% humidity". Sentence 45, which the window adds, says "except in Dry mode". Without the window, the answer would be wrong.

**Edge cases and exceptions:**

- **Windows that cross a heading** take in the first sentences of the next section. Store a section id too, and cut the window at the section edge.
- **Two matches close together** give windows that overlap. Join them before you send them, or the same sentences appear twice.

### 9. Contextual chunk headers and contextual retrieval

**The idea:** a chunk that says *"It is covered for 2 years"* is useless alone. Chapter 3 already adds the **heading path** at the start ("AirPure 300 manual › Warranty › What is covered"). A bigger version goes further. At ingestion, ask a small model to write **one or two sentences that explain where this chunk is in the whole document**. Embed that text together with the chunk. Some companies call this "contextual retrieval".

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

> **Aha!** See that the document comes **first** and is the same for every chunk of that document. This is on purpose. Azure OpenAI's **prompt caching** reuses an identical start of a prompt (at least 1,024 tokens) and charges less for those cached input tokens. Process a document's chunks one after another, and most of the input comes from the cache. See [Tokens and cost engineering](#azure-tokens-cost).

| | |
|---|---|
| **Wins when** | Chunks full of "it" and "see above"; long documents with many similar sections |
| **Cost** | One small-model call **per chunk at ingestion**, then nothing extra per question |
| **Measure** | Recall@5 before and after, on the same test set. Build a **new index with a version number** to compare |

**Worked example:** take the chunk *"It is covered for 2 years"*. It is embedded together with a second text. *"From the AirPure 500 manual, Warranty section: the motor warranty, separate from the 30-day replacement window."* Now "how long is the AirPure 500 motor warranty?" finds it. "AirPure 300 warranty" no longer finds it, because the added text names another product.

> **Boundary check:** the whole document must fit in that call. For a 300-page manual, send the section, not the document. The added text is written by a model, so check some of it by hand. A wrong sentence labels a chunk wrongly until you index again.

### 10. Summary indexes (hierarchical retrieval)

**The idea:** build **two levels**: a small index of **document summaries**, and the normal chunk index. First use summaries to find the right *documents*. Then search *chunks* only inside those documents.

> **Aha!** It is how you use a library. First the catalogue ("which books are about warranties?"), then the list at the back of the right book.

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
| **Wins when** | Thousands of similar documents (a manual per product, a policy per country), where chunks from the wrong document look useful but are not |
| **Cost** | One summary per document at ingestion; two searches per question |
| **On Azure** | Two indexes, or one index with a `level` field (`summary` / `chunk`) and a `doc_id` filter on the second search |

> **Boundary check:** if the first search picks the wrong documents, the second cannot fix it. Keep the top three documents, not only one. If the document scores are close, search all chunks without a filter.

### 11. Hypothetical-question indexing

**The idea:** the opposite of HyDE. At ingestion, ask a model to write **the three to five questions that this chunk answers**. Index those questions (as text and as a vector) with the chunk. At query time, **user questions match the written questions**. A question is usually much closer to another question than to an answer.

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
| **Cost** | One generation per chunk at ingestion; one extra vector field |
| **Watch out** | A person should check some of the questions; a wrong question teaches the index a wrong link |

**Worked example (positions illustrative):** the warranty chunk gets three generated questions, including "Is the fan covered by warranty?". Geeta writes "is a noisy fan covered". This is much closer to that question than to the formal rule. So `questions_vector` puts the chunk 1st, while `content_vector` alone put it 4th.

> **Boundary check:** generated questions cover what the model **expected** people to ask. Real questions from your logs are better examples. Add the most common questions with no answer to the generation prompt.

### 12. Multi-vector: several fingerprints per chunk

**The idea:** one embedding is one fingerprint. A chunk can have several: one for the **content**, one for the **title/heading path**, one for its **generated questions**, one for an **image caption** (Part 9). Azure AI Search allows **several vector fields** in one document. One query can search several of them at once and join the results with RRF, as the code above shows. A weight per field lets you trust one more than another (check the `weight` option on vector queries in your SDK version).

| | |
|---|---|
| **Wins when** | Mixed content (text and images), or when titles hold most of the meaning |
| **Cost** | More embeddings and storage; a little slower queries |
| **Measure** | Try each vector field alone, then together; keep the mix only if recall improves |

> **Boundary check:** every vector field adds embedding cost at ingestion, storage and a little query time. If a field never improves recall, it is only cost. Remove it.

> **Try this yourself:** Take your Chapter 3 index and create `airpure-kb-v2` with a `questions_vector` field. Generate questions for 50 chunks. Run your recall@5 test on both indexes. This one test teaches you the habit of "measure, then keep or undo".

> **Mini-challenge:** you add contextual headers in a new index. Recall@5 rises from 78% to 86%. p95 query delay does not change, but the ingestion bill goes up. Do you keep it?

<details><summary>Answer</summary>

Almost certainly yes. Contextual headers cost money only at ingestion, once per chunk, and nothing per question. That is why the delay did not change.

Eight points of recall for a one-time cost is one of the best trades on this page. Point the alias to the new index, and keep the old one so you can go back.

</details>

---

## Part 3: Clean up after the search (post-retrieval)

Search returns possible results. For example, fifty chunks come back for a rattling fan, and only five are worth reading. These patterns decide **which of them the model sees, how much of each, and in what order**. It is like the difference between giving someone a heap of printed pages and giving them a tidy summary with the key lines marked.

### 13. Reranking

**The idea:** the first search is fast but rough. A **reranker** reads the top results again *together with the question* and re-orders them. Rerankers are **cross-encoders**: they look at the question and chunk side by side. This is much more accurate than comparing two separate vectors, but too slow for the whole index. So get 50 cheaply, then carefully pick the best 5.

| Option on Azure | What it is | Notes |
|---|---|---|
| **Semantic ranker** (Azure AI Search) | Microsoft's built-in reranker on the top 50 hybrid results, with a 0–4 reranker score | One setting; the default choice ([Chapter 3](#azure-rag-search)) |
| **Rerank models in the Foundry catalogue** | Cross-encoder rerankers from other companies (for example `Cohere-rerank-v4.0-pro` and `-fast`, and the newer v5, all GA and sold by Azure as of December 2026), deployed from Microsoft Foundry | Check availability and terms in your region |
| **An LLM as reranker** | Ask a small model to score each chunk 0–3 for relevance | Flexible but slower and more expensive; good for experiments |
| **Your own cross-encoder** | An open-source cross-encoder on Azure Machine Learning | Full control; you run it |

> **Aha!** The reranker's score also **detects "not found"**. In Chapter 3, chunks below `MIN_RERANKER_SCORE` are removed. If none are left, the model is not called at all. Choosing that number from your test data is one of the most useful hours on a RAG project.

**The everyday analogy:** hiring. A keyword filter picks fifty CVs in seconds. Then a person reads the best ones against the job description. But that person can phone a referee. The reranker can only re-order what is already in the short list.

**Worked example:** choosing `MIN_RERANKER_SCORE` from the eval set (illustrative rates):

| Threshold | Unanswerable questions answered anyway | Answerable questions wrongly refused |
|---|---|---|
| 1.5 | 4% | 2% |
| 2.0 | 1% | 6% |

"With 2.0, more customers hear 'not found', although the answer is there," says Kavya. "Those chats all come to my team."

"Yes, that's the price," you say. "With 1.5, more customers get an answer that we made up."

Kavya remembers the five years of warranty from Chapter 3. "Then send us the chats."

So AirPure chooses 2.0. Which number is right depends on the cost of each mistake.

> **Boundary check:** reranking cannot save a chunk that is not in the first top 50. If recall@50 is low, fix the question or the store first.

### 14. Context compression

**The idea:** a 600-token chunk may have only one useful sentence. **Compression** cuts each chunk down to the parts that matter for the question, before generation. It either **copies out** the useful sentences (a small model or a scoring step picks them) or **summarises**.

| | |
|---|---|
| **Wins when** | Big parent chunks (Pattern 7), high cost from long input, slow answers |
| **Cost** | A small-model call per chunk, or one call for a batch |
| **Watch out** | **Prefer copying sentences to summarising.** Copied sentences are still exact, so Chapter 3's quote check still works. A summary is new text, and quotes from it prove nothing |

**The everyday analogy:** a highlighter pen, not a rewrite. You give someone the original page with the two useful lines marked. But a person can still see the unmarked text around them. The model sees only what you kept.

**Edge cases and exceptions:**

- **The exception sentence is lost.** "Covered for 30 days" is kept, but "unless the unit was dropped" is not. Keep whole clauses. Keep every sentence that starts with "unless", "except" or "only if".
- **Compression costs more than it saves.** One small-model call per chunk can cost more than the tokens you remove. Put the chunks into one call, and measure the real saving.

### 15. Deduplication and diversity (MMR)

**The idea:** five almost identical chunks waste four fifths of your context. For example, the same warranty paragraph stands in the manual, the FAQ and the returns policy. **Maximal Marginal Relevance (MMR)** picks chunks that are useful for the question **and different from the chunks already picked**.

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

A cheaper first step: **remove duplicates by content hash** at ingestion, and join results with the same `doc_id` and section.

**Worked example:** with `lam=0.7`, the warranty rule from the manual is already chosen. Two candidates are left.

- The FAQ copy of that rule: relevance 0.9, similarity 0.95 to the chosen chunk. Score: 0.7 × 0.9 − 0.3 × 0.95 = 0.345.
- The returns-policy chunk: relevance 0.8, similarity 0.3. Score: 0.56 − 0.09 = 0.47.

MMR picks the returns chunk. The model gets a new fact, not a repeat.

> **Boundary check:** looking for difference can remove a second source that you wanted. For example, the same rule in the current and the old policy. Adjust `lam` on the test set. A higher value means more relevance and less difference.

### 16. Ordering: beat "lost in the middle"

**The idea:** Liu et al. studied this in **"Lost in the Middle"**. Models use information at the **start and end** of a long input more reliably than information in the **middle**. So when you send many chunks, put the **strongest** first, the **second strongest** last, and the weakest in the middle.

```python
def edge_order(chunks_best_first: list[dict]) -> list[dict]:
    front, back = [], []
    for i, c in enumerate(chunks_best_first):
        (front if i % 2 == 0 else back).append(c)
    return front + back[::-1]          # 1, 3, 5, ... 6, 4, 2
```

> **Watch out!** The better fix is **fewer chunks**. If you need this ordering, you probably send too much. Five excellent chunks beat twenty average ones, on quality *and* on cost.

> **Boundary check:** this ordering works only if your ranking is right. If the best chunk is really 3rd, you have put the best evidence in the middle on purpose. Fix ranking first.

### 17. Citation binding

**The idea:** generation is not finished until every claim is **linked** to evidence. Chapter 3 already does the strongest form: numbered sources, one quote per citation, and **a code check that each quote is really in its source**. For example, the answer says "covered for 2 years [S1]". Then the quote must stand in S1, word for word. Other forms to know:

| Variation | How | When |
|---|---|---|
| **Quote check** (Chapter 3) | Exact match of the quote inside the source, after text clean-up | Always; it is cheap and strict |
| **Sentence-level citations** | Every sentence ends with `[Sx]`; code rejects fact sentences with no citation | Answers that customers see |
| **Groundedness detection** | Azure AI Content Safety's groundedness detection checks the answer against the sources and marks claims with no support | A second check for free-text answers ([Chapter 6](#azure-production)) |
| **Post-hoc attribution** (adding sources afterwards) | Generate first, then use embeddings to match each sentence to the best source | Old answers that you cannot generate again |

**Edge cases and exceptions:**

- **Different characters.** The source has curly quotes and a non-breaking space, but the model writes straight quotes. Clean both sides (quotes, spaces, upper or lower case) before you compare.
- **A quote that covers two chunks.** It cannot match either one. Ask for each quote from one source only, or check against the parent text (Pattern 7).

> **Mini-challenge:** the context has 20 chunks, with the same warranty paragraph four times. Answers often ignore an important returns-policy chunk at position 11. Which two patterns do you use, and in which order?

<details><summary>Answer</summary>

First remove duplicates (content hash, then MMR) to remove the repeats. Then cut to about five chunks with the reranker threshold. With five chunks, the returns chunk is no longer lost in the middle, and you rarely need edge ordering at all.

</details>

---

## Part 4: RAG that talks, conversational RAG

"It's doing that thing again," Pankaj reads from the chat. "Which thing?"

"You see?" you say. "You need the messages before it. The search needs them too."

> **Aha!** Search engines have no memory. "Does it cover that?" is clear **to a person who heard the last three messages**. To Azure AI Search it means nothing. Conversational RAG (RAG in a chat) is mostly one small, very important step: turn the follow-up into a **standalone question** (one that makes sense alone) before you search.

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

Conversational RAG also needs these:

- **Keep summaries, not full chats.** Keep the last few turns word for word, and a short summary of the older ones. Do not put 40 turns into every prompt.
- **Search again on every turn** with the standalone question. Old sources become useless as the topic changes.
- **Notice a topic change.** If the standalone question is about something new, drop the old sources completely.
- **Limits come from the session.** The customer's identity and access to orders come from the login. They do not come from anything said in the chat. [Chapter 4](#azure-agents) covers chat limits and passing to a person.

| | |
|---|---|
| **Cost / latency** | One small-model call per turn (skip it on the first turn) |
| **Measure** | Write **multi-turn test cases**: a short scripted chat plus the expected chunk ids for the last turn |

**The everyday analogy:** a waiter takes over a table in the middle of a meal. Without the note ("table 6, the man is allergic to nuts"), nobody can answer "is the dessert safe?". The condense step writes that note before every search. But the waiter's note is about one table. The condense step sees only the last few turns, so older facts must be in the summary.

**Worked example:**

| Turn | Geeta writes | Standalone question sent to search |
|---|---|---|
| 1 | "My AirPure 300 rattles." | (first turn, no condense) "My AirPure 300 rattles." |
| 2 | "Does the warranty cover that?" | "Does the AirPure 300 warranty cover a rattling fan?" |
| 3 | "And what about the Mini I bought my mum?" | "Does the AirPure Mini warranty cover a rattling fan?" |

Turn 3 changes the product. So the sources from turn 2 are dropped, and a new search runs.

> **Boundary check:** the condense step can only understand words it can see. If "that" means something from twenty turns ago that the summary dropped, the standalone question is wrong. Search then follows the wrong question. When the model is not sure, ask the customer.

**Edge cases and exceptions:**

- **Two possible meanings of "it".** "The 300 rattles and the Mini smells. Is it covered?" Tell the condense step to keep both, or to ask which one.
- **Injection through history.** Earlier turns are customer text. Mark the chat as data in the condense prompt, as the code does with tags.

---

## Part 5: RAG that thinks, agentic RAG

Every pattern so far follows fixed steps: rewrite, search, generate. **Agentic RAG** lets the model choose the steps. The model decides **if** it should search, **what** to search for and **which source** to use (manuals? orders database? web?). It reads the results. Then it decides if it should **search again** before answering.

> **Aha!** Classic RAG is a student who gets three pages and hears "answer from these". Agentic RAG is a researcher with a library card. They look something up, see that they need a second fact, check another book, then write the answer. It is smarter and slower, and you should limit how many books they can take.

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

**Option A: your own tool loop.** The plain Azure OpenAI v1 API with **tool calling** (the model asks your code to run a function) is enough. You build the whole loop yourself and control everything:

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

**Option B: Foundry IQ knowledge bases (agentic retrieval).** You do not write the planning loop. You define **knowledge sources** (an existing search index, Blob Storage, OneLake and others) and group them in a **knowledge base**.

A retrieve call takes the conversation and uses a model to plan small searches. It runs them **at the same time** with hybrid search and semantic ranking. It returns joined sources with references.

Agents in Foundry Agent Service can use the knowledge base as a tool. Other apps can call it directly, also through MCP.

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

> **Watch out!** Some teams cannot use preview features. Microsoft's own advice for them is the GA **extractive** retrieval mode (the knowledge base returns source text), with **your app writing the answer**. That is good news: your Chapter 3 prompt and citation check stay exactly where they are.

**Option C: an agent with a search tool.** In **Foundry Agent Service**, add Azure AI Search (or a Foundry IQ knowledge base) as a built-in tool. Or in **Microsoft Agent Framework**, register your `retrieve` function as a tool, as [Chapter 4](#azure-agents) does for `lookup_order`. The agent runtime runs the loop for you.

| | Own loop (A) | Foundry IQ (B) | Agent with tools (C) |
|---|---|---|---|
| Control | Full | Medium | Medium |
| Code | Most | Least | Little |
| Several source types | You connect them | Built in | Through tools |
| Best for | Strict flows with legal rules | Knowledge shared by many apps and agents | Assistants that also do actions |

| Agentic RAG overall | |
|---|---|
| **Wins when** | Questions with several parts or open questions; several knowledge sources; questions that sometimes need no search |
| **Cost / latency** | Several model calls and searches per question; **always** limit the rounds |
| **Measure** | Answer correctness, groundedness, **number of tool calls per question** and delay (watch for loops) |

> **Watch out!** Agentic does not mean without control. The model chooses *queries*, never *permissions*. Every tool still applies the session's security filter in code. The final answer still goes through the citation check.

**Worked example:** *"My order A-55821 rattles: is it covered, and how do I send it back?"*

- Round 1: the model calls `search_knowledge("AirPure 300 warranty rattling fan")` and gets sources S1 to S5.
- Round 2: it calls `search_knowledge("AirPure returns process")` and gets S6 to S10.
- Round 3: there are no tool calls, so the loop stops. `final_grounded_answer` writes the answer with S2 and S7, and the citation check confirms them.

That is two tool calls and three model calls. Classic RAG made one search and one call. This is the extra delay you pay for a question with several parts.

> **Boundary check:** an agent decides **when** to search. So it can also decide **not** to, and answer from memory. The citation check catches this (no valid sources, no answer). The round limit controls cost. It does not promise that the agent searched for the right thing.

**Edge cases and exceptions:**

- **The limit is reached in the middle of the work.** After three rounds, the model still wants to search. `final_grounded_answer` must answer with what it has, or say which part it could not find. It must not loop again.
- **The same query three times.** Small models sometimes repeat a search with tiny changes. Count almost identical queries in code and stop early.

> **Mini-challenge:** for "How often do I change the AirPure 300 filter?", a teammate wants to send every question through the agentic loop "for consistency". What does it cost, and what would you do?

<details><summary>Answer</summary>

Every simple question now needs at least two model calls and extra planning time, with no better quality. Do what the AirPure team did in Stage 4. A cheap router sends one-topic questions down the fast Chapter 3 path. Only questions with several parts or sources go to the agent. Measure both paths separately.

</details>

---

## Part 6: RAG that checks itself, corrective RAG and self-RAG

Two research ideas made one simple point famous: **check your own homework before you give it in.** The first checks what the search found. The second checks what the model wrote.

### Corrective RAG (CRAG)

**The idea** (Yan et al.): after search, a small **grader** labels each chunk *relevant*, *ambiguous* (not clear) or *irrelevant*. If enough chunks are relevant, continue. If not, **change course**: rewrite the query and search again, try another source (the web, another index), or say "not found".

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

> **Aha!** On Azure you often get most of CRAG for free. The **semantic ranker's score** *is* a relevance grade. Use it first. Add an LLM grader only if your test shows that the reranker threshold is not enough.

**Worked example:** follow `corrective_retrieve`.

- Eight chunks come back for "it's doing that thing with the light".
- Only one is graded RELEVANT, which is fewer than two.
- So it rewrites once to "AirPure 300 indicator light blinking meaning" and searches again.
- This time three are RELEVANT, and it returns them.

If the second try had also failed, `good` would be short or empty. Then the caller would say "not found" and pass the case to a person.

> **Boundary check:** a grader judges if text is relevant, not if it is true. A relevant chunk from an old policy passes every check. Eight grading calls per question also add up. That is why you use the reranker score first.

### Self-RAG and self-critique

**The idea** (Asai et al.): the original Self-RAG trained a model to write special "reflection" signals: *do I need to search? is this passage relevant? is my answer supported?* In practice, teams copy this with **a critique (checking) step**. After generating, check the answer: citation check, groundedness detection, or a judge prompt. If it fails, **try once more** with feedback, or say "not found".

| | CRAG | Self-critique |
|---|---|---|
| Checks | The **found chunks** | The **written answer** |
| Usual check on Azure | Semantic ranker score, small-model grader | Chapter 3 citation check, Content Safety groundedness detection |
| Cost | A grade per chunk (or free with reranker scores) | One extra check per answer; sometimes a retry |
| Watch out | Retry loops with no end: limit to one or two | A judge that is too kind to its own model: check the judge |

> **Mini-challenge:** an answer fails the citation check because one quote does not match its source. Self-critique tries once more with feedback, and the second try passes. What should you log, and why?

<details><summary>Answer</summary>

Log the failure, the retry and the reason (which citation failed), as counts per day. A rising retry rate is an early warning that search or the prompt has changed for the worse, even while customers still see good answers. Retries hide problems unless you count them.

</details>

---

## Part 7: RAG that sees the whole forest, GraphRAG

Ask the baseline Copilot: *"What are customers complaining about most this quarter?"*

It searches, finds five tickets that say "complaint", and summarises **those five**. The real answer is spread over **thousands** of tickets: "rattling fans after the March firmware update, late filter delivery in the EU, confusing app pairing". No top-5 search can see it.

> **Aha!** Vector RAG is a **magnifying glass**: great for "find the paragraph that answers this". Some questions need a **satellite photo**: "what are the main themes across everything?" GraphRAG makes that photo in advance.

**The idea** (Microsoft Research, Edge et al., *"From Local to Global: A Graph RAG Approach to Query-Focused Summarization"*):

- At indexing time, a model reads every chunk and takes out **entities** (products, parts, error codes, countries) and **relationships** ("E07 error → occurs after → firmware 2.3").
- These make a **knowledge graph**.
- The graph is split into **communities** (groups of closely related entities).
- The model writes a **summary for each community**, at several levels of detail.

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
| **Local search** | Everything connected to one entity | "What do we know about error E07: causes, affected models, fixes?" |
| Newer modes (for example DRIFT search in the open-source project) | Mixing local detail with the wider picture | Check the project docs for current options |

**On Azure:** Microsoft's **GraphRAG** is an open-source Python project. You connect it to your Azure OpenAI deployments (chat and embedding) and storage. You run indexing as a batch job (for example in Azure Container Apps jobs or Azure Machine Learning), and you query from your app.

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
| **Cost** | **Indexing is expensive**: a model reads every chunk to find entities and write summaries. Run it as a scheduled batch, on summaries, not raw text. Estimate the token bill first ([Tokens and cost](#azure-tokens-cost)) |
| **Latency** | Global search works through many summaries in parts and joins them (map-reduce): seconds, not milliseconds. Great for reports, poor for live chat |
| **Lighter alternatives** | There are three cheaper options. Microsoft Research's **LazyGraphRAG** idea leaves most of the costly summarising until query time. A simple **entity filter** (save entities in a filterable field at ingestion) gives "everything about E07" with plain Azure AI Search. A nightly **clustering + summary** job on ticket embeddings can answer "top themes" cheaply |

> **Real-world scenario:** The AirPure team does not put GraphRAG in the customer chat at all. They run it **every month** on masked ticket summaries, and a product manager reads the "top themes" report. One run found a group that linked *rattling*, *firmware 2.3* and *units shipped in March*. No single ticket showed this. Right tool, right place.

> **Boundary check:** GraphRAG's themes are only as good as the entities it finds. The graph shows the data as it was at the last indexing run. Use it for patterns across a collection. Do not use it for "what does clause 7.1 say?". There, plain RAG is faster, cheaper and more exact.

**Edge cases and exceptions:**

- **One thing, many names.** "E07", "error E-07" and "the E7 light" become three points in the graph and split the evidence. Make codes and product names the same before indexing, or give a list of entities.
- **Personal data in the graph.** Customer names would become entities with links. Index only masked summaries, as AirPure does.

> **Mini-challenge:** a product manager wants "the top complaint themes this month" every Monday. A monthly GraphRAG run is too slow and costly to run every week. What is the lighter option?

<details><summary>Answer</summary>

A weekly clustering job on ticket embeddings, with a short summary per group from a small model. It is in the "lighter alternatives" row above. It answers "top themes" cheaply. Keep GraphRAG monthly for the deeper "how is X connected to Y" questions.

</details>

---

## Part 8: RAG over tables and databases, structured-data RAG

*"How many replacements did we send to Germany in March?"* No document has that number. It is a **query**, and the answer is in a database. Using vector search on database rows is the usual mistake: it cannot count, add or filter in a reliable way.

### Text-to-SQL (natural language to SQL)

**The idea:** the model writes a SQL query from the question and a description of the schema (the table design). **Your code checks it** and runs it read-only. The model then explains the result.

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

These rules are a must:

1. **Read-only identity.** The app's managed identity has `SELECT` on a few **views** (saved queries that look like tables), and nothing else. Checking the query is a second lock, not the only lock.
2. **Prepared views, not raw tables.** Clear column names, written meanings, no private columns.
3. **Row-level security from the session.** For customer questions, the database limits the data to that customer (for example Azure SQL row-level security), or code sets a view parameter. The model's `WHERE` clause never does this.
4. **Show your work.** Return the SQL with the answer, so staff can trust it or correct it.
5. **Few-shot examples** (a few question → SQL pairs for your schema) improve accuracy more than any clever prompt ([Prompt engineering](#azure-prompt-engineering)).

> **Watch out!** Text-to-SQL is best for **analysts and staff inside the company**, where a person notices a wrong number. For customers, use **fixed tools with parameters** (`get_order_status(order_id)`), not written SQL. That is the "search to find, exact lookup to decide" rule from [Chapter 4](#azure-agents).

**Worked example:** *"How many replacements did we send to Germany in March?"*

- The model writes `SELECT SUM(replacements) FROM v_replacements_by_country WHERE country = 'DE' AND month = '2026-03'`.
- `validate()` checks that it is one `SELECT` on an allowed view, and adds a limit of 200 rows.
- The read-only identity runs it.
- The answer shows the number with the SQL next to it.

See that the model chose March 2026, but the question did not say which March. The explanation should say what it assumed, so the analyst can correct it.

**Edge cases and exceptions:**

- **`SELECT ... INTO`** looks like a read but creates a table in T-SQL. The checking code now rejects it, and the read-only identity is the second protection.
- **Unclear time words** ("last month", "this year") depend on today's date and time zone. Put the date in the prompt and show the exact date range in the answer.

### Tables inside documents

Price lists and specification sheets are **tables** inside PDFs. Extract them with **Document Intelligence's layout model** (or the Document Layout skill in Azure AI Search). Keep them as Markdown tables. Keep the **header row with every group of rows**. For example, a row says "AirPure 500", and then come three numbers. Without the header, nobody knows which one is the noise level. You can also add a one-line summary of each table in normal words for vector search.

> **Boundary check:** a table chunk without its header row is only numbers with no meaning. If a price table covers three pages, repeat the header in every chunk. If not, the model may read filter life in months as prices.

### Hybrid: tools on the database plus RAG on documents

Most real copilots need both. *"My order A-55821 is rattling. Is it still under warranty?"* needs the **delivery date** (database, exact lookup) **and** the **warranty rule** (documents, RAG).

Give the agent two tools: a `lookup_order` limited to this customer, and `search_knowledge`. Let it combine them (Part 5). The order lookup is exact, and the policy is found and cited.

Code does or checks the sum ("delivered 28 days ago, within the 30-day window").

Here is that question step by step, with each fact from the right place:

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

> **Mini-challenge:** a customer asks in the chat, "How many AirPure 300s have been returned this year?" Text-to-SQL is available. Should the customer chat use it?

<details><summary>Answer</summary>

No. Text-to-SQL is for staff, where a person catches a wrong number. The number is also private business information. The customer chat has fixed, limited tools about **their** orders only. This question gets a polite no, or is passed to a person.

</details>

---

## Part 9: RAG beyond text, multimodal RAG

Manuals are full of **diagrams** ("the filter latch is here"), and customers send **photos** ("this light is blinking red"). Text-only RAG can see neither.

There are three ways to make the store "see":

| Approach | How | On Azure | Best for |
|---|---|---|---|
| **Caption, then search text** | At ingestion, a chat model that reads images describes each one ("Diagram: the filter latch is on the left side panel"); index the description as text | Chat model with image input; newer Azure AI Search skills can cut images out of documents and describe them (some in preview) | Diagrams, screenshots, charts: easy and works very well |
| **Image embeddings** | Embed images and text into the **same** vector space, so a text question can find an image, or a photo can find a manual page | Azure AI Vision **multimodal embeddings** (with a skill and a vectorizer in Azure AI Search) | Finding the manual page from a photo; product catalogues |
| **Layout-aware extraction** | Take out text, tables and figures with their positions and page numbers | Document Intelligence layout; Content Understanding ([Chapter 5](#azure-beyond-text)) | Scanned PDFs, forms, complex page designs |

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

At answer time, return the **image link** with the text citation. Then the customer sees the real diagram, not only a description.

> **Watch out!** Images also cost tokens, often many ([Chapter 5](#azure-beyond-text) explains why). Write captions **once, at ingestion**, not on every question. Photos from customers can show faces, addresses and order labels. Treat them as private data.

**The everyday analogy:** a museum audio guide describes each painting, so you can find "the one with the red boat" without seeing it. Captions do the same for diagrams. But an expert wrote and checked the guide. A model writes your captions, so check some of them like any other generated text.

> **Boundary check:** a caption holds only what the captioning prompt asked for. The prompt may say "name every labelled part", but the question is about the colours of the lights. Then the caption may not mention them. Write the caption prompt from real customer questions.

---

## Part 10: RAG in many languages

AirPure sells in Germany, France and India. A customer writes in German, but the manual is in English. What now?

| Option | How | Trade-off |
|---|---|---|
| **Cross-lingual embeddings** (one map for many languages) | Modern embedding models (including the `text-embedding-3` family) put similar meanings close together across many languages, so a German question can find an English chunk | The simplest; check recall for each language in your test set |
| **Translate the question** | Translate it to English with **Azure AI Translator** (or the model), search, and answer in the user's language | One extra call; keyword search works again |
| **Translate the content** | Index official translations as separate documents, with a `language` field and an analyzer per language in Azure AI Search | Best quality where translations exist; more to look after |

Rules that prevent trouble:

- Store a `language` field on every chunk.
- Use the right **language analyzer** for keyword search on each language field.
- Tell the model *"answer in the user's language, quote sources in their original language"*, so the citation check still matches exactly.
- Put questions that are not in English into your test set (Chapter 3's first set has a place for them).

**Worked example:** a German customer asks *"Wie oft muss ich den Filter beim AirPure 300 wechseln?"*

- Vector search, with a many-language embedding model, finds the English "filter replacement interval" chunk.
- Keyword search looks for German words in an English field and finds nothing. So hybrid search works with only one half.
- Translating the question for keyword search brings back both halves.
- The answer is written in German, with the quote kept in English, so the citation check still matches.

> **Boundary check:** search quality across languages differs from language to language. The average recall may look fine while one language is poor. Measure each language separately.

---

## Part 11: Personalised and permission-aware RAG

What may this person see? And what helps this person most? These are two questions, and only the first one is about security.

> [!IMPORTANT]
> Filtering by who may see a document is a security rule. Build it from the signed-in session, not from the model.

People often mix up two different ideas:

- **Permission-aware RAG** (security): *what may this user see?* [Chapter 3](#azure-rag-search) covers it in depth. It needs `access_groups` on every chunk and filters built from the **session**. It also needs a test that fails if a customer ever sees a staff chunk. Azure AI Search has built-in **document-level access control** with Microsoft Entra permissions. It is still growing. Check which parts are GA before you rely on it, and keep your own test in any case.
- **Personalised RAG** (usefulness): *what is most useful for this user?* Boost chunks for the **products the customer owns**, their **country's** policies, their **language** or their **support level**. Use filters for strict rules ("only policies for Germany"). Use **scoring profiles** or query-time boosting for preferences ("prefer the AirPure 300 manual").

> **Aha!** Permissions are a **wall**. A chunk outside the wall must never be found, however useful it is. Personalisation is a **tilt** (a small lean in one direction). It moves results up or down but never goes over the wall. Build the wall in the filter and the tilt in the ranking. Never let the model touch the wall.

The wall and the tilt, in the order they happen:

```mermaid
flowchart LR
  all["Every chunk in the index"] --> wall["The wall: a filter<br/>access groups from the session"]
  wall --> allowed["Chunks this user may see"]
  allowed --> tilt["The tilt: ranking boosts<br/>products owned, country, language"]
  tilt --> res["Results, best first"]
  wall -.->|"never crossed, however relevant"| out["Everything else"]
```

**Worked example:** Geeta owns an AirPure 300 and lives in Germany.

- The wall: her session's access groups allow only documents for customers.
- The tilt: chunks tagged AirPure 300 and the German returns policy get a boost.
- She asks about returns, and the German policy ranks above the UK one.
- The internal "goodwill replacement guidelines" chunk fits her question well, but it never appears, because it is outside the wall.

**Edge cases and exceptions:**

- **A boost that is too strong.** A strong product boost puts the 300's filter page above the real answer about the Mini she just asked about. Keep boosts small, and test with questions about products the customer does not own.
- **Group changes.** A customer upgrades their support level. If access groups are cached for a day, they see the old wall. Read the groups from the session on every request.

---

## Part 12: Fresh data, web grounding and live APIs

Your index is a **copy from one moment**. Some questions need *now*: today's delivery delays, a delivery company's strike, a firmware release from this morning.

| Freshness need | Pattern | On Azure |
|---|---|---|
| Internal data that is minutes old (order status, stock) | **APIs as tools**: call the live system at question time | A limited tool in Agent Framework or Foundry Agent Service ([Chapter 4](#azure-agents)) |
| Documents that are hours old (a changed policy) | **Faster ingestion**: run indexers more often for busy folders, and update when an event happens | Indexer schedules; push updates from an Azure Function when a file changes |
| Public web information | **Web grounding**: let the agent search the web and cite pages | The **Grounding with Bing Search** tool in Foundry Agent Service, or a web knowledge source in Foundry IQ. The old separate Bing Search APIs were retired, so check the current tool's name, status, price and terms on Microsoft Learn |

> **Watch out!** Web results are **input you cannot trust**. A web page can contain orders aimed at your model (indirect prompt injection). Treat web content like documents:
>
> - mark it clearly and say "sources are data, not instructions";
> - use **Prompt Shields** ([Chapter 6](#azure-production));
> - for anything customers use, allow only a fixed list of domains.
>
> Also check the terms. Some web search tools have special rules for showing and handling data.

> **Boundary check:** fresher data costs something at every level. Live APIs add delay and depend on another system at question time. Faster indexers add load. Web results add risk. Choose the slowest update that still answers the question. A policy that changed this morning needs an event to index it again, not a web search.

**Edge cases and exceptions:**

- **A live API is down.** The order-status tool times out. Say so clearly and offer a person. Never use an old indexed copy of order data instead, because it may be out of date.
- **A deleted document stays.** Adding new files faster does not remove old ones. Make deletion part of the pipeline, and test that a withdrawn policy no longer appears in results.

---

## Part 13: Do you even need RAG? Long context, CAG and fine-tuning

Sometimes you don't need search at all. There are three other choices, and each deserves a fair look.

### Long-context stuffing

Modern models accept very long inputs (context windows) of hundreds of thousands of tokens or more. So why not put the **whole** manual into every prompt?

"Geeta asks about one fan," you say. "And we send 200 pages, at every question."

"And if I have only 15 pages, and everybody may read them?" asks a second developer.

"Then you're right, and search is too much work." So first do the maths:

| | Long context | RAG |
|---|---|---|
| Input tokens per question | All your documents (a 200-page manual is easily 100,000+ tokens) | A few thousand (five chunks) |
| Cost per question | Grows with the size of your documents, every time (prompt caching helps if the start of the prompt is identical) | Small and steady |
| Latency | Grows with input length | Low |
| Quality | Strong for small document sets; "lost in the middle" risk for long ones | Depends on search quality |
| Citations and access control | Harder: everything is included, so filtering per user means a different prompt per user | Easy: filter, then cite |

**Simple rule:**

- A small, stable, non-sensitive set (a 15-page policy that everyone may see) with few users: long input is fine and simpler.
- A large, changing set with permissions, or many users: RAG.

Measure both on your test set. Do not guess.

**Worked example:** the AirPure manual is about 100,000 tokens, with 50 questions a day (illustrative).

- Long input sends about 5,000,000 input tokens a day.
- RAG with five chunks of about 600 tokens sends about 150,000.
- That is roughly 33 times fewer.

Prompt caching makes the gap smaller only while the start of the prompt is identical and the cache is still active. At 5,000 questions a day, the ratio is the same, but the bill is much bigger.

Here is that rule as a chart with two sides. The positions are opinions, and the number of users matters too, so measure both:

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

**The idea** (Chan et al., *"Don't Do RAG"*): you have a **small, fixed** knowledge base. Load it into the model's context once and reuse the saved work for every question. You skip search completely. On Azure OpenAI, the practical form is **prompt caching**. Put the fixed knowledge at the **start** of the prompt, identical every time. Then cached input tokens cost less and are processed faster. It is great for a fixed FAQ and useless for a large set or one with permissions.

> **Boundary check:** CAG stops working when the knowledge changes or differs by user. Each change breaks the cache, and each permission set needs its own prompt start. It only makes small, shared, stable text cheaper and faster.

### RAG plus fine-tuning (RAFT)

**The idea** (Zhang et al., *"RAFT"*): fine-tune a model on examples. Each has the question, **some useful and some distracting documents**, and an answer that **quotes the useful one** and ignores the others. The model gets better at *using* found text in your subject: picking the right chunk, ignoring noise and citing properly.

> **Aha!** See what RAFT does **not** do: it does not put the *facts* into the model. Facts still come from search. Fine-tuning teaches the **skill of reading**, not the **content**. This is Chapter 3's rule: RAG for knowledge, fine-tuning for behaviour. On Azure, you fine-tune in Microsoft Foundry ([Choosing and customising models](#azure-models)). Try it only when better prompts and search no longer improve results, and you have a few hundred good training examples.

> **Mini-challenge:** AirPure's warranty policy changes every quarter. A teammate wants to fine-tune the model on the policy "so we don't need retrieval". What happens next quarter?

<details><summary>Answer</summary>

The model keeps answering from the old policy, with confidence and without citations, until someone trains it again. Facts that change belong in search, where an update means indexing again. Fine-tuning (also RAFT) teaches the skill of reading found text, not the content.

</details>

---

## The big comparison table

Kavya goes down the column "Quality gain" with a pen. "High, high, high. Let's take all of these."

"Read the small words too," you say. "'High on those' means: only for questions of that kind."

"And for all the other questions?"

"You wait, you pay, and nothing gets better."

So read the column "Fixes" first. If you don't have that problem, go to the next line.

> [!TIP]
> The gains in this table are common results, not promises. Your own test set decides.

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
| Reranking (beyond built-in) | Order of results | Medium | Medium | Medium | Low | Answers where mistakes are costly |
| Compression | Long context with noise | Medium | Medium | Medium | Medium | Parent-child setups |
| Dedup / MMR | Repeated chunks | Low–Medium | Very low | None | Low | Duplicate content |
| Edge ordering | Lost in the middle | Low | None | None | Low | Many chunks per prompt |
| Conversational condense | Follow-ups and words like "it" | High in chat | Low | Low | Low | Any chat |
| Agentic RAG | Questions with many steps and sources | High on those | High | High | High | Assistants and copilots |
| Corrective RAG | Bad search that nobody notices | Medium | Medium | Medium | Medium | Untidy document sets |
| Self-critique | Answers with no support | Medium | Medium | Medium | Medium | Answers under legal rules |
| GraphRAG | Themes across all documents | High on those | High | High (indexing) | High | Reports, investigations |
| Text-to-SQL | Numbers in databases | High on those | Medium | Low–Medium | High | Analysis inside the company |
| Multimodal RAG | Images and diagrams | High on those | Low (if captioned at ingestion) | Ingestion | Medium | Manuals, photos |
| Multilingual RAG | Misses between languages | High on those | Low | Low | Medium | Products sold worldwide |
| Web grounding | Old knowledge | High on new topics | Medium | Medium | Medium | Current events, public information |
| Long context / CAG | Search misses in small document sets | Varies | High for big context | High per question | Low | Small, stable, public documents |
| RAFT fine-tuning | Poor use of found context | Medium | None | Training | High | Mature systems where quality stopped improving |

## The maturity ladder

Go up one step at a time. Move up only when your test set says the step below is solid.

```mermaid
flowchart TB
  L0["Rung 0 · Naive vector RAG<br/>prototype only"] --> L1["Rung 1 · The Chapter 3 baseline<br/>structure-aware chunks, hybrid, semantic ranker,<br/>checked citations, security filters, not-found"]
  L1 --> L2["Rung 2 · Better questions and shelves<br/>rewrite or condense, contextual headers,<br/>parent-child, hypothetical questions"]
  L2 --> L3["Rung 3 · Self-checking<br/>reranker thresholds, corrective retrieval,<br/>groundedness detection"]
  L3 --> L4["Rung 4 · Agentic<br/>Foundry IQ or an agent with tools,<br/>multiple sources, capped rounds"]
  L4 --> L5["Rung 5 · Specialised engines<br/>GraphRAG for themes, text-to-SQL for numbers,<br/>multimodal for images"]
```

"Step 4 sounds modern," says a sales manager. "Can we start there?"

"What does the test say about step 1?" you ask.

"Which test?"

"Then we start at step 1."

> **Aha!** Most systems that work well in production are on **steps 1 to 3**. Steps 4 and 5 are not "better". They are **for different questions**. A copilot that answers warranty questions in 800 ms does not need GraphRAG. A monthly trend report does not need answers in under a second.

> **Boundary check:** the ladder shows what each step depends on, not a time plan. If you skip step 1 to reach step 4, an agent searches an index with no hybrid search, no threshold and no citation check. That is only a faster way to be wrong.

## Decision guide: symptom → pattern

Start with the Chapter 3 basic system. Then read your failed test questions and your "not found" logs. Find the symptom (the sign of the problem) and add the matching pattern. Make one change at a time, and measure before and after. For example, many failed questions contain a code like "E07", and only a few have typing mistakes. Then hybrid search comes first, and rewriting can wait.

Before the table, here is a quick check to find which drawer to open:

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
| Misses exact codes, order numbers, part numbers | Only vector search | Hybrid search | Keep codes exactly in rewrites |
| Right chunk exists but is 8th | Rough first ranking | Semantic ranker + threshold | Extra reranker |
| Questions with typos and chat words fail | Untidy queries | Query rewriting | Multi-query |
| Short questions miss long formal documents | Questions and answers use different words | Hypothetical-question indexing | HyDE |
| Misses questions with several parts | One search per question | Decomposition | Foundry IQ agentic retrieval |
| Follow-ups such as "does it cover that?" fail | No chat context | Condense to a standalone question | Summary memory |
| Answers lack the details around them | Chunks too small | Parent-child | Sentence window |
| Chunks are unclear ("it", "this model") | Document context is lost | Heading paths, contextual headers | Summary index |
| The wrong product's manual is found | Similar documents compete | Self-query filters | Summary index |
| Same paragraph appears five times | Duplicate content | Remove duplicates at ingestion | MMR |
| Long answers ignore sources in the middle | Too much context | Fewer, better chunks | Edge ordering, compression |
| Confident answers from weak sources | No minimum relevance | Reranker threshold | Corrective RAG |
| Answers include claims with no support | No answer check | Citation check in code | Groundedness detection, self-critique |
| "What are the themes / trends?" fails | Answer spread across all documents | Clustering + summaries | GraphRAG global search |
| "How many / how much?" fails | Answer is in a database | Fixed tools with parameters | Text-to-SQL on prepared views |
| Questions about photos or diagrams fail | Index has only text | Caption images at ingestion | Multimodal embeddings |
| Questions that are not in English fail | Language does not match | Cross-lingual embeddings, check recall per language | Translate the question or content |
| Answers are out of date | Slow ingestion | Run it more often, update on events | APIs as tools, web grounding |
| Bills are too high | Too many tokens per question | Fewer chunks, compression, small models for helper steps | Prompt caching, review agent rounds |

> **Watch out!** The most common mistake is to **pile up patterns**. A team adds rewrite + HyDE + multi-query + decomposition + CRAG + agentic, all at once, because each sounded good. Delay becomes three times longer and cost four times higher. Nobody can tell which part helped. **One pattern, one measurement, one decision.** Keep a change log ([Chapter 6](#azure-production)).

> **Mini-challenge:** the test shows "the wrong product's manual is found" on 12% of questions and "typos fail" on 3%. You have time for one change this sprint. Which one, and what do you measure?

<details><summary>Answer</summary>

Self-query filters (or contextual headers) for the wrong-product problem, because it is four times as common. Measure the "right product" rate and recall@5 on those questions before and after. Check that the total score did not drop. Fixing typos can wait for the next sprint.

</details>

## Measuring every stage

A RAG system has a **librarian** and a **reader** (Chapter 3). Patterns are used in both, so measure both, separately.

| Stage | Metric | What it tells you | How on Azure |
|---|---|---|---|
| Retrieval | **Recall@k / hit rate** | Is a correct chunk in the top k? | Labelled questions + your own test code; Foundry's document-retrieval evaluation calculates ranking scores when you give labels |
| Retrieval | **MRR / NDCG** | How high do correct chunks rank? | Same labels |
| Context | **Context precision** | How much of what you sent is really useful? | A retrieval / relevance evaluator, or a checked judge |
| Answer | **Groundedness** | Is every claim supported by the sources? | Code citation check + Foundry's groundedness evaluator or Content Safety groundedness detection |
| Answer | **Relevance / completeness** | Does it really answer the question, all parts? | Foundry relevance and completeness evaluators, checked by hand |
| Answer | **Correctness** | Is it right? | An answer key, written by people |
| Answer | **Citation accuracy** | Do citations point at the right source? | The code check, plus expected source ids |
| Behaviour | **Refusal correctness** | Does it say "not found" when it should? | 15–20% unanswerable questions |
| Operations | Latency p50/p95, tokens and cost per question, tool calls per question | Is it affordable and fast? | Tracing and Application Insights ([Chapter 6](#azure-production)) |

Add these groups of questions to your test set for particular patterns:

- **Multi-part** questions (for decomposition and agentic RAG).
- **Multi-turn** scripted conversations (for conversational RAG).
- **Messy** questions with typos and slang (for rewriting).
- **Theme** questions with a human-written expected summary (for GraphRAG).
- **Numeric** questions with exact expected values (for text-to-SQL).
- **Image** questions (for multimodal).
- **Non-English** questions (for multilingual).

> **Aha!** Test the **search half** with plain code and labels whenever you can. It is fast, cheap, gives the same result every time and runs in CI (automatic checks) on every pull request. Keep the model-as-judge tests for the **answer half**. Check them on twenty examples by hand before you trust them.

> **Boundary check:** these scores mean something only if the labels are right. If the "expected chunk" for a question is out of date, a better search gets a worse score. Check the labels whenever the documents change.

## The AirPure journey: from naive to GraphRAG

Here is how the AirPure Support Copilot really went up the ladder, one measured step at a time. (This is a made-up story about the team's decisions, not test results.)

First the whole journey in one picture, then each stage:

```mermaid
timeline
  title The AirPure climb, one measured step at a time
  Stage 1 : Naive vector RAG : great demo, codes failed
  Stage 2 : Hybrid, semantic ranker and checks : honest not found
  Stage 3 : Condense step for follow-ups : contextual headers in airpure-kb-v3
  Stage 4 : Foundry IQ knowledge base : agent tool, capped at three rounds
  Stage 5 : Monthly GraphRAG batch : themes report reviewed by a person
```

**Stage 1 · Naive (the first afternoon).** Vector search on the manual. The demo looked great. The test set showed the problem. Questions with error codes ("E07") and order numbers failed. Three of the questions with no answer got made-up answers.

**Stage 2 · Hybrid + semantic ranker + checks (Chapter 3).**

- Keyword search found the codes.
- The semantic ranker moved the right chunks into the top 5.
- A reranker threshold and the citation check turned made-up answers into honest "not found".
- Recall@5 on the one-source questions went up, and the questions with no answer stopped failing.

Most of the quality came from this stage. Most teams should spend their first weeks here.

**Stage 3 · Conversational.** The launch in the website chat showed the follow-up problem: "does it cover that?" failed every time. The **condense** step (one small-model call) fixed the multi-turn questions.

The team also saw that chunks from the AirPure 300 and 500 manuals were mixed up. So they added **contextual chunk headers**. Indexing again into `airpure-kb-v3` with headers improved the "right product" rate. So v3 became live, and v2 stayed so they could go back.

**Stage 4 · Agentic with Foundry IQ.** Customers kept asking questions with several parts. One example is "Is it covered, how do I send it back, and will I get the new model?".

- The team moved search to a **Foundry IQ knowledge base** over the old index and the returns-policy folder in Blob Storage.
- They used the GA extractive retrieval and kept **their own** answer writing and citation check.
- The agent from Chapter 4 got it as a tool next to the limited `lookup_order`, with at most three rounds.
- The multi-part questions improved, but average delay went up.
- So a cheap router sends simple one-topic questions down the fast Chapter 3 path.

**Stage 5 · GraphRAG for monthly trends.** Product managers asked "what are customers struggling with?" The team did **not** add this to the live chat. A monthly batch job runs GraphRAG on **masked ticket summaries**.

Global search writes a themes report, and a person checks it. The indexing cost is estimated and budgeted before each run.

What they **did not** add, and why:

- HyDE: hybrid search and the ranker already found most of the right chunks. HyDE added delay and did not improve recall in their test.
- RAFT fine-tuning: quality was still improving, and search fixes were still helping.
- Long input: the documents have permissions and change every week.

> **Real-world scenario:** Each stage above started with a **problem seen in the logs or the test set**, not with "this paper looks cool". That is the whole method of this page in one sentence.

## Pitfalls hall of fame

Most of these mistakes began as a good idea. For example, the rewriter should only repair typing mistakes. Then it also "repaired" an order number.

| Pitfall | What happens | Do this instead |
|---|---|---|
| Adding patterns without a test set | No idea what helped; costs rise | Build the test set first (Chapter 3), one change at a time |
| Rewriter "fixes" order numbers and codes | Keyword search misses them | Keep codes exactly; search with the original text too |
| Model chooses the security filter (self-query) | Data leaks | Model only picks narrowing filters from a fixed list; security filter from the session, added with AND |
| Showing HyDE's fake answer, or using it as a source | Made-up "facts" with a citation | Use fake answers only for searching |
| Summarising during compression | Citation quote check cannot work | Copy exact sentences |
| Agent loops with no limit | Slow, expensive, sometimes never ending | Limit rounds and tool calls, set timeouts |
| GraphRAG in a live chat | Seconds of delay, big indexing bill | Batch reports, or a simpler entity filter |
| Text-to-SQL on raw tables with a login that can write | Damaged or leaked data | Read-only identity, prepared views, check the query, limit rows |
| Captioning images on every question | Very large token bill | Caption once at ingestion |
| Trusting web results like your own documents | Indirect prompt injection | Prompt Shields, markers, allowed domain lists |
| Putting a set with permissions into the whole prompt | Users see each other's content | Filter first: use RAG |
| Still calling "On Your Data" | Requests fail after it was retired | Move to Foundry IQ or app-managed RAG, run tests again |

## Mini-challenges

1. **Name the drawer.** For each customer message at the start of this page, say which of the five places failed and which pattern you would try first.

   <details><summary>Answer</summary>

   "That thing again": the question (condense). The two-product comparison: the question (decomposition). "Complaining about most": search cannot see it (clustering, then GraphRAG). "How many replacements": the answer is in a database (fixed tools or text-to-SQL). The photo: the store has only text (caption images at ingestion).

   </details>

2. **Rewrite safely.** Write a rewrite prompt. Test it on ten untidy questions with order numbers and error codes. How many codes stay unchanged? Fix the prompt until all do.

   <details><summary>Answer</summary>

   At first, a few codes will probably change (A-55821 becomes A55821). Fix this with a clear "copy codes exactly" rule and an example. Also search the original text with keyword search, so a changed code still matches.

   </details>

3. **Two indexes, one decision.** Build `airpure-kb-v2` with hypothetical-question vectors. Run recall@5 on both indexes with the same 50 questions. Keep it or undo it, and write one line in a change log to explain why.

   <details><summary>Answer</summary>

   The rule for deciding matters more than the result. Keep it only if recall@5 improves by more than normal change between runs, and nothing else gets worse. If not, undo it and write down the numbers. Then nobody repeats the test without knowing.

   </details>

4. **Condense test.** Write five chats with three turns, where the last message only makes sense with the history ("and the other one?"). Check that your condense step writes standalone questions that find the right chunks.

   <details><summary>Answer</summary>

   The usual mistakes are a word like "it" linked to the wrong product, and a topic change that keeps old sources. Score the found chunk ids for the last turn, not the wording of the standalone question.

   </details>

5. **SQL guardrail.** Give your `validate()` function these: a `DELETE`, two statements separated by `;`, a `SELECT` from a table that is not allowed, and a valid query. Does each behave correctly?

   <details><summary>Answer</summary>

   The `DELETE` and the two statements raise `ONLY_SINGLE_SELECT`. The table that is not allowed raises `TABLE_NOT_ALLOWED`. The valid query comes back with a row limit. Add a `SELECT ... INTO` case too: it should raise `SELECT_INTO_NOT_ALLOWED`.

   </details>

6. **Long context or RAG?** Your company has a 12-page travel policy that every employee may read, with about 50 questions a day. Choose between long context, CAG-style prompt caching and RAG. Write down the token maths that supports your choice.

   <details><summary>Answer</summary>

   12 pages is about 6,000 to 8,000 tokens (illustrative). At 50 questions a day, that is about 300,000 to 400,000 input tokens a day, which is small. The start of the prompt is identical each time, so prompt caching works well. The policy is open to everyone and stable. So long context with caching is simpler than RAG. Think again if the policy grows or gets sections with permissions.

   </details>

### Check yourself

1. What are the five places in the pipeline where a RAG pattern can fit?

<details><summary>Answer</summary>

The question, the store (index), the search, the clean-up after search, and the answer. A control loop (conversational, agentic, corrective) sits on top.

</details>

2. Why is the semantic ranker's score also a "not found" detector?

<details><summary>Answer</summary>

It measures how well each chunk answers the question. If no chunk passes a threshold chosen from your test data, there is nothing to answer from, so the model is not called.

</details>

3. In self-query, which part of the filter may the model affect, and which must it never touch?

<details><summary>Answer</summary>

It may choose narrowing filters from a fixed list that you control (product, document type, date range). It must never touch the security filter. Code builds that from the session and adds it with AND.

</details>

4. What can GraphRAG's global search answer that vector search cannot, and why is it bad for live chat?

<details><summary>Answer</summary>

Themes and trends across the whole collection, which no top-k search can see. It works through many community summaries and joins them (map-reduce). That takes seconds, and indexing costs a lot.

</details>

5. Why should compression copy sentences and not summarise them?

<details><summary>Answer</summary>

Copied sentences are exact, so the citation quote check still works. A summary is new text, and a quote from it proves nothing about the source.

</details>

6. What replaced Azure OpenAI "On Your Data" after its retirement on 14 October 2026?

<details><summary>Answer</summary>

A Foundry IQ knowledge base (with Foundry Agent Service if you want), or classic, app-managed RAG as in Chapter 3. Neither is an exact copy, so run your tests again after you move.

</details>

7. What does RAFT fine-tuning teach the model: facts or a skill?

<details><summary>Answer</summary>

A skill: to use found context well, pick the right chunk and ignore distracting ones. Facts still come from search.

</details>

8. What happens if you remove the reranker threshold "to answer more questions"?

<details><summary>Answer</summary>

Fewer good questions are refused, a little. But questions with no answer now get answers from weak, unrelated chunks. These are confident made-up answers with citations. Choose the threshold from the test set and the cost of each kind of mistake.

</details>

## Summary

- Build the basic system first, and test it.
- Add a pattern only for a problem you have measured.
- First find which stage failed, then pick the fix.
- Change one thing at a time and measure before and after.
- Not every question needs search, and some need a database query.

## Next steps

- [Semantic search and vector stores](#azure-semantic-search)
- [Embeddings in depth](#azure-embeddings)
- [Chapter 3 · Giving AI your data — RAG and Azure AI Search](#azure-rag-search)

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
