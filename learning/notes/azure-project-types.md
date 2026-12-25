---
title: AI project types and reference architectures
track: Azure AI Playbook
date: 2026-12-01
summary: A guide to every common kind of AI project (chat, RAG, search, extraction, classification, summarisation, generation, translation, agents, Microsoft 365 copilots, voice, vision, recommendations, talk-to-your-data, developer tools, batch pipelines and classic ML), each with its Azure architecture, options, common mistakes and success measures.
---

Somebody asks a builder for a door. "A big one, please, because it's so dark in here." The builder brings the best door in town, and the room stays dark. What they needed was a window. After this page, you can hear which of 17 project types stands behind a request. You can also choose its design and plan its first two weeks.

## Learning objectives

After reading this page, you'll be able to:

- Identify which project type fits a request
- Compare the Azure designs for the main types
- Combine several types in one product
- Plan the first two weeks of an AI project
- Recognise common wrong designs early

## In short

"We want to do something with AI" is not a project. "We want to turn scanned invoices into JSON for the finance system" **is** a project.

This page lists 17 project types that you will meet again and again. For each one you get:

- an analogy (a simple comparison) and a real example;
- the Azure reference architecture (the usual design);
- the options you must choose between;
- the common mistakes;
- how to measure success;
- which pages of this playbook to read next.

Find your project type first. After that, everything is easier.

> **Related tracks:** [RAG and LLM Applications: The DocuMind AI story and cross-link map](#rag-story); [Azure Services Field Guide: Ch 8 · AI and data analytics services](#azs-ai-data).

## Words you need

| Word | Simple meaning |
|---|---|
| Model | The AI program that reads text and writes text |
| LLM | Large language model: the kind of model that works with text |
| Token | A small piece of text. Models count and bill in tokens. |
| Prompt | The instructions and data you send to the model |
| Schema | The exact shape the data must have |
| RAG | Search your documents first, then let the model answer from them |
| Embedding | A list of numbers that stands for the meaning of a text |
| Vector search | Search by meaning, using embeddings |
| Chunk | A small piece of a long document |
| Grounded | Based on the sources, not made up |
| Agent | A model that can also call your tools and APIs |
| Fine-tuning | Extra training of a model on your own examples |
| Answer key | Test inputs with the answers you expect |
| Guard | Your code that checks input before the model sees it |

## The hook: the project that was the wrong shape

The order was clear: a chatbot, please. So the team built one.

> [!IMPORTANT]
> A chat window is only a way to talk to a system. First decide what job the system must do.

A team gets this request: "Build an AI chatbot for our sales team so they can ask about customer accounts." Six weeks later they have a nice chat window.

On demo day, the sales director types: "Which of my accounts are at risk this quarter?" The bot writes a confident paragraph. It names three accounts, in warm, friendly sentences. But none of it is based on real numbers.

Someone from finance opens the CRM (the customer records system) on a laptop and shows it. One of the three accounts renewed last week, for twice the value. "Where did the bot get that?" Nobody can answer. The bot does not know the numbers. It cannot add up revenue. It guesses.

What went wrong? The team built a **chatbot**. The real job was **talk-to-your-data analytics** (text-to-SQL, which turns a question into a database query).

It also needed a little **classic ML** (a score for how likely a customer is to leave). A different project type needs a different design and different tests. The chat window was the least important part.

> **Aha!** The *user interface* (a chat box, a button, a nightly job) tells you almost nothing about the project type. The **job under it** does. Does it answer from documents? Take fields out of paper? Do maths over a database? Take an action? Name the job first. Then the design becomes almost obvious.

**In plain English:** a project type is the kind of work the AI does. It does not depend on the screen in front of it. "Answer from documents", "fill a form from paper" and "predict a number" are types. "Chatbot", "Teams app" and "nightly job" are only ways to deliver them.

**The everyday analogy:** you ask a builder for "something with a front door". The builder cannot give you a price. A garage, a house and a shop all have front doors. Say it is a shop, and the builder knows about store rooms, fire exits and a cash desk. But buildings rarely change type after they are built. AI products often add a type later (for example, a chat screen on top of search). So check the type again at every release.

## How each entry is laid out

Every project type below uses the same card. So you can compare them side by side:

| Part of the card | What it tells you |
|---|---|
| **In one line** | The analogy, so you remember the idea |
| **Real-world scenario** | What it looks like on a normal Tuesday afternoon |
| **Azure architecture** | The services that usually make it up (with a diagram for the most important types) |
| **Options to choose between** | The real design decisions, in a table |
| **Watch out** | The mistakes that make this type of project fail |
| **Measure success with** | The numbers that prove it works |
| **Read next** | The pages of this playbook that explain it in detail |
| **In plain English, analogy limits, worked example** | What the type really is, where the one-line analogy is wrong, and one AirPure case with numbers |
| **Boundary check and edge cases** | Where the type stops working, and the unusual inputs that break it |

The 17 types are in five families:

| Family | Project types |
|---|---|
| **A · Talk and answer** | 1 Conversational assistant · 2 RAG knowledge assistant · 3 Enterprise semantic search |
| **B · Read and transform** | 4 Document extraction · 5 Classification and routing · 6 Summarisation · 7 Content generation · 8 Translation and localisation |
| **C · Take action** | 9 Agents and workflow automation · 10 Microsoft 365 Copilot extensions and Copilot Studio agents |
| **D · See and hear** | 11 Voice bots and contact-centre AI · 12 Vision and inspection |
| **E · Data and scale** | 13 Recommendations · 14 Talk to your data · 15 Developer productivity · 16 Batch enrichment · 17 Classic ML prediction |

> **Watch out!** Azure product names and "preview or generally available" status change often. Everything here was checked in December 2026. Confirm it on Microsoft Learn before you fix a design. One important example: **Azure OpenAI "On Your Data"** (the `data_sources` option) was **retired on 14 October 2026**. If an old blog post tells you to use it, do not. Build RAG with a Foundry IQ knowledge base on Azure AI Search, or with your own search code ([Ch 3](#azure-rag-search)).

---

## Family A · Talk and answer

These projects answer people's questions. They differ in whether they chat, answer from documents or only find them.

### 1. Conversational assistant (chatbot)

**In plain English:** a chatbot has a conversation over several turns (one turn is one message and its reply). It keeps track of what was said. It answers what it can from documents or systems, and passes the rest to a person. The talking is easy. Knowing where its own job ends is hard.

**In one line:** a polite receptionist who remembers what you said two minutes ago, and knows when to call a manager. But a receptionist naturally knows what they do not know. The bot only knows what your scope rules (what it may do) and refusal tests teach it.

**Real-world scenario:** AirPure puts a chat window on its website. Customers ask "Does the AirPure 300 work in a 40 m² room?", "Where's my order?" and "Can I change my delivery address?" Some answers come from documents and some from the order system. Some need a person.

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
| **Pro-code chat backend** | Your service runs each turn: guard, search, call the model, check, reply | Full control, your own screens, strict rules | You must write the memory, scaling and safety code | Agent Framework, Azure OpenAI, Container Apps |
| **Hosted agent** | Azure runs the loop, threads (conversation history) and built-in tools for you | Faster start, less setup code | Less control over each step; check region and feature support | Foundry Agent Service |
| **Low-code agent** | Build it in a visual designer, publish to Teams or a website | Internal helpdesks, HR and IT questions, quick trials | Harder to version, test and review like code | Copilot Studio |
| **Memory: full transcript** | Send every earlier turn | Short chats | Tokens and cost grow every turn | Any |
| **Memory: rolling summary** | Keep the last few turns plus a summary of the rest | Long chats | The summary can lose a detail; check it | Cosmos DB for summaries |

**How to choose:** for internal, low-risk questions, start with a hosted agent or Copilot Studio. Write your own code when the bot touches customers, money or private data. Then every check is in your own code and tests.

**Watch out:** the scope keeps growing ("can it also do our tax returns?"). There is no way to reach a person. The bot remembers things it should not. (Rule: memory belongs to one user, is set from the session, and is never shared.)

**Worked example:** Geeta opens the website chat at 22:40 on a Sunday. In three turns there are three different jobs:

| Turn | Geeta types | What the backend does | Outcome |
|---|---|---|---|
| 1 | "Is the AirPure 300 OK for a 40 m² room?" | Finds the product sheet | An answer with a link to the specification |
| 2 | "Where's order A-55821?" | Looks up the order, only for the customer id in her signed-in session | "Delivered yesterday" |
| 3 | "It rattles. Second time. I want a replacement." | Sees a fault claim that needs approval | Passes to a person: a ticket with a two-line summary of the chat, so nobody asks her to say it again |

With full-transcript memory, the prompt at turn 30 is about ten times bigger. That is why the rolling summary exists.

> **Boundary check:** a chat window does not make answers true. It only makes them sound like a conversation. If the knowledge or tools behind it are wrong, the bot gives wrong answers faster and more politely. Also, a chat is not a success if the customer later phones, angrier.

**Edge cases and exceptions:**

- **Someone else's order number.** A customer pastes a friend's order id. The limit comes from the session, so the lookup returns "not found on your account". It never shows the friend's address.
- **A chat continued three days later.** The rolling summary says "awaiting delivery", but the parcel has arrived. When a chat continues, read the live state again. Do not trust the summary.

**Measure success with:**

- containment rate (chats solved without a person, *and* without a complaint later);
- quality of the handover to a person;
- correct refusals on out-of-scope questions;
- customer satisfaction on a sample.

**Read next:** [Ch 4 · Agents](#azure-agents) (chat basics, handover), [Ch 6 · Production](#azure-production), [Calling the model](#azure-api-calls).

### 2. RAG knowledge assistant (Q&A over documents)

**In plain English:** retrieval-augmented generation (RAG) means: first search your own documents. Then ask the model to answer using only what the search found, with references. Your documents give the facts. The model writes the sentences.

**In one line:** an open-book exam. The model does not answer from memory. It answers from the pages you put in front of it, and shows where the answer came from. But a student chooses which page to open. In RAG, your search code chooses. If it opens the wrong page, the model writes a smooth answer from the wrong page.

**Real-world scenario:** AirPure support agents ask: "What does the warranty say about fan noise in the first 30 days?" The assistant answers in two sentences. It cites section 7.1 of the warranty policy. When the policy says nothing about a question, it says "I couldn't find that".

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
| **Classic RAG** | Your code searches, then calls the model with the best chunks | Most projects; full control | You must write the query rewriting and checks | Azure AI Search + Azure OpenAI |
| **Agentic retrieval** | A knowledge base plans smaller searches, searches several sources and combines the results | Hard questions with several parts; many sources | Some features are in preview; more delay and tokens | Foundry IQ (Azure AI Search) |
| **Hosted file search** | Upload files to an agent; the service splits and searches them | Small sets of documents, first versions | Less control over splitting and filters | Foundry Agent Service file search |
| **Low-code knowledge** | Point an agent at SharePoint or websites | Internal FAQs | Limited tuning and testing | Copilot Studio |
| ~~On Your Data~~ | ~~`data_sources` on the chat call~~ | Nothing: **retired 14 October 2026** | Move to one of the rows above | — |

**How to choose:** use classic RAG by default. Move to agentic retrieval when your tests show that questions with several parts fail. Use hosted file search only for a quick first version.

**Watch out:**

- bad chunking (splitting documents in bad places);
- showing documents to people who should not see them (the security filter must come from the user's identity);
- old, out-of-date indexes;
- a bot that never says "not found".

**Worked example:** Pankaj asks: "Does fan noise in the first 30 days count as a defect?"

1. Hybrid search (keywords plus meaning) returns five chunks. It only looks in documents his role may read. The best one is warranty section 7.1.
2. The model answers in two sentences and cites `[7.1]`.
3. A check in code confirms that the quoted sentence really appears in chunk 7.1.
4. Pankaj sees the answer with a link to the clause.

Now he asks: "Does the warranty cover use on a boat?" No chunk scores above the minimum relevance score. So the reply is "I couldn't find that in the warranty policy." In your test set, that is a **correct** answer.

> **Boundary check:** RAG answers only as well as the search finds. It does not fix conflicts (two versions of the warranty both indexed). It does not count across all documents. "How many policies mention fan noise?" needs counting, not a search.

**Edge cases and exceptions:**

- **Old and new policy both indexed.** Filter on a status field or an effective-date field. Delete replaced chunks when you load documents.
- **An answer that needs two documents** (warranty plus returns policy). A plain search for the best results often finds only one. Then [query decomposition](#azure-rag-patterns/h-5-query-decomposition) (splitting the question into parts) or agentic retrieval is worth it.

**Measure success with:**

- retrieval recall@k (how often the right chunk is in the top k results);
- groundedness (is the answer based on the sources?);
- citation accuracy;
- the share of **unanswerable** test questions that correctly get "not found".

**Read next:** [Ch 3 · RAG](#azure-rag-search), [RAG patterns](#azure-rag-patterns), [Embeddings](#azure-embeddings), [Semantic search](#azure-semantic-search).

### 3. Enterprise semantic search (no generation)

**In plain English:** semantic search orders documents by meaning, not by matching words. It gives back the documents themselves. Nothing is written by a model, so the only possible mistake is a bad order.

**In one line:** a librarian who understands what you *mean* and gives you the five best books. They do not try to summarise them. But a librarian can say "we don't have that". A vector search always returns the nearest results, even when none is useful. So you set a minimum score.

**Real-world scenario:** AirPure's engineers search 12 years of repair notes for "rattle after filter change". Keyword search misses notes that say "clicking noise once the HEPA was swapped" (HEPA is the fine air filter). Semantic search finds them, ordered by meaning, and shows the original text. No model writes anything, so nothing can be invented.

**Azure architecture:**

1. Split the documents into chunks and create embeddings.
2. Put them in an Azure AI Search index (keyword and vector fields, filters, facets).
3. Use **hybrid search** with the **semantic ranker**.
4. Show a results page with the matching text highlighted.

A small model can also rewrite the query, or write one line about "why this matched". This is optional.

**Options to choose between:**

| Option | How it works | Best for | Watch out | Azure service |
|---|---|---|---|---|
| **Keyword (BM25)** | Matches words; rare words and repeated words count more | Part numbers, codes, exact names | Misses words with the same meaning | Azure AI Search full-text |
| **Vector** | Matches meaning using embeddings | Different wording, questions in normal language | Weak on exact codes; needs embeddings | Azure AI Search vector fields |
| **Hybrid** | Both, combined with Reciprocal Rank Fusion (a way to merge two ranked lists) | Almost every real search box | A bit more cost and tuning | Azure AI Search |
| **Hybrid + semantic ranker** | A language model scores the top results again | When the top 3 results matter most | Extra delay, and a feature you pay for | Azure AI Search semantic ranker |
| **Search inside your database** | Vector search in the database your app already uses | Data already lives there; small to medium size | Fewer search features (facets, ranking) | Cosmos DB, PostgreSQL (pgvector), Azure SQL |

**How to choose:** if search is the *product*, use hybrid search plus the semantic ranker in Azure AI Search. If search is a small feature and the data is already in your database, use vector search there.

**Watch out:** people often add a chat answer on top "because we can". Then they suddenly need groundedness checks. Ask users if they want an answer, or if they want the **documents**.

**Worked example:** two searches over AirPure's repair notes (the ranks are illustrative):

| Query | Keyword (BM25) | Vector | Hybrid + semantic ranker |
|---|---|---|---|
| "rattle after filter change" | Misses the HEPA note: no shared words | HEPA note at rank 2 | HEPA note at rank 1 |
| "AP300-FH2" (a part code) | Exact match at rank 1 | Puts a similar code, FH3, above it | Exact match at rank 1 |

Each method covers the weak point of the other.

> **Boundary check:** semantic search finds related text. It cannot find what nobody wrote down, and it does not decide anything. If users then need a decision ("is this covered?"), you have moved to type 2, with its extra checks.

**Edge cases and exceptions:**

- **One-word searches** ("noise") have too little meaning for vectors. Facets and filters help more than embeddings here.
- **Permission leaks without generation.** A results page shows titles and short text. So the security filter matters just as much as in RAG.

**Measure success with:**

- NDCG or MRR (scores for how good the order is) on a set of searches with known answers;
- clicks on the top 3;
- how often there are "zero results";
- time needed to find something.

**Read next:** [Semantic search and vector stores](#azure-semantic-search), [Embeddings](#azure-embeddings).

> **Mini-challenge:** Pankaj wants "a bot that answers warranty questions". AirPure's engineers want "a search box over 12 years of repair notes". A colleague suggests one chat RAG system for both. What would you build?

<details><summary>Answer</summary>

Two project types that share the same platform. Warranty questions are type 2: one current policy, a short answer with a citation, and "not found" when the policy says nothing. Repair notes are type 3: thousands of notes that disagree with each other, and engineers want to read the originals and decide.

The same Azure AI Search service can hold both indexes. But each gets its own screen, answer key and success measure.

</details>

---

## Family B · Read and transform

These projects read content and turn it into something else, such as fields, labels or a shorter text.

### 4. Document extraction (intelligent document processing)

**In plain English:** document extraction turns a messy document into named fields that a system can store. It also records where each value came from, so code or a person can confirm it.

**In one line:** a data-entry clerk who never gets tired. The clerk reads every invoice, fills the form, and points to the exact line for each value. But a clerk who cannot read a dirty total asks someone. A model may write a number that looks right instead, unless your checks catch it.

**Real-world scenario:** AirPure gets 3,000 supplier invoices a month as PDFs and phone photos. Each one must become JSON for the finance system: supplier, invoice number, date, line items, VAT and total. Anything the system is not sure about goes to a person.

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
| **Prebuilt model** | Ready-made models for invoices, receipts, ID cards, page layout | Standard documents | Only the fields it knows | Document Intelligence |
| **Custom extraction model** | Train on a few labelled examples of *your* layout | Your own forms, layouts that repeat | Needs new training when forms change | Document Intelligence custom models |
| **Multimodal analyser** | You list the fields you want; the service takes them from documents, images, audio or video | Mixed content, fewer training examples | Check the current feature status | Content Understanding |
| **LLM with strict JSON schema** | Read the text with OCR (text recognition) or use the image, then call the model with a fixed schema | Messy, varied documents; judgement fields ("is this urgent?") | You must check every value against the source text | Azure OpenAI structured outputs |
| **Hybrid** | A layout model for text and tables, an LLM to understand them | Complex documents | Two services to run and pay for | Both |

**How to choose:**

- Use a prebuilt model first, if one fits.
- Use a custom model for one fixed layout with many documents.
- Use an LLM with a strict schema when documents differ a lot or need judgement.

Always keep **checks in code** after the extraction.

**Watch out:** trusting the model's "confidence". Work it out in code instead. Did the quote appear? Do the lines add up to the total? Also watch for poor scans and handwriting.

**Worked example:** two invoices on the same morning (amounts are illustrative, with no currency):

| | Invoice 1 | Invoice 2 |
|---|---|---|
| Line totals extracted | 120.00, 80.00, 40.00 | 120.00, 80.00, 40.00 |
| VAT extracted | 48.00 | 48.00 |
| Stated total extracted | 288.00 | 2,880.00 (the decimal point was not clear) |
| Check in code: lines + VAT = total? | 240 + 48 = 288, passes | 288 is not 2,880, fails |
| Outcome | Goes straight to finance | Queue for a person to check |

Both outputs were valid JSON. Only the maths caught the wrong one.

> **Boundary check:** a strict schema guarantees the shape, not the truth. A field can have the right format and the wrong value. For example, 2,880.00 is a perfect number, and ten times too high. Only checks against the source text and business rules catch that. Handwriting and very poor scans stay a job for people, with any model.

**Edge cases and exceptions:**

- **Tables that continue on page 2.** Make sure the layout step joins them. Keep a three-page invoice in your test set.
- **The same invoice sent twice.** Check supplier plus invoice number for duplicates before you save it.

**Measure success with:**

- precision (how many extracted values are right) and recall (how many of the real values were found), for each field, on an answer key;
- straight-through-processing rate (documents that need no person);
- errors that reached the finance system (target: zero).

**Read next:** [Ch 5 · Beyond text](#azure-beyond-text), [Ch 1 · structured output](#azure-how-ai-thinks), [Ch 6 · checking the answer](#azure-production).

### 5. Classification, tagging and routing

**In plain English:** classification puts each item into one of a fixed set of boxes. Routing is what you do with that box. It is the cheapest and easiest to measure of all AI jobs. So it is a very good first project.

**In one line:** a post sorting office. Every letter gets a label and a slot, in milliseconds, all day. But postcodes never overlap. Your labels often do ("defect" or "damaged in delivery"?). So each box needs a written rule, not just a name.

**Real-world scenario:** every AirPure ticket needs an issue type (defect, delivery, billing, how-to, spam) and a priority. Then it goes to the right queue. Geeta's ticket: *defect*, *high*, *replacements team*.

**Azure architecture:** ticket → guard → classifier → checks (is the label in the allowed list?) → route. This is often the **first step of a cascade**. In a cascade, a cheap classifier decides if the expensive model is needed at all.

This is the cascade while it runs. When a person moves a ticket, you count it as a miss:

```mermaid
flowchart LR
  tk["Ticket"] --> guard["Guard"]
  guard --> small["Cheap classifier<br/>small model, strict enum"]
  small --> hard{"Hard case?"}
  hard -->|"no"| chk["Check in code<br/>label in the allowed list"]
  hard -->|"yes"| big["Bigger model"]
  big --> chk
  chk --> route["Route to a queue<br/>Geeta: defect, high,<br/>replacements team"]
  route -.->|"wrong queue"| fix["A person re-routes it<br/>counted against the label"]
```

**Options to choose between:**

| Option | How it works | Best for | Watch out | Azure service |
|---|---|---|---|---|
| **LLM, zero-shot with an enum** | A strict schema with a fixed list of labels, and no examples | Fast start, labels that need real reading | Cost per item when volume is high | Azure OpenAI structured outputs |
| **LLM, few-shot** | Add 3–10 labelled examples to the prompt | Labels with unclear borders | Longer prompt; cache the fixed part | Azure OpenAI + prompt caching |
| **Embeddings + nearest neighbours** | Turn the text into an embedding, find the closest labelled examples, take a vote | Many labels, cheap at large volume | Needs a good set of labelled examples | Azure OpenAI embeddings + a vector store |
| **Fine-tuned small model** | Train a small model on your labels | High volume, labels that stay the same | Needs hundreds or thousands of examples; retraining | Foundry fine-tuning |
| **Classic ML classifier** | Logistic regression or gradient boosting on features of the text | Huge volume, millisecond speed, easy to explain | Work to build features; weaker on subtle language | Azure Machine Learning |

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

**How to choose:** start with zero-shot on a small model, and measure. If accuracy is too low, add a few examples. If the bill is too high at your volume, move to embeddings or a fine-tuned small model. Keep the big model only for hard cases.

**Watch out:** labels that overlap ("defect" vs "damaged in delivery"), no "other" option, and drift (accuracy slowly getting worse) when new products launch.

**Worked example:** AirPure gets 10,000 tickets a week. In this illustrative cost ratio, the big model costs ten times more per ticket than the small one:

| Design | Tickets on the small model | Tickets on the big model | Cost units |
|---|---|---|---|
| Big model for everything | 0 | 10,000 | 100,000 |
| Cascade: code rules send hard cases to the big model | 10,000 | 1,500 | 10,000 + 15,000 = 25,000 |

The cascade costs a quarter as much. Then the tickets that people move show you where to look. 220 tickets were moved. 140 of them were between "defect" and "damaged in delivery". So the problem is how the labels are defined. Fix the rule text, not the model.

> **Boundary check:** classification needs a fixed set of labels that does not keep changing. If new kinds of tickets appear every week, you first need to discover the groups (clustering, summarisation). Also, overall accuracy can hide rare labels. 97% can still mean that every "legal threat" ticket was missed.

**Edge cases and exceptions:**

- **Two problems in one ticket** ("it rattles **and** I was charged twice"). A schema with one label forces a wrong choice. Use a main label plus an optional second label.
- **New product launch.** The list of labels has no AirPure 500 yet. Keep an "other" label and send an alert when its share goes up. That is your warning for drift.

**Measure success with:**

- accuracy;
- precision and recall **for each label** (rare labels cause the most harm);
- a confusion matrix (a table of which labels get mixed up);
- the share of items that people move to another queue.

**Read next:** [Prompt engineering](#azure-prompt-engineering), [Choosing and customising models](#azure-models), [Tokens and cost](#azure-tokens-cost).

### 6. Summarisation (single document, many documents, meetings and calls)

**In plain English:** summarisation makes text shorter but keeps what matters to one reader. Deciding "what matters" is the hard part. So you write it down as fields, or as a list of things that must be included.

**In one line:** a friend who watched a three-hour film and tells you the story in four sentences, without inventing an ending. But your friend knows which parts you care about. The model does not, unless you say what the reader will do with the summary.

**Real-world scenario:** an AirPure team lead wants a Monday summary of the weekend's 1,400 tickets: main issues, new problems, angry customers. Also, every support call needs a short summary for the next agent.

**Azure architecture:** start with text, or a call recording turned into text by Azure AI Speech. Split it if it is long. Then summarise it, check the summary against the source, and store it. For many documents, summarise each one, then summarise the summaries.

**Options to choose between:**

| Option | How it works | Best for | Watch out | Azure service |
|---|---|---|---|---|
| **Stuff it all in** | Send the whole text in one call | Text that fits easily in the context window (the most a model can read at once) | Cost; on very long input, the model can miss the middle | Azure OpenAI |
| **Map-reduce** | Summarise the parts at the same time, then summarise those summaries | Many documents, long reports | Links between parts can be lost | Azure OpenAI, Batch API for large volume |
| **Refine** | Summarise part 1, then improve the summary with each next part | Stories where the order matters | Slow (one part at a time) | Azure OpenAI |
| **Extractive** | Pick the most important *original* sentences | Legal or regulated text, where rewording is not allowed | Can be hard to read smoothly | LLM with "quote only" rules, or Azure AI Language |
| **Structured summary** | Fixed fields: issue, actions, next steps, mood | Calls, meetings, handovers | Needs a schema for each use case | Azure OpenAI structured outputs |
| **Call and meeting summary** | Turn speech into text, separate the speakers, then summarise | Contact centres, meetings | Consent and recording rules | Azure AI Speech + Azure OpenAI |

Two ways to handle a pile that is too big for one call, side by side:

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

**How to choose:** use structured summaries when someone will *act* on the summary. Use map-reduce for big piles. Use extractive when the exact words matter.

**Watch out:** summaries that add a "fact" that was not there (run groundedness checks). Also summaries that quietly drop the one important sentence ("customer mentions a lawyer").

**Worked example:** Kavya's Monday summary covers 1,400 weekend tickets. It uses map-reduce in groups of 50. That gives 28 group summaries, then one final summary. The answer key lists three facts that must be included. They are a group of AirPure 300 rattle tickets, a courier delay in one region, and one ticket that mentions a lawyer.

| Version | Rattle cluster | Courier delay | Lawyer | Coverage |
|---|---|---|---|---|
| Free-text map step | Yes | Yes | Lost in the reduce step | 2 of 3: fail |
| Map step with an `escalations` field, copied forward word for word | Yes | Yes | Yes | 3 of 3 |

One ticket out of 1,400 looks unimportant to every reduce step. A separate field stops it from disappearing.

> **Boundary check:** a summary always loses some detail. Never let it be the official record for legal, compliance or HR decisions. Keep a link to the source next to it.

**Edge cases and exceptions:**

- **Summaries of summaries move away from the facts.** Each level adds a little interpretation. Check groundedness against the original parts, not only against the level below.
- **Speaker mix-ups in call text.** "The customer agreed" may really be the agent speaking. Check the speaker separation before you summarise who said what.

**Measure success with:**

- groundedness;
- coverage of the must-include facts from an answer key;
- human ratings ("could you act on this without reading the original?").

**Read next:** [Ch 5 · Speech](#azure-beyond-text), [Prompt engineering](#azure-prompt-engineering), [Ch 6 · groundedness detection](#azure-production).

### 7. Content generation (marketing, emails, product descriptions)

**In plain English:** content generation writes new text from a short request. The model is good at tone and variety. It is not a source of facts. So facts come from your data, and you check them in the output.

**In one line:** a writer who never gets tired, knows the company's style, and still needs an editor. But a human writer asks the product team when unsure. The model fills the gap with something that sounds right.

**Real-world scenario:** AirPure launches the AirPure 500. Marketing wants 40 product page versions, 12 email subject lines, social posts in three tones, and a reply template for every common ticket type. All must be in the company style, with correct facts about filter life and room size.

**Azure architecture:**

1. Take product facts from a database or RAG.
2. Add the style guide (in the system prompt) and a few very good examples.
3. Generate several drafts.
4. Run Content Safety and protected-material checks.
5. Check the facts against the product data.
6. A human editor approves, then you publish.

**Options to choose between:**

| Option | How it works | Best for | Watch out | Azure service |
|---|---|---|---|---|
| **Prompt + brand guide** | The system prompt holds the style rules | Quick start | The style slowly changes on long pieces | Azure OpenAI |
| **Few-shot with gold examples** | Show 3–5 pieces the team loves | A steady style | It may copy the examples too closely | Azure OpenAI |
| **Grounded generation** | Facts come from your product data through RAG or tools | Anything with specifications, prices, policies | You must still check the numbers | Azure AI Search, tools |
| **Fine-tuned style** | Train on hundreds of approved pieces | High volume, a very special style | Work to prepare training data; facts still need grounding | Foundry fine-tuning |
| **Images** | Image models create drafts and versions | Sample designs, social media pictures | Brand and legal rights review; check that the model is in your region | Image models in Foundry |

**How to choose:** grounded generation with a few examples is enough for most needs. Fine-tune only when you have both the volume and the examples.

**Watch out:** invented specifications ("filters last 5 years!"), copyright and protected material, and publishing without a human editor.

**Worked example:** the 40 AirPure 500 product page versions. Code compares every number in each draft with the product record (filter life, room size). Six drafts have a number that is not in the record, such as "filters last 18 months" when the record says 12.

Those six are generated again before the editor sees them. Of the 40 that reach the editor (illustrative): 22 sent unchanged, 12 edited a little, 6 rewritten.

> **Boundary check:** do not use generation when the words must be exact and approved in advance, such as a warranty clause or a price table. Copy those from the source. Generate only the words around them.

**Edge cases and exceptions:**

- **Regulated claims.** Health claims about air quality need legal approval. Keep a list of blocked claims and check drafts against it in code.
- **Copying the examples.** Drafts can repeat an example almost word for word. Change the examples from time to time, and check how similar the drafts are to them.

**Measure success with:**

- how often the editor accepts drafts (sent unchanged, edited a little, rewritten);
- fact errors for every 100 pieces;
- the business number (clicks, sales).

**Read next:** [Prompt engineering](#azure-prompt-engineering), [Ch 6 · Content Safety](#azure-production).

### 8. Translation and localisation

**In plain English:** translation moves meaning from one language to another. Localisation also changes what differs between markets: date and number formats, legal words, tone.

**In one line:** a colleague who speaks both languages and knows that "AirPure" is never translated. They also know that a "filter" is not a "strainer". But that colleague notices an unclear sentence and asks about it. A translation engine silently picks one meaning.

**Real-world scenario:** AirPure starts selling in Germany and France. The manual, the website and every support reply must exist in three languages. Product names must stay unchanged, and the warranty words must be legally exact.

**Options to choose between:**

| Option | How it works | Best for | Watch out | Azure service |
|---|---|---|---|---|
| **Machine translation service** | A special translation engine, for text or whole documents, keeping the layout | Large volume, speed, cost, many languages | Less control over tone | Azure AI Translator (text and document translation) |
| **Custom translation** | Train on your own matching texts and word lists | Special business words, brand terms | Needs matching texts in both languages | Translator custom models |
| **LLM translation** | A prompt with a word list, tone and audience | Marketing text, replies where tone matters | Cost; it may "improve" the meaning | Azure OpenAI |
| **Translate, then LLM review** | Translator first, then the LLM checks the word list and tone | The strengths of both | Two steps to run | Both |
| **Speech translation** | Live translation of speech | Calls, events | Delay, and accuracy with accents | Azure AI Speech |

**How to choose:** use Azure AI Translator for documents and large volume. Use an LLM for marketing where tone matters. A human language expert approves anything legal.

**Watch out:** special terms (keep a do-not-translate list), legal text (always reviewed by a person), and layout bugs in right-to-left languages.

**Worked example:** the warranty sentence "Your AirPure 300 is covered for 30 days from delivery" goes into German and French. Code confirms that "AirPure 300" and "30" are unchanged in both outputs. It also confirms that each term from the word list uses the approved translation.

Both pass. Then the human expert sees that one draft says "30 days from **order**". Code checks catch names and numbers.

Only a person catches a changed meaning in legal text. That is why legal text always gets a person.

> **Boundary check:** translation cannot fix a source that is wrong or unclear. Quality differs between language pairs. Score each pair separately. An average over all languages hides the weak one.

**Edge cases and exceptions:**

- **Numbers and dates.** "1.5" and "1,5" mean the same thing in different markets. Format numbers and dates in code, after translation, not during it.
- **Longer text.** German sentences are often longer and can break buttons. Test the translated screens, not only the text.

**Measure success with:**

- human quality ratings on a sample;
- the share of word-list terms used correctly;
- editing effort (how much did the reviewer change?).

**Read next:** [Ch 5 · Language and Translator](#azure-beyond-text).

> **Mini-challenge:** AirPure's legal team needs the warranty in French. Marketing wants 12 French slogans for the AirPure 500. A developer suggests one LLM translation pipeline for both. Is this a good idea?

<details><summary>Answer</summary>

No. The warranty needs exact words that can be audited. Use Azure AI Translator with the word list, then a human language expert approves.

No model should "improve" the meaning. The slogans need the right tone and culture. Use an LLM with the word list and company style, then the marketing editor.

The languages are the same, but the risk is different, so the pipeline is different.

</details>

---
## Family C · Take action

These projects do things, not only say things. They need more care, because actions can cause harm.

### 9. Agents and workflow automation

**In plain English:** an agent is a model that may choose the steps itself: which tool to call, with what input, and when the job is finished. A workflow has the steps fixed in code. The more the model decides, the more your code must check.

**In one line:** an assistant with a company credit card and a strict manager. It can prepare anything, but it needs a signature before it spends money. But a human assistant suffers when they make a mistake. The agent does not. So the limits must be in the code.

**Real-world scenario:** for Geeta's ticket, the AirPure agent looks up order A-55821 and checks that it is inside the 30-day window. It writes a replacement request and a reply, and then waits. Pankaj clicks **Approve**. Only then does code create the replacement.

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
| **Fixed workflow with AI steps** | Code decides the order; the model does some steps | Processes that are always the same | Less flexible | Agent Framework workflows, Logic Apps, Durable Functions |
| **Router** | A model picks one of a few fixed paths | Sorting requests | It may pick the wrong path; log and measure it | Agent Framework |
| **Single agent with tools** | The model decides which tool to call next | Different requests with a small set of tools | Loops, wrong tools; set a limit on steps | Agent Framework, Foundry Agent Service |
| **Multi-agent** | Special agents pass work to each other | Skills that are truly different | Hard to test; costs multiply | Agent Framework, connected agents |
| **Low-code agent** | Visual flows and connectors | Automating business processes | Governance and testing | Copilot Studio, Power Automate |

"Geeta's ticket needs three tools. So do we need three agents?" asks Kavya.

"One agent can hold three tools," you say. "Every extra agent costs more calls, and it's harder to test."

**How to choose:** give the AI the least freedom that solves the problem. Try a fixed workflow, then a router, then a single agent, then multi-agent. Move up only when tests show the simpler option cannot do it.

**Watch out:**

- actions without approval;
- the model choosing *whose* data to touch (this must always come from the session);
- actions that are not idempotent (not safe to repeat) and run twice after a retry.

**Worked example:** the record of steps for Geeta's ticket:

| Step | Who decides | Call | Result |
|---|---|---|---|
| 1 | Model | `lookup_order("A-55821")`, with the customer id taken from the session | Delivered, AirPure 300 |
| 2 | Model | `check_return_window(...)` | Inside 30 days |
| 3 | Model | Proposes `create_replacement_request` | Shown to Pankaj |
| 4 | Pankaj | Approve | Recorded |
| 5 | Code | Creates the request with an idempotency key built from order and ticket | Created once |

An idempotency key is an id that stops the same action happening twice. The create call times out, and the code tries again with the **same key**. So Geeta gets one replacement, not two.

> **Boundary check:** an agent cannot be cleverer than its tools. Step limits and approvals limit the damage, but they do not guarantee the right choice. If the steps never change, an agent is just a slower workflow that is harder to predict. For example, a new delivery address always needs the same steps. Nobody has to plan them again each time.

**Edge cases and exceptions:**

- **Loops.** The model calls `lookup_order` again and again. Set a step limit (eight is a sensible start). Pass the case to a person when it is reached.
- **Old approvals.** Pankaj approves an hour later, but Geeta already got a refund by phone. Check the order's state again when the action runs, not only when it was proposed.

**Measure success with:**

- the share of tasks completed;
- correct choice of tool;
- actions approved and actions rejected;
- zero actions without permission.

**Read next:** [Ch 4 · Agents](#azure-agents), [Ch 6 · Production](#azure-production).

### 10. Microsoft 365 Copilot extensions and Copilot Studio agents

**In plain English:** you do not build a new app. You add features to the assistant that staff already use. You get more users but less control. Microsoft runs the orchestration (the steps between user, model and tools). You supply instructions, knowledge and actions.

**In one line:** do not build a new house. Add a room to the house everyone already lives in: Teams, Outlook and Microsoft 365 Copilot. But in your own room, you choose the wiring. Here the owner of the house controls it, decides when it changes, and charges rent through licences.

**Real-world scenario:** AirPure's staff already use Microsoft 365 Copilot. They do not want a new app. They want to ask Copilot in Teams: "What's the return policy for the AirPure 300?" or "Show me Geeta's open tickets."

**Options to choose between:**

| Option | How it works | Best for | Watch out | Where you build it |
|---|---|---|---|---|
| **Declarative agent** | Your instructions, knowledge and actions, on Microsoft 365 Copilot's own model and orchestration | Small helpers for one job inside Copilot | Needs a Microsoft 365 Copilot licence; Microsoft's orchestrator, not yours | Copilot Studio or Microsoft 365 Agents Toolkit |
| **API plugin / action** | Describe your API with OpenAPI so Copilot can call it | Letting Copilot read or change data in your systems | You must design sign-in and permissions | Agents Toolkit, Copilot Studio |
| **Copilot connector** | Add your outside content to the Microsoft 365 index so Copilot can find it | Knowledge from systems that are not from Microsoft | Permissions must be set up correctly | Microsoft 365 Copilot connectors (formerly Graph connectors) |
| **Copilot Studio agent** | Low-code agent with topics, knowledge and flows, published to Teams, web and more | Helpdesks, HR, IT, simple processes | Testing and version control are harder than with code | Copilot Studio |
| **Custom engine agent** | Your own orchestration and models, shown inside Teams or Copilot | Full control, your own Azure models | You must run and secure everything | Microsoft 365 Agents SDK + Agent Framework |

**How to choose:**

- A declarative agent, if your users already have Microsoft 365 Copilot and the job is "find and explain".
- Copilot Studio, for low-code automation of business tasks.
- A custom engine agent, when you need your own models, your own checks and full control.

**Watch out:** do not guess about licences; check who has which one before you design. Watch for permission leaks through connectors. These products have been renamed often, so **check Microsoft Learn** for current names and features.

**Worked example:** AirPure's "returns helper" is a declarative agent. It has the returns policy from SharePoint and one API action that lists tickets. Pankaj asks in Teams: "Show me Geeta's open tickets." The action calls AirPure's ticket API with Pankaj's own identity.

The API returns only the tickets he may see. A colleague in marketing asks the same question. The API answers `403` (not allowed), so Copilot says they have no access.

The permission is in the API, not in the agent's instructions.

> **Boundary check:** you cannot put your own checks between Microsoft's orchestrator and its model. If you need a citation check in code, a specific model or your own guards, you need a custom engine agent.

**Edge cases and exceptions:**

- **Staff with no licence** do not see the agent at all. Plan another way for them (a Copilot Studio agent in Teams, or the web app). Confirm licence rules on Microsoft Learn.
- **Connector permissions not set up.** Then either everyone sees everything, or nobody sees anything. Test with two accounts that have different access.

**Measure success with:**

- weekly active users;
- tasks completed inside Teams;
- tickets avoided;
- user satisfaction.

**Read next:** [Ch 4 · Copilot Studio vs code](#azure-agents).

> **Mini-challenge:** find the bug. An agent tool is declared as `create_replacement_request(customer_id, order_id)`, and the model fills in both values from the conversation.

<details><summary>Answer</summary>

The model chooses **whose** data to touch. A customer could write "my friend's order is A-55822, replace that one too" and change its choice. Remove `customer_id` from the tool's inputs. Take it from the signed-in session in code. Then check that the order belongs to that customer before you do anything.

</details>

---

## Family D · See and hear

These projects work with sound and pictures.

### 11. Voice bots and contact-centre AI

**In plain English:** voice AI turns speech into text and text into speech. So every text pattern on this page can work on phone calls. Live voice adds one very hard limit: delay. Silence on a phone line feels like a broken call.

**In one line:** a call-centre colleague who listens, takes perfect notes and, if you allow it, answers the phone at 3 a.m. But a colleague hears sarcasm, doubt and a crying baby in the background. Speech-to-text gives you only words. Mood scores are guesses about the rest.

**Real-world scenario:** Geeta phones instead of writing. The call is turned into text, then into the same ticket form as an email. It is summarised for the next agent, and checked for "customer threatens to cancel". At night, a voice bot answers "Where's my order?" calls. It passes everything else to a call back in the morning.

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

> **Update, December 2026:** Microsoft is retiring Azure Communication Services as a separate service in September 2028. After that, call automation works only together with Microsoft Teams services. For a new phone bot, compare a SIP connection to the realtime API with a ready contact centre first.

**Options to choose between:**

| Option | How it works | Best for | Watch out | Azure service |
|---|---|---|---|---|
| **Post-call analytics** | Record, turn into text, summarise, score | Quality checks, summaries, trends | Rules on consent and how long you keep data | Azure AI Speech batch transcription + Azure OpenAI |
| **Agent assist (live)** | Live text of the call; suggestions shown to the human agent | Helping staff, low risk | Delay; suggestions that distract | Azure AI Speech real-time + Azure OpenAI |
| **Classic voice bot** | Speech-to-text → LLM → text-to-speech | Simple flows that you control | Feels slower; three steps, each adds delay | Azure AI Speech + Azure OpenAI |
| **Speech-to-speech real time** | One real-time pipeline or model both listens and speaks | Natural talk where the caller can interrupt | Newer services: check status, regions and cost | Voice Live API, realtime audio models in Foundry |
| **Full contact centre** | A ready product with call routing and agents | Large operations | Product licences; harder to change | Dynamics 365 Contact Center |

**How to choose:**

1. Start with post-call analytics. It is very useful, and no customer ever hears the AI.
2. Then add agent assist.
3. Only then build a voice bot for customers. A person must always be easy to reach.

**Watch out:** check consent to record, accents and background noise. Check delay too, because people hang up after a few seconds of silence. Check the rules for copying voices (custom neural voices need approval and consent).

**Worked example:** a delay budget for the night bot answering "Where's my order?" (illustrative numbers):

| Stage | Time |
|---|---|
| Speech recognition notices she stopped talking | 300 ms |
| Model's first words | 600 ms |
| Order lookup tool | 200 ms |
| First sound from speech generation | 200 ms |
| **Total, sending the reply to speech as it arrives** | **1.3 s** |

Now say speech generation waits for the model's whole reply. Add the full writing time (for example another 1.5 s). That is about 2.8 seconds of silence. Callers think the line is dead.

> **Boundary check:** post-call analytics does not need low delay, but live bots do. Do not build real-time systems for a summary that someone reads tomorrow. Complaints, vulnerable callers and legal threats always go to a person.

**Edge cases and exceptions:**

- **Barge-in.** The caller interrupts in the middle of a sentence. The bot must stop talking and listen. Check that your service supports this.
- **Spoken order numbers.** "A-five-five-eight..." is easy to hear wrongly. Read the number back to confirm it, or use phrase lists or custom speech.

**Measure success with:**

- word error rate on your own calls;
- how often summaries are accepted;
- average handling time;
- for bots, calls solved without a second call.

**Read next:** [Ch 5 · Speech](#azure-beyond-text), [Ch 4 · Agents](#azure-agents).

### 12. Vision and inspection

**In plain English:** vision AI answers questions about pictures: what is in them, what text they show, and whether they show damage. Treat its output as evidence for a decision, never as the decision.

**In one line:** an inspector with very good eyes who looks at every photo, never gets bored, and knows when to call a person. But an inspector can pick up the product and turn it over. The model sees one photo, from one angle, in the customer's light.

**Real-world scenario:** Geeta sends a photo. Is the fan housing cracked (a fault), or is the filter just dusty (a how-to question)? In a warehouse, cameras also check returned products before they are sold again.

**Options to choose between:**

| Option | How it works | Best for | Watch out | Azure service |
|---|---|---|---|---|
| **Multimodal LLM** | Send the image with a question and a strict schema | Many kinds of photos, reasoning ("does this match the complaint?") | Cost per image; may misread small details | Azure OpenAI vision-capable models |
| **Prebuilt image analysis** | Captions, tags, objects, OCR | Reading serial numbers, general tags | Only general labels | Azure AI Vision |
| **Custom image model** | Train on your own labelled photos | Specific faults at high volume | Needs labelled images; retraining | Azure Machine Learning (AutoML for images) |
| **Video analysis** | Index scenes, speech and text in video | Unboxing videos, training videos | Cost and processing time | Azure AI Video Indexer, Content Understanding |
| **Edge inference** | Run a small model on a device at the site | Factory lines, no reliable network | Model size and updates | Azure ML models exported to ONNX on edge devices |

**How to choose:** a multimodal LLM for a small number of very different photos. A custom model for many photos of one narrow check. Azure AI Vision for OCR and tags.

**Watch out:** faces and personal data in photos, light and camera angle. Do not treat the image result as the final word on a refund. It is evidence for a person.

**Worked example:** each photo is checked with a strict schema: `visible_damage`, `damage_location`, `matches_complaint`, `image_usable`. Geeta's photo shows a cracked housing that matches her rattle complaint. So it is attached as evidence for Pankaj.

Another customer's photo is dark and blurred, so `image_usable` is false. The reply asks for a new photo instead of guessing. A wrong "yes" costs AirPure a product.

A wrong "no" costs an unhappy customer, who reaches Pankaj anyway.

> **Boundary check:** vision cannot see what is not in the photo, such as a fault inside the fan motor. Is the photo really of this customer's product? That is a fraud question for other controls. The model cannot answer it.

**Edge cases and exceptions:**

- **Faces and addresses** on shipping labels. Treat images as personal data. Crop or blur them before you store them.
- **Photos of screens, or screenshots of photos.** Quality drops a lot. Ask for a direct photo.

**Measure success with:**

- precision and recall for each type of fault;
- false accept rate (the expensive one);
- how often people change the result.

**Read next:** [Ch 5 · Beyond text](#azure-beyond-text).

> **Mini-challenge:** in a trial, the vision check says `matches_complaint = true` for 98% of photos. Kavya is very happy. What is suspicious?

<details><summary>Answer</summary>

The trial probably has almost no negative examples. Customers who complain mostly send photos of damaged products. With no undamaged or wrong photos in the answer key, you cannot measure the false accept rate, which is the expensive one.

Add undamaged products, wrong products and blurred shots to the test set before you trust the 98%.

</details>

---

## Family E · Data and scale

These projects work with large amounts of data, or predict something from past records.

### 13. Recommendations and personalisation

**In plain English:** recommendations pick a few items, out of many, that this person will probably want next. The model's job is to put them in order. Deciding what may be recommended at all is a business rule.

**In one line:** a shop assistant who remembers you bought the AirPure 300 last spring, and says once that your filter is due. But a shop assistant forgets you unless you visit often and like being remembered. A system remembers everything, unless you design consent and forgetting into it.

**Real-world scenario:** after Geeta's replacement arrives, AirPure suggests the correct new filter and a help article about where to place the unit. It does not suggest another purifier.

**Options to choose between:**

| Option | How it works | Best for | Watch out | Azure service |
|---|---|---|---|---|
| **Rules** | "Bought X → suggest filter for X" | Clear cases that are easy to explain | Does not work well for many products | Your code |
| **Content-based (embeddings)** | Create embeddings of products and articles; suggest the closest to what the user looked at | New users, catalogues with lots of text | Suggests "more of the same" | Azure OpenAI embeddings + vector search |
| **Collaborative filtering** | "People like you bought…", from the history of what people did | Large catalogues with history | Needs a lot of data; weak for new users | Azure Machine Learning |
| **Hybrid + LLM explanation** | Find candidates with embeddings or ML, rank them, let an LLM write the "why" | Rich suggestions with reasons | Cost; keep the explanation true | Vector store + Azure OpenAI |

**How to choose:** rules plus embeddings take you a long way. Add collaborative filtering when you have the history data. Use an LLM to *explain*, not to *pick*.

**Watch out:** feedback loops (only suggesting what was already popular), privacy (use only data people agreed to), and personal suggestions that feel creepy.

**Worked example:** after Geeta's replacement is sent, rules find two suggestions: the AirPure 300 filter and a placement article. A business rule blocks sales suggestions (another purifier) while a fault ticket is open. To prove value, run an A/B test (compare two groups) for four weeks.

Half the customers see general best sellers. Half see the filter and article. Compare clicks, filter subscription sign-ups and opt-outs between the groups.

> **Boundary check:** predicting past clicks well in a test does not prove business value. Only a controlled experiment does. Collaborative filtering also needs history. For brand-new customers, rules and content-based methods do most of the work.

**Edge cases and exceptions:**

- **Out-of-stock items.** Remove them when you show results, not when you train. Otherwise the first place shows something nobody can buy.
- **Popularity loops.** Popular items are shown, so they are clicked, so they are shown again. Keep one place for trying new items.

**Measure success with:**

- clicks and sales compared with a control group (A/B test);
- how much of the catalogue gets suggested;
- opt-outs.

**Read next:** [Embeddings](#azure-embeddings), [Semantic search](#azure-semantic-search), [Ch 5 · Azure ML](#azure-beyond-text).

### 14. Talk to your data (text-to-SQL analytics)

**In plain English:** text-to-SQL turns a question in plain English into a database query. It runs the query safely and shows the result with the query next to it. The model translates. The database does the maths.

**In one line:** a data analyst who speaks plain English, writes the SQL, and shows you the query so you can check it. But a human analyst knows that "customers" in finance does not include test accounts. The model only knows what your schema notes and examples tell it.

**Real-world scenario:** the AirPure operations manager asks: "How many AirPure 300 defect tickets did we get per week since March, and what share were repeat customers?" The system writes SQL for the support database and runs it read-only. It shows a chart, the numbers and the query.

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
| **Direct text-to-SQL** | The model sees the table structure and writes SQL | Small, clean databases | Wrong joins; dangerous queries | Azure OpenAI + your database |
| **Semantic layer** | The model picks from defined measures and groupings, not raw tables | Business users, numbers that always match | Modelling work before you start | A semantic model (for example Power BI or Fabric) |
| **Example-retrieval text-to-SQL** | Find similar question → SQL pairs and add them to the prompt | Large or messy databases | Keep the examples up to date | Azure AI Search + Azure OpenAI |
| **Built-in data copilots** | Ask questions inside the analytics product | Teams that already use Fabric or Power BI | Product limits and licences; check current features | Fabric data agents, Copilot in Power BI |

You should always have this guard, whatever option you choose (shape only):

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

**How to choose:** use a semantic layer when numbers must match the official reports. Use direct or example-based text-to-SQL for analysts who explore data and can read SQL.

**Watch out:** the model is not the security layer. Use a **read-only** login, row-level security (each user sees only allowed rows), timeouts and row limits. Also watch for answers that are a little wrong. One missing `WHERE` clause gives a wrong total that looks certain.

**Worked example:** "How many AirPure 300 defect tickets per week since March?" The SQL also counts tickets that were merged as duplicates. So the weekly numbers are about 18% too high (illustrative). The comparison with the answer key catches it.

A cleverer prompt is not the fix. Create a database view, `v_tickets_reportable`, with the merge rule inside it. Allow only that view. Every later question then follows the rule.

> **Boundary check:** text-to-SQL cannot decide business definitions that nobody has agreed ("what is an active customer?"). It should not run on the main live order database. One heavy query at a busy time hurts real customers. Point it at a replica (a copy) or the data warehouse.

**Edge cases and exceptions:**

- **Two statements in one string.** "`SELECT ...; DROP ...`" must be refused, even though it starts with a `SELECT`. The guard above reads every statement and requires exactly one.
- **`SELECT ... INTO`** creates a table in T-SQL, but looks like a read. The guard rejects it. The read-only login is the last protection.

**Measure success with:**

- execution accuracy (does the result match a query written by hand, on an answer key?);
- the share of questions answered;
- answers that are wrong but sound certain (target: zero).

**Read next:** [RAG patterns · structured data RAG](#azure-rag-patterns), [Ch 4 · tools](#azure-agents).

### 15. Code and developer-productivity assistants

**In plain English:** AI coding assistants suggest, explain and review code. They make typing and searching faster. They do not replace code review, tests or design decisions.

**In one line:** a pair programmer (a colleague who codes with you) who has read all your code and never minds explaining it again. But a pair programmer remembers yesterday's design talk. An assistant only knows what is in its context window and its index.

**Real-world scenario:** AirPure's small developer team wants help to complete code. They want a bot that reviews pull requests for missing tests. They also want to search all repositories with questions like "where is the return window calculated?"

**Options to choose between:**

| Option | How it works | Best for | Watch out | Azure / Microsoft option |
|---|---|---|---|---|
| **Buy** | A ready coding assistant in the code editor and on pull requests | Most teams | Licences; data and policy settings | GitHub Copilot |
| **Code search with RAG** | Index the repositories, ask questions, get answers with file links | New joiners, large old codebases | Indexing secrets by mistake | Azure AI Search + Azure OpenAI |
| **PR review or test-generation bot** | A pipeline step calls a model on the code changes | Rules special to your team | Too many comments; keep it as advice only | Azure DevOps or GitHub Actions + Azure OpenAI |
| **Custom coding agent** | An agent edits code in a safe, separate space and opens a pull request | Repeated code migrations | Review it like any change by a person | Agent Framework, Container Apps sandboxes |

**How to choose:** buy a tool for daily coding. Build your own only for jobs special to your team (your coding rules, your migration).

**Watch out:** secrets in indexed code, the licence and source of generated code, and approving AI pull requests without reading them.

**Worked example:** AirPure's review bot reads a change to the return-window calculation. It comments: "No test covers the 30-day boundary." The developer adds tests for day 30 and day 31. The day-31 test fails: an off-by-one error (the limit was wrong by one day).

Over a month (illustrative), the bot posts 120 comments and 45 are accepted, 37.5%. The noisiest rule, about naming style, made 50 comments with only 3 accepted. So the team turns it off, and the share of accepted comments goes up.

> **Boundary check:** keep the bot as advice only. If it becomes a required check, every false alarm slows every pull request. Checks that block should always give the same result: tests, linters, secret scanners.

**Edge cases and exceptions:**

- **Secrets in the index.** Scan repositories before you index them. Leave out environment and config files.
- **Huge changes.** A 5,000-line change does not fit usefully in the context. Review one file at a time, or skip it and say so.

**Measure success with:**

- time from opening to merging a pull request;
- review comments accepted;
- bugs that got past review (this should not go up).

**Read next:** [Ch 4 · Agents](#azure-agents), [Ch 6 · Production](#azure-production).

### 16. Batch enrichment pipelines

**In plain English:** batch enrichment runs the same AI step over a large pile of records, when nobody is waiting for the answer. You accept a slower result to get a lower price and more volume.

**In one line:** a night shift that reads millions of records while everyone sleeps, at half the day price. But a night worker who gets record one wrong will notice by record ten. A batch job repeats the mistake two million times, unless you test a sample first.

**Real-world scenario:** AirPure wants every ticket from the last five years labelled with issue type, product and mood. It wants to find which part fails most. That is two million tickets. Nobody needs the answers immediately.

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
| **Batch API** | Upload a file of requests; get the results later | Large volumes with no rush; costs about half the standard price (confirm on the pricing page) | Results within a 24-hour window, not at once | Azure OpenAI global batch |
| **Throttled online calls** | Your job calls the normal API, but limits its speed | Smaller jobs, results needed in hours | Rate limits (429s); retries | Functions, Container Apps jobs |
| **Data platform pipelines** | AI steps inside your data pipelines | Data already in a lakehouse | Version the prompts together with the pipeline | Data Factory, Fabric, Databricks on Azure |
| **Search enrichment** | AI skills run while documents are indexed | Making documents searchable | Cost of skills; processing again after changes | Azure AI Search skillsets |
| **Provisioned throughput** | Model capacity reserved for you | Very high volume that stays steady | You pay for capacity even when it is idle | Provisioned deployments |

**How to choose:** use the Batch API for anything that can wait a day. Use online calls with speed limits when it cannot. Use provisioned throughput only for steady, predictable volume.

"The prompt works on my ten tickets," says Kavya. "Can we start the big run tonight?"

"First 100, and a person checks them," you say. "Or tomorrow the same mistake stands in two million rows."

**Watch out:** one bad prompt repeated two million times (always run 100 records and check them before the full run). Failed lines that nobody retries. No record of which prompt version made which label.

**Worked example:** labelling AirPure's 2,000,000 old tickets:

| Step | What happens | Result |
|---|---|---|
| Pilot 1 | 100 tickets against the answer key | 91 correct; all 9 mistakes mix up billing and delivery |
| Fix | Explain those two labels better in the prompt, now `label-v3` | |
| Pilot 2 | A new set of 100 | 97 correct |
| Full run | Split into several input files (check the current limits per file) | 0.4% of lines fail: 8,000 |
| Clean-up | Send again only the 8,000 failed ids | Every row marked `label-v3` |

> **Boundary check:** batch is for work that can wait for the 24-hour target. It is not a queue for urgent items. For example, Geeta's new ticket doesn't belong here, because she is waiting for an answer now. Half the price per token is still a big bill for two million records. So multiply tokens per record by the number of records before you send the job.

**Edge cases and exceptions:**

- **Lines blocked by the content filter** will not succeed on a retry. Send them to a review list. Do not retry in a loop.
- **Prompt changed during a run.** The same text then gets different labels in different rows. Put the prompt version on every row, and never change it during a run.

**Measure success with:**

- accuracy on a sample checked against an answer key;
- cost per 1,000 records;
- the share of records that failed or were retried.

**Read next:** [Tokens and cost](#azure-tokens-cost), [Calling the model · batch](#azure-api-calls).

### 17. Classic ML prediction (forecasting, anomaly detection, churn)

**In plain English:** classic machine learning finds a pattern in rows of past data, such as weekly sales or customer behaviour. It gives back a number or a probability. For numbers in tables, it is usually cheaper, faster and more accurate than a language model.

**In one line:** a calculator in a room of poets. When the question is a number, use the tool made for numbers. But a calculator is always right about maths. An ML model is only right if the future behaves like the past.

**Real-world scenario:** AirPure needs three things:

- a forecast of filter demand for each region for the next 12 weeks;
- a warning on the day an unusual jump in fault tickets starts;
- a score for which customers may cancel their filter subscription (churn).

These are **numbers over tables and time**, not language.

**Options to choose between:**

| Option | How it works | Best for | Watch out | Azure service |
|---|---|---|---|---|
| **AutoML** | Tries many methods and settings, then picks the best | Forecasting, classification, regression on tables | Still needs good input data and honest testing | Azure Machine Learning AutoML |
| **Custom training** | Your own scikit-learn, LightGBM or PyTorch code, tracked with MLflow | Full control, unusual problems | Work to run and maintain models (MLOps) | Azure Machine Learning |
| **Time-series functions in the data platform** | Built-in functions that split trends and find unusual values over time | Watching metrics and event streams | Harder to change | Azure Data Explorer, Fabric Real-Time Intelligence |
| **LLM on tabular data** | Ask a model to "predict" from a table in the prompt | Almost never | Expensive, slow, probabilities not reliable, different result each time | Don't |

**When classic ML is better than an LLM:**

- the input is a table of numbers;
- you need a calibrated probability, which means "72% chance of churn" is really true about 72% of the time;
- you score millions of rows cheaply in milliseconds;
- you must explain which inputs caused the prediction.

An LLM can still help *around* the model. It can write the code that prepares the inputs. It can explain a forecast to a manager in plain English. It can turn ticket text into inputs that the ML model can use.

**Watch out:** data leakage (training on information you will not have when you predict), drift over time, and no baseline. Always compare with a simple guess such as "same as last year".

**Worked example:** forecasting filter demand per region (the errors are illustrative). The simple baseline, "same week last year", has a MAPE of 22% (MAPE is the average percentage error). An AutoML model gets 14%.

An LLM with the same table in a prompt gives two different forecasts on two runs, with no error range. Keep the AutoML model. Use the LLM to write the one-paragraph explanation that the warehouse manager reads.

> **Boundary check:** ML needs past data that looks like the future. The AirPure 500 has none. So use the history of a similar product, or human judgement, until you have data. A churn score makes a prediction. It does not tell you what to do about it.

**Edge cases and exceptions:**

- **Leakage.** A churn model trained with "cancellation date" as an input looks excellent and is useless. Use only data you will have when you predict.
- **Decisions about people.** Explain which inputs caused a score. Check for unfair effects before you act on it.

**Measure success with:**

- forecast error (for example MAPE) compared with a simple baseline;
- precision and recall for unusual values and churn;
- business gain from acting on the scores.

**Read next:** [Ch 5 · Azure Machine Learning](#azure-beyond-text), [Choosing and customising models](#azure-models).

> **Mini-challenge:** the operations manager wants three things. (a) A weekly chart of fault tickets. (b) A list of customers likely to cancel their filter subscription. (c) Labels on two million old tickets. Which type and which option do you use for each?

<details><summary>Answer</summary>

(a) Type 14, talk to your data, through a reviewed view or semantic layer, so weekly numbers match the official reports. (b) Type 17, classic ML: a churn model from AutoML, with a calibrated probability. (c) Type 16, the Batch API, after a 100-ticket pilot.

Notice that (c) helps (a). Once old tickets have labels, the chart can go back five years.

</details>

---
## Which project type am I?

Answer the questions from top to bottom. Most projects stop at the first "yes".

**In plain English:** the tree asks about the output and the input, never about the screen. For example, it does not ask "chat window or button?". It asks "does a number come out?". Each question removes a whole family.

**The everyday analogy:** a nurse in a hospital emergency room does not ask "which ward would you like?". The nurse asks a few questions in a fixed order, the most dangerous first. The answers decide the ward. But a patient usually has one main problem. A project often has two or three. So you may fit several boxes, and that is fine.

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

- **Do you need the answer now, or by tomorrow?** If tomorrow is fine, it is also a **16 · Batch** project, and it just got cheaper.
- **Is it about suggesting things to a person?** Then look at **13 · Recommendations**.

> **Try this yourself:** take your own project idea through the tree. It is normal to end up with two or three boxes. Read on.

> **Boundary check:** the tree finds the project type, not the design. Two type 2 projects can still need very different options (classic RAG or agentic retrieval). Use the tree to pick the card. Then let the card's options table and your answer key pick the design.

> **Mini-challenge:** take this through the tree: "A Teams bot that tells store managers whether next week's filter stock is enough."

<details><summary>Answer</summary>

The first question catches it: the answer is a number from tables and time series. The core is 17 (a demand forecast) plus 14 (comparing the forecast with stock levels). Teams is only the way to deliver it, which may make the front screen a 10.

A chat-only version that "asks the model" would repeat the mistake from the story at the start.

</details>

## All 17 at a glance

"Row 16 has the lowest cost per item," says Kavya. "Let's answer the chat with that!"

"It takes hours," you say. "Geeta would be asleep before the answer comes."

So never choose by one column. Start with **Risk if wrong**, and then read the whole row.

| # | Project type | Typical latency | Risk if wrong | Cost per item | Build difficulty | Human in the loop |
|---|---|---|---|---|---|---|
| 1 | Conversational assistant | Seconds, streamed | Medium to high (customers see it) | Medium, grows with chat length | Medium | A way to reach a person is required |
| 2 | RAG knowledge assistant | 2–8 seconds | Medium (wrong policy) | Medium | Medium | Optional; citations let users check |
| 3 | Semantic search | Under a second | Low (people read the results) | Low | Low to medium | Not needed |
| 4 | Document extraction | Seconds per document | High (bad data spreads) | Low to medium | Medium | Review queue when confidence is low |
| 5 | Classification and routing | Milliseconds to a second | Low to medium | Very low | Low | Spot checks |
| 6 | Summarisation | Seconds | Medium (lost facts) | Medium | Low to medium | When someone acts on it |
| 7 | Content generation | Seconds | Medium to high (brand, facts) | Medium | Low | An editor approves |
| 8 | Translation | Seconds | Medium; high for legal text | Low | Low | For legal and marketing text |
| 9 | Agents and workflows | Seconds to minutes | High (real actions) | Medium to high | High | Approval before actions |
| 10 | Microsoft 365 extensions | Seconds | Medium | Depends on licences | Low to medium | Depends on the actions |
| 11 | Voice and contact centre | Under a second (live) or minutes (after the call) | Medium to high | Medium to high | High | A person can always be reached |
| 12 | Vision and inspection | Seconds | Medium to high | Medium | Medium | For decisions about money |
| 13 | Recommendations | Milliseconds | Low | Low | Medium | Not needed |
| 14 | Talk to your data | Seconds | High (wrong numbers that look certain) | Medium | Medium to high | Show the SQL; analysts check it |
| 15 | Developer productivity | Seconds | Medium (bugs, secrets) | Licence or medium | Low (buy) to high (build) | Code review as usual |
| 16 | Batch enrichment | Hours | Medium (errors in large numbers) | Lowest per item | Medium | Check samples before the full run |
| 17 | Classic ML prediction | Milliseconds | Medium | Very low | Medium to high | For decisions about people |

> **Boundary check:** these ratings compare the types in typical cases. Nobody measured them. A type 3 search over medical records is high risk. A type 9 agent that only books meeting rooms is low risk. Rate each row again for your own data and actions before you use the table to plan reviews.

> **Aha!** Look at the last column. The riskier the action, the closer the person is to the model. This one idea is rule 12: *the model proposes, a person approves, code acts*. It separates AI projects that go live from AI projects that get switched off.

## Combining types: real products are cocktails

Almost no real product is only one type. A real product is a mix, like a cocktail. The AirPure Support Copilot in this playbook is four types working together, plus two more from Chapter 5.

The types work in a chain. A mistake in one link moves into the next link.

**The everyday analogy:** a restaurant kitchen has work areas: starters, grill, pastry. The head chef tastes at every area, not only the finished plate. A sauce with too much salt and an overcooked steak need different fixes. But a chef can taste in seconds. Your "tasting" is an answer key for each part, and you must write it before you need it.

```mermaid
flowchart TB
  T["Geeta's ticket<br/>email, chat, phone call or photo"]
  T --> V["11 · Voice<br/>calls become text"]
  T --> VI["12 · Vision<br/>photo of the cracked housing"]
  V --> EX["4 · Extraction<br/>the ticket form in strict JSON"]
  T --> EX
  EX --> CL["5 · Classification<br/>issue type and priority"]
  CL --> RG["2 · RAG<br/>warranty clause with a citation"]
  RG --> AG["9 · Agent<br/>order lookup, replacement proposal"]
  VI --> AG
  AG --> H["Pankaj approves"]
```

| Part | Project type | What it contributes | Where you build it |
|---|---|---|---|
| Read the ticket | 4 · Extraction | The form: summary, product, order number, mood | [Ch 1](#azure-how-ai-thinks), [Ch 2](#azure-workbench) |
| Label and route | 5 · Classification | Issue type and priority, with a cheap model first | [Prompt engineering](#azure-prompt-engineering), [Models](#azure-models) |
| Know the policies | 2 · RAG | The warranty answer, with a citation | [Ch 3](#azure-rag-search), [RAG patterns](#azure-rag-patterns) |
| Act on it | 9 · Agent | Order lookup and a replacement request, approved by a person | [Ch 4](#azure-agents) |
| Hear and see | 11 · Voice, 12 · Vision | Calls and photos join the same flow | [Ch 5](#azure-beyond-text) |

**The rule for cocktails:** first build and **measure each type separately**. Each one gets its own answer key and its own score. Do not only measure the whole system ("did Pankaj like the result?"). If you do, you will never know which part to fix when the score drops.

> **Real-world scenario:** a team releases a product with extraction, RAG and an agent. They only measure the quality of the final reply. After a release it drops from 88% to 74%. They argue for three days. Was it the new chunking, the new prompt or the new model? With a score for each part, the answer takes three minutes. Retrieval recall fell when the chunks got smaller.

**Worked example: why errors add up.** These numbers are illustrative. Extraction is right 95% of the time, classification 95% and retrieval 90%. Suppose their errors are independent of each other.

- All three are right together: 0.95 × 0.95 × 0.90.
- That is only about 81% of the time.

So three parts that each look fine give a product where about one ticket in five has something wrong. That is why every link has its own target. It is also why you work on the weakest link in the next sprint.

**Edge cases and exceptions:**

- **Errors that hide each other.** A wrong label can still reach the right team by luck. The score for the whole system hides the broken part. Scores for each part show it.
- **Errors that grow.** Extraction reads the wrong product name. Then retrieval finds the wrong manual, and the agent suggests the wrong replacement. Put the cheapest check (is the product in the catalogue?) as early as possible.

> **Mini-challenge:** after a release, quality of the final reply falls from 88% to 80%. Scores for each part: extraction 96% (was 96%), classification 94% (was 95%), retrieval recall 78% (was 91%). Where do you look first?

<details><summary>Answer</summary>

Retrieval. It fell 13 points, and the others hardly moved. Check what changed in data loading or chunking in that release. Run the retrieval answer key on the old and new index side by side. Do not change the prompts yet.

</details>

## The first two weeks of any AI project

"Two weeks of work, and then we have no product?" asks Kavya.

"Then we have a decision," you say. "Go, change or stop, with numbers behind it."

Whatever your project type, the first two weeks look almost the same. They are the cheapest weeks of the project. They decide whether the rest goes well.

**In plain English:** in the first two weeks, learn what "good" means and measure how the job works today. Then build the smallest possible version and score it.

**The everyday analogy:** before a new kitchen, a good builder measures the room and asks how you cook. Then they fit one cupboard to check the walls are straight. Only then do they order the whole kitchen. But you can see a crooked wall. A weak AI output looks fine until you score it against the answer key.

### Week 1: understand and measure

"Why do I write the correct answers on day 3?" asks Pankaj. "The model can do that faster."

"Then the model marks its own exam," you say. "You do the job today, so you know what is right."

| Day | Do this | You end the day with |
|---|---|---|
| **1** | Fill in the **use-case canvas** (below) with the people who do the job today | One page that everyone agrees on |
| **2** | Collect **30–50 real examples**, with personal details removed, including messy and unusual cases | A small, honest test set |
| **3** | Write the **answer key**: the correct output for each example, written by people who do the job | The ruler you will measure everything with |
| **4** | Measure the **baseline**: how long does the job take by hand today, and how accurate is it? | The number the AI must beat |
| **5** | Try the **simplest step of the technique ladder** in the Foundry playground: one prompt, strict schema, a small model | A first, rough score against the answer key |

### Week 2: a thin slice, end to end

"Do I see the finished screen on day 6?" asks Kavya.

"No. You see one ticket that gets through every step," you say. "It may look ugly. It has to arrive."

| Day | Do this | You end the day with |
|---|---|---|
| **6–7** | Build the smallest complete path: input → guard → model → checks → outcome, in your real tools | Working code that connects to the real system (in test) |
| **8** | Make the testing automatic: one command scores your version against the answer key | A score you can repeat |
| **9** | Estimate the cost per item and per month; do a safety review (private data, Prompt Shields, Content Safety, who approves actions) | A cost estimate and a list of risks |
| **10** | Show it to the business **with numbers**: baseline vs AI, cost, risks, next steps | A clear go, change or stop decision |

The days are connected. This is how the result of each day feeds the Day 10 decision:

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
| Who is the user, and what job are they doing? | Support agents who read tickets and reply |
| What goes in? | One ticket, loaded by id (text, sometimes a photo) |
| What comes out? | The ticket form in strict JSON, plus a draft reply |
| Which project type(s)? | 4 Extraction, 5 Classification, later 2 RAG and 9 Agent |
| What does a wrong answer cost? | Medium: a wrong reply annoys a customer; a wrong replacement costs money |
| Private data involved? | Names, addresses, order numbers: never in logs |
| Who approves actions? | The support agent, every time |
| What if the AI is down? | Agents work by hand, as they do today |
| How will we measure it? | Precision and recall for each field; how often replies are accepted; minutes per ticket |
| What does "good enough to pilot" mean? | Field recall higher than the baseline from week 1, and zero invented order numbers |

> **Watch out!** The most common mistake in week 1 is to skip the answer key "because we'll know good output when we see it". You will not. With no answer key, every prompt change becomes an argument about feelings. Write the key **before** you tune one prompt.

> **Boundary check:** two weeks gives you a go, change or stop decision, not a release. The thin slice leaves out scale, monitoring and most of the security work in [Ch 6](#azure-production). Also, 30–50 examples show whether the idea works. They do not show what happens in the rare 1%. Add to the answer key during the pilot.

**Edge cases and exceptions:**

- **You cannot use real data yet**, because privacy approval is missing. Remove personal details from a sample by hand. Do not invent examples, because invented examples are always too neat.
- **The people who do the job disagree on the answer key.** This is useful to learn, not just a problem. Two support agents may label the same ticket differently. The model cannot do better than they agree with each other. Agree on the rule first, then write the key.

> **Mini-challenge:** fill in the canvas for your own project in 15 minutes. If you cannot answer "what does a wrong answer cost?", stop and find out. For example, a wrong label costs Pankaj a minute. A wrong replacement costs a whole purifier. That answer decides how much human review you need.

## Anti-patterns: the wrong shape, again and again

An **anti-pattern** is a common approach that causes problems. Check this table before you design.

| Anti-pattern | What it looks like | The right shape |
|---|---|---|
| **Chatbot for everything** | A chat window on top of a problem about numbers | Talk to your data (14) or classic ML (17) |
| **LLM as a database** | Asking the model for facts about your company without search | RAG (2) or tools (9) |
| **Agent for a fixed process** | A free agent for a five-step approval that never changes | A fixed workflow with AI steps (9, simplest step) |
| **Real time for no reason** | Live calls for a report that nobody reads until Monday | Batch enrichment (16) at about half the price |
| **Generation when they wanted search** | A written paragraph when users wanted the documents | Semantic search (3) |
| **One score for a cocktail** | Measuring only the final output of a system with several parts | A score for each part |

> **Mini-challenge:** name the anti-pattern. A team builds a free agent with eight tools to process expense claims. The process is always the same: read the receipt, check the policy limit, send to the manager, post to finance.

<details><summary>Answer</summary>

"Agent for a fixed process". The steps never change, so use a fixed workflow: extraction (type 4) on the receipt, a policy check in code, sending to the manager, posting. The model fills in fields, and code decides the order. It will be cheaper, faster and much easier to test.

</details>

## Mini-challenges

1. **Classify five ideas.** Put each one into a project type. (a) "Auto-fill expense claims from receipt photos". (b) "A bot that answers HR policy questions in Teams". (c) "Predict which machines will fail next month". (d) "Turn sales calls into CRM notes". (e) "Find similar past incidents when a new one is raised". Answers: (a) 4 + 12, (b) 2 or 10, (c) 17, (d) 11 + 6 + 4, (e) 3.
2. **Pick the option.** For idea (b), when would you choose a declarative agent, a Copilot Studio agent, or a custom engine agent? Write one sentence for each.
3. **Find the person.** For each of your five answers, where exactly does a person approve or check? What happens if they do not?
4. **Cost the batch.** Your company wants five years of support emails labelled for one analysis. Which project type and which Azure option is cheapest? What one step must you do before the full run?
5. **Design a cocktail.** Think of your own work. Which two or three project types make up the product? Draw the diagram, and write one success measure for each part.

### Check yourself

1. Why is "chatbot" a user interface, not a project type?

<details><summary>Answer</summary>

A chat window can sit on top of almost any job: answering from documents, querying a database, taking actions. The job under it decides the design and the tests. The window decides almost nothing.

</details>

2. What replaced Azure OpenAI "On Your Data" after it was retired?

<details><summary>Answer</summary>

It was retired on 14 October 2026. Build RAG with a Foundry IQ knowledge base on Azure AI Search, or with your own search code that calls the model.

</details>

3. When does classic machine learning beat a large language model?

<details><summary>Answer</summary>

When the input is a table of numbers or a time series. When you need a calibrated probability. When you must score millions of rows cheaply in milliseconds. Or when you must explain which inputs caused a prediction.

</details>

4. Why should you measure each part of a combined product separately?

<details><summary>Answer</summary>

Because errors add up and can hide each other. A score for each part shows which part to fix when the total score drops. A score for the whole system only shows that something broke.

</details>

5. What two things must exist by the end of week 1 of any AI project?

<details><summary>Answer</summary>

An answer key is the correct output for 30–50 real examples, written by the people who do the job. A baseline is how fast and how accurate the job is today, by hand.

</details>

6. What happens if the text-to-SQL guard checks only the first statement of the generated SQL?

<details><summary>Answer</summary>

A string like "`SELECT ...; DELETE ...`" passes the check, and the second statement also runs. Read every statement and require exactly one. Also keep a read-only login as the last protection, so even a missed case cannot change data.

</details>

## Summary

- Start from the job and its output, not from the screen.
- Each project type has its own design, risks and success measures.
- Most real products combine several types.
- Spend the first two weeks measuring and building one thin path.
- Do not ask a model for facts it has no way to look up.

## Next steps

- [Chapter 1 · How AI actually thinks](#azure-how-ai-thinks)
- [RAG patterns · every type of RAG system](#azure-rag-patterns)
- [Chapter 4 · Building smart AI agents and workflows](#azure-agents)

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
