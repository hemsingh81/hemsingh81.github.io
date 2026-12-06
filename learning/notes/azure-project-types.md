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

A team gets a brief: "Build an AI chatbot for our sales team so they can ask about customer accounts." Six weeks later they have a lovely chat window. Salespeople type "Which of my accounts are at risk this quarter?" and get a confident paragraph of… vibes. The bot doesn't know the numbers. It can't add up revenue. It guesses.

What went wrong? The team built a **chatbot** when the real job was **talk-to-your-data analytics** (text-to-SQL), plus a little **classic ML** (a churn score). Different project type, different architecture, different tests. The chat window was the least important part.

> **Aha!** The *user interface* (a chat box, a button, a nightly job) tells you almost nothing about the project type. The **job underneath** does: answer from documents? Pull fields out of paper? Do maths over a database? Take an action? Name the job first, and the architecture almost designs itself.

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

**In one line:** a polite receptionist who remembers what you said two minutes ago, and knows when to fetch a manager.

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

**Measure success with:** containment rate (chats resolved without a human, *without* a complaint afterwards), handoff quality, refusal correctness on out-of-scope questions, and customer satisfaction on a sample.

**Read next:** [Ch 4 · Agents](#azure-agents) (chat essentials, handoff), [Ch 6 · Production](#azure-production), [Calling the model](#azure-api-calls).

### 2. RAG knowledge assistant (Q&A over documents)

**In one line:** an open-book exam. The model doesn't answer from memory; it answers from the pages you put in front of it, and shows its working.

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

**Measure success with:** retrieval recall@k, groundedness, citation accuracy, and the share of **unanswerable** test questions correctly answered "not found".

**Read next:** [Ch 3 · RAG](#azure-rag-search), [RAG patterns](#azure-rag-patterns), [Embeddings](#azure-embeddings), [Semantic search](#azure-semantic-search).

### 3. Enterprise semantic search (no generation)

**In one line:** a librarian who understands what you *mean*, hands you the five best books, and doesn't try to summarise them for you.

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

**Measure success with:** NDCG or MRR on a labelled query set, click-through on the top 3, "zero results" rate, and time to find.

**Read next:** [Semantic search and vector stores](#azure-semantic-search), [Embeddings](#azure-embeddings).

---

## Family B · Read and transform

### 4. Document extraction (intelligent document processing)

**In one line:** a tireless data-entry clerk who reads every invoice, fills the form, and points at the exact line where each value came from.

**Real-world scenario:** AirPure receives 3,000 supplier invoices a month as PDFs and phone photos. Each must become JSON for the finance system: supplier, invoice number, date, line items, VAT, total. Anything the clerk isn't sure about goes to a person.

**Azure architecture:**

```mermaid
flowchart TB
  B["New file lands in Blob Storage"] --> F["Event Grid triggers a Function<br/>or Logic App"]
  F --> X["Extract<br/>Document Intelligence prebuilt or custom model,<br/>or Content Understanding, or an LLM with a strict schema"]
  X --> CK["Checks in code<br/>totals add up, dates valid, supplier exists"]
  CK -->|confident| OUT["Write JSON to the finance system"]
  CK -->|unsure| HR["Human review queue"]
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

**Measure success with:** field-level precision and recall on an answer key, straight-through-processing rate (documents needing no human), and errors that reached the finance system (target: zero).

**Read next:** [Ch 5 · Beyond text](#azure-beyond-text), [Ch 1 · structured output](#azure-how-ai-thinks), [Ch 6 · checking the answer](#azure-production).

### 5. Classification, tagging and routing

**In one line:** the sorting office. Every letter gets a label and a pigeonhole, in milliseconds, all day long.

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

**Measure success with:** accuracy, plus precision and recall **per label** (the rare labels are the ones that hurt), a confusion matrix, and the share of items re-routed by humans.

**Read next:** [Prompt engineering](#azure-prompt-engineering), [Choosing and customising models](#azure-models), [Tokens and cost](#azure-tokens-cost).

### 6. Summarisation (single document, many documents, meetings and calls)

**In one line:** the friend who watched the three-hour film and tells you the plot in four sentences, without making up an ending.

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

**Measure success with:** groundedness, coverage of must-include facts from an answer key, and human ratings ("could you act on this without reading the original?").

**Read next:** [Ch 5 · Speech](#azure-beyond-text), [Prompt engineering](#azure-prompt-engineering), [Ch 6 · groundedness detection](#azure-production).

### 7. Content generation (marketing, emails, product descriptions)

**In one line:** a copywriter who never gets tired, knows the brand voice, and still needs an editor.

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

**Measure success with:** editor acceptance rate (sent as-is, lightly edited, rewritten), fact errors per 100 pieces, and the business metric (click-through, conversion).

**Read next:** [Prompt engineering](#azure-prompt-engineering), [Ch 6 · Content Safety](#azure-production).

### 8. Translation and localisation

**In one line:** a bilingual colleague who knows that "AirPure" is never translated and that a "filter" is not a "strainer".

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

**Measure success with:** human quality ratings on a sample, glossary compliance rate, and post-edit effort (how much did the reviewer change?).

**Read next:** [Ch 5 · Language and Translator](#azure-beyond-text).

---

## Family C · Take action

### 9. Agents and workflow automation

**In one line:** an assistant with a company card and a strict manager: it can prepare anything, but it needs a signature before it spends money.

**Real-world scenario:** for Priya's ticket, the AirPure agent looks up order A-55821, checks it's inside the 30-day window, drafts a replacement request and a reply, and waits. Sameer clicks **Approve**. Only then does code create the replacement.

**Azure architecture:**

```mermaid
flowchart TB
  IN["Ticket or chat message"] --> AG["Agent<br/>Agent Framework or Foundry Agent Service"]
  AG --> TL["Read-only tools<br/>lookup_order, check_return_window"]
  TL --> AG
  AG --> PR["Proposed action<br/>create_replacement_request"]
  PR --> AP["Human approval<br/>Teams card or support app"]
  AP -->|approved| EX["Code executes the action<br/>idempotent, scoped to this customer"]
  AP -->|rejected| LOG["Record the decision"]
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

**Measure success with:** task completion rate, correct tool choice, actions approved vs rejected, and zero unauthorised actions.

**Read next:** [Ch 4 · Agents](#azure-agents), [Ch 6 · Production](#azure-production).

### 10. Microsoft 365 Copilot extensions and Copilot Studio agents

**In one line:** instead of building a new house, you add a room to the one everybody already lives in: Teams, Outlook and Microsoft 365 Copilot.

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

**Measure success with:** weekly active users, tasks completed inside Teams, deflected tickets, and user satisfaction.

**Read next:** [Ch 4 · Copilot Studio vs code](#azure-agents).

---

## Family D · See and hear

### 11. Voice bots and contact-centre AI

**In one line:** a call-centre colleague who listens, takes perfect notes, and, if you allow it, answers the phone at 3 a.m.

**Real-world scenario:** Priya phones instead of writing. The call is transcribed, turned into the same ticket form as an email, summarised for the next agent, and checked for "customer threatens to cancel". At night, a voice bot answers "Where's my order?" calls and hands everything else to a morning callback.

**Azure architecture:**

```mermaid
flowchart TB
  P["Phone call"] --> ACS["Azure Communication Services<br/>call automation"]
  ACS --> RT{"Real time or after the call?"}
  RT -->|live bot| VL["Speech-to-speech<br/>Voice Live or realtime audio models"]
  RT -->|after the call| BT["Batch transcription<br/>Azure AI Speech"]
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

**Measure success with:** word error rate on your own calls, summary acceptance rate, average handling time, and for bots, containment without repeat calls.

**Read next:** [Ch 5 · Speech](#azure-beyond-text), [Ch 4 · Agents](#azure-agents).

### 12. Vision and inspection

**In one line:** a sharp-eyed inspector who looks at every photo, never gets bored, and knows when to call a human.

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

**Measure success with:** precision and recall per defect type, false accept rate (the costly one), and human override rate.

**Read next:** [Ch 5 · Beyond text](#azure-beyond-text).

---

## Family E · Data and scale

### 13. Recommendations and personalisation

**In one line:** the shop assistant who remembers you bought the AirPure 300 last spring and mentions, just once, that your filter is due.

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

**Measure success with:** click-through and conversion against a control group (A/B test), coverage of the catalogue, and opt-outs.

**Read next:** [Embeddings](#azure-embeddings), [Semantic search](#azure-semantic-search), [Ch 5 · Azure ML](#azure-beyond-text).

### 14. Talk to your data (text-to-SQL analytics)

**In one line:** a data analyst who speaks plain English, writes the SQL, and shows you the query so you can check the maths.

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
    tree = sqlglot.parse_one(sql, read="tsql")
    if tree.key != "select":
        raise ValueError("SQL_NOT_SELECT")
    tables = {t.name.lower() for t in tree.find_all(sqlglot.exp.Table)}
    if not tables <= ALLOWED_TABLES:
        raise ValueError("SQL_TABLE_NOT_ALLOWED")
    return sql
```

**How to choose:** a semantic layer when numbers must match the official reports. Direct or example-retrieval text-to-SQL for exploration by analysts who can read SQL.

**Watch out:** the model is not the security layer. Use a **read-only** login, row-level security, timeouts and row limits. Also watch for subtly wrong answers: a missing `WHERE` clause gives a confident, wrong total.

**Measure success with:** execution accuracy (does the result match a hand-written query on an answer key?), the share of questions answered, and wrong-but-confident answers (target: zero).

**Read next:** [RAG patterns · structured data RAG](#azure-rag-patterns), [Ch 4 · tools](#azure-agents).

### 15. Code and developer-productivity assistants

**In one line:** a pair programmer who has read your whole codebase and never minds explaining it again.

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

**Measure success with:** pull-request cycle time, review comments accepted, and defects that escaped review (should not go up).

**Read next:** [Ch 4 · Agents](#azure-agents), [Ch 6 · Production](#azure-production).

### 16. Batch enrichment pipelines

**In one line:** a night shift that reads millions of records while everyone sleeps, at half the price of the day shift.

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

**Measure success with:** accuracy on a sampled answer key, cost per 1,000 records, and the share of records failed or retried.

**Read next:** [Tokens and cost](#azure-tokens-cost), [Calling the model · batch](#azure-api-calls).

### 17. Classic ML prediction (forecasting, anomaly detection, churn)

**In one line:** the calculator in a world of poets. When the question is a number, use the tool built for numbers.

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

**Measure success with:** forecast error (for example MAPE) against a naive baseline, precision and recall for anomalies and churn, and business uplift from acting on the scores.

**Read next:** [Ch 5 · Azure Machine Learning](#azure-beyond-text), [Choosing and customising models](#azure-models).

---

## Which project type am I?

Answer the questions top to bottom. Most projects stop at the first "yes".

```mermaid
flowchart TB
  S["What is the core job?"] --> N{"Is the answer a number<br/>from tables or time series?"}
  N -->|yes| ML["17 · Classic ML<br/>or 14 · Talk to your data"]
  N -->|no| ACT{"Must it change something<br/>in another system?"}
  ACT -->|yes| AGT["9 · Agent or workflow<br/>10 if it lives in Microsoft 365"]
  ACT -->|no| IN{"Is the input a photo,<br/>audio or video?"}
  IN -->|yes| SEN["11 · Voice<br/>or 12 · Vision"]
  IN -->|no| OUT{"What comes out?"}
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

> **Aha!** Look at the last column. The riskier the action, the closer the human sits to the model. That single idea (rule 12: *the model proposes, a person approves, code acts*) is what separates AI projects that ship from AI projects that get switched off.

## Combining types: real products are cocktails

Almost no real product is one pure type. The AirPure Support Copilot you build in this playbook is four types working together, plus two more from Chapter 5:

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

## The first two weeks of any AI project

Whatever type you landed on, the first two weeks look almost the same. They're the cheapest weeks of the project, and they decide whether the rest goes well.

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

## Mini-challenges

1. **Classify five ideas.** Put each into a project type: (a) "auto-fill expense claims from receipt photos", (b) "a bot that answers HR policy questions in Teams", (c) "predict which machines will fail next month", (d) "turn sales calls into CRM notes", (e) "find similar past incidents when a new one is raised". Answers: (a) 4 + 12, (b) 2 or 10, (c) 17, (d) 11 + 6 + 4, (e) 3.
2. **Pick the option.** For idea (b), when would you choose a declarative agent, a Copilot Studio agent, or a custom engine agent? Write one sentence for each.
3. **Find the human.** For each of your five answers, where exactly does a person approve or check, and what happens if they don't?
4. **Cost the batch.** Your company wants five years of support emails labelled for a one-off analysis. Which project type and which Azure option is cheapest, and what's the one step you must do before the full run?
5. **Design a cocktail.** Take your own work. Which two or three project types make up the product? Draw the diagram, and write one success measure for each part.

### Check yourself

- Why is "chatbot" a user interface, not a project type?
- What replaced Azure OpenAI "On Your Data" after it was retired?
- When does classic machine learning beat a large language model?
- Why should you measure each part of a combined product separately?
- What two things must exist by the end of week 1 of any AI project?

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
