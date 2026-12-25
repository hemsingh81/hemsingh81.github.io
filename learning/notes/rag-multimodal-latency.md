---
title: Chapter 11 · Multimodal RAG, latency engineering and production resilience
track: RAG and LLM Applications
date: 2026-12-02
summary: How DocuMind made scanned forms, diagrams and call recordings searchable. It cut p95 latency (95 of 100 requests are faster) from 15 s to about 3 s. It survived the 09:00 storm of 429 errors. It cut a £54,000 monthly token bill to about £16,000. It used image descriptions, multimodal embeddings and ColPali-style visual retrieval. It also used streaming, two kinds of caching, model routing, retries with jitter (random delay), APIM backend pools and token limits per tenant.
---

Nine o'clock on a Monday. Everybody arrives in the same minute, and the building has one door. Nothing is broken, and still nobody gets in. After this chapter, you can keep an AI service fast and affordable in that minute. You can also teach it to use pictures and recorded calls.

## Learning objectives

After reading this page, you'll be able to:

- Choose a way to search images, scans and call recordings.
- Find where the waiting time goes and cut it.
- Use caching and model routing to lower cost.
- Handle rate limits with retries and backend pools.

## In short

By month 10, DocuMind finds the right text well:

- Hybrid search (keyword search plus meaning search) finds `ERR-9042B`.
- The reranker (a model that sorts results again) puts the right clause first.
- Security trimming (hiding what the user may not see) happens inside the query.
- The agent no longer loops.

The platform now fails in a different way. It is **slow, fragile and expensive**, and it still can't read a picture.

This chapter is about the final part of production RAG (retrieval-augmented generation: search first, then answer). These things decide whether people keep using the system after the demo.


1. **Multimodal RAG** (RAG over pictures and sound, not only text). A lot of real company knowledge isn't text. It's scanned forms, wiring diagrams, parts drawings, screenshots in support tickets and recorded calls. You have three ways to make it searchable:
   - **describe** each image as text at ingestion (when you load documents) and index the text;
   - turn images and text into vectors in **one multimodal vector space** (number lists you can compare);
   - search **page images directly** with a vision model in the style of **ColPali**, which matches words to parts of the page.

   Audio is transcribed (turned into text), with times.
2. **Latency engineering** (making it faster). A RAG answer needs six to ten network calls, one after another. You measure each step. You measure **time to first token (TTFT)**, the wait for the first word, separately from total time. You stream the answer (show it as it is written), run independent steps at the same time, and stop doing work the user can't see.
3. **Caching** (saving work to use again). With **prompt caching**, the provider reuses its work on the start of your prompt. It is almost free, if you put unchanging content first. With **semantic caching**, you reuse an old *answer* for a similar question. It saves far more. But it can leak data between tenants (customer companies) and serve old answers. To stop this, the cache key must include the tenant, what the caller may see and the document version.
4. **Routing and resilience** (surviving problems). Don't send every question to the most expensive reasoning model. Route (send) each question by how hard it is. Obey `Retry-After` (the service says how long to wait). Wait longer after each failure, with some randomness. Put **API Management** (APIM, a gateway) in front of several deployments. Give it circuit breakers (stop calling a failing backend), priorities and token limits per tenant.
5. **Cost.** Show tokens (pieces of words) per tenant, per feature and per model on a dashboard. Then cut the bill, biggest saving first.

Key facts to remember (as of December 2026):

- Prompt caching needs a prompt of **at least 1,024 tokens**. The first 1,024 tokens must be identical. Hits are reported in `cached_tokens`. From **GPT-5.6**, you can set **explicit breakpoints** (marks where the cached part ends). You can set a **TTL** (how long the cache lives) of `30m` (default) or `12h`. You'll also see a `cache_write_tokens` field, because saving to the cache can now be billed.
- APIM's `llm-semantic-cache-lookup` and `llm-semantic-cache-store` policies (gateway rules) need **Azure Managed Redis**, or another RediSearch-compatible cache. So the Flash Optimized tier does not work. `score-threshold` is a distance: **lower is stricter**. Start around 0.05.
- APIM backend pools (groups of servers) hold up to **30 backends**. They balance traffic in turn (round-robin), by weight or by priority. Their circuit breakers can obey `Retry-After`.
- The **model router** (GA, fully released, version `2025-11-18`) sends each text request to one model from a pool. It has Balanced, Quality and Cost modes. The `model` field tells you which model answered.

> 🔗 **Deep dive:** this chapter uses theory taught on other pages. Cache patterns, TTLs and stampedes (many requests missing the cache together) are in [Distributed caching](#sd-caching). Token buckets, retries, circuit breakers and load shedding (refusing extra work) are in [Rate limiting and fault tolerance](#sd-resilience). Token prices, image tokens and when reserved capacity pays off are in [Tokens and cost engineering](#azure-tokens-cost). Here you'll see what changes when the thing you cache, retry and limit is an LLM (large language model) call.

## Words you need

| Word | Simple meaning |
|---|---|
| Token | A piece of a word. Models read and bill in tokens. |
| Latency | How long you wait |
| p95 | 95 out of 100 requests are faster than this time |
| TTFT | Time to first token: the wait until the first word appears |
| Multimodal | Works with images and audio, not only text |
| Embedding | A list of numbers that stands for the meaning of something |
| Prompt cache | The provider reuses its work on an identical prompt start |
| Semantic cache | Reuses an old answer for a question with the same meaning |
| Tenant | One customer company on a shared system |
| ACL | Access control list: who may see what |
| HTTP 429 | The error "too many requests, try later" |
| Jitter | A small random delay, so clients don't all retry together |
| Circuit breaker | Stops calls to a failing service for a while |
| PTU | Provisioned throughput units: capacity you reserve and pay for |

## The production AI failure

Two minutes before nine, everything is green.

### Month 10, Monday 09:00: the storm

DocuMind's biggest support customer has 1,400 agents in two UK contact centres. Their shift starts at 09:00. At 08:58 they log in, open the support copilot (AI helper) and type their first question. Most questions are like "what's changed in the returns policy?" or "customer says sync stopped with ERR-9042B after the 4.2 update".

At 09:00:40, Manoj gets an alert on his phone. The `apim-documind` dashboard shows requests going from 30 a second to 410 a second in under a minute. Then the 429 errors ("too many requests") start.

At 09:03 Pankaj sends a message: "Copilot spinning for everyone on both floors. Customers on hold. Is it us?" Manoj types "yes" and then deletes it. He doesn't yet know which part is at fault. It could be the gateway, the model deployment, or the overnight job he thought had finished hours ago.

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
    Pankaj's team switches to the old keyword search
  section 10.10
    Manoj pauses the re-description job and traffic recovers
```

*Every part worked as it was set up. The setup expected the morning to look like the afternoon.*

The incident review finds four causes, all at the same time:

1. **One shared deployment for everything.** The ingestion job should run at night, but it ran late. It sends scanned pages to a vision model to describe them. It shared the tokens-per-minute quota (limit) with live chat. At 09:00 it was still running.
2. **Retries without jitter.** By default, the SDK (code library) retried after a short, fixed delay. Hundreds of clients failed in the same second and retried in the same second, again and again. Nobody read the `Retry-After` header.
3. **No limit per tenant.** One tenant's analysts ran a bulk "summarise every contract" export through the same API. Alone, it used a sixth of the quota.
4. **No failover** (switching to a backup). DocuMind had a second deployment in another region with spare capacity. Nothing sent traffic to it.

### The other three problems

The storm got attention because everyone saw it. The review finds three quieter problems that had grown for months.

**It can't read pictures.** Pankaj takes 200 support tickets that the copilot answered badly in month 9. Forty-one of them need information that exists only in an image:

- a wiring diagram in a product manual;
- a scanned warranty form with handwritten boxes;
- a screenshot of an error dialog attached to the ticket;
- a parts drawing where the answer is the label on an arrow.

Chapter 4's layout-aware parsing (reading a page and keeping its structure) is in [Data ingestion and layout-aware parsing](#rag-ingestion). It takes the *text* from those pages and marks the figures (pictures). But nothing was done with the figures. Another 12 tickets mention things said on recorded support calls. Those calls aren't indexed at all.

**It's slow.** On a normal afternoon, the support copilot's p95 end-to-end latency (full wait) is **15 seconds**. Pankaj's agents should finish each call in 6 minutes. They wait 15 seconds, three or four times a call, while the customer hears silence. So they quietly stopped using it.

**It's expensive.** The CFO (finance chief) sends the month-10 invoice to Manoj with one line: "Is this right?" The monthly AI bill was **£18,000** in month 1. It was **£54,000** in month 10 (illustrative figures).

Questions per working day grew about six times in that period, from about 20,000 to about 120,000. So growth explains part of it. But nobody can say which tenants, features and calls use the money, or why so much of it gives nothing back.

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

*Values are thousands of pounds. Retries during throttling (the service slowing you down) are included in the token slices. More than half of the bill is tokens that didn't change the answer.*

### What the incident review found

Vikram runs the review without blaming anyone. Nikhil put the ingestion job on the shared deployment, and he starts to say sorry. Manoj stops him: "The job was planned for 01:00. It ran late because the scanned batch was three times bigger than last month. Nothing stopped it competing with live traffic. That's a gap in the platform, not your mistake."

These are the findings, in the order you'll fix them:

| Finding | Symptom | Root cause |
|---|---|---|
| Images unreadable | 41 of 200 bad answers need a figure | Figures were found at ingestion, then thrown away |
| Calls not indexed | 12 of 200 bad answers need a call | No pipeline to transcribe calls |
| p95 of 15 s | Agents give up on the copilot | Steps run one by one. The screen does not stream. A reasoning model answers every question. |
| 429 storm at 09:00 | 18% failures for 40 minutes | Shared quota. Retries all at the same moment. No failover. No tenant limits. |
| Bill tripled | £54,000 against £18,000 | The same context sent again with no caching. Reasoning on FAQs. Page images in every prompt. |

> **Aha!** These five problems have one cause. The system was designed for one request at a time: "make *this* answer correct". Production is about **all** the requests together. What do thousands of them cost? How do they collide at 09:00? Which 80% are the same twenty questions?

## Under the hood

Here you work through new kinds of content, then speed, cost and failures. **Latency** means the time a person waits for an answer.

> [!IMPORTANT]
> Let only one layer retry. Retries at several layers multiply each other and make an overload worse.

### Multimodal RAG: three ways to search a picture

**In plain English:** some answers are in pictures and recordings, not text. To find them, you have three choices. Turn each picture into text once. Put pictures and text into one shared "meaning space". Or compare the question with the page images themselves every time someone asks.

Think of a library where a fifth of the books are photo albums. You have three options:

- **Write a short text under every photo** and put these texts in the catalogue. Search is cheap, but only as good as the texts.
- **Put photos and text on the same shelves, sorted by meaning.** A search for "fuse box" finds both the paragraph and the photo about fuse boxes.
- **Look at the pages themselves** each time someone asks. Compare the question with every part of every page.

These are the three multimodal retrieval (search) designs.

But a librarian can look at a photo and *see* it. Here, every option is a model's reading of pixels (picture dots). Each one can be sure and still wrong about a label it can't read well.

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

*All three start from the same pages. They differ in what is stored and what is compared when someone asks.*

#### Option A: describe images as text

At ingestion, Document Intelligence's layout model finds figures. It gives you each figure's page and position (see [Data ingestion and layout-aware parsing](#rag-ingestion) for parsing). You cut out each figure. You send it to a chat model that can see images, with a structured prompt. You store the result as a normal text chunk (piece):

- a one-sentence **caption** ("Wiring diagram for the DM-400 control board, rev C");
- a **detailed description** of the figure, with every visible label, part number and value;
- for forms, the **fields** as name and value pairs;
- **metadata** (data about the data): document ID, page, figure ID, the web address of the cut-out image, and the hash (fingerprint) of the image.

The chunk then goes through everything you already have:

- BM25 (keyword search) finds `R17` and `ERR-9042B` in the description.
- Vector (meaning) search finds "where does the brown wire go".
- Security trimming applies.
- Citations (source links) point to the page.

**Why it's usually the first choice:** it reuses the whole text pipeline. It costs nothing extra at query time. You can read the descriptions, so you can find errors.

**Where it fails:** the description is a one-time summary that loses detail. It is written before anyone asks a question. Someone may ask "what's the torque value next to bolt 6?" (torque: how hard to tighten).

If the description didn't mention bolt 6, the answer is gone. You also pay vision tokens for every figure at ingestion, even logos and decoration photos, unless you filter them out. This was a large part of the £10,000 of image tokens on DocuMind's month-10 bill.

The job described **unchanged** pages again every time a document was loaded again. Nobody saved the description under the image hash.

> **Watch out!** A vision model describing a page is generating text. It can hallucinate (invent) a value that isn't on the page, especially on bad scans. For forms and tables, use extraction with confidence scores instead of free text. Document Intelligence or Content Understanding can do this, with a confidence and source position for each field. Keep the cut-out image, so the answer can show the original.

#### Option B: multimodal embeddings

A multimodal embedding model puts images and text into **one vector space**. So the text "exploded view of the pump housing" lands near a picture of one. (An exploded view shows the parts pulled apart.) You embed the figure image directly and store its vector next to your text vectors. A normal vector query then finds both.

As of December 2026, the options in Foundry (Microsoft's AI platform) include:

- **Cohere `embed-v-4-0`** (GA, sold by Azure): text input up to 512 tokens, images up to 2 megapixels. Output is 256, 512, 1,024 or 1,536 dimensions (numbers per vector). It retires on 2027-06-01. Embed v5 replaces it.
- **Cohere Embed v5** (`-Fast` and `-Pro`, preview): accepts text, images, and text plus image joined together.
- AI Search's **Azure Vision multimodal embedding skill** (preview), for built-in vectorisation (making vectors).

**Why it helps:** nothing is lost in a summary at ingestion. Visual similarity works ("find diagrams that look like this one"). It's also cheaper at ingestion than calling a chat model for every figure.

**Where it fails:**

- One vector per image is too rough for a full diagram with 40 labels. Small text inside an image is often not captured well.
- BM25 can't see inside an image vector. So keyword search can't find exact codes in a diagram.
- You can't mix this space with your `text-embedding-3-large` vectors. A query must be embedded with the **same** model as the field it searches. If you use a multimodal model, you have two choices. Embed your text again with it too. Or keep two vector fields and join the results with RRF (Reciprocal Rank Fusion, merging two ranked lists). Chapter 6 explains the mixed-space trap in [Embeddings and vector index internals](#rag-embeddings-indexes).

#### Option C: ColPali-style visual retrieval

The most interesting design skips OCR (reading text from an image) and description completely. **ColPali** (Faysse et al., "ColPali: Efficient Document Retrieval with Vision Language Models", arXiv 2407.01449, 2024) gives each **page image** to a vision-language model.

It keeps one embedding per image **patch**. A patch is one small square in a grid across the page. A query becomes one vector per query token.

Scoring uses **late interaction** (compare query and page only at search time, piece by piece). The idea comes from **ColBERT** (Khattab and Zaharia, arXiv 2004.12832). For each query token, find the best-matching patch on the page (the maximum similarity). Then add those best scores up. That is called **MaxSim**.

```mermaid
flowchart TB
  Q["Query tokens<br/>torque, bolt, 6"] --> M1["For each query token<br/>find the most similar patch"]
  P["Page image split into<br/>about a thousand patches"] --> E["Vision-language model<br/>one vector per patch"]
  E --> M1
  M1 --> S["Sum of the best matches<br/>is the page score"]
  S --> R["Rank pages,<br/>send top pages as images<br/>to a vision-capable model"]
```

*Late interaction: the word "torque" can match the patch where "torque" is printed. "6" can match the patch with the bolt label, even if no OCR step ever read them.*

Compare them like this. Options A and B give every page **one summary card**. ColPali keeps a **magnifying glass**. When someone asks, every word in the question looks over the whole page for its best spot.

**Why it's powerful:** some documents are very visual (slides, manuals, forms, infographics). On these, the paper reports large search gains over OCR-plus-text pipelines. Ingestion is also much simpler. Layout, fonts, tables and diagrams all carry information.

**Where it fails, and why DocuMind doesn't use it for everything:**

- **Storage.** A page needs hundreds to over a thousand vectors, not one per chunk. For 50,000 PDFs at 30 pages each, that's about a billion small vectors before compression. The paper and later work use pooling (merging vectors) and quantization (storing smaller numbers) to shrink this. It is still far larger than a text index.
- **Serving.** MaxSim isn't a standard HNSW (fast vector index) query. At the time of writing, AI Search's vector search is single-vector HNSW or exhaustive KNN (compare with every vector). So you'd usually use ColPali as a **reranker** over a small set of candidates, or run a late-interaction engine yourself. Check the current docs for any multi-vector support in your store.
- **Model hosting.** You run the vision-language model yourself, on a GPU (graphics processor), for ingestion and for every query.
- **No keyword match, no text to quote.** The answer step needs a model that can see, to read the page image. This costs image tokens on every question (see [image tokens](#azure-tokens-cost/h-image-tokens-the-tile-calculator)).

Anjali tests all three on 300 questions with known answers, about manuals and forms. This is DocuMind's design:

- **Option A by default** for every figure, saved under the image hash. Decoration images are removed by size and by a cheap classifier (a small sorting model).
- **Option C as a second-step reranker** for one index only: product manuals, where diagrams hold the answer. Hybrid search returns the top 50 text chunks. The visual model scores their pages again. The top 3 page images go to the answer model **only when** the question is classed as visual.
- **Option B rejected for now.** The gain over A was small on their data, and it meant a second vector space.

> **Interview tip:** you may be asked "how would you do RAG over diagrams?". Don't start with the most advanced model. Say which questions fail today and what share of traffic they are. Say what each option costs at ingestion, at query time and in storage. Then suggest a cheap default, plus an expensive path for the part that needs it.

#### A real-life worked example: bolt 6 through all three options

A contact-centre agent asks: "What's the torque value next to bolt 6 on the DM-400 pump housing?" The answer is 12 Nm. It is printed next to an arrow in an exploded-view drawing.

| Option | What happens | Outcome |
|---|---|---|
| A · description | The description listed 31 labels. But it shortened the torque table to "torque values for bolts 1 to 8". | Search finds the right figure. The model can't answer from the text. |
| B · multimodal embedding | The question vector lands near the right drawing | Right page found. But one vector says nothing about bolt 6's value. The model still needs the image. |
| C · visual rerank | "torque", "bolt" and "6" each match patches near the arrow. The page scores highest. | The page image goes to a model that can see, which reads 12 Nm |

So DocuMind uses A to *find* the figure cheaply. It uses C, for manuals only, to *read* it when the question is visual. A better description prompt ("list every label with its value") would also have fixed this case. That is the cheaper fix, so try it first.

> **Boundary check:** multimodal search finds the right picture. It doesn't promise that the model reads it correctly. Small print on a blurry scan beats every option. The cost also moves. A pays once at ingestion. C pays on every visual question, in GPU time and image tokens. If only a very small percentage of failures need images, don't build any of this yet.

**Edge cases and exceptions:**

- **Figures split across pages.** A wiring diagram across two pages becomes two half-figures. Look for "continued" captions and describe the two together.
- **Rotated and tilted scans.** Wide drawings scanned sideways confuse both OCR and description models. Turn them the right way before cutting out.
- **Screenshots contain personal data.** A ticket screenshot can show a customer's email or account number. Redact (hide) it at ingestion, just like call transcripts.
- **Handwriting.** Handwritten boxes on warranty forms need extraction with a confidence score per field, not free text. A person checks low scores.

> **Mini-challenge:** Pankaj's 200 bad tickets include 41 that need an image and 12 that need a call recording. Anjali suggests Option C for *all* indexes. What would you ask before you agree?

<details><summary>Answer</summary>

Ask these things. What share of all traffic, not only of failures, is visual? Which indexes do the 41 come from?

What does C cost per page in storage, and per question in GPU time and image tokens? Most visual failures may be in product manuals. Then use C as a reranker on that one index, behind a "visual question" classifier.

That gets most of the gain. The 12 call questions need transcription. No image option helps with them.

</details>

#### Audio: transcripts are just documents with timestamps

Recorded support calls become searchable with **speech-to-text**. Add **speaker diarisation** (who spoke when) and **word-level timestamps** (a time for each word). Use an Azure speech-to-text or transcription model (check the current docs for which model names are GA in your region). Then treat the transcript (the written call) as a document:

- **Chunk by speaker turn and topic**, not by number of characters. A good chunk is "customer describes symptom, agent asks about firmware, customer answers". (Firmware is the software inside a device.)
- Keep `start_time` and `end_time` on every chunk. Then a citation says "call 88231, 04:12–05:03" and the screen can play that clip.
- **Redact personal data** before indexing. Calls contain names, addresses and sometimes card numbers read aloud. Redaction belongs in ingestion, not in the prompt.
- Store the **call's tenant and ACL** (who may see it) like any other document.

> **Watch out!** The model router only routes text. It doesn't support audio. If you planned to send audio through it, transcribe first.

### Latency anatomy: where the 15 seconds go

**In plain English:** the wait for an answer is the total of many small steps. Some steps wait for others for no good reason. You can't speed up what you haven't measured. So time every step first.

**An everyday example:** a one-hour flight takes four hours from your door to the other door. People talk about the flight. But the time goes on the taxi, check-in, security queue and boarding.

But airport queues come in a fixed order. In software, many steps can run at the same time. So the fix is often to change the order, not to speed up.

Before changing anything, Manoj measures every step with OpenTelemetry spans (timing records). He takes the p95 times, step by step, for a typical support question on a normal afternoon:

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

*Values are seconds. Only the bottom two slices are the "RAG" that the first test version was built around.*

You can see two things. First, **less than a quarter of the time is retrieval** (search). Most of it is LLM calls: one rewrites the query, one or more plan a second search, and then one writes the answer. For example, rewriting the question takes 1.8 s, and the search itself takes 1.4 s.

Second, **2.6 seconds is only waiting**: queues and retries caused by throttling, even on a quiet afternoon.

#### A real-life worked example: the critical path

Some steps need another step to finish first. Some don't. The critical path is the longest chain of steps that must wait for each other. Here are the illustrative p95s from the pie:

| Step | Depends on | Can run alongside |
|---|---|---|
| Query rewrite (1.8 s) | The question | Permission lookup |
| Permission lookup (0.4 s) | The user's identity | Rewrite, embedding |
| Query embedding (0.3 s) | The rewritten query | Permission lookup |
| Hybrid search and ranker (1.4 s) | Embedding and permissions | Nothing |

One after another, the first four take 3.9 s. Now run the permission lookup at the same time as the rewrite:

- The path is 1.8 + 0.3 + 1.4 = 3.5 s.
- That saves 0.4 s for free.

The bigger wins come from removing the rewrite and the second search for questions that don't need them. The fix list below does this.

> **Boundary check:** the p95s of separate steps don't add up exactly to the full p95. The slowest requests aren't slow at every step. Use the step times to decide where to look. Judge the fix by the full end-to-end p95 measured after it. Running steps together also has a cost. More calls at 09:00 means more load on the same quota.

**Edge cases and exceptions:**

- **Averages hide the problem.** A 2-second average can hide a 15-second p95. Report percentiles for each route ([Averages hide, percentiles show](#sre-kql/h-averages-hide-percentiles-show)).
- **Cold starts.** The first request on a new server copy pays for opening connections and getting a login token. Keep a minimum number of copies running and open connections before 09:00.
- **The browser is a step too.** TTFT at the API can be 1 s while the user waits 3 s. A proxy (a server in between) or a screen that waits for the whole JSON causes this. Measure at the screen as well as at the server.

> **Mini-challenge:** the fix list's "After" column adds up to about 3.35 s. But the page says "about 3 seconds" end to end and a p95 TTFT of about 1.1 s. Do these disagree?

<details><summary>Answer</summary>

No. Step p95s don't add up. Also, several steps no longer run on most requests.

Short queries skip the rewrite, and the second search runs only for multi-hop questions (needing several searches). So their p95 figures describe a small group of requests. The permission lookup also runs at the same time as retrieval.

The only number you can trust is the end-to-end p95 measured after the change.

</details>

#### TTFT vs total time

A call that writes an answer has two phases. Chapter 1 explains them fully ([How LLMs actually work](#rag-llm-internals)):

- **Prefill.** The model reads your whole prompt at once and builds its working memory for it (the KV cache). Its cost grows with **input tokens**. It ends when the first output token appears. That is **time to first token (TTFT)**.
- **Decode.** The model writes the answer one token at a time. Its cost grows with **output tokens**. Each token waits for the one before.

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

*Users judge speed by when the first words appear, not by when the answer ends.*

So you have two latency numbers, and you improve them in different ways:

| Metric | What it feels like | What drives it | Main levers |
|---|---|---|---|
| **TTFT** | "Is it working?" | Everything before writing, plus reading the input tokens | Fewer calls in a row, search steps at the same time, smaller prompt, prompt caching, a faster model |
| **Total time** | "Can I read the whole answer now?" | TTFT plus output tokens times the time per token | Shorter answers, less reasoning effort, a smaller model, `verbosity: low` |
| **Tokens per second** | How fast the text moves | Model size, how busy the deployment is | Model choice, PTU or Standard, region |

Reasoning models add a third phase in the middle. They use **reasoning tokens** (hidden thinking) before the first token you see. These tokens are billed as output and can add seconds to TTFT. A FAQ (common question) doesn't need them.

#### Streaming: the cheapest latency win there is

"So the answer is faster now?" Pankaj asks.

"Not at all," you say. "It still takes 3.5 seconds. But your agent starts to read after one."

That's the trick. Streaming makes the **wait** shorter, because the user starts reading after TTFT, not after total time. Here, the wait the user feels drops by 70%.

The API sends server-sent events (small messages on one open connection), and they go on to the browser. This, and Chapter 1's proxy trap (a server in between holds the text back), is in [Streaming, so users see words immediately](#azure-api-calls/h-part-5-streaming-so-users-see-words-immediately). Three details matter in production:

- **Show status before tokens.** While search runs, send events such as "Searching the knowledge base…" and "Found 5 sources". Users accept a wait when they can see progress.
- **Errors can arrive in the middle.** On the Responses API, a streaming error can arrive with HTTP 200 (success) and an `error` event. Your client must handle "the answer stopped halfway".
- **Citations at the end.** Stream the text. Then check that every quoted chunk ID was really in the context. Then send the citation list in the last event.

#### The fix list for latency

Here is what Manoj's team changes, step by step, and the illustrative p95 saving of each change:

| Stage | Before | Change | After |
|---|---|---|---|
| Query rewrite | 1.8 s LLM call on every question | Skip it for short, clear queries. Use a small model for the others. | 0.3 s |
| Second retrieval hop | 3.1 s, planner on every question | Use the planner only when a router says the question is multi-hop | 0.4 s at p95 |
| Retries and queues | 2.6 s | Separate deployments for batch and live, a backend pool with failover, PTU for the normal load | 0.2 s |
| Search and ranker | 1.4 s | Run text and vector queries in one hybrid call. Cache query embeddings. | 0.6 s |
| Permission lookup | 0.4 s | Cache the user's list of groups for 10 minutes | 0.05 s |
| Prefill | 1.7 s | 5 chunks, not 40. Cache the fixed start of the prompt. | 0.6 s |
| Decode | 3.5 s | Non-reasoning model for FAQs, `verbosity: low`, a limit on answer length | 1.2 s |

The result is a p95 of **about 3 seconds** end to end, with p95 TTFT **about 1.1 seconds** (illustrative). The rest of this section explains the two biggest tools: caching and routing.

> **Try this yourself:** take one slow trace (the step times of one request) from your own system. Write each step's time on a sticky note. Put the notes that **could run at the same time** side by side. The longest column is the fastest you can get. Most teams find two or three steps that wait for each other for no reason.

### Prompt caching and prefix caching

**In plain English:** many requests may start with exactly the same text. Then the provider can reuse its work on that start. You pay less and wait less. Only an identical start counts.

Every DocuMind request starts with the same 3,800 tokens: tool definitions, the system prompt, citation rules, a JSON schema (the required answer shape) and examples. The model reads them again every time. **Prompt caching** lets the provider skip that work, when the start of your prompt matches a recent one exactly.

Think of a coffee seller who sees you every morning. Your order always **starts** with "large oat flat white". So they start heating the milk before you finish talking. If you start with "today, maybe, something different…", they wait. Prompt caching only rewards **identical starts**.

But a seller remembers a regular customer for months. A prompt cache does not. It lives with one deployment. It ends after some minutes without use (or after your chosen TTL). A request sent to another backend starts with an empty cache.

These are the rules on Azure OpenAI (as of December 2026):

- The prompt must be **at least 1,024 tokens**. The **first 1,024 tokens must be identical** to a recent request.
- It's on by default for supported models.
- Hits are reported in `usage.prompt_tokens_details.cached_tokens` (Chat Completions) or `usage.input_tokens_details.cached_tokens` (Responses). Cached input tokens cost less (see [Tokens and cost engineering](#azure-tokens-cost) for how to read the price list). They are also faster to read.
- You can cache messages, images (with the same `detail` setting), tool definitions and the structured-output schema.
- Caches are never shared between Azure subscriptions.
- On **GPT-5.5 and earlier**, hits after the first 1,024 tokens come in steps of 128 tokens. Use `prompt_cache_key` to help send requests to the same server. One pair of start text and key may start to miss above about 15 requests per minute. The cache is kept `in_memory` (cleared after 5–10 minutes without use) or for `24h` (extended retention, on supported models).
- On **GPT-5.6 and later** (Standard pay-as-you-go), there is no 128-token rounding. Cache writes are reported in **`cache_write_tokens`** and can be charged (charges for 12-hour cache writes apply from 2026-11-01). You can also place **explicit breakpoints**:
  - add `prompt_cache_breakpoint: {"mode":"explicit"}` to a content block;
  - set `prompt_cache_options.mode` to `implicit` (default) or `explicit`;
  - set `prompt_cache_options.ttl` to `30m` (default) or `12h` (Responses and Decisions APIs only);
  - each request can create up to 4 new cache writes, and reads look at the latest 50 breakpoints;
  - older models return HTTP 400 (bad request) if you send these fields.
- On provisioned (PTU) deployments, cached tokens don't use PTU before GPT-6. GPT-6 counts cache reads and writes at adjusted weights (normalized weights).

One design rule follows: **order the prompt from the parts that never change to the parts that always change.**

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

*Everything above a breakpoint must be exactly the same, byte for byte, in all requests that should share it. Everything below it can change.*

These mistakes destroy the hit rate without any warning:

- **A time or request ID in the system prompt.** "Today is Monday 09:00:41" as the first line makes every prompt different. Put the date near the end. Or use only the day, after the unchanging block.
- **Tools in a random order.** Your code may build the tool list from a dictionary or a set. Then the order can change between processes. Sort it.
- **User data at the top.** A first line like "You are helping Pankaj of Tenant 4411" stops sharing, even inside one tenant. Move it below the unchanging block.
- **Chunks before instructions.** Some templates put the found text first "so the model reads it first". That puts the most changing content at the front. Chapter 3's layout ([Production prompt and context engineering](#rag-context-engineering)) also puts instructions first for this reason.
- **Short prompts.** A 900-token prompt is never cached. It's rarely worth making it longer. But it explains why the "cache hit rate" is zero on tiny requests.

A picture of this layout, with the cost maths, is in [Prompt caching layout, visually](#azure-tokens-cost/h-prompt-caching-layout-visually).

With these changes, the cached share of input tokens on DocuMind's support copilot goes from 4% to 61% (illustrative). A 6,000-token prompt may have 3,800 tokens that never change. Then most requests skip most of the reading work.

Here is that in money. We use the illustrative rates from [Chapter 1](#rag-llm-internals): input £2.00 per million tokens, cached input at 10% of that (**not real prices**):

| Per request | Uncached | 3,800-token prefix cached |
|---|---|---|
| Uncached input | 6,000 tokens: £0.0120 | 2,200 tokens: £0.0044 |
| Cached input | none | 3,800 tokens: £0.0008 |
| Input cost | **£0.0120** | **£0.0052** |

So each hit costs 57% less for input. With a 61% cached share over all traffic, the saving is smaller. But no answer changes.

> **Aha!** Prompt caching never changes the answer. It reuses the **work**, not the output. So it is the one cache with no risk of wrong answers. That's why you do it first.

> **Watch out!** With GPT-5.6 and later, cache writes can cost money. Don't put a breakpoint after content that is never used again (for example after the found chunks). You pay for a write and never get a read. Put breakpoints only after content you expect to see again within the TTL. Watch the ratio of `cached_tokens` to `cache_write_tokens`.

> **Boundary check:** prompt caching cuts the cost and time of reading the start of the prompt. It does nothing for output tokens, search or extra LLM calls. So it can't fix a slow pipeline alone. A hit is never promised. So never plan your capacity around an expected hit rate.

**Edge cases and exceptions:**

- **A new model starts with an empty cache.** Expect higher cost and TTFT for the first minutes after a switch. Don't compare dashboards across the change.
- **Pools split caches.** Sending requests to backends in turn builds the same cache on several backends. Priority routing, or a `prompt_cache_key` per tenant on older models, keeps hits together.
- **One busy key on older models.** Above about 15 requests per minute for one start-text and key pair, hits start to miss. Use more keys, for example one per tenant.
- **Images in the start.** An image matches only if the bytes and the `detail` setting are identical. Saving the same picture again in a new encoding breaks the match.

> **Mini-challenge:** after a release, the cached share on the support copilot falls from 61% to 9%. There is only one code change: the tool list is now built from a set of turned-on features per tenant. What happened?

<details><summary>Answer</summary>

Tool definitions are at the very start of the prompt. Building them from a set gives a different order in different processes. Each tenant also gets its own tool list, so tenants no longer share even the first block.

Sort the tools. Put the tools that all tenants have first. Place the first breakpoint after this shared block. Then watch the cached share recover on the dashboard.

</details>

### Semantic caching: reusing answers, carefully

**An everyday example:** a busy help desk keeps a sheet of answers to questions it gets fifty times a day. But the person reading the sheet knows who is asking and whether the sheet is old. A semantic cache knows neither, unless you put both into the key.

Prompt caching saves part of the reading work. A **semantic cache** (stored answers, matched by meaning) skips the whole pipeline. If a new question means the same as a recent one, it returns the stored answer. No other cache on this page saves so much per question, and none is so risky. On Monday morning, 1,400 agents ask about the new returns policy. That is really **one** question, asked 1,400 times.

How it works:

1. Turn the new question into an embedding.
2. Search a vector cache for an earlier question that is close enough (within a distance limit).
3. If found (a hit), return the stored answer. If not (a miss), run the full RAG pipeline and store the question vector with its answer.

APIM has this built in. The `llm-semantic-cache-lookup` policy runs in the inbound section (request coming in). The `llm-semantic-cache-store` policy runs in the outbound section (response going out). As of December 2026:

- The cache must be **Azure Managed Redis** or another RediSearch-compatible cache. The Flash Optimized tier has no vector search. So use Memory Optimized, Balanced or Compute Optimized.
- `score-threshold` goes from 0.0 to 1.0. It's a distance, so **lower means stricter**. Microsoft suggests starting around 0.05. Above 0.2, wrong matches are a real risk.
- It needs an embeddings backend (`embeddings-backend-id`). APIM calls it with its managed identity (a login with no password, `embeddings-backend-auth="system-assigned"`).
- **`vary-by`** splits the cache, for example per tenant or per user. `ignore-system-messages` is recommended, so a change in the system prompt doesn't split the cache.
- It works with Chat Completions and Responses (and some other providers' APIs on v2 tiers).

General cache theory (TTLs, removing old entries, stampedes) is in [Distributed caching](#sd-caching). Here are the special risks of caching **LLM answers**.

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

*The top half is about security and correct answers, not hit rates. Most teams tune the bottom half first and find the top half during an incident.*

**1. Cross-tenant leakage** (one company sees another's data). Tenant A asks "what's our notice period for suppliers?" and gets an answer from A's contracts.

Tenant B asks the same words. If the cache is not split by tenant, B gets A's answer, with A's clause numbers and maybe A's supplier names. This is a data breach.

Chapter 10's whole design (see [Conversational memory, multi-tenancy and security-trimmed RAG](#rag-memory-security)) is broken by one cache that forgot the tenant.

**2. ACL leakage inside one tenant.** Even inside one tenant, two users can see different documents. An HR manager's question uses a restricted folder.

A support agent asks the same question. The agent gets the HR-based answer from the cache. No search ever runs with the agent's permissions.

Security trimming happens in the search query, and **a cache hit skips the query.**

**3. Old answers (staleness).** The returns policy changes at 10:00. The cache gives the old policy until the entry ends. For example, at 10:05 an agent reads the old rule aloud to a customer. A TTL alone is the wrong tool, because the change can happen at any time.

**4. Near misses.** "How do I cancel my order?" and "How do I cancel my subscription?" have close embeddings but different answers. Product names, error codes and numbers cause this: `ERR-9042B` and `ERR-9042C` have almost the same embedding.

Two more risks:

- **Personal answers.** Never share an answer that contains the user's name, account details or chat history.
- **Poisoning.** A prompt injection (hidden bad instruction) may change an answer. If that answer is cached, everyone with a similar question gets it (see [LLM01 Prompt Injection](#sec-owasp-llm/h-llm01-prompt-injection)).

#### The cache key that makes it safe

The fix is to make the meaning match **only one part** of the key. A hit must also match exactly on everything that changes who may see the answer, or what the answer should be:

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

*The exact part decides who may share an answer. The embedding only decides which questions count as the same.*

- **Tenant ID** comes from a claim (a fact) in the checked login token. Never from a header that the client sets.
- **ACL fingerprint** is a hash of the sorted list of the caller's groups **that matter for this index**. If every user in the tenant can see the whole support knowledge base (KB), they all have the same fingerprint. So the hit rate stays high. If the index has restricted folders, users with different access never share entries. A cheaper way: cache only answers where **every quoted chunk is visible to the whole tenant**. Skip the cache for everything else.
- **Corpus version** is a counter per tenant and index. (A corpus is the set of documents.) It goes up each time ingestion saves a change. Old entries can't be reached any more, at once, with no deleting. This solves old answers without guessing a TTL. Still keep a TTL as a safety net.
- **Prompt and model version** stop a new system prompt or model being judged on answers from the old one.

For near misses, add an **exact-code check**. Use a regex (a text pattern) to take codes from the question: error codes, SKUs (product codes), clause numbers. Put them in the exact part of the key. Two questions with different error codes then never match, however close their embeddings are.

> **Watch out!** The gateway works out APIM's `vary-by` expression. Don't build it from a request header like `x-tenant-id`. Any caller can set that header to another tenant. Build it from claims in a token that APIM has checked. Or let your backend work out the key and send it in a header. APIM must accept that header only from your own app's identity.

Never cache these:

- chat turns that depend on history ("and what about the second one?");
- answers from tools that change things or read live data (order status, account balances);
- anything that content safety flagged;
- answers that quote restricted documents, unless the ACL fingerprint is in the key.

For DocuMind's support KB, **22%** of questions end up as hits (illustrative). Most come at the start of a shift and after product news. Each hit returns in about 80 ms instead of 3 seconds. It costs one embedding call instead of a full pipeline.

#### A real-life worked example: 09:00, one question, 1,400 times

The returns policy changed on Friday. Ingestion raised `support-kb`'s corpus version for the contact-centre tenant from 811 to 812. At 08:59, agents start to ask "what's changed in the returns policy?" in different words.

1. Every agent has the same ACL fingerprint for `support-kb`, and the same tenant, prompt version and language. So they all share one part of the cache.
2. The first question misses, because version 812 is new. It runs the full pipeline in about 3 seconds and is stored.
3. Questions within the 0.05 distance hit and return in about 80 ms. "What's changed in the warranty policy?" is further away. It misses and runs normally.
4. But 300 agents asked in the same two seconds, *before* the first answer was stored. All 300 missed, and all 300 ran the pipeline. This is a cache stampede.

The usual fix for step 4 is in [Stampede fixes](#sd-caching/h-stampede-fixes). For each question in each cache part, let one request do the work while the others wait a short time for its result. Also fill the cache with the top questions right after the corpus version goes up.

> **Boundary check:** a semantic cache gives up some freshness and exactness to save cost and time. It's safe only when the answer is the same for everyone who shares that cache part. Its hit rate depends on how often questions repeat. With very different contract questions, it may never even pay for its own embedding calls.

**Edge cases and exceptions:**

- **Put language in the key, not only in the vector.** Multilingual embeddings can place "Rückgaberecht" (German for right of return) near "returns policy". Without `Language` in the key, a German agent gets an English answer.
- **"Not" questions.** "Can I return opened items?" and "Can't I return opened items?" have close embeddings but may need a different answer style. Test such pairs when you choose the distance limit.
- **Deleting personal data.** Cached answers can contain personal data from a user's question. Keep the tenant tag on every entry, so you can delete entries per tenant or per user ([Chapter 10](#rag-memory-security)).

> **Mini-challenge:** a tenant limits its "pricing exceptions" folder to sales staff. Support agents and sales staff ask the same pricing question. How many cache parts does that create? Can a support agent ever get a sales answer?

<details><summary>Answer</summary>

At least two, because the two groups have different ACL fingerprints for that index. A support agent's lookup searches only the support part. So it can't hit a sales answer. With the cheaper way, answers that quote the restricted folder are not stored at all. In both cases, the search never crosses an access limit.

</details>

> **Aha!** There are cheaper, safer caches below the answer cache. A **query-embedding cache** stores the vector for the same text: no risk at all. A **retrieval cache** returns the same chunk IDs for the same query, tenant, ACL fingerprint and corpus version. It still runs the model, so it is safe for personal answers. And it saves the search call.

### When one tenant's writes empty a shared cache

A **noisy neighbour** is one customer whose load hurts the others who share a resource. In a shared cache, all tenants use the same memory. When it fills, the eviction policy removes keys to make room.

With LRU (least recently used), the newest writes look the most valuable. So if one tenant loads a huge archive, and DocuMind caches every result, those new entries push out other tenants' answers. Their hit ratio falls, more requests reach search and the model, and latency and cost rise for people who did nothing.

The maths is sharp. A hit ratio that drops from 90% to 70% triples the misses, from 10% to 30% of requests. These numbers are for illustration.

Protect the neighbours:

- **Don't cache during bulk work.** Fill the cache when a real user asks, not when a job imports.
- **Set an expiry** so unused entries leave on their own.
- **Limit each tenant** in your code: count its cached bytes or write rate, and stop writing above the limit. Redis won't divide memory between tenants for you.
- **Separate the heavy tenant** or the heavy workload onto its own cache.

Watch evicted keys, memory use and hit ratio for each tenant, not only the total. Then replay a large import in a test and confirm that another tenant's hit ratio stays steady.

### Model routing and cascading

**In plain English:** send easy questions to a small, fast, cheap model and hard ones to a big model. You can decide before (routing). Or you can try the small one first and move up when its answer fails a check (cascading).

DocuMind's month-9 version sent every question to a large reasoning model at medium effort. That's like sending every patient to the specialist doctor, even for a small cut. Most support questions are simple look-ups, such as "what's the warranty on the DM-400?".

The answer is in the top chunk, and any good model can read it out.

But a nurse at the door sees the patient. A router sees only one line of text. "Quick question about clause 14" can need two hours of analysis.

Two patterns fix this.

**Routing** decides before. A cheap classifier (a small model with structured output, or a fine-tuned one, trained for this job) labels each question. The label picks the model and settings:

| Route | Share of traffic (illustrative) | Model family | Settings |
|---|---|---|---|
| Lookup, single fact | 58% | Small, fast model (for example a GPT-5.4 mini-class deployment) | No reasoning or `none` where supported, `verbosity: low` |
| Explain or compare | 30% | Mid-tier flagship (for example GPT-5.6) | `reasoning_effort: low` |
| Multi-hop, analysis, contracts | 10% | Top flagship (for example GPT-6.x) | `medium` or higher, agentic retrieval |
| Out of scope or unsafe | 2% | No model call | Canned response |

**Cascading** decides after. Send the question to the small model first. Its answer may fail a check: weak search results, no citations, "I'm not sure", or broken JSON. Then send the question to the bigger model.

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

*Routing sends the hard 10% straight to the large model. Cascading catches the simple questions that were harder than they looked.*

Each has costs:

- Routing adds a classifier call (small, about 100–300 ms, and you can cache it for repeated questions). A wrong route lowers quality.
- Cascading costs **double waiting time** each time it moves up. If more than about 20–30% move up, you pay for two calls too often. For example, if 40 of 100 questions move up, 40 people have waited for the wrong model first. Route those questions directly.
- Both need a test set (questions with known answers) for each route. Then you know the small model is good enough for simple questions. That testing is in the [LLMOps and AI Evaluation track](#llmops-story). For now, a few hundred labelled questions per route is enough to decide.

#### A real-life worked example: what the route mix is worth

Give each route an illustrative cost per question: small model 1, mid-tier 5, top model with reasoning 20, fixed reply 0.

| Design | Calculation | Relative cost |
|---|---|---|
| Everything on the top flagship | 100% × 20 | 20 |
| The routing table above | 0.58 × 1 + 0.30 × 5 + 0.10 × 20 + 0.02 × 0 | about 4.1 |
| Plus a cascade escalating 15% of lookups | 4.1 + (0.58 × 0.15 × 20) | about 5.8 |

Routing cuts this illustrative cost by about 80%. A cascade on the simple route adds some cost back, and each moved question waits for two calls. So the review moved the types of question that moved up most often straight to the explain route.

> **Boundary check:** routing saves money only if the small model is good enough on its route. Prove this with a test set for each route, not with a demo. A wrong route fails quietly. A confident, weak answer to a hard question looks like success on every time and cost chart.

**Edge cases and exceptions:**

- **Follow-up questions change difficulty.** Turn 1 is a simple question. Turn 3, "so which of those applies to Scotland?", is a comparison. Classify each turn using the saved facts of the chat, not only the text.
- **The classifier can fail.** If it takes too long, pick a safe default route (the middle model), not the cheapest.
- **Changes after a launch.** A product announcement brings harder questions. Watch every week how often questions move up and how traffic splits across routes.

> **Mini-challenge:** after a new product launches, the share of simple questions that move up climbs from 12% to 35%. What does that tell you, and what do you change?

<details><summary>Answer</summary>

The new product's questions are harder than the classifier expects. Or the small model doesn't understand the product's words from the context alone. Above about 20–30%, the cascade pays for two calls too often.

Add the new product's question types to the classifier's training examples. Route them straight to the explain route. Then run the route tests again.

</details>

#### The Foundry model router

You don't have to write your own router. You can deploy the **model router**, which is itself a model you deploy. As of December 2026:

- Version `2025-11-18` is GA and the default. It routes across a pool of up to 45 models from several providers, including OpenAI, Microsoft AI, xAI, DeepSeek and Meta. Some partner models must be deployed in the same Foundry resource, or the router can't use them.
- **Routing modes:** Balanced (default; the cheapest model within about 1–2% of the best quality). Quality picks the best model, whatever the cost. Cost picks the cheapest within about 5–6%.
- It works on `/openai/v1/responses` and `/openai/v1/chat/completions`. The response's `model` field tells you which model answered. Log it.
- The usable context window (most text per request) is that of the **smallest** model in the pool. It routes **text only**. If the chosen model doesn't support an optional setting, the setting is dropped, unless you set `routing_config.require_parameters` (preview).
- These are in preview: auto mode, routing controls per request, session affinity (the same chat goes to the same model). Also "use my PTU deployments first".
- It isn't available in Azure Government.

Use it when you have no test data yet and want a sensible default. Also use it when your traffic is too varied for hand-written routes. Don't use it in these cases:

- You need the **same** behaviour every time on a route, for compliance (rules). Rekha's contract analysis must always use one fixed model, so its outputs can be reviewed.
- You depend on a setting that might be dropped.
- Your prompts are longer than the smallest model's window.

DocuMind uses its own router for the support copilot, because it already has labelled routes. It tries the model router for a new internal assistant that has no test data yet.

### 429s, Retry-After and backoff with jitter

**In plain English:** a 429 means "too busy, come back later". Wait as long as the service asks, plus a little random time, so clients don't all return together. Stop quickly when the wait is too long. Then a burst is a short problem, not an outage (service down).

**An everyday example:** a bakery with a long queue gives out tickets: "come back in six minutes". If every customer comes back at exactly the same moment, the queue is back. Spread them out and the bakers keep up.

But customers can see the queue. Your clients can't. They only have the status code, the header and your own limit on retries.

A **429 Too Many Requests** from Azure OpenAI means you hit the deployment's rate limit. The limit is tokens or requests per minute on Standard, or capacity on PTU. Your request is not wrong. The service asks you to slow down, and usually says for how long in the **`Retry-After`** header.

At 09:00 it was the classic **retry storm**:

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

*Retries at the same moment turn a short overload into a long one. The service never gets the quiet second it needs to recover.*

These are the rules. [Retries done right: backoff, jitter and budgets](#sd-resilience/h-retries-done-right-backoff-jitter-and-budgets) explains them in general:

1. **Obey `Retry-After`** when it is there. The service is telling you when capacity returns. (Some clients also see `retry-after-ms`; check what your deployment returns.)
2. When it isn't there, use **exponential backoff with full jitter**. Wait a random time between 0 and `min(cap, base × 2^attempt)`. The longest wait doubles each try, up to a cap. The randomness spreads clients out.
3. **Limit the tries and the total time.** Two or three retries, and never past the user's deadline. A support agent won't wait 41 seconds. Fail fast, show "busy, try again" and offer keyword search instead.
4. **Retry budgets.** Allow retries only while they are under, for example, 10% of requests in the last minute. When everything is failing, retrying everything makes it worse.
5. **Don't wait for a huge `Retry-After`.** Microsoft Learn warns that Azure OpenAI 429s can carry a very large `Retry-After`. It can be a day, for example, when a quota is used up. If it is more than a few seconds, treat it as "this backend is out". **Fail over**, don't wait.
6. **Retry in one layer only.** If APIM, the SDK and your code each try three times, one call becomes 27 calls.

> **Watch out!** With streamed answers, don't retry after the user has seen the first token, or the answer starts again. Retry freely before the first token. After it, show the error and let the user try again.

#### A real-life worked example: 400 clients, three policies

Four hundred agents' requests get a 429 in the same second (illustrative):

| Policy | When the retries arrive | What the deployment sees |
|---|---|---|
| Fixed 1 s delay (the month-10 default) | All 400 at exactly +1 s, then +2 s, and so on | The same spike every second, plus new questions |
| `Retry-After: 6`, obeyed exactly | All 400 at exactly +6 s | One quiet period, then the same spike |
| Full jitter, base 0.5 s, attempt 2 | Spread evenly over 0 to 2 s | About 200 a second instead of 400 at once |

The middle row is easy to miss. If everyone obeys `Retry-After` to the millisecond, they can all arrive together again. Add a small random extra wait. Let the retry budget refuse retries when most calls are failing.

> **Boundary check:** retries fix *short* overloads. They can't create capacity. If demand is over the quota for 40 minutes, retries only change the shape of the queue. A retry also costs tokens again if the first try was processed. So retry only calls that are safe to repeat.

**Edge cases and exceptions:**

- **Retry-After in milliseconds.** Some responses send `retry-after-ms`. Use it when it is there, as the code in the implementation section does.
- **429 from your own gateway.** An `llm-token-limit` 429 means *this tenant* is over its limit. Another backend won't help, so don't fail over. Show the tenant its limit.
- **Don't retry a 403** (not allowed). A used-up monthly token quota returns 403. Retrying only adds noise.

> **Mini-challenge:** at 09:00, the client obeys a `Retry-After` of 86,400 seconds by sleeping. What does the agent see, and what should the code do instead?

<details><summary>Answer</summary>

The agent sees a spinner until the request times out somewhere else. A worker thread stays stuck all that time. More than a few seconds means "this backend is out". Fail at once, so the gateway's pool or the caller can switch backends, or show keyword search instead. `MAX_HONOURED_RETRY_AFTER_S` does this in the Python sample.

</details>

### APIM backend pools, circuit breakers and PTU spillover

**In plain English:** put several model deployments behind the gateway, not one. Fill the cheapest reserved one first. Send the overflow to pay-as-you-go ones. Stop sending traffic to a failing deployment until it recovers.

**An everyday example:** when a hospital's emergency room is full, ambulances go to the next hospital until it opens again. Nobody keeps driving patients to the full one. But ambulance crews know where the next hospital is. Each APIM gateway instance (copy) decides alone, so balance between instances is only rough.

The real fix is to stop sending the app to **one** deployment. `apim-documind` becomes an **AI gateway** in front of a **backend pool**:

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

*Live chat uses the reserved capacity first. Extra traffic goes to Standard in two regions. It never shares quota with the ingestion job.*

This is how the parts work (as of December 2026):

- **Backend pool.** A backend with `type: Pool` holds up to 30 backends. It balances in turn (round-robin, the default), by **weight**, or by **priority** with weights inside each priority group. A lower-priority group gets traffic only when every backend in the higher group has a tripped (open) circuit breaker. Balance is only rough, because gateway instances don't share information.
- **Circuit breaker.** Each backend can have one rule. It has a failure condition: a count or percentage of failures in an `interval`, matching `statusCodeRanges` such as 429 and 500–599. It has a `tripDuration` (how long calls stop). With **`acceptRetryAfter: true`**, calls stay stopped for the backend's own `Retry-After` time. The pool skips a tripped backend. If all are tripped, APIM returns 503 (unavailable). Not available on the Consumption tier.
- **PTU spillover.** A provisioned deployment can send overflow to a **Standard deployment of the same model and version in the same resource**. You set it per deployment (`spilloverDeploymentName`) or per request (`x-ms-spillover-deployment` header; the deployment setting wins). It happens on 429, on 400 for too-long context, and on 500/503. Responses carry `x-ms-spillover-from-deployment`. Overflow requests are billed at Standard rates.

The general pattern is in [Circuit breakers](#sd-resilience/h-circuit-breakers). This is what's different for LLMs:

- **More regions raise data location questions.** DocuMind's EU and UK customers have contracts about where data is processed. Sweden Central is fine for EU Data Boundary customers (data stays in the EU). A US region isn't. Make one pool per location zone, not one global pool.
- **Models must match.** Every backend in a pool should run the same model and version. If not, answers change with the region that was free. Fix (pin) the versions.
- **Prompt cache location.** Sending one tenant's requests in turn to five backends splits its prompt cache five ways. Priority routing (fill one backend first) keeps caches warm. Session affinity helps too.
- **PTU for the normal load, Standard for the peaks.** Reserved capacity gives steady response times for the traffic you always have. When it pays off is in [Provisioned vs pay-as-you-go, the break-even](#azure-tokens-cost/h-part-5-provisioned-vs-pay-as-you-go-the-break-even).

#### A real-life worked example: 09:00 with the pool

1. 09:00:10. Live traffic fills the PTU deployment in UK South. Extra requests go to a Standard deployment of the same model and version in the same resource, billed at Standard rates.
2. 09:00:40. The overflow capacity is full too, and the PTU backend returns 429 with `Retry-After: 6`. After 3 failures in 10 seconds its breaker trips. With `acceptRetryAfter`, it stays open for the time the backend asked for.
3. The only priority-1 backend is tripped. So APIM sends traffic to priority 2: 70% to UK South Standard, 30% to Sweden Central.
4. 09:00:47. The PTU breaker closes and traffic goes back to it first.
5. The ingestion job has its own API and batch deployment, so it plays no part here.

Users see one slightly slower minute, not 40 minutes of failures.

> **Boundary check:** a pool spreads load over capacity you already have. It doesn't create quota. If every backend trips, APIM returns 503, and only your backup mode (degraded mode) is left. A backend in another region also moves processing there. For example, when UK South is full, a UK agent's question can be processed in Sweden. Check the contracts before the settings.

**Edge cases and exceptions:**

- **Breakers that trip on the client's own errors.** A rule that matches all 4xx codes would trip on a badly formed request. Match only 429 and 5xx, as the Bicep sample does.
- **A slow backend is not a failing backend.** A deployment that answers in 30 seconds trips nothing. Use time limits together with breakers, and watch the time for each backend.
- **Spillover hides wrong PTU size.** If a large share of traffic overflows every day, the PTU is too small, or the overflow is your real normal load. Count `x-ms-spillover-from-deployment`.

> **Mini-challenge:** Sunita asks to add a US region to the pool "for extra headroom at 09:00" (spare capacity). What's your answer?

<details><summary>Answer</summary>

Not in this pool. DocuMind's UK and EU customers have contracts about where data is processed. Sweden Central is fine for EU Data Boundary customers, but a US region isn't.

Make pools per location zone. For more spare capacity, raise quota or PTU in allowed regions. Move batch work off the live pool. Lower demand with routing and caching.

</details>

### Keeping search up when a region fails

A pool of model deployments is no help if the search index is gone. Azure AI Search (Microsoft Learn also calls it Foundry IQ) runs in **one region**. It does not copy indexes to another region or fail over (switch) for you.

**The everyday analogy:** a shop with one stockroom can have many tills. If the stockroom floods, extra tills don't help.

Start by separating the two kinds of failure.

| Failure | What protects you | Who does it |
|---|---|---|
| One machine or one zone (a separate data centre) | Two or more replicas (copies) in a region with zones | You set the replicas, Azure places them |
| A whole region | A second search service in another region | You build it, fill it and switch to it |
| A deleted or damaged index | Your source data and a tested rebuild | You |

The service has no built-in backup. So the index must be something you can always rebuild from the source. For a second region, DocuMind would do this:

1. Create the same index definition in both services, from code.
2. Feed both from the same ingestion events, or run an indexer (a scheduled loader) in each.
3. Compare document counts and a few test queries every day.
4. Put the search address behind one setting, or a router such as Azure Front Door.
5. Practise the switch, and time it.

Embeddings need a plan too. If queries are turned into vectors by one model deployment, the second region needs the same model and version. A search that uses a built-in vectorizer fails completely when that model can't answer. It does not drop back to keyword search by itself.

For illustration, suppose a full rebuild of 40 million chunks takes two days. A contract promise to be back in one hour then needs a warm second index. A promise of three days may not.

**When to use it:** when the business has agreed a recovery time shorter than your rebuild time. **When not to:** an internal tool that can wait. A second service costs roughly as much again, and doubles the things to keep in step. Check data-location contracts before you choose the second region.

**The mistake people make** is to add replicas and call it disaster recovery. Replicas share the region. They also copy your mistakes: delete an index, and every replica loses it.

### Token limits per tenant

**In plain English:** at the gateway, give each tenant its own token limit per minute and per month. Then one tenant's burst can't use up everyone else's capacity.

**An everyday example:** a shared office printer with a page limit per team. The marketing team's 500-page job can't stop the finance team printing payslips. But a printer counts pages exactly. The gateway only estimates the prompt tokens at the start. On streams it never sees exact counts.

At 09:00, the tenant doing the bulk export used a sixth of the quota, because nothing stopped it. APIM's **`llm-token-limit`** policy sets limits per **counter key**. You set the key to the tenant ID:

- Going over `tokens-per-minute` returns **429** (with a `Retry-After` header by default).
- Going over `token-quota` for a `token-quota-period` (Hourly to Yearly) returns **403**. Use it for monthly plan limits.
- `estimate-prompt-tokens` is required. Streaming always uses estimates.
- Each gateway counts alone, not across all regions of an APIM deployment. v2 tiers use a token bucket (a store of tokens that refills). Classic tiers use a sliding window (a moving time period).

This handles [Unbounded Consumption](#sec-owasp-llm/h-llm10-unbounded-consumption) (no limit on use) at the gateway. One tenant, user or out-of-control agent can't use up everyone else's capacity. DocuMind sets limits by plan (larger tenants get more). API-key style connections get a separate, lower limit. Exports go to a separate batch product.

**A real-life worked example.** The policy in the implementation section gives each tenant 60,000 tokens per minute and 40 million a month. Each request of the "summarise every contract" export is about 8,000 tokens (illustrative). So it gets 7 requests a minute. The eighth gets a 429 with `Retry-After`. The export slows down, and the 1,400 agents don't notice. In a month, 40 million tokens is about 5,000 such summaries. After that, a 403 tells the tenant to move the job to the batch product.

> **Boundary check:** limits per tenant stop one tenant hurting others. They don't protect you when all tenants peak together at 09:00. Each gateway counts alone, so with APIM in several regions, each region gives its own allowance. Limits set too low turn a growing customer into a support ticket.

**Edge cases and exceptions:**

- **One user inside a tenant.** One agent stuck in a loop can use a whole tenant's allowance. Add a second, smaller limit for each user or connection.
- **Estimates on streams.** Streaming uses estimated counts, so a tenant can go a little over its limit. Keep some spare, and check against the bill.

> **Mini-challenge:** a tenant complains that they got 403 on the 26th of the month. Their use hasn't changed. What do you check?

<details><summary>Answer</summary>

First, check whether something on DocuMind's side added tokens per question. It could be a prompt change, more chunks, a new tool list, or a lower cached share that changes estimates. Then check the tenant's own pattern, such as a new connection or a loop.

A 403 means the monthly quota. So the 80% use alert should have warned their admin around the 20th. If it didn't, fix the alert too.

</details>

> **Interview tip:** "We rate-limit per tenant" isn't a full answer. Say these four things. What the limit counts: tokens, not requests, because one request can be 100 tokens or 100,000. Where it is checked: the gateway, before the model. What the caller sees: 429 with `Retry-After` for bursts, 403 for a used-up quota. How a tenant learns before it happens: a usage dashboard and an alert at 80%.

### The cost dashboard

"Which customer costs us the most?" Sunita asks.

"I can tell you which month," Manoj says.

That's the problem in one line. Split the bill by tenant, feature, route and model. Then every pound has an owner, and you can name the cause of every jump.

**An everyday example:** a smart electricity meter that shows each machine, not one number for the house. In a week you find the old freezer in the garage. But machines don't change when you release new code. Prompts and routes do, so compare the dashboard with your release dates.

You can't cut what you can't see per tenant and per feature. APIM's **`llm-emit-token-metric`** policy sends prompt, completion and total token counts to Application Insights (Azure monitoring), with up to 5 custom dimensions (labels). DocuMind uses tenant, feature (support, contracts, search), route (lookup, explain, analysis), model and cache status.

Manoj's dashboard has six panels that answer six questions:

| Tile | Question it answers | Alert when |
|---|---|---|
| Cost per answered question, by feature | Is a feature getting more expensive per use? | Up 20% week on week |
| Tokens by tenant, top 20 | Who causes most of the bill? | A tenant above 80% of its plan quota |
| Cached share of input tokens | Is prompt caching still working? | Falls below 40% after a release |
| Semantic cache hit rate | Is the answer cache worth it, and still safe? | Above 40% (suspicious) or below 10% |
| Reasoning tokens as share of output | Do we think too hard about easy questions? | Above 30% on the lookup route |
| 429 and 503 rate by backend | Are we short of capacity, and where? | Above 1% for 5 minutes |

Charging each tenant for its own use (chargeback) is in [Chargeback per tenant or team](#azure-tokens-cost/h-chargeback-per-tenant-or-team). The gateway's role is in [API Management: the cost referee](#azure-tokens-cost/h-api-management-the-cost-referee).

#### From £54,000 to about £16,000

With the dashboard ready, the team fixes the biggest savings first. All figures are illustrative savings per month:

| Fix | Saving | Running total |
|---|---|---|
| Month 10 bill | | £54,000 |
| Send simple questions to a small model. Use reasoning only on the analysis route. | −£14,000 | £40,000 |
| Send page images to the model only for visual questions. Describe each figure once, saved under the image hash. | −£7,000 | £33,000 |
| Prompt caching: unchanging content first, sorted tools, breakpoints on GPT-5.6+ | −£5,000 | £28,000 |
| Semantic cache on the support KB, keyed by tenant, ACL fingerprint and corpus version | −£4,000 | £24,000 |
| Stop wasted retries: jitter, `Retry-After`, retry budget, failover | −£4,000 | £20,000 |
| Less context: top 5 reranked chunks instead of 40, shorter answers | −£3,000 | £17,000 |
| Skip query rewriting for clear queries. Use the planner only for multi-hop. | −£1,000 | £16,000 |

```mermaid
pie title Month 12 AI bill, about £16,000 (illustrative)
  "Generation input tokens" : 6
  "Generation output and reasoning tokens" : 4
  "AI Search units and semantic ranker" : 3
  "Vision and visual reranking" : 1.5
  "Embeddings and cache lookups" : 1
  "Other" : 0.5
```

*Values are thousands of pounds. Use kept growing in the same period. Cost per answered question fell by about 75%.*

> **Mini-challenge:** after the fixes, one tenant's semantic cache hit rate jumps from 20% to 65% in one night. Nobody changed the cache. What do you check first?
>
> <details><summary>Answer</summary>
>
> First, check whether that tenant's corpus version stopped going up. If ingestion fails, no new versions appear, so old entries stay valid and keep matching. Second, check whether the ACL fingerprint became one value for everyone. For example, a group lookup fails and returns an empty list, so all users share one cache part. In both cases the cache looks better while it gives old or over-shared answers. Then check the score threshold in the live policy. A jump that big is a warning about wrong answers, not a win.
>
> </details>

> **Boundary check:** a dashboard shows where the money goes, not whether it bought good answers. Saving money while accuracy drops is not a real saving. So every saving in the table above was released only after a quality test run. Cost estimated from token counts will also differ from the invoice. Compare them every month.

**Edge cases and exceptions:**

- **Spend with no owner.** Some calls don't go through APIM, such as an ingestion script with its own key. They never reach the dashboard. Send every model call through the gateway, or label it in your own timing records.
- **Too many labels.** The token-metric policy allows up to 5 custom dimensions. Use them for tenant, feature, route, model and cache status. Leave out user IDs.

## Boundaries, trade-offs and anti-patterns

Each of these tools is right for some traffic and wrong for other traffic. Pankaj's daily questions and Rekha's contracts are the two ends.

### When to use it

"What can I switch on tomorrow?" Manoj asks.

"Streaming and prompt caching," you say. "For all the others, bring me a number first. How often does the question repeat? How many go to the big model?"

- **Multimodal ingestion** when a clear share of failed questions needs an image or a recording. Measure first. For DocuMind it was about a quarter of bad support answers.
- **Image descriptions (Option A)** as the default for figures, forms and screenshots. They reuse your text pipeline, hybrid search and citations.
- **ColPali-style visual reranking** for a small, very visual set of documents (manuals, slide decks, engineering drawings) where descriptions miss detail.
- **Streaming** for every live answer longer than a sentence.
- **Prompt caching** always. Put unchanging content first from day one. It costs nothing.
- **Semantic caching** for questions that repeat often, are not personal and use shared documents: FAQs, policy questions, product information. The key must include tenant and ACL.
- **Routing** when you have enough traffic to see the price difference between small and large models on the bill. You also need enough labelled questions to check the small model is good enough.
- **Backend pools, circuit breakers and limits per tenant** as soon as more than one customer shares a deployment.

### When NOT to use it

"The answer cache skips the whole pipeline," Manoj says. "Why not for contracts too?"

"Because my answer must come from this contract, as it is today," Rekha says. "Not from a similar one last week."

- **Don't send page images to the model by default.** Image tokens are expensive, and text answers most questions. Send images only for visual questions.
- **Don't use multimodal embeddings only because they're new.** A second vector space means more index fields, another embedding project, and a combined ranking to tune.
- **Don't use a semantic cache** for follow-up questions, personal answers, live data, or tools that change things. Don't use it for regulated work where each answer must come from current sources (Rekha's contract reviews).
- **Don't use a cascade** when most traffic moves up. You pay twice. Route instead.
- **Don't use the model router** when each output needs a fixed, reviewable model, or when you depend on settings it may drop.
- **Don't buy PTU** before you know your normal load. It pays off only with steady use. For example, capacity that you reserve for 09:00 is mostly empty in the afternoon.

### Hard boundaries and failure modes

| Boundary | What happens | What to do |
|---|---|---|
| Prompt under 1,024 tokens | Never cached | Accept it. Don't make it longer. |
| Anything that changes in the first 1,024 tokens | Hit rate near zero | Unchanging content first, sorted tools, no times at the top |
| Cache fields on older models | HTTP 400 | Send breakpoint and TTL fields only to GPT-5.6+ deployments |
| `prompt_cache_key` above about 15 RPM (requests per minute) per start-text and key pair (before GPT-5.6) | Hits start to miss | Use more keys, for example one per tenant |
| Semantic cache `score-threshold` above about 0.2 | Wrong answers served | Start at 0.05. Add exact-code checks. |
| Semantic cache on Flash Optimized Redis | Doesn't work | Use a tier with the Search module |
| `vary-by` built from a client header | A caller can pretend to be another tenant | Build it from checked claims |
| Huge `Retry-After` on a 429 | Requests hang | Trip the breaker and fail over |
| All pool backends tripped | APIM returns 503 | A backup mode: keyword search, cached answers, "busy" message |
| `llm-token-limit` counts per gateway | Limits across regions are only rough | Set limits per region, or accept the difference |
| Model router context window | The smallest model's window applies | Keep prompts within it, or use a fixed deployment |
| Model router and audio | Not supported | Transcribe first |
| ColPali storage | Hundreds of vectors per page | Use it as a reranker on a small set of documents. Pool and quantize. |
| Vision descriptions | Can invent labels and values | Extraction with confidence for forms. Keep the image to show the source. |

These are bad patterns (anti-patterns) that DocuMind really released at some point:

- **One shared deployment.** Batch and live traffic competed for one quota.
- **Retrying in three layers.** The SDK, a Polly (.NET retry library) rule and APIM all retried.
- **Cached answers with the tenant taken from a header.** Review caught it before release, but it was close.
- **"Reasoning everywhere".** A reasoning model at medium effort for "what's the warranty period?".
- **Describing unchanged images again** every time a document was loaded again.

> **Mini-challenge:** Rekha's contract reviews are expensive and repeat a lot. Many tenants ask "flag the indemnity risks in this MSA". (Indemnity: who pays for damage. MSA: main service contract.) Which of this chapter's tools may you use, and which may you not?

<details><summary>Answer</summary>

Prompt caching, yes: it reuses work, never output. A fixed model per route, yes. The semantic answer cache, no: contract reviews are regulated, are about one document and must come from current sources.

The model router, no: the output must come from the same fixed model so it can be reviewed. Running non-urgent reviews as scheduled batch jobs is a fair saving.

</details>

## Architecture decision matrix

Four tables: pictures, caches, resilience and routing. Start with the one that hurts today.

**Multimodal retrieval options**

| | A · Describe as text | B · Multimodal embeddings | C · ColPali-style late interaction |
|---|---|---|---|
| What's stored | Text chunk per figure | One vector per image | Hundreds of patch vectors per page |
| Ingestion cost | Vision-model tokens per figure | Embedding call per image | GPU work per page |
| Query cost | None extra | None extra | Visual model per query, image tokens for the answer |
| Exact codes in images | Yes, if the description has them | Weak | Often yes, through patches |
| Fine detail | Only what was described | Weak on crowded diagrams | Strong |
| Works with BM25 and hybrid | Yes | No | No |
| Citations | Text plus cut-out image | Cut-out image | Page image |
| Works in AI Search as it is | Yes | Yes (separate vector field) | As a reranker or separate engine |
| DocuMind's choice | Default everywhere | Not yet | Reranker for manuals only |

**Caching layers**

"The last cache saves *everything*," Vikram says. "Then we start with that one."

"Read one column further," Shweta says.

| Layer | What's reused | Saves | Correctness risk | Key must include |
|---|---|---|---|---|
| Prompt cache (provider) | Reading work for an identical prompt start | Part of input cost and TTFT | None | Nothing. The match is exact by design. |
| Query-embedding cache | Vector for identical query text | One embedding call | None | Model and dimensions |
| Retrieval cache | Chunk IDs for a query | The search call | Old or over-shared results | Tenant, ACL fingerprint, corpus version |
| Semantic answer cache | The whole answer | Everything | Leaks, old answers, near misses | Tenant, ACL fingerprint, corpus version, prompt and model version, language, exact codes |

**Resilience controls**

| Control | Layer | Protects against | Note |
|---|---|---|---|
| `Retry-After` plus jitter | Client or gateway, only one | Short throttling | Limit tries by the deadline |
| Circuit breaker with `acceptRetryAfter` | APIM backend | A backend with no capacity left | One rule per backend |
| Priority and weight in a pool | APIM | Unequal capacity, a region failing | Keep pools per location zone |
| PTU spillover | Azure OpenAI deployment | A full PTU | Same model and version, same resource, Standard billing |
| `llm-token-limit` per tenant | APIM | One heavy user hurting others, agents out of control | 429 for rate, 403 for quota |
| Separate batch deployment | Architecture | Batch competing with live | Schedule it and limit it too |
| Degraded mode | App | Everything failing | Keyword search and cached answers |

> **Mini-challenge:** 90% of a new tenant's knowledge base is scanned engineering drawings. Users ask about part numbers on them. Which multimodal option, which caches and which resilience controls would you start with?

<details><summary>Answer</summary>

Start with Option A, with descriptions that list every label and part number, so BM25 finds exact codes. Add Option C as a reranker if tests show descriptions miss detail. Add prompt and query-embedding caches at once.

Add a retrieval or answer cache only when you know questions repeat. Set token limits per tenant. Use a separate batch path for the first loading, so describing thousands of drawings never competes with live traffic.

</details>

**Routing approaches**

| | Hand-written router | Cascade | Foundry model router |
|---|---|---|---|
| Needs labelled data | Yes | A checker | No |
| Extra latency | Classifier call | A second call when it moves up | Router's own time (check the current docs) |
| Same behaviour on a route | High | Medium | Low. The chosen model changes. |
| Best for | Known routes, compliance | Unclear difficulty, few move-ups | Varied traffic, no test set yet |

## Python, C# and Azure implementation

If your problem is the busy morning, read sections 4 and 7 first. If it's the pictures, start with 1. If it's the bill, open 9.

All samples use managed identity (login with no password) and the v1 API (`https://<resource>.openai.azure.com/openai/v1/`, no `api-version`). Deployment names are generic. Where an SDK method or property name may have changed, it says **shape only — check the current docs**.

### 1. Python: describe each figure once, keyed on its image hash

This is the ingestion side of Option A. Document Intelligence's layout model has already returned figures with page numbers and positions (see [Data ingestion and layout-aware parsing](#rag-ingestion)). This step cuts them out, skips copies and describes them. For example, a warning sign that stands in twenty manuals is described once.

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

- The cache uses the **image hash** as its key, not the document. So loading a document again with one changed page describes only that page. This one change removed most of DocuMind's vision cost at ingestion.
- Remove `kind == "decorative"` before indexing. A cheaper check on image size (tiny logos) avoids the call completely.
- With `strict: True` structured output, every field must be in `required`, and every object needs `additionalProperties: false`. `value` uses `["string", "null"]` to act as an optional field.
- The chunk you index is `caption + description + labels + fields` as text. Add `doc_id`, `page`, `figure_id`, the storage path of the cut-out image, and the document's tenant and ACL fields.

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

Log `ttft_ms`, `total_ms`, `cached_tokens` and `cache_write_tokens` on every request, as fields on the timing record. They feed the dashboard panels directly.

### 3. Python: explicit cache breakpoints on GPT-5.6 and later

On GPT-5.6+ deployments, you can mark where the shared start ends. The field names below come from the prompt caching page. **Shape only — check the current docs** before you rely on the exact nesting.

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

Two warnings:

- Don't send these fields to a deployment older than GPT-5.6. It returns HTTP 400. Use a setting per deployment to turn them on.
- A breakpoint after content that won't repeat within the TTL pays for a cache write and gets no read. Compare `cache_write_tokens` with `cached_tokens` for each breakpoint position.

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

If APIM already retries on another backend in the pool, let the client try only once more at most. Retry in one layer.

> **Mini-challenge:** a teammate removes `fast_client = client.with_options(max_retries=0)` "because the SDK's retries are well tested". Nothing else changes. What happens in the next burst of 429s?

<details><summary>Answer</summary>

Now each try in `call_with_retries` also runs the SDK's own retries inside it. APIM's backend retry sits on top of both. Three layers multiply.

A burst becomes several times more calls than this chapter planned for. The retry budget no longer sees most of them. Keep the SDK at zero retries, so your one designed layer is the only one.

</details>

### 5. C#: a tenant-and-ACL-aware semantic cache key, and the lookup

The copilot API uses this cache for its search results and answers. It does not depend on APIM, so the same rules apply in code. Look at everything in the key that isn't the question. It uses Azure Managed Redis with the Search module (RediSearch). The NRedisStack query shapes are **shape only — check the current docs**.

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

You create the index `idx:answers` once. It has a `TAG` (exact match) field `partition`, a `TAG` field `tenant` and an HNSW `VECTOR` field `vec`. The vector field uses cosine distance and the embedding model's dimensions.

The partition is a hash of everything that must match exactly. So the vector search can never cross a tenant, an access level or a corpus version.

### 6. APIM policy: tenant limits, semantic cache, pool and metrics

This policy runs on the chat API in `apim-documind`. Element and attribute names follow the policy reference pages. **Shape only — check the current docs**, especially for expressions.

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

The `x-documind-cache-partition` header carries the hashed ACL fingerprint and corpus version. The copilot API sets it, and logs in with its own managed identity. APIM accepts the header only for that reason.

A policy fragment (a shared piece of policy) rejects it from any other caller. The same caller sets `x-documind-cacheable: true` only when every chunk in the prompt is visible to the whole tenant. So answers built on restricted or personal sources are never stored.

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

All three backends run the same model and version. The ingestion job uses a different API in APIM, which points to a separate batch deployment. So it can never use up this pool.

### 8. C#: route by question type, then stream to the browser

This is a small ASP.NET Core endpoint on .NET 10. The classifier is a small model with structured output. The answer streams as server-sent events. The OpenAI .NET client's Responses types are **shape only — check the current docs**.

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

Running search and classification at the same time saves about the whole classifier time. The `X-Accel-Buffering` header and the flushes (send now) stop a proxy from holding the stream until the end.

### 9. KQL: the cost dashboard's top tiles

`llm-emit-token-metric` writes custom metrics to Application Insights. Table and column names depend on how metrics are exported to your workspace. **Shape only — check the current docs**.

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

"Twenty points, and it's Friday," Manoj says. "Which ones before Monday?"

Four: one layer for retries, a separate deployment for batch, limits per tenant, and a pool. They answer the four causes of the storm.

- [ ] Every figure is classified at ingestion. Decoration images are dropped. Descriptions are saved under the image hash.
- [ ] Forms use extraction with confidence scores, not free text. The cut-out image is stored and shown with the answer.
- [ ] Page images go to the model only for visual questions, with a clear limit on image tokens.
- [ ] Audio is transcribed with diarisation and timestamps, redacted before indexing, and cited by time range.
- [ ] Every step has a timing record. Dashboards show p50, p95 and p99 for TTFT and total time, per route.
- [ ] Every live answer streams, with status events before the first token and citations at the end.
- [ ] Independent steps (search, classification, permission lookup) run at the same time.
- [ ] Prompts put unchanging content first. Tools are sorted. No times or user data in the first 1,024 tokens.
- [ ] `cached_tokens` (and `cache_write_tokens` on GPT-5.6+) are logged. An alert fires if the cached share falls after a release.
- [ ] Cache breakpoint and TTL fields go only to deployments that support them.
- [ ] The semantic cache key includes tenant (from claims), ACL fingerprint, corpus version, prompt and model version, language and exact codes.
- [ ] Answers built on restricted, personal or live sources are never stored in the semantic cache.
- [ ] Semantic cache `score-threshold` starts at 0.05 and changes only after a test run.
- [ ] Routing sends simple questions to a small model. Reasoning effort is set per route. The move-up rate is watched.
- [ ] Retries happen in one layer, obey `Retry-After`, use full jitter, have a budget and respect the user's deadline.
- [ ] APIM sits in front of a backend pool per location zone, with circuit breakers (`acceptRetryAfter: true`), PTU first and Standard spillover.
- [ ] Batch and ingestion traffic use separate deployments and a separate APIM product.
- [ ] `llm-token-limit` is set per tenant, with an alert to the tenant's admin at 80% use.
- [ ] A backup mode exists (keyword search plus cached answers). It is tested by tripping every backend in staging (the test system).
- [ ] The cost dashboard shows cost per answered question by feature, and one person checks it every week.

## War stories

One line too many, one label too few, and one retry too many. That's all it took.

> [!TIP]
> Put changing values, such as the current time, at the end of the prompt. This keeps the start the same, so it can be cached.

> **War story:** *The time line that cost £4,000 a month.* A team wanted the model to answer "is the office open?". So they added "Current UTC time: 2026-…T09:14:07Z" as the first line of the system prompt. Their cached share of input tokens fell from 70% to 0% in one night. Their bill rose by about a fifth. Nobody connected the two for three weeks, because nothing logged `cached_tokens`. **Lesson:** put changing values at the end of the prompt. Measure the cached share and set an alert on it.

> **War story:** *The cache that knew too much.* A knowledge assistant added a semantic cache keyed only on the question text. In one tenant, an HR manager asked about "the redundancy process for the Leeds team" (redundancy: losing a job when the role ends). The answer used a restricted HR folder. Two days later, a team lead in Leeds asked "what's the redundancy process for Leeds?". They got the cached answer, which quoted documents they couldn't open. The links returned 403, and that is how it was found. **Lesson:** a cache hit skips security trimming. Put the caller's access level in the key, or don't cache answers built on restricted sources.

> **War story:** *Three layers of good intentions.* A region was short of capacity. An app's SDK retried 3 times, its retry code retried 3 times, and the gateway retried 3 times. Each user question became up to 27 calls to a backend that was already slowing callers down. The gateway's limit for the subscription then slowed every other app that shared it. **Lesson:** choose one layer to own retries, turn the others off, and give that layer a budget.

## Interview corner

"It takes 15 seconds," the interviewer says, and waits. Don't name a tool yet. Say what you would measure.

**Q1. Your RAG system's p95 is 15 seconds. Where do you start?**

I'd start with a trace (step times), not a guess. I'd split a p95 request into steps: query rewrite, embedding, search, rerank, permission lookup, any agent search steps, prefill and decode. Then I'd find steps that run one after another for no reason.

In DocuMind's case, search was under a quarter of the time. The rest was extra LLM calls, retries and a reasoning model writing long answers.

Then I'd do this:

- measure TTFT and total time separately;
- stream the answer;
- run independent steps at the same time;
- send simple questions to a small model;
- cut the context to the top 5 reranked chunks.

The full answer is [Q51 in Tier 3](#rag-interview-tier3/h-q51-the-support-copilot-s-p95-is-15-seconds-get-it-to-3-seconds-walk-me-through-it).

**Q2. How do you make a semantic cache safe in a multi-tenant system?**

Make meaning match only part of the key. The exact part has:

- the tenant from checked claims;
- a fingerprint of what the caller may see in that index;
- a corpus version that ingestion raises on every change;
- the prompt and model version, the language and any exact codes in the question.

Don't cache answers built on restricted, personal or live data. Start with a strict limit, about 0.05 on APIM's distance scale. Treat a sudden jump in hit rate as a warning. See [Q50](#rag-interview-tier3/h-q50-a-data-subject-asks-documind-to-erase-their-personal-data-where-does-it-live-and-how-do-you-erase-it-everywhere-including-indexes-caches-and-memory) for deleting data from caches.

**Q3. What happens at 09:00 when every client gets a 429, and how do you design for it?**

Clients that retry after a fixed delay all retry together, so the overload repeats every second. In the code: obey `Retry-After`, add full jitter, limit tries by the user's deadline, keep a retry budget and retry in one layer.

In the design: put APIM in front of a pool with PTU first and Standard spillover. Add circuit breakers that accept `Retry-After`, token limits per tenant, and a separate deployment for batch work. [Q52 in Tier 3](#rag-interview-tier3/h-q52-every-weekday-at-09-00-documind-gets-a-429-storm-fix-it-for-good) explains the storm.

**Q4. When would you use ColPali-style retrieval rather than describing images as text?**

Use it when the documents are very visual and the answers are in details that a one-time description would miss: manuals, drawings, slide decks, forms. I'd still use text descriptions for most figures, because they reuse hybrid search and citations.

I'd use the visual model as a reranker on a small set of documents. That is because storing and searching hundreds of patch vectors per page is expensive.

**Q5. How do you cut an LLM bill by 70% without hurting quality?**

Measure per tenant, feature and route. Then fix the biggest costs first:

- send easy questions to a small model, and keep reasoning for hard ones;
- stop sending images and extra chunks that the answer doesn't need;
- order prompts for caching;
- add a safe semantic cache for repeated questions;
- stop paying for retries.

Release every change only after a test run on a golden set (trusted test questions). [Q54](#rag-interview-tier3/h-q54-the-token-bill-tripled-to-54-000-a-month-cut-it-by-70-without-hurting-answer-quality) has the full details.

## Check your understanding

1. Which multimodal option reuses your whole text pipeline, including BM25 and citations?

<details><summary>Answer</summary>

Option A: describe each figure as text at ingestion. Save the description under the image hash, so unchanged figures are never described again.

</details>

2. What happens to the prompt cache if the first line of the system prompt is the current time?

<details><summary>Answer</summary>

Every prompt is different from the first token, so nothing is shared. `cached_tokens` falls to near zero. Put changing values at the end.

</details>

3. A semantic cache is keyed on the question embedding only. What can go wrong?

<details><summary>Answer</summary>

Data can leak between tenants. Users can see answers built from documents they can't open. Answers can be old after a policy change. Near misses can happen, such as `ERR-9042B` matching `ERR-9042C`. The key needs tenant, ACL fingerprint, corpus version, prompt and model version, language and exact codes.

</details>

4. Your cascade escalates 40% of lookups. Keep it or change it?

<details><summary>Answer</summary>

Change it. Above about 20–30%, you pay for two calls too often and those users wait twice. Route those question types directly to the larger model.

</details>

5. A 429 arrives with `Retry-After: 86400`. Wait or fail over?

<details><summary>Answer</summary>

Fail over. A wait that long means the backend has no quota left. Let the breaker trip and the pool send traffic elsewhere, or show the backup mode.

</details>

6. Why does the ingestion job get its own APIM API and deployment?

<details><summary>Answer</summary>

So batch work can never compete with live traffic for the same tokens-per-minute quota. That is exactly what turned month 10's 09:00 peak into a 40-minute storm.

</details>

## Key takeaways

1. **Start multimodal by measuring.** Count the failed questions that need an image or a recording. Then pick the cheapest design that answers them: descriptions by default, visual reranking only for the small part that needs it.
2. **Latency is a pipeline problem.** Time every step, measure TTFT and total time separately, stream, run steps together, and remove LLM calls the user doesn't need.
3. **Prompt caching has no risk of wrong answers.** Unchanging content first, sorted tools, no times at the top, and explicit breakpoints with a TTL on GPT-5.6+.
4. **A semantic cache is a security matter.** Tenant, ACL fingerprint and corpus version belong in the key, or the cache leaks data.
5. **Route by difficulty.** Most questions are simple. Set reasoning effort per route, not once for everything.
6. **Design for 09:00.** Use `Retry-After`, full jitter, one retry layer and a budget. Add backend pools with circuit breakers, PTU with spillover, token limits per tenant and a separate batch path.
7. **Watch cost on a dashboard, not only on the invoice.** Cost per answered question, by tenant and feature, with a named person who checks it every week.

## Next steps

- [Chapter 10 · Conversational memory, multi-tenancy and security-trimmed RAG](#rag-memory-security)
- [Interview bank · Tier 3, GraphRAG, multi-tenant security, lost in the middle, latency and system design](#rag-interview-tier3)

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
- Microsoft Learn, reliability in Azure AI Search (Foundry IQ): https://learn.microsoft.com/en-us/azure/reliability/reliability-ai-search
