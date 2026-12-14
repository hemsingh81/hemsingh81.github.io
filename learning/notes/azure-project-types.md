---
title: AI project types and reference architectures
track: Azure AI Playbook
date: 2026-12-01
summary: A field guide to every common kind of AI project (chat, RAG, search, extraction, classification, summarisation, generation, translation, agents, Microsoft 365 copilots, voice, vision, recommendations, talk-to-your-data, developer tools, batch pipelines and classic ML), each with its Azure architecture, options, pitfalls and success measures.
---

## In short

"We want to do something with AI" isn't a project. "We want to turn scanned invoices into JSON for the finance system" **is**. This page is a catalogue of the 17 project types you'll meet again and again. For each one you get an analogy, a real scenario, the Azure reference architecture, the options you must choose between, the traps, how to measure success, and which pages of this playbook to read next. Find your project type first. Everything else gets easier.

> **Related tracks:** [RAG and LLM Applications: The DocuMind AI story and cross-link map](#rag-story); [Azure Services Field Guide: Ch 8 · AI and data analytics services](#azs-ai-data).

## The hook: the project that was the wrong shape

A team gets a brief: "Build an AI chatbot for our sales team so they can ask about customer accounts." Six weeks later they have a lovely chat window. Demo day, 4:10 p.m., a meeting room with the blinds half down. The sales director types "Which of my accounts are at risk this quarter?" and gets a confident paragraph of… vibes. Three accounts are named, in warm, reassuring sentences. Someone from finance opens the CRM on a laptop and turns it round: one of the three renewed last week, for twice the value. "Where did it get that?" Nobody can answer. The bot doesn't know the numbers. It can't add up revenue. It guesses.

What went wrong? The team built a **chatbot** when the real job was **talk-to-your-data analytics** (text-to-SQL), plus a little **classic ML** (a churn score). Different project type, different architecture, different tests. The chat window was the least important part.

> **Aha!** The *user interface* (a chat box, a button, a nightly job) tells you almost nothing about the project type. The **job underneath** does: answer from documents? Pull fields out of paper? Do maths over a database? Take an action? Name the job first, and the architecture almost designs itself.

**In plain English:** a project type is the kind of work the AI does, described without the screen it sits behind. "Answer from documents", "fill a form from paper", "predict a number" are types. "Chatbot", "Teams app" and "nightly job" are only ways to deliver them.

**The everyday analogy:** a builder asked for "something with a front door" can't quote you. A garage, a house and a shop all have front doors. Tell them it's a shop and they know about stockrooms, fire exits and a till. Where the analogy breaks: buildings rarely change type once built, but AI products often add a type later (a chat front end on top of search), so revisit the type at every release.

## How each entry is laid out

Every project type below follows the same card, so you can compare them side by side:

| Part of the card | What it tells you |
|---|---|
| **In one line** | The analogy, so the idea sticks |
| **Real-world scenario** | What it looks like on a Tuesday afternoon |
| **Azure architecture** | The services that usually make it up (with a diagram for the most important types) |
| **Options to choose between** | The real design decisions, in a table |
| **Watch out** | The traps that sink this type of project |
| **Measure success with** | The numbers that prove it works |
| **Read next** | The pages of this playbook that go deep |
| **In plain English, analogy limits, worked example** | What the type really is, where the one-line analogy misleads, and one AirPure case with numbers |
| **Boundary check and edge cases** | Where the type stops working, and the odd inputs that break it |

The 17 types fall into five families:

| Family | Project types |
|---|---|
| **A · Talk and answer** | 1 Conversational assistant · 2 RAG knowledge assistant · 3 Enterprise semantic search |
| **B · Read and transform** | 4 Document extraction · 5 Classification and routing · 6 Summarisation · 7 Content generation · 8 Translation and localisation |
| **C · Take action** | 9 Agents and workflow automation · 10 Microsoft 365 Copilot extensions and Copilot Studio agents |
| **D · See and hear** | 11 Voice bots and contact-centre AI · 12 Vision and inspection |
| **E · Data and scale** | 13 Recommendations · 14 Talk to your data · 15 Developer productivity · 16 Batch enrichment · 17 Classic ML prediction |

> **Watch out!** Azure product names and "preview vs generally available" status change often. Everything here was checked in December 2026; confirm on Microsoft Learn before you commit to a design. One important example: **Azure OpenAI "On Your Data"** (the `data_sources` option) was **retired on 14 October 2026**. If an old blog post tells you to use it, don't. Build RAG with a Foundry IQ knowledge base on Azure AI Search, or your own retrieval code ([Ch 3](#azure-rag-search)).

---

## Family A · Talk and answer

### 1. Conversational assistant (chatbot)

**In plain English:** a chatbot holds a conversation over several turns. It keeps track of what was said, answers what it can from documents or systems, and passes the rest to a person. The talking is the easy bit; knowing the edge of its own job is the hard bit.

**In one line:** a polite receptionist who remembers what you said two minutes ago, and knows when to fetch a manager. Where the analogy breaks: a receptionist knows by instinct what they don't know. The bot only knows what your scope rules and refusal tests teach it.

**Real-world scenario:** AirPure puts a chat window on its website. Customers ask "Does the AirPure 300 work in a 40 m² room?", "Where's my order?", "Can I change my delivery address?" Some answers come from documents, some from the order system, and some need a human.

**Azure architecture:**

```mermaid
flowchart TB
  U["Web chat, Teams or mobile app"] --> API["Chat backend<br/>Container Apps or App Service"]
  API --> S["Conversation store<br/>Cosmos DB: threads and summaries"]
  API --> G["Guards<br/>Prompt Shields, size limits"]
  G --> O["Orchestrator<br/>Agent Framework or Foundry Agent Service"]
  O --> M["Model<br/>Azure OpenAI in Foundry Models"]
  O --> K["Knowledge<br/>Azure AI Search / Foundry IQ"]
  O --> T["Tools<br/>order lookup, handoff to a human"]
```

**Options to choose between:**

| Option | How it works | Best for | Watch out | Azure service |
|---|---|---|---|---|
| **Pro-code chat backend** | Your service runs the turn loop: guard, retrieve, call the model, check, reply | Full control, custom UI, strict rules | You own memory, scaling and safety code | Agent Framework, Azure OpenAI, Container Apps |
| **Hosted agent** | Azure runs the loop, threads and built-in tools for you | Faster start, less plumbing | Less control over every step; check region and feature support | Foundry Agent Service |
| **Low-code agent** | Build in a visual designer, publish to Teams or a website | Internal helpdesks, HR and IT questions, fast pilots | Harder to version, test and review like code | Copilot Studio |
| **Memory: full transcript** | Send every previous turn | Short chats | Tokens and cost grow every turn | Any |
| **Memory: rolling summary** | Keep the last few turns plus a summary of the rest | Long chats | The summary can drop a detail; check it | Cosmos DB for summaries |

**How to choose:** start with a hosted agent or Copilot Studio for internal, low-risk questions. Go pro-code when the bot touches customers, money or private data, because you'll want every check in your own code and tests.

**Watch out:** scope creep ("can it also do our tax returns?"), no route to a human, and remembering things it shouldn't (rule: memory is per user, set from the session, never shared).

**Worked example:** Priya opens the website chat at 22:40 on a Sunday. Three turns, three different jobs underneath:

| Turn | Priya types | What the backend does | Outcome |
|---|---|---|---|
| 1 | "Is the AirPure 300 OK for a 40 m² room?" | Retrieves the product sheet | An answer with a link to the spec |
| 2 | "Where's order A-55821?" | Order lookup, scoped to the customer id in her signed-in session | "Delivered yesterday" |
| 3 | "It rattles. Second time. I want a replacement." | Spots a defect claim that needs approval | Hands off: a ticket with a two-line summary of the chat, so nobody asks her to repeat herself |

By turn 30, full-transcript memory sends a prompt roughly ten times bigger: that's why the rolling summary exists.

> **Boundary check:** a chat window doesn't make answers true; it makes them conversational. If the knowledge or tools behind it are wrong, the bot delivers wrong answers faster and more politely. And containment isn't success if the customer comes back angrier by phone.

**Edge cases and exceptions:**

- **Someone else's order number.** A customer pastes a friend's order id. Scope comes from the session, so the lookup returns "not found on your account", never the friend's address.
- **A chat resumed three days later.** The rolling summary says "awaiting delivery", but the parcel has arrived. Re-fetch live state on resume instead of trusting the summary.

**Measure success with:** containment rate (chats resolved without a human, *without* a complaint afterwards), handoff quality, refusal correctness on out-of-scope questions, and customer satisfaction on a sample.

**Read next:** [Ch 4 · Agents](#azure-agents) (chat essentials, handoff), [Ch 6 · Production](#azure-production), [Calling the model](#azure-api-calls).

### 2. RAG knowledge assistant (Q&A over documents)

**In plain English:** retrieval-augmented generation (RAG) means searching your own documents first, then asking the model to answer using only what the search found, with references. Your documents supply the facts; the model supplies the sentences.

**In one line:** an open-book exam. The model doesn't answer from memory; it answers from the pages you put in front of it, and shows its working. Where the analogy breaks: a student chooses which page to open. In RAG your search code chooses, and if it opens the wrong page, the model answers fluently from the wrong page.

**Real-world scenario:** AirPure support agents ask "What does the warranty say about fan noise in the first 30 days?" The assistant answers in two sentences, citing section 7.1 of the warranty policy, and says "I couldn't find that" when the policy is silent.

**Azure architecture:**

```mermaid
flowchart TB
  subgraph ING["Ingestion · runs on a schedule"]
    D["Documents<br/>Blob Storage, SharePoint"] --> C["Clean, chunk, label"]
    C --> E["Embed<br/>Azure OpenAI embeddings"]
    E --> IDX["Azure AI Search index"]
  end
  subgraph QRY["Query · every question"]
    Q["Question plus user identity"] --> R["Hybrid search<br/>with security filter"]
    R --> A["Grounded answer<br/>with citations"]
    A --> V["Citation check in code"]
  end
  IDX --> R
```

**Options to choose between:**

| Option | How it works | Best for | Watch out | Azure service |
|---|---|---|---|---|
| **Classic RAG** | Your code searches, then calls the model with the top chunks | Most projects; full control | You own query rewriting and checks | Azure AI Search + Azure OpenAI |
| **Agentic retrieval** | A knowledge base plans sub-queries, searches several sources, merges results | Complex, multi-part questions; many sources | Some features in preview; extra latency and tokens | Foundry IQ (Azure AI Search) |
| **Hosted file search** | Upload files to an agent; the service chunks and searches them | Small document sets, prototypes | Less control over chunking and filters | Foundry Agent Service file search |
| **Low-code knowledge** | Point an agent at SharePoint or websites | Internal FAQs | Limited tuning and evaluation | Copilot Studio |
| ~~On Your Data~~ | ~~`data_sources` on the chat call~~ | Nothing: **retired 14 October 2026** | Migrate to one of the rows above | — |

**How to choose:** classic RAG by default. Move to agentic retrieval when your evaluation shows multi-part questions failing. Use hosted file search for a quick prototype only.

**Watch out:** bad chunking, leaking documents to people who shouldn't see them (security trimming must come from the user's identity), stale indexes, and a bot that never says "not found".

**Worked example:** Sameer asks, "Does fan noise in the first 30 days count as a defect?"

1. Hybrid search, filtered to documents his role may read, returns five chunks. The top one is warranty section 7.1.
2. The model answers in two sentences and cites `[7.1]`.
3. A citation check in code confirms the quoted sentence really appears in chunk 7.1.
4. Sameer sees the answer with a link to the clause.

Now he asks, "Does the warranty cover use on a boat?" No chunk scores above the relevance threshold, so the reply is "I couldn't find that in the warranty policy." In your test set that counts as a **correct** answer.

> **Boundary check:** RAG answers only as well as retrieval finds. It doesn't settle contradictions (two versions of the warranty both indexed), and it doesn't count across a whole collection: "how many policies mention fan noise?" is an aggregation, not a lookup.

**Edge cases and exceptions:**

- **Old and new policy both indexed.** Filter on a status or effective-date field, and delete superseded chunks at ingestion.
- **An answer that needs two documents** (warranty plus returns policy). Plain top-k often fetches one; that's when [query decomposition](#azure-rag-patterns/h-5-query-decomposition) or agentic retrieval earns its keep.

**Measure success with:** retrieval recall@k, groundedness, citation accuracy, and the share of **unanswerable** test questions correctly answered "not found".

**Read next:** [Ch 3 · RAG](#azure-rag-search), [RAG patterns](#azure-rag-patterns), [Embeddings](#azure-embeddings), [Semantic search](#azure-semantic-search).

### 3. Enterprise semantic search (no generation)

**In plain English:** semantic search ranks documents by meaning instead of by matching words, and hands back the documents themselves. Nothing is generated, so the only thing that can be wrong is the ranking.

**In one line:** a librarian who understands what you *mean*, hands you the five best books, and doesn't try to summarise them for you. Where the analogy breaks: a librarian can say "we don't have that". A vector search always returns its nearest neighbours, even when none of them is relevant, so you set a score threshold.

**Real-world scenario:** AirPure's engineers search 12 years of repair notes for "rattle after filter change". Keyword search misses notes that say "clicking noise once the HEPA was swapped". Semantic search finds them, ranked by meaning, with the original text shown. No model writes anything, so nothing can be invented.

**Azure architecture:** documents → chunk and embed → Azure AI Search index (keyword + vector fields, filters, facets) → **hybrid search** with the **semantic ranker** → results page with highlights. Optionally a small model rewrites the query or writes a one-line "why this matched".

**Options to choose between:**

| Option | How it works | Best for | Watch out | Azure service |
|---|---|---|---|---|
| **Keyword (BM25)** | Matches words, ranked by rarity and frequency | Part numbers, codes, exact names | Misses synonyms and paraphrases | Azure AI Search full-text |
| **Vector** | Matches meaning via embeddings | Paraphrases, natural-language queries | Weak on exact codes; needs embeddings | Azure AI Search vector fields |
| **Hybrid** | Both, merged with Reciprocal Rank Fusion | Almost every real search box | Slightly more cost and tuning | Azure AI Search |
| **Hybrid + semantic ranker** | A language model re-scores the top results | When the top 3 results matter most | Extra latency and a billed feature | Azure AI Search semantic ranker |
| **Search inside your database** | Vector search in the operational database | Data already lives there; small to medium scale | Fewer search features (facets, ranking) | Cosmos DB, PostgreSQL (pgvector), Azure SQL |

**How to choose:** hybrid plus the semantic ranker in Azure AI Search for a search *product*. Vector search inside your existing database when search is a small feature of an app and the data already lives there.

**Watch out:** people often add a chat answer on top "because we can", and suddenly need groundedness checks. Ask whether users actually want an answer, or want the **documents**.

**Worked example:** two queries against AirPure's repair notes (ranks are illustrative):

| Query | Keyword (BM25) | Vector | Hybrid + semantic ranker |
|---|---|---|---|
| "rattle after filter change" | Misses the HEPA note: no shared words | HEPA note at rank 2 | HEPA note at rank 1 |
| "AP300-FH2" (a part code) | Exact match at rank 1 | Ranks a similar code, FH3, above it | Exact match at rank 1 |

Each leg rescues the other's blind spot.

> **Boundary check:** semantic search finds relevant text; it can't find what was never written down, and it doesn't decide anything. If users then need a decision ("is this covered?"), you've moved to type 2, with its extra checks.

**Edge cases and exceptions:**

- **One-word queries** ("noise") carry too little meaning for vectors. Facets and filters help more than embeddings here.
- **Permission leaks without generation.** A results page shows titles and snippets, so security trimming matters exactly as much as in RAG.

**Measure success with:** NDCG or MRR on a labelled query set, click-through on the top 3, "zero results" rate, and time to find.

**Read next:** [Semantic search and vector stores](#azure-semantic-search), [Embeddings](#azure-embeddings).

> **Mini-challenge:** Sameer wants "a bot that answers warranty questions", and AirPure's engineers want "a search box over 12 years of repair notes". A colleague proposes one chat RAG system for both. What would you build?

<details><summary>Answer</summary>

Two project types sharing infrastructure. Warranty questions are type 2: one current policy, a short cited answer, and "not found" when it's silent. Repair notes are type 3: thousands of notes that disagree with each other, where engineers want to read the originals and judge. The same Azure AI Search service can host both indexes, but each gets its own interface, answer key and success measure.

</details>

---

## Family B · Read and transform

### 4. Document extraction (intelligent document processing)

**In plain English:** document extraction turns a messy document into named fields a system can store, and records where each value came from, so a check or a person can confirm it.

**In one line:** a tireless data-entry clerk who reads every invoice, fills the form, and points at the exact line where each value came from. Where the analogy breaks: a clerk who can't read a smudged total asks someone. A model may write down a plausible number instead, unless your checks catch it.

**Real-world scenario:** AirPure receives 3,000 supplier invoices a month as PDFs and phone photos. Each must become JSON for the finance system: supplier, invoice number, date, line items, VAT, total. Anything the clerk isn't sure about goes to a person.

**Azure architecture:**

```mermaid
flowchart TB
  B["New file lands in Blob Storage"] --> F["Event Grid triggers a Function<br/>or Logic App"]
  F --> X["Extract<br/>Document Intelligence prebuilt or custom model,<br/>or Content Understanding, or an LLM with a strict schema"]
  X --> CK["Checks in code<br/>totals add up, dates valid, supplier exists"]
  CK -->|"confident"| OUT["Write JSON to the finance system"]
  CK -->|"unsure"| HR["Human review queue"]
  HR --> OUT
```

**Options to choose between:**

| Option | How it works | Best for | Watch out | Azure service |
|---|---|---|---|---|
| **Prebuilt model** | Ready-made models for invoices, receipts, IDs, layout | Standard documents | Only the fields it knows | Document Intelligence |
| **Custom extraction model** | Train on a few labelled examples of *your* layout | Your own forms, repeated layouts | Needs labelled samples and retraining when forms change | Document Intelligence custom models |
| **Multimodal analyser** | Define the fields you want; the service extracts from documents, images, audio or video | Mixed content, fewer training samples | Check current feature status | Content Understanding |
| **LLM with strict JSON schema** | OCR or layout text (or the image) plus a schema-forced model call | Messy, varied documents; judgement fields ("is this urgent?") | Must check every value against the source text | Azure OpenAI structured outputs |
| **Hybrid** | Layout model for text and tables, LLM for interpretation | Complex documents | Two services to run and pay for | Both |

**How to choose:** prebuilt first if one fits. Custom model for a fixed layout at high volume. LLM with a strict schema when documents vary wildly or need judgement. Always keep **checks in code** after the extraction.

**Watch out:** trusting the model's "confidence" (work it out in code: did the quote appear? do the lines sum to the total?), poor scans, and handwriting.

**Worked example:** two invoices on the same morning (amounts illustrative, currency omitted):

| | Invoice 1 | Invoice 2 |
|---|---|---|
| Line totals extracted | 120.00, 80.00, 40.00 | 120.00, 80.00, 40.00 |
| VAT extracted | 48.00 | 48.00 |
| Stated total extracted | 288.00 | 2,880.00 (a smudged decimal point) |
| Check in code: lines + VAT = total? | 240 + 48 = 288, passes | 288 is not 2,880, fails |
| Outcome | Straight through to finance | Human review queue |

Both outputs were valid JSON; only the arithmetic caught the wrong one.

> **Boundary check:** a strict schema guarantees a shape, not the truth. A well-formed field can hold a wrong value, and only checks against the source text and business rules catch that. Handwriting and very poor scans stay a human job, whatever the model.

**Edge cases and exceptions:**

- **Tables that continue on page 2.** Make sure the layout step stitches them; keep a three-page invoice in your test set.
- **The same invoice sent twice.** De-duplicate on supplier plus invoice number before posting.

**Measure success with:** field-level precision and recall on an answer key, straight-through-processing rate (documents needing no human), and errors that reached the finance system (target: zero).

**Read next:** [Ch 5 · Beyond text](#azure-beyond-text), [Ch 1 · structured output](#azure-how-ai-thinks), [Ch 6 · checking the answer](#azure-production).

### 5. Classification, tagging and routing

**In plain English:** classification puts each item into one of a fixed set of boxes, and routing is what you do with the box. It's the cheapest and most measurable AI job there is, which makes it an excellent first project.

**In one line:** the sorting office. Every letter gets a label and a pigeonhole, in milliseconds, all day long. Where the analogy breaks: postcodes never overlap. Your labels often do ("defect" or "damaged in delivery"?), so each box needs a written rule, not just a name.

**Real-world scenario:** every AirPure ticket must be labelled with an issue type (defect, delivery, billing, how-to, spam) and a priority, then routed to the right queue. Priya's ticket: *defect*, *high*, *replacements team*.

**Azure architecture:** ticket → guard → classifier → checks (is the label in the allowed list?) → route. Often the **first rung of a cascade**: a cheap classifier decides whether the expensive model is needed at all.

Here's the cascade at run time, with the human re-route that you count as a miss:

```mermaid
flowchart LR
  tk["Ticket"] --> guard["Guard"]
  guard --> small["Cheap classifier<br/>small model, strict enum"]
  small --> hard{"Hard case?"}
  hard -->|"no"| chk["Check in code<br/>label in the allowed list"]
  hard -->|"yes"| big["Bigger model"]
  big --> chk
  chk --> route["Route to a queue<br/>Priya: defect, high,<br/>replacements team"]
  route -.->|"wrong queue"| fix["A person re-routes it<br/>counted against the label"]
```

**Options to choose between:**

| Option | How it works | Best for | Watch out | Azure service |
|---|---|---|---|---|
| **LLM, zero-shot with an enum** | Strict schema with a fixed list of labels | Fast start, labels that need reading comprehension | Cost per item at high volume | Azure OpenAI structured outputs |
| **LLM, few-shot** | Add 3–10 labelled examples to the prompt | Fuzzy boundaries between labels | Longer prompt; cache the fixed part | Azure OpenAI + prompt caching |
| **Embeddings + nearest neighbours** | Embed the text, find the closest labelled examples, vote | Many labels, cheap at scale | Needs a good labelled set | Azure OpenAI embeddings + a vector store |
| **Fine-tuned small model** | Train a small model on your labels | High volume, stable labels | Needs hundreds or thousands of examples; retraining | Foundry fine-tuning |
| **Classic ML classifier** | Logistic regression or gradient boosting on text features | Huge volume, millisecond latency, explainability | Feature work; weaker on subtle language | Azure Machine Learning |

A zero-shot classifier really is this small (shape only: check names against the SDK version you install):

```python
from openai import OpenAI
from azure.identity import DefaultAzureCredential, get_bearer_token_provider

token = get_bearer_token_provider(DefaultAzureCredential(), "https://ai.azure.com/.default")
client = OpenAI(base_url="https://<resource>.openai.azure.com/openai/v1/", api_key=token)

schema = {
    "type": "object",
    "properties": {
        "issue_type": {"type": "string", "enum": ["defect", "delivery", "billing", "how_to", "spam"]},
        "priority": {"type": "string", "enum": ["low", "normal", "high"]},
    },
    "required": ["issue_type", "priority"],
    "additionalProperties": False,
}

resp = client.chat.completions.create(
    model="ticket-classifier",  # your deployment name, ideally a small model
    messages=[
        {"role": "system", "content": "Label the support ticket. Repeat problems are high priority."},
        {"role": "user", "content": ticket_text},
    ],
    response_format={"type": "json_schema", "json_schema": {"name": "label", "schema": schema, "strict": True}},
)
```

**How to choose:** start with zero-shot on a small model and measure. If accuracy is short, add few-shot examples. If volume makes the bill hurt, move to embeddings or a fine-tuned small model, and keep the big model only for the hard cases.

**Watch out:** label lists that overlap ("defect" vs "damaged in delivery"), no "other" option, and drift when new products launch.

**Worked example:** 10,000 AirPure tickets a week, with an illustrative cost ratio where the big model costs ten times the small one per ticket:

| Design | Tickets on the small model | Tickets on the big model | Cost units |
|---|---|---|---|
| Big model for everything | 0 | 10,000 | 100,000 |
| Cascade: code rules send hard cases up | 10,000 | 1,500 | 10,000 + 15,000 = 25,000 |

The cascade costs a quarter as much. Then the human re-routes tell you where to look: 220 tickets moved, 140 of them between "defect" and "damaged in delivery". That's a label-definition problem. Fix the rule text, not the model.

> **Boundary check:** classification needs a closed, stable label set. If new kinds of tickets appear every week, you're doing discovery (clustering, summarisation) first. And overall accuracy hides rare labels: 97% can mean every "legal threat" ticket was missed.

**Edge cases and exceptions:**

- **Two issues in one ticket** ("it rattles **and** I was charged twice"). A single-label schema forces a wrong choice. Use a primary label plus an optional secondary one.
- **New product launch.** The enum has no AirPure 500 yet. Keep an "other" label and alert when its share jumps: that's your drift alarm.

**Measure success with:** accuracy, plus precision and recall **per label** (the rare labels are the ones that hurt), a confusion matrix, and the share of items re-routed by humans.

**Read next:** [Prompt engineering](#azure-prompt-engineering), [Choosing and customising models](#azure-models), [Tokens and cost](#azure-tokens-cost).

### 6. Summarisation (single document, many documents, meetings and calls)

**In plain English:** summarisation makes text shorter while keeping what matters to one particular reader. "What matters" is the hard part, so you write it down as fields or a must-include list.

**In one line:** the friend who watched the three-hour film and tells you the plot in four sentences, without making up an ending. Where the analogy breaks: your friend knows which twist you care about. The model doesn't, unless you tell it what the reader will do with the summary.

**Real-world scenario:** an AirPure team lead wants a Monday summary of the weekend's 1,400 tickets: top issues, new problems, angry customers. Separately, every support call needs a short summary for the next agent.

**Azure architecture:** text (or a call recording transcribed by Azure AI Speech) → split if long → summarise → check the summary against the source → store. For many documents: summarise each, then summarise the summaries.

**Options to choose between:**

| Option | How it works | Best for | Watch out | Azure service |
|---|---|---|---|---|
| **Stuff it all in** | Whole text in one call | Fits comfortably in the context window | Cost; the "lost in the middle" effect on very long input | Azure OpenAI |
| **Map-reduce** | Summarise chunks in parallel, then summarise the summaries | Many documents, long reports | Cross-chunk links can get lost | Azure OpenAI, Batch API for volume |
| **Refine** | Summarise chunk 1, then improve the summary with each next chunk | Narratives where order matters | Slow (sequential) | Azure OpenAI |
| **Extractive** | Pick the most important *original* sentences | Legal or regulated text; no rewording allowed | Can read choppily | LLM with "quote only" rules, or Azure AI Language |
| **Structured summary** | Schema-forced fields: issue, actions, next steps, mood | Calls, meetings, handovers | Needs a schema per use case | Azure OpenAI structured outputs |
| **Call and meeting summary** | Transcribe, separate speakers, then summarise | Contact centres, meetings | Consent and recording rules | Azure AI Speech + Azure OpenAI |

The two ways to handle a pile too big for one call, side by side:

```mermaid
flowchart TB
  subgraph MR["Map-reduce · in parallel"]
    c1["Chunk 1"] --> s1["Summary 1"]
    c2["Chunk 2"] --> s2["Summary 2"]
    c3["Chunk 3"] --> s3["Summary 3"]
    s1 --> fin["Summary of the summaries"]
    s2 --> fin
    s3 --> fin
  end
  subgraph RF["Refine · one after another"]
    r1["Summarise chunk 1"] --> r2["Improve it with chunk 2"]
    r2 --> r3["Improve it with chunk 3"]
    r3 --> rfin["Final summary"]
  end
```

**How to choose:** structured summaries whenever someone will *act* on the summary. Map-reduce for big piles. Extractive when the exact wording matters.

**Watch out:** summaries that add a "fact" that wasn't there (run groundedness checks), and summaries that quietly drop the one sentence that mattered ("customer mentions a lawyer").

**Worked example:** Nandini's Monday summary of 1,400 weekend tickets, done map-reduce in batches of 50: 28 batch summaries, then one final summary. The answer key lists three must-include facts: a cluster of AirPure 300 rattles, a courier delay in one region, and one ticket that mentions a lawyer.

| Version | Rattle cluster | Courier delay | Lawyer | Coverage |
|---|---|---|---|---|
| Free-text map step | Yes | Yes | Dropped in the reduce step | 2 of 3: fail |
| Map step with an `escalations` field, copied forward verbatim | Yes | Yes | Yes | 3 of 3 |

One ticket in 1,400 looks unimportant to every reduce step; a dedicated field stops it being averaged away.

> **Boundary check:** a summary is lossy by design. Never let it become the record for legal, compliance or HR decisions; keep a link to the source beside it.

**Edge cases and exceptions:**

- **Summaries of summaries drift.** Each level adds a little interpretation. Run groundedness checks against the original chunks, not only against the level below.
- **Speaker mix-ups in call transcripts.** "The customer agreed" may really be the agent speaking. Check speaker separation before summarising who said what.

**Measure success with:** groundedness, coverage of must-include facts from an answer key, and human ratings ("could you act on this without reading the original?").

**Read next:** [Ch 5 · Speech](#azure-beyond-text), [Prompt engineering](#azure-prompt-engineering), [Ch 6 · groundedness detection](#azure-production).

### 7. Content generation (marketing, emails, product descriptions)

**In plain English:** content generation writes new text to a brief. The model is good at voice and variety; it is not a source of facts, so facts come in from your data and get checked on the way out.

**In one line:** a copywriter who never gets tired, knows the brand voice, and still needs an editor. Where the analogy breaks: a human copywriter asks the product team when unsure. The model fills the gap with something plausible.

**Real-world scenario:** AirPure launches the AirPure 500. Marketing wants 40 product-page variants, 12 email subject lines, social posts in three tones, and a reply template for every common ticket type, all in the brand voice and all factually correct about filter life and room size.

**Azure architecture:** product facts (from a database or RAG) + brand guide (in the system prompt) + a few gold-standard examples → generate several drafts → Content Safety and protected-material checks → fact check against the product data → human editor approves → publish.

**Options to choose between:**

| Option | How it works | Best for | Watch out | Azure service |
|---|---|---|---|---|
| **Prompt + brand guide** | System prompt holds the voice rules | Quick start | Voice drifts on long pieces | Azure OpenAI |
| **Few-shot with gold examples** | Show 3–5 pieces the team loves | Consistent voice | Copying the examples too closely | Azure OpenAI |
| **Grounded generation** | Facts come from your product data via RAG or tools | Anything with specs, prices, policies | Must still fact-check numbers | Azure AI Search, tools |
| **Fine-tuned style** | Train on hundreds of approved pieces | High volume, very distinctive voice | Training data effort; facts still need grounding | Foundry fine-tuning |
| **Images** | Image-generation models for drafts and variants | Mock-ups, social visuals | Brand and rights review; check model availability in your region | Image models in Foundry |

**How to choose:** grounded generation with few-shot examples covers most needs. Fine-tune only when you have the volume and the examples.

**Watch out:** invented specifications ("filters last 5 years!"), copyright and protected material, and publishing without a human editor.

**Worked example:** the 40 AirPure 500 product-page variants. A check in code compares every number in each draft against the product record (filter life, room size). Six drafts contain a number that isn't in the record, such as "filters last 18 months" when the record says 12. Those six go back for regeneration before the editor sees them. Of the 40 that reach the editor (illustrative): 22 sent as-is, 12 lightly edited, 6 rewritten.

> **Boundary check:** generation is the wrong tool when the wording must be exact and pre-approved, such as a warranty clause or a price table. Quote those from the source; generate only the words around them.

**Edge cases and exceptions:**

- **Regulated claims.** Health-style claims about air quality need legal approval. Keep a blocked-claims list and check drafts against it in code.
- **Copying the examples.** Few-shot drafts can echo a gold example almost word for word. Rotate examples and check similarity to them.

**Measure success with:** editor acceptance rate (sent as-is, lightly edited, rewritten), fact errors per 100 pieces, and the business metric (click-through, conversion).

**Read next:** [Prompt engineering](#azure-prompt-engineering), [Ch 6 · Content Safety](#azure-production).

### 8. Translation and localisation

**In plain English:** translation carries meaning from one language to another. Localisation also adapts whatever changes by market: date and number formats, legal terms, tone.

**In one line:** a bilingual colleague who knows that "AirPure" is never translated and that a "filter" is not a "strainer". Where the analogy breaks: a bilingual colleague notices when the source sentence is ambiguous and asks. An engine silently picks one reading.

**Real-world scenario:** AirPure expands to Germany and France. The manual, the website and every support reply must exist in three languages, with product names untouched and the warranty wording legally precise.

**Options to choose between:**

| Option | How it works | Best for | Watch out | Azure service |
|---|---|---|---|---|
| **Machine translation service** | A dedicated translation engine, text or whole documents with formatting kept | Volume, speed, cost, many languages | Less control over tone | Azure AI Translator (text and document translation) |
| **Custom translation** | Train on your own parallel texts and terminology | Domain words, brand terms | Needs parallel data | Translator custom models |
| **LLM translation** | Prompt with glossary, tone and audience | Marketing copy, tone-sensitive replies | Cost; may "improve" the meaning | Azure OpenAI |
| **Translate, then LLM review** | Translator first, LLM checks glossary and tone | Best of both | Two steps to run | Both |
| **Speech translation** | Live spoken translation | Calls, events | Latency and accuracy on accents | Azure AI Speech |

**How to choose:** Azure AI Translator for documents and volume. An LLM for tone-sensitive marketing. A human linguist signs off anything legal.

**Watch out:** glossary terms (keep a do-not-translate list), legal text (always human review), and right-to-left layout bugs.

**Worked example:** the warranty sentence "Your AirPure 300 is covered for 30 days from delivery", going into German and French. Code checks confirm "AirPure 300" and "30" survive unchanged in both outputs, and that each glossary term used the approved translation. Both pass. The human linguist then spots that one draft says "30 days from **order**". Code checks catch names and numbers; only a person catches a shifted meaning in legal text, which is why legal text always gets one.

> **Boundary check:** translation can't fix a source that's wrong or vague, and quality varies by language pair. Score each pair separately; an average across languages hides the weak one.

**Edge cases and exceptions:**

- **Numbers and dates.** "1.5" and "1,5" mean the same thing in different markets. Format numbers and dates in code, after translation, not inside it.
- **Text expansion.** German strings often run longer and break buttons. Test the translated UI, not just the strings.

**Measure success with:** human quality ratings on a sample, glossary compliance rate, and post-edit effort (how much did the reviewer change?).

**Read next:** [Ch 5 · Language and Translator](#azure-beyond-text).

> **Mini-challenge:** AirPure's legal team needs the warranty in French, and marketing wants 12 French taglines for the AirPure 500. A developer suggests one LLM translation pipeline for both. Good idea?

<details><summary>Answer</summary>

No. The warranty needs faithful, auditable wording: Azure AI Translator (with the glossary), then a human linguist signs off, and no model "improving" the meaning. The taglines need tone and cultural fit: an LLM with the glossary and brand voice, then the marketing editor. Same languages, different risk, different pipeline.

</details>

---

## Family C · Take action

### 9. Agents and workflow automation

**In plain English:** an agent is a model allowed to choose the steps: which tool to call, with what input, and when it's finished. Workflow automation is the same idea with the steps fixed in code. The more the model decides, the more your code must check.

**In one line:** an assistant with a company card and a strict manager: it can prepare anything, but it needs a signature before it spends money. Where the analogy breaks: a human assistant feels the consequences of a mistake. The agent doesn't, so the limits live in code, not in its conscience.

**Real-world scenario:** for Priya's ticket, the AirPure agent looks up order A-55821, checks it's inside the 30-day window, drafts a replacement request and a reply, and waits. Sameer clicks **Approve**. Only then does code create the replacement.

**Azure architecture:**

```mermaid
flowchart TB
  IN["Ticket or chat message"] --> AG["Agent<br/>Agent Framework or Foundry Agent Service"]
  AG --> TL["Read-only tools<br/>lookup_order, check_return_window"]
  TL --> AG
  AG --> PR["Proposed action<br/>create_replacement_request"]
  PR --> AP["Human approval<br/>Teams card or support app"]
  AP -->|"approved"| EX["Code executes the action<br/>idempotent, scoped to this customer"]
  AP -->|"rejected"| LOG["Record the decision"]
```

**Options to choose between:**

| Option | How it works | Best for | Watch out | Azure service |
|---|---|---|---|---|
| **Fixed workflow with AI steps** | Code decides the order; the model fills in steps | Predictable processes | Less flexible | Agent Framework workflows, Logic Apps, Durable Functions |
| **Router** | A model picks one of a few fixed paths | Triage | A wrong route; log and measure it | Agent Framework |
| **Single agent with tools** | The model decides which tool to call next | Varied requests with a small tool set | Loops, wrong tools; set step limits | Agent Framework, Foundry Agent Service |
| **Multi-agent** | Specialist agents hand work to each other | Genuinely separate skills | Hard to test; costs multiply | Agent Framework, connected agents |
| **Low-code agent** | Visual flows and connectors | Business-process automation | Governance and testing | Copilot Studio, Power Automate |

**How to choose:** the least autonomy that solves the problem. Fixed workflow, then router, then a single agent, then multi-agent, and only climb when the evaluation shows the lower rung can't do it.

**Watch out:** actions without approval, the model choosing *whose* data to touch (scope always comes from the session), and non-idempotent actions that run twice on a retry.

**Worked example:** the trace for Priya's ticket:

| Step | Who decides | Call | Result |
|---|---|---|---|
| 1 | Model | `lookup_order("A-55821")`, with the customer id taken from the session | Delivered, AirPure 300 |
| 2 | Model | `check_return_window(...)` | Inside 30 days |
| 3 | Model | Proposes `create_replacement_request` | Shown to Sameer |
| 4 | Sameer | Approve | Recorded |
| 5 | Code | Creates the request with an idempotency key built from order and ticket | Created once |

The create call times out and the code retries with the **same key**, so Priya gets one replacement, not two.

> **Boundary check:** an agent can't be smarter than its tools. Step limits and approvals cap the damage; they don't guarantee the right choice. If the steps never change, an agent is just a slower, less predictable workflow.

**Edge cases and exceptions:**

- **Loops.** The model calls `lookup_order` again and again. Set a step limit (eight is a sensible start) and hand over to a person when it's reached.
- **Stale approvals.** Sameer approves an hour later, after Priya was refunded by phone. Re-check the order's state when the action executes, not only when it was proposed.

**Measure success with:** task completion rate, correct tool choice, actions approved vs rejected, and zero unauthorised actions.

**Read next:** [Ch 4 · Agents](#azure-agents), [Ch 6 · Production](#azure-production).

### 10. Microsoft 365 Copilot extensions and Copilot Studio agents

**In plain English:** instead of a new app, you extend the assistant staff already use. You trade control for reach: Microsoft runs the orchestration, and you supply instructions, knowledge and actions.

**In one line:** instead of building a new house, you add a room to the one everybody already lives in: Teams, Outlook and Microsoft 365 Copilot. Where the analogy breaks: in your own extension you choose the wiring. Here the landlord owns it, decides when it's upgraded, and sets the rent through licences.

**Real-world scenario:** AirPure's staff already use Microsoft 365 Copilot. Rather than a new app, they want to ask Copilot "What's the return policy for the AirPure 300?" or "Show me Priya's open tickets" right inside Teams.

**Options to choose between:**

| Option | How it works | Best for | Watch out | Where you build it |
|---|---|---|---|---|
| **Declarative agent** | Instructions + knowledge + actions on top of Microsoft 365 Copilot's own model and orchestration | Focused helpers inside Copilot | Needs Microsoft 365 Copilot licensing; Microsoft's orchestrator, not yours | Copilot Studio or Microsoft 365 Agents Toolkit |
| **API plugin / action** | Describe your API with OpenAPI so Copilot can call it | Letting Copilot read or write your systems | Authentication and permission design | Agents Toolkit, Copilot Studio |
| **Copilot connector** | Index your external content into Microsoft 365 so Copilot can find it | Knowledge from non-Microsoft systems | Permissions must be mapped correctly | Microsoft 365 Copilot connectors (formerly Graph connectors) |
| **Copilot Studio agent** | Low-code agent with topics, knowledge and flows, published to Teams, web and more | Helpdesks, HR, IT, simple processes | Testing and version control are harder than code | Copilot Studio |
| **Custom engine agent** | Your own orchestration and models, surfaced in Teams or Copilot | Full control, your own Azure models | You run and secure everything | Microsoft 365 Agents SDK + Agent Framework |

**How to choose:** a declarative agent if your users already have Microsoft 365 Copilot and the job is "find and explain". Copilot Studio for low-code business automation. A custom engine agent when you need your own models, your own checks and full control.

**Watch out:** licensing assumptions (check who has which licence before you design), permissions leaking through connectors, and names: these products have been renamed often, so **check Microsoft Learn** for current names and features.

**Worked example:** AirPure's "returns helper" is a declarative agent with the returns policy from SharePoint and one API action that lists tickets. Sameer asks in Teams, "Show me Priya's open tickets." The action calls AirPure's ticket API with Sameer's own delegated identity, and the API returns the tickets he may see. A colleague in marketing asks the same question and the API answers `403`, so Copilot says they don't have access. The permission lives in the API, not in the agent's instructions.

> **Boundary check:** you can't put your own checks between Microsoft's orchestrator and its model. If you need a citation check in code, a specific model or your own guards, that's a custom engine agent.

**Edge cases and exceptions:**

- **Staff without the licence** don't see the agent at all. Plan a route for them (a Copilot Studio agent in Teams, or the web app), and confirm licensing on Microsoft Learn.
- **Connector permissions not mapped.** Either everyone sees everything or nobody sees anything. Test with two accounts that have different access.

**Measure success with:** weekly active users, tasks completed inside Teams, deflected tickets, and user satisfaction.

**Read next:** [Ch 4 · Copilot Studio vs code](#azure-agents).

> **Mini-challenge:** spot the bug. An agent tool is declared as `create_replacement_request(customer_id, order_id)`, and the model fills in both arguments from the conversation.

<details><summary>Answer</summary>

The model chooses **whose** data to touch. A customer who writes "my friend's order is A-55822, replace that one too" could steer it. Remove `customer_id` from the tool's parameters and take it from the signed-in session in code; then check that the order belongs to that customer before doing anything.

</details>

---

## Family D · See and hear

### 11. Voice bots and contact-centre AI

**In plain English:** voice AI turns speech into text and back, so every text pattern on this page can run on phone calls. Live voice adds one brutal constraint: latency, because silence on a phone line feels broken.

**In one line:** a call-centre colleague who listens, takes perfect notes, and, if you allow it, answers the phone at 3 a.m. Where the analogy breaks: a colleague hears sarcasm, hesitation and a crying baby in the background. Transcription gives you words; sentiment scores are guesses about the rest.

**Real-world scenario:** Priya phones instead of writing. The call is transcribed, turned into the same ticket form as an email, summarised for the next agent, and checked for "customer threatens to cancel". At night, a voice bot answers "Where's my order?" calls and hands everything else to a morning callback.

**Azure architecture:**

```mermaid
flowchart TB
  P["Phone call"] --> ACS["Azure Communication Services<br/>call automation"]
  ACS --> RT{"Real time or after the call?"}
  RT -->|"live bot"| VL["Speech-to-speech<br/>Voice Live or realtime audio models"]
  RT -->|"after the call"| BT["Batch transcription<br/>Azure AI Speech"]
  VL --> AG["Agent with tools and handoff"]
  BT --> SUM["Summary, ticket form, sentiment<br/>Azure OpenAI structured outputs"]
  SUM --> CRM["Ticket system"]
```

**Options to choose between:**

| Option | How it works | Best for | Watch out | Azure service |
|---|---|---|---|---|
| **Post-call analytics** | Record, transcribe, summarise, score | Quality checks, summaries, trends | Consent and retention rules | Azure AI Speech batch transcription + Azure OpenAI |
| **Agent assist (live)** | Live transcript; suggestions shown to the human agent | Helping people, low risk | Latency; distracting suggestions | Azure AI Speech real-time + Azure OpenAI |
| **Classic voice bot** | Speech-to-text → LLM → text-to-speech | Simple, controllable flows | Feels slower; three hops of latency | Azure AI Speech + Azure OpenAI |
| **Speech-to-speech real time** | One real-time pipeline or model handles listening and speaking | Natural, interruptible conversation | Newer services: check status, regions and cost | Voice Live API, realtime audio models in Foundry |
| **Full contact centre** | A packaged product with routing and agents | Large operations | Product licensing; less custom | Dynamics 365 Contact Center |

**How to choose:** start with post-call analytics: high value, no customer ever hears the AI. Then agent assist. Only then a customer-facing voice bot, with a human always one sentence away.

**Watch out:** consent to record, accents and background noise, latency (people hang up after a few seconds of silence), and voice cloning rules (custom neural voices need approval and consent).

**Worked example:** a latency budget for the night-time bot answering "Where's my order?" (illustrative numbers):

| Stage | Time |
|---|---|
| Speech recognition notices she stopped talking | 300 ms |
| Model's first words | 600 ms |
| Order lookup tool | 200 ms |
| First audio from speech synthesis | 200 ms |
| **Total, streaming the reply into synthesis** | **1.3 s** |

If synthesis waits for the model's whole reply instead, add the full generation time (say another 1.5 s): about 2.8 seconds of silence, which callers hear as a dropped line.

> **Boundary check:** post-call analytics doesn't need low latency; live bots do. Don't build real-time plumbing for a summary someone reads tomorrow. And complaints, vulnerable callers and legal threats always go to a person.

**Edge cases and exceptions:**

- **Barge-in.** The caller interrupts mid-sentence. The bot must stop speaking and listen; check that your chosen service supports interruption.
- **Spoken order numbers.** "A-five-five-eight..." is easily misheard. Read the number back for confirmation, or use phrase lists or custom speech.

**Measure success with:** word error rate on your own calls, summary acceptance rate, average handling time, and for bots, containment without repeat calls.

**Read next:** [Ch 5 · Speech](#azure-beyond-text), [Ch 4 · Agents](#azure-agents).

### 12. Vision and inspection

**In plain English:** vision AI answers questions about images: what's in them, what text they contain, whether they show a defect. Treat its output as evidence for a decision, never as the decision.

**In one line:** a sharp-eyed inspector who looks at every photo, never gets bored, and knows when to call a human. Where the analogy breaks: an inspector picks the unit up and turns it over. The model sees only one photo, from one angle, in whatever light the customer had.

**Real-world scenario:** Priya attaches a photo. Is the fan housing cracked (defect), or is it a dusty filter (how-to)? In a warehouse, cameras check returned units before they're resold.

**Options to choose between:**

| Option | How it works | Best for | Watch out | Azure service |
|---|---|---|---|---|
| **Multimodal LLM** | Send the image with a question and a strict schema | Varied photos, reasoning ("does this match the complaint?") | Cost per image; can misread small details | Azure OpenAI vision-capable models |
| **Prebuilt image analysis** | Captions, tags, objects, OCR | Reading serial numbers, general tagging | Generic labels only | Azure AI Vision |
| **Custom image model** | Train on your own labelled photos | Specific defects at high volume | Needs labelled images; retraining | Azure Machine Learning (AutoML for images) |
| **Video analysis** | Index scenes, speech and text in video | Unboxing videos, training content | Cost and processing time | Azure AI Video Indexer, Content Understanding |
| **Edge inference** | Run a small model on a device | Factory lines, no reliable network | Model size and updates | Azure ML models exported to ONNX on edge devices |

**How to choose:** multimodal LLM for low-volume, varied photos. A custom model for high-volume, narrow inspection. Azure AI Vision for OCR and tagging.

**Watch out:** faces and personal data in photos, lighting and angle, and treating an image classification as final for a refund decision (it should be evidence for a human, not the verdict).

**Worked example:** each photo goes through a strict schema: `visible_damage`, `damage_location`, `matches_complaint`, `image_usable`. Priya's photo returns a cracked housing that matches her rattle complaint, so it's attached as evidence for Sameer. Another customer's photo is dark and blurred: `image_usable` is false, so the reply asks for a new photo instead of guessing. A false accept costs AirPure a unit; a false reject costs an annoyed customer who reaches Sameer anyway.

> **Boundary check:** vision can't see what the photo doesn't show, such as a fault inside the fan motor. Whether a photo is genuinely of this customer's unit is a fraud question for other controls, not something the model can settle.

**Edge cases and exceptions:**

- **Faces and addresses** on shipping labels. Treat images as personal data: crop or blur before storing.
- **Photos of screens or screenshots of photos.** Quality drops sharply. Ask for a direct photo.

**Measure success with:** precision and recall per defect type, false accept rate (the costly one), and human override rate.

**Read next:** [Ch 5 · Beyond text](#azure-beyond-text).

> **Mini-challenge:** in a pilot, the vision check says `matches_complaint = true` for 98% of photos. Nandini is delighted. What's suspicious?

<details><summary>Answer</summary>

The pilot probably contains almost no negative examples: customers who complain mostly send photos of damaged units. With no undamaged or mismatched photos in the answer key, you can't measure the false accept rate, which is the costly one. Add undamaged units, wrong products and blurry shots to the test set before trusting the 98%.

</details>

---

## Family E · Data and scale

### 13. Recommendations and personalisation

**In plain English:** recommendations pick a few items, from many, that this person is most likely to want next. The model's job is ranking; deciding what's worth recommending at all is a business rule.

**In one line:** the shop assistant who remembers you bought the AirPure 300 last spring and mentions, just once, that your filter is due. Where the analogy breaks: a shop assistant forgets you unless you're a regular who likes being remembered. A system remembers everything unless you design consent and forgetting into it.

**Real-world scenario:** after Priya's replacement arrives, AirPure suggests the right replacement filter and a help article on placement, rather than another purifier.

**Options to choose between:**

| Option | How it works | Best for | Watch out | Azure service |
|---|---|---|---|---|
| **Rules** | "Bought X → suggest filter for X" | Clear, explainable cases | Doesn't scale to many products | Your code |
| **Content-based (embeddings)** | Embed products and articles; recommend the nearest to what the user viewed | Cold start, text-rich catalogues | Recommends "more of the same" | Azure OpenAI embeddings + vector search |
| **Collaborative filtering** | "People like you bought…" from interaction history | Large catalogues with history | Needs volume; cold start | Azure Machine Learning |
| **Hybrid + LLM explanation** | Retrieve candidates by embeddings or ML, rank, let an LLM write the "why" | Rich, explainable suggestions | Cost; the "why" must be true | Vector store + Azure OpenAI |

**How to choose:** rules plus embeddings get you far. Add collaborative filtering when you have the interaction data. Use an LLM to *explain*, not to *pick*.

**Watch out:** feedback loops (only recommending what was already popular), privacy (use consented data), and creepy over-personalisation.

**Worked example:** after Priya's replacement ships, rules produce two candidates: the AirPure 300 filter and a placement article. A business rule suppresses sales suggestions (another purifier) while a defect ticket is open. To prove value, run an A/B test for four weeks: half the customers see generic best sellers, half see the filter and article. Compare clicks, filter subscription sign-ups and opt-outs between the groups.

> **Boundary check:** predicting past clicks well offline doesn't prove business value; only a controlled experiment does. And collaborative filtering needs history: for brand-new customers, rules and content-based methods carry the load.

**Edge cases and exceptions:**

- **Out-of-stock items.** Filter them at serve time, not at training time, or the top slot shows something nobody can buy.
- **Popularity loops.** Popular items get shown, so they get clicked, so they get shown. Reserve a slot for exploration.

**Measure success with:** click-through and conversion against a control group (A/B test), coverage of the catalogue, and opt-outs.

**Read next:** [Embeddings](#azure-embeddings), [Semantic search](#azure-semantic-search), [Ch 5 · Azure ML](#azure-beyond-text).

### 14. Talk to your data (text-to-SQL analytics)

**In plain English:** text-to-SQL turns a plain-English question into a database query, runs it safely and shows the result with the query beside it. The model translates; the database does the maths.

**In one line:** a data analyst who speaks plain English, writes the SQL, and shows you the query so you can check the maths. Where the analogy breaks: a human analyst knows that "customers" in finance excludes test accounts. The model only knows what your schema notes and examples tell it.

**Real-world scenario:** the AirPure ops manager asks "How many AirPure 300 defect tickets did we get per week since March, and what share were repeat customers?" The system writes SQL against the support database, runs it read-only, and shows a chart, the numbers and the query.

**Azure architecture:**

```mermaid
flowchart TB
  Q["Question plus user identity"] --> SC["Schema context<br/>tables, columns, sample queries, business terms"]
  SC --> GEN["Model writes SQL<br/>strict schema: sql, explanation"]
  GEN --> VAL["Validate in code<br/>parse, SELECT only, allowed tables, row limit"]
  VAL --> RUN["Run with a read-only identity<br/>row-level security, timeout"]
  RUN --> ANS["Answer with numbers, chart and the SQL shown"]
```

**Options to choose between:**

| Option | How it works | Best for | Watch out | Azure service |
|---|---|---|---|---|
| **Direct text-to-SQL** | Model sees the schema and writes SQL | Small, clean schemas | Wrong joins; dangerous queries | Azure OpenAI + your database |
| **Semantic layer** | Model picks from defined metrics and dimensions, not raw tables | Business users, consistent numbers | Up-front modelling work | A semantic model (for example Power BI or Fabric) |
| **Example-retrieval text-to-SQL** | Retrieve similar question → SQL pairs and include them | Large or messy schemas | Keep the examples current | Azure AI Search + Azure OpenAI |
| **Built-in data copilots** | Ask questions inside the analytics product | Teams already on Fabric or Power BI | Product limits and licensing; check current features | Fabric data agents, Copilot in Power BI |

A guard you should always have, whatever option you choose (shape only):

```python
import sqlglot

ALLOWED_TABLES = {"tickets", "orders", "products"}

def check_sql(sql: str) -> str:
    statements = sqlglot.parse(sql, read="tsql")  # every statement, not just the first
    if len(statements) != 1 or statements[0] is None:
        raise ValueError("SQL_ONE_STATEMENT_ONLY")
    tree = statements[0]
    if tree.key != "select" or tree.args.get("into"):  # SELECT ... INTO writes a table
        raise ValueError("SQL_NOT_SELECT")
    tables = {t.name.lower() for t in tree.find_all(sqlglot.exp.Table)}
    if not tables <= ALLOWED_TABLES:
        raise ValueError("SQL_TABLE_NOT_ALLOWED")
    return sql
```

**How to choose:** a semantic layer when numbers must match the official reports. Direct or example-retrieval text-to-SQL for exploration by analysts who can read SQL.

**Watch out:** the model is not the security layer. Use a **read-only** login, row-level security, timeouts and row limits. Also watch for subtly wrong answers: a missing `WHERE` clause gives a confident, wrong total.

**Worked example:** "How many AirPure 300 defect tickets per week since March?" The generated SQL counts tickets that were merged as duplicates, so the weekly numbers come out about 18% too high (illustrative). The answer-key comparison catches it. The fix isn't a cleverer prompt: create a view, `v_tickets_reportable`, with the merge rule built in, and allow only that view. Every later question inherits the rule.

> **Boundary check:** text-to-SQL can't settle business definitions nobody has agreed ("what is an active customer?"). And it shouldn't run on the live order database's primary: one heavy query at peak hurts real customers. Point it at a replica or the warehouse.

**Edge cases and exceptions:**

- **Two statements in one string.** "`SELECT ...; DROP ...`" must be refused even though it starts with a `SELECT`. The guard below parses every statement and requires exactly one.
- **`SELECT ... INTO`** creates a table in T-SQL while looking like a read. The guard rejects it, and the read-only login is the backstop.

**Measure success with:** execution accuracy (does the result match a hand-written query on an answer key?), the share of questions answered, and wrong-but-confident answers (target: zero).

**Read next:** [RAG patterns · structured data RAG](#azure-rag-patterns), [Ch 4 · tools](#azure-agents).

### 15. Code and developer-productivity assistants

**In plain English:** AI coding assistants suggest, explain and review code. They speed up the typing and searching parts of development; they don't replace review, tests or design judgement.

**In one line:** a pair programmer who has read your whole codebase and never minds explaining it again. Where the analogy breaks: a pair programmer remembers yesterday's design discussion. An assistant knows only what's in its context window and its index.

**Real-world scenario:** AirPure's small dev team wants help with code completion, a bot that reviews pull requests for missing tests, and a "where is the return window calculated?" search across their repositories.

**Options to choose between:**

| Option | How it works | Best for | Watch out | Azure / Microsoft option |
|---|---|---|---|---|
| **Buy** | An off-the-shelf coding assistant in the IDE and on pull requests | Most teams | Licensing; data and policy settings | GitHub Copilot |
| **Code search with RAG** | Index the repositories, ask questions, get answers with file links | Onboarding, large legacy codebases | Indexing secrets by mistake | Azure AI Search + Azure OpenAI |
| **PR review or test-generation bot** | A pipeline step calls a model on the diff | Team-specific rules | Noisy comments; keep it advisory | Azure DevOps or GitHub Actions + Azure OpenAI |
| **Custom coding agent** | An agent that edits code in a sandbox and opens a pull request | Repetitive migrations | Must be reviewed like any human change | Agent Framework, Container Apps sandboxes |

**How to choose:** buy for everyday coding. Build only for team-specific jobs (your coding rules, your migration).

**Watch out:** secrets in indexed code, licence and provenance of generated code, and approving AI pull requests without reading them.

**Worked example:** AirPure's PR review bot reads a diff that changes the return-window calculation and comments, "No test covers the 30-day boundary." The developer adds tests for day 30 and day 31, and the day-31 test fails: an off-by-one. Over a month (illustrative) the bot posts 120 comments and 45 are accepted, 37.5%. The noisiest rule, naming style, produced 50 comments with 3 accepted, so the team switches it off and the acceptance rate climbs.

> **Boundary check:** keep the bot advisory. Make it a required check and every false positive becomes a tax on every pull request. Blocking checks should be deterministic: tests, linters, secret scanners.

**Edge cases and exceptions:**

- **Secrets in the index.** Scan repositories before indexing, and exclude environment and config files.
- **Huge diffs.** A 5,000-line change won't fit usefully in context. Review per file, or skip with a note saying so.

**Measure success with:** pull-request cycle time, review comments accepted, and defects that escaped review (should not go up).

**Read next:** [Ch 4 · Agents](#azure-agents), [Ch 6 · Production](#azure-production).

### 16. Batch enrichment pipelines

**In plain English:** batch enrichment runs the same AI step over a large pile of records when nobody is waiting for the answer. You trade speed for price and throughput.

**In one line:** a night shift that reads millions of records while everyone sleeps, at half the price of the day shift. Where the analogy breaks: a night-shift worker who gets record one wrong notices by record ten. A batch job repeats the mistake two million times unless you sample first.

**Real-world scenario:** AirPure wants every ticket from the last five years labelled with issue type, product and sentiment, to find which component fails most. That's two million tickets. Nobody needs the answers in real time.

**Azure architecture:**

```mermaid
flowchart TB
  SRC["Source data<br/>database, data lake, Fabric"] --> PREP["Prepare JSONL requests<br/>one line per record, with an id"]
  PREP --> BAT["Azure OpenAI Batch API<br/>asynchronous, 24-hour target"]
  BAT --> RES["Results file"]
  RES --> CHK["Validate and checkpoint<br/>schema, retries for failed lines"]
  CHK --> SINK["Write back<br/>data lake, database, search index"]
```

**Options to choose between:**

| Option | How it works | Best for | Watch out | Azure service |
|---|---|---|---|---|
| **Batch API** | Upload a file of requests; collect results later | Large volumes, no rush; costs about half the standard price (confirm on the pricing page) | Results within a 24-hour window, not instantly | Azure OpenAI global batch |
| **Throttled online calls** | Your job calls the normal API with rate limiting | Smaller jobs, results needed in hours | Rate limits (429s); retries | Functions, Container Apps jobs |
| **Data platform pipelines** | AI steps inside your data pipelines | Data already in a lakehouse | Version the prompts with the pipeline | Data Factory, Fabric, Databricks on Azure |
| **Search enrichment** | AI skills run while indexing | Making documents searchable | Skill costs; reprocessing on change | Azure AI Search skillsets |
| **Provisioned throughput** | Reserved model capacity | Steady, very high volume | You pay for capacity even when idle | Provisioned deployments |

**How to choose:** the Batch API for anything that can wait a day. Online calls with throttling when it can't. Provisioned throughput only for steady, predictable volume.

**Watch out:** one bad prompt multiplied by two million (always run 100 records and check them before the full run), failed lines that nobody retries, and no record of which prompt version produced which label.

**Worked example:** labelling AirPure's 2,000,000 old tickets:

| Step | What happens | Result |
|---|---|---|
| Pilot 1 | 100 tickets against the answer key | 91 correct; all 9 misses confuse billing and delivery |
| Fix | Clarify those two labels in the prompt, now `label-v3` | |
| Pilot 2 | A fresh 100 | 97 correct |
| Full run | Split into several input files (check the current per-file limits) | 0.4% of lines fail: 8,000 |
| Clean-up | Resubmit only the 8,000 failed ids | Every row stamped `label-v3` |

> **Boundary check:** batch suits work that can wait for the 24-hour target window; it's not a queue for urgent items. And half the per-token price is still a large bill at two million records, so multiply tokens per record by records before you submit.

**Edge cases and exceptions:**

- **Lines blocked by the content filter** won't succeed on retry. Send them to a review list instead of looping.
- **Prompt edited mid-run.** Half the rows have different labels for the same text. Stamp the prompt version on every row, and never change it within a run.

**Measure success with:** accuracy on a sampled answer key, cost per 1,000 records, and the share of records failed or retried.

**Read next:** [Tokens and cost](#azure-tokens-cost), [Calling the model · batch](#azure-api-calls).

### 17. Classic ML prediction (forecasting, anomaly detection, churn)

**In plain English:** classic machine learning learns a pattern from rows of past data, such as weekly sales or customer behaviour, and outputs a number or a probability. For numbers over tables, it's usually cheaper, faster and more accurate than a language model.

**In one line:** the calculator in a world of poets. When the question is a number, use the tool built for numbers. Where the analogy breaks: a calculator is always right about arithmetic. An ML model is only as right as the past is a guide to the future.

**Real-world scenario:** AirPure needs to forecast filter demand per region for the next 12 weeks, spot unusual spikes in defect tickets the day they start, and score which customers might not renew their filter subscription. These are **numbers over tables and time**, not language.

**Options to choose between:**

| Option | How it works | Best for | Watch out | Azure service |
|---|---|---|---|---|
| **AutoML** | Tries many algorithms and settings, picks the best | Forecasting, classification, regression on tables | Still needs good features and honest validation | Azure Machine Learning AutoML |
| **Custom training** | Your own scikit-learn, LightGBM or PyTorch code, tracked with MLflow | Full control, special problems | MLOps effort | Azure Machine Learning |
| **Time-series functions in the data platform** | Built-in decomposition and anomaly functions over time series | Monitoring metrics and event streams | Less custom | Azure Data Explorer, Fabric Real-Time Intelligence |
| **LLM on tabular data** | Ask a model to "predict" from a table in the prompt | Almost never | Expensive, slow, not calibrated, not reproducible | Don't |

**When classic ML beats an LLM:** the input is a table of numbers; you need a calibrated probability ("72% chance of churn"); you score millions of rows cheaply in milliseconds; or you must explain which features drove the prediction. An LLM still helps *around* the model: writing the feature-engineering code, explaining a forecast to a manager in plain English, or turning ticket text into features the ML model can use.

**Watch out:** data leakage (training on information you won't have at prediction time), drift over time, and no baseline (always compare against "same as last year").

**Worked example:** forecasting filter demand per region (illustrative errors). The naive baseline, "same week last year", has a MAPE of 22%. An AutoML model gets 14%. An LLM handed the same table in a prompt gives two different forecasts on two runs, with no error bars. Keep the AutoML model, and use the LLM to write the one-paragraph explanation the warehouse manager reads.

> **Boundary check:** ML needs history that resembles the future. The AirPure 500 has none, so use a similar product's history or human judgement until data builds up. And a churn score predicts; it doesn't tell you what to do about it.

**Edge cases and exceptions:**

- **Leakage.** A churn model trained with "cancellation date" as a feature looks brilliant and is useless. Use only data you'd have at prediction time.
- **Decisions about people.** Explain which features drove a score, and review for unfair effects before acting on it.

**Measure success with:** forecast error (for example MAPE) against a naive baseline, precision and recall for anomalies and churn, and business uplift from acting on the scores.

**Read next:** [Ch 5 · Azure Machine Learning](#azure-beyond-text), [Choosing and customising models](#azure-models).

> **Mini-challenge:** the ops manager wants three things: (a) a weekly chart of defect tickets, (b) a list of customers likely to cancel their filter subscription, and (c) labels on two million old tickets. Which type and which option for each?

<details><summary>Answer</summary>

(a) Type 14, talk to your data, through a reviewed view or semantic layer so the weekly numbers match the official reports. (b) Type 17, classic ML: a churn model from AutoML, with a calibrated probability. (c) Type 16, the Batch API, after a 100-ticket pilot. Notice that (c) feeds (a): once old tickets carry labels, the chart can go back five years.

</details>

---

## Which project type am I?

Answer the questions top to bottom. Most projects stop at the first "yes".

**In plain English:** the tree asks about the output and the input, never about the screen. Each question rules out a whole family.

**The everyday analogy:** an A&E triage nurse doesn't ask "which ward would you like?". They ask a few questions in a fixed order, the most dangerous first, and the ward follows. Where the analogy breaks: patients have one main problem; projects often have two or three, so you may land in several boxes, and that's fine.

```mermaid
flowchart TB
  S["What is the core job?"] --> N{"Is the answer a number<br/>from tables or time series?"}
  N -->|"yes"| ML["17 · Classic ML<br/>or 14 · Talk to your data"]
  N -->|"no"| ACT{"Must it change something<br/>in another system?"}
  ACT -->|"yes"| AGT["9 · Agent or workflow<br/>10 if it lives in Microsoft 365"]
  ACT -->|"no"| IN{"Is the input a photo,<br/>audio or video?"}
  IN -->|"yes"| SEN["11 · Voice<br/>or 12 · Vision"]
  IN -->|"no"| OUT{"What comes out?"}
  OUT -->|"fields or JSON"| EXT["4 · Extraction"]
  OUT -->|"a label"| CLS["5 · Classification"]
  OUT -->|"shorter text"| SUM["6 · Summarisation"]
  OUT -->|"new text"| GEN["7 · Generation<br/>or 8 · Translation"]
  OUT -->|"an answer from documents"| RAG["2 · RAG assistant"]
  OUT -->|"a list of documents"| SRCH["3 · Semantic search"]
  OUT -->|"a conversation"| CHAT["1 · Chat assistant"]
```

Then ask two more questions that change everything:

- **Does it need an answer now, or by tomorrow?** If tomorrow, it's also a **16 · Batch** project, and it just got cheaper.
- **Is it about suggesting things to a person?** Then look at **13 · Recommendations**.

> **Try this yourself:** run your own project idea through the tree. If you land on two or three boxes, that's normal. Read on.

> **Boundary check:** the tree finds the project type, not the design. Two type 2 projects can still need very different options (classic RAG or agentic retrieval). Use the tree to pick the card, then let the card's options table and your answer key pick the design.

> **Mini-challenge:** run this through the tree: "A Teams bot that tells store managers whether next week's filter stock is enough."

<details><summary>Answer</summary>

The first question catches it: the answer is a number from tables and time series. The core is 17 (a demand forecast) plus 14 (comparing the forecast with stock levels). Teams is only the delivery channel, which may make it a 10 for the front end. A chat-only build that "asks the model" would repeat the hook's mistake.

</details>

## All 17 at a glance

| # | Project type | Typical latency | Risk if wrong | Cost per item | Build difficulty | Human in the loop |
|---|---|---|---|---|---|---|
| 1 | Conversational assistant | Seconds, streamed | Medium to high (customer-facing) | Medium, grows with chat length | Medium | Handoff path required |
| 2 | RAG knowledge assistant | 2–8 seconds | Medium (wrong policy) | Medium | Medium | Optional; citations let users check |
| 3 | Semantic search | Under a second | Low (people read the results) | Low | Low to medium | Not needed |
| 4 | Document extraction | Seconds per document | High (bad data spreads) | Low to medium | Medium | Review queue for low confidence |
| 5 | Classification and routing | Milliseconds to a second | Low to medium | Very low | Low | Spot checks |
| 6 | Summarisation | Seconds | Medium (dropped facts) | Medium | Low to medium | When someone acts on it |
| 7 | Content generation | Seconds | Medium to high (brand, facts) | Medium | Low | Editor approves |
| 8 | Translation | Seconds | Medium; high for legal text | Low | Low | For legal and marketing text |
| 9 | Agents and workflows | Seconds to minutes | High (real actions) | Medium to high | High | Approval before actions |
| 10 | Microsoft 365 extensions | Seconds | Medium | Licence-driven | Low to medium | Depends on actions |
| 11 | Voice and contact centre | Sub-second (live) or minutes (after the call) | Medium to high | Medium to high | High | Human always reachable |
| 12 | Vision and inspection | Seconds | Medium to high | Medium | Medium | For money-related decisions |
| 13 | Recommendations | Milliseconds | Low | Low | Medium | Not needed |
| 14 | Talk to your data | Seconds | High (confident wrong numbers) | Medium | Medium to high | Show the SQL; analysts verify |
| 15 | Developer productivity | Seconds | Medium (bugs, secrets) | Licence or medium | Low (buy) to high (build) | Code review as usual |
| 16 | Batch enrichment | Hours | Medium (errors at scale) | Lowest per item | Medium | Sample checks before the full run |
| 17 | Classic ML prediction | Milliseconds | Medium | Very low | Medium to high | For decisions on people |

> **Boundary check:** the ratings are relative and typical, not measured. A type 3 search over medical records is high risk; a type 9 agent that only books meeting rooms is low. Re-rate each row for your own data and actions before you use the table to plan reviews.

> **Aha!** Look at the last column. The riskier the action, the closer the human sits to the model. That single idea (rule 12: *the model proposes, a person approves, code acts*) is what separates AI projects that ship from AI projects that get switched off.

## Combining types: real products are cocktails

Almost no real product is one pure type. The AirPure Support Copilot you build in this playbook is four types working together, plus two more from Chapter 5:

**In plain English:** most products chain several types together, and each link's mistakes flow into the next one.

**The everyday analogy:** a restaurant kitchen has stations: starters, grill, pastry. The head chef tastes at every station, not just the plate leaving the pass, because a salty sauce and an overcooked steak need different fixes. Where the analogy breaks: chefs can taste in seconds; your "tasting" is an answer key per part, which must be written before you need it.

```mermaid
flowchart TB
  T["Priya's ticket<br/>email, chat, phone call or photo"]
  T --> V["11 · Voice<br/>calls become text"]
  T --> VI["12 · Vision<br/>photo of the cracked housing"]
  V --> EX["4 · Extraction<br/>the ticket form in strict JSON"]
  T --> EX
  EX --> CL["5 · Classification<br/>issue type and priority"]
  CL --> RG["2 · RAG<br/>warranty clause with a citation"]
  RG --> AG["9 · Agent<br/>order lookup, replacement proposal"]
  VI --> AG
  AG --> H["Sameer approves"]
```

| Part | Project type | What it contributes | Where you build it |
|---|---|---|---|
| Read the ticket | 4 · Extraction | The form: summary, product, order number, mood | [Ch 1](#azure-how-ai-thinks), [Ch 2](#azure-workbench) |
| Label and route | 5 · Classification | Issue type and priority, with a cheap model first | [Prompt engineering](#azure-prompt-engineering), [Models](#azure-models) |
| Know the policies | 2 · RAG | The warranty answer, cited | [Ch 3](#azure-rag-search), [RAG patterns](#azure-rag-patterns) |
| Act on it | 9 · Agent | Order lookup and a replacement request, approved by a human | [Ch 4](#azure-agents) |
| Hear and see | 11 · Voice, 12 · Vision | Calls and photos join the same flow | [Ch 5](#azure-beyond-text) |

**The rule for cocktails:** build and **measure each type separately** first. Each one gets its own answer key and its own score. If you only measure the whole system ("did Sameer like the result?"), you'll never know which part to fix when the score drops.

> **Real-world scenario:** a team ships an extraction + RAG + agent product and measures only the final reply quality. It drops from 88% to 74% after a release. Three days of arguing follow: was it the new chunking, the new prompt, or the new model? With a score per part, the answer would have taken three minutes: retrieval recall fell when chunks got smaller.

**Worked example: why errors compound.** Say, illustratively, that extraction is right 95% of the time, classification 95% and retrieval 90%. If their errors were independent, a ticket gets all three right only about 81% of the time (0.95 × 0.95 × 0.90). Three parts that each look fine produce a product where roughly one ticket in five has something wrong. That's why every link has its own target, and why the weakest link is where you spend the next sprint.

**Edge cases and exceptions:**

- **Errors that cancel out.** A wrong label can still route to the right team by luck, so the end-to-end score hides a broken part. Per-part scores expose it.
- **Errors that amplify.** A wrong product name from extraction makes retrieval fetch the wrong manual, and the agent then proposes the wrong replacement. Put the cheapest check (is the product in the catalogue?) as early as possible.

> **Mini-challenge:** after a release, end-to-end reply quality falls from 88% to 80%. Per-part scores: extraction 96% (was 96%), classification 94% (was 95%), retrieval recall 78% (was 91%). Where do you look first?

<details><summary>Answer</summary>

Retrieval. It fell 13 points while the others barely moved. Check what changed in ingestion or chunking in that release, and re-run the retrieval answer key on the old and new index side by side. Don't touch the prompts yet.

</details>

## The first two weeks of any AI project

Whatever type you landed on, the first two weeks look almost the same. They're the cheapest weeks of the project, and they decide whether the rest goes well.

**In plain English:** spend the first fortnight learning what "good" means and measuring today's process, then build the thinnest possible version and score it. The goal is a decision, not a product.

**The everyday analogy:** before a kitchen refit, a good builder measures the room, asks how you cook, and fits one cupboard to check the walls are straight. Only then do they order the whole kitchen. Where the analogy breaks: a wonky wall shows itself; a weak AI output looks fine until you score it against the answer key.

### Week 1: understand and measure

| Day | Do this | You end the day with |
|---|---|---|
| **1** | Fill the **use-case canvas** (below) with the people who do the job today | One page everyone agrees on |
| **2** | Collect **30–50 real examples**, de-identified, including ugly and edge cases | A small, honest test set |
| **3** | Write the **answer key**: the correct output for each example, written by people who do the job | The ruler you'll measure everything with |
| **4** | Measure the **baseline**: how long and how accurate is the job today, by hand? | The number the AI must beat |
| **5** | Try the **lowest rung of the technique ladder** in the Foundry playground: one prompt, strict schema, a small model | A first, rough score against the answer key |

### Week 2: a thin slice, end to end

| Day | Do this | You end the day with |
|---|---|---|
| **6–7** | Build the thinnest end-to-end slice: input → guard → model → checks → outcome, in your real stack | Working code that touches the real system (in test) |
| **8** | Automate the evaluation: one command scores the slice against the answer key | A repeatable score |
| **9** | Estimate cost per item and per month; run a safety review (private data, Prompt Shields, Content Safety, who approves actions) | A cost estimate and a risk list |
| **10** | Demo to the business **with numbers**: baseline vs AI, cost, risks, next steps | A clear go, change or stop decision |

The days aren't separate chores. Here's how each day's output feeds the Day 10 decision:

```mermaid
flowchart LR
  subgraph W1["Week 1 · understand and measure"]
    cv["Day 1<br/>Use-case canvas"] --> ex["Day 2<br/>30–50 real examples"]
    ex --> key["Day 3<br/>Answer key"]
    ex --> base["Day 4<br/>Baseline by hand"]
    key --> first["Day 5<br/>First rough score"]
  end
  subgraph W2["Week 2 · a thin slice"]
    slice["Days 6–7<br/>End-to-end slice"] --> ev["Day 8<br/>One-command evaluation"]
    cost["Day 9<br/>Cost estimate and risk list"]
    demo["Day 10<br/>Demo with numbers"]
  end
  key --> ev
  first --> slice
  base --> demo
  ev --> demo
  cost --> demo
  demo --> dec{"Go, change or stop?"}
```

### The use-case canvas

| Question | AirPure example |
|---|---|
| Who is the user, and what job are they doing? | Support agents reading tickets and replying |
| What goes in? | One ticket, loaded by id (text, sometimes a photo) |
| What comes out? | The ticket form in strict JSON, plus a draft reply |
| Which project type(s)? | 4 Extraction, 5 Classification, later 2 RAG and 9 Agent |
| What does a wrong answer cost? | Medium: a wrong reply annoys a customer; a wrong replacement costs money |
| Private data involved? | Names, addresses, order numbers: never in logs |
| Who approves actions? | The support agent, every time |
| What if the AI is down? | Agents work as they do today, by hand |
| How will we measure it? | Field precision and recall; reply acceptance rate; minutes per ticket |
| What does "good enough to pilot" mean? | Field recall above the baseline set in week 1, zero invented order numbers |

> **Watch out!** The most common mistake in week 1 is skipping the answer key "because we'll know good output when we see it". You won't. Without the answer key, every prompt change becomes an argument about feelings. Write it **before** you tune a single prompt.

> **Boundary check:** two weeks buys a go, change or stop decision, not a launch. The thin slice skips scale, monitoring and most of the security work in [Ch 6](#azure-production). And 30–50 examples tell you whether the idea works, not how it behaves on the rare 1%; grow the answer key during the pilot.

**Edge cases and exceptions:**

- **You can't use real data yet** because of privacy approvals. De-identify a sample by hand rather than inventing examples; invented examples are always too tidy.
- **The people who do the job disagree on the answer key.** That's a finding, not a nuisance: if two support agents label the same ticket differently, the model can't beat their agreement rate. Settle the rule, then write the key.

> **Mini-challenge:** fill the canvas for your own project in 15 minutes. If you can't answer "what does a wrong answer cost?", stop and find out. That answer decides how much human review you need.

## Anti-patterns: the wrong shape, again and again

| Anti-pattern | What it looks like | The right shape |
|---|---|---|
| **Chatbot for everything** | A chat window on top of a numbers problem | Talk to your data (14) or classic ML (17) |
| **LLM as a database** | Asking the model facts about your company without retrieval | RAG (2) or tools (9) |
| **Agent for a fixed process** | A free-roaming agent for a five-step approval that never changes | A fixed workflow with AI steps (9, lowest rung) |
| **Real time for no reason** | Live calls for a report nobody reads until Monday | Batch enrichment (16) at about half the price |
| **Generation when they wanted search** | A paragraph answer when users wanted the documents | Semantic search (3) |
| **One score for a cocktail** | Measuring only the final output of a multi-part system | A score per part |

> **Mini-challenge:** name the anti-pattern. A team builds a free-roaming agent with eight tools to process expense claims. The process is always: read the receipt, check the policy limit, route to the manager, post to finance.

<details><summary>Answer</summary>

"Agent for a fixed process". The steps never change, so use a fixed workflow: extraction (type 4) on the receipt, a policy check in code, routing, posting. The model fills in fields; code decides the order. It will be cheaper, faster and far easier to test.

</details>

## Mini-challenges

1. **Classify five ideas.** Put each into a project type: (a) "auto-fill expense claims from receipt photos", (b) "a bot that answers HR policy questions in Teams", (c) "predict which machines will fail next month", (d) "turn sales calls into CRM notes", (e) "find similar past incidents when a new one is raised". Answers: (a) 4 + 12, (b) 2 or 10, (c) 17, (d) 11 + 6 + 4, (e) 3.
2. **Pick the option.** For idea (b), when would you choose a declarative agent, a Copilot Studio agent, or a custom engine agent? Write one sentence for each.
3. **Find the human.** For each of your five answers, where exactly does a person approve or check, and what happens if they don't?
4. **Cost the batch.** Your company wants five years of support emails labelled for a one-off analysis. Which project type and which Azure option is cheapest, and what's the one step you must do before the full run?
5. **Design a cocktail.** Take your own work. Which two or three project types make up the product? Draw the diagram, and write one success measure for each part.

### Check yourself

1. Why is "chatbot" a user interface, not a project type?

<details><summary>Answer</summary>

A chat window can sit on top of almost any job: answering from documents, querying a database, taking actions. The job underneath decides the architecture and the tests; the window decides almost nothing.

</details>

2. What replaced Azure OpenAI "On Your Data" after it was retired?

<details><summary>Answer</summary>

It was retired on 14 October 2026. Build RAG with a Foundry IQ knowledge base on Azure AI Search, or with your own retrieval code calling the model.

</details>

3. When does classic machine learning beat a large language model?

<details><summary>Answer</summary>

When the input is a table of numbers or a time series, when you need a calibrated probability, when you must score millions of rows cheaply in milliseconds, or when you must explain which features drove a prediction.

</details>

4. Why should you measure each part of a combined product separately?

<details><summary>Answer</summary>

Because errors compound and can hide each other. A score per part tells you which part to fix when the overall score drops; an end-to-end score only tells you that something broke.

</details>

5. What two things must exist by the end of week 1 of any AI project?

<details><summary>Answer</summary>

An answer key (the correct output for 30–50 real examples, written by the people who do the job) and a baseline (how fast and how accurate the job is today, by hand).

</details>

6. What happens if the text-to-SQL guard checks only the first statement of the generated SQL?

<details><summary>Answer</summary>

A string like "`SELECT ...; DELETE ...`" passes the check and the second statement runs too. Parse every statement and require exactly one, and keep a read-only login as the backstop so even a missed case can't change data.

</details>

## Sources

- Microsoft Learn, *What is Microsoft Foundry?* (learn.microsoft.com/azure/foundry/what-is-foundry).
- Microsoft Learn, *Azure OpenAI On Your Data (classic)* reference and retirement notice (learn.microsoft.com/azure/foundry-classic/openai/concepts/use-your-data).
- Microsoft Learn, *What is Foundry IQ?* and *Agentic retrieval overview* (learn.microsoft.com/azure/search/agentic-retrieval-overview).
- Azure Architecture Center, *Choose an Azure service for vector search* (learn.microsoft.com/azure/architecture/guide/technology-choices/vector-search).
- Microsoft Learn, *What is Azure AI Document Intelligence?* and *Azure Content Understanding overview*.
- Microsoft Learn, *Azure AI Speech documentation* (batch transcription, real-time transcription, Voice Live).
- Microsoft Learn, *Azure Communication Services call automation*.
- Microsoft Learn, *Azure AI Translator overview* (text, document and custom translation).
- Microsoft Learn, *Azure OpenAI batch deployments* (learn.microsoft.com/azure/foundry/openai/how-to/batch).
- Microsoft Learn, *Microsoft 365 Copilot extensibility overview* (declarative agents, API plugins, Copilot connectors, custom engine agents) and *Microsoft Copilot Studio overview*.
- Microsoft Learn, *Microsoft Agent Framework overview* (learn.microsoft.com/agent-framework).
- Microsoft Learn, *What is automated machine learning (AutoML)?* in Azure Machine Learning.
- Microsoft Learn, *Azure AI Video Indexer overview*.
- Microsoft Azure Architecture Center, *Baseline Microsoft Foundry chat reference architecture*.
