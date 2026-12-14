---
title: Chapter 11 · Multimodal RAG, latency engineering and production resilience
track: RAG and LLM Applications
date: 2026-12-02
summary: How DocuMind brought scanned forms, diagrams and call recordings into retrieval, took p95 latency from 15 s to about 3 s, survived the 09:00 429 storm, and cut a £54,000 monthly token bill to about £16,000, using image descriptions, multimodal embeddings and ColPali-style visual retrieval, streaming, prompt and semantic caching, model routing, retries with jitter, APIM backend pools and per-tenant token limits.
---

## In short

By month 10 DocuMind's retrieval is good. Hybrid search finds `ERR-9042B`, the reranker puts the right clause first, security trimming happens inside the query, and the agent no longer loops. The platform now fails in a different way: it is **slow, fragile and expensive**, and it still can't read a picture.

This chapter is about the last mile of production RAG: the things that decide whether people keep using the system after the demo.

1. **Multimodal RAG.** A large share of real enterprise knowledge isn't text. It's scanned forms, wiring diagrams, exploded parts drawings, screenshots in support tickets and recorded calls. You have three ways to make it searchable:
   - **describe** each image as text at ingestion and index the text;
   - embed images and text into **one multimodal vector space**;
   - retrieve **page images directly** with a late-interaction vision model in the style of **ColPali**.

   Audio goes through transcription and becomes timestamped text.
2. **Latency engineering.** A RAG answer is a pipeline of six to ten network calls. You measure each stage, split **time to first token (TTFT)** from total time, stream the answer, run independent steps in parallel, and stop doing work the user can't see.
3. **Caching.** **Prompt caching** (the provider reuses the computed prefix of your prompt) is nearly free money, if you put static content first. **Semantic caching** (you reuse a previous *answer* for a similar question) saves far more, but can leak data across tenants and serve stale answers unless the cache key carries the tenant, the caller's access scope and the corpus version.
4. **Routing and resilience.** Don't send every question to the most expensive reasoning model. Route by difficulty, honour `Retry-After`, back off with jitter, and put **API Management** in front of a pool of deployments with circuit breakers, priorities and per-tenant token limits.
5. **Cost.** Measure tokens per tenant, per feature and per model on a dashboard, then cut the bill in order of pounds saved.

Key facts to anchor on (as of December 2026):

- Prompt caching needs a prompt of **at least 1,024 tokens** whose first 1,024 tokens are identical. Hits are reported in `cached_tokens`. From **GPT-5.6**, you can set **explicit breakpoints**, a **TTL** of `30m` (default) or `12h`, and you'll see a `cache_write_tokens` field, because cache writes can now be billed.
- APIM's `llm-semantic-cache-lookup` and `llm-semantic-cache-store` policies need **Azure Managed Redis** (or another RediSearch-compatible cache, so not the Flash Optimized tier). `score-threshold` is a distance: **lower is stricter**. Start around 0.05.
- APIM backend pools hold up to **30 backends** with round-robin, weighted or priority balancing, and circuit breakers that can honour `Retry-After`.
- The **model router** (GA version `2025-11-18`) routes text requests across a pool of models in Balanced, Quality or Cost mode, and tells you in the `model` field which one answered.

> 🔗 **Deep dive:** this chapter applies theory taught elsewhere. Cache patterns, TTLs and stampedes are in [Distributed caching](#sd-caching). Token buckets, retries, circuit breakers and load shedding are in [Rate limiting and fault tolerance](#sd-resilience). Token prices, image tokens and the provisioned break-even are in [Tokens and cost engineering](#azure-tokens-cost). Here you'll see what changes when the thing being cached, retried and rate-limited is an LLM call.

## The production AI failure

### Month 10, Monday 09:00: the storm

DocuMind's biggest support customer has 1,400 agents in two UK contact centres. Their shift starts at 09:00. At 08:58 they log in, open the support copilot and type their first question of the day, mostly variations of "what's changed in the returns policy?" and "customer says sync stopped with ERR-9042B after the 4.2 update".

At 09:00:40, Pradyumna Kale's phone lights up. The `apim-documind` dashboard shows the request rate going from 30 a second to 410 a second in under a minute. Then the 429s start.

At 09:03 a message from Satish arrives: "Copilot spinning for everyone on both floors. Customers on hold. Is it us?" Pradyumna types "yes" and then deletes it, because he doesn't yet know which "us" he means: the gateway, the model deployment, or the overnight job he assumed had finished hours ago.

```mermaid
timeline
  title Month 10, Monday morning
  section 08.30
    Scheduled job starts re-describing 60,000 scanned pages on the shared deployment
  section 08.58 to 09.00
    1,400 support agents log in and ask their first question
  section 09.00 to 09.02
    Tokens per minute on the main deployment hit quota
    First HTTP 429 responses with Retry-After headers
  section 09.02 to 09.06
    SDK retries fire in lockstep with no jitter
    Retry traffic doubles the request rate
    Agentic retrieval makes three LLM calls per question, each retried
  section 09.06 to 09.40
    p95 latency reaches 41 s, 18 percent of requests fail
    Satish's team switches to the old keyword search
  section 10.10
    Pradyumna pauses the re-description job and traffic recovers
```

*Every component behaved as configured. The configuration assumed the morning would look like the afternoon.*

The incident review finds four causes stacked on top of each other:

1. **One shared deployment for everything.** The nightly-but-late ingestion job, which sends scanned pages to a vision model to describe them, shared a tokens-per-minute quota with live chat. At 09:00 it was still running.
2. **Retries without jitter.** The SDK default retried after a fixed short delay. Hundreds of clients that failed in the same second retried in the same second, again and again. The `Retry-After` header was ignored.
3. **No per-tenant limit.** One tenant's analysts were running a bulk "summarise every contract" export through the same API, using a sixth of the quota on their own.
4. **No failover.** DocuMind had a second deployment in another region with spare capacity. Nothing sent traffic to it.

### The other three problems

The storm got attention because it was loud. The review turns up three quieter problems that had been growing for months.

**It can't read pictures.** Satish Limaye pulls 200 support tickets that the copilot answered badly in month 9. Forty-one of them depend on information that only exists in an image:

- a wiring diagram in a product manual;
- a scanned warranty form with handwritten boxes;
- a screenshot of an error dialog attached to the ticket;
- a parts drawing where the answer is the label on an arrow.

Chapter 4's layout-aware parsing (see [Data ingestion and layout-aware parsing](#rag-ingestion)) extracts the *text* from those pages, and flags figures, but nobody did anything with the figures. A further 12 tickets refer to things said on recorded support calls, which aren't indexed at all.

**It's slow.** p95 end-to-end latency for the support copilot is **15 seconds** on a normal afternoon. Satish's agents have a target of 6 minutes per call. Waiting 15 seconds, three or four times a call, while the customer listens to silence, is why they quietly stopped using it.

**It's expensive.** The CFO forwards the month-10 invoice to Pradyumna with one line: "Is this right?" The monthly AI bill has gone from **£18,000** in month 1 to **£54,000** in month 10 (illustrative figures). Questions per working day grew about six times over the same period, from about 20,000 to about 120,000, so growth explains part of it. What nobody can say is which tenants, features and calls the money goes to, or why so much of it buys nothing.

Here is where the £54,000 went:

```mermaid
pie title Month 10 AI bill, about £54,000 (illustrative)
  "Chat input tokens, re-sent chunks and history" : 17
  "Chat input tokens, page images and figure descriptions" : 10
  "Chat output and reasoning tokens" : 11
  "Agentic retrieval and query planning" : 5.5
  "AI Search units and semantic ranker" : 4.5
  "Re-embedding after the model change" : 4
  "Redis, Cosmos DB and APIM" : 2
```

*Values are thousands of pounds. Retried requests during throttling are spread across the token slices. More than half of the bill is tokens that didn't change the answer.*

### What the incident review found

Anand runs the review blamelessly. Nilesh Bapat, who wired the ingestion job onto the shared deployment, starts to apologise; Pradyumna cuts in: "The job was scheduled for 01:00. It ran late because the scanned batch was three times bigger than last month. Nothing stopped it competing with live traffic. That's a platform gap, not your mistake."

The findings, in the order you'll fix them:

| Finding | Symptom | Root cause |
|---|---|---|
| Images unreadable | 41 of 200 bad answers need a figure | Figures detected at ingestion, then discarded |
| Calls not indexed | 12 of 200 bad answers need a call | No transcription pipeline |
| p95 of 15 s | Agents abandon the copilot | Sequential stages, no streaming to the UI, reasoning model for every question |
| 429 storm at 09:00 | 18% failures for 40 minutes | Shared quota, retries in lockstep, no failover, no tenant limits |
| Bill tripled | £54,000 against £18,000 | Re-sent context with no caching, reasoning on FAQs, page images in every prompt |

> **Aha!** These five problems share one cause. The system was designed one request at a time: "make *this* answer correct". Production is about the **population** of requests: what thousands of them cost together, how they collide at 09:00, and which 80% are the same twenty questions.

## Under the hood

### Multimodal RAG: three ways to search a picture

**In plain English:** some answers live in pictures and recordings, not text. To find them, you either turn each picture into text once, put pictures and text into one shared "meaning space", or compare the question with the page images themselves every time someone asks.

Imagine a library where a fifth of the books are photo albums. You have three options:

- **Write a caption under every photo** and put the captions in the catalogue. Cheap to search, but only as good as the captions.
- **File photos and text by meaning on the same shelves**, so a search for "fuse box" finds both the paragraph about fuse boxes and the photo of one.
- **Look at the pages themselves** every time someone asks, comparing the question with every region of every page.

Those are the three multimodal retrieval designs.

Where the analogy breaks: a librarian can look at a photo and *see* it. Every option here is a model's interpretation of pixels, and each one can be confidently wrong about a label it can't quite read.

```mermaid
flowchart LR
  subgraph ingest["Ingestion"]
    Pdf["Scanned page<br/>or manual"] --> DI["Azure AI Document Intelligence<br/>layout, figures, OCR"]
  end
  DI --> A1["Option A<br/>vision model writes<br/>a text description"]
  DI --> B1["Option B<br/>multimodal embedding<br/>of the figure image"]
  Pdf --> C1["Option C<br/>page image to<br/>late-interaction model"]
  A1 --> A2["Text vector plus BM25<br/>in Azure AI Search"]
  B1 --> B2["Image vector in the same<br/>space as text vectors"]
  C1 --> C2["Many patch vectors<br/>per page, MaxSim scoring"]
  A2 --> Gen["Generation model<br/>reads text, or text plus image"]
  B2 --> Gen
  C2 --> Gen
```

*All three start from the same pages. They differ in what gets stored and what gets compared at query time.*

#### Option A: describe images as text

At ingestion, Document Intelligence's layout model finds figures and gives you each figure's bounding region and page (see [Data ingestion and layout-aware parsing](#rag-ingestion) for the parsing side). You crop each figure, send it to a vision-capable chat model with a structured prompt, and store the result as an ordinary text chunk:

- a one-sentence **caption** ("Wiring diagram for the DM-400 control board, rev C");
- a **detailed description** of what the figure shows, including every visible label, part number and value;
- for forms, the **extracted fields** as key-value pairs;
- **metadata**: document ID, page, figure ID, the crop's blob URL, and the hash of the image.

The chunk then flows through everything you already have: BM25 finds `R17` and `ERR-9042B` in the description, the vector finds "where does the brown wire go", security trimming applies, citations point to the page.

**Why it's usually the first choice:** it reuses the whole text pipeline, it costs nothing extra at query time, and the descriptions are readable, so you can debug them.

**Where it fails:** the description is a lossy, one-time summary written before anyone asked a question. If the question is "what's the torque value next to bolt 6?" and the describer didn't mention bolt 6, the answer is gone. You also pay vision tokens for every figure at ingestion, including logos and decorative photos, unless you filter them out. That was a large part of the £10,000 of image tokens on DocuMind's month-10 bill: the job re-described **unchanged** pages every time a document was re-ingested, because nobody keyed the description on the image hash.

> **Watch out!** A vision model describing a page is a generation step. It can hallucinate a value that isn't on the page, especially on low-quality scans. For forms and tables, prefer extraction with confidence scores (Document Intelligence or Content Understanding, which can return per-field confidence and grounding) over free-text description, and keep the crop so the answer can show the original.

#### Option B: multimodal embeddings

A multimodal embedding model maps images and text into **one vector space**, so the text "exploded view of the pump housing" lands near a picture of one. You embed the figure crop directly, store the image vector next to your text vectors, and a normal vector query finds both.

As of December 2026, the options in Foundry include:

- **Cohere `embed-v-4-0`** (GA, sold by Azure): text input up to 512 tokens, images up to 2 megapixels, output of 256, 512, 1,024 or 1,536 dimensions. It retires on 2027-06-01, with Embed v5 as the replacement.
- **Cohere Embed v5** (`-Fast` and `-Pro`, preview): text, image and fused text-plus-image input.
- AI Search's **Azure Vision multimodal embedding skill** (preview), for integrated vectorization.

**Why it helps:** nothing is summarised away at ingestion, and visual similarity works ("find diagrams that look like this one"). It's also cheaper at ingestion than calling a chat model for every figure.

**Where it fails:**

- One vector per image is a blunt instrument for a dense diagram with 40 labels. Fine-grained text inside an image is often poorly captured.
- BM25 can't see inside an image vector, so exact codes in a diagram are invisible to keyword search.
- You can't mix this space with your `text-embedding-3-large` vectors. A query must be embedded with the **same** model as the field it searches. If you adopt a multimodal model, you either re-embed your text with it too, or keep two vector fields and fuse with RRF (Chapter 6 covers the mixed-space trap in [Embeddings and vector index internals](#rag-embeddings-indexes)).

#### Option C: ColPali-style visual retrieval

The most interesting design skips OCR and description entirely. **ColPali** (Faysse et al., "ColPali: Efficient Document Retrieval with Vision Language Models", arXiv 2407.01449, 2024) feeds each **page image** to a vision-language model and keeps one embedding per image **patch**, roughly a grid of small squares across the page. A query is embedded as one vector per query token.

Scoring uses **late interaction**, the idea from **ColBERT** (Khattab and Zaharia, arXiv 2004.12832): for each query token, find its best-matching patch on the page (the maximum similarity), then add those maxima up. That's called **MaxSim**.

```mermaid
flowchart TB
  Q["Query tokens<br/>torque, bolt, 6"] --> M1["For each query token<br/>find the most similar patch"]
  P["Page image split into<br/>about a thousand patches"] --> E["Vision-language model<br/>one vector per patch"]
  E --> M1
  M1 --> S["Sum of the best matches<br/>is the page score"]
  S --> R["Rank pages,<br/>send top pages as images<br/>to a vision-capable model"]
```

*Late interaction: the word "torque" can match the patch where "torque" is printed, and "6" the patch with the bolt label, even if no OCR step ever read them.*

The analogy: Options A and B give every page **one summary card**. ColPali keeps a **magnifying glass**: at query time, every word in the question looks over the whole page for the spot that matches it best.

**Why it's powerful:** on visually rich documents (slides, manuals, forms, infographics), the paper reports large retrieval gains over OCR-plus-text pipelines, with a much simpler ingestion step. Layout, fonts, tables and diagrams all carry signal.

**Where it fails, and why DocuMind doesn't use it for everything:**

- **Storage.** Hundreds to over a thousand vectors per page, instead of one per chunk. For 50,000 PDFs at 30 pages each, that's on the order of a billion small vectors before compression. The paper and follow-up work use pooling and quantization to shrink this; it's still far larger than a text index.
- **Serving.** MaxSim isn't a standard HNSW query. At the time of writing, AI Search's vector search is single-vector HNSW or exhaustive KNN, so you'd typically use ColPali as a **reranker** over a candidate set, or host a late-interaction engine yourself (check the current docs for any multi-vector support in your store).
- **Model hosting.** You run the vision-language model yourself, on GPU, for both ingestion and every query.
- **No keyword match, no text to cite.** The answer step needs a vision-capable model to read the page image, which costs image tokens on every question (see [image tokens](#azure-tokens-cost/h-image-tokens-the-tile-calculator)).

DocuMind's design, after Gitanjali Sathe benchmarks all three on 300 labelled questions about manuals and forms:

- **Option A by default** for every figure, keyed on image hash, with decorative images filtered out by size and a cheap classifier.
- **Option C as a second-stage reranker** for one index only: product manuals, where diagrams carry the answer. Hybrid search returns the top 50 text chunks; their pages are rescored by the visual model; the top 3 page images go to the generator **only when** the question is classified as visual.
- **Option B rejected for now**, because the gains over A were small on their data and it would have meant a second vector space.

> **Interview tip:** when asked "how would you do RAG over diagrams?", don't jump to the fanciest model. Say which questions fail today, what share of traffic they are, and what each option costs at ingestion, at query time and in storage. Then propose a cheap default plus an expensive path for the slice that needs it.

#### A real-life worked example: bolt 6 through all three options

A contact-centre agent asks: "What's the torque value next to bolt 6 on the DM-400 pump housing?" The answer, 12 Nm, is printed beside an arrow in an exploded-view drawing.

| Option | What happens | Outcome |
|---|---|---|
| A · description | The describer listed 31 labels but summarised the torque table as "torque values for bolts 1 to 8" | Retrieval finds the right figure; the generator can't answer from the text |
| B · multimodal embedding | The question vector lands near the right drawing | Right page found, but one vector says nothing about bolt 6's value; the generator still needs the image |
| C · visual rerank | "torque", "bolt" and "6" each match patches near the arrow; the page scores top | The page image goes to a vision-capable model, which reads 12 Nm |

That's why DocuMind's design uses A to *find* the figure cheaply and C, for manuals only, to *read* it when the question is visual. A better describer prompt ("list every label with its value") would also have fixed this one, which is the cheaper fix to try first.

> **Boundary check:** multimodal retrieval finds the right picture; it doesn't guarantee the generator reads it correctly. Small print on a low-resolution scan defeats every option. The cost also moves: A pays once at ingestion, C pays on every visual question in GPU time and image tokens. If fewer than a few per cent of failures need images, none of this is worth building yet.

**Edge cases and exceptions:**

- **Figures split across pages.** A wiring diagram spanning a spread becomes two half-figures. Detect continuation captions ("continued") and describe the pair together.
- **Rotated and skewed scans.** Landscape drawings scanned sideways confuse both OCR and describers. Normalise orientation before cropping.
- **Screenshots carry personal data.** A ticket screenshot can show a customer's email or account number. Redact at ingestion, exactly like call transcripts.
- **Handwriting.** Handwritten boxes on warranty forms need extraction with per-field confidence, and a human check below a threshold, not a free-text description.

> **Mini-challenge:** Satish's 200 bad tickets include 41 that need an image and 12 that need a call recording. Gitanjali proposes Option C for *all* indexes. What would you ask before agreeing?

<details><summary>Answer</summary>

What share of all traffic, not just of failures, is visual; which indexes the 41 come from; and what C costs per page in storage and per question in GPU time and image tokens. If most visual failures are in product manuals, C as a reranker on that one index, behind a "visual question" classifier, captures most of the gain. The 12 call questions need transcription, which no image option helps with.

</details>

#### Audio: transcripts are just documents with timestamps

Recorded support calls become searchable through **speech-to-text** with **speaker diarisation** (who spoke when) and **word-level timestamps**. Use an Azure speech-to-text or transcription model (check the current docs for which model names are GA in your region). Then treat the transcript as a document:

- **Chunk by speaker turn and topic**, not by character count. A good chunk is "customer describes symptom, agent asks about firmware, customer answers".
- Keep `start_time` and `end_time` on every chunk, so a citation reads "call 88231, 04:12–05:03" and the UI can play that clip.
- **Redact personal data** before indexing. Calls contain names, addresses and sometimes card numbers read aloud. Redaction belongs in ingestion, not in the prompt.
- Store the **call's tenant and ACL** like any other document.

> **Watch out!** The model router routes text only, and doesn't support audio. If you planned to send audio through it, transcribe first.

### Latency anatomy: where the 15 seconds go

**In plain English:** an answer's wait time is the sum of many small steps, some of which wait for each other for no good reason. You can't speed up what you haven't measured, so time every step first.

**The everyday analogy:** a one-hour flight that takes four hours door to door. The flight is the bit everyone talks about; the taxi, check-in, security queue and boarding are where the time goes. Where the analogy breaks: at an airport the queues are in a fixed order. In software, many steps can run side by side, so the cure is often reordering, not speeding up.

Before changing anything, Pradyumna instruments every stage with OpenTelemetry spans and pulls the p95 breakdown for a typical support question on a normal afternoon:

```mermaid
pie title p95 of 15 s for one support question, by stage (illustrative)
  "Output generation, decoding tokens" : 3.5
  "Second retrieval hop from agentic planner" : 3.1
  "Waiting in retries and queues" : 2.6
  "Query rewrite LLM call" : 1.8
  "Prefill and time to first token" : 1.7
  "Hybrid search and semantic ranker" : 1.4
  "Permission lookup" : 0.4
  "Query embedding" : 0.3
  "Prompt assembly" : 0.2
```

*Values are seconds. Only the bottom two slices are the "RAG" that the prototype was designed around.*

Two things stand out. First, **less than a quarter of the time is retrieval**. Most of it is LLM calls: one to rewrite the query, one or more to plan a second hop, and then the answer itself. Second, **2.6 seconds is pure waiting**: queueing and retries caused by throttling, even on a quiet afternoon.

#### A real-life worked example: the critical path

Some steps depend on others; some don't. Using the illustrative p95s from the pie:

| Step | Depends on | Can run alongside |
|---|---|---|
| Query rewrite (1.8 s) | The question | Permission lookup |
| Permission lookup (0.4 s) | The user's identity | Rewrite, embedding |
| Query embedding (0.3 s) | The rewritten query | Permission lookup |
| Hybrid search and ranker (1.4 s) | Embedding and permissions | Nothing |

Run in a line, the first four take 3.9 s. Run the permission lookup alongside the rewrite and the path is 1.8 + 0.3 + 1.4 = 3.5 s, saving 0.4 s for free. The bigger wins come from removing the rewrite and the second hop for questions that don't need them, which is what the fix list below does.

> **Boundary check:** p95s of separate stages don't add up exactly to the end-to-end p95, because the slowest requests aren't slow at every stage. Use the stage breakdown to find where to look, and judge the fix by the end-to-end p95 measured after it. Parallelism also has a cost: more calls in flight at 09:00 means more load on the same quota.

**Edge cases and exceptions:**

- **Averages hide the pain.** A 2-second mean can sit on a 15-second p95. Report percentiles by route ([Averages hide, percentiles show](#sre-kql/h-averages-hide-percentiles-show)).
- **Cold starts.** The first request after a scale-out pays for connection set-up and token acquisition. Keep a minimum replica count and warm connections before 09:00.
- **The browser is a hop too.** TTFT at the API can be 1 s while the user sees 3 s, because of a proxy or a front end that waits for the whole JSON. Measure at the screen as well as at the server.

> **Mini-challenge:** the fix list's "After" column adds up to about 3.35 s, yet the page claims "about 3 seconds" end to end and a p95 TTFT of about 1.1 s. Is that a contradiction?

<details><summary>Answer</summary>

No. Stage p95s don't add, and several stages no longer run on most requests: the rewrite is skipped for short queries and the second hop runs only for multi-hop questions, so their p95 figures describe a minority path. The permission lookup also runs alongside retrieval. The only trustworthy number is the end-to-end p95 measured after the change.

</details>

#### TTFT vs total time

A generation call has two phases, which Chapter 1 explains in depth ([How LLMs actually work](#rag-llm-internals)):

- **Prefill.** The model reads your whole prompt in parallel and builds its internal state for it (the KV cache). Its cost grows with **input tokens**. It ends when the first output token appears: that's **time to first token (TTFT)**.
- **Decode.** The model writes the answer one token at a time. Its cost grows with **output tokens**, and each token waits for the previous one.

```mermaid
sequenceDiagram
  autonumber
  participant U as Agent's browser
  participant App as Copilot API
  participant S as Azure AI Search
  participant M as Azure OpenAI
  U->>App: Question
  App->>S: Hybrid query plus semantic ranker
  S-->>App: Top 5 chunks
  App->>M: Responses API call, stream true
  Note over M: Prefill reads 6,000 input tokens
  M-->>App: First token, TTFT
  App-->>U: First words on screen
  M-->>App: Tokens keep streaming
  App-->>U: Words keep appearing
  M-->>App: Final event with usage
  App-->>U: Citations and done
```

*Users judge speed by the moment words appear, not the moment the answer ends.*

So you have two different latency numbers with different levers:

| Metric | What it feels like | What drives it | Main levers |
|---|---|---|---|
| **TTFT** | "Is it working?" | Everything before generation, plus prefill of input tokens | Fewer sequential calls, parallel retrieval, smaller prompt, prompt caching, a faster model |
| **Total time** | "Can I read the whole answer now?" | TTFT plus output tokens times per-token speed | Shorter answers, lower reasoning effort, a smaller model, `verbosity: low` |
| **Tokens per second** | How fast the text scrolls | Model size, load on the deployment | Model choice, PTU vs Standard, region |

Reasoning models add a third phase in the middle: they spend **reasoning tokens** before the first visible token. Those tokens are billed as output and can add seconds to TTFT. A FAQ doesn't need them.

#### Streaming: the cheapest latency win there is

Streaming doesn't make the answer faster. It makes the **wait** shorter, because the user starts reading after TTFT instead of after total time. For a 3.5-second answer with a 1-second TTFT, perceived wait drops by 70%.

The mechanics (server-sent events from the API, then to the browser, and the proxy-buffering trap from Chapter 1) are in [Streaming, so users see words immediately](#azure-api-calls/h-part-5-streaming-so-users-see-words-immediately). Three production details matter here:

- **Stream status before tokens.** Send "Searching the knowledge base…" and "Found 5 sources" as events while retrieval runs. Users tolerate a wait they can see.
- **Errors can arrive mid-stream.** On the Responses API, a streaming error can arrive with HTTP 200 and an `error` event. Your client must handle "the answer stopped halfway".
- **Citations at the end.** Stream the text, then send the citation list in the final event, after you've checked every cited chunk ID was actually in the context.

#### The fix list for latency

Here's what Pradyumna's team changes, stage by stage, and the illustrative p95 saving each one buys:

| Stage | Before | Change | After |
|---|---|---|---|
| Query rewrite | 1.8 s LLM call on every question | Skip for short, well-formed queries; use a small model for the rest | 0.3 s |
| Second retrieval hop | 3.1 s, planner on every question | Planner only when a router classifies the question as multi-hop | 0.4 s at p95 |
| Retries and queues | 2.6 s | Separate deployments for batch and live, backend pool with failover, PTU for the baseline | 0.2 s |
| Search and ranker | 1.4 s | Run text and vector queries in one hybrid call; cache query embeddings | 0.6 s |
| Permission lookup | 0.4 s | Cache the user's group set for 5 minutes | 0.05 s |
| Prefill | 1.7 s | 5 chunks not 40, static prefix cached | 0.6 s |
| Decode | 3.5 s | Non-reasoning model for FAQs, `verbosity: low`, answer length cap | 1.2 s |

The result is a p95 of **about 3 seconds** end to end, with p95 TTFT **about 1.1 seconds** (illustrative). The rest of this section explains the two biggest levers: caching and routing.

> **Try this yourself:** take one slow trace from your own system and write each stage's duration on a sticky note. Put the notes that **could run at the same time** side by side. The longest column is your floor. Most teams find two or three stages that wait on each other for no reason.

### Prompt caching and prefix caching

**In plain English:** if many requests begin with exactly the same text, the provider can reuse the work it did reading that opening, so you pay less and wait less. Only an identical beginning counts.

Every DocuMind request starts with the same 3,800 tokens: tool definitions, the system prompt, citation rules, a JSON schema and a few worked examples. The model re-reads them every time. **Prompt caching** lets the provider skip that work when the start of your prompt matches a recent one exactly.

The analogy is a barista who sees you every morning. If your order always **starts** "large oat flat white", they've started steaming the milk before you finish talking. If you start with "today, maybe, something different…", they wait. Prompt caching only rewards **identical beginnings**.

Where the analogy breaks: a barista remembers you across town if you're a regular. A prompt cache doesn't follow you: it lives with one deployment, expires after minutes of idleness (or your chosen TTL), and a request routed to another backend starts cold.

The rules on Azure OpenAI (as of December 2026):

- The prompt must be **at least 1,024 tokens**, and the **first 1,024 tokens must be identical** to a recent request.
- It's on by default for supported models.
- Hits are reported in `usage.prompt_tokens_details.cached_tokens` (Chat Completions) or `usage.input_tokens_details.cached_tokens` (Responses). Cached input tokens are billed at a discount (see [Tokens and cost engineering](#azure-tokens-cost) for how to read the price list) and are faster to prefill.
- What can be cached: messages, images (with the same `detail` setting), tool definitions and the structured-output schema.
- Caches are never shared across Azure subscriptions.
- On **GPT-5.5 and earlier**, hits after the first 1,024 tokens come in 128-token increments. Use `prompt_cache_key` as a routing hint, and know that one prefix-plus-key pair above about 15 requests per minute may start to miss. Retention is `in_memory` (cleared after 5–10 minutes idle) or `24h` extended retention on supported models.
- On **GPT-5.6 and later** (Standard pay-as-you-go), there's no 128-token rounding, cache writes are reported in **`cache_write_tokens`** and can be charged (charges for 12-hour cache writes apply from 2026-11-01), and you can place **explicit breakpoints**:
  - add `prompt_cache_breakpoint: {"mode":"explicit"}` to a content block;
  - set `prompt_cache_options.mode` to `implicit` (default) or `explicit`;
  - set `prompt_cache_options.ttl` to `30m` (default) or `12h` (Responses and Decisions APIs only);
  - each request can create up to 4 new cache writes, and reads consider the latest 50 breakpoints;
  - older models return HTTP 400 if you send these fields.
- On provisioned (PTU) deployments, cached tokens don't consume PTU before GPT-6; GPT-6 counts cache reads and writes at normalized weights.

The one design rule that follows: **order the prompt from most static to most dynamic.**

```mermaid
flowchart TB
  T["1 · Tool definitions and JSON schema<br/>same for every request"] --> SP["2 · System prompt, citation rules,<br/>worked examples"]
  SP --> BP1["Breakpoint 1<br/>shared by all tenants"]
  BP1 --> TP["3 · Tenant policy pack<br/>glossary, tone, product list"]
  TP --> BP2["Breakpoint 2<br/>shared within one tenant"]
  BP2 --> H["4 · Conversation history<br/>grows each turn"]
  H --> C["5 · Retrieved chunks<br/>different every question"]
  C --> Q["6 · The user's question"]
```

*Everything above a breakpoint must be byte-identical across the requests that should share it. Everything below it can change.*

The mistakes that silently kill the hit rate:

- **A timestamp or request ID in the system prompt.** "Today is Monday 09:00:41" as the first line makes every prompt unique. Put the date near the end, or at day granularity after the static block.
- **Tools in a random order.** If your code builds the tool list from a dictionary or a set, the order can change between processes. Sort it.
- **Per-user data at the top.** "You are helping Satish Limaye of Tenant 4411" in the first line means no sharing even within a tenant. Move it below the static block.
- **Chunks before instructions.** Some templates put retrieved context first "so the model reads it first". That puts the most variable content at the front. Chapter 3's layout ([Production prompt and context engineering](#rag-context-engineering)) keeps instructions first for this reason too.
- **Short prompts.** A 900-token prompt never caches. That's rarely worth padding, but it explains why your "cache hit rate" is zero on tiny requests.

The visual version of this layout, with the cost arithmetic, is in [Prompt caching layout, visually](#azure-tokens-cost/h-prompt-caching-layout-visually).

With these changes, DocuMind's cached share of input tokens on the support copilot goes from 4% to 61% (illustrative). On a 6,000-token prompt where 3,800 are a stable prefix, that's the bulk of the prefill work skipped on most requests.

Here's that in money, using the illustrative rates from [Chapter 1](#rag-llm-internals) (input £2.00 per million tokens, cached input at 10% of that, **not real prices**):

| Per request | Uncached | 3,800-token prefix cached |
|---|---|---|
| Uncached input | 6,000 tokens: £0.0120 | 2,200 tokens: £0.0044 |
| Cached input | none | 3,800 tokens: £0.0008 |
| Input cost | **£0.0120** | **£0.0052** |

That's 57% off input on every hit. At a 61% cached share across all traffic, the saving is smaller but arrives with no change to any answer.

> **Aha!** Prompt caching never changes the answer. It reuses the **computation**, not the output. That makes it the one cache with no correctness risk, which is why you do it first.

> **Watch out!** With GPT-5.6 and later, writes can cost money. A breakpoint after content that's never reused (for example after the retrieved chunks) pays for a write and never gets a read. Put breakpoints only after content you expect to see again within the TTL, and watch the ratio of `cached_tokens` to `cache_write_tokens`.

> **Boundary check:** prompt caching cuts the cost and time of reading the prefix. It does nothing for output tokens, retrieval or extra LLM calls, so it can't fix a slow pipeline on its own. Hits are best effort: no setting guarantees one, so never size capacity on an assumed hit rate.

**Edge cases and exceptions:**

- **Model upgrades start cold.** A new model version has no cache. Expect higher cost and TTFT for the first minutes after a switch, and don't compare dashboards across the cut-over.
- **Pools split caches.** Round-robin across backends warms several caches with the same prefix. Priority routing, or a `prompt_cache_key` per tenant on older models, keeps hits together.
- **One hot key on older models.** Above about 15 requests per minute for one prefix-and-key pair, hits start to miss. Spread the key, for example per tenant.
- **Images in the prefix.** An image only matches if the bytes and the `detail` setting are identical. Re-encoding the same picture breaks the prefix.

> **Mini-challenge:** after a release, the cached share on the support copilot falls from 61% to 9%. The diff shows only one change: the tool list is now built from a set of enabled features per tenant. What happened?

<details><summary>Answer</summary>

Tool definitions sit at the very start of the prefix. Building them from a set gives an unstable order between processes, and per-tenant tool lists mean tenants no longer share even the first block. Sort the tools, put the tenant-independent tools first, and place the first breakpoint after the shared block. Then watch the cached share recover on the dashboard tile.

</details>

### Semantic caching: reusing answers, carefully

**In plain English:** if a new question means the same as one answered a moment ago, return the earlier answer instead of running the whole pipeline. It's the biggest saving on this page, and the riskiest.

**The everyday analogy:** a busy help desk keeps a sheet of answers to the questions it gets fifty times a day. Where the analogy breaks: the person reading from the sheet knows who's asking and whether the sheet is out of date. A semantic cache knows neither, unless you put both into the key.

Prompt caching saves part of the prefill. A **semantic cache** skips the whole pipeline: if a new question means the same as one answered recently, return the stored answer. On Monday morning, 1,400 agents asking about the new returns policy are asking roughly **one** question 1,400 times.

How it works:

1. Embed the incoming question.
2. Search a vector cache for a previous question within a distance threshold.
3. On a hit, return the stored answer. On a miss, run the full RAG pipeline and store the question vector with its answer.

APIM has this built in. The `llm-semantic-cache-lookup` policy runs in the inbound section and the `llm-semantic-cache-store` policy in the outbound section. As of December 2026:

- The cache backend must be **Azure Managed Redis** or another RediSearch-compatible cache. Vector search isn't available on the Flash Optimized tier, so use Memory Optimized, Balanced or Compute Optimized.
- `score-threshold` runs from 0.0 to 1.0, and it's a distance, so **lower means stricter**. Microsoft suggests starting around 0.05; above 0.2 risks mismatches.
- It needs an embeddings backend (`embeddings-backend-id`) that APIM calls with its managed identity (`embeddings-backend-auth="system-assigned"`).
- **`vary-by`** partitions the cache, for example per tenant or per user. `ignore-system-messages` is recommended, so a change in the system prompt doesn't fragment it.
- It works with Chat Completions and Responses (and some other providers' APIs on v2 tiers).

The cache-theory side (TTLs, invalidation, stampedes) is in [Distributed caching](#sd-caching). Here are the risks that are specific to caching **LLM answers**.

#### The four ways a semantic cache hurts you

```mermaid
quadrantChart
  title Semantic cache risks by likelihood and harm
  x-axis Rare --> Common
  y-axis Annoying --> Serious
  quadrant-1 Design out before launch
  quadrant-2 Guard with tests
  quadrant-3 Monitor
  quadrant-4 Tune thresholds
  Cross-tenant leakage: [0.35, 0.95]
  ACL leakage within a tenant: [0.5, 0.88]
  Stale answer after a policy change: [0.75, 0.7]
  Near-miss question match: [0.7, 0.45]
  Cache poisoning by injected content: [0.2, 0.75]
  Personalised answer served to others: [0.55, 0.6]
```

*The top half is about security and correctness, not hit rates. Most teams tune the bottom half first and discover the top half in an incident.*

**1. Cross-tenant leakage.** Tenant A asks "what's our notice period for suppliers?" and gets an answer drawn from A's contracts. Tenant B asks the same words. Without a tenant partition, B gets A's answer, with A's clause numbers and maybe A's supplier names. This is a data breach. Chapter 10's whole design (see [Conversational memory, multi-tenancy and security-trimmed RAG](#rag-memory-security)) is undone by one cache that forgot the tenant.

**2. ACL leakage within a tenant.** Even inside one tenant, two users can see different documents. An HR manager's question pulls from a restricted folder; a support agent asks the same question and gets the HR-informed answer from the cache, without the search ever running under the agent's permissions. Security trimming happens in the search query; **a cache hit skips the query.**

**3. Staleness.** The returns policy changes at 10:00. The cache answers with the old policy until the entry expires. A TTL alone is the wrong tool, because the change can happen any time.

**4. Near misses.** "How do I cancel my order?" and "How do I cancel my subscription?" are close in embedding space and have different answers. Product names, error codes and numbers are where this bites: `ERR-9042B` and `ERR-9042C` embed almost identically.

Two more to know about:

- **Personalised answers.** Anything containing the user's name, account details or conversation history must never be shared.
- **Poisoning.** If an answer produced under a prompt injection gets cached, it's then served to everyone who asks a similar question (see [LLM01 Prompt Injection](#sec-owasp-llm/h-llm01-prompt-injection)).

#### The cache key that makes it safe

The fix is to treat the semantic match as **only one part** of the key. A hit requires exact equality on everything that changes who may see the answer or what the answer should be:

```mermaid
flowchart LR
  subgraph exact["Exact-match partition"]
    T["Tenant ID<br/>from the validated token"]
    A["ACL fingerprint<br/>hash of the user's effective groups"]
    V["Corpus version<br/>bumped on every index update"]
    P["Prompt and model version"]
    L["Language"]
  end
  subgraph fuzzy["Similarity match"]
    E["Question embedding<br/>within score threshold"]
  end
  T --> K["Cache entry"]
  A --> K
  V --> K
  P --> K
  L --> K
  E --> K
```

*The partition decides who may share an answer. The embedding only decides which questions count as the same.*

- **Tenant ID** comes from the validated token claim, never from a header the client sets.
- **ACL fingerprint** is a hash of the sorted list of the caller's groups **that matter for this index**. If every user in the tenant can see the whole support KB, the fingerprint is the same for all of them and the hit rate stays high. If the index has restricted folders, users with different access never share entries. A cheaper variant: only cache answers whose **cited chunks are all tenant-public**, and skip the cache for anything else.
- **Corpus version** is a counter per tenant and index, incremented whenever ingestion commits a change. Old entries become unreachable instantly; no purge is needed. That solves staleness without guessing a TTL. Keep a TTL anyway, as a safety net.
- **Prompt and model version** stop a new system prompt or model being judged on the old one's answers.

And for near misses: add an **exact-token guard**. Extract identifiers from the question (error codes, SKUs, clause numbers) with a regex, and include them in the exact partition. Two questions with different error codes never match, however close their embeddings.

> **Watch out!** APIM's `vary-by` is an expression evaluated at the gateway. If you build it from a request header like `x-tenant-id`, any caller can set that header to someone else's tenant. Build it from claims in a token APIM has validated, or have your backend compute the key and pass it in a header that APIM only accepts from your own app's identity.

What not to cache at all:

- conversation turns that depend on history ("and what about the second one?");
- answers produced by tools with side effects or live data (order status, account balances);
- anything flagged by content safety;
- answers whose citations include restricted documents, unless the ACL fingerprint is in the key.

For DocuMind's support KB, the hit rate settles at **22%** of questions (illustrative), concentrated at shift start and after product announcements. Each hit returns in about 80 ms instead of 3 seconds and costs one embedding call instead of a full pipeline.

#### A real-life worked example: 09:00, one question, 1,400 times

The returns policy changed on Friday, and ingestion bumped `support-kb`'s corpus version for the contact-centre tenant from 811 to 812. At 08:59, agents start asking variants of "what's changed in the returns policy?"

1. Every agent has the same ACL fingerprint for `support-kb`, the same tenant, prompt version and language, so they share one partition.
2. The first question misses (version 812 is new), runs the full pipeline in about 3 seconds and is stored.
3. Questions within the 0.05 distance hit and return in about 80 ms. "What's changed in the warranty policy?" is further away, misses, and runs normally.
4. But 300 agents asked in the same two seconds, *before* the first answer was stored. All 300 missed and all 300 ran the pipeline: a cache stampede on a cold key.

The fix for step 4 is the classic one ([Stampede fixes](#sd-caching/h-stampede-fixes)): let one request per partition-and-question compute while the others wait briefly for its result, and pre-warm the top questions straight after a corpus-version bump.

> **Boundary check:** a semantic cache trades freshness and precision for cost and speed. It's safe only for answers that are the same for everyone who shares the partition. Its hit rate is capped by how repetitive your traffic is; on varied contract questions it may never pay for its own embedding calls.

**Edge cases and exceptions:**

- **Language in the key, not the vector.** Multilingual embeddings can place "Rückgaberecht" near "returns policy". Without `Language` in the partition, a German agent gets an English answer.
- **Negations.** "Can I return opened items?" and "Can't I return opened items?" embed closely and may need opposite emphasis. Test negation pairs in your threshold evaluation.
- **Erasure.** Cached answers can contain personal data from a user's question. Keep the tenant tag on every entry so a per-tenant or per-user purge is possible ([Chapter 10](#rag-memory-security)).

> **Mini-challenge:** a tenant restricts its "pricing exceptions" folder to sales staff. Support agents and sales staff ask the same pricing question. How many cache partitions does that create, and can a support agent ever get a sales answer?

<details><summary>Answer</summary>

At least two, because the ACL fingerprint differs between the two groups for that index. A support agent's lookup only searches the support partition, so it can't hit a sales answer. And with the cheaper variant, answers citing the restricted folder wouldn't be stored at all. Either way, the similarity search never crosses an access boundary.

</details>

> **Aha!** There are cheaper, safer caches below the answer cache: a **query-embedding cache** (same text, same vector, no risk at all) and a **retrieval cache** (same query, same tenant, same ACL fingerprint, same corpus version, return the same chunk IDs). The retrieval cache still runs generation, so it's personalisation-safe, and it saves the search round trip.

### Model routing and cascading

**In plain English:** send easy questions to a small, fast, cheap model and hard ones to a big model, either by deciding up front (routing) or by trying small first and escalating when the answer fails a check (cascading).

DocuMind's month-9 build sent every question to a large reasoning model at medium effort. That's like sending every patient to the consultant, including the ones who need a plaster. Most support questions are lookups: "what's the warranty on the DM-400?" The answer is in the top chunk; any competent model can read it out.

Two patterns fix this.

Where the consultant analogy breaks: a triage nurse sees the patient. A router sees one line of text, and "quick question about clause 14" can hide a two-hour analysis.

**Routing** decides up front. A cheap classifier (a small model with structured output, or a fine-tuned classifier) labels each question, and the label picks the model and settings:

| Route | Share of traffic (illustrative) | Model family | Settings |
|---|---|---|---|
| Lookup, single fact | 58% | Small, fast model (for example a GPT-5.4 mini-class deployment) | No reasoning or `none` where supported, `verbosity: low` |
| Explain or compare | 30% | Mid-tier flagship (for example GPT-5.6) | `reasoning_effort: low` |
| Multi-hop, analysis, contracts | 10% | Top flagship (for example GPT-6.x) | `medium` or higher, agentic retrieval |
| Out of scope or unsafe | 2% | No model call | Canned response |

**Cascading** decides after the fact. Send the question to the small model first; if its answer fails a check (low retrieval confidence, missing citations, a self-reported "I'm not sure", failed JSON), escalate to the bigger model.

```mermaid
stateDiagram-v2
  [*] --> Classify
  Classify --> Canned: out of scope
  Classify --> Small: lookup
  Classify --> Large: multi-hop or analysis
  Small --> Check
  Check --> Done: citations valid and confidence high
  Check --> Large: check failed
  Large --> Done
  Canned --> Done
  Done --> [*]
```

*Routing sends the hard 10% straight to the large model. Cascading catches the lookups that turned out to be harder than they looked.*

The trade-offs:

- Routing adds a classifier call (small, about 100–300 ms, and cacheable for repeated questions). Misroutes cost quality.
- Cascading costs **double latency** on every escalation. If your escalation rate is above about 20–30%, you're paying for two calls too often; route those questions directly.
- Both need an evaluation set per route, so you know the small model is actually good enough on lookups. That evaluation is covered in the [LLMOps and AI Evaluation track](#llmops-story); for now, a few hundred labelled questions per route is enough to decide.

#### A real-life worked example: what the route mix is worth

Give each route an illustrative relative cost per question: small model 1, mid-tier 5, top flagship with reasoning 20, canned 0.

| Design | Calculation | Relative cost |
|---|---|---|
| Everything on the top flagship | 100% × 20 | 20 |
| The routing table above | 0.58 × 1 + 0.30 × 5 + 0.10 × 20 + 0.02 × 0 | about 4.1 |
| Plus a cascade escalating 15% of lookups | 4.1 + (0.58 × 0.15 × 20) | about 5.8 |

Routing cuts this illustrative cost by about 80%. A cascade on the lookup route gives some back, and each escalated question waits for two calls. That's why the review moved the most-escalated lookup types straight to the explain route.

> **Boundary check:** routing saves money only if the small model is good enough on its route, which you prove with a per-route evaluation set, not a demo. A misroute fails quietly: a confident, shallow answer to a hard question looks like success on every latency and cost tile.

**Edge cases and exceptions:**

- **Follow-ups change difficulty.** Turn 1 is a lookup; turn 3, "so which of those applies to Scotland?", is a comparison. Classify each turn with the conversation's pinned state, not the text alone.
- **The classifier's own failures.** If the classifier times out, pick a safe default route (the mid-tier) rather than the cheapest.
- **Drift after a launch.** A product announcement shifts traffic towards harder questions. Watch the escalation rate and the route mix weekly.

> **Mini-challenge:** the lookup route's escalation rate climbs from 12% to 35% after a new product launches. What does that tell you, and what do you change?

<details><summary>Answer</summary>

The new product's questions are harder than the classifier assumes, or the small model doesn't know its vocabulary from context alone. Above about 20–30%, the cascade is paying for two calls too often. Add the new product's question types to the classifier's labelled data and route them straight to the explain route, then re-run the per-route evaluation.

</details>

#### The Foundry model router

Instead of writing your own router, you can deploy the **model router**, which is itself a deployable model. As of December 2026:

- Version `2025-11-18` is GA and the default. It routes across a pool of up to 45 models from several providers, including OpenAI, Microsoft AI, xAI, DeepSeek and Meta (some partner models must be deployed in the same Foundry resource to be routable).
- **Routing modes:** Balanced (default; cheapest model within about 1–2% of the best quality), Quality (best model regardless of cost) and Cost (cheapest within about 5–6%).
- It works on `/openai/v1/responses` and `/openai/v1/chat/completions`. The response's `model` field tells you which model answered; log it.
- The effective context window is the **smallest** in the pool, it routes **text only**, and optional parameters the chosen model doesn't support are dropped unless you set `routing_config.require_parameters` (preview).
- Auto mode, per-request routing controls, session affinity and "use my PTU deployments first" are preview.
- It isn't available in Azure Government.

When to use it: when you have no evaluation data yet and want a sensible default, or when your traffic is too varied for hand-written routes. When not to: when you need **deterministic** behaviour per route for compliance (Mrunal's contract analysis must always use the same pinned model, so its outputs are reviewable), when you rely on a parameter that might be dropped, or when your prompts are longer than the smallest model's window.

DocuMind uses its own router for the support copilot, because it already has labelled routes, and tries the model router for a new internal assistant with no evaluation data yet.

### 429s, Retry-After and backoff with jitter

**In plain English:** a 429 means "too busy, come back later". Waiting the time the service asks for, with a little randomness so everyone doesn't return at once, and giving up quickly when the wait is too long, turns a burst into a blip instead of an outage.

**The everyday analogy:** a bakery with a queue out of the door hands out tickets: "come back in six minutes". If every customer walks round the block at exactly the same pace, the whole crowd returns together and the queue is back. Spread them out and the bakers keep up. Where the analogy breaks: customers can see the queue. Your clients can't, so the only signals are the status code, the header and your own retry budget.

A **429 Too Many Requests** from Azure OpenAI means you've hit the deployment's rate limit (tokens per minute or requests per minute on Standard, or capacity on PTU). It's not an error in your request. It's the service asking you to slow down, and usually telling you for how long in the **`Retry-After`** header.

What went wrong at 09:00 is the classic **retry storm**:

```mermaid
sequenceDiagram
  autonumber
  participant C1 as Client 1
  participant C2 as Client 2 to 400
  participant AOAI as Azure OpenAI deployment
  C1->>AOAI: Request at 09.00.40
  C2->>AOAI: 399 requests at 09.00.40
  AOAI-->>C1: 429, Retry-After 6
  AOAI-->>C2: 429 to most of them
  Note over C1,C2: Fixed 1 s retry delay, Retry-After ignored
  C1->>AOAI: Retry at 09.00.41
  C2->>AOAI: 399 retries at 09.00.41, plus new questions
  AOAI-->>C2: 429 again
  Note over C1,AOAI: Each failed second adds the next second's load
```

*Synchronised retries turn a short overload into a long one. The service never gets the quiet second it needs to recover.*

The rules, which [Retries done right: backoff, jitter and budgets](#sd-resilience/h-retries-done-right-backoff-jitter-and-budgets) explains in general:

1. **Honour `Retry-After`** when present. It's the service telling you when capacity returns. (Some clients also see `retry-after-ms`; check what your deployment returns.)
2. **Exponential backoff with full jitter** when it isn't: wait a random time between 0 and `min(cap, base × 2^attempt)`. The randomness spreads clients out.
3. **Cap attempts and total time.** Two or three retries, and never past the user's deadline. A support agent won't wait 41 seconds; fail fast and show "busy, try again" with the keyword search fallback.
4. **Retry budgets.** Allow retries only while they're under, say, 10% of requests in the last minute. When everything is failing, retrying everything makes it worse.
5. **Don't retry a huge `Retry-After`.** Learn warns that Azure OpenAI 429s can carry a very large `Retry-After` (for example a day, when a quota is exhausted). Treat anything above a few seconds as "this backend is out" and **fail over**, don't wait.
6. **Retry at one layer only.** If APIM retries, the SDK retries and your code retries, three attempts each becomes 27 calls.

> **Watch out!** On streamed responses, a retry after the first token has reached the user means the user sees the answer restart. Retry freely before the first token; after it, surface the error and let the user retry.

#### A real-life worked example: 400 clients, three policies

Four hundred agents' requests get a 429 in the same second (illustrative):

| Policy | When the retries arrive | What the deployment sees |
|---|---|---|
| Fixed 1 s delay (the month-10 default) | All 400 at exactly +1 s, then +2 s, and so on | The same spike every second, plus new questions |
| `Retry-After: 6`, honoured exactly | All 400 at exactly +6 s | One quiet window, then the same spike |
| Full jitter, base 0.5 s, attempt 2 | Spread uniformly over 0 to 2 s | About 200 a second instead of 400 at once |

The middle row is the subtle one: obeying `Retry-After` to the millisecond can re-synchronise clients. Add a small random extra on top, and let the retry budget refuse retries when most calls are failing.

> **Boundary check:** retries fix *short* overloads. They can't create capacity: if demand exceeds the quota for 40 minutes, retries only reshape the queue. A retried request also costs tokens again if the first attempt was processed, so retries belong only on calls that are safe to repeat.

**Edge cases and exceptions:**

- **Retry-After in milliseconds.** Some responses carry `retry-after-ms`; prefer it when present, as the code in the implementation section does.
- **429 from your own gateway.** An `llm-token-limit` 429 means *this tenant* is over its limit. Failing over to another backend won't help and shouldn't be tried; show the tenant its limit.
- **403 is not a retry.** An exhausted monthly token quota returns 403. Retrying it only adds noise.

> **Mini-challenge:** at 09:00, the client honours a `Retry-After` of 86,400 seconds by sleeping. What does the agent see, and what should the code do instead?

<details><summary>Answer</summary>

A spinner, until the request times out somewhere else, and the worker thread is pinned for the duration. Anything above a few seconds means "this backend is out": fail immediately so the gateway's pool or the caller can fail over, or show the keyword-search fallback. That's what `MAX_HONOURED_RETRY_AFTER_S` does in the Python sample.

</details>

### APIM backend pools, circuit breakers and PTU spillover

**In plain English:** instead of one model deployment, put several behind the gateway. Fill the cheapest reserved one first, overflow to pay-as-you-go ones, and stop sending traffic to any deployment that's failing until it recovers.

**The everyday analogy:** a hospital A&E that is full goes "on divert": ambulances head to the next hospital until it reopens. Nobody keeps driving patients to the full one. Where the analogy breaks: ambulance crews know where the next hospital is. Each APIM gateway instance decides on its own, so balancing between instances is approximate.

The structural fix is to stop pointing the app at **one** deployment. `apim-documind` becomes an **AI gateway** in front of a **backend pool**:

```mermaid
flowchart LR
  App["Copilot API"] --> APIM["API Management<br/>apim-documind"]
  APIM --> Pool{"Backend pool<br/>priority then weight"}
  Pool -->|"priority 1"| PTU["Azure OpenAI<br/>UK South, PTU"]
  Pool -->|"priority 2, weight 70"| S1["Azure OpenAI<br/>UK South, Standard"]
  Pool -->|"priority 2, weight 30"| S2["Azure OpenAI<br/>Sweden Central, Standard"]
  PTU -.->|"spillover on 429"| S1
  APIM --> Redis["Azure Managed Redis<br/>semantic cache"]
  APIM --> Mon["Application Insights<br/>token metrics"]
  Batch["Ingestion job"] --> APIM2["Separate batch API<br/>own quota"]
  APIM2 --> S3["Azure OpenAI<br/>batch deployment"]
```

*Live chat drains the provisioned capacity first, overflows to Standard in two regions, and never shares quota with the ingestion job.*

How the pieces behave (as of December 2026):

- **Backend pool.** A backend with `type: Pool` holds up to 30 backends. Balancing is round-robin (default), **weighted**, or **priority-based** with weights inside each priority group. Lower-priority groups get traffic only when every backend in the higher group has its circuit breaker tripped. Balancing is approximate, because gateway instances don't synchronise.
- **Circuit breaker.** Each backend can have one rule: a failure condition (a count or percentage of failures in an `interval`, matching `statusCodeRanges` such as 429 and 500–599), a `tripDuration`, and **`acceptRetryAfter: true`**, which makes the breaker stay open for the backend's own `Retry-After` time. While a backend is tripped, the pool skips it; if every backend is tripped, APIM returns 503. Not available on the Consumption tier.
- **PTU spillover.** A provisioned deployment can spill overflow to a **Standard deployment of the same model and version in the same resource**, configured per deployment (`spilloverDeploymentName`) or per request (`x-ms-spillover-deployment` header; the deployment setting wins). It triggers on 429, on 400 for too-long context, and on 500/503. Responses carry `x-ms-spillover-from-deployment`, and spilled requests are billed at Standard rates.

The general circuit breaker pattern is in [Circuit breakers](#sd-resilience/h-circuit-breakers). What's different for LLMs:

- **Multi-region means data residency questions.** DocuMind's EU and UK customers have contracts about where processing happens. Sweden Central is fine for the EU Data Boundary customers; a US region wouldn't be. Make the pool per residency zone, not global.
- **Models must match.** Every backend in a pool should run the same model and version, or answers change depending on which region was free. Pin versions.
- **Prompt cache locality.** Spreading one tenant's traffic round-robin across five backends splits its prompt cache five ways. Priority routing (fill one backend first) keeps caches warm; session affinity helps too.
- **PTU for the baseline, Standard for the peaks.** A provisioned deployment gives predictable latency for the traffic you always have; the break-even is in [Provisioned vs pay-as-you-go, the break-even](#azure-tokens-cost/h-part-5-provisioned-vs-pay-as-you-go-the-break-even).

#### A real-life worked example: 09:00 with the pool

1. 09:00:10. Live traffic fills the PTU deployment in UK South. Requests beyond its capacity spill over to a Standard deployment of the same model and version in the same resource, billed at Standard rates.
2. 09:00:40. The spill capacity runs out too, and the PTU backend starts returning 429 with `Retry-After: 6`. After 3 failures in 10 seconds its breaker trips; with `acceptRetryAfter`, it stays open for the time the backend asked for.
3. With the only priority-1 backend tripped, APIM sends traffic to priority 2: 70% to UK South Standard, 30% to Sweden Central.
4. 09:00:47. The PTU breaker closes and traffic returns to it first.
5. The ingestion job, on its own API and batch deployment, never appears in this story.

Users see a slightly slower minute, not 40 minutes of failures.

> **Boundary check:** a pool spreads load across capacity you already have; it doesn't create quota. If every backend trips, APIM returns 503 and your degraded mode is all that's left. Cross-region backends also move processing to another region, which is a contract question before it's a configuration one.

**Edge cases and exceptions:**

- **Breakers that trip on the client's own errors.** A rule matching all 4xx would trip on a malformed request. Match 429 and 5xx only, as the Bicep sample does.
- **A slow backend isn't a failing backend.** A deployment answering in 30 seconds trips nothing. Combine breakers with timeouts, and watch latency by backend.
- **Spillover hides PTU sizing.** If a large share of traffic spills every day, the PTU is undersized, or the spill is your real baseline. Watch `x-ms-spillover-from-deployment` counts.

> **Mini-challenge:** Jayashree asks to add a US region to the pool "for extra headroom at 09:00". What's your answer?

<details><summary>Answer</summary>

Not in this pool. DocuMind's UK and EU customers have contracts about where processing happens, and Sweden Central is acceptable for EU Data Boundary customers while a US region wouldn't be. Make pools per residency zone. For more headroom, raise quota or PTU in permitted regions, move batch work off the live pool, and lower demand with routing and caching.

</details>

### Token limits per tenant

**In plain English:** give each tenant its own allowance of tokens per minute and per month at the gateway, so one tenant's burst can't use up everyone else's capacity.

**The everyday analogy:** a shared office printer with a page allowance per team. The marketing team's 500-page brochure job can't stop finance printing payslips. Where the analogy breaks: a printer counts pages exactly. The gateway estimates prompt tokens up front, and on streams it never sees exact counts.

The bulk-export tenant at 09:00 used a sixth of the quota because nothing stopped it. APIM's **`llm-token-limit`** policy enforces limits per **counter key**, which you set to the tenant ID:

- `tokens-per-minute` exceeded returns **429** (with a `Retry-After` header by default).
- `token-quota` with a `token-quota-period` (Hourly through Yearly) exceeded returns **403**. Use it for monthly plan allowances.
- `estimate-prompt-tokens` is required; streaming always uses estimates.
- Counters are per gateway, not global across a multi-region APIM deployment. v2 tiers use a token bucket; classic tiers use a sliding window.

This is [Unbounded Consumption](#sec-owasp-llm/h-llm10-unbounded-consumption) handled at the gateway: one tenant, user or runaway agent can't spend everyone else's capacity. DocuMind sets limits by plan (larger tenants get more), with a separate, lower limit for API-key style integrations and a separate batch product for exports.

**A real-life worked example.** With the policy in the implementation section (60,000 tokens per minute and 40 million a month per tenant), the bulk-export tenant's "summarise every contract" requests are about 8,000 tokens each (illustrative). That's 7 requests a minute before the eighth gets a 429 with `Retry-After`. The export slows down; the 1,400 agents don't notice. At 40 million a month, the same tenant could run about 5,000 such summaries before a 403 tells them to move the job to the batch product.

> **Boundary check:** per-tenant limits stop one tenant hurting others; they don't protect you from all tenants peaking together at 09:00. Counters are per gateway, so a multi-region APIM allows each region its own allowance. Limits set too low turn a growing customer into a support ticket.

**Edge cases and exceptions:**

- **One user inside a tenant.** A single runaway agent loop can burn a whole tenant's allowance. Add a second, smaller limit keyed on the user or the integration.
- **Estimates on streams.** Streaming responses use estimated counts, so a tenant can drift a little over its limit. Leave headroom, and reconcile with billing.

> **Mini-challenge:** a tenant complains they hit 403 on the 26th of the month. Their usage hasn't changed. What do you check?

<details><summary>Answer</summary>

Whether something on DocuMind's side increased tokens per question: a prompt change, more chunks, a new tool list, or a drop in the cached share that changes estimates. Then their own pattern: a new integration or loop. A 403 is the monthly quota, so the 80% usage alert should have warned their admin around the 20th; if it didn't, fix the alert too.

</details>

> **Interview tip:** "We rate-limit per tenant" isn't a complete answer. Say what the limit counts (tokens, not requests, because one request can be 100 tokens or 100,000), where it's enforced (the gateway, before the model), what the caller sees (429 with `Retry-After` for bursts, 403 for an exhausted quota) and how a tenant finds out before it happens (a usage dashboard and an alert at 80%).

### The cost dashboard

**In plain English:** break the bill down by tenant, feature, route and model, so every pound has an owner and every spike has a cause you can name.

**The everyday analogy:** a smart meter that shows each appliance instead of one number for the house. You find the old freezer in the garage in a week. Where the analogy breaks: appliances don't change behaviour when you deploy new code; prompts and routes do, so read the dashboard against your release history.

You can't cut what you can't see per tenant and per feature. APIM's **`llm-emit-token-metric`** policy sends prompt, completion and total token counts to Application Insights with up to 5 custom dimensions. DocuMind uses tenant, feature (support, contracts, search), route (lookup, explain, analysis), model and cache status.

Pradyumna's dashboard has six tiles that answer six questions:

| Tile | Question it answers | Alert when |
|---|---|---|
| Cost per answered question, by feature | Is a feature getting more expensive per use? | Up 20% week on week |
| Tokens by tenant, top 20 | Who's driving the bill? | A tenant above 80% of plan quota |
| Cached share of input tokens | Is prompt caching still working? | Drops below 40% after a deploy |
| Semantic cache hit rate | Is the answer cache earning its keep and staying safe? | Above 40% (suspicious) or below 10% |
| Reasoning tokens as share of output | Are we thinking too hard on easy questions? | Above 30% on the lookup route |
| 429 and 503 rate by backend | Are we short of capacity, and where? | Above 1% for 5 minutes |

Chargeback per tenant is covered in [Chargeback per tenant or team](#azure-tokens-cost/h-chargeback-per-tenant-or-team), and the gateway's role in it in [API Management: the cost referee](#azure-tokens-cost/h-api-management-the-cost-referee).

#### From £54,000 to about £16,000

With the dashboard in place, the team works down the list in order of pounds saved. All figures are illustrative monthly savings:

| Fix | Saving | Running total |
|---|---|---|
| Month 10 bill | | £54,000 |
| Route lookups to a small model; reasoning only on the analysis route | −£14,000 | £40,000 |
| Page images to the generator only for visual questions; describe each figure once, keyed on image hash | −£7,000 | £33,000 |
| Prompt caching: static content first, sorted tools, breakpoints on GPT-5.6+ | −£5,000 | £28,000 |
| Semantic cache on the support KB, keyed by tenant, ACL fingerprint and corpus version | −£4,000 | £24,000 |
| Stop retry waste: jitter, `Retry-After`, retry budget, failover | −£4,000 | £20,000 |
| Context diet: top 5 reranked chunks instead of 40, shorter answers | −£3,000 | £17,000 |
| Skip query rewriting for well-formed queries; planner only on multi-hop | −£1,000 | £16,000 |

```mermaid
pie title Month 12 AI bill, about £16,000 (illustrative)
  "Generation input tokens" : 6
  "Generation output and reasoning tokens" : 4
  "AI Search units and semantic ranker" : 3
  "Vision and visual reranking" : 1.5
  "Embeddings and cache lookups" : 1
  "Other" : 0.5
```

*Values are thousands of pounds. Usage kept growing over the same period; cost per answered question fell by about 75%.*

> **Mini-challenge:** after the fixes, the semantic cache hit rate for one tenant jumps from 20% to 65% overnight. Nobody changed the cache. What do you check first?
>
> <details><summary>Answer</summary>
>
> Whether the corpus version for that tenant stopped incrementing (an ingestion failure means no new versions, so old entries stay valid and keep matching), and whether the ACL fingerprint collapsed to one value (for example, a group lookup failing and returning an empty set for everyone, so all users share one partition). Both make the cache look healthier while it serves stale or over-shared answers. Then check the score threshold in the deployed policy. A jump that big is a correctness alarm, not a win.
>
> </details>

> **Boundary check:** a dashboard shows where the money goes, not whether it bought good answers. Cutting cost per question while accuracy slips is a false economy, so every saving in the table above shipped behind an evaluation run. Estimated cost from token metrics will also differ from the invoice; reconcile monthly.

**Edge cases and exceptions:**

- **Unattributed spend.** Calls that bypass APIM, such as an ingestion script with its own key, never reach the dashboard. Route every model call through the gateway, or tag it in your own spans.
- **Dimension sprawl.** The token-metric policy allows up to 5 custom dimensions. Spend them on tenant, feature, route, model and cache status, and keep user IDs out.

## Boundaries, trade-offs and anti-patterns

### When to use it

- **Multimodal ingestion** when a measurable share of failed questions needs an image or a recording. Measure first: DocuMind's was about a quarter of bad support answers.
- **Image descriptions (Option A)** as the default for figures, forms and screenshots, because they reuse your text pipeline, hybrid search and citations.
- **ColPali-style visual reranking** for a narrow, visual-heavy corpus (manuals, slide decks, engineering drawings) where descriptions miss detail.
- **Streaming** for every interactive answer longer than a sentence.
- **Prompt caching** always. Order the prompt static-first from day one; it costs nothing.
- **Semantic caching** for high-repeat, low-personalisation questions on a shared corpus: FAQs, policy questions, product information, with a tenant-and-ACL-aware key.
- **Routing** once you have enough traffic that the difference between a small and large model shows up on the bill, and enough labelled questions to check the small model is good enough.
- **Backend pools, circuit breakers and per-tenant limits** as soon as more than one customer shares a deployment.

### When NOT to use it

- **Don't send page images to the generator by default.** Image tokens are expensive; most questions are answered by text. Send images only for questions classified as visual.
- **Don't adopt multimodal embeddings just because they're new.** A second vector space means a second set of index fields, a second re-embedding project, and a fused ranking to tune.
- **Don't semantic-cache** conversational follow-ups, personalised answers, live data, tool results with side effects, or anything regulated where an answer must be generated from current sources each time (Mrunal's contract reviews).
- **Don't use a cascade** when most traffic escalates; you're paying twice. Route instead.
- **Don't use the model router** where you need a pinned, reviewable model per output, or when you depend on parameters it may drop.
- **Don't buy PTU** before you know your baseline; the break-even depends on steady usage.

### Hard boundaries and failure modes

| Boundary | What happens | What to do |
|---|---|---|
| Prompt under 1,024 tokens | Never cached | Accept it; don't pad |
| Anything variable in the first 1,024 tokens | Hit rate near zero | Static-first ordering, sorted tools, no timestamps up top |
| Cache fields on older models | HTTP 400 | Send breakpoint and TTL fields only to GPT-5.6+ deployments |
| `prompt_cache_key` above about 15 RPM per prefix-key pair (pre-GPT-5.6) | Hits start to miss | Spread keys, for example per tenant |
| Semantic cache `score-threshold` above about 0.2 | Wrong answers served | Start at 0.05; add exact-token guards |
| Semantic cache on Flash Optimized Redis | Doesn't work | Use a tier with the Search module |
| `vary-by` built from a client header | Tenant spoofing | Build from validated claims |
| Huge `Retry-After` on a 429 | Requests hang | Trip the breaker and fail over |
| All pool backends tripped | APIM returns 503 | A degraded mode: keyword search, cached answers, "busy" message |
| `llm-token-limit` counters are per gateway | Multi-region limits are approximate | Size limits per region, or accept the slack |
| Model router context window | The smallest model's window applies | Keep prompts within it, or use a fixed deployment |
| Model router and audio | Not supported | Transcribe first |
| ColPali storage | Hundreds of vectors per page | Use as a reranker on a narrow corpus, pool and quantize |
| Vision descriptions | Can hallucinate labels and values | Extraction with confidence for forms; keep the crop to show the source |

Anti-patterns DocuMind actually shipped at some point:

- **The single shared deployment.** Batch and live traffic competing for one quota.
- **Retrying at three layers.** SDK, Polly policy and APIM all retrying.
- **Caching answers with the tenant in a header.** Caught in review, never shipped, but close.
- **"Reasoning everywhere".** A reasoning model at medium effort for "what's the warranty period?".
- **Re-describing unchanged images** on every re-ingestion.

> **Mini-challenge:** Mrunal's contract reviews are expensive and repetitive: many tenants ask "flag the indemnity risks in this MSA". Which of this chapter's levers may you use, and which are off limits?

<details><summary>Answer</summary>

Prompt caching, yes: it reuses computation, never output. A fixed, pinned model per route, yes. The semantic answer cache, no: contract reviews are regulated, per-document and must be generated from current sources. The model router, no: the output must come from the same pinned model so it's reviewable. Batch scheduling for non-urgent reviews is a fair saving.

</details>

## Architecture decision matrix

**Multimodal retrieval options**

| | A · Describe as text | B · Multimodal embeddings | C · ColPali-style late interaction |
|---|---|---|---|
| What's stored | Text chunk per figure | One vector per image | Hundreds of patch vectors per page |
| Ingestion cost | Vision-model tokens per figure | Embedding call per image | GPU inference per page |
| Query cost | None extra | None extra | Visual model per query, image tokens at generation |
| Exact codes in images | Yes, if the describer wrote them | Weak | Often yes, through patches |
| Fine detail | Only what was described | Weak on dense diagrams | Strong |
| Works with BM25 and hybrid | Yes | No | No |
| Citations | Text plus crop | Crop | Page image |
| Fits AI Search natively | Yes | Yes (separate vector field) | As a reranker or separate engine |
| DocuMind's choice | Default everywhere | Not yet | Reranker for manuals only |

**Caching layers**

| Layer | What's reused | Saves | Correctness risk | Key must include |
|---|---|---|---|---|
| Prompt cache (provider) | Prefill computation of an identical prefix | Part of input cost and TTFT | None | Nothing; it's exact by design |
| Query-embedding cache | Vector for identical query text | One embedding call | None | Model and dimensions |
| Retrieval cache | Chunk IDs for a query | Search round trip | Stale or over-shared results | Tenant, ACL fingerprint, corpus version |
| Semantic answer cache | The whole answer | Everything | Leakage, staleness, near misses | Tenant, ACL fingerprint, corpus version, prompt and model version, language, exact identifiers |

**Resilience controls**

| Control | Layer | Protects against | Note |
|---|---|---|---|
| `Retry-After` plus jitter | Client or gateway, one only | Short throttling | Cap attempts by deadline |
| Circuit breaker with `acceptRetryAfter` | APIM backend | A backend out of capacity | One rule per backend |
| Priority and weight in a pool | APIM | Uneven capacity, regional failure | Keep pools per residency zone |
| PTU spillover | Azure OpenAI deployment | PTU saturation | Same model and version, same resource, Standard billing |
| `llm-token-limit` per tenant | APIM | Noisy neighbours, runaway agents | 429 for rate, 403 for quota |
| Separate batch deployment | Architecture | Batch competing with live | Schedule and cap it too |
| Degraded mode | App | Everything failing | Keyword search and cached answers |

> **Mini-challenge:** a new tenant's knowledge base is 90% scanned engineering drawings, and its users ask about part numbers on them. Which multimodal column, which caching layers, and which resilience controls would you start with?

<details><summary>Answer</summary>

Option A with descriptions that list every label and part number, because BM25 then finds exact codes, plus Option C as a reranker if evaluation shows descriptions miss detail. Prompt and query-embedding caches straight away; a retrieval or answer cache only once you know the questions repeat. Per-tenant token limits and a separate batch lane for the initial ingestion, so describing thousands of drawings never competes with live traffic.

</details>

**Routing approaches**

| | Hand-written router | Cascade | Foundry model router |
|---|---|---|---|
| Needs labelled data | Yes | A checker | No |
| Extra latency | Classifier call | A second call on escalation | Router overhead (check the current docs) |
| Determinism per route | High | Medium | Low; the chosen model varies |
| Best for | Known routes, compliance | Uncertain difficulty, low escalation rate | Varied traffic, no eval set yet |

## Python, C# and Azure implementation

All samples use managed identity, the v1 API (`https://<resource>.openai.azure.com/openai/v1/`, no `api-version`) and generic deployment names. Where an SDK method or property name might have moved, it's marked **shape only — check the current docs**.

### 1. Python: describe each figure once, keyed on its image hash

This is the ingestion side of Option A. Document Intelligence's layout model has already returned figures with page numbers and bounding regions (see [Data ingestion and layout-aware parsing](#rag-ingestion)); this step crops, deduplicates and describes them.

```python
import base64, hashlib, json
from azure.identity import DefaultAzureCredential, get_bearer_token_provider
from openai import OpenAI

credential = DefaultAzureCredential()  # ManagedIdentityCredential(client_id=...) in production
token_provider = get_bearer_token_provider(credential, "https://cognitiveservices.azure.com/.default")

client = OpenAI(
    base_url="https://<resource>.openai.azure.com/openai/v1/",
    api_key=token_provider,  # the v1 client accepts a token provider (shape only — check the current docs)
)

FIGURE_SCHEMA = {
    "type": "object",
    "additionalProperties": False,
    "required": ["kind", "caption", "description", "labels", "fields"],
    "properties": {
        "kind": {"type": "string", "enum": ["diagram", "form", "screenshot", "photo", "chart", "decorative"]},
        "caption": {"type": "string"},
        "description": {"type": "string"},
        "labels": {"type": "array", "items": {"type": "string"}},
        "fields": {
            "type": "array",
            "items": {
                "type": "object",
                "additionalProperties": False,
                "required": ["name", "value"],
                "properties": {"name": {"type": "string"}, "value": {"type": ["string", "null"]}},
            },
        },
    },
}

INSTRUCTIONS = (
    "You describe one figure from a technical or legal document for a search index. "
    "Copy every visible label, part number, error code and value exactly. "
    "Never infer values that are not visible. If text is unreadable, say 'unreadable'."
)

def describe_figure(png_bytes: bytes, doc_id: str, page: int, cache) -> dict:
    image_hash = hashlib.sha256(png_bytes).hexdigest()
    if (hit := cache.get(image_hash)) is not None:   # unchanged figure: no vision tokens spent
        return hit

    b64 = base64.b64encode(png_bytes).decode()
    resp = client.responses.create(
        model="<vision-capable-deployment>",            # a GPT-5.x or GPT-6.x deployment that accepts images
        instructions=INSTRUCTIONS,
        input=[{
            "role": "user",
            "content": [
                {"type": "input_text", "text": f"Document {doc_id}, page {page}."},
                {"type": "input_image", "image_url": f"data:image/png;base64,{b64}", "detail": "high"},
            ],
        }],
        text={"format": {"type": "json_schema", "name": "figure", "schema": FIGURE_SCHEMA, "strict": True}},
        reasoning={"effort": "low"},
        max_output_tokens=1200,
    )
    result = json.loads(resp.output_text)
    result["image_hash"] = image_hash
    cache.set(image_hash, result)
    return result
```

Notes:

- The cache is keyed on the **image hash**, not the document, so re-ingesting a document with one changed page re-describes one page. This change alone removed most of DocuMind's ingestion-side vision spend.
- Filter `kind == "decorative"` before indexing. A cheaper pre-filter on image size (tiny logos) avoids the call entirely.
- `strict: True` structured output needs every field in `required` and `additionalProperties: false` on every object; `value` uses `["string", "null"]` to emulate optional.
- The chunk you index is `caption + description + labels + fields` as text, with `doc_id`, `page`, `figure_id`, the crop's blob path, and the document's tenant and ACL fields projected onto it.

### 2. Python: stream the answer and measure TTFT

```python
import time

def answer_stream(question: str, chunks: list[dict], static_prefix: list[dict]):
    """Yields events for the UI. static_prefix holds tools, system prompt and examples, identical across requests."""
    t0 = time.perf_counter()
    ttft = None

    context = "\n\n".join(f"[{c['id']}] {c['text']}" for c in chunks)
    stream = client.responses.create(
        model="<chat-deployment>",
        input=static_prefix + [
            {"role": "user", "content": f"Sources:\n{context}\n\nQuestion: {question}"},
        ],
        reasoning={"effort": "low"},
        text={"verbosity": "low"},     # shape only — check the current docs for where verbosity sits
        max_output_tokens=600,
        stream=True,
    )

    for event in stream:
        if event.type == "response.output_text.delta":
            if ttft is None:
                ttft = time.perf_counter() - t0
                yield {"type": "metric", "ttft_ms": round(ttft * 1000)}
            yield {"type": "delta", "text": event.delta}
        elif event.type == "error":                       # errors can arrive mid-stream with HTTP 200
            yield {"type": "error", "message": "The answer stopped early. Please try again."}
            return
        elif event.type == "response.completed":
            usage = event.response.usage
            details = getattr(usage, "input_tokens_details", None)
            yield {
                "type": "done",
                "total_ms": round((time.perf_counter() - t0) * 1000),
                "input_tokens": usage.input_tokens,
                "cached_tokens": getattr(details, "cached_tokens", 0),
                "cache_write_tokens": getattr(details, "cache_write_tokens", 0),  # GPT-5.6+ (shape only — check the current docs)
                "output_tokens": usage.output_tokens,
            }
```

Log `ttft_ms`, `total_ms`, `cached_tokens` and `cache_write_tokens` on every request, as span attributes. They feed the dashboard tiles directly.

### 3. Python: explicit cache breakpoints on GPT-5.6 and later

On GPT-5.6+ deployments, you can mark where the shared prefix ends. The field names below come from the prompt caching page; **shape only — check the current docs** before relying on the exact nesting.

```python
def build_input(tenant_pack: str, history: list[dict], sources: str, question: str) -> list[dict]:
    return [
        {"role": "developer", "content": [
            {"type": "input_text", "text": SYSTEM_PROMPT_AND_EXAMPLES},            # identical for every tenant
            {"type": "input_text", "text": "", "prompt_cache_breakpoint": {"mode": "explicit"}},
        ]},
        {"role": "developer", "content": [
            {"type": "input_text", "text": tenant_pack},                            # identical within one tenant
            {"type": "input_text", "text": "", "prompt_cache_breakpoint": {"mode": "explicit"}},
        ]},
        *history,                                                                   # varies by conversation
        {"role": "user", "content": f"Sources:\n{sources}\n\nQuestion: {question}"},  # varies every time
    ]

resp = client.responses.create(
    model="<gpt-5.6-deployment>",
    tools=sorted(TOOLS, key=lambda t: t["name"]),   # stable order, or the prefix changes
    input=build_input(pack, history, sources, question),
    prompt_cache_options={"mode": "explicit", "ttl": "30m"},   # 12h only on Responses and Decisions APIs
)
```

Two cautions:

- Don't send these fields to a deployment older than GPT-5.6; it returns HTTP 400. Gate them on a per-deployment capability flag.
- A breakpoint after content that won't repeat within the TTL buys a cache write and no read. Watch `cache_write_tokens` against `cached_tokens` per breakpoint position.

### 4. Python: retries that honour Retry-After, with full jitter and a budget

```python
import random, time, threading
from collections import deque
from openai import RateLimitError, APIStatusError

class RetryBudget:
    """Allow retries only while they're under `ratio` of recent requests."""
    def __init__(self, ratio=0.1, window_s=60):
        self.ratio, self.window_s = ratio, window_s
        self.requests, self.retries = deque(), deque()
        self.lock = threading.Lock()

    def _trim(self, q, now):
        while q and now - q[0] > self.window_s:
            q.popleft()

    def record_request(self):
        with self.lock:
            now = time.monotonic(); self.requests.append(now); self._trim(self.requests, now)

    def can_retry(self) -> bool:
        with self.lock:
            now = time.monotonic(); self._trim(self.retries, now); self._trim(self.requests, now)
            if len(self.retries) < max(1, self.ratio * len(self.requests)):
                self.retries.append(now)
                return True
            return False

budget = RetryBudget()
MAX_HONOURED_RETRY_AFTER_S = 8      # longer than this means "this backend is out": fail over, don't wait

def call_with_retries(fn, deadline_s: float, base=0.5, cap=8.0, max_attempts=3):
    start = time.monotonic()
    for attempt in range(max_attempts):
        budget.record_request()
        try:
            return fn()
        except (RateLimitError, APIStatusError) as e:
            status = getattr(e, "status_code", None)
            if status not in (429, 500, 502, 503, 504) or attempt == max_attempts - 1:
                raise
            headers = getattr(getattr(e, "response", None), "headers", {}) or {}
            retry_after = headers.get("retry-after-ms")
            wait = float(retry_after) / 1000 if retry_after else float(headers.get("retry-after", 0) or 0)
            if wait > MAX_HONOURED_RETRY_AFTER_S:
                raise                                   # let the gateway or caller fail over
            if wait == 0:
                wait = random.uniform(0, min(cap, base * 2 ** attempt))   # full jitter
            if time.monotonic() - start + wait > deadline_s or not budget.can_retry():
                raise
            time.sleep(wait)

# Turn off the SDK's own retries so only this layer retries.
fast_client = client.with_options(max_retries=0)
```

If APIM already retries to another backend in the pool, keep client retries at one attempt at most. Retry at one layer.

> **Mini-challenge:** a teammate removes `fast_client = client.with_options(max_retries=0)` "because the SDK's retries are well tested". Nothing else changes. What happens during the next 429 burst?

<details><summary>Answer</summary>

Each attempt of `call_with_retries` now hides the SDK's own retries inside it, and APIM's backend retry sits above both. Three layers multiply: a burst turns into several times the calls this chapter planned for, and the retry budget no longer sees most of them. Keep the SDK at zero retries so the one layer you designed is the only one.

</details>

### 5. C#: a tenant-and-ACL-aware semantic cache key, and the lookup

This is the cache the copilot API uses for its retrieval and answer caches, independent of APIM, so the same rules apply in code. It uses Azure Managed Redis with the Search module (RediSearch). The NRedisStack query shapes are **shape only — check the current docs**.

```csharp
using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using NRedisStack.RedisStackCommands;
using NRedisStack.Search;
using StackExchange.Redis;

public sealed record CachePartition(
    string TenantId,        // from the validated token's claims, never a header
    string AclFingerprint,  // hash of the caller's effective groups for this index
    long CorpusVersion,     // bumped by ingestion on every committed change
    string PromptVersion,   // system prompt and model version
    string Language,
    string ExactTokens);    // identifiers that must match exactly, for example ERR-9042B

public static partial class SemanticCacheKeys
{
    [GeneratedRegex(@"\b(ERR-\d{4}[A-Z]?|[A-Z]{2,4}-\d{3,5}|\d+(\.\d+)+)\b")]
    private static partial Regex Identifiers();

    public static string AclFingerprint(IEnumerable<string> groupIdsRelevantToIndex)
    {
        var joined = string.Join('|', groupIdsRelevantToIndex.Order(StringComparer.Ordinal));
        return Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(joined)))[..16];
    }

    public static string ExactTokens(string question) =>
        string.Join(',', Identifiers().Matches(question).Select(m => m.Value.ToUpperInvariant())
                                      .Distinct().Order(StringComparer.Ordinal));

    public static string PartitionTag(CachePartition p)
    {
        var raw = $"{p.TenantId}|{p.AclFingerprint}|{p.CorpusVersion}|{p.PromptVersion}|{p.Language}|{p.ExactTokens}";
        return Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(raw)))[..24];
    }
}

public sealed class AnswerCache(IConnectionMultiplexer redis, float maxDistance = 0.05f)
{
    private readonly IDatabase _db = redis.GetDatabase();

    public async Task<string?> TryGetAsync(CachePartition p, float[] questionVector)
    {
        var tag = SemanticCacheKeys.PartitionTag(p);
        // KNN restricted to this exact partition first, then the vector match.
        var query = new Query($"(@partition:{{{tag}}})=>[KNN 1 @vec $v AS dist]")
            .AddParam("v", ToBytes(questionVector))
            .ReturnFields("answer", "dist")
            .Dialect(2);
        var result = await _db.FT().SearchAsync("idx:answers", query);   // shape only — check the current docs
        var doc = result.Documents.FirstOrDefault();
        if (doc is null) return null;
        return float.Parse(doc["dist"].ToString(), CultureInfo.InvariantCulture) <= maxDistance ? doc["answer"].ToString() : null;
    }

    public async Task StoreAsync(CachePartition p, float[] questionVector, string answer, bool allCitationsCacheable)
    {
        if (!allCitationsCacheable) return;       // never cache answers built on restricted or personal sources
        var key = $"ans:{SemanticCacheKeys.PartitionTag(p)}:{Guid.NewGuid():N}";
        await _db.HashSetAsync(key, [
            new("partition", SemanticCacheKeys.PartitionTag(p)),
            new("tenant", p.TenantId),             // kept for GDPR erasure and per-tenant purge
            new("vec", ToBytes(questionVector)),
            new("answer", answer)
        ]);
        await _db.KeyExpireAsync(key, TimeSpan.FromHours(24));   // safety net; the corpus version does the real invalidation
    }

    private static byte[] ToBytes(float[] v)
    {
        var bytes = new byte[v.Length * sizeof(float)];
        Buffer.BlockCopy(v, 0, bytes, 0, bytes.Length);
        return bytes;
    }
}
```

The index `idx:answers` is created once with a `TAG` field `partition`, a `TAG` field `tenant` and an HNSW `VECTOR` field `vec` with cosine distance and the embedding model's dimensions. Because the partition is a hash of everything that must match exactly, the vector search can never cross a tenant, an access scope or a corpus version.

### 6. APIM policy: tenant limits, semantic cache, pool and metrics

This policy runs on the chat API in `apim-documind`. Element and attribute names follow the policy reference pages; **shape only — check the current docs**, especially for expressions.

```xml
<policies>
  <inbound>
    <base />
    <!-- 1. Validate the caller's token; everything below trusts claims, not headers. -->
    <validate-azure-ad-token tenant-id="{{documind-entra-tenant}}" output-token-variable-name="jwt">
      <audiences><audience>api://documind-copilot</audience></audiences>
    </validate-azure-ad-token>
    <set-variable name="tenantId"
      value="@(((Jwt)context.Variables["jwt"]).Claims.GetValueOrDefault("documind_tenant", ""))" />

    <!-- 2. Per-tenant token limits: 429 on bursts, 403 when the monthly quota is spent. -->
    <llm-token-limit counter-key="@((string)context.Variables["tenantId"])"
                     tokens-per-minute="60000"
                     token-quota="40000000" token-quota-period="Monthly"
                     estimate-prompt-tokens="true"
                     remaining-tokens-variable-name="remainingTokens" />

    <!-- 3. Semantic cache, partitioned by tenant and by the ACL fingerprint the app computed and signed. -->
    <llm-semantic-cache-lookup score-threshold="0.05"
                               embeddings-backend-id="aoai-embeddings"
                               embeddings-backend-auth="system-assigned"
                               ignore-system-messages="true"
                               max-message-count="1">
      <vary-by>@((string)context.Variables["tenantId"])</vary-by>
      <vary-by>@(context.Request.Headers.GetValueOrDefault("x-documind-cache-partition", "none"))</vary-by>
    </llm-semantic-cache-lookup>

    <!-- 4. Send misses to the backend pool: PTU first, then Standard in two regions. -->
    <set-backend-service backend-id="aoai-uk-eu-pool" />
    <authentication-managed-identity resource="https://cognitiveservices.azure.com" />

    <!-- 5. Emit token metrics with dimensions for the cost dashboard. -->
    <llm-emit-token-metric namespace="documind">
      <dimension name="tenant" value="@((string)context.Variables["tenantId"])" />
      <dimension name="feature" value="@(context.Request.Headers.GetValueOrDefault("x-documind-feature", "unknown"))" />
      <dimension name="route" value="@(context.Request.Headers.GetValueOrDefault("x-documind-route", "unknown"))" />
      <dimension name="API ID" />
    </llm-emit-token-metric>
  </inbound>
  <backend>
    <!-- Retry once on another pool member; the client does not retry. -->
    <retry condition="@(context.Response.StatusCode == 429 || context.Response.StatusCode >= 500)"
           count="1" interval="0" first-fast-retry="true">
      <forward-request buffer-request-body="true" />
    </retry>
  </backend>
  <outbound>
    <base />
    <!-- Store only when the copilot API marked this request's context as cacheable. -->
    <choose>
      <when condition="@(context.Request.Headers.GetValueOrDefault("x-documind-cacheable", "false") == "true")">
        <llm-semantic-cache-store duration="3600" />
      </when>
    </choose>
  </outbound>
  <on-error><base /></on-error>
</policies>
```

The `x-documind-cache-partition` header carries the hashed ACL fingerprint and corpus version. APIM accepts it only because the copilot API, authenticated by its own managed identity, sets it; a policy fragment rejects the header from any other caller. The same caller sets `x-documind-cacheable: true` only when every chunk in the prompt is tenant-public, so answers built on restricted or personal sources are never stored.

### 7. Bicep: a backend pool with circuit breakers, priority and weight

API versions and property names are **shape only — check the current docs**.

```bicep
resource apim 'Microsoft.ApiManagement/service@2024-06-01-preview' existing = {
  name: 'apim-documind'
}

var breaker = {
  rules: [
    {
      name: 'aoai-throttle-or-fail'
      failureCondition: {
        count: 3
        interval: 'PT10S'
        statusCodeRanges: [ { min: 429, max: 429 }, { min: 500, max: 599 } ]
      }
      tripDuration: 'PT30S'
      acceptRetryAfter: true
    }
  ]
}

resource ptuUkSouth 'Microsoft.ApiManagement/service/backends@2024-06-01-preview' = {
  parent: apim
  name: 'aoai-uks-ptu'
  properties: {
    url: 'https://aoai-documind-uks.openai.azure.com/openai'
    protocol: 'http'
    circuitBreaker: breaker
  }
}

resource stdUkSouth 'Microsoft.ApiManagement/service/backends@2024-06-01-preview' = {
  parent: apim
  name: 'aoai-uks-std'
  properties: {
    url: 'https://aoai-documind-uks-std.openai.azure.com/openai'
    protocol: 'http'
    circuitBreaker: breaker
  }
}

resource stdSweden 'Microsoft.ApiManagement/service/backends@2024-06-01-preview' = {
  parent: apim
  name: 'aoai-swc-std'
  properties: {
    url: 'https://aoai-documind-swc.openai.azure.com/openai'
    protocol: 'http'
    circuitBreaker: breaker
  }
}

resource pool 'Microsoft.ApiManagement/service/backends@2024-06-01-preview' = {
  parent: apim
  name: 'aoai-uk-eu-pool'
  properties: {
    type: 'Pool'
    pool: {
      services: [
        { id: ptuUkSouth.id, priority: 1 }
        { id: stdUkSouth.id, priority: 2, weight: 70 }
        { id: stdSweden.id,  priority: 2, weight: 30 }
      ]
    }
  }
}
```

All three backends run the same model and version. The ingestion job uses a different API in APIM, pointing at a separate batch deployment, so it can never drain this pool.

### 8. C#: route by question type, then stream to the browser

A minimal ASP.NET Core endpoint on .NET 10. The classifier is a small model with structured output; the answer streams as server-sent events. The OpenAI .NET client's Responses types are **shape only — check the current docs**.

```csharp
using System.ClientModel.Primitives;
using Azure.Identity;
using OpenAI;
using OpenAI.Responses;

var builder = WebApplication.CreateBuilder(args);

var credential = builder.Environment.IsDevelopment()
    ? new DefaultAzureCredential()
    : (Azure.Core.TokenCredential)new ManagedIdentityCredential(
        ManagedIdentityId.FromUserAssignedClientId(builder.Configuration["Identity:ClientId"]!));

// Calls go through APIM, which holds the pool, limits and cache.
var openAi = new OpenAIClient(
    new BearerTokenPolicy(credential, "api://documind-copilot/.default"),
    new OpenAIClientOptions { Endpoint = new Uri("https://apim-documind.azure-api.net/openai/v1/") });

var routes = new Dictionary<string, (string Deployment, ResponseReasoningEffortLevel? Effort)>
{
    ["lookup"]   = ("<small-model-deployment>", null),
    ["explain"]  = ("<gpt-5.6-deployment>", ResponseReasoningEffortLevel.Low),
    ["analysis"] = ("<gpt-6.x-deployment>", ResponseReasoningEffortLevel.Medium),
};

var app = builder.Build();

app.MapPost("/ask", async (AskRequest req, HttpContext http, IRetriever retriever, IRouter router) =>
{
    http.Response.Headers.ContentType = "text/event-stream";
    http.Response.Headers.CacheControl = "no-cache";
    http.Response.Headers["X-Accel-Buffering"] = "no";            // stop proxy buffering

    // Retrieval and classification are independent: run them at the same time.
    var retrieveTask = retriever.RetrieveAsync(req.Question, http.User, top: 5);
    var routeTask = router.ClassifyAsync(req.Question);            // small model, cached by question hash
    await Task.WhenAll(retrieveTask, routeTask);

    await http.Response.WriteAsync($"event: status\ndata: Found {retrieveTask.Result.Count} sources\n\n");
    await http.Response.Body.FlushAsync();

    if (routeTask.Result == "out_of_scope")
    {
        await http.Response.WriteAsync("event: delta\ndata: I can only help with DocuMind product and policy questions.\n\n");
        return;
    }

    var (deployment, effort) = routes[routeTask.Result];
    var responses = openAi.GetOpenAIResponseClient(deployment);   // shape only — check the current docs

    var options = new ResponseCreationOptions { MaxOutputTokenCount = 600 };
    if (effort is not null) options.ReasoningOptions = new() { ReasoningEffortLevel = effort };

    var input = PromptBuilder.Build(retrieveTask.Result, req.Question);   // static prefix first
    await foreach (var update in responses.CreateResponseStreamingAsync(input, options, http.RequestAborted))
    {
        if (update is StreamingResponseOutputTextDeltaUpdate delta)
        {
            await http.Response.WriteAsync($"event: delta\ndata: {Sse.Escape(delta.Delta)}\n\n");
            await http.Response.Body.FlushAsync();
        }
    }

    await http.Response.WriteAsync($"event: citations\ndata: {Citations.Json(retrieveTask.Result)}\n\n");
});

app.Run();

public sealed record AskRequest(string Question);
```

Running retrieval and classification in parallel is worth about the whole classifier latency. The `X-Accel-Buffering` header and the explicit flushes are what stop a reverse proxy from holding the stream until the end.

### 9. KQL: the cost dashboard's top tiles

`llm-emit-token-metric` writes custom metrics to Application Insights. Table and column names depend on how metrics are exported to your workspace; **shape only — check the current docs**.

```kusto
// Tokens and estimated cost by tenant and feature, last 7 days.
let price_in_per_1k  = 0.0;   // fill from your own price sheet; never hard-code in code reviews
let price_out_per_1k = 0.0;
customMetrics
| where timestamp > ago(7d) and name in ("Prompt Tokens", "Completion Tokens")
| extend tenant  = tostring(customDimensions["tenant"]),
         feature = tostring(customDimensions["feature"]),
         route   = tostring(customDimensions["route"])
| summarize prompt = sumif(valueSum, name == "Prompt Tokens"),
            completion = sumif(valueSum, name == "Completion Tokens") by tenant, feature, route
| extend est_cost = prompt / 1000 * price_in_per_1k + completion / 1000 * price_out_per_1k
| top 20 by est_cost desc
```

```kusto
// Cached share of input tokens per deployment, from your app's own spans.
dependencies
| where timestamp > ago(1d) and type == "LLM"
| extend input = toint(customDimensions["input_tokens"]), cached = toint(customDimensions["cached_tokens"]),
         deployment = tostring(customDimensions["deployment"])
| summarize cached_share = round(100.0 * sum(cached) / sum(input), 1), p95_ttft_ms = percentile(toint(customDimensions["ttft_ms"]), 95)
    by deployment, bin(timestamp, 1h)
| render timechart
```

### Production checklist

- [ ] Every figure is classified at ingestion; decorative images are dropped; descriptions are keyed on image hash.
- [ ] Forms use extraction with confidence, not free-text description; the crop is stored and shown with the answer.
- [ ] Page images go to the generator only for questions classified as visual, with an explicit image-token budget.
- [ ] Audio is transcribed with diarisation and timestamps, redacted before indexing, and cited by time range.
- [ ] Every stage has a span; dashboards show p50, p95 and p99 for TTFT and total time, per route.
- [ ] Every interactive answer streams, with status events before the first token and citations at the end.
- [ ] Independent steps (retrieval, classification, permission lookup) run in parallel.
- [ ] Prompts are ordered static-first; tools are sorted; no timestamps or user data in the first 1,024 tokens.
- [ ] `cached_tokens` (and `cache_write_tokens` on GPT-5.6+) are logged; an alert fires if the cached share drops after a deploy.
- [ ] Cache breakpoint and TTL fields are sent only to deployments that support them.
- [ ] The semantic cache key includes tenant (from claims), ACL fingerprint, corpus version, prompt and model version, language and exact identifiers.
- [ ] Answers built on restricted, personal or live sources are never stored in the semantic cache.
- [ ] Semantic cache `score-threshold` starts at 0.05 and changes only with an evaluation run.
- [ ] Routing sends lookups to a small model; reasoning effort is set per route; the escalation rate is monitored.
- [ ] Retries happen at one layer, honour `Retry-After`, use full jitter, have a budget and respect the user's deadline.
- [ ] APIM fronts a backend pool per residency zone, with circuit breakers (`acceptRetryAfter: true`), PTU first and Standard spillover.
- [ ] Batch and ingestion traffic run on separate deployments and a separate APIM product.
- [ ] `llm-token-limit` is set per tenant, with an 80% usage alert to the tenant's admin.
- [ ] A degraded mode exists (keyword search plus cached answers) and is tested by tripping every backend in staging.
- [ ] The cost dashboard shows cost per answered question by feature, and someone owns it weekly.

## War stories

> **War story:** *The timestamp that cost £4,000 a month.* A team added "Current UTC time: 2026-…T09:14:07Z" as the first line of the system prompt so the model could answer "is the office open?". Their cached share of input tokens fell from 70% to 0% overnight, and their bill rose by about a fifth. Nobody connected the two for three weeks, because nothing logged `cached_tokens`. **Lesson:** dynamic values go at the end of the prompt, and the cached share is a metric with an alert, not a curiosity.

> **War story:** *The cache that knew too much.* A knowledge assistant added a semantic cache keyed on the question text only. Within one tenant, an HR manager asked about "the redundancy process for the Leeds team", which drew on a restricted HR folder. Two days later a team lead in Leeds asked "what's the redundancy process for Leeds?" and got the cached answer, citing documents they couldn't open. The cited links returned 403, which is how it was spotted. **Lesson:** a cache hit skips security trimming. Put the caller's access scope in the key, or don't cache answers built on restricted sources.

> **War story:** *Three layers of good intentions.* During a regional capacity incident, an app's SDK retried 3 times, its resilience pipeline retried 3 times, and the gateway retried 3 times. Each user question became up to 27 calls to a backend that was already throttling, and the gateway's per-subscription limit then throttled every other app sharing it. **Lesson:** decide which single layer owns retries, turn the others off, and give that layer a budget.

## Interview corner

**Q1. Your RAG system's p95 is 15 seconds. Where do you start?**

With a trace, not a guess. I'd break the p95 request into stages (query rewrite, embedding, search, rerank, permission lookup, any agentic hops, prefill and decode) and look at which ones are sequential for no reason. In DocuMind's case, retrieval was under a quarter of the time; the rest was extra LLM calls, retries and a reasoning model writing long answers. Then I'd separate TTFT from total time, stream the answer, parallelise independent steps, route simple questions to a small model and cut the context to the top 5 reranked chunks. The full walkthrough is [Q51 in Tier 3](#rag-interview-tier3/h-q51-the-support-copilot-s-p95-is-15-seconds-get-it-to-3-seconds-walk-me-through-it).

**Q2. How do you make a semantic cache safe in a multi-tenant system?**

Treat similarity as only part of the key. The exact part is the tenant from validated claims, a fingerprint of the caller's effective access for that index, a corpus version that ingestion bumps on every change, the prompt and model version, the language and any exact identifiers in the question. Answers built on restricted, personal or live data aren't cached at all. Start with a strict threshold, about 0.05 on APIM's distance scale, and treat a sudden jump in hit rate as an alarm. See [Q50](#rag-interview-tier3/h-q50-a-data-subject-asks-documind-to-erase-their-personal-data-where-does-it-live-and-how-do-you-erase-it-everywhere-including-indexes-caches-and-memory) for erasure across caches.

**Q3. What happens at 09:00 when every client gets a 429, and how do you design for it?**

Clients that retry on a fixed delay retry together, so the overload repeats every second. The fix is in layers: honour `Retry-After`, add full jitter, cap attempts by the user's deadline, keep a retry budget and retry at one layer. Structurally, put APIM in front of a pool with PTU first and Standard spillover, circuit breakers that accept `Retry-After`, per-tenant token limits, and a separate deployment for batch work. [Q52 in Tier 3](#rag-interview-tier3/h-q52-every-weekday-at-09-00-documind-gets-a-429-storm-fix-it-for-good) walks through the storm.

**Q4. When would you use ColPali-style retrieval rather than describing images as text?**

When the corpus is visually dense and the answers live in details a one-off description would miss: manuals, drawings, slide decks, forms. I'd still default to text descriptions for most figures, because they reuse hybrid search and citations, and use a late-interaction visual model as a reranker on a narrow corpus, because storing and serving hundreds of patch vectors per page is expensive.

**Q5. How do you cut an LLM bill by 70% without hurting quality?**

Measure per tenant, feature and route, then fix in order of pounds: route easy questions to a small model and keep reasoning for the hard route; stop sending images and extra chunks the answer doesn't need; order prompts for caching; add a safe semantic cache for repeated questions; stop paying for retries. Every change ships behind an evaluation run on a golden set. [Q54](#rag-interview-tier3/h-q54-the-token-bill-tripled-to-54-000-a-month-cut-it-by-70-without-hurting-answer-quality) has the full breakdown.

## Check your understanding

1. Which multimodal option reuses your whole text pipeline, including BM25 and citations?

<details><summary>Answer</summary>

Option A, describing each figure as text at ingestion and keying the description on the image hash so unchanged figures are never re-described.

</details>

2. What happens to the prompt cache if the first line of the system prompt is the current time?

<details><summary>Answer</summary>

Every prompt differs from its first tokens, so nothing is shared and `cached_tokens` falls to near zero. Dynamic values go at the end.

</details>

3. A semantic cache is keyed on the question embedding only. What can go wrong?

<details><summary>Answer</summary>

Cross-tenant leaks, users seeing answers built from documents they can't open, stale answers after a policy change, and near misses such as `ERR-9042B` matching `ERR-9042C`. The key needs tenant, ACL fingerprint, corpus version, prompt and model version, language and exact identifiers.

</details>

4. Your cascade escalates 40% of lookups. Keep it or change it?

<details><summary>Answer</summary>

Change it. Above about 20–30%, you pay for two calls too often and those users wait twice. Route those question types directly to the larger model.

</details>

5. A 429 arrives with `Retry-After: 86400`. Wait or fail over?

<details><summary>Answer</summary>

Fail over. A wait that long means the backend is out of quota. Let the breaker trip and the pool send traffic elsewhere, or show the degraded mode.

</details>

6. Why does the ingestion job get its own APIM API and deployment?

<details><summary>Answer</summary>

So batch work can never compete with live traffic for the same tokens-per-minute quota, which is exactly what turned month 10's 09:00 peak into a 40-minute storm.

</details>

## Key takeaways

1. **Multimodal starts with measurement.** Count the failed questions that need an image or a recording, then pick the cheapest design that answers them: descriptions by default, visual reranking for the narrow slice that needs it.
2. **Latency is a pipeline problem.** Trace every stage, split TTFT from total time, stream, parallelise, and remove LLM calls the user doesn't need.
3. **Prompt caching is free correctness-wise.** Static content first, sorted tools, no timestamps up top, and explicit breakpoints with a TTL on GPT-5.6+.
4. **Semantic caching is a security feature in disguise.** Tenant, ACL fingerprint and corpus version belong in the key, or the cache becomes a data leak.
5. **Route by difficulty.** Most questions are lookups. Reasoning effort is a per-route setting, not a global one.
6. **Design for 09:00.** `Retry-After`, full jitter, one retry layer, a budget, backend pools with circuit breakers, PTU with spillover, per-tenant token limits and a separate lane for batch work.
7. **Cost is a dashboard, not an invoice.** Cost per answered question, by tenant and feature, owned by a named person every week.

## Sources

- Faysse, Sibille, Wu, Omrani, Viaud et al., "ColPali: Efficient Document Retrieval with Vision Language Models", arXiv 2407.01449 (2024): https://arxiv.org/abs/2407.01449
- Khattab and Zaharia, "ColBERT: Efficient and Effective Passage Search via Contextualized Late Interaction over BERT", arXiv 2004.12832 (SIGIR 2020): https://arxiv.org/abs/2004.12832
- Santhanam, Khattab, Saad-Falcon, Potts and Zaharia, "ColBERTv2: Effective and Efficient Retrieval via Lightweight Late Interaction", arXiv 2112.01488: https://arxiv.org/abs/2112.01488
- Liu et al., "Lost in the Middle: How Language Models Use Long Contexts", arXiv 2307.03172: https://arxiv.org/abs/2307.03172
- Microsoft Learn, prompt caching: https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/prompt-caching
- Microsoft Learn, model router: https://learn.microsoft.com/en-us/azure/foundry/openai/concepts/model-router
- Microsoft Learn, reasoning models and parameters: https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/reasoning
- Microsoft Learn, Responses API: https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/responses
- Microsoft Learn, API version lifecycle and the v1 API: https://learn.microsoft.com/en-us/azure/foundry/openai/api-version-lifecycle
- Microsoft Learn, models sold directly by Azure (including Cohere Embed): https://learn.microsoft.com/en-us/azure/foundry/foundry-models/concepts/models-sold-directly-by-azure
- Microsoft Learn, Document Intelligence layout model: https://learn.microsoft.com/en-us/azure/ai-services/document-intelligence/prebuilt/layout
- Microsoft Learn, Content Understanding overview: https://learn.microsoft.com/en-us/azure/ai-services/content-understanding/overview
- Microsoft Learn, APIM backends, pools and circuit breakers: https://learn.microsoft.com/en-us/azure/api-management/backends
- Microsoft Learn, APIM `llm-token-limit` policy: https://learn.microsoft.com/en-us/azure/api-management/llm-token-limit-policy
- Microsoft Learn, APIM `llm-semantic-cache-lookup` policy: https://learn.microsoft.com/en-us/azure/api-management/llm-semantic-cache-lookup-policy
- Microsoft Learn, APIM AI gateway capabilities: https://learn.microsoft.com/azure/api-management/genai-gateway-capabilities
- Microsoft Learn, spillover traffic management for provisioned deployments: https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/spillover-traffic-management
- Microsoft Learn, Azure Managed Redis overview: https://learn.microsoft.com/en-us/azure/redis/overview
- OWASP, Top 10 for LLM Applications 2025: https://genai.owasp.org/llm-top-10/
