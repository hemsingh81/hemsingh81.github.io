---
title: The DocuMind AI story and cross-link map
track: RAG and LLM Applications
date: 2026-12-02
summary: The premise, cast, crisis map and platform behind a story-driven RAG and LLM applications masterclass, plus a map of what the Azure AI Playbook teaches beginners and what this track adds in depth.
---

Somebody builds a bot in one weekend. It's quick, it's polite, and everybody loves it. Then the first customer leans forward and looks closely. After this page, you know the people and the problems of the RAG track, and you can choose the chapter that you need first.

## Learning objectives

After reading this page, you'll be able to:

- Describe what DocuMind AI sells and why each product is hard.
- Explain the five steps every chapter follows.
- Find which chapter or track covers a topic.
- Choose a reading path that fits your job.

## In short

This track teaches **how to build LLM applications that survive production** (real use by real customers). An LLM (large language model) is the AI model that reads and writes text.

The topics are:

- retrieval-augmented generation (RAG): find the right text first, then ask the model to answer from it;
- chunking (cutting documents into small pieces);
- embeddings (lists of numbers that stand for the meaning of text);
- vector search (search by meaning) and hybrid search (meaning plus exact words);
- reranking (putting the search results in a better order);
- tool calling (the model asks your code to run a function);
- conversational memory (remembering the chat);
- security-trimmed retrieval (users only get what they may read);
- latency (delay) and cost engineering, so that all of this stays affordable.

It is all taught through one story. You are the new principal AI architect at **DocuMind AI**, a UK company. Its product does knowledge search, contract analysis and support chat. The bot started as a weekend prototype (a quick first version). Now it answers questions for enterprise customers, and they expect it to be right.

This track is **the main place on this site for the engineering and design of RAG and LLM applications**. The Azure AI Playbook is for beginners. This track goes deeper. For example:

- why a model misses the answer in the middle of a 40-chunk prompt;
- why pure vector search cannot find `ERR-9042B`;
- how to filter by access rights *inside* the search query;
- how to cut a £54,000 monthly bill to about £16,000.

Where another track already covers a topic, this page says exactly where.

Every chapter follows the same steps:

1. A failure of an AI system in production.
2. How the technology works inside.
3. Its limits and anti-patterns (common bad designs).
4. A decision matrix (a table that compares options).
5. Python, C# and Azure code.

At the end, you can design a retrieval pipeline (the steps that find text) in a whiteboard interview. You can defend each stage with a number. You can spot the failure before your users do.

## Words you need

| Word | Simple meaning |
|---|---|
| LLM | Large language model, the AI that reads and writes text |
| Prompt | The text you send to the model |
| Token | A small piece of text, such as a word or part of a word |
| RAG | Find the right text first, then answer from it |
| Chunk | A small piece of a document |
| Index | A store that is built for fast search |
| Retrieval | Finding the text that helps to answer a question |
| Citation | A pointer to the source of a fact |
| Temperature | A setting for how random the answers are |
| Truncation | Cutting text off because it is too long |
| Tenant | One customer company inside a shared system |
| Latency | The time you wait for an answer |
| p95 | 95 out of 100 requests are faster than this time |

## Week 1: the demo, the invoice and the missing clause

Take a chair in the demo room and count along. Every answer that you hear returns in a later chapter.

### Thursday, 14:00: the demo

It is your first week at DocuMind. Vikram, the CTO, asks you to join a customer demo. "It's Nikhil's bot," he says. "It's good. Mostly."

DocuMind AI is six weeks old. Nikhil built the bot in one weekend. It has four parts:

- a PDF loader (reads the text from PDF files);
- a splitter that cuts every document into pieces of 1,000 characters;
- one vector index (a store for search by meaning);
- one prompt that says *answer using the context below*.

It worked very well on the ten documents he tested. So it became the demo.

The audience is the finance lead and the legal lead of a possible new customer. The bot is running on their own sample set of 312 PDFs. At 14:07 the finance lead asks: "How many line items are on invoice 4471, and what's the total?"

The bot sounds sure. It answers: 21 line items, £48,317.50. The finance lead frowns. The invoice has 23 line items, and the real total is £48,371.50. The bot lost two rows and swapped two digits.

There is a short silence. Then Sunita, the CEO and founder, smiles at the customer. She says, "That's exactly the kind of thing our new architect is here for."

> **Aha!** An LLM does not add numbers like a spreadsheet does. It predicts the next token (small piece of text). The PDF loader turned the table into one line of text. The model then had to count 23 rows from that line. This is the hardest kind of task for a model that predicts tokens. A better prompt does not fix it. The fix is to read the table properly and let code do the sum. See [Chapter 1](#rag-llm-internals) and [Chapter 4](#rag-ingestion).

### 14:12: the answer in the middle

The legal lead asks: "What's the notice period for terminating the master services agreement for convenience?" (She means: how much warning must you give to end the main contract without a special reason?) The bot says the agreement does not give one.

But it does: ninety days' written notice. You open the logs later. The bot had found 40 chunks, about 9,000 tokens.

The answer was in the prompt, as chunk 19 of 40. The model did not use it. In 2023, Liu and colleagues named this "lost in the middle".

Models use the start and end of a long context (input text) much better than the middle.

### 14:15: same question, three answers

Sunita tries to save the moment and asks the same question again. This time the bot says "30 days". The third time, it says "90 days".

Nikhil had left the temperature (randomness setting) at 1.0. It was the default in the sample code he copied. With this setting, the model picks each answer at random from its likely options. That is good for a creative writing app. It is a serious risk for a contract or support bot.

### 14:20: the clause that wasn't there

The legal lead tries another way: "Summarise the termination section of the MSA." (MSA means master services agreement.) The 40 chunks were more than the token limit in Nikhil's code. His code cut the end of the prompt to make it fit.

The termination section was near the end, and the cut fell in the middle of a clause.

The summary leaves out clause 14.4, termination for insolvency (ending the contract when a company cannot pay its debts). There is no error and no warning. The summary sounds sure, but part of it is missing.

> **Watch out!** Silent truncation (cutting text without telling anyone) is the most dangerous bug in an LLM application. The output still looks perfect. Always count tokens before you send. Log what you removed. If something important does not fit, stop with a clear error. [Chapter 1](#rag-llm-internals) shows the token budget. [Chapter 3](#rag-context-engineering) shows how to order the context so important parts are not in the middle.

### 14:26: the stream that froze

The last question asks for a one-page summary of the payment terms in all the invoices. The browser shows a loading symbol. Thirty seconds. Forty-five. At 62 seconds the whole answer appears at once. At that moment the legal lead says she has another meeting.

Nikhil had turned on streaming (sending the answer word by word). But a reverse proxy (a server in front of the app) on the demo VM held the whole response until it ended. Its idle timeout (the longest quiet time it allows) was also about to stop the connection.

"So the fix is a faster model?" asks Manoj, the platform and SRE lead, when you discuss it later. SRE means keeping the service running well.

"Partly," you say. "Mostly we need to do four things:

- send a smaller prompt;
- turn off buffering (holding back data) on the streaming path;
- send a heartbeat (a small signal that the connection is alive);
- get the first token out sooner."

See [Chapter 1](#rag-llm-internals) for how streaming works and [Chapter 11](#rag-multimodal-latency) for how to reduce delay.

### Friday morning: the support desk sees it too

Pankaj runs customer support. His own team of about 60 agents has been trying the bot on real customer tickets. They check every answer before it goes out. On Friday morning he comes to you with a printed page.

"Same question, asked three times in ten minutes," he says. "Three different answers. Two of them are fine. One tells the customer to delete a folder that is still syncing. My agents have stopped trusting it."

This is the same failure as at 14:15 in the demo. The temperature is 1.0, but this bot must give the same answer every time.

### Friday: what you write on the whiteboard

On Friday afternoon you bring all the key people into one room:

- Sunita, Vikram and Nikhil;
- Anjali, who owns search and indexing;
- Divya, who runs the contract analysis product;
- Rekha and Pankaj;
- Shweta, who owns security and compliance (following the rules and laws);
- Manoj.

You draw the prototype on the whiteboard. It fills one third of the board. Then you write three lines under it.

> 1. **Retrieval is the product.** If the right text does not reach the model, no prompt and no model can save the answer. Measure retrieval first.
> 2. **The model reads; code decides.** Code and data handle sums, access control, dates, versions and anything a lawyer will check. Do not trust a model that predicts tokens with these.
> 3. **Every answer must be checkable.** Give a citation to a real passage. Refuse when the evidence is weak. Keep a log that shows what the model saw.

Nikhil is quiet. You add a fourth line in the corner, in smaller writing: **The prototype worked. That's why it shipped.** It proved that there is a product. Now the job is to make it safe to depend on.

Sunita raises her hand. "Before we start: why don't we just fine-tune a model on all 50,000 PDFs? Then it would *know* everything." (To fine-tune means to train a model more on your own data.)

That is the question for month 1. You write it on the board and draw a box around it.

```mermaid
timeline
  title Week 1 at DocuMind AI
  Thursday 14.07 : The demo counts 21 of invoice 4471's 23 lines and swaps two digits
  Thursday 14.12 : The notice period lost in the middle, chunk 19 of 40
  Thursday 14.15 : Same question, three answers at temperature 1.0
  Thursday 14.20 : Clause 14.4 cut off by silent truncation
  Thursday 14.26 : A proxy buffers the stream for 62 seconds
  Friday : Three rules on the whiteboard, and the fine-tuning question
```

> **Aha!** None of the failures in week 1 was a bug in the model. The model did exactly what it was asked to do. It read a flattened table. It read a prompt that was cut short. It picked answers at a high temperature. Every failure was in the system *around* the model. That is the main idea of this track.

## The premise

Who pays DocuMind, and for what? First the products, then the size of the problem.

### What DocuMind AI is

DocuMind AI sells a knowledge platform to large companies. Customers upload their documents. Their staff can then:

- search the documents;
- ask questions in everyday language;
- analyse contracts;
- run a support bot that knows their products.

The company is in the UK and serves UK and EU customers. So it must follow UK GDPR and the EU GDPR (the data protection laws).

| Product | What it does | Why it's hard |
|---|---|---|
| **Knowledge search** | Ask a question about a tenant's (customer company's) policies, manuals and procedures. Get an answer with citations. | Six languages, scanned PDFs, tables, and many versions of the same policy |
| **Contract analysis** | Find clauses. Compare them with a playbook (the company's standard rules). Mark risky terms. Summarise duties. | Clauses refer to other clauses. A lawyer checks every citation. Words like "except as provided in 12.3" matter. |
| **Support bot** | Answers product questions from DocuMind's customers. Pankaj's own team of about 60 uses it. So do contact-centre agents at customers (1,400 at the biggest support customer by month 10). | Exact error codes, SKUs (product codes) and firmware (device software) versions. Answers must not change. Traffic is highest at 09:00. |
| **Tenant admin** | Upload, permissions, how long to keep data, audit logs (records of who did what) | Documents carry access rights from SharePoint and file shares. There are GDPR requests to delete data. |

"It's always the same search and the same model," you say to Vikram. "So why four products?"

"Because a mistake doesn't cost the same," he says. "Bring a wrong page in knowledge search, and somebody searches again. Bring a wrong clause in contract analysis, and Rekha's phone rings."

DocuMind's numbers, all illustrative:

| Measure | Value |
|---|---|
| Enterprise tenants | A few pilot customers at the start, about 120 by month 10 |
| Documents in the corpus | About 50,000 PDFs: contracts, policies, product manuals and support articles |
| Chunks at peak | About 40 million, after adding versions and moving to smaller child chunks (small pieces of a larger section) |
| Languages | 6: English, German, French, Spanish, Dutch and Polish |
| Questions per working day | About 20,000 in month 1 (440,000 a month), about 120,000 by month 10 |
| Monthly model and search bill | £18,000 at the start, £54,000 at its worst in month 10, about £16,000 after the fixes |
| AI engineers | Nikhil, Anjali, and two more by month 4 |

For example, 40 million chunks from 50,000 PDFs is about 800 chunks for each document. That's why the size of the index gets a chapter of its own.

The Azure resources you'll see in every chapter:

| Resource | Name | What it does |
|---|---|---|
| Foundry IQ (Azure AI Search) service | `srch-documind-prod` | Holds the indexes |
| Contract index | `contracts-v2` | Contract and policy chunks, with data about clause, version and access |
| Support index | `support-kb` | Manuals and support articles, with product, SKU and firmware data |
| Microsoft Foundry project | `documind-prod` | Model deployments, connections and agents |
| API Management | `apim-documind` | The AI gateway (the front door for AI calls): token limits, sharing load, semantic cache (reusing answers to similar questions), MCP tools (tools shared by a standard protocol) |
| Embedding model | `text-embedding-3-large`, truncated to 1,024 dimensions | Cuts the vectors short to make the index smaller. This is called Matryoshka (MRL) truncation. |

> **Why API Management, and not Application Gateway, as the AI gateway?** DocuMind must limit each customer company, not each address. Application Gateway counts by address, and two customers can share one. API Management knows the caller and can count tokens. It has no web application firewall, so that protection needs another service in front. **I'd change when** there's one web app, one team and no limits for each customer. [Duel in detail](#why-apim/h-api-management-or-application-gateway)

### Why RAG needs one engineering home

Before this track, RAG on this site was spread across several places:

- the first build in the Playbook;
- the prompt injection chapter in the Security track;
- the Cosmos DB partitioning page in the Databases track.

DocuMind's code had the same problem. One team wrote the chunker, another wrote the prompt, and a third decided what "relevant" means. So who looks at a wrong answer?

"Our chunks are fine," says the first team. "Our prompt is fine," says the second. The third says that the results are relevant.

"Wonderful," says Vikram. "Then only the answer is wrong."

**This track explains the retrieval pipeline once, as one system.** It explains the *why* and the *which*, and it links to the rest.

### What this track is not

"So after this track, I don't need to ask Shweta anything about security?" asks Divya.

"You do," you say. "But you'll know what to ask." The track has three borders:

- **It is not an introduction for beginners.** If "token" or "embedding" are new words, start with the Playbook's [How AI actually thinks](#azure-how-ai-thinks) and [Giving AI your data](#azure-rag-search).
- **It is not an evaluation course.** You learn enough measurement to make decisions: a golden set (checked test questions), recall@k and MRR (two search quality scores). The rest is in the [LLMOps and AI Evaluation track](#llmops-story).
- **It is not a fine-tuning or security course.** You will mostly decide not to fine-tune ([Ch 2](#rag-vs-long-context)). Threat models (studies of how attackers can harm a system) are in the Security and Identity track.

## Meet the cast

Read the last column first. What people care about explains most of their arguments. For example, Shweta wants every permission checked, and Manoj wants every answer in under 4 seconds. Both are right, and a check takes time.

Each person has one fixed role on every page of this track. Come back here when you forget who does what.

| Who | Role | Where they shine | What they care about |
|---|---|---|---|
| **Sunita** | CEO and founder | The fine-tuning question (Ch 2). The update to the board after the bill triples (Ch 11). | Large company deals that need answers lawyers can trust |
| **Vikram** | CTO | Paying for the rebuild. The "no answer without a citation" rule (Ch 3). | Releasing new products without a second week 1 |
| **Nikhil** | AI engineer who built the weekend prototype | He built the "before" version in every chapter. Later he is the strongest supporter of the golden set. | Never again hearing from a customer first that the bot was wrong |
| **Anjali** | Search engineer. Owns indexes, hybrid search and reranking. | Chunking (Ch 5), how indexes work inside (Ch 6), the `ERR-9042B` fix (Ch 7) | Recall (finding the right text) that she can measure, not arguments about what is relevant |
| **Divya** | Head of product for contract analysis | The question about themes in 10,000 contracts (Ch 8). Comparing clauses. | Features that a legal team will pay for |
| **Rekha** | Legal expert inside the company | Finding the clause the model invented (Ch 3). The clause and exception problem (Ch 5). | Every citation points at a real clause, in the right version |
| **Pankaj** | Head of customer support operations | Answers that change (Ch 1), missed error codes (Ch 7), the bot that forgets (Ch 10) | Answers that agents can repeat to a customer without checking. This means his own team of about 60, and the 1,400 contact-centre agents at DocuMind's biggest support customer. |
| **Shweta** | Security and compliance lead. Owns tenancy, ACLs (access lists) and GDPR. | The HR document leak (Ch 10), MCP authorisation (who may use a tool) (Ch 9), requests to delete data | Nobody ever sees a document that they could not open in SharePoint |
| **Manoj** | Platform and SRE lead. Owns latency, 429s ("too many requests" errors) and cost. | The 09:00 flood of 429 errors and the tripled bill (Ch 11). The frozen streams (Ch 1). | A p95 (95 of 100 answers) under 4 seconds, and a bill that does not surprise the CFO |
| **You** | DocuMind's principal AI architect | Every chapter | Decisions that remove a whole group of failures, not one bad answer at a time |

And these are the people outside DocuMind. They are known only by their role:

| Who | Role in the story |
|---|---|
| **A client's general counsel** (chief lawyer) | Receives the contract review with the invented citation in month 2 |
| **A tenant's HR administrator** | Reports in month 9 that a restricted HR document appeared in another user's answer |
| **The data protection officer at a tenant** | Asks in month 9 how DocuMind deletes a person's data from indexes, caches (temporary stores) and memory |

> **Watch out!** Nikhil appears in the "before" part of almost every chapter, because the prototype was his. He is not the bad person in this story. The prototype did its job: it proved the idea in one weekend. The mistake was that it became the real product, and nobody asked what it needed for that. After a failure, a review should lead to a design change. If it only names a person, the same failure will happen again.

## The crisis map

Every chapter starts with a failure in production. You don't have to read the list from top to bottom. Look for the problem that looks like yours. For example, if your users say "it never finds the product code", go to month 6.

The whole list, in story order:

| Ch | Stage | The production AI failure | What it forces |
|---|---|---|---|
| [1](#rag-llm-internals) | Week 1 | The bot counts invoice lines wrongly. It misses the answer in the middle of a 40-chunk prompt. Answers change at temperature 1.0. A contract's termination clause is cut off silently. Streams freeze behind a proxy. | Tokens, attention, context windows, sampling, KV cache, streaming, and why LLMs are bad at sums |
| [2](#rag-vs-long-context) | Month 1 | Sunita asks: should we fine-tune on all 50,000 PDFs, or put everything into a 1M-token prompt? | A comparison of RAG, long context (very large prompts) and fine-tuning: cost, latency, freshness, citations and access control |
| [3](#rag-context-engineering) | Month 2 | A client receives a citation to a clause that does not exist. Broken JSON output stops the parser. A reasoning model answers simple FAQs slowly and at high cost. | Choosing what goes into the prompt, grounding (tying answers to sources), citation checks, structured outputs, reasoning effort, prompt caching |
| [4](#rag-ingestion) | Month 3 | Price tables come out mixed up. Text from two columns gets mixed together. Scanned invoices give empty text. Charts disappear. | Parsing that understands page layout, with Document Intelligence and Content Understanding. OCR (reading text from images), tables, figures. |
| [5](#rag-chunking) | Month 4 | A chunk boundary separates a clause from its exception. Old and new policy versions get mixed. | Chunking that follows document structure, parent-child and contextual chunking. Data for effective date and version. |
| [6](#rag-embeddings-indexes) | Month 5 | Re-embedding mixes vectors from two models. The index needs far too much memory at 40 million chunks. People confuse cosine and dot product (two ways to compare vectors). | Embedding models, MRL, how HNSW and DiskANN indexes work, quantization (storing numbers with fewer bits), choosing a vector store |
| [7](#rag-hybrid-rerank) | Month 6 | Vector search misses `ERR-9042B`, product SKUs, short forms and clause numbers. | BM25 (keyword ranking), hybrid search, RRF (merging result lists), changing the query, HyDE, semantic ranker and cross-encoders |
| [8](#rag-agentic-graphrag) | Month 7 | Questions that need several searches take 15 seconds. "Top 5 themes across 10,000 contracts" fails. Weak search results still produce an answer. | Agentic retrieval (the model plans the searches), corrective RAG, Self-RAG, GraphRAG and RAPTOR, and when each is worth its cost |
| [9](#rag-tool-calling) | Month 8 | Text-to-SQL writes a dangerous query. An agent calls one tool again and again. Parallel tool calls fail. Systems must be connected through MCP. | Tool calling on the Responses API, fixed workflows, limits on loops, MCP and its authorisation |
| [10](#rag-memory-security) | Month 9 | The bot forgets after 6 turns. A Tenant A user sees a restricted HR document, because the access filter ran after the search. | Ways to store chat memory, ways to separate tenants, access filtering inside the query |
| [11](#rag-multimodal-latency) | Month 10 | Scanned forms and diagrams. p95 latency of 15 seconds. Floods of 429 errors at 09:00. The bill triples. | Multimodal RAG (text and images), time budgets, caching, APIM load balancing, PTU spillover, cost control |
| [I–III](#rag-interview-tier1) | Any time | Interviews for DocuMind's next AI engineer, and for yours | 56 questions in three levels, each with follow-up questions |

Here are the same failures in time order:

```mermaid
timeline
  title DocuMind from weekend prototype to production platform
  Week 1 : Invoice arithmetic : Lost in the middle : Silent truncation : Frozen streams
  Month 1 : Fine-tune or a 1M-token prompt
  Month 2 : A hallucinated clause reaches a client : Broken JSON
  Month 3 : Scrambled tables and empty scans
  Month 4 : A clause split from its exception : Mixed policy versions
  Month 5 : Mixed vector spaces and index RAM
  Month 6 : Vector search misses ERR-9042B
  Month 7 : 15-second multi-hop answers
  Month 8 : A dangerous SQL draft and a looping agent
  Month 9 : The forgetful bot and the HR document leak
  Month 10 : 15-second p95, 09.00 429 storms, a tripled bill
```

Which one do you repair first? "The frozen stream," says Vikram in week 1. "The customer saw that."

"And nobody saw that clause 14.4 was missing," you say. "Which one is worse?"

So you put every known failure on one chart. The two scales are your own estimates: how often users meet the problem, and how much harm a wrong answer does. You fix everything in the top right first.

```mermaid
quadrantChart
  title DocuMind failure register in week 1, illustrative
  x-axis Rarely hit --> Hit every day
  y-axis Annoying --> Dangerous
  quadrant-1 Fix first
  quadrant-2 Guard now, fix properly later
  quadrant-3 Backlog
  quadrant-4 Quick wins
  Silent truncation: [0.55, 0.9]
  Lost in the middle: [0.7, 0.75]
  Hallucinated citations: [0.45, 0.95]
  Cross-tenant leak risk: [0.15, 0.98]
  Scrambled tables: [0.65, 0.6]
  Exact codes missed: [0.85, 0.55]
  Inconsistent answers: [0.8, 0.45]
  Frozen streams: [0.4, 0.3]
  Slow FAQ answers: [0.9, 0.25]
  Mixed policy versions: [0.35, 0.7]
```

> **Aha!** The most dangerous item on the chart is one that nobody has seen yet: a user sees a document from another tenant or another department. It is on the "rarely hit" side only because nobody has looked. You add it to the list in week 1, although it does not cause trouble until [Chapter 10](#rag-memory-security). If you add access control late, you add it after retrieval. That is the bug.

## DocuMind's platform, before and after

**Think of it like this:** the first design is a shed built in a weekend. It stands, but each weak joint needs work before many people use it.

This is the Friday whiteboard from week 1, drawn neatly. Every weak arrow on it becomes a chapter.

### Before: the weekend prototype

```mermaid
flowchart LR
  user["Users<br/>web app and support agents"]
  app["Chat API<br/>one Python service"]
  loader["PDF loader<br/>plain text only"]
  split["Splitter<br/>1,000 characters, no overlap"]
  emb["Azure OpenAI<br/>embeddings, one model"]
  idx["Azure AI Search<br/>one vector index, all tenants"]
  llm["Azure OpenAI<br/>chat model, temperature 1.0"]
  blob["Storage Account<br/>uploaded PDFs"]
  blob --> loader --> split --> emb --> idx
  user -->|"question"| app
  app -->|"vector query, top 40"| idx
  app -->|"40 chunks in one prompt"| llm
  llm -->|"streamed answer, no citations"| app
  app --> user
```

"Every box in it is sensible," says Vikram. "So where's the problem?"

"Mostly on the arrows," you say. "And in what nobody has drawn." For example, there's no box that asks who may read a document. Now read the picture as a list of problems:

| Finding | Where you can see it | Chapter |
|---|---|---|
| 40 chunks pushed into one prompt. The end is cut when it is too long. Temperature 1.0. No sums done in code. | The arrow from the chat API to the model | [Ch 1](#rag-llm-internals) |
| No written decision on "why RAG", so the fine-tuning question keeps coming back | Not on the diagram at all | [Ch 2](#rag-vs-long-context) |
| No citations. No grounding check. Free text output is read with regular expressions (text patterns). | The answer arrow | [Ch 3](#rag-context-engineering) |
| PDF reading gives plain text only: tables become flat, columns get mixed, scans are empty | The PDF loader | [Ch 4](#rag-ingestion) |
| Cuts every 1,000 characters. Ignores structure. No version or date data. | The splitter | [Ch 5](#rag-chunking) |
| One embedding model, no version record, full 3,072 dimensions, default index settings | The embedding and index boxes | [Ch 6](#rag-embeddings-indexes) |
| Vector search only. No keyword search. No reranker. | The query arrow | [Ch 7](#rag-hybrid-rerank) |
| One search per question, however hard the question is | The query arrow again | [Ch 8](#rag-agentic-graphrag) |
| No tools: the bot cannot look up anything in a live system | Missing completely | [Ch 9](#rag-tool-calling) |
| Remembers only the last few turns. One index for all tenants, with no filter. | The chat API and the index | [Ch 10](#rag-memory-security) |
| No gateway, no cache, no backoff (waiting before a retry), only one region | Missing completely | [Ch 11](#rag-multimodal-latency) |

### After: the production platform at month 10

By month 10, the same platform looks like this. (ACL means access control list, the list of who may read something.)

```mermaid
flowchart LR
  subgraph ingest["Ingestion, offline"]
    src["Storage Account<br/>and SharePoint sources"]
    di["Azure AI Document Intelligence<br/>layout to Markdown"]
    chk["Chunker<br/>parent-child, contextual headers"]
    emb["Azure OpenAI<br/>text-embedding-3-large at 1,024 dims"]
  end
  subgraph serve["Serving, online"]
    apim["API Management<br/>apim-documind"]
    orch["Orchestrator<br/>Microsoft Agent Framework"]
    srch["Azure AI Search<br/>srch-documind-prod, hybrid plus ranker"]
    aoai["Azure OpenAI<br/>small model first, flagship when needed"]
    redis["Azure Managed Redis<br/>semantic and session cache"]
    cosmos["Azure Cosmos DB<br/>conversations and memory"]
  end
  entra["Microsoft Entra ID<br/>user and group tokens"]
  src --> di --> chk --> emb --> srch
  entra -->|"delegated token"| apim
  apim --> orch
  orch -->|"hybrid query with ACL trimming"| srch
  orch -->|"top 5 chunks"| aoai
  orch --> redis
  orch --> cosmos
```

Look for "a bigger model" in the third column. You won't find it. What changed is the system around the model:

| Concern | Before | After | Taught in |
|---|---|---|---|
| What reaches the model | 40 raw chunks, cut silently | The best 5 chunks after reranking, best first, with a counted token limit | [Ch 1](#rag-llm-internals), [Ch 3](#rag-context-engineering) |
| Strategy | "Maybe we should fine-tune" | A written decision: RAG for knowledge, long context for close reading of one document | [Ch 2](#rag-vs-long-context) |
| Answers | Free text, temperature 1.0 | Output in a fixed format. Citations are checked against the IDs of the found chunks. "I don't know" when evidence is weak. | [Ch 3](#rag-context-engineering) |
| Parsing | Plain text | Markdown that keeps the layout: tables, reading order, OCR, descriptions of figures | [Ch 4](#rag-ingestion) |
| Chunking | 1,000 characters, cut anywhere | Small child chunks that respect clauses, larger parent sections, data for version and effective date | [Ch 5](#rag-chunking) |
| Vectors | 3,072 float32 dimensions | 1,024 dimensions through MRL, scalar quantization (fewer bits per number) with rescoring (checking the top results again), model version on every chunk | [Ch 6](#rag-embeddings-indexes) |
| Search | Vector only, top 40 | Hybrid BM25 plus vector, merged with RRF. The top 50 go to the semantic ranker. The top 5 come out. | [Ch 7](#rag-hybrid-rerank) |
| Hard questions | One search for everything | A router picks: one search, agentic retrieval, or a summary graph built earlier | [Ch 8](#rag-agentic-graphrag) |
| Live data | None | Read-only tools with limits. A person approves any change. MCP for shared connections. | [Ch 9](#rag-tool-calling) |
| Memory and tenancy | Last few turns. One index with no filter. | Summarised memory. Tenant and access filters inside every query. | [Ch 10](#rag-memory-security) |
| Production | One deployment, no gateway | APIM limits and load sharing, semantic cache, PTU (reserved capacity) with spillover, sending each question to a suitable model | [Ch 11](#rag-multimodal-latency) |

### One question, end to end

This is what happens at month 10. A support agent asks the bot: "Sync stopped with `ERR-9042B` after the 4.2 update. What should the customer do?"

```mermaid
sequenceDiagram
  autonumber
  participant U as Support agent
  participant G as apim-documind
  participant O as Orchestrator
  participant C as Semantic cache
  participant S as srch-documind-prod
  participant M as Chat model
  U->>G: Question with Entra token
  G->>G: Validate token, check tenant token limit
  G->>O: Forward with user and tenant claims
  O->>C: Look up a similar recent question for this tenant
  C-->>O: Miss
  O->>S: Hybrid query on support-kb with tenant and ACL filter
  S->>S: BM25 and vector legs fused by RRF, top 50
  S->>S: Semantic ranker scores 0 to 4
  S-->>O: Top 5 chunks with scores and IDs
  O->>O: Drop chunks under the score floor, build a counted prompt
  O->>M: Prompt with 5 chunks, best first and last
  M-->>O: Streamed answer with chunk citations
  O->>O: Check every citation is a retrieved chunk ID
  O-->>U: Answer with links to the source pages
```

Every numbered step is a design decision, and a chapter explains it:

- Step 6 fixes the missed `ERR-9042B` ([Ch 7](#rag-hybrid-rerank)).
- The filter in step 6 fixes the HR leak ([Ch 10](#rag-memory-security)).
- Step 10 protects against lost in the middle ([Ch 3](#rag-context-engineering)).
- Step 12 would have caught the invented clause ([Ch 3](#rag-context-engineering)).
- Step 4 is one of the ways to save money ([Ch 11](#rag-multimodal-latency)).

> **Interview tip:** An interviewer may say "design a RAG system". Draw this sequence, not one box called "vector DB". Then say which step you would measure first, and why. The answer is almost always retrieval. Measure recall@k on a small golden set before anyone changes a prompt.

### The knowledge model as data

Anjali's favourite diagram is not the system design. It is the data model. Most of DocuMind's wrong answers come from a missing field on one of these data objects.

```mermaid
erDiagram
  TENANT ||--o{ DOCUMENT : owns
  DOCUMENT ||--o{ DOCUMENT_VERSION : "has versions"
  DOCUMENT_VERSION ||--o{ PARENT_SECTION : "split into"
  PARENT_SECTION ||--o{ CHUNK : "split into"
  CHUNK }o--o{ ACL_GROUP : "readable by"
  TENANT ||--o{ CONVERSATION : hosts
  CONVERSATION ||--o{ TURN : contains
  TURN }o--o{ CHUNK : cites
  DOCUMENT_VERSION {
    string versionId
    date effectiveFrom
    date effectiveTo
    string language
  }
  CHUNK {
    string chunkId
    string tenantId
    string clauseNumber
    string embeddingModel
    int dimensions
  }
```

When you know where to look, you can see three of the year's failures here:

- **Mixed policy versions** ([Ch 5](#rag-chunking)): the prototype had no `DOCUMENT_VERSION` object and no effective dates. So version 4.2 of a tenant's Information Security Policy (72 hours) and the new version 5.0 (24 hours) looked equally "relevant".
- **Mixed vector spaces** ([Ch 6](#rag-embeddings-indexes)): the prototype did not save `embeddingModel` on each chunk. So nobody knew which model had made which vectors.
- **The HR leak** ([Ch 10](#rag-memory-security)): in the prototype, chunks had no link to `ACL_GROUP`. Only the source file had permissions, and nobody copied them to the chunks.

### A document's life in the index

A document is not simply "in the index" or "not in the index". It moves through several states. Every change of state must reach every chunk, every cache and every memory that holds a copy. Shweta drew this in month 9, when a tenant's data protection officer asked how deleting data works.

```mermaid
stateDiagram-v2
  [*] --> Uploaded
  Uploaded --> Parsed: layout extraction
  Parsed --> Quarantined: parse failed or empty text
  Quarantined --> Parsed: OCR retry
  Parsed --> Chunked: structure-aware split
  Chunked --> Indexed: embed and push with ACLs
  Indexed --> Superseded: new version effective
  Superseded --> Indexed: rollback
  Indexed --> Erased: delete or GDPR erasure
  Superseded --> Erased: retention expires
  Erased --> [*]
```

> **Watch out!** "Erased" means deleted from all of these: the index, the semantic cache and the chat memory. It also means any summary graph built from it, and the test set if a copy was put there. DocuMind's first delete request found copies in four places. Only one of them had a way to delete. [Chapter 10](#rag-memory-security) has the full list.

### Where the money went

In month 10, the CFO sends Manoj the invoice: £54,000. This is three times the £18,000 of month 1. Use had grown about six times.

"So each question costs only half as much as before," says Sunita. "Why is nobody happy?"

"Because nobody could tell me where the money goes," says Manoj. "So I counted." Here is Manoj's breakdown, with illustrative numbers:

```mermaid
pie showData
  title Month 10 bill of 54,000 pounds, illustrative
  "Chat model input tokens" : 27000
  "Chat model output and reasoning tokens" : 11000
  "Agentic retrieval and query planning" : 5500
  "Re-embedding after the model change" : 4000
  "AI Search units and semantic ranker" : 4500
  "Redis, Cosmos DB and APIM" : 2000
```

Half the bill was input tokens (the text sent to the model). There were three reasons:

- 40 chunks for each question;
- a system prompt (fixed instructions) that changed on every request, so the prompt cache never worked;
- the full chat history sent again on every turn. For example, turn 10 pays once more for turns 1 to 9.

[Chapter 11](#rag-multimodal-latency), with changes from Chapters 3, 7 and 10, cut the bill to about £16,000, even with more use:

| Lever | What changed | Illustrative effect on the bill |
|---|---|---|
| Fewer, better chunks | The best 5 chunks after reranking instead of 40 raw ones | Input tokens per question fall by roughly 80% |
| Prompt caching | Fixed instructions and tool definitions go first. They are over 1,024 tokens and do not change between requests. | Cheaper price for input that is already cached |
| Model routing (choosing a model per question) | A small model for FAQs. The biggest model only for contract analysis. | Most questions move to the cheaper model |
| Semantic cache | Very similar support questions are answered from Azure Managed Redis, kept separate for each tenant | Part of the 09:00 rush never reaches a model |
| Summarised memory | A short running summary instead of the full chat | Long chats stop growing at a steady rate |
| Reasoning effort (how much the model thinks) | `low` or `none` for simple questions, where the model allows it | Fewer hidden thinking tokens, which are billed as output |

"Six good ideas," says Vikram. "All of them this week?"

"Then the bill falls, and I can't tell you why," says Manoj. "One at a time, please."

> **Watch out!** These effects are illustrative. Your savings depend on your traffic, models and prices. So measure each change on its own. Basic pricing is in the Playbook's [Tokens and cost engineering](#azure-tokens-cost).

### What it felt like from the support desk

Pankaj recorded how much his agents trusted the bot during the year. This is the most honest chart in the story. It shows the drop in month 6, when the bot was faster but still missed error codes.

```mermaid
journey
  title A support agent's year with the DocuMind bot
  section Week 1
    Ask about an error code: 2: Agent
    Get a different answer each time: 1: Agent
  section Month 2
    See citations on every answer: 4: Agent
  section Month 6
    Search for ERR-9042B and get nothing useful: 2: Agent
    Hybrid search finds the exact code: 5: Agent
  section Month 9
    Bot remembers the whole conversation: 4: Agent
  section Month 10
    Answers in under 4 seconds at 09.00: 5: Agent
```

## The 5-step loop

Every chapter follows the same five steps. Knowing them helps you find things quickly.

> [!TIP]
> Pay close attention to step 3 in each chapter. It tells you when a method does not work.

Every chapter uses the same five steps, in the same order:

```mermaid
flowchart LR
  s1["1 · The production AI failure<br/>what went wrong, with numbers"]
  s2["2 · Under the hood<br/>analogies, mechanism, diagrams"]
  s3["3 · Boundaries and anti-patterns<br/>when, when not, how it fails"]
  s4["4 · Architecture decision matrix<br/>options side by side"]
  s5["5 · Python, .NET and Azure<br/>code you can run on Monday"]
  s1 --> s2 --> s3 --> s4 --> s5
  s5 -.->|"the next production failure"| s1
```

| Step | Section in each chapter | The question it answers | What you get |
|---|---|---|---|
| **1 · The failure** | The production AI failure | Why would anyone need this? | A DocuMind incident with times and numbers |
| **2 · Under the hood** | Under the hood | How does it really work? | How it works inside: first a comparison from daily life, then a diagram |
| **3 · Boundaries** | Boundaries, trade-offs and anti-patterns | When should I use it, when not, and how does it break? | When to use it, when not, strict limits and ways it fails |
| **4 · Decision matrix** | Architecture decision matrix | Which option should I pick? | Options compared on cost, latency, quality and effort |
| **5 · Implementation** | Python, C# and Azure implementation | How do I build it? | Python and C# (.NET 10), the OpenAI v1 client, managed identity (Azure login without passwords), a production checklist |

Every chapter then ends with:

- war stories (short stories of real problems);
- an interview corner that links to the three question banks;
- key points;
- sources with arXiv IDs (research paper numbers) and Microsoft Learn links.

Step 3 is the most useful part of this track. Most RAG guides show you how to make a demo work. But production, design reviews and interviews depend on knowing when a method does *not* work. For example:

- when HyDE makes search worse;
- when GraphRAG's indexing cost is not worth it;
- when a reranker adds 400 milliseconds and gives no benefit.

You will also see the usual boxes of this site:

- **🔗 Deep dive** links to the exact section in another track;
- **Aha!** is a key idea;
- **Watch out!** is a trap;
- **Interview tip** is advice for interviews;
- **Try this yourself** is a one-hour experiment;
- **Mini-challenge** is a test for yourself;
- **War story** is a short incident.

Here is a mini-challenge to start:

> **Mini-challenge:** DocuMind's prototype used `top 40` and no reranker. The new pipeline finds the top 50 candidates but sends only 5 to the model. Why find 50 at all, if only 5 are used?

<details><summary>Answer</summary>

The first search (BM25 and vectors) is fast but rough. The reranker is accurate but slow.

- Finding 50 gives the reranker enough choices. The best passage is very likely among them (high recall).
- The reranker then picks the 5 that are really relevant (high precision).
- Sending all 50 to the model would cost about ten times more input tokens. It would also hide the best passage in the middle.
- Finding only 5 would give the reranker no chance to fix the mistakes of the first search.

Azure AI Search's semantic ranker reranks the top 50 by design.

</details>

## The cross-link map

Some topics live in other parts of this site. These tables tell you where to go.

This track has one main rule: **explain the RAG system once, here, and link to the basics and related topics where they already are.** A chapter may need something that another track teaches. Then it repeats it in one or two sentences and links to the exact section, like this:

> 🔗 **Deep dive:** How does Entra send a user's groups inside the token (sign-in proof)? What happens when a user is in too many groups to fit? See [Security Ch 3 · Group overage and token bloat](#sec-entra-authz/h-group-overage-and-token-bloat). [Chapter 10](#rag-memory-security) uses it to find the group IDs for the access filter.

Follow an arrow from the track that helps to the chapters that need it:

```mermaid
flowchart LR
  subgraph here["RAG and LLM Applications track"]
    c13["Chapters 1 to 3<br/>LLMs, strategy, context"]
    c47["Chapters 4 to 7<br/>ingestion, chunks, indexes, search"]
    c811["Chapters 8 to 11<br/>agents, tools, memory, production"]
  end
  pb["Azure AI Playbook<br/>the beginner's on-ramp"]
  sec["Security and Identity<br/>OWASP LLM, Entra, managed identity"]
  db["Databases in Depth<br/>Cosmos DB and PostgreSQL"]
  sd["System Design<br/>caching and resilience"]
  az["Azure Infrastructure<br/>private endpoints and DNS"]
  ag["Agentic SDLC<br/>agent security and MCP governance"]
  pb -.->|"basics first"| c13
  pb -.->|"first RAG build"| c47
  sec -.->|"threats and identity"| c811
  db -.->|"vector stores and history"| c47
  sd -.->|"cache and backoff theory"| c811
  az -.->|"private networking"| c811
  ag -.->|"tool and MCP governance"| c811
```

### Azure AI Playbook (beginner) vs this track (depth)

The Azure AI Playbook is for beginners. It follows one product, the AirPure support assistant, from the first API call to production, and it explains each idea gently. This track expects that you know those ideas, and it goes deeper.

If a term is new, read the middle column first. Come to the right column to learn how it works, what you give up and how it fails.

| Topic | Azure AI Playbook (beginner) | This track (depth) |
|---|---|---|
| **What an LLM is, tokens and the context window** | [How AI actually thinks · Tokens](#azure-how-ai-thinks/h-2-tokens-the-currency-of-ai); [The context window: the model's desk](#azure-how-ai-thinks/h-3-the-context-window-the-model-s-desk) | Attention (how the model links words) and why cost grows with context. The KV cache (saved work). Lost in the middle. Real and advertised context size. Why LLMs count wrongly. ([Ch 1](#rag-llm-internals)) |
| **Calling the model and streaming** | [Calling the model · Streaming](#azure-api-calls/h-part-5-streaming-so-users-see-words-immediately); [Errors, retries and timeouts](#azure-api-calls/h-part-10-errors-retries-and-timeouts) | Time to first token. Proxies that hold back SSE (streaming events). Heartbeats. Errors inside an HTTP 200 (success) stream. ([Ch 1](#rag-llm-internals), [Ch 11](#rag-multimodal-latency)) |
| **Prompting techniques** | [Prompt engineering · Context placement, length and caching](#azure-prompt-engineering/h-part-4-context-placement-length-and-caching) | Context as a budget: what goes in, in which order, and from which source. Strict schemas (output formats) and citations you can check. Reasoning effort. Cache breakpoints. ([Ch 3](#rag-context-engineering)) |
| **Token pricing** | [Tokens and cost engineering · One RAG chat turn](#azure-tokens-cost/h-example-2-one-rag-chat-turn); [Every lever that cuts the bill](#azure-tokens-cost/h-part-6-every-lever-that-cuts-the-bill) | DocuMind's £54,000 bill explained part by part, with latency as well as cost ([Ch 11](#rag-multimodal-latency), [cheat sheet](#rag-cheatsheet)) |
| **Choosing models and fine-tuning types** | [Choosing and customising models · Fine-tuning, every type](#azure-models/h-part-8-fine-tuning-every-type-explained); [When NOT to fine-tune](#azure-models/h-part-10-when-not-to-fine-tune) | RAG, long context and fine-tuning compared on cost, latency, freshness, citations and access control, for 50,000 documents ([Ch 2](#rag-vs-long-context)) |
| **A first RAG app on Azure AI Search** | [Giving AI your data · Chunking](#azure-rag-search/h-step-2-chunking-how-to-cut-the-cake); [Foundry IQ and agentic retrieval](#azure-rag-search/h-step-11-foundry-iq-and-agentic-retrieval) | Ingestion (loading documents) that understands layout. Structure-aware and parent-child chunking. Versions and effective dates at 40 million chunks. ([Ch 4](#rag-ingestion), [Ch 5](#rag-chunking)) |
| **Embeddings** | [Embeddings in depth · Dimensions](#azure-embeddings/h-3-dimensions-how-many-numbers-do-you-keep); [Changing models](#azure-embeddings/h-9-changing-models-re-embedding-without-downtime) | MRL truncation. Cosine, dot product and normalisation. Versions of vector spaces. Blue-green re-embedding (build the new index beside the old one, then switch). ([Ch 6](#rag-embeddings-indexes)) |
| **Vector stores** | [Semantic search · Vector stores on Azure](#azure-semantic-search/h-8-vector-stores-on-azure-which-home-for-your-vectors) | How HNSW, DiskANN and IVF indexes work. The maths of quantization and rescoring. Memory sizing. Choosing between AI Search, Cosmos DB and pgvector. ([Ch 6](#rag-embeddings-indexes)) |
| **Hybrid search and reranking** | [Semantic search · Hybrid search](#azure-semantic-search/h-3-hybrid-search); [Reranking](#azure-semantic-search/h-4-reranking-the-expert-second-opinion) | BM25 scoring. RRF maths with k = 60, and weights. Changing the query and HyDE. Cross-encoders compared with the semantic ranker. ([Ch 7](#rag-hybrid-rerank)) |
| **RAG pattern catalogue** | [RAG patterns · Agentic RAG](#azure-rag-patterns/h-part-5-rag-that-thinks-agentic-rag); [GraphRAG](#azure-rag-patterns/h-part-7-rag-that-sees-the-whole-forest-graphrag); [Long context, CAG and fine-tuning](#azure-rag-patterns/h-part-13-do-you-even-need-rag-long-context-cag-and-fine-tuning) | When each pattern is worth it. Latency, indexing cost and failures of agentic retrieval, CRAG, Self-RAG, GraphRAG and RAPTOR. ([Ch 8](#rag-agentic-graphrag)) |
| **Tools and agents** | [Building smart AI agents · Tools, the agent's hands](#azure-agents/h-part-1-tools-the-agent-s-hands); [Agent Framework](#azure-agents/h-part-5-build-the-airpure-agent-with-microsoft-agent-framework) | Tool loops on the Responses API. Limits on loops. What to do when parallel calls fail. Safe text-to-SQL. ([Ch 9](#rag-tool-calling)) |
| **MCP** | [Building smart AI agents · MCP](#azure-agents/h-part-10-mcp-sharing-tools-across-all-your-agents) | The stateless (no session) 2026-07-28 spec, `server/discover`, OAuth 2.1 authorisation, and APIM's support for tools only ([Ch 9](#rag-tool-calling)) |
| **Multimodal input** | [Beyond text · Content Understanding](#azure-beyond-text/h-content-understanding-the-newer-multimodal-middle-ground) | RAG over scanned forms and diagrams: describe them, embed them, or search page images ([Ch 4](#rag-ingestion), [Ch 11](#rag-multimodal-latency)) |
| **Responsible AI and safety** | [Production-ready · Responsible AI](#azure-production/h-5-responsible-ai-build-it-in-don-t-bolt-it-on); [Content Safety](#azure-production/h-guard-5-content-safety-for-harmful-content) | Where safety checks go in a RAG pipeline, and refusing when evidence is weak ([Ch 3](#rag-context-engineering), [Ch 8](#rag-agentic-graphrag)) |

> **Watch out!** Facts about models get old quickly. As of December 2026:
>
> - GPT-4o and GPT-4.1 are deprecated (being removed);
> - the o-series retired on 2026-11-19;
> - the current Azure OpenAI top models are the GPT-6.x and GPT-5.6 families.
>
> The Playbook was updated to match in December 2026. This track's [cheat sheet](#rag-cheatsheet/h-current-model-and-api-facts-as-of-december-2026) keeps the current model and API facts in one table. Check Microsoft Learn before you deploy.

The older [RAG fundamentals primer](#rag-fundamentals) (a short first guide) is still in "Start here" as a quick reminder. Use it for a fast read, not as a source of facts.

### Security and identity

| Topic | Where it lives | What this track adds |
|---|---|---|
| **Prompt injection (hidden commands in text), direct and indirect** | [Security Ch 8 · LLM01 Prompt Injection](#sec-owasp-llm/h-llm01-prompt-injection) | Treating found chunks as input you cannot trust. Marking them clearly (delimiting and spotlighting). Scanning documents with Prompt Shields in the pipeline. ([Ch 3](#rag-context-engineering), [Ch 9](#rag-tool-calling)) |
| **Vector and embedding weaknesses** | [Security Ch 8 · LLM08 Vector and Embedding Weaknesses](#sec-owasp-llm/h-llm08-vector-and-embedding-weaknesses) | How data leaks between tenants in an index, and how a filter inside the query stops it ([Ch 10](#rag-memory-security)) |
| **Tenant-filtered retrieval** | [Security Ch 8 · Tenant-filtered retrieval in Azure AI Search](#sec-owasp-llm/h-tenant-filtered-retrieval-in-azure-ai-search) | The full access filtering design: classic `search.in` filters or built-in ACLs with `x-ms-query-source-authorization`, freshness, and copying access data to chunks ([Ch 10](#rag-memory-security)) |
| **APIM as the AI gateway** | [Security Ch 8 · APIM as the AI gateway](#sec-owasp-llm/h-apim-as-the-ai-gateway) | Sharing load, circuit breakers (stop calling a failing service) on 429, PTU spillover and the semantic cache ([Ch 11](#rag-multimodal-latency)) |
| **Managed identity to Search, OpenAI and Cosmos DB** | [Security Ch 4 · DefaultAzureCredential vs ManagedIdentityCredential](#sec-managed-identity/h-defaultazurecredential-vs-managedidentitycredential) | Every code sample in this track uses it, with no keys |
| **Groups, roles and token claims** (facts inside the token) | [Security Ch 3 · Scopes, app roles and groups](#sec-entra-authz/h-scopes-app-roles-and-groups-three-different-questions); [Group overage and token bloat](#sec-entra-authz/h-group-overage-and-token-bloat) | Finding a user's groups for access filters at query time ([Ch 10](#rag-memory-security)) |

### Agents and MCP governance

| Topic | Where it lives | What this track adds |
|---|---|---|
| **Agent threat model and the lethal trifecta** (three things that are dangerous together) | [Agentic SDLC Ch 11 · The lethal trifecta](#agentic-security/h-the-lethal-trifecta) | The same risk in a RAG agent that customers use: private data, content you cannot trust, and a way to send data out ([Ch 9](#rag-tool-calling)) |
| **MCP-specific risks** | [Agentic SDLC Ch 11 · MCP-specific risks](#agentic-security/h-mcp-specific-risks) | Treating tool descriptions as text you cannot trust, lists of allowed items, tokens checked for the right audience ([Ch 9](#rag-tool-calling)) |
| **Foundry IQ as a knowledge tool** | [Agentic SDLC Ch 4 · Grounding on internal docs: Foundry IQ through MCP](#agentic-context/h-grounding-on-internal-docs-foundry-iq-through-mcp) | Knowledge bases, knowledge sources and the `knowledge_base_retrieve` tool inside a production RAG flow ([Ch 8](#rag-agentic-graphrag)) |

### Databases, caching, infrastructure and decisions

| Topic | Where it lives | What this track adds |
|---|---|---|
| **Cosmos DB modelling for chat history** | [Databases · Embedding vs referencing](#db-cosmos-modeling/h-embedding-vs-referencing) | The data shape for chats and memory, and when one turn should be its own item ([Ch 10](#rag-memory-security)) |
| **Cosmos DB partitioning** (splitting data into groups) | [Databases · Hierarchical partition keys](#db-cosmos-partitioning/h-hierarchical-partition-keys); [429s are a signal, not a failure](#db-cosmos-partitioning/h-429s-are-a-signal-not-a-failure) | Tenant and chat keys for memory, and Cosmos DB vector indexes as a store option ([Ch 6](#rag-embeddings-indexes), [Ch 10](#rag-memory-security)) |
| **PostgreSQL indexes and pooling** (reusing connections) | [Databases · Index types](#db-postgres-scale/h-index-types-the-right-tool-for-the-question); [Why connections must be pooled](#db-postgres-scale/h-why-connections-must-be-pooled-on-the-server) | pgvector HNSW and IVFFlat, pg_diskann, iterative scans (searching again until enough match) for filtered vector queries ([Ch 6](#rag-embeddings-indexes)) |
| **Caching theory** | [System Design · Cache stampede](#sd-caching/h-6-failure-mode-1-the-cache-stampede-thundering-herd); [Azure Managed Redis](#sd-caching/h-azure-managed-redis) | Semantic caching: how similar is similar enough, separate space per tenant, what must never be cached ([Ch 11](#rag-multimodal-latency)) |
| **Rate limiting and backoff** | [System Design · Retries done right](#sd-resilience/h-retries-done-right-backoff-jitter-and-budgets); [Load shedding and admission control](#sd-resilience/h-load-shedding-and-admission-control) | 429s from Azure OpenAI, `Retry-After` (how long to wait), limits based on tokens, and priority lanes ([Ch 11](#rag-multimodal-latency)) |
| **Private endpoints** (private network addresses) **for AI services** | [Azure Infrastructure · The privatelink CNAME chain](#az-private-endpoints-dns/h-the-privatelink-cname-chain); [Disabling public network access](#az-private-endpoints-dns/h-disabling-public-network-access-the-right-way-round) | Which RAG parts need private endpoints, and the indexer's shared private link ([Ch 10](#rag-memory-security), [Ch 11](#rag-multimodal-latency)) |
| **Recording the big decisions** | [Enterprise Architecture · ADR (MADR style)](#ea-templates/h-2-adr-madr-style) | DocuMind's filled-in ADR (architecture decision record) for "RAG, not fine-tuning" ([Ch 2](#rag-vs-long-context)) |

### Tracks still to come

Four related tracks continue where this one stops:

- [LLMOps and AI Evaluation](#llmops-story): scoring offline, using an LLM as a judge, quality gates in CI (the automatic build), and monitoring live traffic.
- [Observability and SRE](#sre-story): tracing and SLOs (service level targets) for AI requests.
- [Data Engineering](#de-story): the pipelines that deliver documents before ingestion.
- The [Azure Services Field Guide](#azs-story).

## Master table of contents

This lists every page in the track with one line about it.

| # | Page | One line |
|---|---|---|
| — | [The DocuMind AI story and cross-link map](#rag-story) | The premise (starting idea), cast, failure list, platform and every link out of this track (you are here) |
| — | [RAG and LLM architecture cheat sheet](#rag-cheatsheet) | Token rules, decision tables, a worked RRF example, patterns, checklists, current facts and rules of thumb |
| — | [RAG fundamentals primer](#rag-fundamentals) | The older short guide, kept as a reminder |
| 1 | [How LLMs actually work](#rag-llm-internals) | Tokens, attention, context windows, sampling, KV cache, streaming, and the failures every application engineer must know |
| 2 | [RAG vs long context vs fine-tuning](#rag-vs-long-context) | How an architect decides, used on Sunita's question |
| 3 | [Production prompt and context engineering](#rag-context-engineering) | Context budgets, grounding, citations that code checks, structured outputs, reasoning effort, caching |
| 4 | [Data ingestion and layout-aware parsing](#rag-ingestion) | Tables, columns, scans and figures with Document Intelligence and Content Understanding |
| 5 | [Chunking strategies and metadata enrichment](#rag-chunking) | Structure-aware, parent-child, contextual and late chunking. Versions and effective dates. |
| 6 | [Embeddings and vector index internals](#rag-embeddings-indexes) | Embedding models, MRL, HNSW, DiskANN, quantization, sizing and choosing a store |
| 7 | [Hybrid search, query transformation and reranking](#rag-hybrid-rerank) | BM25, RRF, HyDE and query rewrites, the semantic ranker and cross-encoders |
| 8 | [Agentic RAG, corrective RAG, Self-RAG and GraphRAG](#rag-agentic-graphrag) | Searches in several steps, pipelines that check themselves, questions about all documents, and their costs |
| 9 | [Tool calling, MCP and structured workflows](#rag-tool-calling) | Tool loops, limits, safe text-to-SQL, MCP and its authorisation |
| 10 | [Conversational memory, multi-tenancy and security-trimmed RAG](#rag-memory-security) | Memory patterns, tenancy models, access filters inside the query, GDPR deletion |
| 11 | [Multimodal RAG, latency engineering and production resilience](#rag-multimodal-latency) | Forms and diagrams, the p95 time budget, floods of 429s, caching, routing and the bill |
| I | [Interview bank · Tier 1](#rag-interview-tier1) | Q1–Q16: tokens, embeddings, chunking, prompts and basic RAG |
| II | [Interview bank · Tier 2](#rag-interview-tier2) | Q17–Q38: hybrid search, reranking, HyDE, parent-child chunking, tools and memory |
| III | [Interview bank · Tier 3](#rag-interview-tier3) | Q39–Q56: GraphRAG, security with many tenants, lost in the middle, latency and system design |

The whole track on one page:

```mermaid
mindmap
  root((RAG and LLM Applications))
    LLM foundations
      Tokens and attention
      Context windows
      RAG vs long context vs fine-tuning
      Context engineering
    Ingestion and indexing
      Layout-aware parsing
      Chunking and metadata
      Embeddings and MRL
      HNSW DiskANN and quantization
    Retrieval
      BM25 and hybrid search
      RRF and reranking
      Query transformation
      Agentic RAG and GraphRAG
    Production
      Tool calling and MCP
      Memory and tenancy
      Security trimming
      Latency cost and resilience
```

## Choose your reading path

You don't have to read everything in order. Pick the row that sounds like you.

Start from what you need this month:

```mermaid
flowchart TB
  q{"What do you need first?"}
  p1["Application engineer<br/>1, 3, 5, 7, cheat sheet,<br/>then 9 and 10"]
  p2["Architect<br/>story, 2, 6, 8, 10, 11,<br/>then cheat sheet"]
  p3["Search engineer<br/>4, 5, 6, 7,<br/>then 8"]
  p4["Interview soon<br/>cheat sheet, then<br/>the three banks"]
  q -->|"I build the app"| p1
  q -->|"I design the platform"| p2
  q -->|"I own retrieval quality"| p3
  q -->|"I have an interview"| p4
```

| You are | Read in this order | Why |
|---|---|---|
| **An application engineer** | This page → [1](#rag-llm-internals) → [3](#rag-context-engineering) → [5](#rag-chunking) → [7](#rag-hybrid-rerank) → [cheat sheet](#rag-cheatsheet) → [9](#rag-tool-calling) → [10](#rag-memory-security) | You write the control code, prompts and tools. Start with what the model does with your context. |
| **An architect** | This page → [2](#rag-vs-long-context) → [6](#rag-embeddings-indexes) → [8](#rag-agentic-graphrag) → [10](#rag-memory-security) → [11](#rag-multimodal-latency) → [cheat sheet](#rag-cheatsheet) → [Tier 3](#rag-interview-tier3) | Strategy, store, tenancy and cost are expensive to change later. Read the decision tables first. |
| **A search or IR engineer** (IR means information retrieval) | [4](#rag-ingestion) → [5](#rag-chunking) → [6](#rag-embeddings-indexes) → [7](#rag-hybrid-rerank) → [8](#rag-agentic-graphrag) | You own recall and precision (finding all, and only, the right text), from parsing to reranking. |
| **Preparing for an interview** | [Cheat sheet](#rag-cheatsheet) → [Tier 1](#rag-interview-tier1) → [Tier 2](#rag-interview-tier2) → [Tier 3](#rag-interview-tier3). Open a chapter when an answer feels weak. | Interviewers test the pairs that people mix up: RAG or fine-tuning, BM25 or vectors, bi-encoder or cross-encoder, filter before or after retrieval. |

**A ten-day interview plan** (about an hour a day):

| Day | Read | Practise out loud |
|---|---|---|
| 1 | This page and the token rules and decision tables in the cheat sheet | Choose RAG, long context or fine-tuning for five cases, each in under a minute |
| 2 | Chapter 1 | Explain lost in the middle, temperature and why an LLM counts invoice lines wrongly |
| 3 | Chapters 2 and 3 | Defend "RAG, not fine-tuning" to a CEO. Design a citation check. |
| 4 | Chapters 4 and 5 | Chunk a contract so a clause stays with its exception. Explain parent-child chunking. |
| 5 | Tier 1 bank | Every answer in under two minutes |
| 6 | Chapters 6 and 7 | Work out the index size for 40 million chunks. Calculate an RRF score by hand. |
| 7 | Chapters 8 and 9 | Say when GraphRAG is worth its indexing cost. Design a safe text-to-SQL tool. |
| 8 | Tier 2 bank | Three minutes per answer. Say the trade-offs (what you gain and lose) first. |
| 9 | Chapters 10 and 11 | Explain why filtering after retrieval leaks data. Cut a p95 from 15 seconds to under 4. |
| 10 | Tier 3 bank | One full case: design DocuMind's platform for 120 tenants, as if you present it to Vikram |

> **Try this yourself:** Do this before you read Chapter 1. Write down DocuMind's 20 most common questions, and the passage that answers each one. That is a golden set. Run the prototype's pipeline on it. Count how often the right passage is in the top 5 (recall@5). Every later chapter changes that number. Keep the spreadsheet.

## Vocabulary

| Term | Plain meaning | Taught in |
|---|---|---|
| **Token** | The unit a model reads and writes: a word, part of a word or a punctuation mark. About four characters of English. | [Ch 1](#rag-llm-internals) |
| **Context window** | The total tokens a model can handle in one request. Input, output and reasoning share it. | [Ch 1](#rag-llm-internals) |
| **Lost in the middle** | Models use the start and end of a long context better than the middle (Liu et al., 2023) | [Ch 1](#rag-llm-internals), [Ch 3](#rag-context-engineering) |
| **RAG** | Retrieval-augmented generation: first find useful passages, then ask the model to answer from them | [Ch 2](#rag-vs-long-context) |
| **Context engineering** | Deciding what goes into the prompt, in what order and from what source, within a token limit | [Ch 3](#rag-context-engineering) |
| **Parent-child chunking** | Search small, exact child chunks. Send their larger parent section to the model. | [Ch 5](#rag-chunking) |
| **Embedding** | A list of numbers that places text in a space where similar meanings are close together | [Ch 6](#rag-embeddings-indexes) |
| **MRL** | Matryoshka representation learning: the first N numbers of the embedding still work alone, so you can cut off the rest | [Ch 6](#rag-embeddings-indexes) |
| **HNSW** | Hierarchical navigable small world: a graph index in layers for ANN (fast, near-match) search, kept in memory | [Ch 6](#rag-embeddings-indexes) |
| **DiskANN** | A graph index that keeps most of its data on SSD (disk), for very large sets of vectors | [Ch 6](#rag-embeddings-indexes) |
| **Quantization** | Storing vectors with fewer bits (int8 or 1 bit per dimension) to save memory, usually with rescoring | [Ch 6](#rag-embeddings-indexes) |
| **BM25** | The classic keyword ranking formula: rare words that appear often in a short passage score high | [Ch 7](#rag-hybrid-rerank) |
| **RRF** | Reciprocal rank fusion: each list adds 1 / (k + rank) for each document, with k = 60 | [Ch 7](#rag-hybrid-rerank) |
| **Reranker** | A slower, more accurate model that puts a short list of results in a better order | [Ch 7](#rag-hybrid-rerank) |
| **Semantic ranker** | The reranker built into Azure AI Search: it reorders the top 50 and scores them from 0 to 4 | [Ch 7](#rag-hybrid-rerank) |
| **HyDE** | Hypothetical document embeddings: write a draft answer and search with that instead of the question | [Ch 7](#rag-hybrid-rerank) |
| **Recall@k** | The share of questions whose right passage is in the top k results | Every chapter |
| **MRR** | Mean reciprocal rank: the average of 1 / (position of the first right passage) | Every chapter |
| **Agentic retrieval** | An LLM plans several smaller searches, runs them and joins the results. In Azure, this is Foundry IQ knowledge bases. | [Ch 8](#rag-agentic-graphrag) |
| **CRAG** | Corrective RAG: score the search results. If they are weak, correct course (rewrite, search elsewhere or refuse). | [Ch 8](#rag-agentic-graphrag) |
| **GraphRAG** | Builds a graph of things and their links, plus group summaries, to answer questions about all documents | [Ch 8](#rag-agentic-graphrag) |
| **Tool calling** | The model asks your code to run a named function with JSON inputs. Your code runs it and returns the result. | [Ch 9](#rag-tool-calling) |
| **MCP** | Model Context Protocol: an open standard that offers tools to AI applications. Spec `2026-07-28` is stateless. | [Ch 9](#rag-tool-calling) |
| **Security trimming** | Keeping only the results that the user may read, inside the search query | [Ch 10](#rag-memory-security) |
| **Semantic cache** | A cache based on meaning: a new question that is close to an old one gets the old answer | [Ch 11](#rag-multimodal-latency) |
| **TTFT** | Time to first token: how long the user waits before the answer starts | [Ch 1](#rag-llm-internals), [Ch 11](#rag-multimodal-latency) |
| **PTU** | Provisioned throughput units: reserved model capacity. When it is full, extra traffic goes to pay-as-you-go. | [Ch 11](#rag-multimodal-latency) |
| **Golden set** | A small list of questions with their correct passages and answers, checked by hand | Every chapter |

## A promise before you begin

Many guides say that RAG "grounds the model" and stop there. This track shows you where grounding fails:

- a chunk that never reached the prompt;
- the right chunk in the wrong position;
- a citation that the model invented;
- a document that the user should not have seen.

DocuMind does not get everything right either. Some fixes make things worse before they make them better. Some expensive ideas lose against cheap ones. This is real AI engineering: measure, change one thing, and measure again.

The goal is not to memorise HNSW settings. The goal is to look at any LLM application and ask these questions for each arrow:

- What reaches the model?
- How do we know it is the right thing?
- Who is allowed to see it?
- What happens when it is wrong?

Go back to week 1: an invoice with a wrong total, a clause cut off at the end of a prompt, and three lines on a whiteboard. Let's start with what the model really does with the tokens you send it.

**Next:** [Chapter 1 · How LLMs actually work](#rag-llm-internals)

## Check your knowledge

**1. Which three kinds of product work does DocuMind's platform include for answering questions?**

<details><summary>Show answer</summary>

Knowledge search, contract analysis and a support bot. It also has tenant admin for uploads, permissions and audit logs.

</details>

**2. What are the five steps of each chapter?**

<details><summary>Show answer</summary>

The production failure, how it works, its limits, a decision matrix, and the code on Azure.

</details>

**3. What should you ask about each arrow in an LLM application?**

<details><summary>Show answer</summary>

What reaches the model, how you know it is right, who may see it and what happens when it is wrong.

</details>

## Summary

- The track teaches how to build LLM applications that survive real use.
- One story, DocuMind AI, links every chapter.
- Each chapter starts with a failure and ends with code.
- Measure, change one thing and measure again.

## Next steps

- [Chapter 1 · How LLMs actually work: what every application engineer must know](#rag-llm-internals)
- [RAG fundamentals](#rag-fundamentals)
- [RAG and LLM architecture cheat sheet](#rag-cheatsheet)

## Sources

- Liu, N. F., Lin, K., Hewitt, J., Paranjape, A., Bevilacqua, M., Petroni, F. and Liang, P., "Lost in the Middle: How Language Models Use Long Contexts", arXiv 2307.03172, 2023 (arxiv.org/abs/2307.03172).
- Cormack, G. V., Clarke, C. L. A. and Büttcher, S., "Reciprocal Rank Fusion outperforms Condorcet and individual Rank Learning Methods", SIGIR 2009 (cormack.uwaterloo.ca/cormacksigir09-rrf.pdf).
- Gao, L., Ma, X., Lin, J. and Callan, J., "Precise Zero-Shot Dense Retrieval without Relevance Labels" (HyDE), arXiv 2212.10496, 2022.
- Asai, A., Wu, Z., Wang, Y., Sil, A. and Hajishirzi, H., "Self-RAG: Learning to Retrieve, Generate, and Critique through Self-Reflection", arXiv 2310.11511, 2023.
- Yan, S.-Q., Gu, J.-C., Zhu, Y. and Ling, Z.-H., "Corrective Retrieval Augmented Generation", arXiv 2401.15884, 2024.
- Edge, D., Trinh, H., Cheng, N., Bradley, J., Chao, A. and others, "From Local to Global: A Graph RAG Approach to Query-Focused Summarization", arXiv 2404.16130, 2024.
- Kusupati, A., Bhatt, G., Rege, A., Wallingford, M., Sinha, A. and others, "Matryoshka Representation Learning", arXiv 2205.13147, 2022.
- Microsoft Learn: Foundry models sold directly by Azure, and the model retirement schedule (learn.microsoft.com/azure/foundry/foundry-models/concepts/models-sold-directly-by-azure; learn.microsoft.com/azure/foundry/openai/concepts/model-retirement-schedule).
- Microsoft Learn: Azure OpenAI v1 API lifecycle and the Responses API (learn.microsoft.com/azure/foundry/openai/api-version-lifecycle; learn.microsoft.com/azure/foundry/openai/how-to/responses).
- Microsoft Learn: hybrid search ranking with RRF, semantic ranking, and agentic retrieval in Azure AI Search (learn.microsoft.com/azure/search/hybrid-search-ranking; learn.microsoft.com/azure/search/semantic-search-overview; learn.microsoft.com/azure/search/agentic-retrieval-overview).
- Microsoft Learn: document-level access control in Azure AI Search (learn.microsoft.com/azure/search/search-document-level-access-overview).
- Microsoft Learn: Document Intelligence layout model and Content Understanding overview (learn.microsoft.com/azure/ai-services/document-intelligence/prebuilt/layout; learn.microsoft.com/azure/ai-services/content-understanding/overview).
- Model Context Protocol specification, revision 2026-07-28, and its changelog (modelcontextprotocol.io/specification/2026-07-28/changelog).
- OWASP Top 10 for LLM Applications 2025 (genai.owasp.org/llm-top-10).
