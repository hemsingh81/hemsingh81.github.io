---
title: The big picture
track: Azure AI Playbook
date: 2026-12-01
summary: Why building AI on Microsoft Azure is a very useful developer skill now, a map of everything this playbook covers, the one product we build chapter by chapter, and 15 golden rules that keep AI honest in production.
---

It's Monday morning, and a screen on the wall shows one number. It says how many hours the oldest message has waited, and it keeps growing. After this page, you can say what an AI helper needs around it before it may help with that message. You'll also know which pages of this playbook you should read first.

## Learning objectives

After reading this page, you'll be able to:

- Explain why going live is harder than building a demo
- Recognise current and old Azure AI product names
- Follow one request through a production AI system
- Use the golden rules to prevent common failures
- Choose your own path through the playbook

## In short

You already know how to build a backend service. This playbook shows you how to give that service a **brain**. That brain can:

- read and write;
- search your company's knowledge;
- look at photos and listen to calls;
- take actions carefully.

All of it runs on Microsoft Azure. It uses the security, identity and governance (company control and rules) that your company already trusts.

We build **one real product** together, chapter by chapter. We start with a single prompt and end with a production system.

> **Related tracks:** Read [RAG and LLM Applications: The DocuMind AI story and cross-link map](#rag-story). Read [LLMOps and AI Evaluation: The FinPulse AI story and cross-link map](#llmops-story). Also read [Azure Services Field Guide: Ch 8 · AI and data analytics services](#azs-ai-data).

## Words you need

| Word | Simple meaning |
|---|---|
| Model | The AI program that reads text and writes text |
| Prompt | The instructions and data you send to the model |
| Token | A small piece of text. Models count and bill in tokens. |
| Deployment | Your own named, running copy of a model in Azure |
| JSON | A simple text format for data, with names and values |
| Schema | The exact shape the data must have |
| Citation | A pointer to the source of a fact |
| Grounding | Making the model answer from your own documents |
| RAG | Search your documents first, then let the model answer from them |
| Agent | A model that can also call your tools and APIs |
| Managed identity | An Azure identity for your app, so it needs no password |
| Answer key | Test inputs with the answers you expect |

## The hook: a Monday morning in 2026

Count the steps that Pankaj takes for one single ticket.

It is Monday, 9:02 a.m. A small online store has 1,400 unread support tickets from the weekend. A screen on the wall shows the oldest one. It has waited 61 hours.

Kavya is the support lead. She says: "At this speed, we finish the weekend tickets on Wednesday. By then, many new tickets will arrive."

A customer called Geeta has written for the second time. Her new air purifier makes a loud rattling noise. A support agent called Pankaj handles her ticket. He:

1. opens the ticket and reads it;
2. looks for the order number;
3. checks the warranty policy in a 40-page PDF;
4. opens the order system;
5. checks if a replacement is allowed;
6. types a polite reply.

This takes **eleven minutes**. Then he starts the next ticket.

Now think of the same Monday, with a small, well-built AI system helping Pankaj:

- The ticket arrives. Within three seconds, a form is filled. It has a summary, product, order number, issue type, priority, the customer's mood and a draft reply.
- Every value in the form is **proven**. The order number is highlighted in Geeta's own words.
- The draft reply quotes the **exact warranty clause** from the PDF, with a link to it.
- The system has already looked up the order. The order is inside the 30-day window. It asks: "Open a replacement request?" Pankaj clicks **Approve**.
- Geeta attached a photo, and it is checked: yes, the fan housing (the case around the fan) is cracked.

Pankaj finishes the ticket in **ninety seconds**. He uses the saved time for customers who really need a person.

Here is Pankaj's morning both ways, step by step. The score shows how each step feels, from 1 (painful) to 5 (easy):

```mermaid
journey
  title Pankaj handles Geeta's ticket
  section Without the copilot, eleven minutes
    Read the ticket: 3: Pankaj
    Find the order number: 2: Pankaj
    Search the warranty PDF: 1: Pankaj
    Check the order system: 2: Pankaj
    Type a reply: 2: Pankaj
  section With the copilot, ninety seconds
    Read the filled form: 4: Pankaj
    See the highlighted quotes: 5: Pankaj
    Check the warranty clause: 4: Pankaj
    Click Approve: 5: Pankaj
```

> **Aha!** Everything in this story is possible today. You do not need a PhD in machine learning. It is a normal backend service, a few Azure services and **careful, organised engineering**. That careful engineering is the real subject of this playbook.

#### What those ninety seconds are worth

Kavya does the sums on a whiteboard. The minutes come from the story above and are illustrative:

| | Minutes per ticket | 1,400 tickets | In eight-hour agent days |
|---|---|---|---|
| Without the copilot | 11 | 15,400 minutes, about 257 hours | about 32 |
| With the copilot | 1.5 | 2,100 minutes, 35 hours | about 4.4 |

- Before, the weekend tickets need more than six working weeks of one agent's time.
- After, they need less than one week.

This is the business reason for the project. It is also why this playbook cares so much about the tickets where you must **not** trust the copilot (the AI helper).

> **Boundary check:** you get ninety seconds only when the draft is right and quick to check. Some tickets still take eleven minutes or more. Examples: a ticket in Welsh, a product not in the manuals, or a threat of legal action. Plan your staff for the real mix of tickets, not the best case.

> **Watch out!** After a week of good drafts, people start to click Approve without reading. Put the evidence right next to the button. Also check a sample of approved replies.

## Why AI on Azure is a superpower right now

A demo is quick to build. Going live raises harder questions about security, control and records, and Azure helps answer them.

Anyone can call a model API with ten lines of code. So why do so many AI projects stop at the demo?

Because the demo is the easy 10%. The hard 90% starts when you say "let's go live". Then the real questions come.

"It works!" says Kavya after the first demo. "Can the whole team have it tomorrow?"

"What does it do when somebody asks for another customer's order?" you ask.

Nobody has tried that yet.

**The everyday analogy:** a hospital hires a very good visiting surgeon. Before the first operation, the surgeon needs:

- a staff badge;
- access to the right wards;
- the hospital's own operating room;
- the hospital's records of who did what.

A surgeon who wants to operate in their own van will never be allowed in, however skilled they are. But the surgeon learns the hospital's rules, and the model never does. So your code must apply the rules on every call.

| The question your company will ask | What Azure gives you |
|---|---|
| "Where does our data go?" | Models run inside **your** Azure subscription and region. Microsoft's enterprise data commitments apply. Your prompts are not used to train the shared models. |
| "Who can call it?" | **Microsoft Entra ID**: the same identity, roles and managed identities you use for everything else. No API keys in config files. |
| "Can it reach the internet?" | **Private endpoints** and virtual networks. The model, search index and storage can be open only to your network. |
| "What stops it saying something harmful?" | **Azure AI Content Safety**: harm filters, Prompt Shields against jailbreaks (tricks to break the rules), and groundedness checks (is the answer based on the sources?). |
| "Can it use our documents?" | **Azure AI Search** (and its agent layer, **Foundry IQ**). It is company search with vectors, keywords, security filters and citations. |
| "Can it actually *do* things?" | **Microsoft Agent Framework**, **Foundry Agent Service** and **Copilot Studio**: agents with tools, workflows and human approval. |
| "What will it cost? Is it working?" | Token metering, **Azure Monitor**, **Application Insights**, plus tracing and evaluations built into **Microsoft Foundry**. |

> **Aha!** On Azure, only the AI is new. Your company already knows how to approve everything around it: identity, networking, monitoring, billing and compliance. So Azure AI projects often **pass the security review**. Many AI projects fail at that review.

#### Worked example: AirPure's security questionnaire

AirPure is the made-up company in this playbook. Before the pilot (the first small trial), its security reviewer sends the usual list of questions. Here are three answers, with evidence:

| Question | AirPure's answer | Evidence the reviewer can check |
|---|---|---|
| "Where is ticket text processed?" | In a **Data Zone Standard** deployment, inside the EU data zone | The deployment type in the Bicep file ([deployment types](#azure-workbench/h-deployment-types-explained-like-shipping-options)) |
| "Which identities can call the model?" | Only the copilot's managed identity, with the **Cognitive Services OpenAI User** role | The role assignment, and key-based auth turned off |
| "Can it be reached from the internet?" | No: private endpoints only, public network access disabled | The network settings on the Foundry and Search resources |

The reviewer approves it in one meeting. Every answer points to a setting they already know how to check.

> **Boundary check:** Azure makes the platform questions easy. It does not make the **model** right, your prompts safe or your logs clean. The rest of this playbook covers that. Also, Microsoft's data commitments cover what Microsoft does with your data. They do not cover your own duties under privacy law.

### The three superpowers you'll walk away with

1. **Grounding.** Your AI answers from *your* knowledge, with citations. It says "I don't know" when the answer is not there. (Chapter 3.)
2. **Action.** Your AI calls your APIs: it looks up orders, opens requests and books visits. A person approves anything important. (Chapter 4.)
3. **Trust.** Your AI is measured, filtered, watched and kept within budget. So you can sleep at night. (Chapter 6.)

> **Boundary check:** the order matters. Action without grounding means **wrong** actions, done faster and with confidence. For example, an agent guesses the return window and suggests a replacement that AirPure never promised. Grounding without trust has another problem. Search quality can slowly get worse after a policy update, and nobody notices.

## A quick note on names (they change a lot!)

Microsoft has renamed several AI products. This part helps you understand older articles.

> [!CAUTION]
> Old tutorials may use features that have since retired. Check names and dates before you copy code.

Microsoft has renamed its AI products several times. Older blog posts use the old names. This table translates them:

| You may read… | Today it's called… |
|---|---|
| Azure AI Studio → Azure AI Foundry | **Microsoft Foundry** (the new name was announced at Ignite, November 2025) |
| Azure OpenAI Service | **Azure OpenAI in Foundry Models** (often still just "Azure OpenAI") |
| Azure AI Services / Cognitive Services | **Foundry Tools** (Vision, Speech, Language, Document Intelligence, Content Understanding and more) |
| Azure AI Agent Service | **Foundry Agent Service** |
| Semantic Kernel + AutoGen | **Microsoft Agent Framework**. Version 1.0 reached general availability (full release) in April 2026. Semantic Kernel v1 is still supported. AutoGen only gets maintenance. |
| Agentic retrieval / knowledge bases in Azure AI Search | **Foundry IQ** (core features generally available; some still in preview) |
| Azure OpenAI "On Your Data" (`data_sources` on the chat call) | **Retired on 14 October 2026.** Use a Foundry IQ knowledge base on Azure AI Search, or your own retrieval (search) code ([Ch 3](#azure-rag-search)) |
| Azure OpenAI Assistants API (assistants, threads, runs) | **Retired.** Use the Responses API or Foundry Agent Service ([Calling the model](#azure-api-calls)) |
| Azure AI Inference SDK (`azure-ai-inference`) | **Deprecated** (do not use it for new work). Use the OpenAI SDK on the `/openai/v1/` endpoint |
| OpenAI o-series reasoning models (o1, o3, o4-mini…) | **Retired on 19 November 2026.** Reasoning is built into GPT-5.x and GPT-6.x. Microsoft names `gpt-5.6-sol` or `gpt-5.6-terra` as replacements ([Choosing models](#azure-models)) |
| GPT-4o and GPT-4.1 | **Deprecated**. They retire between January and April 2027. The newest main models are GPT-6.x and GPT-5.6 |

> **Watch out!** Product names, SDK package names and "preview or generally available" status change often. Every page in this playbook was checked in December 2026. Before you build, **check the current Microsoft Learn page** for the service. The ideas will last longer than the names.

**The everyday analogy:** a railway line where station names keep changing to match sponsors. The trains and tracks stay the same. Only the signs change. But when a station **closes**, your old ticket stops working. In the table above, "renamed" rows are new signs. "Retired" rows are closed stations.

#### Worked example: rescuing a 2025 tutorial

In week one, a developer copies a popular 2025 tutorial. It uses On Your Data (`data_sources`), `o3-mini` and the Assistants API. Here is the check:

| From the tutorial | Status in December 2026 | What AirPure uses instead |
|---|---|---|
| `data_sources` on the chat call | Retired 14 October 2026: the call fails | Its own retrieval over Azure AI Search ([Ch 3](#azure-rag-search)) |
| `o3-mini` | Retired 19 November 2026 | A GPT-5.6 deployment, chosen by testing against the answer key ([Choosing models](#azure-models)) |
| Assistants API threads | Retired | The Responses API ([Chat Completions vs Responses](#azure-api-calls/h-part-2-chat-completions-vs-the-responses-api)) |

> **Boundary check:** a new name never breaks your running code. A retirement always breaks it, on a known date. Put every retirement date in the team calendar, with an owner.

**Edge cases and exceptions:**

- **Auto-upgrade.** Some deployments move to a newer model on their own when the old one retires. Your code still works, but the **model** under it has changed. Run the answer key after any upgrade, automatic or not.
- **Deprecated packages still install.** `azure-ai-inference` may still install from pip. "It installs" does not mean "it is supported".

## The product we'll build together: AirPure Support Copilot

Every chapter builds the **same product**. So each new idea fits onto something you already understand.

**The company:** AirPure, a made-up online store. Its most popular product is the **AirPure 300** air purifier.

**The problem:** support agents spend most of the day reading, searching and copying. They have little time to help. For example, Pankaj needs five steps before he can write the first word to Geeta.

**The first ticket we will process** (we use it everywhere):

```text
Hi, I ordered the AirPure 300 air purifier
(order #A-55821) on March 3rd. It arrived yesterday but
the fan makes a loud rattling noise. This is the second
time this happens!! I want a replacement, not a refund.
- Geeta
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

"Why don't we build everything at once?" asks Kavya. "Photos, phone calls, and the button for the replacement."

"Because then we can't see which part is wrong," you say. "First it must read one ticket correctly."

| Release | Chapter | What AirPure Support Copilot learns to do |
|---|---|---|
| **v1 · Ticket reader** | [Ch 1](#azure-how-ai-thinks), [Ch 2](#azure-workbench) | Read one ticket and fill the form in strict JSON, with a quote proving every value |
| **v2 · Knows the manuals** | [Ch 3](#azure-rag-search) | Answer from product manuals, warranty and returns policies, with citations, using Azure AI Search |
| **v3 · Takes action** | [Ch 4](#azure-agents) | Look up the order, check the return window, and suggest a replacement, which a person approves |
| **v4 · Sees and hears** | [Ch 5](#azure-beyond-text) | Check photos of damaged units, turn phone calls into tickets, read scanned invoices |
| **v5 · Production grade** | [Ch 6](#azure-production) | Content Safety, private networking, evaluations (quality tests), monitoring and a cost budget |
| **v6 · Your turn** | [Final boss](#azure-capstone) | You build your own version from start to finish, with a cheat sheet |

> **Try this yourself:** before you read on, think of *your* job. Replace "support ticket" with an invoice, a contract, a site inspection report or an email. Replace "form" with the result you want from it. Keep this idea in your head. Every pattern in this playbook works on it.

What Geeta's ticket gets at each release:

| Release | What Pankaj sees for order A-55821 |
|---|---|
| v1 | A filled form with highlighted quotes; he still looks up the warranty himself |
| v2 | The same form, plus the warranty clause quoted with a link |
| v3 | All of that, plus "Within the 30-day window. Open a replacement request?" and an Approve button |
| v4 | The photo of the cracked fan housing, checked and attached |
| v5 | The same screen, now with safety checks, a cost per ticket and a dashboard Kavya trusts |

"So in v1, I still search the PDF myself?" asks Pankaj.

"For one more release, yes," you say. "But you don't hunt for the order number any more. It's there, with Geeta's own words as proof."

> **Boundary check:** every release must be useful on its own. It must pass its own answer key before the next one starts. A v3 agent on top of an untested v1 form is just a faster way to be wrong. For example, it reads A-55812 instead of A-55821 and prepares a replacement for a stranger. If photos are your main problem, v4 can come earlier. But the v1 rules about evidence still come first.

## The people in our story

Three people appear in the whole playbook. Each one always has the same role:

| Name | Role |
|---|---|
| **Geeta** | An AirPure customer. We use her ticket everywhere: a rattling AirPure 300, order **A-55821**. |
| **Pankaj** | A support agent. He checks the copilot's drafts and clicks **Approve**. |
| **Kavya** | The support lead. She looks after the pile of old tickets and the support dashboards. |

The fourth person is you. You build the copilot, so the other three bring their questions to you.

## The map of the journey

The playbook mixes main chapters with detailed pages. This part shows how they fit together.

The playbook has **16 pages in five stages**.

- Six pages are the main **chapters** (Ch 1 to Ch 6). Read them in order and you will have a working product.
- Eight pages are **deep dives** (detailed pages on one topic). The topics are calling the model, prompts, tokens, models, embeddings, search and RAG. Each one covers **every option**, with comparison tables and a rule for how to choose.

Read a deep dive when you reach that topic in a chapter, or when your project needs it.

> **Aha!** Think of the chapters as the main highway and the deep dives as the exits. You can drive straight to the final project on the highway. Your project may need to answer a question like these:
>
> - Chat Completions or Responses API?
> - HNSW or exhaustive search? (two ways to search vectors)
> - GraphRAG or agentic retrieval?
>
> Then you take that exit, learn that area fully, and come back to the highway.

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
  PT --> B
  C --> API
  MD --> D
  RP --> E
  F --> G
```

| Stage | Page | The question it answers | What you gain |
|---|---|---|---|
| **Start here** | [The big picture](#azure-big-picture) | Why do this, and what are we building? | A clear goal and the main rules |
| | [AI project types](#azure-project-types) | What *kind* of AI project is mine? | The right design, options and success measures from day one |
| **1 · Foundations** | [Ch 1 · How AI thinks](#azure-how-ai-thinks) | What really happens inside the model? | You can think clearly about cost, accuracy and hallucinations (made-up answers) |
| | [Ch 2 · Workbench](#azure-workbench) | How do I set up Azure and make a safe first call? | A Foundry project, a deployed model, sign-in with no keys |
| **2 · Talking to models** | [Calling the model](#azure-api-calls) | What exactly do I send, and what comes back? | Every request field, the parts of a response, streaming, batch and errors |
| | [Prompt engineering](#azure-prompt-engineering) | How do I write prompts that work, and prove it? | Every technique, and a loop to improve prompts using evidence |
| | [Tokens and cost](#azure-tokens-cost) | What will this cost, and how do I cut it? | Worked cost estimates and every way to lower the bill |
| | [Choosing and customising models](#azure-models) | Which model, which deployment, and when to fine-tune? | A model choice you can defend, and the fine-tuning (extra training) options |
| **3 · Your data** | [Ch 3 · RAG](#azure-rag-search) | How does the AI learn *my* company's facts? | Answers from your sources with citations, and an honest "not found" |
| | [Embeddings in depth](#azure-embeddings) | Which embedding model, size and similarity measure? | Embeddings that are accurate, small and cheap |
| | [Semantic search and vector stores](#azure-semantic-search) | Keyword, vector, hybrid or reranked? Which store? | The right search mode and the right Azure database for vectors |
| | [RAG patterns](#azure-rag-patterns) | Which kind of RAG does my project need? | Naive, advanced, agentic, GraphRAG, multimodal, conversational and SQL RAG |
| **4 · Agents and beyond text** | [Ch 4 · Agents](#azure-agents) | How does the AI *do* things, safely? | Tools, multi-step workflows, human approval |
| | [Ch 5 · Beyond text](#azure-beyond-text) | What about photos, audio and scanned paper? | Image and audio input, and specialist models |
| **5 · Ship** | [Ch 6 · Production](#azure-production) | How do I go live without a disaster? | Safety limits, measurement, monitoring, cost control |
| | [Final boss](#azure-capstone) | Can I do it all myself? | A project to show others and a one-page reference |

> **Boundary check:** you may skip deep dives when you are **learning**, but not when you are **going live**. You can build v1 from the chapters alone. But before RAG goes to production, read the testing parts of [Semantic search](#azure-semantic-search) and [RAG patterns](#azure-rag-patterns). Before you set a budget, read [Tokens and cost](#azure-tokens-cost).

## The Azure AI service map

Here are all the services in one place. You don't need to memorise them.

This is every Azure service you will meet, on one page. Do not memorise it. Come back when you forget a name.

> **Aha!** Think of a restaurant:
>
> - **Microsoft Foundry** is the kitchen, where everything is organised.
> - **Foundry Models** (including Azure OpenAI) are the chefs.
> - **Azure AI Search** is the food store, with labels so you find any item in a second.
> - **Agent Framework** is the head chef who gives the orders.
> - **Content Safety** is the food safety inspector.
> - **Azure Monitor** is the manager who watches the tables.

| Service | What it is, in one line | The analogy | Where we use it |
|---|---|---|---|
| **Microsoft Foundry** | One platform and portal to build AI apps and agents: projects, models, agents, evaluations, tracing and governance | The kitchen | Ch 2 onwards |
| **Azure OpenAI in Foundry Models** | OpenAI's chat, reasoning, embedding and image models, hosted in your Azure subscription | The star chef | Every chapter |
| **Foundry Models catalogue** | Many other models (from Microsoft, Meta, Mistral, DeepSeek and more), deployed from the same place | A team of guest chefs | Ch 2, Ch 6 (choosing cheaper models) |
| **Azure AI Search / Foundry IQ** | Company search: keyword, vector and hybrid search, semantic ranking, security filters, and agentic retrieval over knowledge bases | The labelled food store | Ch 3 |
| **Microsoft Agent Framework** | Open-source SDK for Python and .NET to build agents and multi-step workflows; it replaces Semantic Kernel and AutoGen | The head chef who gives orders | Ch 4 |
| **Semantic Kernel** | The earlier SDK for connecting steps; still supported (v1), and many existing projects use it | The previous head chef, still employed | Ch 4 |
| **Foundry Agent Service** | A managed service that hosts and runs your agents, with threads, tools and tracing built in | Hiring a catering team with all staff included | Ch 4 |
| **Microsoft Copilot Studio** | A low-code tool to build agents for Microsoft 365, Teams and websites | A meal kit: quick and guided, with less control | Ch 4 |
| **Foundry Tools** (formerly Azure AI Services) | Ready-made AI for single jobs: Vision, Speech, Language, Translator, **Document Intelligence**, **Content Understanding** | Special kitchen machines | Ch 5 |
| **Azure Machine Learning** | The platform to train, fine-tune, register and deploy your own models | Your own test kitchen for new recipes | Ch 5 |
| **Azure AI Content Safety** | Finds harmful content, jailbreaks and hidden prompt injections (**Prompt Shields**), answers not based on sources, and protected material | The food safety inspector | Ch 6 |
| **Azure API Management** | A gateway in front of your models: rate limits, token limits per team, load balancing, logging | The manager at the door with the booking list | Ch 6 |
| **Azure Monitor and Application Insights** | Logs, metrics, traces, dashboards and alerts | The manager who watches every table | Ch 6 |
| **Microsoft Entra ID** | Identity: users, apps, managed identities and roles | The staff ID badges | Every chapter |
| **Azure Key Vault** | Safe storage for the few secrets you cannot avoid | The locked safe | Ch 2, Ch 6 |

#### Worked example: the day-one shopping list

For v1 (the ticket reader), AirPure creates exactly five things:

| Need | Service | Why it can't wait |
|---|---|---|
| A model to call | A Foundry project with one chat deployment | No model, no copilot |
| A way to call it without keys | Microsoft Entra ID and a managed identity | There are no keys to leak |
| Somewhere to run the code | Azure Container Apps | It is a normal backend |
| A way to see what happened | Application Insights | Rule 6: record how every request ended |
| A spending limit you will notice | A budget alert in Cost Management | A warning before the bill |

> **Why Container Apps, and not AKS?** AirPure starts with one backend that reads tickets and calls a model. Container Apps runs its image, and it can go down to zero at night. AKS would give the same backend a cluster, and nobody here needs the Kubernetes API. **I'd change when** many teams share one platform, or a tool needs an operator in the cluster. [Duel in detail](#why-container-apps/h-container-apps-or-aks)

Search, agents, Foundry Tools, Content Safety and API Management come in later releases, each for a reason.

> **Boundary check:** a food inspector visits a restaurant only sometimes. But Content Safety and your checks run on **every** request. They add delay and cost to every ticket. Plan the money for them from day one, even if they arrive in v5.

## How a request actually flows

This is the whole system in one picture. The model is only one small part of it.

Before the rules, here is one picture of "a production AI system". This is AirPure Support Copilot at the end of the playbook, handling Geeta's ticket:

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

> **Aha!** Count the boxes: there are eight. **Only one of them is the model.** The other seven are normal code and normal Azure services. Reliability, safety and accuracy come from those seven. This is the most important idea in the playbook. Remember it.

**The everyday analogy:** an airport.

- Check-in confirms who you are (load the ticket by id).
- Security scans your bag (the guard).
- The flight is the exciting part (the model).
- Passport control compares your papers with the database (the check).

Nobody thinks the aeroplane *is* the airport. But an airport turns away a passenger who fails security. Your pipeline still **finishes** the request, with a reason code, so the support app always gets an answer.

#### Worked example: three seconds, leg by leg

Here is an illustrative timing for Geeta's ticket. It is the "within three seconds" from the story:

| Leg | What happens | Illustrative time |
|---|---|---|
| Guard | Load ticket A-55821 by id, check its size, run Prompt Shields | 150 ms |
| Retrieve | Hybrid search for warranty and returns chunks (small pieces of documents) | 300 ms |
| Model call | Fill the form as strict JSON | 2,000 ms |
| Tools | Look up the order, check the 30-day window | 200 ms |
| Check | Is each quote really in the ticket? Was each cited chunk really found? | 20 ms |
| Log | One `run.ended` line: ids, timings, reason code, no text | 5 ms |

The total is about 2.7 seconds. The model takes three quarters of it. Human approval is not in the table. Pankaj may click after lunch, so approval cannot be part of the request.

> **Boundary check:** the eight boxes are the **final goal**. v1 has the guard, model call, check and log. Retrieval, tools and approval come with v2 and v3. The shape never changes: code before, model in the middle, code after.

**Edge cases and exceptions:**

- **A check cannot finish.** Say Prompt Shields times out. The guard stops with a reason code. It does not send the text "just this once" (rule 2). The ticket goes to a queue for a person.
- **Approval takes longer than the request.** If the workflow waits for Pankaj inside one HTTP call, a restart loses it. So save the proposal and end the request. Continue when he clicks ([Ch 4](#azure-agents)).

> **Mini-challenge:** the model call takes 2 seconds. The support app's own timeout is 2.5 seconds. On Monday morning, the model slows to 4 seconds. What does Pankaj see, and what should he see?

<details><summary>Answer</summary>

With no plan, the app gives up at 2.5 seconds, but the backend keeps working. Pankaj sees an error, and the work is wasted. He should see the plain ticket with a `MODEL_TIMEOUT` reason code, or a "draft in progress" message.

Set the backend's time limit **shorter** than the app's timeout. Always finish with a reason code. [Ch 6](#azure-production/h-retries-timeouts-and-streaming) uses the same idea of one timeout inside another.

</details>

## The 15 golden rules

These rules come from real AI systems that ran in production. **Every rule exists because something went wrong without it.** Read them now. Later chapters show how each one protects you.

**The everyday analogy:** a pilot's checklist before take-off. Every line was added after an accident where someone skipped it. Experienced pilots still read it aloud, because feeling sure is exactly when you skip a step.

### Part 1: The core ten

**1. The model is one step, not the whole program.**
Your code runs before it and after it, and *your code decides what is true*. The model is like a very clever, fast colleague who is sometimes too sure. You would not let a new colleague change the production database without a review. ([Ch 6](#azure-production))

**2. Check the input before it reaches the model.**
Check size limits, prompt injection (hidden instructions; use **Prompt Shields**) and private data. If a check cannot finish (for example, Content Safety times out), **stop**. Do not send the text "just this once". ([Ch 6](#azure-production))

**3. Never trust what the model says about itself.**
Ask a model "how confident are you?" and it will happily say "95%". That number is only a guess. Work out confidence **in code**. Did the quote really appear in the input? Does the order number really exist? ([Ch 1](#azure-how-ai-thinks), [Ch 6](#azure-production))

**4. Force the shape of the answer.**
Do not *ask* for JSON. *Require* it, with Azure OpenAI's **strict structured outputs** and a JSON schema. The service then guarantees the shape. Your parser never fails because a bracket is missing. ([Ch 1](#azure-how-ai-thinks))

**5. Every answer must point at its source.**
Some values have no quote from the input. Some claims have no citation to a found document. Treat these as **invented**, and remove them. ([Ch 3](#azure-rag-search))

**6. Never crash in the middle of a request.**
Turn every failure into a named **reason code** (`INJECTION_BLOCKED`, `OUTPUT_TRUNCATED`, `CONTENT_FILTERED`). Always record how the request ended. A request that disappears with no record is the hardest bug to find. ([Ch 6](#azure-production))

**7. Never log the user's content.**
Log ids, counts, reason codes and timings to Application Insights. Customer text goes only where your privacy rules allow. Logs are copied, exported and kept for years. ([Ch 6](#azure-production))

**8. Measure before and after every change.**
Keep an **answer key**: test inputs with the answers you expect. Run it with **Foundry evaluations** before and after every prompt or model change. Without it, "I think it's better" is only a feeling. ([Ch 6](#azure-production))

**9. Keep a change only if the numbers say it helped.**
A prompt change that looks "obviously better" often is not. If the score drops, undo it. Write down why, so nobody tries it again next month. ([Ch 6](#azure-production))

**10. One place for each thing.**
Use one place for settings, one for prompt rules and one for each check. If a rule lives in three places, the three copies will soon differ. For example, somebody changes the return window in the settings, and the prompt still names the old one. ([Ch 2](#azure-workbench))

### Part 2: Five more, for search, agents and chat

**11. Who the user is comes from the session, never from the model.**
You set the security filters on Azure AI Search, and the limits of every tool, **in your code**. They come from the user's Entra ID identity. Never let the model decide whose data it may read. ([Ch 3](#azure-rag-search), [Ch 4](#azure-agents))

**12. The model proposes, a person approves, code acts.**
No action started by AI (a refund, an email, a replacement order) goes out without a person's click. The agent writes a draft. Pankaj approves it. Your code does it. ([Ch 4](#azure-agents))

**13. Use the least autonomy that solves the problem.**
Autonomy means how much the AI decides alone. Use a fixed workflow before a free agent. For example, reading Geeta's ticket is one fixed step, and it needs no agent at all. Use one agent before a team of five. Every extra freedom is one more thing to test. ([Ch 4](#azure-agents))

**14. Capture what people did with each answer.**
Did Pankaj send the draft reply unchanged, edit it, or delete it? Record this when it happens. It is your best sign of quality and your next test set. ([Ch 6](#azure-production))

**15. "Not found" is a correct answer.**
A system that says "I couldn't find that in our policies" is *working*. A system that invents a policy is broken. On purpose, test with questions that have no answer. ([Ch 3](#azure-rag-search))

> **Real-world scenario:** a team launches a chatbot for company policies without rule 15. In week two, a customer asks about a "lifetime warranty" that does not exist. The bot wants to help, so it describes one in detail. A screenshot is on social media before lunch. Rule 15, with one test question about a policy that does not exist, would catch this. A two-minute test would have found it months earlier.

#### Worked example: three bugs, three rules

During the v1 trial, three things go wrong with tickets like Geeta's. A rule catches each one. It is not luck:

| What went wrong | What would have happened | The rule that caught it |
|---|---|---|
| A customer typed "order A-55812" (two digits swapped) | The copilot confidently fills in a real order that belongs to someone else | Rule 3: the order number is checked in the database **for this account**, so the result is `NOT_FOUND` |
| A long ticket hit the output limit in the middle of the JSON | The parser crashes and the ticket disappears from the queue | Rule 6: the run ends with `OUTPUT_TRUNCATED`, and the ticket goes to a person |
| A "small" prompt change improved the tone of replies | The share of order numbers found quietly dropped from 98% to 91% | Rules 8 and 9: the answer key caught it, and the change was undone |

The percentages are illustrative. Every one of these bugs looked fine in a demo.

> **Boundary check:** the rules are a starting point, not a law. Rule 12 (human approval) can be relaxed for **low-risk, reversible** actions, such as tagging a ticket. Do this only after the numbers show the copilot gets them right. Rule 7 (never log content) does not stop you keeping customer text. It stops you keeping it in **logs**. Rules 1 to 6 never change.

**Edge cases and exceptions:**

- **Stop on failure, or keep working.** Rule 2 means the copilot stops when Content Safety is down. That is right for automatic replies. For a draft that a person will read anyway, some teams continue with a warning flag. Decide this in writing, for each action, before any outage ([fail closed vs fail open](#azure-production/h-fail-closed-vs-fail-open)).
- **Too much "not found".** Rule 15 has a second side. A copilot that refuses 40% of questions it could answer is also broken. Measure wrong refusals as well as correct ones.

> **Mini-challenge:** a team member suggests: "Let's ask the model to rate its confidence from 1 to 10 and auto-send replies above 8." Which rules does this break, and what would you do instead?

<details><summary>Answer</summary>

It breaks rule 3 (the model's own confidence is a guess), rule 12 (no action without a person's click) and probably rule 13. Work out confidence in code: quotes found, order checked, citations valid. If you want auto-send, start with one low-risk type of reply.

Measure it against the answer key and against how often Pankaj edits drafts (rule 14).

</details>

Follow one ticket from left to right. Then look at the dotted lines: that's how rules 8 and 9 send results back.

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

> **Mini-challenge:** pick the three rules you would most likely break when a deadline is close. Write them on a sticky note. Those three are the ones that will hurt you.

## Which path should you take?

"Sixteen pages?" says Kavya. "I only want to know what it costs and what can go wrong."

"Then take the last row," you say. "That's five stops, not sixteen."

Find yourself in this table, and read the **bold** pages slowly. For example, if only the bill worries you, start with tokens and cost. Photos and phone calls can wait.

| You are… | Your path | Why |
|---|---|---|
| **New to AI** | Big picture → **Project types** → **Ch 1** → **Ch 2** → Calling the model → **Ch 3** → then the chapters in order | Basics first; everything else builds on them |
| **A .NET or Python developer building a feature** | Project types → Ch 1 (quick read) → **Ch 2** → **Calling the model** → Prompt engineering → Ch 3 → Ch 4 → **Ch 6** | The main path to build and release, plus API details you use daily |
| **Building a chat or RAG assistant** | Project types (types 1–3) → Ch 2 → **Ch 3** → **Embeddings** → **Semantic search** → **RAG patterns** → Ch 4 (chat basics) → Ch 6 | Search is the centre of your work; learn every option |
| **Building search without generation** | Project types (type 3) → Ch 1 (embeddings) → **Embeddings** → **Semantic search** → Ch 6 | Good ranking matters more than any prompt |
| **Working with documents, images or calls** | Project types (types 4, 11, 12) → Ch 2 → **Ch 5** → Calling the model (structured output) → Ch 3 → Ch 6 | Images and audio first, then grounding |
| **Worried about the bill** | **Tokens and cost** → **Choosing and customising models** → Prompt engineering (compression and caching) → Ch 6 (cost and scale) | Every way to save money in one place |
| **An architect or tech lead** | Big picture → **Project types** → Ch 2 → **Choosing models** → Semantic search → RAG patterns → Ch 4 → **Ch 6** → Final boss | Service choices, trade-offs, governance |
| **A QA or evaluation engineer** | Ch 1 → **Prompt engineering** (improving with tests) → Ch 3 (measuring search) → **Ch 6** (evaluations) | How to prove it works, and keep proving it |
| **A product owner or delivery lead** | Big picture → **Project types** (the one-page plan and first two weeks) → Tokens and cost → Ch 6 (cost and risk) → Final boss | What it costs, what can go wrong, how to plan it |

## How to use this playbook

These steps help you get the most from the playbook.

1. **Find your project type first.** Spend ten minutes on [AI project types](#azure-project-types) before anything else. It shows which chapters and deep dives matter most for *your* project.
2. **Follow the highway, take the exits.** Read the six chapters in order. A chapter may touch a topic you need in detail: request fields, prompts, tokens, models, embeddings, search or RAG. Then open that deep dive, compare the options in its tables, and come back.
3. **Read with a terminal open.** Every page has "Try this yourself" boxes. Do them. Reading about prompts without trying them is like reading about swimming.
4. **Keep the AirPure ticket in mind.** When you meet a new idea, ask: "What would this do to Geeta's ticket?"
5. **Code samples are "shape only".** They show the structure, in Python (with short C# notes for .NET developers). SDK package and method names change. So **check them against the version you install, and fix that version number**.
6. **Use sign-in without keys.** Every sample uses Microsoft Entra ID (`DefaultAzureCredential`), not API keys. It is safer, and we want you to build this habit.
7. **Use only as much as you need.** Chapter 1 ends with "the technique ladder" (methods from simple to complex). Every deep dive ends with "how to choose". The simplest method often solves the problem. Do not build an agent when a good prompt is enough.
8. **Do the mini-challenges.** They are short, and they help you remember.

> **Watch out!** Azure costs real money, even while you learn. Before Chapter 2, set up a **budget alert** in Azure Cost Management on your subscription, even a small one. Delete resource groups when you finish with them. A forgotten search index or GPU computer is the usual surprise bill for learners.

> **Boundary check:** a budget alert is like a smoke alarm, not a water sprinkler. It emails you, but it stops nothing. A paid Azure AI Search tier charges every hour, even with no queries. Only deleting the resource (`azd down`) stops the charges.

## What you need before you start

A second developer looks over your shoulder. "I've never studied machine learning. Am I out?"

"Can you call an API and read JSON?" you ask. "Then you're in."

Check this list before you start to build.

| You need | Why | Must-have or nice-to-have? |
|---|---|---|
| An Azure subscription with permission to create resources | Everything runs there | Must-have |
| Python 3.11+ (or .NET 10 if you prefer C#) | To run the samples | Must-have |
| The Azure CLI (`az`) and VS Code | Login, deployments and editing | Must-have |
| Basic backend experience (HTTP APIs, JSON, a database) | The AI is one step inside a normal service | Must-have |
| Machine-learning knowledge | Not needed. We explain everything from the start | Not needed! |
| Curiosity, and some doubt about anything a model says | The secret ingredient | Must-have |

## Mini-challenges

1. **Your own ticket.** Write down one real, repeated "read this, fill that" task from your work. What is the input? What fields should come out? What would a wrong answer cost?
2. **Find the services.** For your task, which three Azure services from the service map would you probably need? Write one sentence for each to say why.
3. **Find the rule.** Think of an AI product or chatbot you used that made an embarrassing mistake. Which of the 15 golden rules would have stopped it?
4. **Name check.** Without scrolling up: what is the current name of Azure AI Studio? Of Azure AI Services? Of the product that replaces Semantic Kernel?
5. **Draw the eight boxes.** On paper, redraw the "How a request actually flows" diagram for *your* task. Which boxes could you skip on day one? Which can you never skip?

Ready? First, find your project type in [AI project types](#azure-project-types). Then go to [Chapter 1: How AI actually thinks](#azure-how-ai-thinks), and let's look inside the brain.

## Check your understanding

1. Geeta's ticket goes through eight boxes. How many of them are the model, and why does that matter?

<details><summary>Answer</summary>

One. The other seven are normal code and services. Reliability, safety and accuracy come from them. When the model has a bad day, the checks still decide what reaches Pankaj.

</details>

2. A tutorial you found calls Azure OpenAI with `data_sources` and an `o4-mini` deployment. What happens if you run it today?

<details><summary>Answer</summary>

It fails. "On Your Data" (`data_sources`) retired on 14 October 2026. The o-series reasoning models retired on 19 November 2026. Use your own retrieval over Azure AI Search (or a Foundry IQ knowledge base) and a current GPT-5.6 or GPT-6.x deployment.

</details>

3. Content Safety times out on one ticket. The copilot only drafts replies, and Pankaj reads every one. Do you send the ticket to the model anyway?

<details><summary>Answer</summary>

By rule 2, no. Stop with a reason code and send it to a person. A team may choose to allow flagged drafts when a person reads everything. But it must decide that before, never during an outage.

</details>

4. The model says it is "95% confident" that the order number is A-55821. Is that the confidence you show Pankaj?

<details><summary>Answer</summary>

No (rule 3). Confidence comes from code. Is "A-55821" really in Geeta's text? Does that order exist for her account? These two checks give HIGH or NOT_FOUND, whatever the model says.

</details>

5. AirPure's rules say ticket text must stay in the EU. Which deployment type do you choose, and what do you give up?

<details><summary>Answer</summary>

Data Zone Standard (EU) or a Regional deployment. Not Global Standard, which can process a request anywhere there is space. You may get less quota and later access to new models; check the current docs.

</details>

## Summary

- The demo is the easy part; going live needs security, checks and records.
- The model is one step, and your code decides what is true.
- Azure AI product names have changed, so check current names.
- One product, AirPure Support Copilot, grows chapter by chapter.
- Identity comes from the signed-in session, never from the model.

## Next steps

- [AI project types and reference architectures](#azure-project-types)
- [Chapter 1 · How AI actually thinks](#azure-how-ai-thinks)
- [Chapter 2 · Your Azure AI workbench](#azure-workbench)

## Sources

- Microsoft Learn, *What is Microsoft Foundry?* (learn.microsoft.com/azure/foundry/what-is-foundry): overview of the platform, and how it grew from Azure AI Studio and Azure AI Foundry.
- Microsoft Learn, *Azure OpenAI in Microsoft Foundry Models v1 API* (learn.microsoft.com/azure/foundry/openai/api-version-lifecycle).
- Microsoft Learn, *Introduction to Foundry IQ (Azure AI Search)* (learn.microsoft.com/azure/search/search-what-is-azure-search) and *Agentic retrieval overview*.
- Microsoft Learn, *Microsoft Agent Framework overview* (learn.microsoft.com/agent-framework).
- Microsoft Learn, *What is Azure AI Content Safety?* (learn.microsoft.com/azure/ai-services/content-safety/overview).
- Microsoft Learn, *Microsoft Copilot Studio overview* (learn.microsoft.com/microsoft-copilot-studio).
- Microsoft, *Transparency notes and Responsible AI standard* (microsoft.com/ai/responsible-ai).
- The AirPure example and the 15 rules are adapted from the author's own *AI Project Playbook*.
