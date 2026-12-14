---
title: Choosing and customising models
track: Azure AI Playbook
date: 2026-12-01
summary: How to pick the right model from the Microsoft Foundry catalogue, every way to deploy it, how model routers and versions work, and every option for customising a model, from better prompts to SFT, DPO, RFT, LoRA and distillation, with a decision tree for when fine-tuning is worth it.
---

## In short

The Foundry catalogue has a huge number of models, and new ones arrive every month. You don't pick the "best" model. You pick the **smallest, cheapest model that passes your answer key**, deployed the way your **data, traffic and budget** need. This page covers the whole decision: model families, a scoring method, every deployment option, model routers, versions and retirements, and **every way to customise** a model, from prompts to fine-tuning and distillation.

> **Related tracks:** [RAG and LLM Applications: Ch 2 · RAG vs long context vs fine-tuning: the architect's decision framework](#rag-vs-long-context); [LLMOps and AI Evaluation: Ch 6 · Continuous evaluation in CI/CD, versioning and safe rollouts](#llmops-cicd-gates).

## The hook: the leaderboard trap

The AirPure team reads a headline: "New model tops every benchmark!" They switch the whole copilot to it on Friday afternoon.

Friday, 4:30 p.m. A developer changes one line of config, the deployment name, and heads home. Monday, 9:05: Sameer's queue is full of forms whose order-number box is empty, and Nandini is staring at a latency chart that looks like a staircase.

By Monday:

- The ticket form is **slightly better** on summaries.
- Order-number extraction **dropped**, because the new model "helpfully" reformats `A-55821` as `A55821`.
- Average latency **doubled**, and the bill went up by half.
- Nobody can prove any of this, because nobody ran the answer key before switching.

> **Aha!** Public benchmarks measure **someone else's exam**. Your copilot sits **your** exam: Priya's ticket, your order-number format, your policies. The only leaderboard that matters is your answer key, run on your data, with your prompt.

## Part 1: The catalogue, a tour of the showroom

The Microsoft Foundry model catalogue is like a car showroom with every make in one building. The models fall into two big groups:

| Group | What it means | Billing and support |
|---|---|---|
| **Foundry Models sold directly by Azure** | Microsoft hosts and sells them, including Azure OpenAI models and a growing set of others | Billed on your Azure bill, under Microsoft's product terms, with Azure support |
| **Models from partners and community** | Offered by the model's provider through the catalogue (often via Azure Marketplace), or open-weight models you host yourself | Terms, licence and support vary by provider; check the model card |

**In plain English:** who sells you a model decides who bills you, whose terms apply and who answers when it breaks.

Where the showroom analogy breaks: in a showroom every car is ready to drive away. In the catalogue, a model you can see may not be deployable in **your** region, deployment type or subscription.

**Model families you'll typically meet** (examples only; availability changes often and varies by region, so check the catalogue):

| Family | Examples | Typical strengths |
|---|---|---|
| **Azure OpenAI GPT models** | GPT-6.x (for example `gpt-6.2-astra`, `gpt-6.2-sol`), GPT-5.6 (`gpt-5.6-sol`, `-terra`, `-luna`), GPT-5.5 and GPT-5.4, plus mini and nano sizes | Strong all-rounders with built-in reasoning, structured outputs, tool calling, vision |
| **Reasoning** | Built into the GPT-5.x and GPT-6.x models and controlled with a reasoning-effort setting. The separate OpenAI o-series retired on 2026-11-19 | Multi-step logic, maths, tricky policy questions |
| **Microsoft Phi** | Phi small language models | Small, fast, can run on modest hardware and on devices |
| **Meta Llama** | Llama open-weight models (for example `Llama-4-Maverick`) | Open weights, self-hosting, fine-tuning freedom |
| **Mistral** | Mistral models (for example Mistral Large, some versions in preview) | Efficient models, strong European language coverage |
| **DeepSeek** | DeepSeek reasoning and chat models (for example DeepSeek-V4) | Open-weight reasoning |
| **Cohere** | Command, Embed (`embed-v-4-0`) and Rerank (`Cohere-rerank-v4.0-pro` and `-fast`) models | Retrieval: embeddings and reranking |
| **xAI and others** | Grok models (listed on Learn under "SpaceXAI"), Claude models through the partner catalogue, and other partner models | Check each model card |

**The Azure OpenAI line-up as of December 2026** (it changes monthly; check the models page before you quote it):

| Model | Status | Context window | Notes |
|---|---|---|---|
| **GPT-6.2** (`gpt-6.2-astra`, `gpt-6.2-sol`) | Current flagship, released 2026-11-17 | About 1.05M tokens in total (up to 922K in, 128K out) | Reasoning built in; function tools only on the Responses API |
| **GPT-6 and GPT-6.1** (`-astra`, `-sol`, `-terra`, `-luna`) | Current | About 1.05M tokens | Some quota tiers must request GPT-6 quota |
| **GPT-5.6** (`gpt-5.6-sol`, `-terra`, `-luna`) | Current, released 2026-07-09 | About 1.05M tokens | The named replacement for the retired o-series |
| **GPT-5.5 and GPT-5.4** | Current | About 1.05M tokens (`gpt-5.4-mini` and `-nano`: 400K) | `gpt-5.4-mini` and `-nano` are the small, cheap options |
| **GPT-4.1 series** | Deprecated, retires 2027-04-14 | Up to about 1M tokens, less on some deployment types | Don't start new work on it |
| **GPT-4o** | Deprecated: version 2024-05-13 retires 2027-01-14; 2024-08-06 and 2024-11-20 retire 2027-04-14 | 128K in, 16K out | Global and Data Zone Standard deployments auto-upgrade to `gpt-5.1` |
| **o-series** (o1, o3, o3-mini, o3-pro, o4-mini, o3-deep-research) | **Retired on 2026-11-19** | n/a | Move to `gpt-5.6-sol` or `gpt-5.6-terra` |
| **Embeddings:** `text-embedding-3-small` and `-large` | Current; retire 2028-02-09 (with `text-embedding-ada-002`) | About 8K tokens per input | No newer Azure OpenAI embedding model is listed yet |

> **Watch out!** "Context window" is the **total**. Input, output and reasoning tokens share it, so you can't max out input and output at the same time.

**Edge cases and exceptions:**

- **Preview models** can change or disappear and usually carry no SLA. Fine for experiments; keep them off the production path.
- **A model "in the catalogue" isn't a model "in your region".** EU-only AirPure must check the data zone column, not the headline.

> **Boundary check:** a model card says what a model **can** do in general, not whether your data rules allow it, your quota fits it, or it's good at your tickets.

> **Mini-challenge:** a partner model tops a leaderboard and is cheap per token. Name three things you check before it goes anywhere near Priya's ticket.

<details><summary>Answer</summary>

Its **terms and support** (partner models are billed and supported differently), its **regional and data zone availability** for EU data, and its **score on your answer key**, especially strict JSON and the order-number field. Feature support (structured outputs, tool calling) is part of the hard requirements too.

</details>

> **Watch out!** Model names, versions and regional availability change faster than any tutorial. Treat every name on this page as an **example**, correct as of December 2026. The catalogue, its model cards, the "models by region" table and the model retirement schedule on Microsoft Learn are the source of truth.

## Part 2: Model kinds, the right tool for each job

**In plain English:** decide what kind of work each step does before deciding which brand of model does it.

Before choosing a **model**, choose the **kind** of model. (A quick intro is in [Chapter 1](#azure-how-ai-thinks).)

| Kind | Job | AirPure step | Relative cost |
|---|---|---|---|
| **Chat (general)** | Read and write text, follow instructions | Fill the ticket form, draft replies | Medium |
| **Reasoning** | Plan and think before answering | "Does this case qualify under three overlapping policies?" | High, slower |
| **Mini / nano** | Same as chat, smaller and faster | Spam check, language detection, simple routing | Low |
| **Embedding** | Turn text (or images) into vectors | Search manuals, find similar tickets | Very low |
| **Reranker** | Re-order search results by relevance | Pick the best 4 of 30 manual chunks | Low |
| **Multimodal** | Read images, sometimes audio | Look at the photo of the cracked housing | Medium-high |
| **Audio / realtime** | Speech in and out, low latency | Voice support line | Per minute / per token |
| **Image generation** | Create images | Marketing visuals (not support) | Per image |
| **Specialised services (Foundry Tools)** | One fixed job: OCR, invoices, translation | Read the scanned invoice ([Chapter 5](#azure-beyond-text)) | Per page / per call |

> **Aha!** A real product is rarely **one** model. AirPure ends up with five: a nano model for spam, a chat model for the form, an embedding model for search, a reranker, and a multimodal model for photos. Choosing models is really **choosing a team**.

Where the team analogy breaks: these models share nothing. Your code carries every fact between them, so bugs live in the hand-offs.

> **Boundary check:** the "relative cost" column is per call. A low-cost kind called on **every** ticket (spam check, embeddings) can still outspend a high-cost kind called rarely (the reasoning model on hard policy cases). Multiply by volume before you optimise.

> **Mini-challenge:** at 1,400 tickets a day, which AirPure step deserves the hardest look for cost: the reasoning model on 30 hard policy cases a day, or the spam check on every ticket?

<details><summary>Answer</summary>

It depends on the per-call price ratio, which is the point: do the multiplication. The spam check runs 1,400 times; the reasoning model 30 times. If a reasoning call costs less than about 47 times a spam check, the spam check is the bigger line on the bill (1,400 ÷ 30 is about 47).

</details>

## Part 3: How to choose, the scoring method

### Step 1: write down your hard requirements

**The everyday analogy:** hiring. The CV gets someone shortlisted; a work sample on **your** real tasks gets them hired; and the right to work in the country is pass/fail, however brilliant they are.

These are **pass/fail**. A model that misses one is out, however clever it is.

| Requirement | Question | AirPure answer |
|---|---|---|
| **Region and data residency** | Must data stay in a region or data zone? | EU customers: data stays in the EU data zone |
| **Features** | Structured outputs? Tool calling? Vision? Context length? | Strict JSON schema and tool calling required |
| **Licence and terms** | Can we use it commercially? Any usage limits? | Commercial use allowed |
| **Safety** | Does it work with Foundry guardrails and Content Safety? | Required |
| **Latency ceiling** | Slowest acceptable response? | Form under 4 seconds at p95 |

### Step 2: score the survivors on YOUR answer key

Run your answer key (the same one from [Prompt engineering](#azure-prompt-engineering)) **several times per model**, with the prompt adjusted fairly for each model. Then fill a table like this (the numbers below are made up to show the method):

| Model (example) | Form accuracy | Not-found handled | p95 latency | Cost per 1,000 tickets | Verdict |
|---|---|---|---|---|---|
| Large GPT model | 97% | 95% | 3.1 s | High | Quality bar |
| Mini GPT model | 95% | 94% | 1.2 s | Low | **Winner for the form** |
| Nano model | 88% | 80% | 0.6 s | Very low | Spam check only |
| Open-weight small model | 91% | 85% | 1.0 s | Depends on hosting | Not worth the ops work here |

**The rule:** start with a **strong** model to learn what's possible and set the quality bar. Then try **smaller** models. Pick the **smallest one that meets the bar on every important field**, not just on average.

**A real-life worked example: why "every field", not the average.** The open-weight model's 91% average, split by field (illustrative):

| Field | Summary | Product | Order number | Priority | Average |
|---|---|---|---|---|---|
| Open-weight small model | 97% | 96% | **78%** | 93% | 91% |

Nearly one order number in four is wrong, and the average hid it.

> **Boundary check:** an answer key of 120 tickets can't tell 95% from 96%: that's one ticket. Treat differences smaller than a few tickets as a tie, and decide ties on cost and latency.

**Edge cases and exceptions:**

- **Prompts tuned for one model** handicap the others. Give each candidate a fair prompt adjustment, then freeze it.

### Step 3: weigh the soft factors

| Factor | Why it matters |
|---|---|
| **Cost** | Tokens × price × volume ([Tokens and cost engineering](#azure-tokens-cost)) |
| **Throughput and quota** | Can your deployment handle peak tickets per minute? |
| **Ecosystem** | SDK support, Foundry evaluations, tracing |
| **Upgrade path** | Will there be a successor? How long until retirement? |
| **Team skills** | Self-hosting an open model needs GPU and MLOps skills |

### Benchmarks and leaderboards: useful, not decisive

The Foundry portal offers **model leaderboards and side-by-side comparisons** on quality, safety, cost and throughput, plus benchmark results on model cards. Use them to build a **shortlist**, never to make the final choice.

| Public benchmarks are good for | Public benchmarks can't tell you |
|---|---|
| Spotting which models are in the right league | How a model handles **your** formats and edge cases |
| Comparing raw speed and price | Whether it follows **your** schema and rules |
| Seeing safety evaluation results | How it behaves with **your** retrieved documents |

> **Try this yourself:** pick three models from the catalogue that pass your hard requirements. Run 20 AirPure tickets through each, three times. Does the leaderboard order match your order? (Often it doesn't.)

> **Mini-challenge:** the mini model scores 95% and the large model 97% on the form. Both pass the bar on every field. Nandini asks, "Why not just pay for the best?" What's your answer?

<details><summary>Answer</summary>

Both meet the bar, so the 2-point gap (a couple of tickets on a 120-ticket key) buys nothing the business asked for, at a higher cost and over twice the p95 latency. Keep the large model as the cascade fallback for the tickets where the small one fails a check.

</details>

Here's the whole method in one pass, from the showroom to the one model you deploy:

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

**In plain English:** the same model can be bought in different ways: where it runs, whether you pay per use or reserve capacity, and whether answers come now or overnight.

**The everyday analogy:** electricity. Standard is the pay-as-you-go meter. Provisioned throughput is a fixed contract for a guaranteed supply, paid whether the lights are on or not. Batch is the cheap overnight tariff for the washing machine. Where the analogy breaks: the grid never says "try again in 20 seconds"; a busy standard deployment does, with a 429.

Choosing a model is half the decision. **How you deploy it** decides where data is processed, how you pay, and how much traffic you can handle. (The setup steps are in [Chapter 2](#azure-workbench).)

### 4.1 Where the request is processed

| Option | How it works | Best for | Watch out |
|---|---|---|---|
| **Global** | Requests can be processed in any Azure region with capacity | Highest availability and quota, usually best price | Data may be processed outside your geography (data at rest stays in your chosen region) |
| **Data zone** (for example EU or US) | Processing stays within a defined zone | Data-residency rules at zone level | Fewer models and regions than global |
| **Regional** | Processing in one specific region | Strict in-region requirements | Lowest capacity; more likely to hit limits |

### 4.2 How you pay

| Option | How it works | Best for | Watch out |
|---|---|---|---|
| **Standard (pay per token)** | Pay for tokens used, within a quota (tokens per minute) | Most workloads, variable traffic | Shared capacity, so latency varies at busy times; 429s when you exceed quota |
| **Batch** | Submit a file of requests; results within a time window (typically up to 24 hours) at a discount | Nightly re-classification, bulk evaluation, backfills | Not for anything a user is waiting on |
| **Provisioned throughput (PTU)** | Reserve capacity, pay per hour (with reservation options) | Steady, high, latency-sensitive traffic | You pay for capacity whether you use it or not; size it from real data |
| **Serverless API (partner and open models)** | Pay per token for models hosted by the provider through Foundry | Trying partner models without infrastructure | Terms and regions vary per model |
| **Managed compute** | The model runs on VMs/GPUs dedicated to you, billed per hour | Open-weight and custom models, full control | You manage scaling, quota is GPU-based, idle time costs money |
| **Developer tier (fine-tuned models)** | Low-cost hosting for testing fine-tuned models, where offered | Evaluating a fine-tune before production | No production SLA; deployments may be removed automatically; check current rules |

### 4.3 On the device or at the edge

| Option | How it works | Best for | Watch out |
|---|---|---|---|
| **Foundry Local** | Run selected small models on your own device or server, through an OpenAI-compatible endpoint | Offline use, data that must not leave the device, development without cloud cost | Small models only; you manage updates; check current status and supported hardware |
| **Containers / your own hosting** | Package an open model yourself | Air-gapped or special environments | Full ops responsibility |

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

> **Real-world scenario:** AirPure runs the live ticket form on a **data zone standard** deployment (EU customers), re-scores last month's tickets with a **batch** deployment every Sunday night, and moves the form to **provisioned throughput** only after three months of traffic data show a steady base load. Overflow above the reservation spills to standard.

**A real-life worked example: where each ticket goes.** After three months of data, AirPure's traffic looks like this (illustrative):

| Time | Tickets per hour | Served by |
|---|---|---|
| Overnight | 50 | Standard (the reservation would sit idle) |
| Weekday daytime | 300, steady | Provisioned throughput, sized for this base |
| Monday 9–11 a.m. peak | 900 | Provisioned for the first 300, standard for the overflow |
| Sunday night re-scoring | 40,000 in one file | Batch |

Reserving for the Monday peak would pay for idle capacity most of the week. The maths: [Provisioned vs pay-as-you-go, the break-even](#azure-tokens-cost/h-part-5-provisioned-vs-pay-as-you-go-the-break-even).

> **Boundary check:** provisioned throughput guarantees **capacity**, not **quality**, and only if sized from measured tokens per minute: too small still spills, too big pays for idle hours.

**Edge cases and exceptions:**

- **429 on standard.** Honour `Retry-After`, then spill to another deployment through API Management rather than hammering the same one.
- **Global processing** may happen outside your geography even though data at rest stays put. For EU data, that alone can rule it out.

> **Mini-challenge:** AirPure adds a nightly job that re-reads 40,000 old tickets for a new report, and someone proposes adding it to the provisioned deployment "because it's free at night". Good idea?

<details><summary>Answer</summary>

Only if the reservation really is idle overnight and the job can't run into Monday's peak. Batch is usually cleaner: discounted, no risk to live traffic, and nobody is waiting.

</details>

## Where models run, at a glance

Here are the deployment options from Part 4 as one picture. Every box with an icon is a real Azure service, shown with Microsoft's official architecture icon. Click **Enlarge** to see it full screen.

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

**In plain English:** routing means sending each request to the cheapest model that can handle it, either with Azure's router or with your own code.

**The everyday analogy:** a hospital triage nurse. Most patients see the nurse practitioner; the few who fail the checks go to the consultant. Where the analogy breaks: the nurse sees symptoms before treating. A cascade usually learns the ticket was hard only **after** the small model has tried, so escalated tickets pay twice.

Most tickets are easy. A few are hard. Why pay big-model prices for all of them?

| Option | How it works | Best for | Watch out |
|---|---|---|---|
| **Foundry model router** | You deploy a router as if it were one model. For each request it picks an underlying model from a pool (OpenAI, Anthropic, Microsoft AI, xAI, DeepSeek, Meta and others). Routing modes: **Balanced** (the default: the cheapest model within about 1–2% of the best quality), **Quality** and **Cost**. The response's `model` field names the model that answered | Mixed traffic with no time to build routing yourself | Version `2025-11-18` is GA; Auto mode, per-request controls and session affinity are still preview. The effective context window is the **smallest** in the pool, it routes on text only, and it silently drops parameters the chosen model doesn't support. Not in Azure Government |
| **Your own cascade** | Code tries a small model first and escalates on a **measured** signal (a field abstained, a check failed, low agreement) | When you need predictable, auditable routing | You build and maintain it ([Chapter 4](#azure-agents), [Chapter 6](#azure-production)) |
| **Rule-based routing** | Code picks the model from known features (ticket length, language, channel) | Clear, simple splits | Rules drift as traffic changes |
| **API Management load balancing** | The gateway spreads the **same** model across several deployments and regions | Throughput and resilience, not quality routing | Doesn't choose between model sizes |

```mermaid
flowchart TB
  T["Incoming ticket"] --> S["Small model<br/>fills the form"]
  S --> C{"Code checks:<br/>every quote found?<br/>no field abstained?"}
  C -->|"pass"| OUT["Use the small model's answer"]
  C -->|"fail"| BIG["Large model<br/>tries again"]
  BIG --> OUT2["Use the large model's answer<br/>or send to a human"]
```

> **Aha!** A cascade escalates on **evidence your code checks**, never on the small model saying "I'm not sure". That's why the FOUND / ABSTAINED design and quote checks from [Chapter 1](#azure-how-ai-thinks) are so valuable: they double as the routing signal.

**A real-life worked example.** Say 88% of AirPure's 1,400 daily tickets pass the small model's checks and a large-model call costs ten times a small one (illustrative ratio, in "small-call units"):

| | All large | Cascade |
|---|---|---|
| Small-model calls | 0 | 1,400 |
| Large-model calls | 1,400 | 168 (the 12% that fail checks) |
| Cost in small-call units | 14,000 | 1,400 + 1,680 = 3,080 |
| Latency for escalated tickets | One large call | Small call **plus** large call |

Roughly a fifth of the cost, paid for with slower answers on one ticket in eight.

> **Boundary check:** a cascade is only as good as its checks. A wrong answer the checks miss never escalates, so sample passed tickets for human review too.

**Edge cases and exceptions:**

- **The router reports, it doesn't promise.** Log the response's `model` field per call, or you can't explain a behaviour change.

> **Mini-challenge:** why is "the small model says its confidence is low" a poor escalation signal, but "the quote for `orderNumber` isn't in the ticket" a good one?

<details><summary>Answer</summary>

Self-reported confidence is more generated text, produced by the same loop that may be wrong. A failed quote check is evidence your code verified independently. Escalate on checks, never on the model's opinion of itself.

</details>

## Part 6: Versions, upgrades and retirements

**In plain English:** every model version has an end date. Plan for it as you'd plan for any supplier discontinuing a part.

**The everyday analogy:** a car part that's discontinued. First the dealer stops taking orders for new cars with it (deprecation); later the spare parts run out (retirement). Where the analogy breaks: a discontinued part keeps working in your car. A retired model stops answering, on the day.

Models are not forever. Every model version has a **deprecation date** (no new deployments) and a **retirement date** (it stops working). Microsoft publishes these on the **model deprecations and retirements** pages.

| Setting / practice | What it does | Recommendation |
|---|---|---|
| **Pin the model version** in your deployment | The model doesn't change under you | Pin for production |
| **Version update policy** | Choose auto-update to the default version, auto-upgrade only when the current version expires, or no auto-upgrade | Avoid silent auto-updates in production; plan upgrades yourself |
| **Retirement calendar** | Know your dates | Put every production model's retirement date in the team calendar |
| **Upgrade through the eval gate** | Run the answer key on the new version before switching | Mandatory ([Chapter 6](#azure-production)) |
| **Blue-green deployments** | Deploy the new version alongside the old, shift traffic gradually | Use for every model upgrade |

> **War story:** On 2026-11-19 every OpenAI o-series model (o1, o3, o3-mini, o3-pro, o4-mini and o3-deep-research) retired on Azure, and calls to those deployments stopped working. Teams with the date in their calendar had already moved to `gpt-5.6-sol` or `gpt-5.6-terra` through the eval gate. GPT-4o and GPT-4.1 are next: they're deprecated, with retirements in January and April 2027, and some GPT-4o deployments on Global and Data Zone Standard **auto-upgrade** to `gpt-5.1`. An auto-upgrade you didn't plan is still a behaviour change.

> **Watch out!** A version upgrade is a **behaviour change**, exactly like editing the prompt. The new version might be better on average and worse on your order-number field. Treat it like any other change: measure, compare, keep or revert.

**Edge cases and exceptions:**

- **Deprecation bites before retirement.** No new deployments means a disaster-recovery plan that "deploys the same model in another region on demand" fails months early. Pre-create the standby deployment.
- **Fine-tunes inherit their base model's clock.** A fine-tune built on GPT-4o or GPT-4.1 needs a retraining plan before 2027.

> **Boundary check:** pinning a version protects you from **surprise** changes, not from **retirement**. A pinned model still stops working on its retirement date; pinning just means you choose when to move before then.

> **Mini-challenge:** a GPT-4o deployment on Data Zone Standard auto-upgrades to `gpt-5.1` overnight. Accuracy looks fine on the dashboard. What do you still do?

<details><summary>Answer</summary>

Run the full answer key anyway, field by field: dashboard averages hide per-field drops. Then update the model-choice record and set the version update policy on purpose.

</details>

## Part 7: The customisation ladder, every option

When the model isn't good enough, there are seven ways to make it better. **Climb only as far as your measurements push you.**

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

| Rung | Fixes | Cost to try | Time to change | AirPure example |
|---|---|---|---|---|
| **1 · Prompt** | Unclear task, wrong format | Very low | Minutes | Add the "two order numbers → ABSTAINED" rule |
| **2 · Few-shot** | Fuzzy boundaries | Low | Minutes | 3 priority examples |
| **3 · RAG** | Missing or changing **knowledge** | Medium | Days | Answer from the manual and policies |
| **4 · Tools** | Exact data, maths, actions | Medium | Days | `lookup_order` instead of guessing |
| **5 · Fine-tuning** | Behaviour, style, narrow skills at volume | Medium-high | Weeks | Ticket intent on a small model |
| **6 · Distillation** | Big-model quality at small-model cost | Medium-high | Weeks | Mini model trained on checked large-model labels |
| **7 · From scratch** | Truly unique domains with massive data | Very high | Months | Not AirPure. Not most companies |

> **Aha!** Rungs 1–4 change **what the model sees**. Rungs 5–7 change **the model itself**. Changing what it sees is cheaper, faster, reversible in seconds, and gives you citations. That's why it comes first.

> **Boundary check:** the ladder is ordered by cost and reversibility, not power. Fine-tuning can't fix a missing fact; match the rung to the **kind** of failure (Part 11).

## Part 8: Fine-tuning, every type explained

**In plain English:** fine-tuning changes the model's own weights using your examples, so it behaves differently without being told every time.

**The everyday analogy:** training a new chef. SFT: they copy your recipe cards exactly. DPO: you put two plates in front of them and say "this one, not that one". RFT: a food critic scores every dish and they learn to please the critic. Where the analogy breaks: a chef can ask why. A model learns only from the examples or the grader, mistakes included.

Fine-tuning trains a copy of a model on your examples. Microsoft Foundry offers several methods; **which ones are available depends on the model and region**, so check the current fine-tuning table on Microsoft Learn before you plan anything. The GPT-4o and GPT-4.1 families that most older fine-tuning guides use are now deprecated, so a fine-tune built on them has a retirement date too. Which GPT-5.x and GPT-6.x models accept which methods is not confirmed here: check the current docs.

| Type | How it works | Training data | Best for | Watch out |
|---|---|---|---|---|
| **SFT** (supervised fine-tuning) | Learns to copy ideal responses | Prompt + ideal answer pairs | Format, style, narrow classification or extraction | Copies your mistakes too; data quality is everything |
| **DPO** (direct preference optimization) | Learns which of two answers is **preferred** | Prompt + preferred answer + rejected answer | Tone, helpfulness, "this reply is better than that one" | Needs genuine preference pairs, usually from human reviews |
| **RFT** (reinforcement fine-tuning) | Generates answers, a **grader** scores them, the model learns to score higher | Prompts + a grader (exact match, string check, model-based or code-based grading) | Reasoning tasks with checkable answers | Supported on fewer models; grader design is hard; a bad grader teaches bad habits |
| **LoRA / adapters** (open models) | Trains small add-on weights instead of the whole model | Same as SFT | Open-weight models on managed compute; many variants of one base | You host and serve it; ops work |
| **Vision fine-tuning** | SFT with images in the examples | Image + text pairs | Classifying product photos in your own categories | Image data needs privacy review; check model support |

> **Boundary check:** fine-tuning teaches **behaviour**, not **facts you can cite**. It also freezes a snapshot: when the policy changes, a fine-tuned answer stays wrong until you retrain.

### Training and hosting options

| Option | How it works | Best for |
|---|---|---|
| **Serverless (managed) training** | Foundry runs the training; you pay for the training job | Azure OpenAI and selected models; no GPUs to manage |
| **Managed compute training** | Training runs on GPU compute you provision | Open-weight models, custom recipes, LoRA |

### Preparing the data

Azure OpenAI fine-tuning uses **JSONL**: one example per line.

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
 "preferred_output": [{"role": "assistant", "content": "Hi Priya, I'm sorry the fan is rattling again. ..."}],
 "non_preferred_output": [{"role": "assistant", "content": "We will send a replacement tomorrow!"}]}
```

| Data rule | Why |
|---|---|
| **Quality beats quantity** | 200 carefully checked examples beat 5,000 noisy ones |
| **Start small** | The service needs a minimum number of examples (check the docs); many teams see gains from roughly 50–100 excellent examples and grow from there |
| **Cover the boundaries and "none" cases** | The model learns only what it sees |
| **Same format as production** | Train on the exact system message and input layout you'll use live |
| **Hold out an eval set** | 10–20% of examples **never** used for training |
| **Remove private data** | Training data can surface in outputs; redact or synthesise |
| **Version the dataset** | So you can reproduce and compare runs |

**A real-life worked example.** AirPure's intent classifier starts with 600 agent-checked tickets (illustrative). They hold out 120 (20%) and never train on them; the other 480 become training and validation files. They make sure "none of these" and "safety concern" tickets appear in **both** sets, because a rare intent missing from the held-out set can't be measured.

**Edge cases and exceptions:**

- **Duplicates across splits.** The same ticket in training and held-out data inflates the score. De-duplicate before splitting.
- **A shifted system message** in production quietly undoes the gain. Train and serve with the same layout.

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
| **Hosting** | Fine-tuned deployments typically carry an **hourly hosting fee**, even when idle, plus token charges |
| **Developer tier** | Cheaper short-lived hosting for testing fine-tunes, where offered |
| **Your team's time** | Data preparation and evaluation are usually the biggest cost |

> **Watch out!** The hosting fee is the classic surprise. A fine-tuned model that serves 200 requests a day can cost more than prompting a base mini model for the same traffic. Do the maths in [Tokens and cost engineering](#azure-tokens-cost) **before** training.

### Evaluate the fine-tune fairly

Compare three contenders on the **held-out** set, several runs each:

| Contender | Why include it |
|---|---|
| **Base model + your best prompt** | The fine-tune must beat this, or it isn't worth the cost |
| **Base model + few-shot** | Often closes most of the gap for free |
| **Fine-tuned model** | The candidate |

Check every field, the "not found" cases, latency and **total monthly cost** (including hosting). Keep the fine-tune only if it wins on the numbers that matter.

> **Mini-challenge:** the fine-tune scores 96% on the held-out set; base model plus few-shot scores 95%. The fine-tune serves 200 requests a day and carries an hourly hosting fee. Keep it?

<details><summary>Answer</summary>

Almost certainly not. One point is about one ticket in a hundred, likely within noise, and the hosting fee is paid around the clock for low traffic. Few-shot on the base model wins on total monthly cost and on reversibility.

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

Azure OpenAI can **store completions** (for supported models and regions) so you can build distillation and evaluation datasets from real traffic. Check current availability, and remember stored completions contain **content**, so they fall under your privacy rules.

Where the apprentice analogy breaks: a real apprentice can outgrow the master. A student model usually tops out at the teacher's level, blind spots included.

> **Boundary check:** distillation needs a **narrow, stable** task and **volume**. If the task changes monthly or traffic is low, the training and hosting work won't pay back.

> **Real-world scenario:** AirPure's intent classifier runs on a large model at 50,000 tickets a day. They store a month of completions, have agents correct 2,000 of them, and fine-tune a mini model. The student matches the teacher on 12 of 13 intents. For the 13th ("safety concern"), a cascade sends low-agreement tickets back to the large model and to a human.

## Part 10: When NOT to fine-tune

| Situation | Better option |
|---|---|
| The model doesn't know your products, prices or policies | **RAG** ([Chapter 3](#azure-rag-search)) |
| Facts change weekly | **RAG** or **tools** |
| You haven't tried structured outputs and a good prompt | **Prompt** ([Prompt engineering](#azure-prompt-engineering)) |
| You have fewer than a few dozen good examples | **Few-shot** |
| You need exact numbers or live data | **Tools** ([Chapter 4](#azure-agents)) |
| You want it to be "safer" | **Guardrails and Content Safety** ([Chapter 6](#azure-production)) |
| You can't measure the result | **Build the answer key first** |

## Part 11: The decision tree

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

> **Mini-challenge:** walk the tree for two complaints from Nandini: (a) "the copilot doesn't know about the AirPure 400 we launched last week"; (b) "replies are correct but too stiff, and we have 3,000 agent-approved replies".

<details><summary>Answer</summary>

(a) Missing, changing facts: **RAG**, at the first question. (b) Not facts, not exact data. Assuming a clear prompt and few-shot are tried, the task is narrow with plenty of checked examples, and the issue is style, not cost: **fine-tune**, with DPO a good fit if reviewers can say which of two replies they prefer.

</details>

## Part 12: A model-choice record

Write every model decision down, like an architecture decision record. Future you will thank you on retirement day.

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

> **Mini-challenge 1:** list every AI step in the AirPure copilot (spam check, form, search, rerank, photo check, reply draft). For each, choose a model **kind** and a **deployment option**, and justify each choice in one sentence.

<details><summary>Answer</summary>

Spam: **nano**, data zone standard (cheap, every ticket). Form: **mini**, data zone standard, provisioned once traffic is steady. Search: **embedding** model. Rerank: a **reranker**, if offered in the EU zone. Photo: **multimodal**. Reply: **mini** at a higher temperature. Sunday re-scoring: **batch**.

</details>

> **Mini-challenge 2:** you have 10,000 historical tickets labelled by agents, and the intent classifier costs too much on a large model. Plan a distillation project: how many examples will you check by hand, what's your held-out set, and what result would make you keep the student?

<details><summary>Answer</summary>

Check a stratified sample by hand, with every intent represented (AirPure checked 2,000). Hold out 10 to 20% that is never trained on. Keep the student if it matches the teacher on every intent that matters, rare ones included, and total monthly cost (hosting included) is lower; route the intents it misses back to the teacher.

</details>

> **Mini-challenge 3:** a new model version is announced, and your current version retires in 90 days. Write the step-by-step upgrade plan, including the eval gate and how you'll shift traffic.

<details><summary>Answer</summary>

Deploy the new version alongside the old. Run the answer key several times, field by field. Adjust the prompt if needed and re-run. Shift a small share of traffic, watch quality and latency, then widen in steps with an instant rollback. Update the model-choice record, then remove the old deployment well before day 90.

</details>

> **Mini-challenge 4:** design an RFT grader for "is this order eligible for a free replacement?" What makes a grader that the model can't game?

<details><summary>Answer</summary>

Compute the true answer in **code** from structured facts (order date, delivery date, policy rules) and grade the model's final verdict by exact match, with partial credit only for a correct reason code. Don't reward length or confident wording, and include tricky boundary cases (day 30, day 31) in balanced numbers.

</details>

### Check yourself

1. Why is "the smallest model that passes the answer key" a better rule than "the top model on the leaderboard"?
2. When would you choose a data zone deployment over a global one?
3. What's the difference between SFT and DPO training data?
4. Why might a fine-tuned model cost more than a base model for the same traffic?
5. What signal should a cascade use to escalate, and what signal should it never use?

<details><summary>Answers</summary>

1. The leaderboard is someone else's exam; the answer key is yours, and "smallest that passes" also wins on cost and latency.
2. When rules require processing to stay within a zone, such as AirPure's EU customers.
3. SFT pairs a prompt with one ideal answer; DPO pairs a prompt with a preferred and a rejected answer.
4. The hourly hosting fee is paid even when idle, so low traffic can't spread it.
5. Escalate on checks your code verifies (quotes, abstentions); never on the model's self-reported confidence.

</details>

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
