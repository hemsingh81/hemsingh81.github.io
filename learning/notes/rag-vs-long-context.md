---
title: Chapter 2 · RAG vs long context vs fine-tuning: the architect's decision framework
track: RAG and LLM Applications
date: 2026-12-02
summary: How to answer "why don't we just fine-tune on all 50,000 PDFs, or put everything in a 1M-token prompt?" It covers cost and speed maths, freshness, citations, access control, GDPR erasure, how each option gets things wrong, a decision tree, the mixed designs that really get released, and the small test you need before you decide.
---

Sunita's question is fair, and it sounds simple: why does the bot need a search at all? "Train the model on our files," says one person. "Send all the files with the question," says the next. "Search first," says the third. All three sound right. After this page, you can say which answer fits which task, and prove it with numbers.

## Learning objectives

After reading this page, you'll be able to:

- Compare RAG, long context and fine-tuning.
- Work out cost and waiting time for each option.
- Explain freshness, citations, access control and erasure.
- Choose an option, or a safe mix, with a decision tree.

## In short

You want an LLM (large language model, the AI that writes the answers) to use your company's knowledge. There are three ways to do this:

1. **Retrieval-augmented generation (RAG).** Keep the documents outside the model. When a question comes in, search them. Put only the few most useful passages in the prompt (the text you send to the model).
2. **Long context.** Put whole documents, or as many as fit, in the prompt. The model finds the answer itself.
3. **Fine-tuning.** Train the model more on your documents or examples. This changes its weights (the numbers inside the model).

These three do not do the same job.

- The first two are **knowledge injection at query time**. This means the model reads the facts each time it answers.
- Fine-tuning is mainly **behavioural adaptation**. It reliably changes *how* a model answers (format, tone, task habits).
- Fine-tuning is a poor way to teach a model *what* is true. It is not reliable, and you cannot check where a fact came from.

DocuMind is the company in this story. Its corpus (the full set of documents) is 50,000 PDFs. They change weekly and belong to different tenants (customer companies). Each user has different permissions, and the files contain personal data. Five questions decide the answer:

| Question | RAG | Long context | Fine-tuning |
|---|---|---|---|
| Does the corpus fit in one prompt? | Not needed | **No**: about 750 million tokens vs a window of about 1 million | Not needed |
| Can a fact change today and be answered correctly today? | Yes, after reindexing | Yes | No, not until retraining |
| Can every answer cite its source? | Yes | Mostly | **No** |
| Can two users see different documents? | Yes, filtered at query time | Only if something retrieves per user first | **No** |
| Can one person's data be erased on request? | Yes, delete and reindex | Yes, nothing is stored in the model | **Only by retraining** |

So DocuMind's design uses **RAG as the main part**, plus two small mixed designs:

- **long context with prompt caching** (saving the start of a prompt for reuse) for deep work on one large document;
- a **small fine-tune for format and tone**, only where prompting is not enough.

You confirm the choice with a small test on a golden set (fixed questions with known answers), not with opinions.

> 🔗 **Deep dive:** for a beginner's view of which technique to use when, see [The technique ladder: which tool, when?](#azure-how-ai-thinks/h-10-the-technique-ladder-which-tool-when). The Azure AI Playbook explains more in [Part 8: Fine-tuning, every type explained](#azure-models/h-part-8-fine-tuning-every-type-explained). It covers fine-tuning types (supervised, preference, reinforcement), data preparation and hosting. Use that page for ideas. Its model names are older than December 2026.

## Words you need

| Word | Simple meaning |
|---|---|
| Token | A small piece of text. Models count and bill text in tokens. |
| Context window | The most text a model can read in one call |
| Prompt | The text you send to the model |
| RAG | Search first, then give the model only the useful passages |
| Fine-tuning | Extra training that changes the model itself |
| Weights | The numbers inside a model that store what it learned |
| Hallucination | The model states something false as if it were true |
| Citation | A pointer to the source, such as document and page |
| Provenance | Proof of where a piece of text came from |
| TTFT (time to first token) | How long the user waits for the first word |
| p95 | 95 out of 100 requests are faster than this time |
| Prompt caching | The service remembers the start of a prompt, so repeats cost less |
| Golden set | Fixed test questions with known correct answers |
| ACL (access control list) | The list of who may read a document |

## The production AI failure

It starts with one question on a Monday. By Tuesday, the whiteboard is full.

### Month 1, Monday 10:00: the question

Three weeks have passed since the demo in [Chapter 1](#rag-llm-internals). Sunita walks into the architecture review with a printout. A model company's newsletter says the latest models can read a million tokens at once. At the weekend, a consultant also told her that "serious AI companies fine-tune on their own data".

Last week's whiteboard is still in the meeting room on the second floor. Manoj's square capital letters say "lost in the middle", "TTFT" and "429". Sunita puts the printout on the table with the headline facing up, and taps it twice.

The wall screen behind her shows the sales pipeline (possible new deals). A large insurer's buying team wants a written answer by the end of the month. Their question is "Explain your approach to model customisation and data isolation." The deal is worth more than all of DocuMind's billing last quarter.

She says to you, "I've read your Monday note. Tokens, the middle of the prompt, the proxy. Fine. But it sounds like we're building a lot of extra parts. **Why don't we just fine-tune a model on all 50,000 PDFs?** Or a model can now read a million tokens. So **why don't we put everything into the prompt** and not search at all?"

It is a good question. Every customer's CTO will ask DocuMind's sales team the same thing. So the answer must be strong under hard questions, not just a personal choice. Vikram gives you until Friday. He wants a comparison of cost, latency (delay), freshness, citations, access control and compliance (following the law and rules).

As Vikram leaves, he adds, "And not a slide that says 'it depends'. Tell me what it depends *on*, with numbers."

### The constraints on the whiteboard

By Tuesday, each person who owns a limit has written it on the whiteboard:

- **Nikhil** (AI engineer): the sample corpus is **50,000 PDFs**, in 6 languages. These are contracts, policies, product manuals and support articles.
  - A quick sample shows about 30 pages each, and about 500 tokens a page.
  - That is roughly **750 million tokens** in total.
  - Later, DocuMind will hold 40 million chunks (small pieces of documents) at peak, with more tenants and versions. [Chapter 6](#rag-embeddings-indexes) deals with that size.
- **Pankaj** (support operations): support articles change **every week**. A wrong answer about a recalled product setting is a safety problem, not only an embarrassing one.
- **Rekha** (legal): every answer about a contract must **cite the clause and page**. "If I can't check it, I can't sign it off."
- **Shweta** (security and compliance): each customer is a separate tenant. Inside a tenant, users see different folders. HR documents are restricted. Under UK and EU GDPR (data protection law), DocuMind must **erase a person's data on request**, generally within a month.
- **Manoj** (platform and SRE): for chat, the target is a **p95 time to first token under 2 seconds**. The monthly token bill must be predictable. The example budget today is **£18,000 a month**.
- **Divya** (contract analysis product): her users sometimes spend an hour inside **one 300-page agreement**. They ask dozens of questions about it.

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

*These are the three possible designs. The difference is where the knowledge lives: in the weights, in the prompt, or in a search index.*

### Why it's the right question to ask

Nobody in the room thinks Sunita's question is silly, and you should not think so either.

- Fine-tuning *does* change model behaviour strongly.
- Long context *is* real. GPT-6.x models accept about 922,000 input tokens.
- RAG *does* add more parts: an ingestion pipeline (steps that load documents), an index, a retriever (search) and a reranker (a second, better sorting).

If a simpler option worked, it would be the better design.

Your task this week is to show where each option works and where it fails. Use numbers and the five limits above. That is what this chapter does.

Look at the whiteboard again. Every limit is a **veto** (it can rule an option out), not a preference. A cheap option that leaks HR documents is not "cheap with a weak point". You cannot release it at all. So the method has two steps:

1. **Remove** the options that break a hard limit, for each feature.
2. **Choose** the cheapest and fastest of the options that are left.

## Under the hood

Here you test each option against cost, speed, freshness, proof and privacy. **Fine-tuning** means changing the model itself by training it on your examples.

> [!IMPORTANT]
> Keep knowledge and behaviour apart. Put facts in an index or the prompt, and use fine-tuning for format, tone and habits.

### 1. Knowledge injection vs behavioural adaptation

**In plain English:** you may want to change **what a model knows** when it answers, such as this contract or this week's recall notice. Or you may want to change **how it behaves**, such as format, tone, or always citing a page. Give knowledge to the model fresh each time. Behaviour can be trained in. Most bad decisions here use training to add knowledge.

#### The analogy: three ways to sit an exam

- **RAG is an exam where you may use a book with a good index.** The student looks up the right pages for each question and quotes them. If the book is updated, the next answer uses the new edition. The student can show you the page.
- **Long context is reading the whole library during the exam.** It works for one book. For a library, there is not enough time and it costs far too much. The student also reads the middle chapters badly (the "lost in the middle" effect from [Chapter 1](#rag-llm-internals)).
- **Fine-tuning is months of coaching before the exam.** The student comes out with better habits: the right format, tone and answer structure. Some facts stay in memory. Many do not, and some get mixed up. The student cannot say where they learned any of them.

But a coached student can usually say "I'm not sure". A fine-tuned model says a mixed-up fact with the same confidence as a correct one.

#### What fine-tuning actually changes

Fine-tuning changes a model's weights by training on your examples. It is very good at **behaviour**:

- output formats and schemas (fixed data shapes) the model must follow every time;
- tone, company writing style and special words;
- one narrow task done the same way (sort a support ticket, pull out clause types);
- shorter prompts, because the instructions are already trained in.

It is a poor tool for **knowledge**, for four reasons:

1. **The model does not learn facts reliably.** It sees each fact only a few times during fine-tuning. It remembers some and not others. Research has compared the two methods. One example is Ovadia and colleagues, "Fine-Tuning or Retrieval? Comparing Knowledge Injection in LLMs" (arXiv 2312.05934). They found retrieval always better than unsupervised fine-tuning (training on plain text) for adding new knowledge. (This paper is not in the track's checked fact list, so check it before you quote it.)
2. **New facts can increase hallucination.** Gekhman and colleagues wrote "Does Fine-Tuning LLMs on New Knowledge Encourage Hallucinations?" (arXiv 2405.05904). They reported that models learn new facts slowly during fine-tuning. Once they do, they may invent things more often. (This is also outside the checked fact list. Check before quoting.)
3. **Facts mix together.** Fifty thousand contracts share the same clause headings with different numbers. A model trained on all of them learns the *pattern* "notice period: N days" very well. It learns the exact N for one contract badly. This is how you get a confident, believable, wrong clause.
4. **There is no provenance.** Weights do not remember which document taught them what.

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

*Knowledge injection decides what the model knows when it answers. Behavioural adaptation decides how it answers. Most business systems need the first for facts, and a little of the second for format.*

> **Aha!** "RAG or fine-tuning?" is usually the wrong question. Ask two other questions:
>
> - "Where should the **facts** live?" Almost always outside the model, if they change, need citations or have permissions.
> - "Is **prompting** enough to get the behaviour I want?" Often yes. If not, use a small fine-tune on examples of the behaviour, not on the corpus.

#### Worked example: the notice period that blurred

This shows reason 3 with **illustrative** (example only) numbers. The corpus holds 3,000 supply agreements made from a few templates. Their termination (ending the contract) clauses differ only in the number of days:

| Notice period in the clause | Contracts (illustrative) |
|---|---|
| 30 days | 900 |
| 60 days | 1,700 |
| 90 days | 399 |
| 45 days | 1, contract C-1180, a negotiated exception |

Rekha asks: "What's the notice period in C-1180?"

1. **Fine-tuned model:** it saw "60 days" 1,700 times. It saw "45 days" once, next to an ID that looks like thousands of others. It answers **"60 days"**, smoothly and with no source. That is the most common value, not the correct one.
2. **RAG:** the contract ID finds the clause from C-1180. You can use a `doc_id` filter, or plain BM25 (keyword search) on the ID. The model answers **"45 days [C-1180, page 12]"**. Rekha checks it in ten seconds.
3. **Long context:** correct if C-1180 is the only document in the prompt. It is risky if 40 similar contracts are there (section 7).

A special exception like this one is what a legal customer pays DocuMind to find. It is also what fine-tuning is worst at keeping.

> **Boundary check:** "fine-tuning is for behaviour" is a strong default, not a law. A fine-tune does learn words and the general shape of a contract. It cannot give you facts that are **specific, current, traceable and permission-controlled**. Also, more retrieved text does not make a model reliably produce a 40-field schema that it cannot already follow.

**Edge cases and exceptions:**

- **A small, stable, public set of facts** (200 product names in six languages): a fine-tune can learn it. But a cached word list in the prompt is cheaper to change. Fine-tune only if the list is too big for the prompt and testing shows a benefit.
- **New skills, not new facts.** Reading an unusual notation (system of symbols) or an old log format is behaviour. Here fine-tuning is worth it, and search cannot help.

### 2. The cost and latency maths, worked

**In plain English:** the price and the waiting time depend on how much a model reads and writes, on every call. Text it read last time is not free this time, unless a cache says so. Send fewer tokens per question and you pay less and wait less. The only question is what you must build to send fewer.

**An everyday example:** you pay an expert lawyer for each page they read.

- **RAG** is an assistant who sends only the five useful pages.
- **Long context** is sending the whole filing cabinet to the lawyer for every question.
- **Prompt caching** is the lawyer keeping one folder open on the desk for half an hour. More questions about *that* folder cost much less.

But a lawyer still remembers the folder after half an hour. A model's cache is simply deleted.

All prices below are **illustrative, not real prices**:

- input: £2.00 per million tokens
- cached input: £0.20 per million
- output: £8.00 per million

Check the current Azure price list for your model, deployment type and region. The maths shows the **pattern**: which option grows with what.

#### Step 1: does the corpus even fit?

- Corpus: 50,000 PDFs × 30 pages × 500 tokens ≈ **750,000,000 tokens**.
- Largest input on GPT-6.x: about **922,000 tokens** (one context window).
- 750,000,000 ÷ 922,000 ≈ **814 full context windows**.
- So the corpus is about 814 times too big for one prompt.

"Then we wait for a bigger window," says Sunita.

"814 times bigger," says Vikram.

So "put everything in the prompt" is not just expensive. It is **impossible**, by about a factor of a thousand. Even one medium tenant with 2,000 documents (about 30 million tokens) would need 33 full windows for each question.

So a real long-context design must **choose which documents go into the prompt for each question.** For example, somebody asks about one supplier. Which of the 2,000 documents do you send? When you choose, you have built a retriever. So the real comparison is between *finding small chunks* and *finding whole documents*. There is one special case: the user has already chosen the document.

#### Step 2: tokens and cost per question

Assume each answer is 400 tokens. Assume 20,000 questions each working day, as in Chapter 1. That is 440,000 a month over 22 working days:

| Design | Input tokens | Of which cached | Illustrative cost per question | Illustrative cost per month |
|---|---|---|---|---|
| RAG, top 5 reranked chunks | 3,600 | 0 | £0.0104 | about £4,600 |
| RAG, with a 1,500-token cached prefix | 3,600 | 1,500 | £0.0077 | about £3,400 |
| One whole contract per question, uncached | 90,000 | 0 | £0.183 | about £80,600 |
| One whole contract, cache hit on the document | 90,000 | 88,000 | £0.025 | about £10,900 |
| Near the window limit, uncached | 900,000 | 0 | £1.80 | about £793,000 |
| Near the window limit, cache hit | 900,000 | 898,000 | £0.187 | about £82,200 |

Three things to notice:

1. **RAG is 10 to 100 times cheaper per question.** It sends about 4% of the tokens of one whole contract (3,600 of 90,000).
2. **Prompt caching makes long context much cheaper, but only on a hit** (when the saved text is reused). A hit needs the same long start of the prompt, exactly, before the cache expires. This is realistic when one user asks many questions about one document. It is not realistic when 20,000 different questions each need different documents.
3. **On GPT-5.6 and later, writing to the cache can be billed** (`cache_write_tokens`). If you cache a 900,000-token prompt and use it once, you pay extra and get nothing.

#### When does caching pay? A napkin break-even

Take the 90,000-token contract at the example prices:

- an uncached question costs **£0.183**;
- a cache hit costs about **£0.025**.

Some models also charge for the first cache write. That rate is not in this track's fact list. So assume an **illustrative** £0.50 per million written tokens (£0.045 extra).

| Questions in the session | Uncached total | Cached total (illustrative write premium) | Winner |
|---|---|---|---|
| 1 | £0.18 | £0.23 | Uncached |
| 2 | £0.37 | £0.25 | Cached |
| 5 | £0.92 | £0.33 | Cached |
| 20 | £3.66 | £0.70 | Cached, by about 5× |

With only one question in a session, caching **loses money**. From the second question on, it **saves money**, if that question comes before the cache expires. So do not watch only the overall hit rate. Watch **how many questions each session has**.

RAG has fixed costs that long context does not have. You must count them honestly:

```mermaid
pie title RAG option, illustrative monthly cost, about £8,000
  "LLM tokens for answers" : 4600
  "Azure AI Search service units" : 2600
  "Semantic ranker queries" : 500
  "Embedding new and changed documents" : 60
  "Ingestion compute and storage" : 240
```

*The split is illustrative. The index and reranker are real fixed costs. Even with them, RAG costs about ten times less than whole-document prompts at this volume. Creating embeddings (numbers that show meaning) for the full corpus is a small one-time cost.*

#### Step 3: latency

Long prompts are slow to show the first word because of prefill (the model reading the whole prompt). [Chapter 1](#rag-llm-internals) explains why. The times below are **illustrative rough sizes**. Measure on your own deployment, region and load.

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

*Search adds a few hundred milliseconds. Reading a very long prompt can add many seconds. For chat, RAG shows the first word sooner, unless the long prompt is already cached.*

Users judge speed by the **first** word.

- Streaming (showing words as they arrive) hides the time to write the answer. Nothing hides prefill.
- So Manoj's 2-second p95 target is really a limit on *reading* time. RAG uses very little of it.

There are two exceptions:

- At the 09:00 busy time, waiting for capacity is part of TTFT in every design. So measure at the busy time.
- For night-time batch jobs, TTFT does not matter. Long context may be the easiest design there.

> 🔗 **Deep dive:** why does prefill grow with prompt length? The model compares every token with the others, using the KV cache (its saved working memory). See [Chapter 1 · Context windows, the KV cache and why long prompts are slow](#rag-llm-internals/h-5-context-windows-the-kv-cache-and-why-long-prompts-are-slow). To measure TTFT and tune caches in production, see [Chapter 11 · Prompt caching and prefix caching](#rag-multimodal-latency/h-prompt-caching-and-prefix-caching).

#### Step 4: the fine-tuning cost structure (hedged)

Fine-tuning costs are different: most of them come before the first question, and they come back. **Azure often changes which models you can fine-tune, the training methods and the prices, so check the current docs** and [Training and hosting costs](#azure-models/h-training-and-hosting-costs).

| Cost component | What drives it | DocuMind estimate (illustrative) |
|---|---|---|
| Data preparation | Turning PDFs into training examples. For knowledge, someone must write question and answer pairs | Weeks of engineering and legal review for each corpus |
| Training | Training tokens × epochs (full passes over the data) × training rate | 750M tokens × 3 epochs = 2.25 billion training tokens per run |
| Retraining for freshness | Number of runs per year | Weekly runs would mean about 117 billion training tokens a year |
| Hosting | Some deployment types charge just to keep the fine-tuned model running, on top of tokens | Check the current pricing model per deployment type |
| Inference (using the model) | Price per token for the fine-tuned deployment | Similar pattern to the base model; check rates |
| Evaluation per run | Tests on every new model version | Needed for every run |
| Erasure | One retraining run for each group of erasure requests (section 6) | No upper limit |

The biggest cost is not on the price list. **Freshness and erasure force you to retrain again and again.** You must test each run before release. For a fixed behaviour (a format, a tone), you train rarely and pay little. For a changing corpus, you never stop paying.

> **Boundary check:** these tables compare **token bills at one volume and one price list**. They do not include:
>
> - engineering time;
> - the cost of a wrong answer;
> - retries after `429` errors (too many requests);
> - hidden reasoning tokens (usually billed as output; check the current pricing page).
>
> When prices fall, the *ratios* between designs hardly change. So the pattern matters more than the pounds.

**Edge cases and exceptions (cost):**

- **Low volume changes the answer.** At 50 questions a day, sending a whole contract costs about £9 a day at the example rates. That may be less than a search service. For a small internal tool, having no index can cost less *in total*.
- **One changed byte breaks the cache.** For example, a time or user name before the document, or a PDF read again with different spaces. Then every call pays full price.

> **Mini-challenge:** a tenant admin wants "chat with our HR handbook". It is 40,000 tokens, the same for every employee, with about 300 questions a day. RAG, or long context with caching? Which one fact would change your answer?

<details><summary>Answer</summary>

Choose long context with caching. The handbook is small, so prefill is quick. Everyone has the same permissions.

It is reused all day, so an identical start of prompt will mostly hit the cache. Check the quality on a golden set. **Permissions** would change the answer to RAG.

If one section is for managers only, different employees need different text. Then you must filter for each user again.

</details>

### 3. Freshness: how fast can a change reach an answer?

Pankaj's support articles change weekly. A product recall notice must be answerable **the same day**.

**In plain English:** freshness is the delay between "the truth changed" and "the answers changed". Every design has this delay. You must know how long it is. You must also count *every* place where an old answer can stay.

**An everyday example:** a railway station.

- **RAG** is the departure board. Update it, and the next person sees the new platform.
- **Long context** is phoning the signal office for every question. It is always current, but slow and expensive.
- **Fine-tuning** is a guard who learned last month's timetable by heart. Retraining him takes weeks. Under pressure, he may still say the old platform.

The board in the station changes at once. An index updates when the indexer (the job that loads documents) next runs, not at the moment someone types.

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

*RAG is only as fresh as your indexing schedule. A fine-tuned model is only as fresh as your training cycle. Adding a new fact also does not remove the old fact from the weights.*

| | RAG | Long context | Fine-tuning |
|---|---|---|---|
| Time for a change to reach answers | Minutes to hours (indexer schedule or push API) | Immediate: documents are read at query time | Days to weeks (dataset, training, evaluation, deployment) |
| Removing an outdated fact | Delete or supersede the chunk; filter by effective date | Stop including the document | The old fact may persist in the weights even after retraining with the new one |
| Version-aware answers ("what did the policy say in March?") | Yes, with effective-date metadata ([Chapter 5](#rag-chunking)) | Yes, if you choose the right version | Very hard |

#### Worked example: the recall notice, hour by hour

A firmware (device software) setting is withdrawn at 11:00, because it can overheat one device model. The editor uploads a new version of KB-1187 at 11:05. In this **illustrative** setup, the indexer runs every hour on the half hour. Answers are cached for 4 hours.

| Time | An agent asks "should I enable fast-charge mode?" and gets | Why |
|---|---|---|
| 11:10 | The **old** advice | The indexer hasn't run yet |
| 11:35 | The **new** advice, for a fresh question | The 11:30 run picked up the change |
| 11:35 | The **old** advice, if the same question was cached earlier | The answer cache serves it for up to 4 hours |
| 11:35 | The **old** advice, in an open conversation | The earlier chunk is still in the chat history |

The index was fresh by 11:35, but the *system* was not. An old answer can be cached right up to 11:30. So the worst case is the indexing delay **plus** the cache TTL (time to live, how long it is kept). That is about four and a half hours.

DocuMind's fix has three parts:

- urgent articles go in through the **push API** (the app writes to the index directly) at upload;
- every update **deletes** cached answers that cite the article;
- for flagged topics, the system searches again and does not answer from chat history.

> **Boundary check:** RAG is only as fresh as its **slowest copy**: the index, answer cache, chat history or exports. Long context has no delay, but only for the documents you chose to include.

**Edge cases and exceptions:**

- **People often forget deletes.** An indexer removes a withdrawn article only if it can *see* the deletion. It needs a deletion-detection policy, for example a soft-delete flag or blob soft delete (check the current docs). Without one, the article stays searchable. For example, Pankaj's team takes an old article off the help page, and the bot still quotes it weeks later.
- **Start dates in the future.** A policy approved today for 1 January must be indexed now but hidden until then. Filter the query on `effective_from <= today`.

### 4. Citations and provenance

Rekha's rule for contract analysis cannot change. **Every claim must point to a clause and a page** in a specific version of a specific document.

**In plain English:** a citation is a promise that a person can check the answer in seconds. Provenance (document, version, page, passage) is what lets you keep that promise.

**An everyday example:** an expert witness in court. A good one says "Exhibit 14, page 41", and the judge opens it. A fine-tuned model is a witness who says "I'm sure I read it somewhere".

But a lying witness knows they are inventing. A model does not know, so a made-up citation looks just like a real one. So code must do the checking.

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

*RAG keeps a complete chain from claim to chunk to page. Weights have no such chain. A fine-tuned model can give a clause number, but it cannot show where it came from.*

- **RAG** gives you provenance automatically. Every chunk carries the document ID, version, page and section. Code can check that each citation points to a chunk that was really retrieved. Invented citations still happen (Rekha finds one in [Chapter 3](#rag-context-engineering)), but you can **detect** them.
- **Long context** can cite, if you mark each document and page in the prompt and ask for references. It is weaker in practice. Models give wrong page numbers in very long prompts, and "lost in the middle" affects citations too.
- **Fine-tuning** cannot give provenance. Ask a fine-tuned model "where does it say that?" and it gives a believable reference that may not exist. For a legal product, this alone rules it out.

#### Worked example: three citations, three verdicts

Rekha asks, "Can the supplier terminate for convenience in MSA v3?" (end the master services agreement without giving a reason). The draft answer makes three claims. The citation checker runs before anything appears on screen:

| Claim in the draft | Cited id | Was the id retrieved? | Does the chunk support the claim? | Verdict |
|---|---|---|---|---|
| "Yes, on 90 days' written notice" | `c-88213` | Yes | Yes: clause 14.4 says 90 days | Shown, linked to page 41 |
| "No termination fee applies" | `c-88213` | Yes | **No**: 14.4 is silent on fees | Claim removed, flagged "not supported" |
| "Notice must go to the registered office" | `c-90114` | **No**: never retrieved | Can't be checked | Claim removed, logged as a fabricated citation |

Checking that the id was retrieved is cheap and exact. Checking that the chunk *supports* the claim needs a grounding check (is the claim backed by the text?). [Chapter 3 · Grounding and citations you can check](#rag-context-engineering/h-grounding-and-citations-you-can-check) builds both. Only RAG gives you the input to run either one.

> **Boundary check:** a valid citation shows that the source *exists and was read*. It does not show that it was read correctly. Citations let you **find errors in seconds**. They do not stop errors from happening.

**Edge cases and exceptions:**

- **PDF page and printed page.** PDF page 43 is often printed as "page 41", and lawyers quote the printed number. Save both when you load the document ([Chapter 4](#rag-ingestion) shows where page numbers come from).
- **Long context without tags.** Plain text gives the model no page markers, so it guesses. Add unique tags such as `[C-2291 v3 p17]`. A plain `[page 17]` is unclear when 40 contracts all have a page 17.
- **Citing a file the user cannot open** leaks information and also gives a broken link. Citations need the same access check as search ([Chapter 10](#rag-memory-security/h-citations-that-respect-access)).

### 5. Access control: why you can't fine-tune ACLs

Shweta's rule ends the fine-tuning discussion for DocuMind's corpus.

**In plain English:** the model only ever sees text that the person asking may read. Telling the model not to repeat it is not enough. Checking the answer afterwards is not enough. The forbidden text must never reach the model, for that person, on that question.

**An everyday example:** a hotel.

- **Security trimming** (removing what the user may not read) is the key card system. Every door checks your card, every time.
- **Fine-tuning** is a hotel helper who has read every guest's file and was politely asked not to talk about it. A clever enough question still gets an answer.

But the helper at least knows who he is talking to. A model knows only what is in the prompt, and anyone can write anything there.

#### The problem

Access control means **two users who ask the same question may get different answers**, because they may read different documents.

- A finance user in Tenant A can see Tenant A's invoices.
- An engineer in Tenant A cannot see Tenant A's HR folder.
- Nobody in Tenant B can see anything from Tenant A.

A fine-tuned model has **one set of weights for everyone who calls it**. Anything it learned from a restricted HR document can appear in an answer to anyone. You cannot filter weights when a question arrives.

A system prompt (standing instructions to the model) such as "don't reveal HR information to non-HR users" is not a real control. It is only a request to a text generator that does not always obey. Prompt injection (tricking the model with text) exists to break such requests ([LLM02 Sensitive Information Disclosure](#sec-owasp-llm/h-llm02-sensitive-information-disclosure)).

Could you train one model for each set of permissions? Count them.

- If users belong to different mixes of 40 security groups, count the "who can see what" sets. There can be as many as there are users.
- One model per tenant still mixes HR and engineering.
- One model per user is not realistic.
- Every change to a group would need retraining.

#### Long context has the same problem one step earlier

With long context, *something* must decide which documents go into each user's prompt. If it checks permissions for each user, it is a security-trimmed retriever, so you have built the heart of RAG. If it does not check, you have built a data leak with a large window.

#### RAG filters at query time, inside the search engine

With RAG, permissions are applied **as part of the search query**. So restricted chunks are never candidates. Azure AI Search has two ways to do this:

- **Security filters** (the older way): each chunk has a field listing the allowed group IDs. Your app adds an OData `search.in` filter built from the user's groups. It works with any API version.
- **Native document-level access control** (built into the service). It is GA (generally available) in REST API **`2026-10-01`**. It covers ADLS Gen2 ACLs and RBAC (role-based access control), Blob RBAC, SharePoint in Microsoft 365 ACLs and push-ingested ACLs. The app sends its own token in `Authorization`. It also sends the **end user's delegated Entra token** (a token that acts for that user) in **`x-ms-query-source-authorization`**. The service then returns only what that user may see. Purview sensitivity labels are still in preview.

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

*The HR folder never reaches the ranker, the prompt or the model. The only safe place to apply permissions is before search returns anything.*

The docs give two warnings:

- ACLs are **copies taken at indexing time**. ADLS ACLs refresh about once a day, or when you force a resync. So removing access does not take effect at once.
- If the index holds chunks, you must copy the ACL fields onto **every chunk**.

In month 9, DocuMind learns painfully what happens when trimming is done *after* search. [Chapter 10](#rag-memory-security) tells that story. The identity side (groups, app roles, on-behalf-of) is in [Chapter 3 · Entra ID, External ID and authorisation](#sec-entra-authz). The beginner version of this pattern is in [Step 9: access control](#azure-rag-search/h-step-9-access-control-the-leak-you-must-never-ship).

> **Watch out!** "We'll fine-tune one model per tenant" does not solve access control *inside* a tenant. It also multiplies training, hosting, testing and erasure costs by the number of tenants. It is the most expensive way to get half an answer.

#### Worked example: one question, two employees, two answers

Two people at the same customer ask at 14:00: "What's the enhanced redundancy package this year?" (the extra pay for people who lose their jobs).

| | HR business partner | Platform engineer |
|---|---|---|
| Groups in their token | `hr-all`, `staff-all` | `eng-platform`, `staff-all` |
| Candidates before trimming | 50 chunks, including the confidential HR paper on the restructure | The same 50 |
| Candidates after trimming, inside the query | 50: the HR paper plus the public staff handbook | 12: only chunks from the staff handbook |
| Answer | "The enhanced package is N weeks per year of service, capped at … [HR-2026-14, p3]" | "The staff handbook describes the statutory redundancy process [HB-7, p22]. I can't find details of an enhanced package in documents you can access." |

The engineer's answer does not say "there's a confidential paper you can't see". That sentence alone would leak that a job cut is planned. The answer also does not refuse. Both results come from trimming **before** search returns anything.

> **Boundary check:** trimming in the query protects only the **search path**. These need the same check:
>
> - chat history from before a permission change;
> - a shared answer cache;
> - a summary made earlier from restricted documents;
> - a tool that fetches a document by id.
>
> Indexed ACLs are also only as current as the last sync.

**Edge cases and exceptions:**

- **Access removed, old index.** ADLS ACLs refresh about once a day. So someone removed from the HR project at 09:00 may still see HR chunks at 10:00. For people who leave, force a resync, or apply a temporary block list until the index is updated.
- **Shared caches.** A semantic cache (it reuses answers to similar questions) keyed only by question text gives the HR partner's answer to the engineer. Key it by tenant *and* real permissions ([Chapter 11](#rag-multimodal-latency/h-semantic-caching-reusing-answers-carefully)). Prove it with leak tests ([Chapter 10](#rag-memory-security/h-leak-tests-prove-it-continuously)).

> **Mini-challenge:** a developer suggests: "Get the top 5 with the app's own token. Then remove any chunk the user can't read, before calling the model." It passes every feature test. Name two ways it fails in production.

<details><summary>Answer</summary>

**Restricted users get few or no results.** If all 5 top chunks are restricted, the engineer gets nothing. Yet allowed chunks ranked 6 to 50 would have answered. Trimming inside the query returns the best *allowed* chunks instead.

**A bug exposes data.** Any code path that forgets the later filter sends restricted text to the model. Examples are a new endpoint, a fallback or the chat history. This is the month-9 incident in Chapter 10.

</details>

### 6. GDPR right to erasure vs model weights

DocuMind is based in the UK and has EU and UK customers, so UK GDPR and EU GDPR apply. **Article 17** lets people ask for their personal data to be erased, in many cases. The controller (the company that decides how the data is used) generally must reply within **one month**.

Contracts, HR policies and support tickets contain personal data: names, signatures, email addresses, sometimes health or salary details.

This is not legal advice. Shweta and DocuMind's lawyers own the legal analysis.

"Somebody wants their data gone," says Shweta. "**Can we really remove it, and can we prove it?**" That is the engineering question.

**In plain English:** if data is stored in a place you can point at, you can delete it and prove it. If data is mixed into something you cannot take apart, you must rebuild that thing without it.

**An everyday example:** an index is a **kitchen cupboard**. If a box of eggs is bad, you throw it away. A fine-tuned model is a **cake**.

Once the eggs are baked in, the only honest fix is a new cake.

"And if only one egg was bad?" asks Nikhil.

"Then you still bake again," says Shweta.

A model is even harder to check than a cake. Every slice of cake contains egg, but a model does not remember every example equally.

Most text leaves nothing you can get back. Some rare text comes out word for word, and you cannot easily prove which.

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

*Designs based on an index or a prompt keep personal data where you can delete it. Weights are the one place where deleting means retraining.*

- **RAG:** delete or black out the data in the source document. Delete its chunks from the index (by document ID) and index again. The result is predictable, fast and easy to audit.
- **Long context:** nothing is stored in the model. Delete the source and stop including it.
- **Fine-tuning:** the model can remember and repeat training text, especially rare text such as names next to salary figures. Making a trained model "unlearn" data is still research, not normal engineering practice. The safe way is to **retrain with the data removed**, test, redeploy and retire the old model version. European regulators have also said this: whether a model trained on personal data counts as anonymous must be decided case by case. See for example the EDPB's (European Data Protection Board's) opinion on AI models in December 2024; check the current guidance.

Every option also leaves copies in other places, and teams forget them:

- **Stored responses.** The Responses API stores responses for **30 days by default**. Use `store: false` when you do not need the server to keep them. Or delete stored responses as part of erasure.
- **Prompt caches.** Cached text expires, so it cleans itself. The time is 30 minutes or 12 hours on GPT-5.6+ breakpoints, with shorter idle times on older models. But it is still a place where data lives for a short time.
- **Semantic and answer caches** (for example in Azure Managed Redis or API Management): design the keys so you can delete by tenant and document.
- **Logs and evaluation sets.** Do not log prompt text by default. Keep real personal data out of golden sets where you can. For example, somebody copies a real support ticket into the test questions, and the customer's name stays there for years.

#### Worked example: one erasure request, end to end

A former employee of one of DocuMind's customers asks for erasure. The customer, as controller, asks DocuMind to do it. The counts are **illustrative**:

| Step | RAG backbone | If a fine-tune had been trained on the corpus |
|---|---|---|
| 1. Find | Search the tenant's index and sources for the name, email and employee number: 37 documents, 112 chunks | Same search over the sources, plus: which training runs included any of the 37 documents? |
| 2. Remove | Redact or delete the 37 sources; delete the 112 chunks by `doc_id`; reindex the redacted versions | Remove the 37 documents from the training set |
| 3. Side-channels | Purge answer-cache entries citing those documents; delete stored responses; check logs | The same |
| 4. The model | Nothing to do: the model never stored them | Retrain from the cleaned set, rerun the golden set, redeploy, retire the old version |
| 5. Prove | A log of deleted ids, plus a query showing zero hits for the person's identifiers | Training-run lineage showing the new model's data excluded them; the old model's retirement record |
| Elapsed | Hours | Days to weeks, per batch of requests |

"Hours, and with proof," says Shweta. "I have a month. I like the first column." The fine-tune column finishes only after a retraining run, and every request must wait for it.

> **Boundary check:** deleting from the index is not the whole job. Copies also live in sources, backups, logs, caches, evaluation sets and uploaded fine-tuning files. Article 17 also has exceptions, for example for legal claims or a legal duty. Lawyers decide whether one applies, not the software.

**Edge cases and exceptions:**

- **Embeddings are made from personal data.** Research shows that text can sometimes be partly rebuilt from embeddings. So delete vectors with their chunks. Do not keep "anonymous" vectors.
- **One person, many identifiers.** A name, an email address and an employee number may all mean the same person. Search for all of them, and have a person confirm the match.

> 🔗 **Deep dive:** the same problem in an event-streaming system is in [GDPR in an append-only world](#messaging-kafka/h-gdpr-in-an-append-only-world). It uses crypto-shredding (delete the key so the data cannot be read). Wider risks with training data are in [LLM04 Data and Model Poisoning](#sec-owasp-llm/h-llm04-data-and-model-poisoning).

### 7. Hallucination profiles: how each option fails

All three options can hallucinate. They fail in **different ways that you can recognise**. These differences decide which failures you can detect and limit.

**In plain English:** no design makes a model always right. A design decides what a wrong answer looks like. It also decides whether anything can notice it before a customer does.

**An everyday example:** three witnesses you cannot fully trust.

- The **RAG** witness took the wrong folder. The answer is wrong, but you can see which folder.
- The **long-context** witness was given the whole cabinet and missed the right page.
- The **fine-tuned** witness answers from memory, and mixes a dozen cases into one that never happened.

People who remember badly often say that they are unsure. Models rarely do, so you must build detection.

| | RAG | Long context | Fine-tuning |
|---|---|---|---|
| Typical failure | Search misses the right chunk. The model answers from a nearly-right chunk or from its own earlier knowledge | The right passage is there but not used (lost in the middle), or mixed up with a similar one | Confident, smooth, believable facts that mix many documents |
| Example at DocuMind | Answers with the 2024 policy because the 2026 version was not retrieved | Quotes clause 12.3 of the wrong contract in a 40-contract prompt | Invents "clause 14.6: 60 days' notice", which is in no contract |
| Detectable? | Yes: low search scores, citations that do not support the claim | Partly: citations help, but positions are not exact | Rarely: there are no sources to check against |
| Can the system say it does not know? | Yes: "not found" when nothing useful is retrieved ([Chapter 8](#rag-agentic-graphrag)) | Partly | Badly: the model always "knows" something |
| Main fix | Better search: hybrid (keywords plus meaning), reranking, metadata, evaluation | Fewer documents; better order; caching for one document | Do not use it for facts |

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

*Fine-tuning's failures are in the top left: serious and hard to detect. RAG's failures are on the right, where search scores and citation checks can catch them.*

> **Boundary check:** "detectable" means the **signals exist**. It does not mean someone is watching. RAG's failures are only on the right of the chart if you watch them. Log search scores, check citations in code, and alert when "not found" answers increase.

**Edge cases and exceptions:**

- **The model ignores good text** and answers from earlier knowledge. This happens when a document differs from the usual meaning, such as an unusual definition of "business day". A grounding check finds it. An id check alone may not.
- **Almost identical documents confuse every design.** Examples are two versions of one policy, or 40 contracts from one template. You need metadata filters (version, start date, contract id), not a smarter prompt.
- **A fine-tune can harm RAG.** You might train on answers that contain facts missing from their context. Then the model learns to answer *beyond* its sources, and says "not found" less often.

### 8. The decision tree

**In plain English:** the tree turns the earlier sections into yes-or-no questions. The questions that remove options fastest come first. So vetoes (does it fit? same permissions?) come before improvements (reused? fast enough?).

**An everyday example:** a nurse at a hospital emergency desk asks "is the patient breathing?" before "how bad is the pain?". One answer makes the other question unimportant. The nurse checks a patient once. A feature should be checked again when a document grows, permissions change or prices change.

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

*Use the tree for each feature, not once for the whole company. DocuMind chooses RAG for search and support, and long context with caching for single-contract sessions. It adds a small fine-tune only if prompting cannot keep the extraction format.*

Here is the tree applied to DocuMind's features:

| Feature | Path through the tree | Result |
|---|---|---|
| Knowledge search across all documents | Facts; does not fit | **RAG** |
| Support bot over support articles | Facts; does not fit; changes weekly | **RAG** |
| "Ask this contract" session on one 300-page MSA (master services agreement) | Facts; fits (about 150,000 tokens); permissions checked once when the user opens it; many questions | **Long context with caching** |
| Pulling contract clauses into DocuMind's schema | Behaviour; prompting plus strict structured outputs (fixed data shape) passes on the golden set | **Prompting** for now; fine-tune is the backup |
| Support reply tone in six languages | Behaviour; prompting is uneven in two languages | Possible **small fine-tune**, tested first |

> **Boundary check:** the tree shows which options are *allowed and affordable*, not which is *good enough*. The golden set in section 10 decides that. Some features fit two branches. A 700-page agreement is chosen by the user but does not fit easily. So it becomes RAG **limited to that one document**.

**Edge cases and exceptions:**

- **"Fits comfortably" is about delay, not only window size.** 600,000 tokens is under the limit. But without a cache, it breaks a 2-second TTFT. So DocuMind's upper limit is 300,000 tokens.
- **Comparing two documents** ("how does v3 differ from v2?") doubles the tokens and needs a permission check on *both*. It is often better to fetch the matching clauses from each.

> **Mini-challenge:** the tenant's board pack (papers for the directors' meeting) for next week is 12 documents, about 80,000 tokens. All 8 board members may read all of it. They will ask about 40 questions over the week. Walk the tree. What do you build?

<details><summary>Answer</summary>

Facts → fits → same permissions → many questions on the same documents → **long context with prompt caching**. Put the documents first, in a fixed order, with document and page tags.

Two warnings:

- Questions spread over a week will often miss a 30-minute cache. So count questions per session before you pay for cache writes.
- Changing one document changes the start of the prompt.

You do not need an index.

</details>

### 9. Hybrid approaches that actually ship

**In plain English:** real products give each option the small job it does best. They keep the limits clear, so one option's weakness does not spread into another's job.

**An everyday example:** a newspaper.

- Reporters find the facts and their sources (RAG).
- Editors make every story follow the same writing style (a small fine-tune).
- For one leaked 300-page report, a journalist reads it from start to end (long context with caching).

But a reporter would notice if an editor added a fact. A fine-tune that learned to add facts does it silently. That is why the rules below are strict.

#### Hybrid 1: RAG for facts, a small fine-tune for format or tone

The knowledge stays in the index. The fine-tune only teaches **how** to answer. The training data is a few hundred to a few thousand **examples of the behaviour**, not the corpus.

Each example has the retrieved text as input and the ideal answer as output. So the model learns to *use* context in DocuMind's style, not to memorise facts.

Rules that keep this mixed design safe:

- Train on invented or blacked-out examples. Then the weights hold no customer personal data, and erasure never affects the model.
- Do not put facts in the target answers if they are not in the example's context. Otherwise you teach the model to answer beyond its sources. For example, the ideal reply promises an answer "by Friday", and no source in the example says so.
- Give the fine-tune version numbers, like code. Run the RAG golden set again on every new version.

#### Hybrid 2: long context plus caching for a single big document

Divya's users open one large agreement and ask dozens of questions. Fetching small chunks is the wrong tool here. Questions cover the whole document ("which obligations survive termination?"), and links between sections matter. So put the **whole document** first in the prompt, exactly the same every turn, and the question last.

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

*The first question pays to write the cache. Every later question in the session reads it at a small part of the input price, and the first word comes much faster. The breakpoint (where the cached part ends) fields show the shape only. They apply to GPT-5.6 and later.*

On models before GPT-5.6, caching is automatic (for an identical start of 1,024+ tokens). You can pass `prompt_cache_key` as a hint for routing. On GPT-5.6 and later, you can mark a breakpoint after the document and choose a `30m` or `12h` TTL (Responses and Decisions APIs).

Measure `cached_tokens` and `cache_write_tokens` for each session. If most sessions have one question, caching costs more than it saves.

#### Worked example: Divya's Tuesday afternoon

Divya watches a test user work through a 150,000-token master services agreement. The session log (illustrative):

| Time | Question | Prompt shape | `cached_tokens` | Felt like |
|---|---|---|---|---|
| 14:02 | "Summarise the termination rights." | Instructions, document, question | 0 (cache write) | A noticeable wait before the first word |
| 14:05 | "Which of those survive termination?" | Same prefix, new question | about 150,000 | Near-instant first word |
| 14:09 | "Does Schedule 3 change any of that?" | Same prefix | about 150,000 | Near-instant |
| 14:51 | "What's the liability cap?" | Same prefix | 0: the 30-minute TTL expired during a meeting | A wait again, and a new cache write |

The user asked four questions, with two cache writes and two hits. The fix is a product choice as much as a platform one. Use a `12h` TTL when the user pins a contract for the day, and `30m` for quick opens.

> **Boundary check:** Hybrid 1 is safe only while the training data has no facts beyond its context and no personal data. Hybrid 2 is safe only while the permission checked at session start is still true. Neither helps with questions across thousands of documents ([Chapter 8](#rag-agentic-graphrag)).

**Edge cases and exceptions:**

- **The document changes during the session.** Keep the session on the version it opened, and say so on screen. Or reload and accept a new cache write. Mixing versions without telling the user is the one wrong answer.
- **Too big for the limit.** A 400-page agreement with attachments falls back to RAG **filtered to that `doc_id`**, not RAG over all the tenant's documents.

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

*RAG is the main path. The single-document path and the optional fine-tuned deployment are small additions with narrow jobs. Every arrow signs in with Entra ID, not keys.*

### 10. Evaluation: decide with a golden set, not a debate

You cannot answer Sunita's question by arguing. Before Friday, you and Anjali build a small **golden set** and test each option with it. The full method (an LLM as judge, checks in the release pipeline, live monitoring) is in the [LLMOps and AI Evaluation track](#llmops-story).

For a design decision, a small, honest set is enough.

**In plain English:** a golden set is a fixed exam. People who know the answers write it. Every design takes it under the same conditions. It turns "I think RAG is better" into a number.

**An everyday example:** a driving test. Everyone gets the same route and checklist, including some traps. The 20 questions with no answer are the hidden traps.

A design that answers them with confidence has failed. But a driving test can stay as it is. A golden set must grow every time production finds a new failure. Otherwise it only tests last year's problems.

**The golden set** has 150 questions, written with Rekha, Pankaj and Divya:

- 50 contract questions (including 15 that need two clauses);
- 50 support questions (including 10 about articles changed in the last week);
- 30 policy questions with version dates;
- 20 questions whose answer **is not** in the corpus.

Each has the expected answer and the IDs of the chunks that contain it.

**The metrics** (measures):

- **Recall@k**: the share of questions where at least one correct chunk is in the top *k* results. It shows whether search found the evidence.
- **MRR (mean reciprocal rank)**: find the rank of the first correct chunk, take 1 divided by it (0 if none), then average. It rewards putting the evidence near the top.
- **Answer correctness**: the expert for that area marks it against the expected answer.
- **Citation precision**: the share of citations that really support the claim.
- **Correct abstention** (saying "I don't know" correctly): on the 20 questions with no answer, did the system say "not found"?
- **Cost and p95 TTFT** per question.

A worked MRR example. In four questions, the first correct chunk is at rank 1, rank 3, not found, and rank 2.

- MRR = (1/1 + 1/3 + 0 + 1/2) ÷ 4
- = (1 + 0.333 + 0 + 0.5) ÷ 4
- ≈ **0.458**
- Recall@3 = 3 of 4 = **0.75**, so search found the evidence in three questions out of four.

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

*The decision is a loop. The same golden set then becomes the test that protects every later change in this track.*

The Friday results, **illustrative**:

| Metric | RAG (top 5, hybrid plus ranker) | Long context (10 whole documents chosen by a document-level search) | Fine-tune pilot (2,000 synthetic Q&A pairs from 500 documents) |
|---|---|---|---|
| Answer correctness | 84% | 71% | 38% |
| Citation precision | 93% | 78% | not applicable |
| Correct abstention on 20 unanswerable | 17 of 20 | 12 of 20 | 3 of 20 |
| Questions on articles changed last week | 10 of 10 | 10 of 10 | 1 of 10 |
| Illustrative cost per question | about £0.01 | about £0.50 | about £0.01, plus training |
| p95 TTFT | under 1.5 s | about 20 s | under 1 s |

Two things are clear. The fine-tune trial is fast and cheap per question, and usually wrong, with confidence. Long context finds the right **documents** but still does worse than chunk-level RAG on correctness and abstention.

This is because the model must find the passage inside 10 whole documents. Sunita reads the table and says, "So the plumbing is the product." (The extra parts are what give the value.) That sentence goes on the wall.

#### How sure can you be with 150 questions?

"84% against 71%. RAG wins," says Nikhil.

"Or it was lucky," says Anjali. "Let me check that before we tell Sunita."

- The standard error (the usual size of random noise) of the difference is about √(0.84 × 0.16 ÷ 150 + 0.71 × 0.29 ÷ 150) ≈ 0.048.
- The 13-point gap is about **2.7 standard errors**. So it is very unlikely to be chance.
- The abstention row is less certain. With 20 questions, each one is worth 5 points. So 17 against 12 is a hint, not proof.

The honest Friday summary: "RAG wins on correctness with confidence. Double the set of unanswerable questions before we quote abstention to a customer."

> **Boundary check:** a golden set measures only its own questions. Experts use the words from the documents, so search looks better than it will for real users. Mark answers without knowing which design gave them, because knowing changes the mark.

**Edge cases and exceptions:**

- **Leakage into the fine-tune.** If its invented training pairs came from the same passages as the golden questions, its score is too high. Keep whole documents out of training, not only questions.
- **Evidence chosen by the retriever.** If you picked the expected chunk ids by accepting what search returned, the set only tests search against itself. Area experts must pick the evidence.

> **Mini-challenge:** after a reranker change, the four example questions find their first correct chunk at ranks 2, 2, not found and 1. Calculate MRR and recall@1. Did the change help?

<details><summary>Answer</summary>

MRR = (1/2 + 1/2 + 0 + 1) ÷ 4 = **0.5**, up from 0.458. Recall@1 = **0.25**, and recall@3 is still 0.75. The evidence moved a little higher, but nothing new was found. With only four questions, this may be random noise. Run all 150 and check which questions changed rank.

</details>

## Boundaries, trade-offs and anti-patterns

No option is good or bad alone. It's good or bad for a task.

### When to use it

"So which one is the winner?" asks Sunita.

"For what?" asks Vikram. "For company search, for one long contract, or for the tone of a reply? You'll get three answers."

**Use RAG when:**

- the corpus is bigger than a comfortable prompt (more than a few hundred thousand tokens, and much less for fast chat);
- documents change, and answers must show changes within hours;
- answers need citations that a person can check;
- different users may see different documents;
- personal data may need to be erased on request;
- the system must be able to say "not found".

**Use long context when:**

- the user has already chosen the document, or the task uses a small, known set. For example, an analyst opens one agreement and asks only about that one;
- questions cover the whole document (obligations that survive termination, all links to Schedule 3);
- the same document gets many questions in one session, so prompt caching saves money;
- the job runs offline or in a batch, where TTFT does not matter.

**Use fine-tuning when:**

- instructions, examples and structured outputs cannot reliably produce a **behaviour** (format, tone, special words, a narrow task), measured on a golden set. For example, you ask for numbered steps every time, and some replies still come without them;
- you need a smaller, cheaper model to copy a larger model on a narrow task (distillation; see [Part 9: Distillation](#azure-models/h-part-9-distillation-the-apprentice-learns-from-the-master));
- the training data can be free of personal data and tenant data.

### When NOT to use it

- **Do not fine-tune to add a changing, permission-controlled or personal corpus.** It fails on freshness, citations, access control and erasure together.
- **Do not use long context instead of search** across a large corpus. The corpus does not fit. When you choose what goes in, you are searching anyway, just with bigger pieces.
- **Do not build RAG for one small fixed document** that every user may read. Put it in the prompt and cache it.
- **Do not decide from a model company's test scores or newsletter.** Their context lengths and ranking scores are not your task. Run your golden set.
- **Do not treat "RAG" as only one design.** Simple RAG (Nikhil's first version) loses to long context on some questions. The fair comparison is *good* RAG (hybrid search, reranking, metadata, chunking that keeps clauses whole) against the other options. [Chapters 4](#rag-ingestion) to [8](#rag-agentic-graphrag) build that.

> **Mini-challenge:** find the bad pattern in each idea. (1) "Send each tenant's 30 newest documents with every question. It's simpler than search." (2) "Fine-tune on last year's support tickets so the bot knows the common fixes." (3) "We have a 12-page starter guide, the same for every customer. Build a loading pipeline and an index for it."

<details><summary>Answer</summary>

**(1)** This is long context used instead of search. "Newest" is a search rule, just a poor one, and it ignores permissions.

**(2)** This puts changing, personal data into the weights. Tickets contain names and emails (erasure problem), and fixes change (freshness problem). Nothing can be cited. If you want the style, train on blacked-out example replies. Keep the fixes in indexed articles.

**(3)** This is the opposite mistake: RAG for one small fixed document that everyone may read. Put it in the prompt and cache it.

</details>

### Hard boundaries and failure modes

"Fine-tuning has four rows of its own," says Shweta. "And two of them would land on my desk." Which two? Look for the shared weights, and for the weights that can't forget.

| Boundary | Applies to | What fails | Mitigation |
|---|---|---|---|
| Input window of about 922,000 tokens (GPT-6.x); total window about 1,050,000 | Long context | The corpus does not fit. Huge prompts fail or return incomplete | Search first; send a whole document only for single documents |
| Prefill time grows with prompt length | Long context | Waiting many seconds for the first word ruins chat | Caching for documents used again; RAG for chat |
| A cache hit needs an identical start of prompt within the TTL | Long context with caching | A miss makes the call full price. GPT-5.6+ cache writes add cost | Keep a fixed layout with the document first; measure hit rate per session |
| Search recall (finding the right chunk) | RAG | The right chunk is not found. The answer is wrong or "not found" | Hybrid search, reranking, chunking, metadata, evaluation |
| Old index and old ACL copies | RAG | Recent changes and removed access do not show at once | Push urgent changes; force resync; use start dates |
| Every caller shares the weights | Fine-tuning | No filtering per user or tenant; data leaks between tenants | Never put permission-controlled data in training sets |
| Weights cannot forget on request | Fine-tuning | Erasure needs retraining; old facts stay | Train only on behaviour examples with no personal data |
| Retraining takes time | Fine-tuning | Days to weeks to show a change | Keep facts in RAG |
| Which models can be fine-tuned | Fine-tuning | The model you want may not support fine-tuning, or only some methods | Check current docs; plan for the base model to change |
| Model retirements | All | A fine-tuned model lives only as long as its base model | Follow the retirement dates; budget to re-tune and test again |

> **Watch out!** It is easy to miss the last row. A fine-tune is built on one version of a base model. When that model retires, you must rebuild the fine-tune on a new base, test it again and redeploy. GPT-4o and GPT-4.1 versions retire in 2027, and the o-series already has. RAG prompts usually move to a new model with a test run and small prompt changes.

## Architecture decision matrix

Sunita needs a short answer for the insurer. These three tables are the short answer.

### The five constraints, side by side

"Look for a column without a single No," says Vikram.

"There are two," says Sunita. "And both begin with RAG."

| Criterion | RAG | Long context | Long context with caching | Fine-tuning (for knowledge) | RAG plus small fine-tune (for behaviour) |
|---|---|---|---|---|---|
| Fits a 750M-token corpus | Yes | No | No | Yes, badly | Yes |
| Illustrative cost per question | Low | High to very high | Medium on hits | Low per call, high per training run | Low |
| p95 TTFT for chat | Low | High | Medium | Low | Low |
| Freshness | Minutes to hours | At once | At once | Days to weeks | Minutes to hours |
| Citations | Strong, can be checked | Medium | Medium | None | Strong |
| Per-user access control | Yes, in the query | Only with a retriever | Only with a retriever | No | Yes |
| GDPR erasure | Delete and reindex | Delete source | Delete source; cache expires | Retrain | Delete and reindex; fine-tune holds no personal data |
| Can say "not found" | Yes | Partly | Partly | Badly | Yes |
| How hard to run | Loading, index, ranker | Easy | Easy to medium | Training pipeline, versions, re-tuning | Both |

### Which option for which DocuMind feature

| Feature | Primary | Secondary | Why |
|---|---|---|---|
| Company knowledge search | RAG | — | Size, permissions, citations |
| Support bot | RAG | Small fine-tune for tone, if testing shows a need | Weekly changes; old answers can be unsafe |
| Single-contract analysis session | Long context with caching | RAG over the same contract for very long documents | Questions about the whole document; many turns |
| Pulling clauses into a schema | Prompting with structured outputs | Small fine-tune on extraction examples | This is behaviour, not knowledge |
| "Top 5 themes across 10,000 contracts" | Neither plain RAG nor long context | GraphRAG or map-reduce summarising (summarise parts, then combine) ([Chapter 8](#rag-agentic-graphrag)) | Questions about everything need combining, not looking up |

Read the two tables together. If an option has "No" for something the feature needs, remove it, even if its other cells look good. Then choose among the rest by cost and delay.

### Who owns which risk

"If a risk belongs to all of us, nobody looks at it," says Manoj. So each one gets a name, and a signal that this person watches.

| Risk | Owner | Signal |
|---|---|---|
| Wrong or invented clause | Rekha | Citation precision; results of legal review |
| Old support answer | Pankaj | Golden set questions about recently changed articles |
| Leak between users or tenants | Shweta | Permission-trimming tests; access logs |
| Cannot prove erasure | Shweta | Erasure procedure records; no personal data in training sets |
| Cost and TTFT | Manoj | Cost per question; `cached_tokens`; p95 TTFT |
| Search quality | Anjali | Recall@k and MRR on the golden set |

## Python, C# and Azure implementation

Now the decision becomes code: choose a path, check the permission, measure the result.

The code uses the v1 API with the plain `OpenAI` client, managed identity (Azure signs in the app, with no password). It uses general deployment names (`chat-primary` means a GPT-6.x or GPT-5.6 deployment). The SDK method names, request fields and headers are **shape only — check the current docs**.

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

Put the example prices in settings and label them. Replace them with your real list or agreed prices before anyone quotes the output.

> **Boundary check:** this model prices one question alone. It does not include fixed costs, reasoning tokens, retries or cache misses. Give it a week of real `usage` logs instead of one typical question. Then it is a forecast, not a rough guess.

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

The permission check for the single-document path happens **once, when the session opens**. It uses the same source of truth as the index. Long context never means "skip access control".

> **Mini-challenge:** an analyst opens a 420,000-token agreement in a contract session. Follow `choose()`. What does it return? What must the caller do that the function does not force?

<details><summary>Answer</summary>

The permission check passes. 420,000 is bigger than `MAX_SINGLE_DOC_TOKENS`, so `choose()` returns `Strategy.RAG`. The caller must limit that search to the one `doc_id` (plus the usual trimming). Otherwise the "this contract" session silently mixes in clauses from other contracts.

A safer design returns the limit with the strategy, for example a `RAG_SINGLE_DOC` value, so no caller can forget. Also count `doc_tokens` with the target model's tokenizer (the tool that splits text into tokens), on the tagged text. A document near the limit can fall on either side of it.

</details>

### 3. Security-trimmed retrieval in Azure AI Search

**Python** (`azure-search-documents`). Sending the user's token in `x-ms-query-source-authorization` needs your SDK version to support REST API `2026-10-01`. So the header code below is shape only. Look for the place where the user's token joins the query. The search engine does the filtering, not your code after it:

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

`user_search_token` is the end user's own delegated token for Azure AI Search. You get it with an on-behalf-of exchange (swap the user's token for a new one) from the token the user sent to DocuMind's API. Never use the app's own token instead, because the app can read everything.

**C# (.NET 10)**. It calls the REST API directly, so you can see the header and API version:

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

Log `cached` and `cache_write` for every turn. A healthy session shows one large write on the first question and large reads after that.

### 5. A behaviour-only fine-tuning example

Testing may show that prompting cannot keep the support tone in two languages. Then the training file holds **examples of the behaviour, each with its context**. They are invented or blacked-out, never the raw corpus.

Here is one line of chat-format JSONL (one JSON record per line). It is shape only; check the current format for your fine-tuning method:

```json
{"messages": [
  {"role": "system", "content": "Reply as DocuMind support: warm, brief, numbered steps, cite the article ID."},
  {"role": "user", "content": "Sources:\n[KB-0042] To reset the sync agent, stop the service, delete the cache folder, restart.\n\nQuestion: My sync is stuck, what do I do?"},
  {"role": "assistant", "content": "Sorry about that. Try this:\n1. Stop the sync agent service.\n2. Delete its cache folder.\n3. Start the service again.\nSource: KB-0042"}
]}
```

Every fact in the target answer is in the example's sources. So the model learns to answer **from the context**, in DocuMind's style.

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

For the long-context option, "retrieved" means the list of documents chosen for the prompt, scored by document. For the fine-tune, search measures do not apply, and that is a finding too. The area experts score answer correctness, citation precision and abstention for each question.

### Production checklist

Behind each point stands a person who will ask for it. Shweta asks for the third and the seventh, Manoj for the fifth.

- [ ] The decision is written down for each feature, with the path through the decision tree and the golden-set results.
- [ ] Facts that change, need citations, have permissions or contain personal data are in the index, not in weights.
- [ ] Permissions are applied inside the search query (security filters or native ACLs with `x-ms-query-source-authorization`). Never after search, and never by prompt.
- [ ] Long-context mode works only on documents the user has opened and may read, with a token limit well below the input limit.
- [ ] Long-context prompts put the document first and the question last. `cached_tokens` and `cache_write_tokens` are watched for each session.
- [ ] Any fine-tune is trained on behaviour examples with no customer personal data. It has versions, and is tested again at every base-model change.
- [ ] The erasure procedure covers sources, index chunks, stored responses (`store: false` by default), caches, logs and evaluation sets.
- [ ] Cost models read prices from settings and label example numbers.
- [ ] The golden set includes recently changed, two-clause and unanswerable questions. It runs on every important change.

## War stories

One story for each option. All three teams had a good reason for their choice.

> [!WARNING]
> A fine-tuned model has no access control for each user. What it learned may reach anyone who can use it.

> **War story:** *The fine-tune that knew everyone's salary.* A company fine-tuned an internal assistant on its HR handbook and a folder of "anonymised" case notes. They wanted the right tone. Weeks later, an employee asked a general question about pay levels. The answer quoted a named colleague's salary, from a case note that the black-out script had missed. There was no filter to apply and no index to delete from. The only fix was to remove the model and retrain from a cleaned data set. **Lesson:** anything in a training set can come out of the model, to anyone. Taking it back means retraining.

> **War story:** *The million-token bill.* A team building a policy assistant did not use search. They sent the whole 600,000-token policy library with every question, saying "the model is smart enough". The trial lasted two weeks with a few hundred users. The token bill went over the planned monthly budget, and TTFT averaged over 20 seconds. Answers about rarely used policies were worse than the old keyword search. Caching helped very little, because the library changed every day and broke the cache. **Lesson:** you pay and wait for long context for every token, every time. Cache it only when the start of the prompt stays the same and is used again.

> **War story:** *RAG that leaked anyway.* A team chose RAG for access control. Then they checked permissions in app code **after** fetching the top 10 chunks. When all 10 were restricted, the code fell back to "answer without context". The model then repeated the main idea, led by the question. It took it from a chunk that was included in an earlier turn's history. **Lesson:** RAG makes access control possible, but does not do it for you. Filter inside the query, and treat chat history as data that also needs trimming ([Chapter 10](#rag-memory-security)).

## Interview corner

These questions sound simple but need a careful answer. Give a number or a rule for each point.

There are more questions on this topic in the [Tier 1](#rag-interview-tier1) and [Tier 3](#rag-interview-tier3) interview banks.

**Q1. The CEO asks: "Why don't we just fine-tune on all 50,000 PDFs?" What do you say?**

Fine-tuning is a strong tool for behaviour (format, tone, narrow tasks). It is a weak tool for knowledge, and you cannot check it. On 50,000 PDFs it fails four limits at once:

- freshness: every change needs a training run;
- citations: weights cannot say where a fact came from;
- access control: one set of weights serves every user, so restricted text can leak to anyone;
- GDPR erasure: removing a person's data means retraining.

It also tends to give smooth, believable facts that mix many similar contracts. I would keep facts in a RAG index. I would use a small fine-tune only for behaviour that prompting cannot do, proven on a golden set.

**Q2. Models now have 1M-token windows. Isn't RAG obsolete?**

Not for large or permission-controlled document sets. 750 million tokens is about 814 full windows, so the corpus does not fit. Choosing what goes into the window for each question is search anyway. Even when it fits, cost and time to first word grow with every token, on every call.

Models also do not read all parts of a long prompt equally well. Long context is very good for one document that the user chose, especially with prompt caching. The two work together: RAG to find, long context to read deeply.

**Q3. How does prompt caching change the RAG vs long-context comparison?**

It lowers the cost and TTFT of a long start of prompt that repeats. So 30 questions about a 90,000-token contract become affordable: one cache write, then cheap reads. It does nothing when each question has a different prompt, which is the search case.

It needs at least 1,024 identical tokens at the start, the document first, and reuse within the TTL. On GPT-5.6 and later, cache writes can be billed, so caching something used once costs more. Measure `cached_tokens` and `cache_write_tokens`.

**Q4. Why can't you enforce access control with a fine-tuned model or a system prompt?**

Every caller shares the weights, and you cannot filter what a model learned at question time. A system prompt is only an instruction to a text generator, and prompt injection can override it. Access control must happen before data reaches the model.

In RAG, this is a filter inside the search query. Examples are native document-level ACLs in Azure AI Search with the user's token in `x-ms-query-source-authorization`, or security filters on group IDs.

**Q5. How would you decide between the options with evidence?**

With the area experts, build a golden set of 100–200 real questions. Include multi-part, recently changed and unanswerable ones. Give each the expected answer and the IDs of the evidence. Run each option. Score:

- recall@k and MRR for search;
- answer correctness, citation precision and correct abstention;
- cost per question and p95 TTFT.

Decide for each feature against an agreed target. Then keep the set as the regression suite (tests that catch things that got worse).

## Check your understanding

**1. Recall.** Name the four constraints that fine-tuning on DocuMind's corpus fails at once.

<details><summary>Answer</summary>

There are four. They are freshness (every change needs a training run), citations (weights have no provenance) and access control (one set of weights serves every caller). The fourth is GDPR erasure (removing a person's data means retraining).

</details>

**2. What happens if…** a contract session puts the user's name and the time in the instructions *before* the document?

<details><summary>Answer</summary>

Every prompt starts differently, so the cache never hits. You pay full input price and full prefill on every question, plus any cache-write charges. Put text that changes per user or per request after the document.

</details>

**3. Which would you choose?** A bot works over 3,000 policies, and HR policies are only for HR staff. Long context with a 1M-token window, or RAG?

<details><summary>Answer</summary>

RAG, with trimming inside the search query. The corpus probably does not fit, and different users need different text anyway. Whatever picks the documents for each user's long prompt would be a security-trimmed retriever.

</details>

**4. What happens if…** a support article is withdrawn and the indexer has no deletion-detection policy?

<details><summary>Answer</summary>

Its chunks stay searchable, and the bot keeps citing the withdrawn article. Set up deletion detection, or delete chunks by `doc_id` through the push API. Also delete cached answers that cite it.

</details>

**5. Recall.** On the illustrative prices, when does a cache breakpoint on a 90,000-token contract start to pay?

<details><summary>Answer</summary>

From the **second** question in a session, if it arrives before the cache expires. A session with one question costs more than with no caching.

</details>

**6. Which would you choose?** Prompting with structured outputs already passes for clause extraction. Do you fine-tune anyway, "to be safer"?

<details><summary>Answer</summary>

No. A fine-tune adds a training pipeline, versions and a rebuild every time the base model retires. Keep it as a backup, and keep running the golden set.

</details>

## Key takeaways

1. **Keep knowledge and behaviour separate.** Facts belong in an index or the prompt. Fine-tuning is for format, tone and narrow task habits.
2. **Do the maths first.** 750 million tokens is about 814 GPT-6.x windows. "Put everything in the prompt" is not just expensive; it is impossible.
3. **RAG wins on cost, TTFT, freshness, citations, permissions and erasure** for a large, changing corpus with many tenants.
4. **Long context with caching wins for one big document** that gets many questions in a session.
5. **You cannot fine-tune ACLs, and you cannot remove a person's data** without retraining.
6. **Each option fails in its own way.** You can detect RAG's failures. Fine-tuning's failures sound smooth and stay hidden.
7. **Decide for each feature with a golden set**, and keep it as your regression suite.

Next: in [Chapter 3](#rag-context-engineering), an invented citation reaches a client review. Then the RAG prompt gets careful engineering.

## Next steps

- [Chapter 3 · Production prompt and context engineering](#rag-context-engineering)
- [Chapter 4 · Data ingestion and layout-aware parsing](#rag-ingestion)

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
