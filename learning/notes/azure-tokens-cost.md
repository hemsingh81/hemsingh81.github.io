---
title: Tokens and cost engineering
track: Azure AI Playbook
date: 2026-12-01
summary: How AI is really billed on Azure, covering every kind of token, every deployment and pricing option, worked cost formulas for real features, provisioned versus pay-as-you-go break-even, every lever that cuts the bill, and the budgets and monitoring that keep it boring.
---

## In short

On Azure, AI is billed mostly in **tokens**, and tokens hide in places you'd never guess: retrieved chunks, tool definitions, chat history, images, hidden "thinking" and retries. This page shows you how to **see** every token, **price** any feature with a simple formula (no made-up numbers), pick the right **deployment type**, and pull the **levers** that make the bill small and predictable.

> **Related tracks:** [LLMOps and AI Evaluation: Ch 9 · AI FinOps, latency engineering and semantic caching](#llmops-finops); [RAG and LLM Applications: Ch 11 · Multimodal RAG, latency engineering and production resilience](#rag-multimodal-latency).

## The hook: the invoice that tripled

The first working day of the month, 08:40. Nandini opens an email from Cost Management with the subject "Forecast: 312% of budget". She forwards it to the team with one line: "Before I take this upstairs, tell me what we bought." It's the AirPure team's first month in production. The pilot cost almost nothing. Then the invoice arrives, and it's three times the estimate. Nobody changed the model. Nobody added users. What happened?

They go hunting, and find:

- the new "reply drafter" re-sends the **entire chat history** on every turn,
- RAG retrieves **ten** chunks when three would do,
- the agent has **18 tool definitions**, and they ride along on every call,
- a reasoning model is thinking hard about **"where is my order?"**,
- and retries in three layers (SDK, app and gateway), each trying up to three times, turn one stubborn failure into as many as 27 calls.

> **Aha!** AI costs don't explode because of one big decision. They **leak** through a dozen small ones, each invisible in a demo. Cost engineering is the art of making every token visible, and then asking "does this token earn its place?"

**A real-life worked example.** The estimate assumed one RAG chat turn of 3,150 input tokens ([Example 2](#azure-tokens-cost/h-example-2-one-rag-chat-turn)). Here's what production actually sent (illustrative):

| Leak | Extra input tokens per turn |
|---|---|
| Full history (3,000) instead of a 300-token summary | +2,700 |
| Ten chunks instead of five (5 × 400) | +2,000 |
| 18 tool definitions at about 100 tokens each | +1,800 |
| **Total per turn** | **3,150 + 6,500 = 9,650**, about three times the plan |

No single line looks dramatic. Together they are the invoice.

Let's become the team that predicted the bill to within ten percent.

## Part 1: What a token really is

In [Chapter 1](#azure-how-ai-thinks) you met tokens: the word-pieces a model reads and writes. Here's what matters for money.

> **Aha!** Tokens are like **taxi meter clicks**. The meter doesn't care how important your trip is; it counts distance. The model's meter doesn't care how clever your prompt is; it counts tokens in and tokens out.

A rough rule for **English** text is about **4 characters per token**, or about **¾ of a word**. But that rule breaks the moment you leave English.

Where the taxi analogy breaks: a taxi has one rate. Tokens have several (Part 2), and the meter also counts passengers you didn't know were in the car: tool definitions, schemas and history.

> **Boundary check:** "4 characters per token" holds for ordinary English prose. Order numbers, JSON, code, URLs and long numbers usually cost more tokens per character, because the tokenizer has seen fewer of them whole.

> **Mini-challenge:** Priya's follow-up email is 300 English words. Roughly how many input tokens is that, and what's the only way to know exactly?

<details><summary>Answer</summary>

About 400 (300 ÷ ¾). Exactly: read `usage.prompt_tokens` from the response, which also includes the message wrappers and everything else you sent.

</details>

### Different languages, different meters

Tokenizers are built from the text they were trained on, which is heavily English. Text in other scripts (Hindi, Tamil, Arabic, Thai and many more) usually needs **more tokens for the same meaning**. Newer tokenizers are much better at this than older ones, but the gap rarely closes completely.

> **Watch out!** If AirPure launches support in Hindi, the **same ticket** in Hindi can cost noticeably more than in English, on input and output. Never reuse an English cost estimate for another language. **Count your own samples.**

**Edge cases and exceptions:**

- **Mixed-language tickets** ("fan bahut noisy hai, replacement chahiye") are common in real inboxes and tokenise differently from either pure language. Include them in your sample.
- **The reply costs more too.** A Hindi ticket usually gets a Hindi reply, so the gap applies to output, the expensive side.

### Tokenizers you'll meet

| Tokenizer (tiktoken name) | Used by | Note |
|---|---|---|
| `o200k_base` | GPT-5.x models, plus the deprecated GPT-4o and GPT-4.1 families and the retired o-series (check the encoding for GPT-6.x models) | Larger vocabulary; better for many non-English languages |
| `cl100k_base` | GPT-4, GPT-3.5 Turbo, `text-embedding-3-small` / `-large`, `text-embedding-ada-002` | Still used for counting embedding tokens |
| Model-specific | Llama, Mistral, Phi and other catalogue models | Each has its own tokenizer; use its Hugging Face tokenizer to count |

> **Boundary check:** counting with the wrong tokenizer gives a confident, wrong number. `cl100k_base` on a GPT-5.x prompt usually lands close for English and drifts further for other scripts. Use the encoding that matches the model, and treat any local count as an estimate.

### Counting tokens yourself

```python
# pip install tiktoken
# Shape only: check names against the version you install.
import tiktoken

enc = tiktoken.get_encoding("o200k_base")

english = "The fan makes a loud rattling noise. I want a replacement, not a refund."
hindi   = "पंखा बहुत तेज़ खड़खड़ाहट की आवाज़ करता है। मुझे रिफंड नहीं, बदलाव चाहिए।"

for label, text in [("English", english), ("Hindi", hindi)]:
    print(label, len(text), "chars ->", len(enc.encode(text)), "tokens")
```

> **Try this yourself:** run that snippet with `o200k_base`, then with `cl100k_base`. Then paste ten of your real tickets in each language you support. That small table is worth more than any blog post's rule of thumb.

### The hidden overhead: messages, tools and schemas

Your text isn't the only thing that gets counted. A chat request also contains:

| Hidden passenger | Roughly what it costs | Why |
|---|---|---|
| **Message wrappers** | A few tokens per message, plus a few to prime the reply | Each role and message boundary is encoded as tokens |
| **Tool definitions** | The JSON of every tool's name, description and parameters, on every call | Tools are injected into the prompt the model sees |
| **Structured output schema** | The schema itself | It's part of what the model reads |
| **Images** | From tens to thousands of tokens each (Part 2) | Images are converted into tokens |
| **Chat history** | Every earlier turn, again, on every call | Models have no memory between calls |
| **Retrieved chunks** | Top-k × chunk size | RAG puts documents into the prompt |

```python
# Shape only: an estimate for chat messages. The exact overhead varies by model,
# so always compare with usage.prompt_tokens from a real response.
def estimate_chat_tokens(messages, enc, per_message=3, reply_priming=3):
    total = reply_priming
    for m in messages:
        total += per_message + len(enc.encode(m["role"])) + len(enc.encode(m["content"]))
    return total
```

> **Aha!** The **only** count that matters is `usage.prompt_tokens` in a real response. Your estimate is for planning; the response is the truth. Log it on every call ([Calling the model](#azure-api-calls)).

**A real-life worked example.** The agent's 18 tool definitions average about 100 tokens each (illustrative): 1,800 tokens on every call. Across the four rounds of [Example 3](#azure-tokens-cost/h-example-3-an-agent-with-three-tool-calls), that's 7,200 input tokens spent describing tools, most of which the agent never uses for Priya's ticket. Showing only the three tools that apply cuts that to 1,200.

## Part 2: Every kind of token on your bill

Not all tokens cost the same. Here's the full menu.

| Token type | What it is | Where you see it | How it's billed |
|---|---|---|---|
| **Input (prompt)** | Everything you send: instructions, history, chunks, tools, schema, the ticket | `usage.prompt_tokens` / `input_tokens` | Input price |
| **Cached input** | Input tokens that matched a recent identical **prefix** | `prompt_tokens_details.cached_tokens` (Responses: `input_tokens_details.cached_tokens`) | Discounted input price on Standard. On Provisioned, cached tokens don't consume capacity before GPT-6; GPT-6 counts cache reads and writes at set weights. From GPT-5.6, cache **writes** are reported in `cache_write_tokens` and can be charged |
| **Output (completion)** | Everything the model writes | `usage.completion_tokens` / `output_tokens` | Output price, usually **several times** the input price |
| **Reasoning** | Hidden "thinking" tokens from reasoning models | `completion_tokens_details.reasoning_tokens` | **Billed as output**, even though you never see them |
| **Image** | Images converted into tokens | Part of `prompt_tokens` | Input price (model-specific token formula) |
| **Audio** | Speech in or out for audio and realtime models | Audio token fields in usage | Separate, usually higher, audio prices |
| **Embedding** | Text you turn into vectors | `usage.prompt_tokens` on the embeddings call | Embedding price (input only, no output) |
| **Fine-tuning training** | Your training data × number of epochs (for most methods) | The fine-tuning job details | Training price per token, or per hour for some methods (check) |
| **Fine-tuned hosting** | Keeping a fine-tuned model deployed | Your bill, per hour | An **hourly hosting fee** on most deployment types, even with zero traffic |

> **Aha!** Output tokens are the **expensive** ones, often several times the price of input. That's why "answer in 3 bullet points" is a cost control, not just a style choice.

**In plain English:** a bill is a few meters running at different rates. Find out which meter each token went through, and you know where the money went.

> **Mini-challenge:** a response reports `prompt_tokens` 2,000, `cached_tokens` 1,536, `completion_tokens` 914 and `reasoning_tokens` 900. Write the cost using the formula from Part 4.

<details><summary>Answer</summary>

(464 × `P_in` + 1,536 × `P_cin` + 914 × `P_out`) / 1,000,000. The 900 reasoning tokens are already inside the 914, so don't add them again. The 1,536 cached tokens are 1,024 plus three 128-token steps, the older caching pattern.

</details>

### Reasoning tokens: the invisible meter

Reasoning models think before they answer, and you pay for the thinking.

```plaintext
Visible answer:   "Your order A-55821 qualifies for a free replacement."   (14 tokens)
Hidden reasoning: (checks warranty rules, dates, repeat-fault policy...)   (900 tokens)
Billed output:    914 tokens
```

Here's that bill as a pie. The slice you can actually read is a sliver:

```mermaid
pie title Billed output for one reasoning-model answer, in tokens
  "Visible answer" : 14
  "Hidden reasoning" : 900
```

> **Watch out!** A reasoning model on a simple job is like hiring a **chess grandmaster to play noughts and crosses**. It'll win, slowly, and charge you grandmaster rates. Use `reasoning_effort="low"` or a non-reasoning model for simple work, and save deep thinking for the tickets that need it.

**Edge cases and exceptions:**

- **Hidden thinking eats your output cap.** With `max_completion_tokens` at 500 and 900 tokens of reasoning, the visible answer can come back empty with `finish_reason` of `length`. You still pay for the 500.
- **The same question can think more or less.** Reasoning length varies run to run, so budget from the p95 of `reasoning_tokens`, not the average.

### Image tokens: the tile calculator

Image cost depends on the `detail` setting. The worked numbers below are the published formula for the GPT-4o generation, which is now deprecated; newer GPT-5.x and GPT-6.x models use different numbers, so treat this as an illustration of the method and check the vision documentation for your model:

| `detail` | How it's counted | Example |
|---|---|---|
| `low` | A small **fixed** number of tokens (85 for GPT-4o-class models) | Any photo: \~85 tokens |
| `high` | Scale the image to fit 2048 × 2048, then so its shortest side is 768 px; count the **512 × 512 tiles**; each tile costs 170 tokens, plus 85 base | A 1024 × 1024 photo → scaled to 768 × 768 → 4 tiles → 4 × 170 + 85 = **765 tokens** |
| `auto` | The service decides | Unpredictable |

The `high` calculation for that 1024 × 1024 photo, step by step, with `low` underneath for comparison:

```mermaid
flowchart LR
  img["1024 × 1024 photo<br/>detail high"] --> fit["Fit inside 2048 × 2048<br/>already fits"]
  fit --> short["Scale the shortest side to 768 px<br/>now 768 × 768"]
  short --> tiles["Count 512 × 512 tiles<br/>2 across, 2 down: 4 tiles"]
  tiles --> sum["4 × 170 + 85 base<br/>765 tokens"]
  lowimg["Same photo<br/>detail low"] --> fixed["Fixed cost<br/>85 tokens"]
```

> **Try this yourself:** send the same damaged-unit photo with `low` and `high`, and compare `prompt_tokens`. Then ask yourself: does "is the casing cracked?" really need 765 tokens of detail?

> **Boundary check:** the tile formula is per model generation, and `auto` lets the service choose for you. If photos are a big part of your bill, pin `detail` explicitly and re-measure after every model change.

### Audio and speech

There are two very different meters for sound:

| Option | Billed by | Best for |
|---|---|---|
| **Audio-capable models** (realtime, audio in/out) | Audio tokens in and out, at their own prices | Live voice agents with natural back-and-forth |
| **Azure AI Speech** (speech-to-text, text-to-speech) | Audio **hours** or **characters** synthesised | Transcribing calls, then processing the text with a cheaper text model |

[Chapter 5](#azure-beyond-text) shows both. A common money-saver: transcribe with Speech, summarise with a small text model.

> **Boundary check:** the money-saver loses what text can't carry: tone, interruptions and live back-and-forth. It suits recorded calls turned into tickets, not a live voice agent.

## Part 3: Every deployment and pricing option

Here's the decision that shapes your bill more than any prompt: **how** you deploy the model. You met the deployment types in [Chapter 2](#azure-workbench); now let's look at them through a money lens.

> **Aha!** Think of it like **transport**. Standard is a **taxi**: pay per kilometre, no commitment. Provisioned is **leasing a car**: a fixed monthly cost, the car is always yours, and it's cheaper per kilometre only if you drive a lot. Batch is a **freight train**: very cheap per tonne, but it leaves on its own schedule.

| Option | What you pay for | Data processing | Best for | Watch out |
|---|---|---|---|---|
| **Standard** (regional) | Tokens in and out | In the deployment's region | Data that must be processed in one region; low or spiky traffic | Lower default quota than Global; fewer models in some regions |
| **Global Standard** | Tokens in and out | Can be processed in any Azure region worldwide (data at rest stays in your geography) | Most new workloads: highest default quota, newest models first | Check your data-processing rules before using it |
| **Data Zone Standard** | Tokens in and out | Within a data zone (for example, the US or the EU) | EU or US processing requirements with more capacity than regional | Only some zones and models |
| **Provisioned, Global / Data Zone / Regional** | Reserved **provisioned throughput units (PTUs)**, by the hour; discounts with monthly or yearly reservations | Matches the global, data zone or regional scope | Steady, high-volume, latency-sensitive production traffic | You pay for capacity whether or not you use it; size it from real traffic |
| **Global Batch / Data Zone Batch** | Tokens, at roughly **half** the Standard price (confirm on the pricing page) | Global or data zone | Large asynchronous jobs: backfills, nightly classification, evaluations | Results within a target window (often 24 hours), not seconds; separate enqueued-token quota |
| **Developer** (fine-tuned models, where offered) | Tokens, **no hourly hosting fee** | Varies | Testing and evaluating fine-tuned models | No SLA and limited lifetime; not for production (check current terms) |
| **Managed compute** (open models on your own VMs) | VM or GPU hours | Your chosen region | Open models you need full control over | You pay for the machine 24/7 unless you scale it down |

**How to choose:**

1. Start with **Global Standard** if your data rules allow it, otherwise **Data Zone** or **Standard**.
2. Move anything that can wait to **Batch**.
3. Consider **Provisioned** only once you have **weeks of real traffic data** showing a steady, high baseline, or when you need guaranteed latency.
4. Mix them: provisioned for the steady baseline, Standard for the peaks (spillover), batch for the backlog.

Where the transport analogy breaks: a leased car can squeeze in one more passenger at rush hour. A provisioned deployment can't: past its capacity, calls get 429s unless something sends the overflow to Standard.

> **Boundary check:** the deployment type decides **where** data may be processed as well as what you pay. Global Standard can process anywhere in the world, so a cheaper option your data rules don't allow isn't an option at all.

> **Mini-challenge:** AirPure's rules say ticket text must be processed in the EU. Live tickets need answers in seconds; a 200,000-ticket backlog can wait until morning. Which deployment types?

<details><summary>Answer</summary>

Data Zone Standard (EU) for live tickets and Data Zone Batch (EU) for the backlog, if both are offered for your model in the EU zone. You give up Global Standard's higher default quota and earliest model access.

</details>

### Reading the price list without hard-coding it

Prices change, differ by region and deployment type, and new models arrive every few months. So in this playbook we **never** write a price. Instead we use variables you fill from the **Azure OpenAI pricing page** and the **Azure pricing calculator** for your region and deployment type:

| Variable | Meaning | Usually quoted as |
|---|---|---|
| `P_in` | Price per input token | per 1 million tokens |
| `P_cin` | Price per **cached** input token | per 1 million tokens |
| `P_out` | Price per output token (includes reasoning) | per 1 million tokens |
| `P_emb` | Price per embedding token | per 1 million tokens |
| `P_ptu_h` | Price per PTU per hour (or the reservation price) | per PTU-hour or per month |
| `P_search` | Azure AI Search cost per search unit per month | per unit-month |

> **Watch out!** Prices are usually quoted **per 1 million tokens**. A classic spreadsheet bug is multiplying token counts by a per-million price without dividing by 1,000,000. Your estimate is then a million times too high, and someone panics.

**Edge cases and exceptions:**

- **Not every model has a cached-input price.** Where `P_cin` isn't listed, set it equal to `P_in` in your sheet, not zero.
- **The same model differs by deployment type and region.** Keep one row of variables per deployment you actually use, with the date you copied them.

## Part 4: The universal cost formula

Every model call, in every feature, is priced by the same formula:

```plaintext
cost per call = ( uncached_input_tokens × P_in
                + cached_input_tokens   × P_cin
                + output_tokens         × P_out ) / 1,000,000

where output_tokens already includes hidden reasoning tokens
```

And every feature is a **sum of calls**:

```plaintext
cost per request = Σ cost per call            (all model calls in the request)
                 + embedding calls             (query embedding for RAG)
                 + retries and failed calls    (they still cost money)

monthly cost     = cost per request × requests per day × 30
                 + fixed monthly costs          (AI Search units, PTUs, hosting fees, APIM)
```

Now let's price the AirPure Support Copilot, feature by feature.

**In plain English:** count the tokens of each kind, multiply each by its price, add up the calls a request makes, then multiply by how many requests you get. Every cost question on this page is that sentence.

> **Boundary check:** an **average** request hides the expensive tail. Long chats, big photos and agent loops sit in the p95, and a few of them can be a large share of the bill. Price the p50 and the p95, and log both.

**Edge cases and exceptions:**

- **Cancelled streams still cost.** If the customer closes the tab, you pay for the tokens generated before you stopped the call, and for all of them if you never pass the cancellation on.
- **Failures can be billed.** A call that times out on your side may have finished on the server. Retries multiply cost only when the failed attempts consumed tokens; throttled 429s are rejected before the model runs, so they normally cost nothing (check the current billing docs).

> **Note:** the token counts below are **illustrative assumptions** for planning practice. Measure your own from `usage` in real responses.

### Example 1: the ticket form (extraction)

```plaintext
System rules + schema   1,500 tokens   (stable, cacheable prefix)
Priya's ticket            300 tokens   (variable, last)
Output (the form)         250 tokens

First call of the day (no cache):
  cost = (1,800 × P_in + 250 × P_out) / 1,000,000

Warm cache (the 1,500-token prefix hits; on GPT-5.5 and earlier, caching works in 128-token steps
after the first 1,024, so the cached part is a little under or equal to the stable prefix;
GPT-5.6 and later have no 128-token rounding but may charge for the cache write):
  cost ≈ (300 × P_in + 1,500 × P_cin + 250 × P_out) / 1,000,000
```

> **Aha!** With a warm cache, most of the input is billed at the discounted rate. And look at the output: 250 tokens, multiplied by the **most expensive** price. A tighter schema (shorter enums, no chatty `explanation` field) saves more than any prompt-trimming.

> **Mini-challenge:** a developer trims the system rules and schema from 1,500 to 1,000 tokens to "save money". What happens to the cache, and to the bill?

<details><summary>Answer</summary>

The prefix drops below the 1,024-token minimum, so nothing is cached any more. All 1,300 input tokens are now billed at `P_in`, which can cost more than the old 300 at `P_in` plus 1,500 at `P_cin`. Check `cached_tokens` before and after any "saving".

</details>

### Example 2: one RAG chat turn

```plaintext
System rules                       800 tokens   (cacheable)
Conversation summary               300 tokens
Retrieved chunks: 5 × 400 =      2,000 tokens
The customer's question             50 tokens
Answer with citations              300 tokens
Query embedding                     50 tokens   (embedding model)

cost ≈ (2,350 × P_in + 800 × P_cin + 300 × P_out) / 1,000,000     (chat model)
     + (50 × P_emb) / 1,000,000                                      (embedding)
     + a share of the monthly Azure AI Search cost                    (fixed)
```

> **Aha!** The retrieved chunks are **two-thirds** of the input. Going from top-5 to top-3 chunks (if your retrieval evaluation says quality holds, see [Chapter 3](#azure-rag-search)) cuts input by about 800 tokens on **every** turn.

### Example 3: an agent with three tool calls

Agents are where costs surprise people, because **every round re-sends everything**:

```plaintext
Round 1: input 1,200 (rules + tools + ticket)           output  60 (call lookup_order)
Round 2: input 1,200 + 60 + 300 tool result = 1,560      output  60 (call check_warranty)
Round 3: input 1,560 + 60 + 300 = 1,920                  output  60 (call create_replacement_request)
Round 4: input 1,920 + 60 + 300 = 2,280                  output 300 (final reply)

Total input  = 1,200 + 1,560 + 1,920 + 2,280 = 6,960 tokens
Total output =    60 +    60 +    60 +   300 =   480 tokens

cost ≈ (6,960 × input price, partly cached + 480 × P_out) / 1,000,000
```

> **Aha!** A single call would have used **1,200** input tokens. The agent used **6,960**, almost six times as many, before counting retries. That's not a reason to avoid agents; it's a reason to use the **least autonomy that works** ([Chapter 4](#azure-agents)): if the steps are always the same, a fixed workflow makes **one** model call and runs the lookups in code.

> **Boundary check:** the growth is per round, so it compounds with every extra tool call: each round re-sends everything before it. Caching helps, because the rules and tools at the front are a stable prefix, but the growing tail of tool results is new input every time.

```mermaid
flowchart TB
  R1["Round 1<br/>1,200 in, 60 out"] --> R2["Round 2<br/>1,560 in, 60 out"]
  R2 --> R3["Round 3<br/>1,920 in, 60 out"]
  R3 --> R4["Round 4<br/>2,280 in, 300 out"]
  R4 --> T["Total<br/>6,960 in, 480 out"]
  W["Fixed workflow instead<br/>lookups in code, 1 model call"] --> T2["Total<br/>about 1,800 in, 300 out"]
```

### Example 4: the monthly projection at 10,000 tickets a day

```plaintext
Tickets per month = 10,000 × 30 = 300,000

Routing (measured in the pilot, illustrative):
  40% simple  ("where is my order?")  -> small model, ~600 in / 120 out
  60% complex                         -> main model, extraction + reply draft

Monthly model cost =
    120,000 × (600 × Ps_in + 120 × Ps_out) / 1e6              (small model prices Ps_*)
  + 180,000 × cost_per_complex_ticket                           (Examples 1 and 2 combined)
  + retries (measured rate, say r = 2%) × the above
  + fixed: AI Search units × P_search + APIM tier + monitoring
```

Lay it out as a simple sheet the whole team can read:

| Line | Volume / month | Tokens per item | Price variable | Monthly cost |
|---|---|---|---|---|
| Triage, small model | 300,000 | 400 in / 20 out | `Ps_in`, `Ps_out` | formula |
| Simple tickets, small model | 120,000 | 600 in / 120 out | `Ps_in`, `Ps_out` | formula |
| Extraction, main model | 180,000 | 1,800 in (1,500 cached) / 250 out | `P_in`, `P_cin`, `P_out` | formula |
| Reply draft, main model | 180,000 | 1,200 in / 300 out | `P_in`, `P_out` | formula |
| Retries (2%) | — | — | — | 2% of the above |
| Azure AI Search | fixed | — | `P_search` × units | fixed |
| **Total** | | | | **sum** |

Then compare it with the **value**: tickets per month × minutes saved per ticket × the cost of an agent's minute. If the value isn't several times the cost, rethink the design before you optimise the prompt.

**A real-life worked example.** The sheet in tokens, before any price:

| Line | Input tokens / month | Output tokens / month |
|---|---|---|
| Triage | 300,000 × 400 = 120 M | 300,000 × 20 = 6 M |
| Simple tickets | 120,000 × 600 = 72 M | 120,000 × 120 = 14.4 M |
| Extraction | 180,000 × 1,800 = 324 M (270 M cached) | 180,000 × 250 = 45 M |
| Reply draft | 180,000 × 1,200 = 216 M | 180,000 × 300 = 54 M |
| **Total** | **732 M** | **119.4 M** |

Output is only 14% of the tokens, but at several times the input price it can be a third or more of the model bill. That's where tight schemas pay.

### Example 5: embedding a 5,000-page knowledge base

```plaintext
Pages                   5,000
Tokens per page         ~500 (measure!)            -> 2,500,000 tokens
Chunk overlap ~15%                                  -> ~2,875,000 tokens to embed
One-off embedding cost  = 2,875,000 × P_emb / 1,000,000

Weekly refresh: only changed pages (say 5%)         -> ~144,000 tokens per week
Weekly cost             = 144,000 × P_emb / 1,000,000

Chunks (400 tokens each)                            -> ~7,200 chunks
Vector storage (1,536 dims × 4 bytes each)          -> ~7,200 × 6 KB ≈ 44 MB of raw vectors
```

> **Aha!** Embedding a whole knowledge base is usually **cheap**, a one-off cost. The costs that keep running are the **search service** (units, replicas, storage) and the **chat tokens** of every question. And the most wasteful embedding bill comes from re-embedding **unchanged** documents every night. Hash each chunk; only re-embed what changed. ([Embeddings in depth](#azure-embeddings).)

> **Boundary check:** "cheap" stops at re-embedding everything. A new embedding model, a new chunking strategy or a new heading-path rule all mean the full 2,875,000 tokens again, plus a parallel index while you test it.

## Part 5: Provisioned vs pay-as-you-go, the break-even

When does leasing the car beat taking taxis?

```plaintext
Monthly provisioned cost  = PTUs × P_ptu_h × 730 hours     (or the reservation price)
Monthly pay-as-you-go     = monthly tokens × blended price per token

blended price per token   = (input_share × P_in + cached_share × P_cin + output_share × P_out) / 1e6

Break-even monthly tokens = Monthly provisioned cost ÷ blended price per token
```

But tokens per month aren't enough, because PTUs are sized for your **peak** throughput, not your average. Ask four questions:

| Question | Points towards provisioned when... |
|---|---|
| How steady is traffic? | A high, flat baseline for most hours of the day |
| What's the peak-to-average ratio? | Low; a spiky workload wastes reserved capacity at night |
| Is latency critical? | Yes; provisioned gives more predictable latency |
| Are you hitting Standard quota limits? | Yes, even after spreading across deployments and regions |

Use the **capacity calculator** in the Foundry portal (and Microsoft's PTU sizing guidance) with your real token shapes, input and output per call, and calls per minute at peak. Then consider a **hybrid**: provisioned for the baseline, Standard for overflow.

The hybrid as a picture, with each kind of traffic on the meter that suits it:

```mermaid
flowchart LR
  live["Live requests"] --> fits{"Inside the<br/>provisioned capacity?"}
  fits -->|"yes"| ptu["Provisioned deployment<br/>the steady baseline"]
  fits -->|"no, a peak"| spill["Standard deployment<br/>spillover"]
  later["Work that can wait"] --> bat["Global Batch<br/>the backlog"]
```

> **Real-world scenario:** AirPure's ticket volume is flat from 08:00 to 20:00 and almost zero at night. A provisioned deployment sized for the day would sit idle half the time. Their answer: Global Standard for live tickets, Global Batch for the overnight backlog, and a review of provisioned every quarter as volume grows.

> **Watch out!** Provisioned capacity bills **by the hour, from the moment it's deployed**. A forgotten test PTU deployment is the AI equivalent of leaving the oven on for a month.

**A real-life worked example.** Suppose the provisioned deployment AirPure would need for its daytime peak costs the same as about 2 billion blended tokens a month (illustrative). Example 4 uses about 850 million. Pay-as-you-go wins by a wide margin, and the flat-by-day, quiet-by-night traffic makes it wider still.

**Edge cases and exceptions:**

- **Utilisation over 100% means 429s**, not a bigger bill. Without spillover to Standard, a busy hour on provisioned fails calls instead of serving them.
- **Reservations commit you.** A yearly reservation lowers the hourly price, but you pay it even after traffic moves to a newer model. Reserve only what you'll still need.

> **Mini-challenge:** volume grows to 40,000 tickets a day, flat from 08:00 to 20:00. Does provisioned make sense now?

<details><summary>Answer</summary>

Re-run the break-even. Roughly 3.4 billion tokens a month crosses the illustrative 2 billion, but PTUs are sized for peak, and the night is still empty. A provisioned baseline for daytime traffic with Standard spillover is worth sizing; full provisioning for 24 hours probably isn't.

</details>

## Part 6: Every lever that cuts the bill

[Chapter 6](#azure-production) listed the top ten. Here's the complete toolbox, with what each one saves and the trap to avoid.

| Lever | How it works | Typical impact | Watch out |
|---|---|---|---|
| **Shorter prompts** | Remove rules that don't measurably help; write output rules once | Medium | Measure with your eval set before and after ([Prompt engineering](#azure-prompt-engineering)) |
| **Prompt caching layout** | Stable content first (rules, schema, examples, tool definitions); variable content last; keep the prefix byte-identical | High on long, repeated prompts | One changing timestamp at the top breaks every cache hit |
| **Output caps** | `max_completion_tokens` / `max_output_tokens` on every call | Protects against runaways | Too tight causes `length` cut-offs; monitor `finish_reason` |
| **Brief outputs** | Tight schemas, enums instead of free text, "max 3 sentences" | High, because output is expensive | Don't drop fields people actually use |
| **Smaller models** | Use a mini or nano-class model where the eval says quality holds | Very high | Measure on your own data, not on benchmarks |
| **Routing and cascades** | A small model triages; only hard cases go to the large model | High | The triage model's mistakes cost money too; measure both |
| **Model router** | A Foundry model router deployment picks a model per request | Medium to high | Less control and harder debugging. The GA router (version `2025-11-18`) offers Balanced, Quality and Cost modes; Auto mode and per-request controls are still preview. Its context window is the smallest in its pool |
| **Lower `reasoning_effort`** | Less hidden thinking on reasoning models | High for reasoning models | Hard tickets may need more; route rather than lowering globally |
| **Batch API** | Asynchronous jobs at roughly half price | High for backlogs | Not for anything a user is waiting on |
| **Semantic caching** | API Management stores answers and serves similar questions from cache | High for repetitive FAQs | Wrong answers get cached too; scope the cache per tenant and per language; expire on document changes |
| **RAG top-k and chunk size** | Fewer, better chunks via hybrid search and the semantic ranker | Medium to high | Too few chunks lowers recall; tune with retrieval metrics |
| **Summarised memory** | Carry a short summary, not the full transcript | High for long chats | Summaries can lose facts; keep ids and key values verbatim |
| **Fewer tools per call** | Only show tools that apply to this step | Medium | Hidden tools can't be called; design the steps |
| **Embedding dimensions** | `text-embedding-3` models can return fewer dimensions | Lower storage and search cost | Check retrieval quality after reducing |
| **Embed once, re-embed only changes** | Hash chunks; skip unchanged ones | Medium | Changing the embedding model means re-embedding everything |
| **Avoid `n > 1`** | Generate one answer, not several | Direct saving | Each alternative is billed in full |
| **Deduplicate** | Same ticket submitted twice? Same answer | Medium | Make the dedupe key include anything that changes the answer |
| **Image `detail: low`** | Fixed small token cost per image | High for photo-heavy flows | Fine text becomes unreadable |
| **One retry layer** | Retries live in one place, with a cap | Prevents multiplying costs in outages | Count retries in your logs |
| **Kill switch and budgets** | Turn a feature off or down when spend spikes | Protects against disasters | Decide in advance who can flip it |

**How to choose:** sort by **impact × ease**. For most teams the order is: output caps and brief outputs → caching-friendly prompt layout → routing to smaller models → RAG top-k → batch for backlogs → semantic caching → provisioned throughput.

Here's that order on an impact-and-ease grid. The placements are judgement calls that follow the order above, not measurements; yours will depend on your traffic:

```mermaid
quadrantChart
  title Cost levers, impact against ease
  x-axis Harder to do --> Easier to do
  y-axis Smaller saving --> Bigger saving
  quadrant-1 Do these first
  quadrant-2 Plan for these
  quadrant-3 Last resort
  quadrant-4 Small, easy wins
  Output caps and brief outputs: [0.85, 0.78]
  Caching layout: [0.75, 0.74]
  Routing to smaller models: [0.56, 0.86]
  Fewer RAG chunks: [0.62, 0.64]
  Batch for backlogs: [0.55, 0.6]
  Semantic caching: [0.38, 0.68]
  Provisioned throughput: [0.18, 0.58]
  One answer per call: [0.9, 0.3]
  Fewer tools per call: [0.66, 0.4]
```

> **Aha!** The cheapest token is the one you never send. The second cheapest is the one the cache already paid for. The most expensive is the one a big model writes, and nobody reads.

> **Boundary check:** every lever trades something: quality, latency, freshness or control. Judge each one by **cost per correct answer** on your eval set, not cost per call. A cheaper model that sends twice as many tickets back to Sameer isn't cheaper.

> **Mini-challenge:** of the hook's five leaks, which two levers do you pull first, and which leak needs no lever at all?

<details><summary>Answer</summary>

Summarised memory (history) and RAG top-k (ten chunks): together 4,700 tokens per turn. Fewer tools per call and lower `reasoning_effort` follow. The retry stack needs no lever, just a design fix: one retry layer, with a cap.

</details>

### Prompt caching layout, visually

```mermaid
flowchart TB
  A["1 · System rules<br/>never changes"] --> B["2 · Output schema and examples<br/>never changes"]
  B --> C["3 · Tool definitions<br/>same order every time"]
  C --> D["4 · Retrieved chunks<br/>changes per question"]
  D --> E["5 · The ticket or question<br/>changes every time"]
  A -.- K["Cacheable prefix<br/>1,024 tokens or more, byte-identical"]
  C -.- K
```

> **Watch out!** Things that silently break the cache: putting today's date or a request id in the system prompt, shuffling tool order, adding a per-user greeting at the top, or "minor" prompt edits deployed one server at a time. If `cached_tokens` is always zero on long prompts, one of these is the cause.

**Edge cases and exceptions:**

- **The cache is short-lived.** Entries expire after minutes of no use (check current docs), so a prompt used once an hour rarely hits. Batch similar work together.
- **The prefix is per deployment.** Two deployments of the same model don't share a cache, so spreading traffic evenly also spreads the warm-up.

## Part 7: Budgets, monitoring and chargeback

You can't control what you can't see. Here's the monitoring stack, from the bill down to the single call.

**The everyday analogy:** a quarterly electricity bill tells you that you spent too much; a smart meter tells you it was the immersion heater, left on since Tuesday. Cost Management is the bill. Token logs per call are the smart meter.

> **Boundary check:** billing data lags, often by many hours. Budget alerts catch a month going wrong; only per-call token metrics catch an hour going wrong.

| Layer | Tool | What you get | Set this up |
|---|---|---|---|
| **The bill** | Azure Cost Management | Spend per subscription, resource group and tag; forecasts | Budgets with alerts at 50%, 80%, 100% and forecasted overspend |
| **Tags** | Azure resource tags | Who owns which spend | `app=airpure-copilot`, `env=prod`, `team=support-ai`, `costcenter=...` on every resource |
| **Platform metrics** | Azure Monitor metrics on the Foundry resource | Tokens processed (input, output), requests, throttled calls, provisioned utilisation | Dashboards and alerts on token rate and 429s (metric names vary; check the "Monitor Azure OpenAI" page) |
| **Gateway** | API Management AI gateway policies | Per-consumer token limits, token quotas, token metrics with custom dimensions | Token-limit and emit-token-metric policies per product or subscription key |
| **Application** | Your logs and Application Insights | Tokens per run, per feature, per tenant, cached and reasoning tokens | The content-free log line from [Calling the model](#azure-api-calls) |
| **Quality vs cost** | Your evaluation reports | Cost per correct answer | Report tokens and cost next to accuracy on every eval run |

### API Management: the cost referee

With **API Management** in front of your model deployments ([Chapter 6](#azure-production)):

- The **token limit** policy caps tokens per minute (and optionally a quota per hour, day or month) per subscription key, app or user. One noisy client can no longer starve the others.
- The **emit token metric** policy sends prompt, completion and total tokens to Application Insights with **dimensions you choose**, such as subscription id, client app or tenant.
- **Semantic caching** policies look up and store answers for similar prompts, backed by a Redis-compatible cache and an embeddings deployment.

Policy names have been generalised over time from Azure OpenAI-specific to LLM-generic versions; check the API Management "AI gateway" documentation for the current names.

> **Boundary check:** the referee only sees traffic that goes through it. A script calling the Foundry endpoint directly bypasses every limit and metric. Allow model access only from the gateway's identity and network.

### Chargeback per tenant or team

If several teams or customers share one deployment:

1. Give each a **separate APIM subscription key** (or pass a tenant id header your gateway trusts).
2. Emit token metrics with a **tenant dimension**.
3. Multiply each tenant's tokens by the price variables at month end.
4. Show each team its own cost **per useful outcome**, not just per token.

**Edge cases and exceptions:**

- **Shared fixed costs** (AI Search units, the APIM tier) have no tokens. Split them by an agreed key, such as each team's share of queries, and write the key down.
- **Shared cache savings.** When one team's calls warm the cache, the next team's are cheaper. Charge at the rates each team actually got, from `cached_tokens`.

> **Real-world scenario:** once AirPure showed the marketing team that their "summarise every ticket from last year in real time" job cost more than the whole live support assistant, the job moved to the Batch API the same afternoon. Visibility changes behaviour faster than policies do.

### Alerts worth setting

| Alert | Fires when | Why |
|---|---|---|
| **Daily spend** | Forecast above budget | Catch leaks within a day, not at month end |
| **Tokens per run** | p95 tokens per request up 30% week on week | A prompt or retrieval change made requests fatter |
| **Cache hit ratio** | `cached_tokens / prompt_tokens` drops sharply | Someone broke the stable prefix |
| **Reasoning share** | Reasoning tokens over a set share of output | Reasoning effort too high for the job |
| **429 rate** | Throttling above a few percent | Quota pressure; retries are adding cost |
| **Truncations** | `finish_reason = length` above a threshold | Caps too tight, or inputs growing |

> **Mini-challenge:** at 10:00 on Tuesday the cache hit ratio falls from 70% to zero. Nothing else changed except a deploy at 09:55. What do you check first?

<details><summary>Answer</summary>

The prompt's first 1,024 tokens. A new date stamp, request id, greeting or tool order in the stable prefix is the usual cause. Diff the rendered prompt before and after the deploy.

</details>

## The cost-control architecture at a glance

Here's how the budgets, metrics and chargeback from Part 7 connect on Azure. Every box with an icon is a real Azure service, shown with Microsoft's official architecture icon. Click **Enlarge** to see it full screen.

```mermaid
flowchart TB
  APP["Copilot services<br/>Container Apps"] --> GW["API Management<br/>token-limit and emit-token-metric policies"]
  GW --> FM["Foundry Models<br/>Standard and Provisioned deployments"]
  GW --> BT["Azure OpenAI Batch<br/>lower price, 24-hour target"]
  GW -.->|"tokens per team and product"| AI["Application Insights"]
  AI --> LA["Log Analytics<br/>chargeback queries"]
  FM -.->|"usage metrics"| MON["Azure Monitor<br/>alerts on spikes"]
  MON --> CM["Cost Management<br/>budgets and tags per team"]
  LA --> GF["Managed Grafana<br/>cost-per-ticket dashboard"]
```

## Part 8: A cost review checklist

Run this before launch, and again every quarter.

**Design**
- [ ] Is this the **least autonomy** that works (workflow before agent)?
- [ ] Is there a **cascade**: small model first, large model only when needed?
- [ ] Could any part run as **batch**?
- [ ] Is the **deployment type** chosen from real traffic data (and data rules)?

**Prompts and outputs**
- [ ] Stable content first, variable content last; the prefix is **byte-identical** across calls.
- [ ] Every call has an **output cap**.
- [ ] Output schemas are **tight**: enums, short fields, no unused fields.
- [ ] Only the **tools that apply** are sent.
- [ ] Reasoning models use the **lowest effort** that passes the eval.

**Data and retrieval**
- [ ] RAG **top-k** and chunk size are tuned with retrieval metrics.
- [ ] Chat history is **summarised**, not resent in full.
- [ ] Embeddings are computed **once** and only re-computed for changed chunks.
- [ ] Images use `detail: low` unless high detail is proven necessary.

**Operations**
- [ ] Token counts (input, cached, output, reasoning) are **logged per call**.
- [ ] One **retry layer**, with a cap.
- [ ] Budgets and alerts in **Cost Management**; token metrics per consumer in **API Management**.
- [ ] No forgotten **provisioned** or **fine-tuned hosting** deployments in dev and test.
- [ ] Every eval report shows **cost per correct answer**.

## Mini-challenges

> **Mini-challenge 1:** Take ten real tickets in two languages. Count tokens with `o200k_base` and `cl100k_base`. How much more does the non-English version cost on each tokenizer?

> **Mini-challenge 2:** Build the Example 4 sheet for your own feature in a spreadsheet, with `P_in`, `P_cin`, `P_out` as cells. Fill them from the Azure pricing page for your region and deployment type. What happens to the monthly total if the cache hit rate drops from 80% to 0%?

> **Mini-challenge 3:** Rewrite an agent that always calls the same three tools in the same order as a fixed workflow with one model call. Measure total input tokens before and after.

> **Mini-challenge 4:** Add an `emit token metric` policy in API Management with a `tenant` dimension, and build a workbook chart of tokens per tenant per day.

### Check yourself

1. Why can a reasoning model cost more than its visible answer suggests?

<details><summary>Answer</summary>

Hidden reasoning tokens are billed as output, often many times the visible answer, and you never see them.

</details>

2. What breaks prompt caching, and where in the response do you see it?

<details><summary>Answer</summary>

Anything that changes the prefix: a date or id at the top, reordered tools, per-user text first. You see it as `cached_tokens` dropping in `usage`.

</details>

3. Why does an agent with three tool calls use far more input tokens than a single call?

<details><summary>Answer</summary>

Every round re-sends the rules, tools, ticket and all earlier results: 6,960 tokens instead of 1,200 in Example 3.

</details>

4. When does provisioned throughput make sense, and when is it a trap?

<details><summary>Answer</summary>

For a steady, high baseline or when latency must be predictable. It's a trap for spiky or night-quiet traffic, because you pay every hour.

</details>

5. Which is usually more expensive per token: input or output? What does that mean for your schema design?

<details><summary>Answer</summary>

Output. Keep schemas tight: enums, short fields, no unused or chatty fields.

</details>

6. Nandini's budget email says 312%. Which two numbers do you pull first?

<details><summary>Answer</summary>

Tokens per request (p50 and p95) by feature, from your logs, and the request count. Together they say whether requests got fatter or more numerous.

</details>

## Sources

- Microsoft Learn: *Prompt caching with Azure OpenAI in Microsoft Foundry Models*: https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/prompt-caching
- Microsoft Learn: *Deployment types for Microsoft Foundry Models* (Standard, Global, Data Zone, Provisioned, Batch, Developer)
- Microsoft Learn: *Provisioned throughput* concepts, onboarding and cost guidance, and the PTU capacity calculator
- Microsoft Learn: *Getting started with Azure OpenAI global batch deployments*
- Microsoft Learn: *Plan to manage costs for Azure OpenAI* and *Monitor Azure OpenAI* (metrics)
- Microsoft Learn: *Azure OpenAI vision* (image token calculation) and *reasoning models* (reasoning tokens)
- Microsoft Learn: *Manage fine-tuning costs in Microsoft Foundry*: https://learn.microsoft.com/en-us/azure/foundry/fine-tuning/cost-management
- Microsoft Learn: *AI gateway capabilities in Azure API Management* (token limit, emit token metric, semantic caching policies)
- Microsoft Learn: *Azure Cost Management* budgets and alerts
- Azure OpenAI pricing page and the Azure pricing calculator (always the source for current prices)
- tiktoken on GitHub (OpenAI's tokenizer library)

Prices, deployment types and feature availability change often and differ by region: always check the current Microsoft pages before you estimate.
