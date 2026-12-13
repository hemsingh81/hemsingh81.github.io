---
title: Chapter 2 · RAG vs long context vs fine-tuning: the architect's decision framework
track: RAG and LLM Applications
date: 2026-12-02
summary: How to answer "why don't we just fine-tune on all 50,000 PDFs, or put everything in a 1M-token prompt?" with worked cost and latency maths, freshness, citations, access control, GDPR erasure and hallucination profiles, a decision tree, the hybrids that actually ship, and the small evaluation you need before you decide.
---

## In short

There are three ways to get your organisation's knowledge into an LLM's answers:

1. **Retrieval-augmented generation (RAG).** Keep the documents outside the model. At question time, search them, and put the few most relevant passages in the prompt.
2. **Long context.** Put whole documents (or as many as fit) in the prompt and let the model find the answer itself.
3. **Fine-tuning.** Train the model further on your documents or examples, changing its weights.

They're not competitors for the same job. The first two are **knowledge injection at query time**: the model reads the facts each time it answers. Fine-tuning is mainly **behavioural adaptation**: it reliably changes *how* a model answers (format, tone, task habits), and it's an unreliable, unauditable way to teach it *what* is true.

For a corpus like DocuMind's, 50,000 PDFs that change weekly, belong to different tenants, carry per-user permissions and contain personal data, the decision falls out of five questions:

| Question | RAG | Long context | Fine-tuning |
|---|---|---|---|
| Does the corpus fit in one prompt? | Not needed | **No**: about 750 million tokens vs a window of about 1 million | Not needed |
| Can a fact change today and be answered correctly today? | Yes, after reindexing | Yes | No, not until retraining |
| Can every answer cite its source? | Yes | Mostly | **No** |
| Can two users see different documents? | Yes, filtered at query time | Only if something retrieves per user first | **No** |
| Can one person's data be erased on request? | Yes, delete and reindex | Yes, nothing is stored in the model | **Only by retraining** |

So DocuMind's architecture is **RAG as the backbone**, plus two targeted hybrids: **long context with prompt caching** for deep work on one large document, and a **small fine-tune for format and tone** where prompting isn't enough. You confirm the choice with a small golden-set evaluation, not with opinions.

> 🔗 **Deep dive:** the beginner's view of the technique ladder is in [The technique ladder: which tool, when?](#azure-how-ai-thinks/h-10-the-technique-ladder-which-tool-when). Fine-tuning types (supervised, preference, reinforcement), data preparation and hosting options are in [Part 8: Fine-tuning, every type explained](#azure-models/h-part-8-fine-tuning-every-type-explained) in the Azure AI Playbook. Use that page for concepts; its model names predate December 2026.

## The production AI failure

### Month 1, Monday 10:00: the question

Three weeks after the demo in [Chapter 1](#rag-llm-internals), Jayashree Mokashi walks into the architecture review with a printout. A model vendor's newsletter says the latest models read a million tokens at once. Over the weekend, a consultant had also told her that "serious AI companies fine-tune on their own data".

The meeting room on the second floor still has last week's whiteboard on it: "lost in the middle", "TTFT", "429" in Pradyumna's square capitals. Jayashree puts the printout on the table, headline up, and taps it twice. On the wall screen behind her is the sales pipeline: a large insurer's procurement team wants a written answer to one question by the end of the month, "Explain your approach to model customisation and data isolation." The deal is worth more than everything DocuMind billed last quarter.

"I've read your Monday note," she says to you. "Tokens, the middle of the prompt, the proxy. Fine. But it sounds like we're building a lot of plumbing. **Why don't we just fine-tune a model on all 50,000 PDFs?** Or, if the window is a million tokens now, **why don't we stuff everything into the prompt** and skip search altogether?"

It's a good question. It's the question every customer's CTO will ask DocuMind's sales team, so it needs an answer that survives scrutiny, not a preference. Anand Deshmukh gives you until Friday to bring a comparison: cost, latency, freshness, citations, access control and compliance.

"And not a slide that says 'it depends'," Anand adds on the way out. "Tell me what it depends *on*, with numbers."

### The constraints on the whiteboard

By Tuesday, everyone who owns a constraint has written it on the whiteboard:

- **Nilesh Bapat** (AI engineer): the reference corpus is **50,000 PDFs**: contracts, policies, product manuals and support articles, in 6 languages. A quick sample puts the average at about 30 pages and about 500 tokens per page, so roughly **750 million tokens** in total. (The 40 million chunks DocuMind will hold at peak come later, as more tenants and document versions arrive; [Chapter 6](#rag-embeddings-indexes) deals with that scale.)
- **Satish Limaye** (support operations): support articles change **every week**. A wrong answer about a recalled product setting is a safety issue, not just an embarrassment.
- **Mrunal Ghate** (legal): every answer about a contract must **cite the clause and page**. "If I can't check it, I can't sign it off."
- **Ketaki Bhave** (security and compliance): customers are separate tenants; within a tenant, users see different folders. HR documents are restricted. And under UK and EU GDPR, DocuMind must be able to **erase a person's data on request**, generally within a month.
- **Pradyumna Kale** (platform and SRE): the target is a **p95 time to first token under 2 seconds** for chat, and the monthly token bill must stay predictable. The illustrative budget today is **£18,000 a month**.
- **Sushma Karve** (contract analysis product): her users sometimes spend an hour inside **one 300-page agreement**, asking dozens of questions about it.

```mermaid
flowchart TB
  Corpus["50,000 PDFs<br/>about 750M tokens, 6 languages"] --> A
  Corpus --> B
  Corpus --> C
  subgraph A["Option A: fine-tune"]
    A1["Train on all documents"] --> A2["Fine-tuned model<br/>knowledge in the weights"]
  end
  subgraph B["Option B: long context"]
    B1["Put documents in<br/>the prompt per question"] --> B2["Model reads up to<br/>about 1M tokens"]
  end
  subgraph C["Option C: RAG"]
    C1["Index chunks in<br/>Azure AI Search"] --> C2["Retrieve top 5<br/>per question"]
  end
  A2 --> Ans["Answer"]
  B2 --> Ans
  C2 --> Ans
```

*The three candidate architectures. They differ in where the knowledge lives: in the weights, in the prompt, or in an index.*

### Why it's the right question to ask

Nobody in the room thinks Jayashree's question is naive, and you shouldn't either. Fine-tuning *does* change model behaviour powerfully. Long context *is* real: GPT-6.x models accept about 922,000 input tokens. And RAG *does* add moving parts: an ingestion pipeline, an index, a retriever, a reranker. If either simpler option worked, it would be the better architecture.

The task this week is to show, with numbers and with the five constraints above, where each option works and where it breaks. That's this chapter.

Notice something about the whiteboard: every constraint is a **veto**, not a preference. An option that's cheap but leaks HR documents isn't "cheap with a downside"; it's unshippable. So the method is elimination first (which options break a hard constraint, per feature?) and optimisation second (of the survivors, which is cheapest and fastest?).

## Under the hood

### 1. Knowledge injection vs behavioural adaptation

**In plain English:** you might want to change **what a model knows** when it answers (this contract, this week's recall notice) or **how it behaves** (format, tone, always citing a page). The first is best handed to the model fresh each time; the second can be trained in. Most bad decisions here use the second tool for the first job.

#### The analogy: three ways to sit an exam

- **RAG is an open-book exam with a good index.** The student looks up the relevant pages for each question and quotes them. If the book is updated, the next answer uses the new edition. The student can show you the page.
- **Long context is reading the whole library during the exam.** It works for one book. For a library, there isn't time, it costs a fortune, and the student skims the middle chapters (the "lost in the middle" effect from [Chapter 1](#rag-llm-internals)).
- **Fine-tuning is months of coaching before the exam.** The student comes out with better habits: the right format, the right tone, the right way to structure an answer. Some facts stick. Many don't, some get muddled with other facts, and the student can't tell you where they learned any of them.

Where the analogy breaks: a coached student can usually say "I'm not sure". A fine-tuned model produces the muddled fact in exactly the same confident voice as the memorised one.

#### What fine-tuning actually changes

Fine-tuning adjusts a model's weights with gradient updates on your examples. It's excellent at **behaviour**:

- output formats and schemas the model must follow every time;
- tone, house style and terminology;
- a narrow task done consistently (classify a ticket, extract clause types);
- shorter prompts, because instructions are "baked in".

It's a poor tool for **knowledge**, for four reasons:

1. **Facts are learned unreliably.** A model sees each fact a handful of times during fine-tuning. Some are memorised; many aren't. Research comparing the two approaches, for example Ovadia and colleagues, "Fine-Tuning or Retrieval? Comparing Knowledge Injection in LLMs" (arXiv 2312.05934), found retrieval consistently better than unsupervised fine-tuning for injecting new knowledge. (This paper isn't in the track's verified fact base, so check it before you quote it.)
2. **New facts can increase hallucination.** Gekhman and colleagues, "Does Fine-Tuning LLMs on New Knowledge Encourage Hallucinations?" (arXiv 2405.05904), reported that models learn new facts slowly during fine-tuning and that, once they do, their tendency to hallucinate can increase. (Also outside the verified fact base; check before quoting.)
3. **Facts blur together.** Fifty thousand contracts share the same clause headings with different numbers. A model trained on all of them learns the *pattern* "notice period: N days" very well, and the specific N for a specific contract poorly. That's precisely how you get a confident, plausible, wrong clause.
4. **There's no provenance.** Weights don't remember which document taught them what.

```mermaid
mindmap
  root((Getting knowledge into answers))
    Knowledge injection at query time
      RAG
        Fresh after reindex
        Cites chunks
        Filters per user
      Long context
        Fresh every call
        One big document
        Cost grows with size
    Behavioural adaptation
      Fine-tuning
        Format and schema
        Tone and terminology
        Narrow task habits
        No provenance
      Prompting
        Instructions
        Few-shot examples
```

*Knowledge injection decides what the model knows when it answers. Behavioural adaptation decides how it answers. Most enterprise systems need the first for facts and a little of the second for format.*

> **Aha!** The question "RAG or fine-tuning?" is usually a category error. Ask two questions instead: "Where should the **facts** live?" (almost always outside the model, for anything that changes, needs citations or has permissions) and "Is **prompting** enough to get the behaviour I want?" (often yes; when it isn't, a small fine-tune on examples of the behaviour, not on the corpus, is the tool).

#### Worked example: the notice period that blurred

Reason 3, made concrete with **illustrative** numbers. The corpus holds 3,000 supply agreements built from a few templates, and their termination clauses differ only in the number of days:

| Notice period in the clause | Contracts (illustrative) |
|---|---|
| 30 days | 900 |
| 60 days | 1,700 |
| 90 days | 399 |
| 45 days | 1, contract C-1180, a negotiated exception |

Mrunal asks: "What's the notice period in C-1180?"

1. **Fine-tuned model:** it saw "60 days" 1,700 times and "45 days" once, beside an ID like thousands of others. It answers **"60 days"**, fluently and with no source: the most common value, not the right one.
2. **RAG:** the contract ID pulls the clause from C-1180 (a `doc_id` filter, or plain BM25 on the ID), and the model answers **"45 days [C-1180, page 12]"**. Mrunal checks it in ten seconds.
3. **Long context:** correct if C-1180 is the document in the window; at risk if 40 similar contracts are (section 7).

The negotiated exception is exactly what a legal customer pays DocuMind to find, and exactly what fine-tuning is worst at keeping.

> **Boundary check:** "fine-tuning is for behaviour" is a strong default, not a law. A fine-tune does pick up vocabulary and the general shape of a contract; what it can't give you is **specific, current, attributable, permissioned** facts. Equally, no amount of retrieved context makes a model reliably emit a 40-field schema it can't already follow.

**Edge cases and exceptions:**

- **A small, stable, public fact set** (200 product names in six languages): a fine-tune can learn it, but a cached glossary in the prompt is cheaper to change. Fine-tune only if it's too big for the prompt and evaluation shows a gain.
- **New skills, not new facts.** Reading an unusual notation or a legacy log format is behaviour. That's where fine-tuning earns its keep, and retrieval can't help.

### 2. The cost and latency maths, worked

**In plain English:** a model is billed and timed by how much it reads and writes, on every call. Nothing it read last time is free this time unless a cache says so. Send fewer tokens per question and you're cheaper and faster; the only question is what you must build to send fewer.

**The everyday analogy:** you pay an expert barrister by the page read. **RAG** is the paralegal who sends the five relevant pages. **Long context** is couriering the whole filing cabinet to chambers for every question. **Prompt caching** is the barrister keeping one binder open on the desk for the next half hour, so follow-ups about *that* binder are billed at a fraction of the rate. Where the analogy breaks: the barrister remembers the binder after half an hour; a model's cache simply expires.

All prices below are **illustrative, not real prices**: input £2.00 per million tokens, cached input £0.20 per million, output £8.00 per million. Check the current Azure price list for your model, deployment type and region. The point of the maths is the **shape**: which option grows with what.

#### Step 1: does the corpus even fit?

- Corpus: 50,000 PDFs × 30 pages × 500 tokens ≈ **750,000,000 tokens**.
- Largest input on GPT-6.x: about **922,000 tokens**.
- 750,000,000 ÷ 922,000 ≈ **814 full context windows**.

"Stuff everything in the prompt" isn't expensive. It's **impossible**, by about three orders of magnitude. Even one mid-sized tenant with 2,000 documents (about 30 million tokens) would need 33 full windows per question.

So the realistic long-context design is: **choose which documents go into the window for each question.** And the moment you choose, you've built a retriever. The real comparison is therefore between *retrieving chunks* and *retrieving whole documents*, plus the special case where the user has already chosen the document.

#### Step 2: tokens and cost per question

Assume a 400-token answer and the same 20,000 questions per working day as in Chapter 1 (440,000 a month over 22 working days):

| Design | Input tokens | Of which cached | Illustrative cost per question | Illustrative cost per month |
|---|---|---|---|---|
| RAG, top 5 reranked chunks | 3,600 | 0 | £0.0104 | about £4,600 |
| RAG, with a 1,500-token cached prefix | 3,600 | 1,500 | £0.0077 | about £3,400 |
| One whole contract per question, uncached | 90,000 | 0 | £0.183 | about £80,600 |
| One whole contract, cache hit on the document | 90,000 | 88,000 | £0.025 | about £10,900 |
| Near the window limit, uncached | 900,000 | 0 | £1.80 | about £793,000 |
| Near the window limit, cache hit | 900,000 | 898,000 | £0.187 | about £82,200 |

Three observations:

1. **RAG is cheaper per question by one to two orders of magnitude**, because it sends about 4% of the tokens of a single whole contract (3,600 of 90,000).
2. **Prompt caching changes long-context economics dramatically, but only on a hit.** A hit needs the same long prefix, byte for byte, within the cache lifetime. That's realistic when one user asks many questions about one document in a session. It isn't realistic when 20,000 different questions each need a different set of documents.
3. **On GPT-5.6 and later, cache writes can be billed** (`cache_write_tokens`). Caching a 900,000-token prompt that's used once costs extra and buys nothing.

#### When does caching pay? A napkin break-even

Take the 90,000-token contract at the illustrative prices: **£0.183** per uncached question, about **£0.025** per cache hit. Some models also bill the first question's cache write. That rate isn't in this track's fact base, so assume an **illustrative** £0.50 per million written tokens (£0.045 extra).

| Questions in the session | Uncached total | Cached total (illustrative write premium) | Winner |
|---|---|---|---|
| 1 | £0.18 | £0.23 | Uncached |
| 2 | £0.37 | £0.25 | Cached |
| 5 | £0.92 | £0.33 | Cached |
| 20 | £3.66 | £0.70 | Cached, by about 5× |

Caching **loses on one-question sessions and wins from the second question on**, provided that question arrives before the cache expires. So the number to watch isn't the overall hit rate; it's the **distribution of questions per session**.

RAG has fixed costs that long context doesn't, and you must count them honestly:

```mermaid
pie title RAG option, illustrative monthly cost, about £8,000
  "LLM tokens for answers" : 4600
  "Azure AI Search service units" : 2600
  "Semantic ranker queries" : 500
  "Embedding new and changed documents" : 60
  "Ingestion compute and storage" : 240
```

*Illustrative split. The index and ranker are real fixed costs, but even with them RAG is an order of magnitude below whole-document prompting at this volume. One-off embedding of the full corpus (750 million tokens) is a small, separate line.*

#### Step 3: latency

Long prompts are slow before the first token because of prefill ([Chapter 1](#rag-llm-internals) explains why). The figures below are **illustrative orders of magnitude**; measure on your own deployment, region and load.

| Design | Retrieval | Prefill and queueing (TTFT) | Generation of 400 tokens | Fits a 2-second p95 TTFT? |
|---|---|---|---|---|
| RAG, top 5 | 200–400 ms (hybrid search plus semantic ranker) | well under a second | a few seconds, streamed | Yes |
| One 90,000-token contract, uncached | none | several seconds | a few seconds | Usually not |
| Same, cache hit | none | much lower than uncached | a few seconds | Often |
| 900,000 tokens, uncached | none | tens of seconds or more | a few seconds | No |

```mermaid
sequenceDiagram
  participant U as User
  participant API as DocuMind API
  participant S as Azure AI Search
  participant M as Azure OpenAI
  Note over U,M: RAG path
  U->>API: question
  API->>S: hybrid query plus semantic ranker
  S-->>API: top 5 chunks, about 300 ms
  API->>M: 3,600 input tokens
  M-->>U: first token well under 1 s, then stream
  Note over U,M: Whole-document path, uncached
  U->>API: question about contract C-2291
  API->>M: 90,000 input tokens
  Note over M: prefill of 90,000 tokens
  M-->>U: first token after several seconds, then stream
```

*Retrieval adds a few hundred milliseconds; a long prefill can add many seconds. For chat, RAG wins on time to first token unless the long prompt is already cached.*

Users judge speed by the **first** word. Streaming hides generation time; nothing hides prefill. Pradyumna's 2-second p95 target is really a budget for *reading*, and RAG spends almost none of it. Two exceptions: at 09:00 peak, queueing for capacity is part of TTFT whatever the design, so measure at peak; and for overnight batch jobs TTFT is irrelevant, so long context may simply be the easiest design.

> 🔗 **Deep dive:** why prefill grows with prompt length (attention over every token, the KV cache) is in [Chapter 1 · Context windows, the KV cache and why long prompts are slow](#rag-llm-internals/h-5-context-windows-the-kv-cache-and-why-long-prompts-are-slow). Measuring TTFT and tuning caches in production is in [Chapter 11 · Prompt caching and prefix caching](#rag-multimodal-latency/h-prompt-caching-and-prefix-caching).

#### Step 4: the fine-tuning cost structure (hedged)

Fine-tuning has a different cost shape. The structure below is general; **which current models can be fine-tuned on Azure, the training methods offered, and the prices change often, so check the current docs** and [Training and hosting costs](#azure-models/h-training-and-hosting-costs).

| Cost component | What drives it | DocuMind estimate (illustrative) |
|---|---|---|
| Data preparation | Turning PDFs into training examples; for knowledge, someone must write question-answer pairs | Weeks of engineering and legal review per corpus |
| Training | Training tokens × epochs × training rate | 750M tokens × 3 epochs = 2.25 billion training tokens per run |
| Retraining for freshness | Number of runs per year | Weekly runs would mean about 117 billion training tokens a year |
| Hosting | Some deployment types charge for the fine-tuned model being deployed, separately from tokens | Check the current pricing model per deployment type |
| Inference | Per-token rates for the fine-tuned deployment | Similar shape to the base model; check rates |
| Evaluation per run | Regression tests on every new model version | Required every run |
| Erasure | A retraining run per erasure batch (section 6) | Unbounded |

The biggest line isn't on the price list: **freshness and erasure force repeated retraining**, and each run must be evaluated before release. For a static, stable behaviour (a format, a tone), you train rarely and the cost is modest. For a changing corpus, the cost never stops.

> **Boundary check:** these tables compare **token bills at one volume and one price list**. They leave out engineering time, the cost of a wrong answer, retries after `429`s and hidden reasoning tokens (typically billed as output; check the current pricing page). When prices fall, the *ratios* between designs barely move, which is why the shape matters more than the pounds.

**Edge cases and exceptions (cost):**

- **Low volume flips the answer.** At 50 questions a day, whole-contract prompting costs about £9 a day at the illustrative rates, which may be less than a search service. For a small internal tool, no index can be the cheaper *total*.
- **One changed byte kills the cache.** A timestamp or user name before the document, or a PDF re-extracted with different whitespace, and every call pays full price.

> **Mini-challenge:** a tenant admin wants "chat with our HR handbook": 40,000 tokens, identical for every employee, about 300 questions a day. RAG or long context with caching? What single fact would change your answer?

<details><summary>Answer</summary>

Long context with caching: small enough for a quick prefill, one permission set, and reused all day, so a byte-identical prefix will mostly hit. Confirm the quality on a golden set. The fact that flips it to RAG is **permissions**: a managers-only section means different employees need different context, and you're back to filtering per user.

</details>

### 3. Freshness: how fast can a change reach an answer?

Satish's support articles change weekly. A product recall notice must be answerable **the same day**.

**In plain English:** freshness is the delay between "the truth changed" and "the answers changed". Every design has one. Your job is to know its size and to make sure *every* place an old answer can hide is part of it.

**The everyday analogy:** a railway station. **RAG** is the departure board: update it and the next person sees the new platform. **Long context** is phoning the signal box for every question: always current, but slow and expensive. **Fine-tuning** is the guard who memorised last month's timetable; a refresher course takes weeks, and under pressure he may still blurt out the old platform. Where the analogy breaks: an index updates when the indexer next runs, not the moment someone types.

```mermaid
sequenceDiagram
  participant Ed as Support editor
  participant Blob as Storage Account
  participant Idx as Azure AI Search indexer
  participant Bot as Support bot
  participant FT as Fine-tuning pipeline
  Ed->>Blob: upload revised article KB-1187, effective today
  Blob-->>Idx: change detected on next scheduled run
  Idx->>Idx: parse, chunk, embed, upsert with effective date
  Idx-->>Bot: new chunks searchable, typically minutes
  Bot->>Bot: next question retrieves the revised article
  Note over FT: Fine-tuned alternative
  Ed->>FT: add article to next training batch
  FT->>FT: build dataset, train, evaluate, deploy
  FT-->>Bot: new weights after days or weeks
  Note over Bot: until then, the old answer is in the weights
```

*RAG's freshness is bounded by your indexing schedule. A fine-tuned model's freshness is bounded by your training cycle, and the old fact doesn't disappear from the weights just because a new one was added.*

| | RAG | Long context | Fine-tuning |
|---|---|---|---|
| Time for a change to reach answers | Minutes to hours (indexer schedule or push API) | Immediate: documents are read at query time | Days to weeks (dataset, training, evaluation, deployment) |
| Removing an outdated fact | Delete or supersede the chunk; filter by effective date | Stop including the document | The old fact may persist in the weights even after retraining with the new one |
| Version-aware answers ("what did the policy say in March?") | Yes, with effective-date metadata ([Chapter 5](#rag-chunking)) | Yes, if you choose the right version | Very hard |

#### Worked example: the recall notice, hour by hour

A firmware setting is withdrawn at 11:00 because it can overheat one device model, and the editor uploads a revised KB-1187 at 11:05. **Illustrative** settings: the indexer runs hourly on the half hour, and answers are cached for 4 hours.

| Time | An agent asks "should I enable fast-charge mode?" and gets | Why |
|---|---|---|
| 11:10 | The **old** advice | The indexer hasn't run yet |
| 11:35 | The **new** advice, for a fresh question | The 11:30 run picked up the change |
| 11:35 | The **old** advice, if the same question was cached earlier | The answer cache serves it for up to 4 hours |
| 11:35 | The **old** advice, in an open conversation | The earlier chunk is still in the chat history |

The index was fresh by 11:35; the *system* wasn't. Old answers can be cached right up to 11:30, so the worst case is the indexing delay **plus** the cache TTL: about four and a half hours. DocuMind's fix: urgent articles go through the **push API** at upload, every upsert **purges** cached answers that cite the article, and flagged topics are re-retrieved rather than answered from history.

> **Boundary check:** RAG's freshness is bounded by the **slowest copy**: index, answer cache, chat history, exports. Long context has zero lag, but only for the documents you chose to include.

**Edge cases and exceptions:**

- **Deletes are the forgotten change.** An indexer only removes a withdrawn article if it can *see* the deletion, through a deletion-detection policy (a soft-delete flag or blob soft delete, for example; check the current docs). Without one, the article stays searchable.
- **Future effective dates.** A policy approved today for 1 January must be indexed now but filtered out until then: query on `effective_from <= today`.

### 4. Citations and provenance

Mrunal's requirement is non-negotiable for contract analysis: **every claim must point to a clause and a page** in a specific version of a specific document.

**In plain English:** a citation is a promise that a human can check the answer in seconds. Provenance (document, version, page, passage) is what makes the promise keepable.

**The everyday analogy:** an expert witness. A good one says "Exhibit 14, page 41", and the judge turns to it. A fine-tuned model is the witness who says "I'm sure I read it somewhere". Where the analogy breaks: a dishonest witness knows they're inventing; a model doesn't, so a made-up citation sounds exactly like a real one. The checking has to be done by code.

```mermaid
flowchart LR
  Src["Source PDF<br/>MSA v3, page 41"] --> Ch["Chunk with metadata<br/>doc id, version, page, clause 14.4"]
  Ch --> Idx["Azure AI Search<br/>contracts-v2"]
  Idx --> Ret["Retrieved chunk<br/>id c-88213"]
  Ret --> Gen["Answer with<br/>cited ids"]
  Gen --> Chk["Code checks every<br/>cited id was retrieved"]
  Chk --> UI["UI links each claim<br/>to page 41"]
  W["Fine-tuned weights"] -.->|"no link back to any source"| Gen
```

*RAG keeps an unbroken chain from claim to chunk to page. Weights have no such chain: a fine-tuned model can produce a clause number, but it can't show you where it came from.*

- **RAG** gives you provenance by construction: every chunk carries document ID, version, page and section, and code can verify that each citation refers to a chunk that was actually retrieved. Hallucinated citations still happen (Mrunal catches one in [Chapter 3](#rag-context-engineering)), but they're **detectable**.
- **Long context** can cite if you tag each document and page in the prompt and ask for references. It's weaker in practice: models misattribute page numbers in very long prompts, and lost in the middle affects citations too.
- **Fine-tuning** can't provide provenance. Asking a fine-tuned model "where does it say that?" produces a plausible-looking reference that may not exist. For a legal product, that's disqualifying on its own.

#### Worked example: three citations, three verdicts

Mrunal asks, "Can the supplier terminate for convenience in MSA v3?" The draft answer makes three claims, and the citation checker runs before anything reaches the screen:

| Claim in the draft | Cited id | Was the id retrieved? | Does the chunk support the claim? | Verdict |
|---|---|---|---|---|
| "Yes, on 90 days' written notice" | `c-88213` | Yes | Yes: clause 14.4 says 90 days | Shown, linked to page 41 |
| "No termination fee applies" | `c-88213` | Yes | **No**: 14.4 is silent on fees | Claim removed, flagged "not supported" |
| "Notice must go to the registered office" | `c-90114` | **No**: never retrieved | Can't be checked | Claim removed, logged as a fabricated citation |

Checking that the id was retrieved is cheap and exact. Checking that the chunk *supports* the claim needs a grounding check; [Chapter 3 · Grounding and citations you can check](#rag-context-engineering/h-grounding-and-citations-you-can-check) builds both. Only RAG gives you the inputs to run either.

> **Boundary check:** a valid citation proves the source *exists and was read*, not that it was read correctly. Citations make errors **detectable in seconds**; they don't make them impossible.

**Edge cases and exceptions:**

- **PDF page vs printed page.** PDF page 43 is often printed "page 41", and lawyers quote printed pages. Store both at ingestion ([Chapter 4](#rag-ingestion) shows where page numbers come from).
- **Untagged long context.** Raw text gives the model no page markers, so it guesses. Insert unique tags such as `[C-2291 v3 p17]`; a plain `[page 17]` is ambiguous when 40 contracts all have a page 17.
- **Citing what the user can't open** is both a leak and a dead link. Citations need the same access check as retrieval ([Chapter 10](#rag-memory-security/h-citations-that-respect-access)).

### 5. Access control: why you can't fine-tune ACLs

Ketaki's constraint is the one that ends the fine-tuning debate for DocuMind's corpus.

**In plain English:** the model only ever sees text the person asking may read. Not "the model is told not to repeat it"; not "we check the answer afterwards". The forbidden text never reaches the model, for that person, on that question.

**The everyday analogy:** a hotel. **Security trimming** is the key-card system: every door checks your card, every time. **Fine-tuning** is a concierge who has read every guest's file and has been asked nicely not to mention any of it; a clever enough question gets an answer. Where the analogy breaks: the concierge at least knows who he's talking to. A model knows only what's in the prompt, and anyone can write anything there.

#### The problem

Access control means **two users asking the same question may get different answers**, because they may read different documents. A Tenant A finance user can see Tenant A's invoices; a Tenant A engineer can't see Tenant A's HR folder; nobody in Tenant B can see anything of Tenant A's.

A fine-tuned model has **one set of weights for everyone who calls it**. Anything it learned from a restricted HR document can surface in an answer to anyone. There's no query-time filter on weights. A system prompt saying "don't reveal HR information to non-HR users" isn't a control: it's a request to a probabilistic text generator, and prompt injection exists precisely to defeat such requests ([LLM02 Sensitive Information Disclosure](#sec-owasp-llm/h-llm02-sensitive-information-disclosure)).

Could you train one model per permission set? Count them. If a tenant's users belong to different combinations of 40 security groups, the number of distinct document-visibility sets is bounded only by the number of users. One model per tenant still mixes HR and engineering. One model per user is absurd. And every group membership change would need retraining.

#### Long context has the same problem one step earlier

With long context, *something* must decide which documents go into each user's prompt. If that something checks permissions per user, it's a security-trimmed retriever: you've built the core of RAG. If it doesn't, you've built a data leak with a large window.

#### RAG filters at query time, inside the search engine

With RAG, permissions are applied **as part of the query**, so restricted chunks are never candidates. On Azure AI Search there are two patterns:

- **Security filters** (the classic pattern): each chunk carries a field of allowed group IDs, and your app adds an OData `search.in` filter built from the user's groups. It works with any API version.
- **Native document-level access control**, GA in REST API **`2026-10-01`** for ADLS Gen2 ACLs and RBAC, Blob RBAC, SharePoint in Microsoft 365 ACLs and push-ingested ACLs. The app sends its own token in `Authorization` and the **end user's delegated Entra token** in **`x-ms-query-source-authorization`**; the service trims results to what that user may see. Purview sensitivity labels are still preview.

```mermaid
sequenceDiagram
  participant U as Tenant A engineer
  participant API as DocuMind API
  participant E as Microsoft Entra ID
  participant S as Azure AI Search
  participant M as Azure OpenAI
  U->>API: question with user access token
  API->>E: on-behalf-of exchange for a Search-scoped user token
  E-->>API: delegated token for the engineer
  API->>S: query, Authorization app token, x-ms-query-source-authorization user token
  S->>S: trim candidates to documents this user may read
  S-->>API: top 50 permitted candidates, then semantic ranker
  API->>M: top 5 permitted chunks plus question
  M-->>U: answer citing only documents the user can open
```

*The HR folder never reaches the ranker, the prompt or the model. That's the only safe place to apply permissions: before retrieval returns anything.*

Two caveats from the docs: ACLs are **indexed snapshots** (ADLS ACLs refresh roughly daily or on explicit resync), so revocation isn't instant; and chunked indexes must project ACL fields onto **every chunk**. In month 9, DocuMind learns the hard way what happens when trimming is applied *after* retrieval instead; [Chapter 10](#rag-memory-security) tells that story. The identity side (groups, app roles, on-behalf-of) is in [Chapter 3 · Entra ID, External ID and authorisation](#sec-entra-authz), and the beginner version of the pattern is in [Step 9: access control](#azure-rag-search/h-step-9-access-control-the-leak-you-must-never-ship).

> **Watch out!** "We'll fine-tune one model per tenant" doesn't solve access control *within* a tenant, and it multiplies training, hosting, evaluation and erasure costs by the number of tenants. It's the most expensive way to get a partial answer.

#### Worked example: one question, two employees, two answers

Two people at the same customer ask at 14:00: "What's the enhanced redundancy package this year?"

| | HR business partner | Platform engineer |
|---|---|---|
| Groups in their token | `hr-all`, `staff-all` | `eng-platform`, `staff-all` |
| Candidates before trimming | 50 chunks, including the confidential HR paper on the restructure | The same 50 |
| Candidates after trimming, inside the query | 50: the HR paper plus the public staff handbook | 12: only chunks from the staff handbook |
| Answer | "The enhanced package is N weeks per year of service, capped at … [HR-2026-14, p3]" | "The staff handbook describes the statutory redundancy process [HB-7, p22]. I can't find details of an enhanced package in documents you can access." |

The engineer's answer doesn't say "there's a confidential paper you can't see", which would itself leak that a restructure is planned, and it doesn't refuse. Both come from trimming **before** retrieval returns.

> **Boundary check:** trimming in the query protects the **retrieval path** only. Chat history from before a permission change, a shared answer cache, a summary built earlier from restricted documents, and a tool that fetches by id all need the same check. And indexed ACLs are only as current as the last sync.

**Edge cases and exceptions:**

- **Revoked access, cached index.** ADLS ACLs refresh roughly daily, so someone removed from the HR project at 09:00 may still see HR chunks at 10:00. For leavers, trigger an explicit resync, or apply a short-lived deny-list filter until the index catches up.
- **Shared caches.** A semantic cache keyed only by question text hands the HR partner's answer to the engineer. Key it by tenant *and* effective permissions ([Chapter 11](#rag-multimodal-latency/h-semantic-caching-reusing-answers-carefully)), and prove it with leak tests ([Chapter 10](#rag-memory-security/h-leak-tests-prove-it-continuously)).

> **Mini-challenge:** a developer proposes: "Retrieve the top 5 with the app's own token, then drop any chunk the user can't read before calling the model." It passes every functional test. Name two ways it fails in production.

<details><summary>Answer</summary>

**Recall collapses** for restricted users: if all 5 top chunks are restricted, the engineer gets nothing, although permitted chunks ranked 6 to 50 would have answered. Trimming inside the query returns the best *permitted* chunks instead. And **it fails open on bugs**: any path that forgets the post-filter (a new endpoint, a fallback, the chat history) sends restricted text to the model, which is the month-9 incident in Chapter 10.

</details>

### 6. GDPR right to erasure vs model weights

DocuMind is UK-based with EU and UK customers, so UK GDPR and EU GDPR apply. **Article 17** gives people the right to have their personal data erased in many circumstances, and controllers generally must respond within **one month**. Contracts, HR policies and support tickets contain personal data: names, signatures, email addresses, sometimes health or salary details.

This isn't legal advice; Ketaki and DocuMind's counsel own the legal analysis. The engineering question is simple: **when Ketaki receives an erasure request, can we actually remove the data, and prove it?**

**In plain English:** data stored somewhere you can point at can be deleted, and you can prove it. Data absorbed into something you can't take apart can only be removed by rebuilding that thing without it.

**The everyday analogy:** an index is the **larder**: if a jar of eggs is off, you bin it. A fine-tuned model is the **cake**: once the eggs are baked in, the only honest fix is a new cake. Where the analogy breaks: every slice has egg in it, but a model doesn't memorise every example equally. Most text leaves no recoverable trace; some rare strings come out word for word, and you can't easily prove which.

```mermaid
flowchart TB
  Req["Erasure request<br/>for one data subject"] --> Find["Find every document<br/>and chunk mentioning them"]
  Find --> R1["RAG: delete or redact source,<br/>delete chunks, reindex"]
  Find --> L1["Long context: delete or redact source,<br/>nothing persists in the model"]
  Find --> F1["Fine-tune: data may be<br/>memorised in the weights"]
  R1 --> Side["Also purge caches,<br/>stored responses and logs"]
  L1 --> Side
  F1 --> F2["Retrain from a cleaned dataset,<br/>evaluate, redeploy, retire old model"]
  F2 --> Side
  Side --> Proof["Record evidence<br/>of erasure"]
```

*Index-based and prompt-based designs keep personal data where you can delete it. Weights are the one place where deletion means retraining.*

- **RAG:** delete or redact the source document, delete its chunks from the index (by document ID), and reindex. Deterministic, fast and auditable.
- **Long context:** nothing is stored in the model. Delete the source and stop including it.
- **Fine-tuning:** a fine-tuned model can memorise and regurgitate training text, especially rare strings such as names next to salary figures. Techniques to make a trained model "unlearn" specific data are an active research area, not an established engineering practice. The defensible route is to **retrain from a dataset with the data removed**, evaluate, redeploy and retire the old model version. European regulators have also said that whether a model trained on personal data can be treated as anonymous must be assessed case by case (for example the EDPB's opinion on AI models in December 2024; check the current guidance).

The side-channels apply to every option, and teams forget them:

- **Stored responses.** The Responses API stores responses for **30 days by default**. Use `store: false` where you don't need server-side state, or delete stored responses as part of erasure.
- **Prompt caches.** Cached prefixes expire (30 minutes or 12 hours on GPT-5.6+ breakpoints; shorter idle lifetimes on older models), so they're self-cleaning, but they're another place data lives briefly.
- **Semantic and answer caches** (for example in Azure Managed Redis or API Management): key them so you can purge by tenant and document.
- **Logs and evaluation sets.** Don't log prompt content by default, and keep golden sets free of real personal data where you can.

#### Worked example: one erasure request, end to end

A former employee of one of DocuMind's customers asks for erasure, and the customer, as controller, asks DocuMind to act. Counts are **illustrative**:

| Step | RAG backbone | If a fine-tune had been trained on the corpus |
|---|---|---|
| 1. Find | Search the tenant's index and sources for the name, email and employee number: 37 documents, 112 chunks | Same search over the sources, plus: which training runs included any of the 37 documents? |
| 2. Remove | Redact or delete the 37 sources; delete the 112 chunks by `doc_id`; reindex the redacted versions | Remove the 37 documents from the training set |
| 3. Side-channels | Purge answer-cache entries citing those documents; delete stored responses; check logs | The same |
| 4. The model | Nothing to do: the model never stored them | Retrain from the cleaned set, rerun the golden set, redeploy, retire the old version |
| 5. Prove | A log of deleted ids, plus a query showing zero hits for the person's identifiers | Training-run lineage showing the new model's data excluded them; the old model's retirement record |
| Elapsed | Hours | Days to weeks, per batch of requests |

The RAG column finishes in hours, with evidence, well inside the one-month window. The fine-tune column finishes only when a retraining run happens, and every request waits for it.

> **Boundary check:** deleting from the index isn't the whole job: sources, backups, logs, caches, evaluation sets and any uploaded fine-tuning files all hold copies. And Article 17 has exceptions (for example for legal claims or compliance with a legal obligation); deciding whether one applies is counsel's job, not the pipeline's.

**Edge cases and exceptions:**

- **Embeddings come from personal data.** Research has shown that text can sometimes be partly reconstructed from embeddings, so delete vectors with their chunks; don't keep "anonymous" vectors.
- **One person, many identifiers.** A name, an email address and an employee number may all be the same person. Search on all of them and have a human confirm the match.

> 🔗 **Deep dive:** the same problem in an event-streaming system, with crypto-shredding as the pattern, is in [GDPR in an append-only world](#messaging-kafka/h-gdpr-in-an-append-only-world). Training-data risks more broadly are in [LLM04 Data and Model Poisoning](#sec-owasp-llm/h-llm04-data-and-model-poisoning).

### 7. Hallucination profiles: how each option fails

All three options hallucinate. They fail in **different, recognisable ways**, and those differences decide which failures you can detect and contain.

**In plain English:** no design makes a model always right. A design decides what a wrong answer looks like, and whether anything can notice it before a customer does.

**The everyday analogy:** three unreliable witnesses. The **RAG** witness grabbed the wrong folder: wrong, but you can see which folder. The **long-context** witness was handed the whole cabinet and skimmed past the right page. The **fine-tuned** witness answers from memory and has blended a dozen cases into one that never happened. Where the analogy breaks: people who misremember often hedge; models rarely do, so detection has to be built.

| | RAG | Long context | Fine-tuning |
|---|---|---|---|
| Typical failure | Retrieval misses the right chunk; the model answers from a near-miss chunk or from its own prior knowledge | The right passage is present but unused (lost in the middle) or confused with a similar passage | Confident, fluent, plausible facts that blend many documents |
| Example at DocuMind | Answers with the 2024 policy because the 2026 version wasn't retrieved | Quotes clause 12.3 of the wrong contract in a 40-contract prompt | Invents "clause 14.6: 60 days' notice", a clause that exists in no contract |
| Detectable? | Yes: low retrieval scores, citations that don't support the claim | Partly: citations help, but positions are fuzzy | Rarely: no sources to check against |
| Can the system abstain? | Yes: "not found" when nothing relevant is retrieved ([Chapter 8](#rag-agentic-graphrag)) | Partly | Poorly: the model always "knows" something |
| Main fix | Better retrieval: hybrid, reranking, metadata, evaluation | Fewer documents; ordering; caching for one document | Don't use it for facts |

```mermaid
quadrantChart
  title Where each design fails, detectability vs severity
  x-axis Hard to detect --> Easy to detect
  y-axis Low business impact --> High business impact
  quadrant-1 Catch with checks
  quadrant-2 Most dangerous
  quadrant-3 Tolerable noise
  quadrant-4 Monitor
  Fine-tuned invented clause: [0.1, 0.92]
  Fine-tuned stale fact: [0.2, 0.7]
  Long context wrong contract: [0.4, 0.8]
  Long context missed middle: [0.45, 0.55]
  RAG near-miss chunk: [0.65, 0.6]
  RAG stale version: [0.7, 0.75]
  RAG nothing retrieved: [0.9, 0.3]
```

*Fine-tuning's failures cluster top left: high impact and hard to detect. RAG's failures cluster right, where retrieval scores and citation checks can catch them.*

> **Boundary check:** "detectable" means the **signals exist**, not that anyone is watching. RAG's failures only move right on that chart if you log retrieval scores, verify citations in code and alert on rising "not found" rates.

**Edge cases and exceptions:**

- **The model ignores good context** and answers from prior knowledge when a document contradicts the usual meaning (a contract's unusual definition of "business day"). A grounding check catches it; an id check alone may not.
- **Near-duplicates fool every design.** Two versions of one policy, or 40 contracts from one template, need metadata filters (version, effective date, contract id), not a cleverer prompt.
- **A fine-tune can damage RAG.** Train on target answers containing facts that aren't in their context, and the model learns to answer *beyond* its sources, so abstention gets worse.

### 8. The decision tree

**In plain English:** the tree turns the previous sections into yes-or-no questions, asked in the order that eliminates options fastest: vetoes (does it fit? same permissions?) before optimisations (reused? fast enough?).

**The everyday analogy:** a triage nurse in A&E asks "is the patient breathing?" before "how's the pain?", because one answer ends the conversation. Where the analogy breaks: a patient is triaged once; a feature should be re-triaged whenever a document grows, permissions change or prices move.

```mermaid
flowchart TB
  Start{"Is the goal facts<br/>or behaviour?"}
  Start -->|"behaviour: format, tone, task habit"| P{"Does prompting with<br/>examples meet the bar?"}
  P -->|"yes"| Prompt["Prompting and<br/>structured outputs"]
  P -->|"no"| FT["Small fine-tune on<br/>behaviour examples"]
  Start -->|"facts"| Fit{"Does the needed text fit<br/>comfortably in one prompt?"}
  Fit -->|"no"| RAG["RAG"]
  Fit -->|"yes"| Perm{"Same permissions<br/>for every reader?"}
  Perm -->|"no"| RAG
  Perm -->|"yes"| Reuse{"Many questions on<br/>the same document?"}
  Reuse -->|"yes"| LCC["Long context<br/>with prompt caching"]
  Reuse -->|"no"| Lat{"Latency and cost<br/>within budget?"}
  Lat -->|"yes"| LC["Long context"]
  Lat -->|"no"| RAG
```

*Walk it per feature, not per company. DocuMind lands on RAG for search and support, long context with caching for single-contract sessions, and a small fine-tune only if prompting can't hold the extraction format.*

Applied to DocuMind's features:

| Feature | Path through the tree | Result |
|---|---|---|
| Knowledge search across all documents | Facts; doesn't fit | **RAG** |
| Support bot over support articles | Facts; doesn't fit; changes weekly | **RAG** |
| "Ask this contract" session on one 300-page MSA | Facts; fits (about 150,000 tokens); permissions checked once when the user opens it; many questions | **Long context with caching** |
| Contract clause extraction to DocuMind's schema | Behaviour; prompting plus strict structured outputs meets the bar on the golden set | **Prompting** for now; fine-tune is the fallback |
| Support reply tone in six languages | Behaviour; prompting is inconsistent in two languages | Candidate for a **small fine-tune**, evaluated first |

> **Boundary check:** the tree says which options are *allowed and affordable*, not which is *good enough*; the golden set in section 10 decides that. And features can straddle branches: a 700-page agreement is a user-chosen document that doesn't fit comfortably, so it becomes RAG **scoped to that one document**.

**Edge cases and exceptions:**

- **"Fits comfortably" is a latency judgement, not the window size.** 600,000 tokens fits under the limit but blows a 2-second TTFT uncached, so DocuMind's ceiling is 300,000 tokens.
- **Comparing two documents** ("how does v3 differ from v2?") doubles the tokens and needs a permission check on *both*. Retrieving the matching clauses from each is often better.

> **Mini-challenge:** the tenant's board pack for next week is 12 documents, about 80,000 tokens, all readable by all 8 board members, who'll ask about 40 questions over the week. Walk the tree. What do you build?

<details><summary>Answer</summary>

Facts → fits → same permissions → many questions on the same documents → **long context with prompt caching**, documents first in a fixed order with document and page tags. Two caveats: questions spread over a week will often miss a 30-minute cache, so measure questions per session before paying for cache writes; and replacing one document changes the prefix. No index needed.

</details>

### 9. Hybrid approaches that actually ship

**In plain English:** real products give each option the narrow job it's best at, and keep the boundaries sharp so that one option's weakness never leaks into another's territory.

**The everyday analogy:** a newsroom. Reporters find and source the facts (RAG). Sub-editors enforce house style on every story (a small fine-tune). For the one leaked 300-page report, a journalist reads it cover to cover (long context with caching). Where the analogy breaks: a sub-editor who sneaks in a fact gets caught by the reporter; a fine-tune that learned to add facts does it silently, hence the strict rules below.

#### Hybrid 1: RAG for facts, a small fine-tune for format or tone

The knowledge stays in the index; the fine-tune only teaches **how** to answer. Training data is a few hundred to a few thousand **examples of the behaviour** (retrieved context in, ideal answer out), not the corpus. Because the examples include retrieved context, the model learns to *use* context in DocuMind's style, not to memorise facts.

Rules that keep this hybrid safe:

- Train on synthetic or redacted examples, so the weights contain no customer personal data and erasure never touches the model.
- Keep facts out of the target answers that aren't present in the example's context, so you don't teach the model to answer beyond its sources.
- Version the fine-tune like code, and rerun the RAG golden set on every new version.

#### Hybrid 2: long context plus caching for a single big document

When Sushma's users open one large agreement and ask dozens of questions, retrieving chunks is the wrong tool: questions span the whole document ("which obligations survive termination?"), and cross-references matter. Put the **whole document** in the prompt, first, byte-identical every turn, and the question last.

```mermaid
sequenceDiagram
  participant U as Contract analyst
  participant API as DocuMind API
  participant M as Azure OpenAI
  U->>API: open MSA C-3107, about 150,000 tokens
  API->>API: permission check once, load cleaned text with page tags
  U->>API: question 1
  API->>M: instructions, then document with cache breakpoint, then question 1
  M-->>API: answer, cache_write_tokens about 150,000
  U->>API: question 2, two minutes later
  API->>M: same prefix byte for byte, then question 2
  M-->>API: answer, cached_tokens about 150,000, faster first token
  Note over API,M: Every later question in the session reuses the cached document
  U->>API: close session
```

*The first question pays to write the cache; every later question in the session reads it at a fraction of the input price, with a much faster first token. Shape only for the breakpoint fields; they apply to GPT-5.6 and later.*

On models before GPT-5.6, caching is implicit (identical first 1,024+ tokens) and you can pass `prompt_cache_key` as a routing hint. On GPT-5.6 and later, you can mark an explicit breakpoint after the document and pick a `30m` or `12h` TTL (Responses and Decisions APIs). Measure `cached_tokens` and `cache_write_tokens` per session; if most sessions are one question long, caching costs more than it saves.

#### Worked example: Sushma's Tuesday afternoon

Sushma watches a pilot user work through a 150,000-token master services agreement. The session log (illustrative):

| Time | Question | Prompt shape | `cached_tokens` | Felt like |
|---|---|---|---|---|
| 14:02 | "Summarise the termination rights." | Instructions, document, question | 0 (cache write) | A noticeable wait before the first word |
| 14:05 | "Which of those survive termination?" | Same prefix, new question | about 150,000 | Near-instant first word |
| 14:09 | "Does Schedule 3 change any of that?" | Same prefix | about 150,000 | Near-instant |
| 14:51 | "What's the liability cap?" | Same prefix | 0: the 30-minute TTL expired during a meeting | A wait again, and a new cache write |

Four questions, two cache writes, two hits. The fix is a product decision as much as a platform one: a `12h` TTL when the user pins a contract for the day, `30m` for casual opens.

> **Boundary check:** Hybrid 1 is safe only while the fine-tune's training data holds no facts beyond its context and no personal data. Hybrid 2 is safe only while the permission checked at session open is still true. Neither helps with global questions across thousands of documents ([Chapter 8](#rag-agentic-graphrag)).

**Edge cases and exceptions:**

- **The document changes mid-session.** Pin the session to the version it opened (and say so in the UI), or reload and accept a new cache write. Silently mixing versions is the one wrong answer.
- **Too big for the ceiling.** A 400-page agreement with exhibits falls back to RAG **filtered to that `doc_id`**, not RAG over the tenant's whole corpus.

#### The DocuMind target architecture

```mermaid
flowchart LR
  User["User"] --> APIM["API Management<br/>apim-documind"]
  APIM --> App["DocuMind API"]
  App --> Entra["Microsoft Entra ID<br/>user and app tokens"]
  App --> Router{"Feature router"}
  Router -->|"search and support"| Search["Azure AI Search<br/>contracts-v2, support-kb"]
  Router -->|"single-contract session"| Doc["Cleaned document store<br/>Storage Account"]
  Search --> AOAI["Azure OpenAI<br/>chat-primary deployment"]
  Doc --> AOAI
  App --> Redis["Azure Managed Redis<br/>session and answer cache"]
  App --> Cosmos["Azure Cosmos DB<br/>conversation history"]
  AOAI -.->|"optional"| FTD["Fine-tuned deployment<br/>format and tone only"]
```

*RAG is the backbone; the single-document path and the optional fine-tuned deployment are bolt-ons with narrow jobs. Every arrow authenticates with Entra ID, not keys.*

### 10. Evaluation: decide with a golden set, not a debate

You can't settle Jayashree's question by argument alone. Before Friday, you and Gitanjali Sathe build a small **golden set** and run each option against it. The full discipline (LLM-as-judge, CI gates, online monitoring) is covered in the [LLMOps and AI Evaluation track](#llmops-story). For an architecture decision, a small, honest set is enough.

**In plain English:** a golden set is a fixed exam, written by people who know the answers, that every candidate design sits under the same conditions. It turns "I think RAG is better" into a number.

**The everyday analogy:** a driving test: the same route and checklist for everyone, including hazards designed to catch you out. The 20 unanswerable questions are the hidden junctions; a design that confidently answers them has driven through a red light. Where the analogy breaks: a golden set must grow every time production finds a failure it didn't cover, or it becomes a test of last year's problems.

**The golden set:** 150 questions written with Mrunal, Satish and Sushma: 50 contract questions (including 15 that need two clauses), 50 support questions (including 10 about articles changed in the last week), 30 policy questions with version dates, and 20 questions whose answer **isn't** in the corpus. Each has the expected answer and the IDs of the chunks that contain it.

**The metrics:**

- **Recall@k**: the share of questions where at least one correct chunk is in the top *k* retrieved. Measures whether retrieval found the evidence.
- **MRR (mean reciprocal rank)**: the average of 1/rank of the first correct chunk (0 if none). Rewards putting the evidence near the top.
- **Answer correctness**: graded by the domain owner against the expected answer.
- **Citation precision**: the share of citations that actually support the claim.
- **Correct abstention**: on the 20 unanswerable questions, did the system say "not found"?
- **Cost and p95 TTFT** per question.

A worked MRR example: four questions whose first correct chunk appears at ranks 1, 3, not found, and 2. MRR = (1/1 + 1/3 + 0 + 1/2) ÷ 4 = (1 + 0.333 + 0 + 0.5) ÷ 4 ≈ **0.458**. Recall@3 = 3 of 4 = **0.75**.

```mermaid
stateDiagram-v2
  [*] --> BuildSet: write 150 questions with owners
  BuildSet --> RunOptions: run RAG, long context and fine-tune pilot
  RunOptions --> Score: recall at k, MRR, correctness, citations, abstention, cost, latency
  Score --> Decide: compare against the bar per feature
  Decide --> Ship: option meets the bar
  Decide --> Improve: no option meets the bar
  Improve --> RunOptions: fix retrieval, chunking or prompts
  Ship --> Monitor: track the same metrics in production
  Monitor --> BuildSet: add failures to the set
```

*The decision is a loop. The same golden set becomes the regression suite that guards every later change in this track.*

The Friday results, **illustrative**:

| Metric | RAG (top 5, hybrid plus ranker) | Long context (10 whole documents chosen by a document-level search) | Fine-tune pilot (2,000 synthetic Q&A pairs from 500 documents) |
|---|---|---|---|
| Answer correctness | 84% | 71% | 38% |
| Citation precision | 93% | 78% | not applicable |
| Correct abstention on 20 unanswerable | 17 of 20 | 12 of 20 | 3 of 20 |
| Questions on articles changed last week | 10 of 10 | 10 of 10 | 1 of 10 |
| Illustrative cost per question | about £0.01 | about £0.50 | about £0.01, plus training |
| p95 TTFT | under 1.5 s | about 20 s | under 1 s |

Two things stand out. The fine-tune pilot is fast and cheap per question and wrong most of the time, confidently. And long context, even when retrieval picks the right **documents**, loses to chunk-level RAG on correctness and abstention, because the model has to find the passage inside 10 whole documents. Jayashree reads the table and says, "So the plumbing is the product." That sentence goes on the wall.

#### How sure can you be with 150 questions?

Gitanjali asks the uncomfortable question: is 84% against 71% real, or luck? The standard error of the difference is about √(0.84 × 0.16 ÷ 150 + 0.71 × 0.29 ÷ 150) ≈ 0.048, so the 13-point gap is about **2.7 standard errors**: very unlikely to be chance. The abstention row is shakier. With 20 questions each is worth 5 points, so 17 against 12 is suggestive, not conclusive. Friday's honest summary: "RAG wins on correctness with confidence; double the unanswerable set before we quote abstention to a customer."

> **Boundary check:** a golden set measures only the questions in it. Questions written by experts use the documents' own words, so retrieval looks better than it will for real users. Grade blind: a judge who knows which design answered grades differently.

**Edge cases and exceptions:**

- **Leakage into the fine-tune.** If its synthetic training pairs came from the same passages as the golden questions, its score is inflated. Hold out documents, not just questions.
- **Evidence chosen by the retriever.** If the expected chunk ids were picked by accepting what the retriever returned, the set measures the retriever against itself. Domain owners pick the evidence.

> **Mini-challenge:** after a reranker change, the four worked-example questions find their first correct chunk at ranks 2, 2, not found and 1. Compute MRR and recall@1. Did the change help?

<details><summary>Answer</summary>

MRR = (1/2 + 1/2 + 0 + 1) ÷ 4 = **0.5**, up from 0.458. Recall@1 = **0.25**, and recall@3 is unchanged at 0.75. The evidence moved slightly higher without anything new being found. On four questions that's noise until you run all 150 and look at which questions changed rank.

</details>

## Boundaries, trade-offs and anti-patterns

### When to use it

**Use RAG when:**

- the corpus is larger than a comfortable prompt (anything beyond a few hundred thousand tokens, and in practice much less for chat latency);
- documents change, and answers must reflect changes within hours;
- answers need citations a human can check;
- different users may see different documents;
- personal data may need to be erased on request;
- the system must be able to say "not found".

**Use long context when:**

- the user has already chosen the document, or the task is bounded to a small, known set;
- questions span the whole document (obligations that survive termination, all cross-references to Schedule 3);
- the same document is queried many times in a session, so prompt caching pays off;
- the job is offline or batch, where TTFT doesn't matter.

**Use fine-tuning when:**

- prompting with instructions, examples and structured outputs can't reliably achieve a **behaviour** (format, tone, terminology, a narrow task), measured on a golden set;
- you need a smaller, cheaper model to match a larger model's behaviour on a narrow task (distillation; see [Part 9: Distillation](#azure-models/h-part-9-distillation-the-apprentice-learns-from-the-master));
- the training data can be free of personal and tenant-specific data.

### When NOT to use it

- **Don't fine-tune to inject a changing, permissioned or personal corpus.** It fails on freshness, citations, access control and erasure at once.
- **Don't use long context as a substitute for search** across a large corpus. The corpus doesn't fit, and when you choose what goes in, you're doing retrieval anyway, just with coarser units.
- **Don't build RAG for a single small static document** that every user may read. Put it in the prompt and cache it.
- **Don't decide by vendor benchmark or newsletter.** Advertised context lengths and leaderboard scores aren't your task. Run your golden set.
- **Don't treat "RAG" as one design.** Naive RAG (Nilesh's prototype) loses to long context on some questions. The comparison that matters is *good* RAG (hybrid search, reranking, metadata, chunking that respects clauses) against the alternatives. [Chapters 4](#rag-ingestion) to [8](#rag-agentic-graphrag) build that.

> **Mini-challenge:** spot the anti-pattern in each proposal. (1) "Send each tenant's 30 most recent documents with every question; it's simpler than search." (2) "Fine-tune on last year's support tickets so the bot knows the common fixes." (3) "Build an ingestion pipeline and an index for our 12-page onboarding guide, which is the same for every customer."

<details><summary>Answer</summary>

**(1)** is long context as a substitute for search: "most recent" is a retrieval policy, just a poor one, and it ignores permissions. **(2)** puts a changing, personal corpus in the weights: tickets hold names and emails (erasure), fixes change (freshness), and nothing can be cited. Train on redacted reply examples if you want the style; the fixes belong in indexed articles. **(3)** is the reverse mistake: RAG for one small static document everyone may read. Put it in the prompt and cache it.

</details>

### Hard boundaries and failure modes

| Boundary | Applies to | What fails | Mitigation |
|---|---|---|---|
| Input window of about 922,000 tokens (GPT-6.x); total window about 1,050,000 | Long context | Corpus can't fit; huge prompts fail or return incomplete | Retrieval; whole-document mode only for single documents |
| Prefill latency grows with prompt length | Long context | TTFT of many seconds breaks chat UX | Caching for repeated documents; RAG for chat |
| Cache hit needs an identical prefix within the TTL | Long context with caching | Misses make every call full price; GPT-5.6+ cache writes add cost | Stable document-first layout; measure hit rate per session |
| Retrieval recall | RAG | The right chunk isn't retrieved; the answer is wrong or "not found" | Hybrid search, reranking, chunking, metadata, evaluation |
| Index freshness and ACL snapshot lag | RAG | Recent changes and revocations aren't reflected immediately | Push updates for urgent changes; explicit resync; effective dates |
| Weights are shared by every caller | Fine-tuning | No per-user or per-tenant filtering; cross-tenant leakage | Never put permissioned data in training sets |
| Weights can't forget on demand | Fine-tuning | Erasure needs retraining; stale facts persist | Train only on non-personal behaviour examples |
| Retraining cycle | Fine-tuning | Days to weeks to reflect a change | Keep facts in RAG |
| Fine-tunable model availability | Fine-tuning | The model you want may not support fine-tuning, or only some methods | Check current docs; plan for the base model changing under you |
| Model retirements | All | A fine-tuned model is tied to its base model's lifecycle | Track the retirement schedule; budget for re-tuning and re-evaluation |

> **Watch out!** The last row is easy to miss. A fine-tune is built on a specific base model version. When that base model retires (as GPT-4o and GPT-4.1 versions do in 2027, and as the o-series already has), the fine-tune has to be rebuilt on a new base, re-evaluated and redeployed. RAG prompts usually move to a new model with an evaluation run and minor prompt changes.

## Architecture decision matrix

### The five constraints, side by side

| Criterion | RAG | Long context | Long context with caching | Fine-tuning (for knowledge) | RAG plus small fine-tune (for behaviour) |
|---|---|---|---|---|---|
| Fits a 750M-token corpus | Yes | No | No | Yes, poorly | Yes |
| Illustrative cost per question | Low | High to very high | Moderate on hits | Low per call, high per training run | Low |
| p95 TTFT for chat | Low | High | Moderate | Low | Low |
| Freshness | Minutes to hours | Immediate | Immediate | Days to weeks | Minutes to hours |
| Citations | Strong, verifiable | Moderate | Moderate | None | Strong |
| Per-user access control | Yes, in the query | Only via a retriever | Only via a retriever | No | Yes |
| GDPR erasure | Delete and reindex | Delete source | Delete source; cache expires | Retrain | Delete and reindex; fine-tune holds no personal data |
| Can say "not found" | Yes | Partly | Partly | Poorly | Yes |
| Operational complexity | Ingestion, index, ranker | Low | Low to moderate | Training pipeline, versioning, re-tuning | Both |

### Which option for which DocuMind feature

| Feature | Primary | Secondary | Why |
|---|---|---|---|
| Enterprise knowledge search | RAG | — | Size, permissions, citations |
| Support bot | RAG | Small fine-tune for tone, if evaluation demands it | Weekly changes; safety-relevant freshness |
| Single-contract analysis session | Long context with caching | RAG over the same contract for very long documents | Whole-document questions; many turns |
| Clause extraction to schema | Prompting with structured outputs | Small fine-tune on extraction examples | Behaviour, not knowledge |
| "Top 5 themes across 10,000 contracts" | Neither plain RAG nor long context | GraphRAG or map-reduce summarisation ([Chapter 8](#rag-agentic-graphrag)) | Global questions need aggregation, not lookup |

Read the two tables together: an option with a "No" in a row the feature needs is out, however good its other cells look. Only among the survivors do cost and latency decide.

### Who owns which risk

| Risk | Owner | Signal |
|---|---|---|
| Wrong or invented clause | Mrunal Ghate | Citation precision; legal review findings |
| Stale support answer | Satish Limaye | Questions about recently changed articles in the golden set |
| Cross-user or cross-tenant leak | Ketaki Bhave | Permission-trimming tests; access logs |
| Erasure not provable | Ketaki Bhave | Erasure runbook evidence; no personal data in training sets |
| Cost and TTFT | Pradyumna Kale | Cost per question; `cached_tokens`; p95 TTFT |
| Retrieval quality | Gitanjali Sathe | Recall@k and MRR on the golden set |

## Python, C# and Azure implementation

The code uses the v1 API with the plain `OpenAI` client, managed identity, and generic deployment names (`chat-primary` for a GPT-6.x or GPT-5.6 deployment). SDK method names, request fields and header plumbing are **shape only — check the current docs**.

### 1. A cost model you can argue with

**Python:**

```python
# cost_model.py: every price is an input, never a constant in code.
from dataclasses import dataclass

@dataclass(frozen=True)
class Prices:            # per million tokens, from the current price list for your deployment
    input: float
    cached_input: float
    output: float
    cache_write: float = 0.0   # GPT-5.6+ may bill cache writes; 0 if not applicable

@dataclass(frozen=True)
class Design:
    name: str
    input_tokens: int
    cached_tokens: int
    output_tokens: int
    cache_write_tokens: int = 0

def cost_per_question(d: Design, p: Prices) -> float:
    uncached = d.input_tokens - d.cached_tokens
    return (uncached * p.input + d.cached_tokens * p.cached_input
            + d.output_tokens * p.output + d.cache_write_tokens * p.cache_write) / 1_000_000

def monthly(d: Design, p: Prices, per_day: int = 20_000, days: int = 22) -> float:
    return cost_per_question(d, p) * per_day * days

if __name__ == "__main__":
    illustrative = Prices(input=2.00, cached_input=0.20, output=8.00)   # NOT real prices
    for d in [Design("RAG top 5", 3_600, 0, 400),
              Design("Whole contract, uncached", 90_000, 0, 400),
              Design("Whole contract, cache hit", 90_000, 88_000, 400),
              Design("Near window, uncached", 900_000, 0, 400)]:
        print(f"{d.name:28} £{cost_per_question(d, illustrative):.4f}  £{monthly(d, illustrative):,.0f}/month")
```

**C# (.NET 10):**

```csharp
// CostModel.cs
public sealed record Prices(decimal Input, decimal CachedInput, decimal Output, decimal CacheWrite = 0m);
public sealed record Design(string Name, int InputTokens, int CachedTokens, int OutputTokens, int CacheWriteTokens = 0);

public static class CostModel
{
    public static decimal PerQuestion(Design d, Prices p) =>
        ((d.InputTokens - d.CachedTokens) * p.Input
         + d.CachedTokens * p.CachedInput
         + d.OutputTokens * p.Output
         + d.CacheWriteTokens * p.CacheWrite) / 1_000_000m;

    public static decimal Monthly(Design d, Prices p, int perDay = 20_000, int days = 22) =>
        PerQuestion(d, p) * perDay * days;
}
```

Put the illustrative prices in configuration, label them, and replace them with your negotiated or list prices before anyone quotes the output.

> **Boundary check:** this model prices one question in isolation, without fixed costs, reasoning tokens, retries or cache misses. Feed it a week of real `usage` logs instead of one typical question, and it becomes a forecast instead of a sketch.

### 2. Route each request to the right strategy

```python
# strategy.py
from enum import Enum

class Strategy(Enum):
    RAG = "rag"
    LONG_CONTEXT_CACHED = "long_context_cached"

MAX_SINGLE_DOC_TOKENS = 300_000   # well under the ~922,000 input limit, to protect TTFT and cost

def choose(feature: str, doc_tokens: int | None, user_can_read_doc: bool) -> Strategy:
    """Facts always come from RAG or from a document the user has opened and may read."""
    if feature == "contract_session" and doc_tokens is not None:
        if not user_can_read_doc:
            raise PermissionError("User may not open this document")
        if doc_tokens <= MAX_SINGLE_DOC_TOKENS:
            return Strategy.LONG_CONTEXT_CACHED
    return Strategy.RAG   # default for search, support and oversized documents
```

The permission check for the single-document path happens **once, when the session opens**, against the same source of truth the index uses. Long context never means "skip access control".

> **Mini-challenge:** an analyst opens a 420,000-token agreement in a contract session. Trace `choose()`. What comes back, and what must the caller do that the function doesn't enforce?

<details><summary>Answer</summary>

The permission check passes, 420,000 exceeds `MAX_SINGLE_DOC_TOKENS`, and `choose()` returns `Strategy.RAG`. The caller must scope that search to the one `doc_id` (plus the usual trimming), or the "this contract" session quietly mixes in clauses from other contracts. A safer design returns the scope with the strategy, for example a `RAG_SINGLE_DOC` value, so no caller can forget. Count `doc_tokens` with the target model's tokenizer on the tagged text, too: a document near the ceiling can land on either side of it.

</details>

### 3. Security-trimmed retrieval in Azure AI Search

**Python** (`azure-search-documents`; passing the user's token in `x-ms-query-source-authorization` needs REST API `2026-10-01` support in your SDK version, so the header plumbing below is shape only):

```python
# retrieve.py
import os
from azure.identity import ManagedIdentityCredential, DefaultAzureCredential
from azure.search.documents import SearchClient
from azure.search.documents.models import VectorizableTextQuery

cred = (ManagedIdentityCredential(client_id=os.environ["AZURE_CLIENT_ID"])
        if os.getenv("APP_ENV") == "production" else DefaultAzureCredential())

search = SearchClient(endpoint="https://srch-documind-prod.search.windows.net",
                      index_name="contracts-v2", credential=cred)

def retrieve(question: str, user_search_token: str, k: int = 5) -> list[dict]:
    results = search.search(
        search_text=question,                                   # BM25 side of hybrid
        vector_queries=[VectorizableTextQuery(text=question, k_nearest_neighbors=50,
                                              fields="contentVector")],
        query_type="semantic",
        semantic_configuration_name="default",
        top=k,
        select=["id", "doc_id", "version", "page", "clause", "content"],
        headers={"x-ms-query-source-authorization": f"Bearer {user_search_token}"},
    )
    return [dict(r) for r in results]
```

`user_search_token` is the end user's delegated token for Azure AI Search, obtained with an on-behalf-of exchange from the token the user sent to DocuMind's API. Never substitute the app's own token: the app can read everything.

**C# (.NET 10)**, calling the REST API directly so the header and API version are explicit:

```csharp
// TrimmedSearch.cs: shape only, check the 2026-10-01 REST reference for the body schema.
using System.Net.Http.Headers;
using System.Net.Http.Json;
using Azure.Core;

public sealed class TrimmedSearch(HttpClient http, TokenCredential appCredential)
{
    private const string Url =
        "https://srch-documind-prod.search.windows.net/indexes/contracts-v2/docs/search?api-version=2026-10-01";

    public async Task<SearchResponse?> SearchAsync(string question, string userSearchToken, CancellationToken ct)
    {
        var appToken = await appCredential.GetTokenAsync(
            new TokenRequestContext(["https://search.azure.com/.default"]), ct);

        using var req = new HttpRequestMessage(HttpMethod.Post, Url)
        {
            Content = JsonContent.Create(new
            {
                search = question,
                queryType = "semantic",
                semanticConfiguration = "default",
                top = 5,
                select = "id,doc_id,version,page,clause,content",
                vectorQueries = new[] { new { kind = "text", text = question, fields = "contentVector", k = 50 } }
            })
        };
        req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", appToken.Token);
        req.Headers.Add("x-ms-query-source-authorization", $"Bearer {userSearchToken}");

        using var res = await http.SendAsync(req, ct);
        res.EnsureSuccessStatusCode();
        return await res.Content.ReadFromJsonAsync<SearchResponse>(cancellationToken: ct);
    }
}

public sealed record SearchResponse(IReadOnlyList<Dictionary<string, object>> Value);
```

### 4. Long context with prompt caching for one document

```python
# contract_session.py
from client import make_client, CHAT_PRIMARY   # from Chapter 1
client = make_client()

RULES = "You are DocuMind's contract analyst. Answer only from the contract. Cite [page N] for every claim."

def ask_contract(contract_text_with_page_tags: str, question: str) -> dict:
    resp = client.responses.create(
        model=CHAT_PRIMARY,
        input=[
            {"role": "developer", "content": RULES},                       # stable
            {"role": "user", "content": [
                {"type": "input_text", "text": contract_text_with_page_tags,
                 # GPT-5.6+ only; older models return HTTP 400 for these fields. Shape only.
                 "prompt_cache_breakpoint": {"mode": "explicit"}},
                {"type": "input_text", "text": f"Question: {question}"},   # variable, last
            ]},
        ],
        reasoning={"effort": "medium"},
        max_output_tokens=2_000,
        store=False,                                                       # no 30-day server-side copy
        extra_body={"prompt_cache_options": {"mode": "explicit", "ttl": "30m"}},  # shape only
    )
    d = resp.usage.input_tokens_details
    return {"text": resp.output_text, "status": resp.status,
            "cached": d.cached_tokens, "cache_write": getattr(d, "cache_write_tokens", None)}
```

Log `cached` and `cache_write` per turn. A healthy session shows one large write on the first question and large reads afterwards.

### 5. A behaviour-only fine-tuning example

If evaluation shows prompting can't hold the support tone in two languages, the training file contains **behaviour examples with their context**, synthetic or redacted, never the raw corpus. One line of chat-format JSONL (shape only; check the current format for your fine-tuning method):

```json
{"messages": [
  {"role": "system", "content": "Reply as DocuMind support: warm, brief, numbered steps, cite the article ID."},
  {"role": "user", "content": "Sources:\n[KB-0042] To reset the sync agent, stop the service, delete the cache folder, restart.\n\nQuestion: My sync is stuck, what do I do?"},
  {"role": "assistant", "content": "Sorry about that. Try this:\n1. Stop the sync agent service.\n2. Delete its cache folder.\n3. Start the service again.\nSource: KB-0042"}
]}
```

Every fact in the target answer appears in the example's sources, so the model learns to answer **from context**, in DocuMind's voice.

### 6. Score the options on a golden set

**Python:**

```python
# golden_eval.py
def recall_at_k(retrieved_ids: list[str], relevant_ids: set[str], k: int) -> float:
    return 1.0 if relevant_ids & set(retrieved_ids[:k]) else 0.0

def reciprocal_rank(retrieved_ids: list[str], relevant_ids: set[str]) -> float:
    for rank, cid in enumerate(retrieved_ids, start=1):
        if cid in relevant_ids:
            return 1.0 / rank
    return 0.0

def score(run: list[dict], k: int = 5) -> dict:
    """run: [{'retrieved': [...ids...], 'relevant': {...ids...}}, ...]"""
    n = len(run)
    return {
        f"recall@{k}": sum(recall_at_k(r["retrieved"], r["relevant"], k) for r in run) / n,
        "mrr": sum(reciprocal_rank(r["retrieved"], r["relevant"]) for r in run) / n,
    }

# The worked example from this chapter: first correct chunk at ranks 1, 3, none, 2.
example = [{"retrieved": ["a", "x"], "relevant": {"a"}},
           {"retrieved": ["x", "y", "b"], "relevant": {"b"}},
           {"retrieved": ["x", "y", "z"], "relevant": {"c"}},
           {"retrieved": ["x", "d"], "relevant": {"d"}}]
print(score(example, k=3))   # {'recall@3': 0.75, 'mrr': 0.458...}
```

**C#:**

```csharp
// GoldenEval.cs
public sealed record EvalCase(IReadOnlyList<string> Retrieved, IReadOnlySet<string> Relevant);

public static class GoldenEval
{
    public static double RecallAtK(EvalCase c, int k) =>
        c.Retrieved.Take(k).Any(c.Relevant.Contains) ? 1.0 : 0.0;

    public static double ReciprocalRank(EvalCase c)
    {
        for (var i = 0; i < c.Retrieved.Count; i++)
            if (c.Relevant.Contains(c.Retrieved[i])) return 1.0 / (i + 1);
        return 0.0;
    }

    public static (double Recall, double Mrr) Score(IReadOnlyList<EvalCase> run, int k = 5) =>
        (run.Average(c => RecallAtK(c, k)), run.Average(ReciprocalRank));
}
```

For the long-context option, "retrieved" is the list of documents chosen for the window, scored at document level; for the fine-tune, retrieval metrics don't apply, which is itself a finding. Answer correctness, citation precision and abstention are scored per question by the domain owners.

### Production checklist

- [ ] The decision is recorded per feature, with the decision tree path and the golden-set results that justified it.
- [ ] Facts that change, need citations, carry permissions or contain personal data live in the index, not in weights.
- [ ] Permissions are enforced inside the search query (security filters or native ACLs with `x-ms-query-source-authorization`), never after retrieval and never by prompt.
- [ ] Long-context mode is limited to documents the user has opened and may read, with a token ceiling well below the input limit.
- [ ] Long-context prompts put the document first and the question last; `cached_tokens` and `cache_write_tokens` are monitored per session.
- [ ] Any fine-tune is trained on behaviour examples with no customer personal data, is versioned, and is re-evaluated on every base-model change.
- [ ] The erasure runbook covers sources, index chunks, stored responses (`store: false` by default), caches, logs and evaluation sets.
- [ ] Cost models take prices as configuration and label illustrative numbers.
- [ ] The golden set includes changed-recently questions, multi-clause questions and unanswerable questions, and runs on every significant change.

## War stories

> **War story:** *The fine-tune that knew everyone's salary.* A company fine-tuned an internal assistant on its HR handbook and a folder of "anonymised" case notes, to give it the right tone. Weeks later, an employee asked a vague question about pay bands and got an answer that quoted a named colleague's salary from a case note the redaction script had missed. There was no filter to apply and no index to delete from; the only fix was to withdraw the model and retrain from a cleaned dataset. **Lesson:** anything in a training set can come out of the model, to anyone, and taking it back means retraining.

> **War story:** *The million-token bill.* A team building a policy assistant skipped retrieval and sent the whole 600,000-token policy library with every question, reasoning that "the model is smart enough". In a two-week pilot with a few hundred users, the token bill exceeded the planned monthly budget, TTFT averaged over 20 seconds, and answers about rarely used policies were worse than the old keyword search. Caching helped little, because the policy library was updated daily, invalidating the prefix. **Lesson:** long context is priced and timed per token, every time. Cache it only when the prefix is stable and reused.

> **War story:** *RAG that leaked anyway.* A team chose RAG precisely for access control, then applied permission checks in application code **after** retrieving the top 10 chunks. When all 10 were restricted, the code fell back to "answer without context", and the model, primed by the question, paraphrased the gist anyway from a chunk that had been included in an earlier turn's history. **Lesson:** RAG enables access control; it doesn't provide it automatically. Filter inside the query, and treat conversation history as part of the data that needs trimming ([Chapter 10](#rag-memory-security)).

## Interview corner

More questions on this topic are in the [Tier 1](#rag-interview-tier1) and [Tier 3](#rag-interview-tier3) interview banks.

**Q1. The CEO asks: "Why don't we just fine-tune on all 50,000 PDFs?" What do you say?**

Fine-tuning is a strong tool for behaviour (format, tone, narrow tasks) and a weak, unauditable one for knowledge. On a 50,000-PDF corpus it fails four constraints at once: freshness (every change needs a training run), citations (weights can't say where a fact came from), access control (one set of weights serves every user, so restricted content can leak to anyone), and GDPR erasure (removing a person's data means retraining). It also tends to produce fluent, plausible facts that blend many similar contracts. I'd keep facts in a RAG index and consider a small fine-tune only for behaviour that prompting can't achieve, proven on a golden set.

**Q2. Models now have 1M-token windows. Isn't RAG obsolete?**

Not for large or permissioned corpora. 750 million tokens is about 814 full windows, so the corpus doesn't fit, and choosing what goes into the window per question is retrieval anyway. Even when it fits, cost and time to first token grow with every token, every call, and long contexts aren't read evenly. Long context is excellent for a single document the user has chosen, especially with prompt caching across a session. The two are complementary: RAG to find, long context to read deeply.

**Q3. How does prompt caching change the RAG vs long-context comparison?**

It lowers the cost and TTFT of repeated long prefixes, so a 90,000-token contract queried 30 times in a session becomes affordable: one cache write, then reads at a fraction of the input price. It does nothing for prompts that differ per question, which is the search case. It needs at least 1,024 identical leading tokens, a document-first layout, and reuse within the TTL; on GPT-5.6 and later cache writes can be billed, so single-use caching costs more. Measure `cached_tokens` and `cache_write_tokens`.

**Q4. Why can't you enforce access control with a fine-tuned model or a system prompt?**

Weights are shared by every caller; there's no query-time filter on what a model learned. A system prompt is an instruction to a probabilistic generator, which prompt injection can override. Access control must happen before data reaches the model: in RAG, as a filter inside the search query, for example native document-level ACLs in Azure AI Search with the user's token in `x-ms-query-source-authorization`, or security filters on group IDs.

**Q5. How would you decide between the options with evidence?**

Build a golden set of 100–200 real questions with the domain owners, including multi-part, recently changed and unanswerable ones, with the expected answer and the IDs of the evidence. Run each option; score recall@k and MRR for retrieval, answer correctness, citation precision, correct abstention, cost per question and p95 TTFT. Decide per feature against an agreed bar, then keep the set as the regression suite.

## Check your understanding

**1. Recall.** Name the four constraints that fine-tuning on DocuMind's corpus fails at once.

<details><summary>Answer</summary>

Freshness (every change needs a training run), citations (weights have no provenance), access control (one set of weights serves every caller) and GDPR erasure (removing a person's data means retraining).

</details>

**2. What happens if…** a contract session puts the user's name and the time in the instructions *before* the document?

<details><summary>Answer</summary>

Every prefix differs, so the cache never hits: full input price and full prefill on every question, plus any cache-write charges. Per-user and per-request text goes after the document.

</details>

**3. Which would you choose?** A bot over 3,000 policies, where HR policies are restricted to HR staff: long context with a 1M-token window, or RAG?

<details><summary>Answer</summary>

RAG, with trimming inside the search query. The corpus probably doesn't fit, and different users need different context anyway. Whatever chose the documents for each user's long prompt would itself be a security-trimmed retriever.

</details>

**4. What happens if…** a support article is withdrawn and the indexer has no deletion-detection policy?

<details><summary>Answer</summary>

Its chunks stay searchable and the bot keeps citing a withdrawn article. Configure deletion detection, or delete chunks by `doc_id` through the push API, and purge cached answers that cite it.

</details>

**5. Recall.** On the illustrative prices, when does a cache breakpoint on a 90,000-token contract start to pay?

<details><summary>Answer</summary>

From the **second** question in a session, if it arrives within the cache lifetime. A one-question session costs more than not caching at all.

</details>

**6. Which would you choose?** Prompting with structured outputs already meets the bar for clause extraction. Fine-tune anyway, "for robustness"?

<details><summary>Answer</summary>

No. A fine-tune adds a training pipeline, versioning and a rebuild every time the base model retires. Keep it as the fallback and keep the golden set running.

</details>

## Key takeaways

1. **Separate knowledge from behaviour.** Facts belong in an index or the prompt; fine-tuning is for format, tone and narrow task habits.
2. **Do the maths first.** 750 million tokens is about 814 GPT-6.x windows. "Put everything in the prompt" isn't expensive; it's impossible.
3. **RAG wins on cost, TTFT, freshness, citations, permissions and erasure** for a large, changing, multi-tenant corpus.
4. **Long context with caching wins for one big document** queried many times in a session.
5. **You can't fine-tune ACLs, and you can't un-train a person's data** without retraining.
6. **Each option fails differently.** RAG's failures are detectable; fine-tuning's are fluent and hidden.
7. **Decide per feature with a golden set**, and keep it as your regression suite.

Next: [Chapter 3](#rag-context-engineering) turns the RAG prompt into an engineered artefact, after a hallucinated citation reaches a client review.

## Sources

- Liu, N. F. and others. [Lost in the Middle: How Language Models Use Long Contexts](https://arxiv.org/abs/2307.03172). arXiv 2307.03172 (2023).
- Hsieh, C.-P. and others (NVIDIA). [RULER: What's the Real Context Size of Your Long-Context Language Models?](https://arxiv.org/abs/2404.06654). arXiv 2404.06654 (2024).
- Lewis, P. and others. [Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks](https://arxiv.org/abs/2005.11401). arXiv 2005.11401 (2020): the original RAG paper.
- Ovadia, O. and others. [Fine-Tuning or Retrieval? Comparing Knowledge Injection in LLMs](https://arxiv.org/abs/2312.05934). arXiv 2312.05934 (2023). Not in the track's verified fact base; check before quoting.
- Gekhman, Z. and others. [Does Fine-Tuning LLMs on New Knowledge Encourage Hallucinations?](https://arxiv.org/abs/2405.05904). arXiv 2405.05904 (2024). Not in the track's verified fact base; check before quoting.
- Microsoft Learn. [Foundry Models sold directly by Azure](https://learn.microsoft.com/en-us/azure/foundry/foundry-models/concepts/models-sold-directly-by-azure): context windows for GPT-6.x and GPT-5.6 (checked December 2026).
- Microsoft Learn. [Prompt caching](https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/prompt-caching): 1,024-token minimum, breakpoints, TTL and `cache_write_tokens`.
- Microsoft Learn. [Responses API](https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/responses): 30-day default storage and `store`.
- Microsoft Learn. [Document-level access control in Azure AI Search](https://learn.microsoft.com/en-us/azure/search/search-document-level-access-overview): GA in REST `2026-10-01`, `x-ms-query-source-authorization`.
- Microsoft Learn. [Hybrid search ranking (RRF)](https://learn.microsoft.com/en-us/azure/search/hybrid-search-ranking) and [Semantic ranking](https://learn.microsoft.com/en-us/azure/search/semantic-search-overview).
- Microsoft Learn. [Azure OpenAI fine-tuning](https://learn.microsoft.com/en-us/azure/ai-foundry/openai/how-to/fine-tuning): supported models, methods and costs change often; check the current page.
- UK Information Commissioner's Office. [Right to erasure](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/individual-rights/individual-rights/right-to-erasure/).
- European Data Protection Board. [Opinion 28/2024 on certain data protection aspects related to the processing of personal data in the context of AI models](https://www.edpb.europa.eu/our-work-tools/our-documents/opinion-board-art-64/opinion-282024-certain-data-protection-aspects_en) (December 2024).
- Regulation (EU) 2016/679 (GDPR), [Article 17, right to erasure](https://eur-lex.europa.eu/eli/reg/2016/679/oj).
