---
title: Choosing and customising models
track: Azure AI Playbook
date: 2026-12-01
summary: How to choose the right model from the Microsoft Foundry catalogue, every way to deploy it, how model routers and versions work, and every way to customise a model (better prompts, SFT, DPO, RFT, LoRA and distillation), with a decision tree for when fine-tuning is worth it.
---

Friday, half past four. The news says that a new model is the best of all, and it takes one line of settings to get it. On Monday morning, something is missing. After this page, you can choose a model with your own tests and run it where your data may go. You can also say when training one is worth the work.

## Learning objectives

After reading this page, you'll be able to:

- Compare models with your own answer key
- Choose a deployment type for your data, traffic and budget
- Use a model router or your own cascade
- Plan for new model versions and retirements
- Decide when fine-tuning or distillation is worth it

## In short

The Foundry catalogue has a very large number of models, and new ones arrive every month. You do not choose the "best" model. You choose the **smallest, cheapest model that passes your answer key**. Then you deploy it the way your **data, traffic and budget** need.

This page covers the whole decision:

- model families and a method to score them;
- every deployment option;
- model routers, versions and retirements;
- **every way to customise** a model, from prompts to fine-tuning and distillation.

> **Related tracks:** Read [RAG and LLM Applications: Ch 2 · RAG vs long context vs fine-tuning: the architect's decision framework](#rag-vs-long-context). Also read [LLMOps and AI Evaluation: Ch 6 · Continuous evaluation in CI/CD, versioning and safe rollouts](#llmops-cicd-gates).

## Words you need

| Word | Simple meaning |
|---|---|
| Model catalogue | The list of all models you can choose from |
| Benchmark | A public test used to compare models |
| Answer key | Your own test inputs with the answers you expect |
| Deployment | Your own named, running copy of a model in Azure |
| Token | A small piece of text. Models count and bill in tokens. |
| Latency | How long you wait for the answer |
| Open-weight model | A model whose files you can download and run yourself |
| Embedding | A list of numbers that shows the meaning of a text |
| Data zone | A group of regions, such as the EU, where data is processed |
| Quota | The most you are allowed to use in a set time |
| PTU | A unit of reserved model capacity |
| Model router | A deployment that picks a model for each request |
| Cascade | Try a small model first, and a large one if checks fail |
| Fine-tuning | Training a model further on your own examples |
| Distillation | A small model learns from the answers of a large one |

## The hook: the leaderboard trap

The AirPure team reads a headline: "New model tops every benchmark!" On Friday afternoon, they move the whole copilot to it.

Friday, 4:30 p.m. A developer changes one line of settings, the deployment name, and goes home. Monday, 9:05: Pankaj's queue is full of forms with an empty order-number box. Kavya is looking at a waiting-time chart that goes up like stairs.

By Monday:

- The ticket form is **a little better** at summaries.
- Order-number extraction became **worse**, because the new model changes `A-55821` into `A55821` to be "helpful".
- The average waiting time **doubled**, and the bill went up by half.
- Nobody can prove any of this, because nobody ran the answer key before the change.

> **Aha!** Public benchmarks measure **someone else's exam**. Your copilot takes **your** exam: Geeta's ticket, your order-number format, your policies. The only ranking that matters is your answer key, run on your data, with your prompt.

## Part 1: The catalogue, a tour of the showroom

The **model catalogue** is the list of models you can use. This part shows its two main groups and how they differ.

The Microsoft Foundry model catalogue is like a car showroom with every brand in one building. The models are in two big groups:

| Group | What it means | Billing and support |
|---|---|---|
| **Foundry Models sold directly by Azure** | Microsoft hosts and sells them. They include Azure OpenAI models and a growing set of others | Billed on your Azure bill, under Microsoft's product terms, with Azure support |
| **Models from partners and community** | Offered by the company that makes the model, through the catalogue (often via Azure Marketplace). Or open-weight models that you host yourself | Terms, licence and support differ between providers. Check the model card (the model's information page) |

**In plain English:** who sells you a model decides who sends the bill, whose terms apply and who helps when it breaks.

"So I point at one and we drive it home?" asks Kavya.

"In a showroom, yes," you say. "Here you may see a model that you cannot deploy in **your** region, deployment type or subscription."

**Model families you will usually see** (these are only examples. Availability changes often and differs by region, so check the catalogue):

| Family | Examples | Typical strengths |
|---|---|---|
| **Azure OpenAI GPT models** | GPT-6.x (for example `gpt-6.2-astra`, `gpt-6.2-sol`), GPT-5.6 (`gpt-5.6-sol`, `-terra`, `-luna`), GPT-5.5 and GPT-5.4, plus mini and nano sizes | Strong at many tasks, with built-in reasoning, structured outputs, tool calling and vision |
| **Reasoning** | Built into the GPT-5.x and GPT-6.x models and controlled with a reasoning-effort setting. The separate OpenAI o-series retired on 2026-11-19 | Logic with many steps, maths, hard policy questions |
| **Microsoft Phi** | Phi small language models | Small and fast. Can run on normal hardware and on devices |
| **Meta Llama** | Llama open-weight models (for example `Llama-4-Maverick`) | Open weights, host it yourself, free to fine-tune |
| **Mistral** | Mistral models (for example Mistral Large, some versions in preview) | Efficient models, strong in European languages |
| **DeepSeek** | DeepSeek reasoning and chat models (for example DeepSeek-V4) | Open-weight reasoning |
| **Cohere** | Command, Embed (`embed-v-4-0`) and Rerank (`Cohere-rerank-v4.0-pro` and `-fast`) models | Search: embeddings and reranking (sorting results by relevance again) |
| **xAI and others** | Grok models (listed on Learn under "SpaceXAI"), Claude models through the partner catalogue, and other partner models | Check each model card |

**The Azure OpenAI models as of December 2026** (this changes every month. Check the models page before you quote it):

| Model | Status | Context window | Notes |
|---|---|---|---|
| **GPT-6.3** (`gpt-6.3-astra`) | Newest top model, released 2026-12-11 | About 1.05M tokens in total (up to 922K in, 128K out) | Reasoning built in. Can work up to 24 hours on one task (experimental). Function tools only on the Responses API |
| **GPT-6.2** (`gpt-6.2-astra`, `gpt-6.2-sol`) | Current, released 2026-11-17 | About 1.05M tokens in total (up to 922K in, 128K out) | Reasoning built in. Function tools only on the Responses API |
| **GPT-6 and GPT-6.1** (`-astra`, `-sol`, `-terra`, `-luna`) | Current | About 1.05M tokens | On some quota levels you must ask for GPT-6 quota |
| **GPT-5.6** (`gpt-5.6-sol`, `-terra`, `-luna`) | Current, released 2026-07-09 | About 1.05M tokens | The named replacement for the retired o-series |
| **GPT-5.5 and GPT-5.4** | Current | About 1.05M tokens (`gpt-5.4-mini` and `-nano`: 400K) | `gpt-5.4-mini` and `-nano` are the small, cheap options |
| **GPT-4.1 series** | Deprecated (being phased out), retires 2027-04-14 | Up to about 1M tokens, less on some deployment types | Do not start new work on it |
| **GPT-4o** | Deprecated: version 2024-05-13 retires 2027-01-14. Versions 2024-08-06 and 2024-11-20 retire 2027-04-14 | 128K in, 16K out | Global and Data Zone Standard deployments upgrade automatically to `gpt-5.1` |
| **o-series** (o1, o3, o3-mini, o3-pro, o4-mini, o3-deep-research) | **Retired on 2026-11-19** | n/a | Move to `gpt-5.6-sol` or `gpt-5.6-terra` |
| **Embeddings:** `text-embedding-3-small` and `-large` | Current. They retire 2028-02-09 (with `text-embedding-ada-002`) | About 8K tokens per input | No newer Azure OpenAI embedding model is listed yet |

> **Watch out!** "Context window" means the **total** space. Input, output and reasoning tokens share it. So you cannot use the maximum input and the maximum output at the same time.

**Edge cases and exceptions:**

- **Preview models** can change or disappear, and usually have no SLA (service promise). They are fine for tests. Keep them out of production.
- **A model "in the catalogue" is not always a model "in your region".** AirPure must keep data in the EU. So it must check the data zone column, not the headline.

> **Boundary check:** a model card says what a model **can** do in general. It does not say whether your data rules allow it, whether your quota fits it, or whether it is good at your tickets.

> **Mini-challenge:** a partner model is first in a public ranking and is cheap per token. Name three things you check before it gets near Geeta's ticket.

<details><summary>Answer</summary>

Check these three:

- its **terms and support** (partner models are billed and supported differently);
- its **region and data zone availability** for EU data;
- its **score on your answer key**, especially strict JSON and the order-number field.

Feature support (structured outputs, tool calling) is also one of the hard requirements.

</details>

> **Watch out!** Model names, versions and regional availability change faster than any tutorial. Treat every name on this page as an **example**, correct as of December 2026. For the real facts, use the catalogue, its model cards, the "models by region" table and the model retirement schedule on Microsoft Learn.

## Part 2: Model kinds, the right tool for each job

**In plain English:** first decide what kind of work each step does. Then decide which brand of model does it.

Before you choose a **model**, choose the **kind** of model. (There is a short introduction in [Chapter 1](#azure-how-ai-thinks).)

| Kind | Job | AirPure step | Relative cost |
|---|---|---|---|
| **Chat (general)** | Read and write text, follow instructions | Fill the ticket form, draft replies | Medium |
| **Reasoning** | Plan and think before answering | "Does this case qualify under three policies that overlap?" | High, slower |
| **Mini / nano** | Same as chat, smaller and faster | Spam check, finding the language, simple routing | Low |
| **Embedding** | Turn text (or images) into vectors (lists of numbers) | Search manuals, find similar tickets | Very low |
| **Reranker** | Sort search results again by relevance | Pick the best 4 of 30 manual chunks | Low |
| **Multimodal** | Read images, sometimes audio | Look at the photo of the cracked case | Medium-high |
| **Audio / realtime** | Speech in and out, with short waiting time | Voice support line | Per minute / per token |
| **Image generation** | Create images | Marketing pictures (not support) | Per image |
| **Specialised services (Foundry Tools)** | One fixed job: OCR (reading text from images), invoices, translation | Read the scanned invoice ([Chapter 5](#azure-beyond-text)) | Per page / per call |

> **Aha!** A real product rarely uses only **one** model. AirPure ends up with five. It has a nano model for spam, a chat model for the form and an embedding model for search. It also has a reranker and a multimodal model for photos. Choosing models is really **choosing a team**.

But people in a team talk to each other, and these models share nothing. Your code carries every fact between them. For example, the multimodal model sees the crack in Geeta's photo. The chat model knows nothing about it until your code tells it. So bugs hide where one step passes work to the next.

> **Boundary check:** the "relative cost" column is for one call. A cheap kind used on **every** ticket (spam check, embeddings) can still cost more than an expensive kind used rarely (the reasoning model on hard policy cases). Multiply by the number of calls before you save.

> **Mini-challenge:** there are 1,400 tickets a day. Which AirPure step should you check more carefully for cost: the reasoning model on 30 hard policy cases a day, or the spam check on every ticket?

<details><summary>Answer</summary>

It depends on how much one call costs compared with the other. So do the multiplication. The spam check runs 1,400 times, the reasoning model 30 times.

Say a reasoning call costs less than about 47 times a spam check. Then the spam check is the bigger line on the bill (1,400 ÷ 30 is about 47).

</details>

## Part 3: How to choose, the scoring method

A fair choice needs a method. This part takes you from your must-have rules to scores on your own data.

> [!IMPORTANT]
> Public leaderboards are only a starting point. Test every candidate on your own answer key.

### Step 1: write down your hard requirements

**The everyday example:** hiring. A CV gets a person onto the short list. A sample task from **your** real work gets the person hired. The right to work in the country is pass or fail, however clever the person is.

These are **pass or fail**.

"This one is first in the ranking, but it isn't offered in the EU data zone," says Kavya. "Can't we give it a few minus points?"

"No," you say. "Our EU tickets may not go there. It's out, however clever it is."

| Requirement | Question | AirPure answer |
|---|---|---|
| **Region and data residency** (where data is allowed to be) | Must data stay in a region or data zone? | EU customers: data stays in the EU data zone |
| **Features** | Structured outputs? Tool calling? Vision? Context length? | Strict JSON schema and tool calling needed |
| **Licence and terms** | Can we use it in a business? Are there limits on use? | Business use allowed |
| **Safety** | Does it work with Foundry guardrails and Content Safety? | Needed |
| **Latency limit** | What is the slowest response we accept? | Form in under 4 seconds at p95 (95 out of 100 calls) |

### Step 2: score the survivors on YOUR answer key

Run your answer key (the same one as in [Prompt engineering](#azure-prompt-engineering)) **several times for each model**. Adjust the prompt fairly for each model. Then fill a table like this (the numbers below are made up to show the method):

| Model (example) | Form accuracy | Not-found handled | p95 latency | Cost per 1,000 tickets | Verdict |
|---|---|---|---|---|---|
| Large GPT model | 97% | 95% | 3.1 s | High | Quality bar |
| Mini GPT model | 95% | 94% | 1.2 s | Low | **Winner for the form** |
| Nano model | 88% | 80% | 0.6 s | Very low | Spam check only |
| Open-weight small model | 91% | 85% | 1.0 s | Depends on hosting | Not worth the ops work here |

**The rule:**

1. Start with a **strong** model. It shows what is possible and sets the quality target.
2. Then try **smaller** models.
3. Pick the **smallest one that meets the target on every important field**, not only on average.

"91% on average," says Pankaj. "That sounds fine to me."

"Which box do you need first when you open a ticket?" you ask.

"The order number. Without it, I can't look up anything."

"Then look at that box alone."

**A real-life worked example: why you check "every field", not the average.** Here is the open-weight model's average of 91%, split by field (illustrative):

| Field | Summary | Product | Order number | Priority | Average |
|---|---|---|---|---|---|
| Open-weight small model | 97% | 96% | **78%** | 93% | 91% |

Almost one order number in four is wrong, and the average hid this. For example, of 50 tickets on Pankaj's list, about 11 would have a wrong order number.

> **Boundary check:** an answer key of 120 tickets cannot show the difference between 95% and 96%. That is one ticket. Treat differences of only a few tickets as equal. Then decide by cost and waiting time.

**Edge cases and exceptions:**

- **Prompts written for one model** make the others look worse. Adjust the prompt fairly for each model, then stop changing it.

### Step 3: weigh the soft factors

| Factor | Why it matters |
|---|---|
| **Cost** | Tokens × price × volume ([Tokens and cost engineering](#azure-tokens-cost)) |
| **Throughput and quota** | Can your deployment handle the busiest number of tickets per minute? |
| **Surrounding tools** | SDK support, Foundry evaluations, tracing |
| **Upgrade path** | Will there be a newer model? How long until this one retires? |
| **Team skills** | Hosting an open model yourself needs GPU and MLOps (running models in production) skills |

### Benchmarks and leaderboards: useful, not decisive

The Foundry portal has **model leaderboards** (ranking lists) **and side-by-side comparisons** on quality, safety, cost and speed. Model cards also show benchmark results. Use them to make a **short list**, never to make the final choice.

| Public benchmarks are good for | Public benchmarks can't tell you |
|---|---|
| Finding which models are good enough to consider | How a model handles **your** formats and unusual cases |
| Comparing basic speed and price | Whether it follows **your** schema and rules |
| Seeing safety test results | How it behaves with **your** retrieved documents |

> **Try this yourself:** pick three models from the catalogue that pass your hard requirements. Run 20 AirPure tickets through each, three times. Is the leaderboard order the same as your order? (Often it is not.)

> **Mini-challenge:** on the form, the mini model scores 95% and the large model 97%. Both meet the target on every field. Kavya asks, "Why not just pay for the best?" What is your answer?

<details><summary>Answer</summary>

Both meet the target. The gap of 2 points is only a couple of tickets on a key of 120 tickets. It gives the business nothing it asked for.

The large model costs more and its p95 waiting time is more than twice as long. Keep the large model as the backup in a cascade, for tickets where the small one fails a check.

</details>

Here is the whole method in one picture, from the showroom to the one model you deploy:

```mermaid
flowchart TB
  cat["Foundry catalogue"] --> short["Shortlist<br/>leaderboards and model cards"]
  short --> hard{"Step 1 · Passes every<br/>hard requirement?"}
  hard -->|"no"| out["Out, however clever it is"]
  hard -->|"yes"| score["Step 2 · Score on your answer key<br/>several runs per model:<br/>a strong model sets the bar,<br/>then try smaller ones"]
  score --> soft["Step 3 · Weigh the soft factors<br/>cost, quota, ecosystem,<br/>upgrade path, team skills"]
  soft --> pick["Pick the smallest model that meets<br/>the bar on every important field"]
```

## Part 4: Deployment options, every way to run a model

A **deployment** is your own named, running copy of a model. This part shows the ways to run and pay for one.

**In plain English:** you choose where it runs, whether you pay per use or reserve capacity, and whether answers come now or overnight.

**The everyday example:** electricity. Standard is the meter where you pay for what you use. Provisioned throughput is a fixed contract for a promised supply, paid even when the lights are off.

Batch is the cheap night price for the washing machine. But the power company never says "try again in 20 seconds". A busy standard deployment does, with a 429.

Choosing a model is half of the decision. **How you deploy it** decides where data is processed, how you pay, and how much traffic you can handle. (The setup steps are in [Chapter 2](#azure-workbench).)

### 4.1 Where the request is processed

| Option | How it works | Best for | Watch out |
|---|---|---|---|
| **Global** | Requests can be processed in any Azure region that has capacity | Highest availability and quota, usually the best price | Data may be processed outside your geography (stored data stays in your chosen region) |
| **Data zone** (for example EU or US) | Processing stays inside a fixed zone | Rules about where data goes, at zone level | Fewer models and regions than global |
| **Regional** | Processing in one chosen region | Strict rules to stay in one region | Lowest capacity. You are more likely to reach limits |

### 4.2 How you pay

"I'd reserve capacity for everything," says Kavya. "Then it's always fast."

"You'd also pay for it at three in the morning, when almost nobody writes," you say. "Read the last column first. Every way of paying has a catch."

| Option | How it works | Best for | Watch out |
|---|---|---|---|
| **Standard (pay per token)** | Pay for the tokens you use, within a quota (tokens per minute) | Most apps, traffic that changes | Capacity is shared, so waiting time changes at busy times. 429 errors when you go over quota |
| **Batch** | Send a file of requests. Results come within a time window (usually up to 24 hours), at a lower price | Nightly sorting again, testing in bulk, processing old data | Not for anything a user is waiting for |
| **Provisioned throughput (PTU)** | Reserve capacity and pay per hour (you can also reserve for longer) | Steady, high traffic that needs fast answers | You pay for capacity even if you do not use it. Choose the size from real data |
| **Serverless API (partner and open models)** | Pay per token for models that the provider hosts through Foundry | Trying partner models without your own servers | Terms and regions differ for each model |
| **Managed compute** | The model runs on VMs/GPUs used only by you, billed per hour | Open-weight and custom models, full control | You manage scaling. Quota is counted in GPUs. Unused time still costs money |
| **Developer tier (fine-tuned models)** | Cheap hosting to test fine-tuned models, where offered | Testing a fine-tuned model before production | No production SLA. Deployments may be removed automatically. Check the current rules |

### 4.3 On the device or at the edge

For example, a technician in a cellar without internet still wants to ask the manual. Then the model must be on the laptop.

| Option | How it works | Best for | Watch out |
|---|---|---|---|
| **Foundry Local** | Run chosen small models on your own device or server, through an endpoint that works like OpenAI's | Use without internet, data that must stay on the device, development with no cloud cost | Small models only. You manage updates. Check current status and supported hardware |
| **Containers / your own hosting** | Package an open model yourself | Places with no network connection (air-gapped) or special setups | You do all the operations work |

### How to choose a deployment

```mermaid
flowchart TB
  Q1{"Is a user waiting<br/>for the answer?"}
  Q1 -->|"no"| BATCH["Batch deployment<br/>cheapest for bulk work"]
  Q1 -->|"yes"| Q2{"Must processing stay<br/>in a region or zone?"}
  Q2 -->|"zone is enough"| DZ["Data zone deployment"]
  Q2 -->|"one region"| REG["Regional deployment"]
  Q2 -->|"no restriction"| GL["Global deployment"]
  DZ --> Q3{"Steady high traffic,<br/>strict latency?"}
  REG --> Q3
  GL --> Q3
  Q3 -->|"yes, measured"| PTU["Provisioned throughput<br/>plus standard for overflow"]
  Q3 -->|"no or not yet known"| STD["Standard pay per token"]
```

> **Real-world scenario:** AirPure does three things:
>
> - It runs the live ticket form on a **data zone standard** deployment (EU customers).
> - Every Sunday night, it scores last month's tickets again with a **batch** deployment.
> - It moves the form to **provisioned throughput** only after three months of traffic data show a steady base load. Traffic above the reserved amount goes to standard.

**A real-life worked example: where each ticket goes.** After three months of data, AirPure's traffic looks like this (illustrative):

| Time | Tickets per hour | Served by |
|---|---|---|
| Overnight | 50 | Standard (the reservation would sit idle) |
| Weekday daytime | 300, steady | Provisioned throughput, sized for this base |
| Monday 9–11 a.m. peak | 900 | Provisioned for the first 300, standard for the overflow |
| Sunday night re-scoring | 40,000 in one file | Batch |

If you reserve for the Monday peak, you pay for unused capacity most of the week. For the maths, see [Provisioned vs pay-as-you-go, the break-even](#azure-tokens-cost/h-part-5-provisioned-vs-pay-as-you-go-the-break-even).

> **Boundary check:** provisioned throughput promises **capacity**, not **quality**. It works only if you size it from measured tokens per minute. Too small, and traffic still overflows. Too big, and you pay for unused hours.

**Edge cases and exceptions:**

- **429 on standard.** Obey `Retry-After`. Then send the call to another deployment through API Management. Do not keep hitting the same one.
- **Global processing** may happen outside your geography, even though stored data stays in place. For EU data, this alone can rule it out.

> **Mini-challenge:** AirPure adds a nightly job that reads 40,000 old tickets again for a new report. Someone suggests putting it on the provisioned deployment "because it is free at night". Is that a good idea?

<details><summary>Answer</summary>

Only if the reserved capacity really is unused at night and the job cannot run into Monday's peak. Batch is usually cleaner: it is cheaper, there is no risk to live traffic, and nobody is waiting.

</details>

## Where models run, at a glance

Start at "Your app" and follow the arrows. Every call to a model in the cloud goes through one door, and only Foundry Local stays outside. Every box with an icon is a real Azure service, shown with Microsoft's official architecture icon. Click **Enlarge** to see it full screen.

```mermaid
flowchart TB
  APP["Your app"] --> GW["API Management<br/>one entry point for every model"]
  subgraph FOUNDRY["Microsoft Foundry"]
    SD["Foundry Models<br/>sold directly by Azure: serverless or provisioned"]
    PM["Partner and community models<br/>serverless API"]
    FT["Fine-tuned deployment<br/>your own customised model"]
    CS["Content Safety<br/>filters on every deployment"]
  end
  GW --> SD
  GW --> PM
  GW --> FT
  SD --- CS
  GW --> ML["Azure Machine Learning<br/>managed compute for open models on your own GPUs"]
  EDGE["Foundry Local<br/>on-device and offline"] -.->|"same app code"| APP
```

## Part 5: Model routers vs your own cascade

**Routing** sends each request to the cheapest model that can handle it. This part compares Azure's router with your own code.

**The everyday example:** a nurse who sorts patients at a hospital. Most patients see the nurse practitioner. The few who fail the checks go to the senior doctor.

But the nurse sees the signs before treatment. A cascade usually learns that a ticket was hard only **after** the small model has tried. So those tickets pay twice.

Most tickets are easy. A few are hard. Why pay the price of a big model for all of them?

| Option | How it works | Best for | Watch out |
|---|---|---|---|
| **Foundry model router** | You deploy a router as if it were one model. For each request it picks a real model from a pool (OpenAI, Anthropic, Microsoft AI, xAI, DeepSeek, Meta and others). Routing modes: **Balanced** (the default: the cheapest model within about 1–2% of the best quality), **Quality** and **Cost**. The `model` field in the response names the model that answered | Mixed traffic when you have no time to build routing yourself | Version `2025-11-18` is GA (generally available). Auto mode, per-request controls and session affinity (keeping one conversation on one model) are still preview. The real context window is the **smallest** in the pool. It routes on text only. It silently removes settings that the chosen model does not support. Not in Azure Government |
| **Your own cascade** | Code tries a small model first. It moves to a bigger one on a **measured** signal (a field abstained, a check failed, low agreement) | When you need routing you can predict and audit | You build and look after it ([Chapter 4](#azure-agents), [Chapter 6](#azure-production)) |
| **Rule-based routing** | Code picks the model from known facts (ticket length, language, channel) | Clear, simple splits | Rules become out of date as traffic changes |
| **API Management load balancing** | The gateway spreads calls for the **same** model over several deployments and regions | More capacity and reliability, not quality routing | Does not choose between model sizes |

```mermaid
flowchart TB
  T["Incoming ticket"] --> S["Small model<br/>fills the form"]
  S --> C{"Code checks:<br/>every quote found?<br/>no field abstained?"}
  C -->|"pass"| OUT["Use the small model's answer"]
  C -->|"fail"| BIG["Large model<br/>tries again"]
  BIG --> OUT2["Use the large model's answer<br/>or send to a human"]
```

> **Aha!** A cascade moves to the big model only on **evidence that your code checks**. It never does this because the small model says "I'm not sure". That is why the FOUND / ABSTAINED design and quote checks from [Chapter 1](#azure-how-ai-thinks) are so useful: they are also the routing signal.

**A real-life worked example.** Say 88% of AirPure's 1,400 daily tickets pass the small model's checks. A large-model call costs ten times as much as a small one (illustrative ratio, counted in "small-call units"):

| | All large | Cascade |
|---|---|---|
| Small-model calls | 0 | 1,400 |
| Large-model calls | 1,400 | 168 (the 12% that fail checks) |
| Cost in small-call units | 14,000 | 1,400 + 1,680 = 3,080 |
| Latency for escalated tickets | One large call | Small call **plus** large call |

This costs about a fifth as much. The price is slower answers on one ticket in eight.

> **Boundary check:** a cascade is only as good as its checks. A wrong answer that the checks miss never goes to the big model. So also have people review samples of tickets that passed.

**Edge cases and exceptions:**

- **The router tells you what it did. It makes no promise.** Log the `model` field of each response. If not, you cannot explain a change in behaviour.

> **Mini-challenge:** "the small model says its confidence is low" is a bad signal to move to the big model. "The quote for `orderNumber` is not in the ticket" is a good one. Why?

<details><summary>Answer</summary>

A confidence that the model reports about itself is only more generated text, from the same process that may be wrong. A failed quote check is evidence that your code checked by itself. Move to the big model based on checks, never on what the model thinks of itself.

</details>

## Part 6: Versions, upgrades and retirements

"We tested it, it works. Why touch it again?" asks Kavya. "Because it has an end date," you say.

> [!CAUTION]
> A retired model stops answering. Note the dates for every model you use and test the replacement early.

**In plain English:** every model version has an end date. Plan for it, as you would for a supplier who stops making a part.

**The everyday example:** a car part that is no longer made. First, the dealer stops taking new car orders with that part (deprecation). Later, the spare parts run out (retirement). But the old part keeps working in your car. A retired model stops answering on that day.

Every model version has a **deprecation date** (no new deployments) and a **retirement date** (it stops working). Microsoft publishes these on the **model deprecations and retirements** pages.

| Setting / practice | What it does | Recommendation |
|---|---|---|
| **Fix (pin) the model version** in your deployment | The model does not change under you | Fix it in production |
| **Version update policy** | Choose: update automatically to the default version, upgrade only when the current version expires, or no automatic upgrade | Avoid silent automatic updates in production. Plan upgrades yourself |
| **Retirement calendar** | Know your dates | Put the retirement date of every production model in the team calendar |
| **Upgrade through the eval gate** (a quality check before release) | Run the answer key on the new version before you change | Required ([Chapter 6](#azure-production)) |
| **Blue-green deployments** | Deploy the new version next to the old one, and move traffic slowly | Use for every model upgrade |

> **War story:** On 2026-11-19, every OpenAI o-series model (o1, o3, o3-mini, o3-pro, o4-mini and o3-deep-research) retired on Azure. Calls to those deployments stopped working.
>
> - Teams with the date in their calendar had already moved to `gpt-5.6-sol` or `gpt-5.6-terra` through the eval gate.
> - GPT-4o and GPT-4.1 are next. They are deprecated, and retire in January and April 2027.
> - Some GPT-4o deployments on Global and Data Zone Standard **upgrade automatically** to `gpt-5.1`.
>
> An automatic upgrade that you did not plan still changes behaviour.

> **Watch out!** A version upgrade **changes behaviour**, just like editing the prompt. The new version may be better on average and worse on your order-number field. Treat it like any other change: measure, compare, keep it or go back.

**Edge cases and exceptions:**

- **Deprecation hurts before retirement.** You cannot make new deployments. So a disaster recovery plan that says "deploy the same model in another region when needed" fails months early. Create the backup deployment in advance.
- **Fine-tunes follow their base model's dates.** A fine-tune built on GPT-4o or GPT-4.1 needs a plan to train again before 2027.

> **Boundary check:** fixing a version protects you from **surprise** changes, not from **retirement**. A fixed model still stops working on its retirement date. It only means that you choose when to move before that date.

> **Mini-challenge:** a GPT-4o deployment on Data Zone Standard upgrades automatically to `gpt-5.1` overnight. Accuracy looks fine on the dashboard. What do you still do?

<details><summary>Answer</summary>

Run the full answer key anyway, field by field, because dashboard averages hide drops in single fields. Then update the model choice record. Set the version update policy on purpose.

</details>

### When a whole service or feature retires

A retirement is usually a row of dates, not one. First new customers are blocked, then some features stop, and at last the whole service ends. So something may already be broken before the final date.

Plan it like this.

1. **Read the official retirement page** and write down every date.
2. **Find your use.** Search your code, templates and logs. Ask which callers still send traffic.
3. **Find what has already stopped.** For example, Azure Front Door (classic) took no new profiles from April 2025, long before its retirement on 31 March 2027.
4. **Move the riskiest parts first,** such as certificates, sign-in and anything customers see.
5. **Test beside the old one,** then switch, with a way back while the old one still runs.

A packaged feature needs one more step. One setting may have done many jobs for you: splitting documents, searching, filtering by user rights, adding citations. When it goes, you own each job. List them before you pick the new design.

For example, a chat feature searched your files with one option in the request (for illustration). The new design needs indexing, search, a permission filter and citation code. The permission filter is the easy one to forget. Without it, people may read documents that they must not see.

Test the old and new answers with the same questions, and test with two users who have different rights. After an emergency, start with a smaller working version that keeps security. Add the rest later.

## Part 7: The customisation ladder, every option

When the model is not good enough, there are seven ways to make it better. **Go up only as far as your measurements force you.**

```mermaid
flowchart TB
  P["1 · Better prompt<br/>clearer rules, structured outputs"]
  F["2 · Few-shot examples<br/>static or dynamic"]
  R["3 · RAG<br/>give it your facts"]
  T["4 · Tools<br/>exact data and calculations"]
  FT["5 · Fine-tuning<br/>SFT, DPO, RFT, LoRA"]
  D["6 · Distillation<br/>big model teaches small model"]
  S["7 · Train from scratch<br/>almost never"]
  P --> F --> R --> T --> FT --> D --> S
```

| Step | Fixes | Cost to try | Time to change | AirPure example |
|---|---|---|---|---|
| **1 · Prompt** | Unclear task, wrong format | Very low | Minutes | Add the "two order numbers → ABSTAINED" rule |
| **2 · Few-shot** | Unclear borderline cases | Low | Minutes | 3 priority examples |
| **3 · RAG** | Missing or changing **knowledge** | Medium | Days | Answer from the manual and policies |
| **4 · Tools** | Exact data, maths, actions | Medium | Days | `lookup_order`, not guessing |
| **5 · Fine-tuning** | Behaviour, style, narrow skills used very often | Medium-high | Weeks | Ticket intent (what the customer wants) on a small model |
| **6 · Distillation** | Big-model quality at small-model cost | Medium-high | Weeks | Mini model trained on checked labels from a large model |
| **7 · From scratch** | Truly special subjects with huge amounts of data | Very high | Months | Not AirPure. Not most companies |

> **Aha!** Steps 1 to 4 change **what the model sees**. Steps 5 to 7 change **the model itself**. Changing what it sees is cheaper and faster, can be undone in seconds, and gives you citations. So it comes first.

> **Boundary check:** the ladder is ordered by cost and by how easy it is to undo, not by power. Fine-tuning cannot fix a missing fact. Choose the step that matches the **kind** of failure (Part 11).

## Part 8: Fine-tuning, every type explained

**In plain English:** fine-tuning changes the model's own weights (its inner numbers) using your examples. Then it behaves differently without being told each time.

**The everyday example:** training a new chef.

- SFT: the chef copies your recipe cards exactly.
- DPO: you show two plates and say "this one, not that one".
- RFT: a food critic scores every dish, and the chef learns to please the critic.

But a chef can ask why. A model learns only from the examples or the grader (scorer), including their mistakes. For example, if 20 of your training tickets have the wrong intent, the model learns those 20 too.

Microsoft Foundry offers several methods. **Which methods are available depends on the model and region.** So check the current fine-tuning table on Microsoft Learn before you plan anything.

Most older fine-tuning guides use the GPT-4o and GPT-4.1 families. These are now deprecated, so a fine-tune built on them has a retirement date too. It is not confirmed here which GPT-5.x and GPT-6.x models accept which methods. Check the current docs.

| Type | How it works | Training data | Best for | Watch out |
|---|---|---|---|---|
| **SFT** (supervised fine-tuning) | Learns to copy ideal answers | Pairs of prompt + ideal answer | Format, style, narrow sorting or extraction | It copies your mistakes too. Data quality matters most |
| **DPO** (direct preference optimization) | Learns which of two answers is **preferred** | Prompt + preferred answer + rejected answer | Tone, helpfulness, "this reply is better than that one" | Needs real preference pairs, usually from human reviews |
| **RFT** (reinforcement fine-tuning) | The model writes answers, a **grader** scores them, and the model learns to score higher | Prompts + a grader (exact match, text check, grading by a model or by code) | Reasoning tasks with answers you can check | Fewer models support it. Designing a grader is hard. A bad grader teaches bad habits |
| **LoRA / adapters** (open models) | Trains small added weights, not the whole model | Same as SFT | Open-weight models on managed compute. Many versions of one base model | You must host and run it yourself |
| **Vision fine-tuning** | SFT with images in the examples | Pairs of image + text | Sorting product photos into your own categories | Image data needs a privacy review. Check that the model supports it |

> **Boundary check:** fine-tuning teaches **behaviour**, not **facts you can cite**. It also keeps the knowledge as it was at training time. When the policy changes, a fine-tuned answer stays wrong until you train again.

### Training and hosting options

| Option | How it works | Best for |
|---|---|---|
| **Serverless (managed) training** | Foundry runs the training. You pay for the training job | Azure OpenAI and chosen models. No GPUs to manage |
| **Managed compute training** | Training runs on GPU machines that you set up | Open-weight models, your own training methods, LoRA |

### Preparing the data

Azure OpenAI fine-tuning uses **JSONL**: one example on each line.

**SFT example (one line, shown wrapped):**
```json
{"messages": [
  {"role": "system", "content": "Classify the AirPure ticket into one intent."},
  {"role": "user", "content": "Second time the fan rattles!! I want a replacement."},
  {"role": "assistant", "content": "replacement_request"}
]}
```

**DPO example (one line, shown wrapped):**
```json
{"input": {"messages": [
   {"role": "system", "content": "Draft a first reply for the agent to review."},
   {"role": "user", "content": "Second time the fan rattles!! I want a replacement."}]},
 "preferred_output": [{"role": "assistant", "content": "Hi Geeta, I'm sorry the fan is rattling again. ..."}],
 "non_preferred_output": [{"role": "assistant", "content": "We will send a replacement tomorrow!"}]}
```

| Data rule | Why |
|---|---|
| **Quality is more important than amount** | 200 carefully checked examples are better than 5,000 messy ones |
| **Start small** | The service needs a minimum number of examples (check the docs). Many teams see gains from about 50–100 very good examples, and add more later |
| **Cover borderline and "none" cases** | The model learns only what it sees |
| **Same format as production** | Train on exactly the system message and input layout that you will use live |
| **Keep an eval set aside** | 10–20% of examples that you **never** use for training |
| **Remove private data** | Training data can appear in outputs. Remove it or make up replacement data |
| **Give the dataset a version** | So you can repeat and compare runs |

**A real-life worked example.** AirPure's intent classifier starts with 600 tickets checked by agents (illustrative). The team keeps 120 (20%) aside and never trains on them. The other 480 become training and validation (checking) files. They make sure "none of these" and "safety concern" tickets are in **both** sets. If a rare intent is missing from the set kept aside, you cannot measure it.

**Edge cases and exceptions:**

- **The same ticket in both sets.** A ticket in both training and test data makes the score too high. Remove duplicates before you split the data.
- **A changed system message** in production silently removes the gain. Train and run with the same layout.

```python
# Shape only: check names against the SDK version you install.
train = client.files.create(file=open("intent_train.jsonl", "rb"), purpose="fine-tune")
valid = client.files.create(file=open("intent_valid.jsonl", "rb"), purpose="fine-tune")

job = client.fine_tuning.jobs.create(
    model="<base-model-name-from-the-fine-tuning-table>",
    training_file=train.id,
    validation_file=valid.id,
    # method={"type": "dpo", ...} for preference tuning, where supported
)
print(job.id, job.status)
```

### Training and hosting costs

| Cost | How it's billed (check current pricing) |
|---|---|
| **Training** | Per training token or per training hour, depending on the model and method |
| **Hosting** | Fine-tuned deployments usually have an **hourly hosting fee**, even when not used, plus token charges |
| **Developer tier** | Cheaper short-term hosting to test fine-tunes, where offered |
| **Your team's time** | Preparing data and testing are usually the biggest cost |

"It's Sunday, nobody writes to us, and the model costs money?" asks Kavya.

"Yes. It's like rent," you say. "You pay for the room, even when nobody is in it."

> **Watch out!** The hosting fee is the common surprise. A fine-tuned model with 200 requests a day can cost more than prompting a base mini model for the same traffic. Do the maths in [Tokens and cost engineering](#azure-tokens-cost) **before** you train.

### Evaluate the fine-tune fairly

Compare three options on the set you kept aside, with several runs each:

| Contender | Why include it |
|---|---|
| **Base model + your best prompt** | The fine-tune must beat this, or it is not worth the cost |
| **Base model + few-shot** | Often closes most of the gap for free |
| **Fine-tuned model** | The one you are testing |

"We trained for weeks. Of course we use it now," says a second developer.

"Only if it beats the good prompt," you say. "The weeks are gone in both cases. The hosting fee keeps coming, hour after hour."

Check every field, the "not found" cases, waiting time and **total monthly cost** (with hosting). Keep the fine-tune only if it wins on the numbers that matter.

> **Mini-challenge:** on the set kept aside, the fine-tune scores 96% and the base model plus few-shot scores 95%. The fine-tune gets 200 requests a day and has an hourly hosting fee. Do you keep it?

<details><summary>Answer</summary>

Almost certainly not. One point is about one ticket in a hundred, probably just noise. The hosting fee is paid day and night, for little traffic. Few-shot on the base model wins on total monthly cost, and it is easier to undo.

</details>

## Part 9: Distillation, the apprentice learns from the master

**Distillation** means using a big, expensive model as the **teacher** and training a small, cheap model as the **student**.

```mermaid
flowchart TB
  A["1 · Run real tickets through<br/>the large model with your best prompt"]
  B["2 · Store the completions<br/>with metadata, where supported"]
  C["3 · People check and correct<br/>a sample, drop bad answers"]
  D["4 · Fine-tune a small model<br/>on the checked examples"]
  E["5 · Evaluate the student<br/>against the teacher on held-out data"]
  F["6 · Deploy the student,<br/>keep the teacher as the cascade fallback"]
  A --> B --> C --> D --> E --> F
```

Azure OpenAI can **store completions** (the model's answers, for supported models and regions). You can then build distillation and evaluation datasets from real traffic. Check current availability. Remember that stored completions contain **content**, so your privacy rules apply to them.

A real apprentice can become better than the master. A student model usually reaches only the teacher's level, with the same weak spots.

> **Boundary check:** distillation needs a task that is **narrow and does not change**, and **high volume**. If the task changes every month or traffic is low, the training and hosting work will not pay for itself.

> **Real-world scenario:** AirPure's intent classifier runs on a large model for 50,000 tickets a day. The team stores a month of completions. Agents correct 2,000 of them. Then the team fine-tunes a mini model. The student matches the teacher on 12 of 13 intents. For the 13th ("safety concern"), a cascade sends tickets with low agreement back to the large model and to a person.

## Part 10: When NOT to fine-tune

"The copilot doesn't know our new return rule," says Kavya. "Let's train it."

"And when the rule changes again next month?" you ask.

"Then we train it again." Kavya thinks for a moment. "No. Then we should just let it read the rule."

That is the first row. Find your own situation on the left before anybody prepares training data.

| Situation | Better option |
|---|---|
| The model does not know your products, prices or policies | **RAG** ([Chapter 3](#azure-rag-search)) |
| Facts change every week | **RAG** or **tools** |
| You have not tried structured outputs and a good prompt | **Prompt** ([Prompt engineering](#azure-prompt-engineering)) |
| You have only a small number of good examples (less than a few dozen) | **Few-shot** |
| You need exact numbers or live data | **Tools** ([Chapter 4](#azure-agents)) |
| You want it to be "safer" | **Guardrails and Content Safety** ([Chapter 6](#azure-production)) |
| You cannot measure the result | **Build the answer key first** |

## Part 11: The decision tree

Take the questions in this order. For example, "it doesn't know the AirPure 400" ends at the very first one.

```mermaid
flowchart TB
  START["The model isn't good enough<br/>on your answer key"]
  Q1{"Is the problem<br/>missing or changing facts?"}
  Q2{"Is it exact data,<br/>maths or actions?"}
  Q3{"Have you tried a clear prompt,<br/>structured outputs and few-shot?"}
  Q4{"Is the task narrow and stable,<br/>with hundreds of checked examples?"}
  Q5{"Is cost or latency<br/>the main problem?"}
  RAG["Use RAG"]
  TOOLS["Use tools"]
  PROMPT["Improve the prompt first"]
  WAIT["Collect and label more data,<br/>stay with prompting"]
  DIST["Distil into a small model"]
  FT["Fine-tune: SFT first,<br/>DPO or RFT if needed"]
  START --> Q1
  Q1 -->|"yes"| RAG
  Q1 -->|"no"| Q2
  Q2 -->|"yes"| TOOLS
  Q2 -->|"no"| Q3
  Q3 -->|"no"| PROMPT
  Q3 -->|"yes"| Q4
  Q4 -->|"no"| WAIT
  Q4 -->|"yes"| Q5
  Q5 -->|"yes"| DIST
  Q5 -->|"no, quality or style"| FT
```

> **Mini-challenge:** use the tree for two complaints from Kavya. (a) "The copilot does not know about the AirPure 400 we released last week". (b) "Replies are correct but too formal, and we have 3,000 replies approved by agents".

<details><summary>Answer</summary>

(a) The facts are missing and changing, so use **RAG**, at the first question.

(b) It is not about facts or exact data. Say you have already tried a clear prompt and few-shot. The task is narrow, you have many checked examples, and the problem is style, not cost. So **fine-tune**. DPO fits well if reviewers can say which of two replies they prefer.

</details>

## Part 12: A model-choice record

Write down every model decision, like an architecture decision record. You will be glad you did on the day the model retires.

```text
# Model decision: AirPure ticket form

Date: 2026-12-01
Step: fill the ticket form (structured output)
Hard requirements: EU data zone, strict JSON schema,
  p95 < 4 s
Candidates tested: large GPT model, mini GPT model,
  nano model (3 runs x 120 tickets each)
Result: mini model met the bar on all fields;
  large model kept as cascade fallback
Deployment: data zone standard; batch for Sunday
  re-scoring
Version policy: pinned; no auto-upgrade; retirement date
  in team calendar
Revisit when: new mini version released, monthly volume
  doubles, or accuracy drops below 95%
```

## Mini-challenges

> **Mini-challenge 1:** list every AI step in the AirPure copilot (spam check, form, search, rerank, photo check, reply draft). For each one, choose a model **kind** and a **deployment option**. Give one sentence to explain each choice.

<details><summary>Answer</summary>

- Spam: **nano**, data zone standard (cheap, runs on every ticket).
- Form: **mini**, data zone standard. Provisioned when traffic is steady.
- Search: an **embedding** model.
- Rerank: a **reranker**, if it is offered in the EU zone.
- Photo: **multimodal**.
- Reply: **mini** at a higher temperature.
- Sunday scoring again: **batch**.

</details>

> **Mini-challenge 2:** you have 10,000 old tickets labelled by agents, and the intent classifier costs too much on a large model. Plan a distillation project. How many examples will you check by hand? What is your set kept aside? What result would make you keep the student?

<details><summary>Answer</summary>

- Check a sample by hand that includes every intent (AirPure checked 2,000). This is a stratified sample: a share from each group.
- Keep 10 to 20% aside, and never train on it.
- Keep the student if it matches the teacher on every intent that matters, including rare ones, and the total monthly cost (with hosting) is lower.
- Send the intents it gets wrong back to the teacher.

</details>

> **Mini-challenge 3:** a new model version is announced, and your current version retires in 90 days. Write the upgrade plan step by step. Include the eval gate and how you will move traffic.

<details><summary>Answer</summary>

1. Deploy the new version next to the old one.
2. Run the answer key several times, field by field.
3. Adjust the prompt if needed, and run it again.
4. Move a small share of traffic. Watch quality and waiting time.
5. Then move more in steps, with a way to go back at once.
6. Update the model choice record.
7. Remove the old deployment well before day 90.

</details>

> **Mini-challenge 4:** design an RFT grader for "can this order get a free replacement?" What makes a grader that the model cannot cheat?

<details><summary>Answer</summary>

- Calculate the true answer in **code** from structured facts (order date, delivery date, policy rules).
- Score the model's final decision by exact match. Give part marks only for a correct reason code.
- Do not reward long or confident wording.
- Include hard borderline cases (day 30, day 31) in balanced numbers.

</details>

### Check yourself

1. Why is "the smallest model that passes the answer key" a better rule than "the top model on the leaderboard"?
2. When would you choose a data zone deployment over a global one?
3. What's the difference between SFT and DPO training data?
4. Why might a fine-tuned model cost more than a base model for the same traffic?
5. What signal should a cascade use to escalate, and what signal should it never use?

<details><summary>Answers</summary>

1. The leaderboard is someone else's exam. The answer key is yours. "Smallest that passes" also wins on cost and waiting time.
2. When rules say processing must stay inside a zone, as for AirPure's EU customers.
3. SFT pairs a prompt with one ideal answer. DPO pairs a prompt with a preferred answer and a rejected answer.
4. The hourly hosting fee is paid even when the model is not used. With little traffic, the fee is shared by few requests.
5. Move to the big model based on checks that your code does (quotes, abstentions). Never use the confidence that the model reports about itself.

</details>

## Summary

- Choose the smallest model that passes your answer key.
- Pick the deployment type from your data rules, traffic and budget.
- Plan for retirements and test new versions before you switch.
- Try a better prompt, examples and RAG before fine-tuning.
- Record each model decision and why you made it.

## Next steps

- [Prompt engineering and optimization](#azure-prompt-engineering)
- [Tokens and cost engineering](#azure-tokens-cost)
- [Chapter 6 · Production-ready and bulletproof](#azure-production)

## Sources

- Microsoft Learn: [What is Microsoft Foundry?](https://learn.microsoft.com/en-us/azure/foundry/what-is-foundry)
- Microsoft Learn: Foundry Models overview (models sold directly by Azure; models from partners and community)
- Microsoft Learn: [Endpoints for Microsoft Foundry Models](https://learn.microsoft.com/en-us/azure/foundry/foundry-models/concepts/endpoints)
- Microsoft Learn: Deployment types for Azure OpenAI in Foundry Models (global, data zone, regional, batch, provisioned)
- Microsoft Learn: Provisioned throughput concepts
- Microsoft Learn: [Foundry Models sold directly by Azure](https://learn.microsoft.com/en-us/azure/foundry/foundry-models/concepts/models-sold-directly-by-azure) (model line-up, context windows and embedding limits, checked December 2026)
- Microsoft Learn: [Model router in Microsoft Foundry](https://learn.microsoft.com/en-us/azure/foundry/openai/concepts/model-router)
- Microsoft Learn: [Azure OpenAI model retirement schedule](https://learn.microsoft.com/en-us/azure/foundry/openai/concepts/model-retirement-schedule); model version update policies
- Microsoft Learn: [Fine-tuning in Microsoft Foundry](https://learn.microsoft.com/en-us/azure/foundry/fine-tuning/overview)
- Microsoft Learn: [Manage fine-tuning costs in Microsoft Foundry](https://learn.microsoft.com/en-us/azure/foundry/fine-tuning/cost-management?view=foundry-classic)
- Microsoft Learn: Direct preference optimization; reinforcement fine-tuning; vision fine-tuning (Azure OpenAI)
- Microsoft Learn: Stored completions and distillation (Azure OpenAI)
- Microsoft Learn: Model leaderboards and benchmarks in the Foundry portal
- Microsoft Learn: Foundry Local overview
- Hu et al. (2021), "LoRA: Low-Rank Adaptation of Large Language Models"
- Rafailov et al. (2023), "Direct Preference Optimization: Your Language Model is Secretly a Reward Model"
- Hinton, Vinyals and Dean (2015), "Distilling the Knowledge in a Neural Network"
- Microsoft Learn: [Azure Front Door (classic) retirement FAQ](https://learn.microsoft.com/en-us/azure/frontdoor/classic-retirement-faq)
