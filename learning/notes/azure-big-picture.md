---
title: The big picture
track: Azure AI Playbook
date: 2026-12-01
summary: Why building AI on Microsoft Azure is a developer superpower right now, the map of everything this playbook covers, the one product we grow from chapter to chapter, and the 15 golden rules that keep AI honest in production.
---

## In short

You already know how to build a backend service. This playbook shows you how to give that service a **brain**: one that reads, writes, searches your company's knowledge, looks at photos, listens to calls and takes careful actions. All of it runs on Microsoft Azure, with the security, identity and governance your company already trusts. We build **one real product** together, chapter by chapter, from a single prompt to a production system.

> **Related tracks:** [RAG and LLM Applications: The DocuMind AI story and cross-link map](#rag-story); [LLMOps and AI Evaluation: The FinPulse AI story and cross-link map](#llmops-story); [Azure Services Field Guide: Ch 8 · AI and data analytics services](#azs-ai-data).

## The hook: a Monday morning in 2026

Picture this. It's Monday, 9:02 a.m. The support inbox of a small online store has 1,400 unread tickets from the weekend. A customer called Priya has written, for the second time, that her new air purifier rattles like a box of spanners. A support agent called Sameer opens her ticket, reads it, scrolls to find the order number, checks the warranty policy in a 40-page PDF, opens the order system, works out whether a replacement is allowed, and types a polite reply. **Eleven minutes.** Then the next ticket. And the next.

Now picture the same Monday with a small, well-built AI system sitting beside Sameer:

- The ticket arrives. Within three seconds, a form is filled: summary, product, order number, issue type, priority, the customer's mood, and a draft reply.
- Every value in the form is **proven**: the order number is highlighted in Priya's own words.
- The draft reply quotes the **exact warranty clause** from the PDF, with a link to it.
- The system has already looked up the order and found it's inside the 30-day window. It proposes: "Open a replacement request?" Sameer clicks **Approve**.
- A photo Priya attached is checked: yes, the fan housing is cracked.

Sameer handles the ticket in **ninety seconds**, and spends the saved time on the customers who really need a human.

Here's Sameer's morning both ways, step by step (the score is how each step feels, from 1 for painful to 5 for easy):

```mermaid
journey
  title Sameer handles Priya's ticket
  section Without the copilot, eleven minutes
    Read the ticket: 3: Sameer
    Find the order number: 2: Sameer
    Search the warranty PDF: 1: Sameer
    Check the order system: 2: Sameer
    Type a reply: 2: Sameer
  section With the copilot, ninety seconds
    Read the filled form: 4: Sameer
    See the highlighted quotes: 5: Sameer
    Check the warranty clause: 4: Sameer
    Click Approve: 5: Sameer
```

> **Aha!** Nothing in that story is science fiction, and none of it needs a PhD in machine learning. It's a normal backend service, plus a handful of Azure services, plus **disciplined engineering**. That discipline is what this playbook is really about.

## Why AI on Azure is a superpower right now

Here's the curiosity gap: if anyone can call a model API with ten lines of code, why do so many AI projects never make it past the demo?

Because the demo is the easy 10%. The hard 90% is everything a real company asks the moment you say "let's go live":

| The question your company will ask | What Azure gives you |
|---|---|
| "Where does our data go?" | Models run inside **your** Azure subscription and region, under Microsoft's enterprise data commitments. Your prompts aren't used to train the shared models. |
| "Who can call it?" | **Microsoft Entra ID**: the same identity, roles and managed identities you use for everything else. No API keys in config files. |
| "Can it reach the internet?" | **Private endpoints** and virtual networks: the model, search index and storage can be reachable only from your network. |
| "What stops it saying something harmful?" | **Azure AI Content Safety**: harm filters, Prompt Shields against jailbreaks, groundedness checks. |
| "Can it use our documents?" | **Azure AI Search** (and its agentic layer, **Foundry IQ**): enterprise search with vectors, keywords, security filters and citations. |
| "Can it actually *do* things?" | **Microsoft Agent Framework**, **Foundry Agent Service** and **Copilot Studio**: agents with tools, workflows and human approval. |
| "What will it cost? Is it working?" | Token metering, **Azure Monitor**, **Application Insights**, tracing and evaluations built into **Microsoft Foundry**. |

> **Aha!** On Azure, the AI is the new part, but everything around it (identity, networking, monitoring, billing, compliance) is the part your company already knows how to approve. That is why Azure AI projects tend to get **past the security review**, which is where many AI projects die.

### The three superpowers you'll walk away with

1. **Grounding.** Your AI answers from *your* knowledge, with citations, and says "I don't know" when the answer isn't there. (Chapter 3.)
2. **Action.** Your AI calls your APIs (looking up orders, opening requests, booking visits), with a human approving anything that matters. (Chapter 4.)
3. **Trust.** Your AI is measured, filtered, monitored and cost-controlled, so you can sleep at night. (Chapter 6.)

## A quick note on names (they change a lot!)

Microsoft has renamed its AI products several times. If you read an older blog post, you'll meet the old names, so here's your decoder ring:

| You may read… | Today it's called… |
|---|---|
| Azure AI Studio → Azure AI Foundry | **Microsoft Foundry** (the rename was announced at Ignite, November 2025) |
| Azure OpenAI Service | **Azure OpenAI in Foundry Models** (still often just "Azure OpenAI") |
| Azure AI Services / Cognitive Services | **Foundry Tools** (Vision, Speech, Language, Document Intelligence, Content Understanding and more) |
| Azure AI Agent Service | **Foundry Agent Service** |
| Semantic Kernel + AutoGen | **Microsoft Agent Framework** (version 1.0 reached general availability in April 2026; Semantic Kernel v1 is still supported, and AutoGen is in maintenance mode) |
| Agentic retrieval / knowledge bases in Azure AI Search | **Foundry IQ** (core features generally available; some still in preview) |
| Azure OpenAI "On Your Data" (`data_sources` on the chat call) | **Retired on 14 October 2026.** Use a Foundry IQ knowledge base on Azure AI Search, or your own retrieval code ([Ch 3](#azure-rag-search)) |
| Azure OpenAI Assistants API (assistants, threads, runs) | **Retired.** Use the Responses API or Foundry Agent Service ([Calling the model](#azure-api-calls)) |
| Azure AI Inference SDK (`azure-ai-inference`) | **Deprecated.** Use the OpenAI SDK on the `/openai/v1/` endpoint |
| OpenAI o-series reasoning models (o1, o3, o4-mini…) | **Retired on 19 November 2026.** Reasoning is built into GPT-5.x and GPT-6.x; Microsoft names `gpt-5.6-sol` or `gpt-5.6-terra` as replacements ([Choosing models](#azure-models)) |
| GPT-4o and GPT-4.1 | **Deprecated**, retiring between January and April 2027. Current flagships are GPT-6.x and GPT-5.6 |

> **Watch out!** Product names, SDK package names and "preview vs generally available" status change often. Every page in this playbook was checked in December 2026, but before you build, **check the current Microsoft Learn page** for the service. The ideas will last longer than the names.

## The product we'll build together: AirPure Support Copilot

Every chapter of this playbook builds the **same product**, so each new idea lands on something you already understand.

**The company:** AirPure, a made-up online store. Its best seller is the **AirPure 300** air purifier.

**The problem:** support agents spend most of their day reading, searching and copying, not helping.

**The first ticket we'll ever process** (and we'll reuse it everywhere):

```text
Hi, I ordered the AirPure 300 air purifier (order #A-55821) on March 3rd.
It arrived yesterday but the fan makes a loud rattling noise. This is the
second time this happens!! I want a replacement, not a refund.
- Priya
```

**The form we want back:**

| Field | Expected value |
|---|---|
| Summary | AirPure 300 arrived with a rattling fan; customer wants a replacement |
| Product | AirPure 300 |
| Order number | A-55821 |
| Issue type | Damaged / defective (a dropdown) |
| Priority | High (repeat problem) |
| Mood | Frustrated |
| Suggested reply | A short, polite reply offering a replacement |

### How the product grows

| Release | Chapter | What AirPure Support Copilot learns to do |
|---|---|---|
| **v1 · Ticket reader** | [Ch 1](#azure-how-ai-thinks), [Ch 2](#azure-workbench) | Read one ticket and fill the form in strict JSON, with a quote proving every value |
| **v2 · Knows the manuals** | [Ch 3](#azure-rag-search) | Answer from product manuals, warranty and returns policies, with citations, through Azure AI Search |
| **v3 · Takes action** | [Ch 4](#azure-agents) | Look up the order, check the return window, and propose a replacement, which a human approves |
| **v4 · Sees and hears** | [Ch 5](#azure-beyond-text) | Check photos of damaged units, turn phone calls into tickets, read scanned invoices |
| **v5 · Production grade** | [Ch 6](#azure-production) | Content Safety, private networking, evaluations, monitoring and a cost budget |
| **v6 · Your turn** | [Final boss](#azure-capstone) | You build your own version end to end, with a cheat sheet |

> **Try this yourself:** before reading on, replace "support ticket" with something from *your* job: an invoice, a contract, a site inspection report, an email. Replace "form" with what you'd want out of it. Keep that idea in your head. Every pattern in this playbook applies to it.

## The people in our story

Three people appear across the whole playbook, and each always plays the same part:

| Name | Role |
|---|---|
| **Priya** | An AirPure customer. Her rattling AirPure 300 (order **A-55821**) is the ticket we use everywhere. |
| **Sameer** | A support agent. He reviews the copilot's drafts and clicks **Approve**. |
| **Nandini** | The support lead. She owns the backlog of old tickets and the support dashboards. |

## The map of the journey

The playbook has **16 pages in five stages**. Six of them are the main **chapters** (Ch 1 to Ch 6): read those in order, and you'll have built a working product. The other eight are **deep dives**: each one takes a single topic (calling the model, prompts, tokens, models, embeddings, search, RAG) and walks through **every option** you can choose, with comparison tables and a "how to choose" rule. Read a deep dive when you reach that topic in a chapter, or when your project needs it.

> **Aha!** Think of the chapters as the motorway and the deep dives as the exits. You can drive straight to the capstone on the motorway. But when your project needs to know "Chat Completions or Responses API?", "HNSW or exhaustive search?", "GraphRAG or agentic retrieval?", you take the exit, get the full map of that town, and rejoin the motorway.

```mermaid
flowchart TB
  subgraph S0["Start here"]
    A["The big picture<br/>Why Azure, the product, the rules"]
    PT["AI project types<br/>17 kinds of project and their architectures"]
  end
  subgraph S1["1 · Foundations"]
    B["Ch 1 · How AI actually thinks<br/>LLMs, tokens, prompts, embeddings"]
    C["Ch 2 · Your Azure AI workbench<br/>Foundry, a deployed model, your first call"]
  end
  subgraph S2["2 · Talking to models · deep dives"]
    API["Calling the model<br/>requests, payloads, responses"]
    PE["Prompt engineering<br/>and optimization"]
    TC["Tokens and<br/>cost engineering"]
    MD["Choosing and<br/>customising models"]
  end
  subgraph S3["3 · Your data"]
    D["Ch 3 · Giving AI your data<br/>RAG with Azure AI Search"]
    EM["Embeddings in depth"]
    SS["Semantic search<br/>and vector stores"]
    RP["RAG patterns<br/>every type"]
  end
  subgraph S4["4 · Agents and beyond text"]
    E["Ch 4 · Smart agents and workflows<br/>Tools, Agent Framework, Copilot Studio"]
    F["Ch 5 · Beyond text<br/>Vision, speech, documents, custom models"]
  end
  subgraph S5["5 · Ship"]
    G["Ch 6 · Production-ready<br/>Safety, security, evals, cost, scale"]
    H["Final boss challenge<br/>Capstone project and cheat sheet"]
  end
  S0 --> S1 --> S2 --> S3 --> S4 --> S5
```

| Stage | Page | The question it answers | What it unlocks |
|---|---|---|---|
| **Start here** | [The big picture](#azure-big-picture) | Why bother, and what are we building? | A clear goal and the rules of the road |
| | [AI project types](#azure-project-types) | What *kind* of AI project is mine? | The right architecture, options and success measures from day one |
| **1 · Foundations** | [Ch 1 · How AI thinks](#azure-how-ai-thinks) | What is actually happening inside the model? | You can reason about cost, accuracy and hallucinations |
| | [Ch 2 · Workbench](#azure-workbench) | How do I set up Azure and make a safe first call? | A Foundry project, a deployed model, keyless authentication |
| **2 · Talking to models** | [Calling the model](#azure-api-calls) | What exactly do I send, and what comes back? | Every payload field, the response anatomy, streaming, batch and errors |
| | [Prompt engineering](#azure-prompt-engineering) | How do I write prompts that measurably work? | Every technique, and a loop for optimising prompts with evidence |
| | [Tokens and cost](#azure-tokens-cost) | What will this cost, and how do I cut it? | Worked cost estimates and every lever that lowers the bill |
| | [Choosing and customising models](#azure-models) | Which model, which deployment, and when to fine-tune? | A model choice you can defend, and the fine-tuning options |
| **3 · Your data** | [Ch 3 · RAG](#azure-rag-search) | How does the AI learn *my* company's facts? | Grounded answers with citations, and honest "not found" |
| | [Embeddings in depth](#azure-embeddings) | Which embedding model, dimensions and similarity? | Embeddings that are accurate, compact and cheap |
| | [Semantic search and vector stores](#azure-semantic-search) | Keyword, vector, hybrid or reranked? Which store? | The right search mode and the right Azure database for vectors |
| | [RAG patterns](#azure-rag-patterns) | Which kind of RAG does my project need? | Naive, advanced, agentic, GraphRAG, multimodal, conversational and SQL RAG |
| **4 · Agents and beyond text** | [Ch 4 · Agents](#azure-agents) | How does the AI *do* things, safely? | Tools, multi-step workflows, human approval |
| | [Ch 5 · Beyond text](#azure-beyond-text) | What about photos, audio and scanned paper? | Multimodal input and specialised models |
| **5 · Ship** | [Ch 6 · Production](#azure-production) | How do I go live without waking up to a disaster? | Guardrails, measurement, monitoring, cost control |
| | [Final boss](#azure-capstone) | Can I do it all myself? | A portfolio-ready project and a one-page reference |

## The Azure AI service map

Here's every Azure service you'll meet, on one page. Don't memorise it. Come back to it whenever a chapter mentions a name you've forgotten.

> **Aha!** Think of a restaurant. **Microsoft Foundry** is the kitchen where everything is organised. **Foundry Models** (including Azure OpenAI) are the chefs. **Azure AI Search** is the pantry, labelled so you can find any ingredient in a second. **Agent Framework** is the head chef calling the orders. **Content Safety** is the food-safety inspector. **Azure Monitor** is the manager watching the tables.

| Service | What it is, in one line | The analogy | Where we use it |
|---|---|---|---|
| **Microsoft Foundry** | The unified platform and portal for building AI apps and agents: projects, models, agents, evaluations, tracing and governance in one place | The kitchen | Ch 2 onwards |
| **Azure OpenAI in Foundry Models** | OpenAI's chat, reasoning, embedding and image models, hosted in your Azure subscription | The star chef | Every chapter |
| **Foundry Models catalogue** | Many other models (from Microsoft, Meta, Mistral, DeepSeek and more), deployable from the same place | A team of guest chefs | Ch 2, Ch 6 (choosing cheaper models) |
| **Azure AI Search / Foundry IQ** | Enterprise search: keyword, vector and hybrid search, semantic ranking, security filters, plus agentic retrieval over knowledge bases | The labelled pantry | Ch 3 |
| **Microsoft Agent Framework** | Open-source SDK for Python and .NET to build agents and multi-step workflows; the successor to Semantic Kernel and AutoGen | The head chef calling orders | Ch 4 |
| **Semantic Kernel** | The earlier orchestration SDK; still supported (v1), and you'll see it in many existing projects | The previous head chef, still on the payroll | Ch 4 |
| **Foundry Agent Service** | A managed service that hosts and runs your agents for you, with threads, tools and tracing built in | Hiring a fully staffed catering team | Ch 4 |
| **Microsoft Copilot Studio** | A low-code tool for building agents for Microsoft 365, Teams and websites | A meal kit: quick, guided, less control | Ch 4 |
| **Foundry Tools** (formerly Azure AI Services) | Ready-made AI for specific jobs: Vision, Speech, Language, Translator, **Document Intelligence**, **Content Understanding** | Specialist kitchen gadgets | Ch 5 |
| **Azure Machine Learning** | The platform for training, fine-tuning, registering and deploying your own models | Your own test kitchen for new recipes | Ch 5 |
| **Azure AI Content Safety** | Detects harmful content, jailbreaks and hidden prompt injections (**Prompt Shields**), ungrounded answers and protected material | The food-safety inspector | Ch 6 |
| **Azure API Management** | A gateway in front of your models: rate limits, token quotas per team, load balancing, logging | The front-of-house manager with the booking list | Ch 6 |
| **Azure Monitor and Application Insights** | Logs, metrics, traces, dashboards and alerts | The manager watching every table | Ch 6 |
| **Microsoft Entra ID** | Identity: users, apps, managed identities and roles | The staff ID badge system | Every chapter |
| **Azure Key Vault** | Secure storage for the few secrets you can't avoid | The locked safe | Ch 2, Ch 6 |

## How a request actually flows

Before the rules, one picture of what "a production AI system" looks like. Here's AirPure Support Copilot at the end of the playbook, processing Priya's ticket:

```mermaid
flowchart TB
  U["Support app<br/>sends ticket id"] --> API["Your backend service<br/>Container Apps or App Service"]
  API --> G["Guard<br/>load by id, size limits, Prompt Shields"]
  G --> R["Retrieve<br/>Azure AI Search: manuals and policies"]
  R --> M["Model call<br/>Azure OpenAI, strict JSON schema"]
  M --> T["Tools<br/>order lookup, return window check"]
  T --> C["Check the answer<br/>quotes, citations, your own data"]
  C --> H["Human approval<br/>agent clicks Approve"]
  H --> O["Outcome and logging<br/>Application Insights, no customer text"]
```

> **Aha!** Count the boxes: eight. **The model is one of them.** The other seven are ordinary code and ordinary Azure services. That is where reliability, safety and accuracy come from. Hold on to this idea; it's the single most important one in the playbook.

## The 15 golden rules

These rules came from real AI systems that ran in production. **Every one of them exists because something went wrong without it.** Read them now, nod politely, and then watch each one save you in a later chapter.

### Part 1: The core ten

**1. The model is one step, not the whole program.**
Your code runs before it and after it, and *your code decides what is true*. The model is a brilliant, fast, occasionally overconfident colleague. You wouldn't let a new colleague write straight to the production database without review either. ([Ch 6](#azure-production))

**2. Check the input before it reaches the model.**
Size limits, prompt injection (use **Prompt Shields**), private data. If a check can't finish (for example, Content Safety times out), **stop**. Don't send the text "just this once". ([Ch 6](#azure-production))

**3. Never trust what the model says about itself.**
Ask a model "how confident are you?" and it will cheerfully say "95%". That number is a guess dressed up as a fact. Work out confidence **in code**: did the quote really appear in the input? Does the order number really exist? ([Ch 1](#azure-how-ai-thinks), [Ch 6](#azure-production))

**4. Force the shape of the answer.**
Don't *ask* for JSON. *Require* it, with Azure OpenAI's **strict structured outputs** and a JSON schema. The service then guarantees the shape, and your parser never crashes on a missing bracket. ([Ch 1](#azure-how-ai-thinks))

**5. Every answer must point at its source.**
A value with no quote from the input, or a claim with no citation to a retrieved document, is treated as **invented**, and dropped. ([Ch 3](#azure-rag-search))

**6. Never crash in the middle of a request.**
Turn every failure into a named **reason code** (`INJECTION_BLOCKED`, `OUTPUT_TRUNCATED`, `CONTENT_FILTERED`) and always record how the request ended. A request that vanished without a trace is the hardest bug you'll ever chase. ([Ch 6](#azure-production))

**7. Never log the user's content.**
Log ids, counts, reason codes and timings to Application Insights. Customer text goes only to places your privacy rules allow, and nowhere else. Logs get copied, exported and kept for years. ([Ch 6](#azure-production))

**8. Measure before and after every change.**
Keep an **answer key**: test inputs with the answers you expect. Run it with **Foundry evaluations** before and after every prompt or model change. Without it, "I think it's better" is just a feeling. ([Ch 6](#azure-production))

**9. Keep a change only if the numbers say it helped.**
"Obviously better" prompt changes often aren't. If the score drops, revert it, and write down why, so nobody tries it again next month. ([Ch 6](#azure-production))

**10. One place for each thing.**
One place for settings, one place for prompt rules, one place for each check. When a rule lives in three places, it will be different in all three by Friday. ([Ch 2](#azure-workbench))

### Part 2: Five more, for search, agents and chat

**11. Who the user is comes from the session, never from the model.**
Security filters on Azure AI Search, and the scope of every tool, are set **in your code** from the user's Entra ID identity. Never let the model decide whose data it may read. ([Ch 3](#azure-rag-search), [Ch 4](#azure-agents))

**12. The model proposes, a person approves, code acts.**
No AI-triggered action (a refund, an email, a replacement order) leaves the building without a human click. The agent drafts; Sameer approves; your code executes. ([Ch 4](#azure-agents))

**13. Use the least autonomy that solves the problem.**
A fixed workflow before a free-roaming agent. One agent before a team of five. Every extra bit of freedom is something else to test. ([Ch 4](#azure-agents))

**14. Capture what people did with each answer.**
Did Sameer send the draft reply as it was, edit it, or bin it? Record that at the moment it happens. It's your best quality signal and your next test set. ([Ch 6](#azure-production))

**15. "Not found" is a correct answer.**
A system that says "I couldn't find that in our policies" is *working*. A system that invents a policy is broken. Test with questions that have no answer, on purpose. ([Ch 3](#azure-rag-search))

> **Real-world scenario:** a team launches a policy chatbot without rule 15. In week two, a customer asks about a "lifetime warranty" that doesn't exist. The bot, trying to be helpful, describes one in detail. The screenshot reaches social media before lunch. With rule 15 (and a test question about a policy that doesn't exist), that bug is caught in a two-minute test run, months earlier.

Here's where most of the rules bite as one ticket moves through the system, and how rules 8 and 9 close the loop:

```mermaid
flowchart LR
  tk["Ticket arrives"] --> guard["Check the input<br/>rules 2 and 11"]
  guard --> model["Model proposes<br/>rules 1, 4 and 13"]
  model --> chk["Code checks it<br/>rules 3, 5 and 15"]
  chk --> person["A person approves<br/>rule 12"]
  person --> act["Code acts"]
  act --> rec["Record how it ended<br/>rules 6, 7 and 14"]
  rec -.->|"new test cases"| key["Answer key<br/>rules 8 and 9"]
  key -.->|"keep or revert a change"| model
```

> **Mini-challenge:** pick the three rules you think you'd be most tempted to break on a deadline. Write them on a sticky note. Seriously. Those are the ones that will bite.

## Which path should you take?

Not everyone needs to read every word in order. Find yourself in this table. Pages in **bold** are the ones to read slowly.

| You are… | Your path | Why |
|---|---|---|
| **New to AI** | Big picture → **Project types** → **Ch 1** → **Ch 2** → Calling the model → **Ch 3** → then the chapters in order | Foundations first; everything else builds on them |
| **A .NET or Python developer building a feature** | Project types → Ch 1 (skim) → **Ch 2** → **Calling the model** → Prompt engineering → Ch 3 → Ch 4 → **Ch 6** | The build-and-ship spine, plus the API details you'll use daily |
| **Building a chat or RAG assistant** | Project types (types 1–3) → Ch 2 → **Ch 3** → **Embeddings** → **Semantic search** → **RAG patterns** → Ch 4 (chat essentials) → Ch 6 | Retrieval is your whole world; learn every option |
| **Building search without generation** | Project types (type 3) → Ch 1 (embeddings) → **Embeddings** → **Semantic search** → Ch 6 | Ranking quality matters more than any prompt |
| **Working with documents, images or calls** | Project types (types 4, 11, 12) → Ch 2 → **Ch 5** → Calling the model (structured output) → Ch 3 → Ch 6 | Multimodal first, then grounding |
| **Worried about the bill** | **Tokens and cost** → **Choosing and customising models** → Prompt engineering (compression and caching) → Ch 6 (cost and scale) | Every cost lever in one place |
| **An architect or tech lead** | Big picture → **Project types** → Ch 2 → **Choosing models** → Semantic search → RAG patterns → Ch 4 → **Ch 6** → Final boss | Service choices, trade-offs, governance |
| **A QA or evaluation engineer** | Ch 1 → **Prompt engineering** (eval-driven optimisation) → Ch 3 (measuring retrieval) → **Ch 6** (evaluations) | How to prove it works, and keep proving it |
| **A product owner or delivery lead** | Big picture → **Project types** (the canvas and first two weeks) → Tokens and cost → Ch 6 (cost and risk) → Final boss | What it costs, what can go wrong, how to plan it |

## How to use this playbook

1. **Find your project type first.** Spend ten minutes on [AI project types](#azure-project-types) before anything else. It tells you which chapters and deep dives matter most for *your* project.
2. **Ride the motorway, take the exits.** Read the six chapters in order. When a chapter touches a topic you need in depth (payloads, prompts, tokens, models, embeddings, search, RAG), open that deep dive, compare the options in its tables, and come back.
3. **Read with a terminal open.** Every page has "Try this yourself" boxes. Do them. Reading about prompts is like reading about swimming.
4. **Keep the AirPure ticket handy.** When a new idea appears, ask: "What would this do to Priya's ticket?"
5. **Code samples are "shape only".** They show the structure, using Python (with short C# notes for .NET developers). SDK package and method names change, so **check them against the version you install, and pin that version**.
6. **Prefer keyless authentication.** Every sample uses Microsoft Entra ID (`DefaultAzureCredential`) rather than API keys. It's more secure, and it's the habit we want you to build.
7. **Climb only as high as you need.** Chapter 1 ends with "the technique ladder", and every deep dive ends with "how to choose". Many problems are solved on the first rung. Don't build an agent when a good prompt will do.
8. **Do the mini-challenges.** They're short, and they're where the learning actually sticks.

> **Watch out!** Azure costs real money, even while you're learning. Before Chapter 2, set up a **budget alert** in Azure Cost Management on your subscription (even a small one), and delete resource groups you've finished with. A forgotten search index or GPU compute instance is the classic learner's surprise bill.

## What you need before you start

| You need | Why | Must-have or nice-to-have? |
|---|---|---|
| An Azure subscription with permission to create resources | Everything runs there | Must-have |
| Python 3.10+ (or .NET 8+ if you prefer C#) | To run the samples | Must-have |
| The Azure CLI (`az`) and VS Code | Login, deployments and editing | Must-have |
| Basic backend experience (HTTP APIs, JSON, a database) | The AI is a step inside a normal service | Must-have |
| Machine-learning knowledge | Not needed. We explain everything from zero | Not needed! |
| Curiosity and a slightly suspicious mind about anything a model says | The secret ingredient | Must-have |

## Mini-challenges

1. **Your own ticket.** Write down one real, repetitive "read this, fill that" task from your work. What's the input? What fields should come out? What would a wrong answer cost?
2. **Spot the services.** For your task, which three Azure services from the service map would you probably need? Write one sentence for each explaining why.
3. **Rule hunt.** Think of one AI product or chatbot you've used that got something embarrassingly wrong. Which of the 15 golden rules would have prevented it?
4. **Name check.** Without scrolling up: what's the current name of Azure AI Studio? Of Azure AI Services? Of Semantic Kernel's successor?
5. **Draw the eight boxes.** On paper, redraw the "How a request actually flows" diagram for *your* task. Which boxes could you skip on day one, and which absolutely not?

Ready? First, find your project's shape in [AI project types](#azure-project-types). Then turn to [Chapter 1: How AI actually thinks](#azure-how-ai-thinks), and let's open up the brain.

## Sources

- Microsoft Learn, *What is Microsoft Foundry?* (learn.microsoft.com/azure/foundry/what-is-foundry): platform overview and the evolution from Azure AI Studio and Azure AI Foundry.
- Microsoft Learn, *Azure OpenAI in Microsoft Foundry Models v1 API* (learn.microsoft.com/azure/foundry/openai/api-version-lifecycle).
- Microsoft Learn, *Introduction to Foundry IQ (Azure AI Search)* (learn.microsoft.com/azure/search/search-what-is-azure-search) and *Agentic retrieval overview*.
- Microsoft Learn, *Microsoft Agent Framework overview* (learn.microsoft.com/agent-framework).
- Microsoft Learn, *What is Azure AI Content Safety?* (learn.microsoft.com/azure/ai-services/content-safety/overview).
- Microsoft Learn, *Microsoft Copilot Studio overview* (learn.microsoft.com/microsoft-copilot-studio).
- Microsoft, *Transparency notes and Responsible AI standard* (microsoft.com/ai/responsible-ai).
- The AirPure example and the 15 rules are adapted from the author's own *AI Project Playbook*.
