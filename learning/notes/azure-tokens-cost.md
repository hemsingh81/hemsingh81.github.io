---
title: Tokens and cost engineering
track: Azure AI Playbook
date: 2026-12-01
summary: How AI is really billed on Azure. It covers every kind of token, every deployment and pricing option, worked cost formulas for real features, when reserved capacity is cheaper than pay-as-you-go, every way to cut the bill, and the budgets and monitoring that prevent surprises.
---

The first real bill is three times higher than the plan. There is not one new customer, and nobody can remember buying anything. After this page, you can see everything that you pay for, price a feature before you build it, and make the bill smaller.

## Learning objectives

After reading this page, you'll be able to:

- List every kind of token on your bill
- Estimate the cost of a feature with one formula
- Choose between pay-as-you-go, batch and reserved capacity
- Reduce cost with safe, measured changes
- Set budgets, monitoring and alerts

## In short

On Azure, AI is billed mostly in **tokens** (small pieces of text). Tokens hide in places you may not expect:

- retrieved chunks (document pieces that search returns);
- tool definitions and chat history;
- images, hidden "thinking" and retries.

This page shows you how to:

- **see** every token;
- **price** any feature with a simple formula (no made-up numbers);
- choose the right **deployment type**;
- use the **levers** (ways to save) that make the bill small and predictable.

> **Related tracks:** Read [LLMOps and AI Evaluation: Ch 9 · AI FinOps, latency engineering and semantic caching](#llmops-finops). Also read [RAG and LLM Applications: Ch 11 · Multimodal RAG, latency engineering and production resilience](#rag-multimodal-latency).

## Words you need

| Word | Simple meaning |
|---|---|
| Token | A small piece of text. Models count and bill in tokens. |
| Tokenizer | The tool that cuts text into tokens |
| Input tokens | Everything you send to the model |
| Output tokens | Everything the model writes back |
| Cached tokens | Repeated input at the start of a prompt, billed cheaper |
| Reasoning tokens | Hidden thinking tokens, billed as output |
| Embedding | A list of numbers that shows the meaning of a text |
| Deployment type | Where the model runs and how you pay for it |
| PTU | A unit of reserved model capacity |
| Pay-as-you-go | You pay only for what you use |
| Batch | Send many requests together and get results later, cheaper |
| Quota | The most you are allowed to use in a set time |
| p50 / p95 | 50 or 95 out of 100 cases are at or below this value |
| Break-even | The point where two choices cost the same |

## The hook: the invoice that tripled

It is the first working day of the month, 08:40. Kavya opens an email from Cost Management. Its subject is "Forecast: 312% of budget".

She forwards it to the team with one line. It says: "Before I take this to the managers, tell me what we bought." It is the AirPure team's first month in production. The pilot cost almost nothing.

Then the invoice arrived, three times bigger than the estimate. Nobody changed the model. Nobody added users. What happened?

They search for the reason and find:

- the new "reply drafter" sends the **whole chat history** again on every turn;
- RAG retrieves **ten** chunks, and the plan counted only five;
- the agent has **18 tool definitions**, and they are sent with every call;
- a reasoning model thinks hard about **"where is my order?"**;
- three layers retry (SDK, app and gateway), each up to three times. So one repeated failure becomes as many as 27 calls.

> **Aha!** AI costs do not jump because of one big decision. They **leak** through many small ones, and you cannot see them in a demo. Cost engineering means making every token visible. Then you ask: "Is this token worth its cost?"

**A real-life worked example.** The estimate assumed one RAG chat turn of 3,150 input tokens ([Example 2](#azure-tokens-cost/h-example-2-one-rag-chat-turn)). Here is what production really sent (illustrative):

| Leak | Extra input tokens per turn |
|---|---|
| Full history (3,000) instead of a 300-token summary | +2,700 |
| Ten chunks instead of five (5 × 400) | +2,000 |
| 18 tool definitions at about 100 tokens each | +1,800 |
| **Total per turn** | **3,150 + 6,500 = 9,650**, about three times the plan |

No single line looks very big. Together they make the invoice.

Now let's become a team that predicts the bill to within ten percent.

## Part 1: What a token really is

Before you can price anything, you need to know what gets counted.

In [Chapter 1](#azure-how-ai-thinks) you learned about tokens: the pieces of words that a model reads and writes. Here is what matters for money.

> **Aha!** Tokens are like the **clicks of a taxi meter**. The meter does not care how important your trip is. It counts distance. The model's meter does not care how clever your prompt is. It counts tokens in and tokens out.

For **English** text, a rough rule is about **4 characters per token**, or about **¾ of a word**. But the rule stops working as soon as you use another language.

But a taxi has one price, and tokens have several (Part 2). Also, the meter counts passengers you did not know were in the car: tool definitions, schemas and history.

> **Boundary check:** "4 characters per token" works for normal English text. Order numbers, JSON, code, web addresses and long numbers usually need more tokens per character. This is because the tokenizer has seen fewer of them as whole words.

> **Mini-challenge:** Geeta's next email is 300 English words. About how many input tokens is that? What is the only way to know exactly?

<details><summary>Answer</summary>

About 400 (300 ÷ ¾). To know exactly, read `usage.prompt_tokens` from the response. It also includes the message wrappers and everything else you sent.

</details>

### Different languages, different meters

Tokenizers are built from the text they were trained on, which is mostly English. Text in other scripts (Hindi, Tamil, Arabic, Thai and many more) usually needs **more tokens for the same meaning**. Newer tokenizers are much better at this than older ones. But the difference rarely disappears completely.

> **Watch out!** Say AirPure starts support in Hindi. The **same ticket** in Hindi can cost much more than in English, for input and output. Never use an English cost estimate for another language. **Count your own samples.**

**Edge cases and exceptions:**

- **Tickets with mixed languages** ("fan bahut noisy hai, replacement chahiye") are common in real inboxes. They split into tokens differently from either single language. Include them in your sample.
- **The reply costs more too.** A Hindi ticket usually gets a Hindi reply. So the difference also applies to output, the expensive side.

### Tokenizers you'll meet

| Tokenizer (tiktoken name) | Used by | Note |
|---|---|---|
| `o200k_base` | GPT-5.x models, plus the deprecated (being phased out) GPT-4o and GPT-4.1 families and the retired o-series (check the encoding for GPT-6.x models) | Bigger vocabulary. Better for many languages other than English |
| `cl100k_base` | GPT-4, GPT-3.5 Turbo, `text-embedding-3-small` / `-large`, `text-embedding-ada-002` | Still used to count embedding tokens |
| Model-specific | Llama, Mistral, Phi and other catalogue models | Each has its own tokenizer. Use its Hugging Face tokenizer to count |

> **Boundary check:** if you count with the wrong tokenizer, you get a wrong number that looks sure. On a GPT-5.x prompt, `cl100k_base` is usually close for English and further off for other scripts. For example, somebody counts a Hindi ticket for a GPT-5.x model with `cl100k_base`. The number looks exact, and it is wrong. Use the encoding that matches the model. Treat any local count as an estimate.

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

> **Try this yourself:** run that code with `o200k_base`, then with `cl100k_base`. Then paste ten of your real tickets in each language you support. That small table is worth more than any rule from a blog post.

### The hidden overhead: messages, tools and schemas

"Geeta's ticket has 300 tokens," says Kavya. "Why do we pay for 1,800?"

"Her ticket doesn't travel alone," you say. "The rules and the form travel with it, on every call." A chat request also contains:

| Hidden passenger | Roughly what it costs | Why |
|---|---|---|
| **Message wrappers** | A few tokens per message, plus a few to start the reply | Each role and message border is turned into tokens |
| **Tool definitions** | The JSON of every tool's name, description and parameters, on every call | Tools are added into the prompt that the model sees |
| **Structured output schema** | The schema itself | The model reads it too |
| **Images** | From tens to thousands of tokens each (Part 2) | Images are turned into tokens |
| **Chat history** | Every earlier turn, again, on every call | Models have no memory between calls |
| **Retrieved chunks** | Top-k × chunk size (number of pieces × size of each) | RAG puts documents into the prompt |

```python
# Shape only: an estimate for chat messages. The exact overhead varies by model,
# so always compare with usage.prompt_tokens from a real response.
def estimate_chat_tokens(messages, enc, per_message=3, reply_priming=3):
    total = reply_priming
    for m in messages:
        total += per_message + len(enc.encode(m["role"])) + len(enc.encode(m["content"]))
    return total
```

> **Aha!** The **only** count that matters is `usage.prompt_tokens` in a real response. Your estimate is for planning. The response is the truth. Log it on every call ([Calling the model](#azure-api-calls)).

**A real-life worked example.** The agent's 18 tool definitions are about 100 tokens each on average (illustrative). That is 1,800 tokens on every call. Over the four rounds of [Example 3](#azure-tokens-cost/h-example-3-an-agent-with-three-tool-calls), that is 7,200 input tokens used only to describe tools. The agent never uses most of them for Geeta's ticket. If you show only the three tools that apply, this falls to 1,200.

## Part 2: Every kind of token on your bill

Not all tokens cost the same. This part lists each kind and where you see it.

> [!CAUTION]
> Hidden reasoning tokens are billed as output. A short answer can still cost a lot.

Here is the full list. Look at the last column: it says which price each kind has.

| Token type | What it is | Where you see it | How it's billed |
|---|---|---|---|
| **Input (prompt)** | Everything you send: instructions, history, chunks, tools, schema, the ticket | `usage.prompt_tokens` / `input_tokens` | Input price |
| **Cached input** | Input tokens that match the same **start** (prefix) of a recent request | `prompt_tokens_details.cached_tokens` (Responses: `input_tokens_details.cached_tokens`) | Cheaper input price on Standard. On Provisioned, cached tokens do not use capacity before GPT-6. GPT-6 counts cache reads and writes at set weights. From GPT-5.6, cache **writes** are reported in `cache_write_tokens` and can be charged |
| **Output (completion)** | Everything the model writes | `usage.completion_tokens` / `output_tokens` | Output price, usually **several times** the input price |
| **Reasoning** | Hidden "thinking" tokens from reasoning models | `completion_tokens_details.reasoning_tokens` | **Billed as output**, even though you never see them |
| **Image** | Images turned into tokens | Part of `prompt_tokens` | Input price (each model has its own formula) |
| **Audio** | Speech in or out for audio and realtime models | Audio token fields in usage | Separate audio prices, usually higher |
| **Embedding** | Text you turn into vectors (lists of numbers) | `usage.prompt_tokens` on the embeddings call | Embedding price (input only, no output) |
| **Fine-tuning training** | Your training data × number of epochs (passes over the data), for most methods | The fine-tuning job details | Training price per token, or per hour for some methods (check) |
| **Fine-tuned hosting** | Keeping a fine-tuned model deployed | Your bill, per hour | An **hourly hosting fee** on most deployment types, even with no traffic |

> **Aha!** Output tokens are the **expensive** ones, often several times the price of input. So "answer in 3 bullet points" controls cost, and not only style.

**In plain English:** a bill is a few meters that run at different prices. Find which meter each token went through, and you know where the money went.

> **Mini-challenge:** a response reports `prompt_tokens` 2,000, `cached_tokens` 1,536, `completion_tokens` 914 and `reasoning_tokens` 900. Write the cost using the formula from Part 4.

<details><summary>Answer</summary>

(464 × `P_in` + 1,536 × `P_cin` + 914 × `P_out`) / 1,000,000. The 900 reasoning tokens are already inside the 914, so don't add them again. The 1,536 cached tokens are 1,024 plus three 128-token steps, the older caching pattern.

</details>

### Reasoning tokens: the invisible meter

Reasoning models think before they answer, and you pay for the thinking.

"One sentence, 14 tokens," Kavya counts. "And we pay for 914?"

"The other 900 are the thinking," you say. "It's on the bill, but you never see it."

```plaintext
Visible answer:   "Your order A-55821 qualifies for a free replacement."   (14 tokens)
Hidden reasoning: (checks warranty rules, dates, repeat-fault policy...)   (900 tokens)
Billed output:    914 tokens
```

Here is that bill as a pie chart. Look for the part that Kavya can read:

```mermaid
pie title Billed output for one reasoning-model answer, in tokens
  "Visible answer" : 14
  "Hidden reasoning" : 900
```

> **Watch out!** A reasoning model for a simple job is like paying a **chess champion to play noughts and crosses**. It will win, slowly, and charge you a champion's price. Use `reasoning_effort="low"` or a model without reasoning for simple work. Keep deep thinking for the tickets that need it.

**Edge cases and exceptions:**

- **Hidden thinking uses up your output cap.** Say `max_completion_tokens` is 500 and reasoning needs 900 tokens. The visible answer can come back empty with `finish_reason` of `length`. You still pay for the 500.
- **The same question can think more or less.** The length of reasoning changes between runs. So plan the budget from the p95 of `reasoning_tokens`, not from the average.

### Image tokens: the tile calculator

Image cost depends on the `detail` setting. The numbers below use the published formula for the GPT-4o generation, which is now deprecated. Newer GPT-5.x and GPT-6.x models use different numbers. So treat this only as an example of the method, and check the vision documentation for your model:

| `detail` | How it's counted | Example |
|---|---|---|
| `low` | A small **fixed** number of tokens (85 for GPT-4o-class models) | Any photo: \~85 tokens |
| `high` | First shrink the image to fit inside 2048 × 2048. Then scale it so its shortest side is 768 px. Count the **512 × 512 tiles** (squares). Each tile costs 170 tokens, plus 85 base | A 1024 × 1024 photo → scaled to 768 × 768 → 4 tiles → 4 × 170 + 85 = **765 tokens** |
| `auto` | The service decides | You cannot predict it |

Here is the `high` calculation for that 1024 × 1024 photo, step by step. `low` is shown below it to compare:

```mermaid
flowchart LR
  img["1024 × 1024 photo<br/>detail high"] --> fit["Fit inside 2048 × 2048<br/>already fits"]
  fit --> short["Scale the shortest side to 768 px<br/>now 768 × 768"]
  short --> tiles["Count 512 × 512 tiles<br/>2 across, 2 down: 4 tiles"]
  tiles --> sum["4 × 170 + 85 base<br/>765 tokens"]
  lowimg["Same photo<br/>detail low"] --> fixed["Fixed cost<br/>85 tokens"]
```

> **Try this yourself:** send the same photo of a damaged unit with `low` and `high`, and compare `prompt_tokens`. Then ask: does "is the casing cracked?" really need 765 tokens of detail?

> **Boundary check:** each model generation has its own tile formula, and `auto` lets the service choose for you. If photos are a big part of your bill, set `detail` yourself. Measure again after every model change.

### Audio and speech

Sound is billed in two very different ways:

| Option | Billed by | Best for |
|---|---|---|
| **Audio-capable models** (realtime, audio in/out) | Audio tokens in and out, at their own prices | Live voice agents with natural conversation |
| **Azure AI Speech** (speech-to-text, text-to-speech) | **Hours** of audio, or **characters** turned into speech | Turning calls into text, then processing the text with a cheaper text model |

[Chapter 5](#azure-beyond-text) shows both. A common way to save money: turn speech into text with Speech, then summarise with a small text model.

> **Boundary check:** this saving loses what text cannot carry: tone of voice, interruptions and live conversation. It fits recorded calls that become tickets, not a live voice agent. For example, yesterday's recorded calls can wait. Geeta, on the phone now, cannot.

## Part 3: Every deployment and pricing option

One decision changes your bill more than any prompt: **how** you deploy the model. You met the deployment types in [Chapter 2](#azure-workbench). Now we look at what they cost.

> **Aha!** Think of **transport**. Standard is a **taxi**: you pay per kilometre and promise nothing. Provisioned is **leasing a car**: you pay a fixed amount each month and the car is always yours. It is cheaper per kilometre only if you drive a lot. Batch is a **goods train**: very cheap per tonne, but it leaves at its own time.

| Option | What you pay for | Data processing | Best for | Watch out |
|---|---|---|---|---|
| **Standard** (regional) | Tokens in and out | In the deployment's region | Data that must be processed in one region. Low or uneven traffic | Lower default quota than Global. Fewer models in some regions |
| **Global Standard** | Tokens in and out | Can be processed in any Azure region in the world (stored data stays in your geography) | Most new apps: highest default quota, newest models first | Check your data-processing rules before you use it |
| **Data Zone Standard** | Tokens in and out | Inside a data zone (for example, the US or the EU) | EU or US processing rules, with more capacity than one region | Only some zones and models |
| **Provisioned, Global / Data Zone / Regional** | Reserved **provisioned throughput units (PTUs)**, by the hour. Cheaper if you reserve for a month or a year | Same as the global, data zone or regional scope | Steady, high-volume production traffic that needs fast answers | You pay for capacity even if you do not use it. Choose the size from real traffic |
| **Global Batch / Data Zone Batch** | Tokens, at about **half** the Standard price (confirm on the pricing page) | Global or data zone | Large jobs that can wait: old data, nightly sorting, evaluations | Results arrive within a time window (often 24 hours), not in seconds. Separate quota for queued tokens |
| **Developer** (fine-tuned models, where offered) | Tokens, with **no hourly hosting fee** | Varies | Testing and evaluating fine-tuned models | No SLA (service promise) and a limited lifetime. Not for production (check current terms) |
| **Managed compute** (open models on your own VMs) | VM or GPU hours | The region you choose | Open models that you need to control fully | You pay for the machine 24/7 unless you make it smaller |

**How to choose:**

1. Start with **Global Standard** if your data rules allow it. If not, use **Data Zone** or **Standard**.
2. Move anything that can wait to **Batch**.
3. Think about **Provisioned** only when **weeks of real traffic data** show a steady, high base level, or when you need a guaranteed response time.
4. Mix them: Provisioned for the steady base, Standard for the busy peaks (spillover), batch for the waiting work.

"Batch costs about half," says Kavya. "Then let's send everything to Batch!"

"Then Geeta may get her answer tomorrow," you say. "But the old tickets don't mind."

There is one more difference between a leased car and provisioned capacity. The car can take one more passenger at busy times. A provisioned deployment cannot. Above its capacity, calls get 429 errors unless something sends the extra calls to Standard.

> **Boundary check:** the deployment type decides **where** data may be processed, and also what you pay. Global Standard can process anywhere in the world. So if your data rules do not allow a cheaper option, it is not an option at all.

> **Mini-challenge:** AirPure's rules say ticket text must be processed in the EU. Live tickets need answers in seconds. A backlog of 200,000 tickets can wait until morning. Which deployment types?

<details><summary>Answer</summary>

Data Zone Standard (EU) for live tickets and Data Zone Batch (EU) for the backlog, if your model offers both in the EU zone. You lose Global Standard's higher default quota and earlier access to new models.

</details>

### Reading the price list without hard-coding it

"So what does a ticket cost?" asks Kavya. "Just give me one number."

"I can give you the tokens," you say. "For the price, we look at today's price page."

Prices change. They differ by region and deployment type, and new models arrive every few months. So this playbook **never** writes a price. We use variables (names for numbers) instead. Fill them from the **Azure OpenAI pricing page** and the **Azure pricing calculator** for your region and deployment type:

| Variable | Meaning | Usually quoted as |
|---|---|---|
| `P_in` | Price per input token | per 1 million tokens |
| `P_cin` | Price per **cached** input token | per 1 million tokens |
| `P_out` | Price per output token (includes reasoning) | per 1 million tokens |
| `P_emb` | Price per embedding token | per 1 million tokens |
| `P_ptu_h` | Price per PTU per hour (or the reservation price) | per PTU-hour or per month |
| `P_search` | Azure AI Search cost per search unit per month | per unit-month |

> **Watch out!** Prices are usually given **per 1 million tokens**. A common spreadsheet bug is to multiply token counts by a per-million price and forget to divide by 1,000,000. Then your estimate is a million times too high, and someone panics.

**Edge cases and exceptions:**

- **Not every model has a price for cached input.** If `P_cin` is not listed, set it equal to `P_in` in your sheet, not zero.
- **The same model has different prices by deployment type and region.** Keep one row of variables for each deployment you really use. Add the date you copied them.

## Part 4: The universal cost formula

Every model call, in every feature, is priced with the same formula:

```plaintext
cost per call = ( uncached_input_tokens × P_in
                + cached_input_tokens   × P_cin
                + output_tokens         × P_out ) / 1,000,000

where output_tokens already includes hidden reasoning tokens
```

And every feature is a **total of several calls**:

```plaintext
cost per request = Σ cost per call            (all model calls in the request)
                 + embedding calls             (query embedding for RAG)
                 + retries and failed calls    (they still cost money)

monthly cost     = cost per request × requests per day × 30
                 + fixed monthly costs          (AI Search units, PTUs, hosting fees, APIM)
```

Now let's price the AirPure Support Copilot, one feature at a time.

**In plain English:**

1. Count the tokens of each kind.
2. Multiply each by its price.
3. Add up the calls that one request makes.
4. Multiply by the number of requests you get.

Every cost question on this page is these four steps.

> **Boundary check:** an **average** request hides the expensive cases. Long chats, big photos and agent loops are in the p95 and above. A few of them can be a large part of the bill. For example, "where is my order?" is one short call. A long chat about a rattle, with three photos, is many big ones. Price the p50 and the p95, and log both.

**Edge cases and exceptions:**

- **Cancelled streams still cost money.** If the customer closes the tab, you pay for the tokens written before you stopped the call. If you never pass the cancel signal on, you pay for all of them.
- **Failures can be billed.** A call that times out on your side may have finished on the server. Retries add cost only when the failed tries used tokens. Throttled 429 calls (refused for too many requests) are rejected before the model runs, so they normally cost nothing (check the current billing docs).

> **Note:** the token counts below are **illustrative assumptions** for planning practice. Measure your own from `usage` in real responses.

### Example 1: the ticket form (extraction)

```plaintext
System rules + schema   1,500 tokens   (stable, cacheable prefix)
Geeta's ticket            300 tokens   (variable, last)
Output (the form)         250 tokens

First call of the day (no cache):
  cost = (1,800 × P_in + 250 × P_out) / 1,000,000

Warm cache (the 1,500-token prefix hits; on GPT-5.5 and earlier, caching works in 128-token steps
after the first 1,024, so the cached part is a little under or equal to the stable prefix;
GPT-5.6 and later have no 128-token rounding but may charge for the cache write):
  cost ≈ (300 × P_in + 1,500 × P_cin + 250 × P_out) / 1,000,000
```

> **Aha!** With a warm cache (the start is already stored), most input is billed at the cheaper price. Now look at the output: 250 tokens at the **most expensive** price. A tighter schema (shorter enums, no chatty `explanation` field) saves more than cutting the prompt.

"Can the form also explain its choice?" asks Kavya.

"It can," you say. "Who will read it?"

Kavya thinks for a moment. "Nobody." So the field stays out.

> **Mini-challenge:** a developer cuts the system rules and schema from 1,500 to 1,000 tokens to "save money". What happens to the cache, and to the bill?

<details><summary>Answer</summary>

The fixed start is now below the minimum of 1,024 tokens, so nothing is cached. All 1,300 input tokens are billed at `P_in`. This can cost more than the old 300 at `P_in` plus 1,500 at `P_cin`. Check `cached_tokens` before and after any "saving".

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

> **Aha!** The retrieved chunks are **two-thirds** of the input. You can go from 5 chunks to 3 chunks if your search evaluation shows that quality stays the same (see [Chapter 3](#azure-rag-search)). That cuts about 800 input tokens on **every** turn.

### Example 3: an agent with three tool calls

Agent costs often surprise people, because **every round sends everything again**.

"But Geeta asked only one question," says Kavya.

"And the agent called the model four times," you say. "Read the input numbers from top to bottom:"

```plaintext
Round 1: input 1,200 (rules + tools + ticket)           output  60 (call lookup_order)
Round 2: input 1,200 + 60 + 300 tool result = 1,560      output  60 (call check_warranty)
Round 3: input 1,560 + 60 + 300 = 1,920                  output  60 (call create_replacement_request)
Round 4: input 1,920 + 60 + 300 = 2,280                  output 300 (final reply)

Total input  = 1,200 + 1,560 + 1,920 + 2,280 = 6,960 tokens
Total output =    60 +    60 +    60 +   300 =   480 tokens

cost ≈ (6,960 × input price, partly cached + 480 × P_out) / 1,000,000
```

> **Aha!** A single call would use **1,200** input tokens. The agent used **6,960**, almost six times as many, before counting retries. This is not a reason to avoid agents. It is a reason to give the model **only as much freedom as needed** ([Chapter 4](#azure-agents)). If the steps are always the same, a fixed workflow makes **one** model call and does the lookups in code.

> **Boundary check:** the cost grows with every round, because each round sends everything before it again. So each extra tool call adds more than the last one. Caching helps, because the rules and tools at the start do not change. But the growing list of tool results is new input every time.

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
  + 180,000 × cost_per_complex_ticket                           (the form, then the reply draft)
  + retries (measured rate, say r = 2%) × the above
  + fixed: AI Search units × P_search + APIM tier + monitoring
```

Put it in a simple sheet that the whole team can read:

| Line | Volume / month | Tokens per item | Price variable | Monthly cost |
|---|---|---|---|---|
| Triage, small model | 300,000 | 400 in / 20 out | `Ps_in`, `Ps_out` | formula |
| Simple tickets, small model | 120,000 | 600 in / 120 out | `Ps_in`, `Ps_out` | formula |
| Extraction, main model | 180,000 | 1,800 in (1,500 cached) / 250 out | `P_in`, `P_cin`, `P_out` | formula |
| Reply draft, main model | 180,000 | 1,200 in / 300 out | `P_in`, `P_out` | formula |
| Retries (2%) | — | — | — | 2% of the above |
| Azure AI Search | fixed | — | `P_search` × units | fixed |
| **Total** | | | | **sum** |

Then compare it with the **value**: tickets per month × minutes saved per ticket × the cost of one minute of an agent's time. If the value is not several times the cost, change the design before you improve the prompt.

**A real-life worked example.** Here is the sheet in tokens, before any price:

| Line | Input tokens / month | Output tokens / month |
|---|---|---|
| Triage | 300,000 × 400 = 120 M | 300,000 × 20 = 6 M |
| Simple tickets | 120,000 × 600 = 72 M | 120,000 × 120 = 14.4 M |
| Extraction | 180,000 × 1,800 = 324 M (270 M cached) | 180,000 × 250 = 45 M |
| Reply draft | 180,000 × 1,200 = 216 M | 180,000 × 300 = 54 M |
| **Total** | **732 M** | **119.4 M** |

"Output is only 14% of the tokens," says Kavya. "So we can forget it?"

"No," you say. "It has several times the input price. So it can be a third or more of the model bill." That is where tight schemas save money.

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

> **Aha!** Embedding a whole knowledge base is usually **cheap**, and you pay it once. The costs that continue are the **search service** (units, replicas, storage) and the **chat tokens** of every question. The most wasteful embedding bill comes from embedding **unchanged** documents again every night. Hash each chunk (make a short fingerprint of it). Embed only what changed. ([Embeddings in depth](#azure-embeddings).)

> **Boundary check:** it is no longer "cheap" when you embed everything again. A new embedding model, a new way of cutting chunks or a new heading-path rule all need the full 2,875,000 tokens again. You also need a second index while you test it.

## Part 5: Provisioned vs pay-as-you-go, the break-even

**Provisioned** capacity is a fixed amount you reserve. This part helps you decide when it is cheaper.

"A fixed price sounds good to me," says Kavya. "No more surprises."

"We'd also pay for every quiet night," you say. So when is leasing a car cheaper than taking taxis?

```plaintext
Monthly provisioned cost  = PTUs × P_ptu_h × 730 hours     (or the reservation price)
Monthly pay-as-you-go     = monthly tokens × blended price per token

blended price per token   = (input_share × P_in + cached_share × P_cin + output_share × P_out) / 1e6

Break-even monthly tokens = Monthly provisioned cost ÷ blended price per token
```

But tokens per month are not enough, because PTUs are sized for your **peak** (busiest) speed, not your average. Ask four questions:

| Question | Points towards provisioned when... |
|---|---|
| How steady is traffic? | There is a high, flat base level for most hours of the day |
| What is the ratio of peak to average? | It is low. Uneven traffic wastes reserved capacity at night |
| Is latency (waiting time) very important? | Yes. Provisioned gives waiting times that are easier to predict |
| Are you reaching Standard quota limits? | Yes, even after spreading work over deployments and regions |

Use the **capacity calculator** in the Foundry portal (and Microsoft's PTU sizing guide). Enter your real token sizes (input and output per call) and calls per minute at the busiest time. Then think about a **mix**: provisioned for the steady base, Standard for the extra.

Here is the mix as a picture. Each kind of traffic goes on the price that suits it:

```mermaid
flowchart LR
  live["Live requests"] --> fits{"Inside the<br/>provisioned capacity?"}
  fits -->|"yes"| ptu["Provisioned deployment<br/>the steady baseline"]
  fits -->|"no, a peak"| spill["Standard deployment<br/>spillover"]
  later["Work that can wait"] --> bat["Global Batch<br/>the backlog"]
```

> **Real-world scenario:** AirPure's ticket volume is flat from 08:00 to 20:00 and almost zero at night. A provisioned deployment sized for the day would do nothing half the time. Their answer: Global Standard for live tickets, Global Batch for the overnight backlog, and a new look at provisioned every quarter as volume grows.

> **Watch out!** Provisioned capacity is billed **by the hour, from the moment you deploy it**. A forgotten PTU test deployment is like leaving an oven on for a month.

**A real-life worked example.** Say the provisioned deployment for AirPure's daytime peak costs the same as about 2 billion blended tokens a month (illustrative). Example 4 uses about 850 million. Pay-as-you-go is much cheaper. The traffic is flat by day and quiet by night, so the gap is even bigger.

**Edge cases and exceptions:**

- **Use over 100% means 429 errors**, not a bigger bill. Without spillover to Standard, calls fail on provisioned in a busy hour.
- **Reservations are a promise to pay.** A yearly reservation lowers the hourly price. But you pay it even after your traffic moves to a newer model. Reserve only what you will still need.

> **Mini-challenge:** volume grows to 40,000 tickets a day, flat from 08:00 to 20:00. Is provisioned a good idea now?

<details><summary>Answer</summary>

Calculate the break-even again. About 3.4 billion tokens a month is more than the illustrative 2 billion. But PTUs are sized for the peak, and the night is still empty. A provisioned base for daytime traffic with Standard spillover is worth calculating. Full provisioned capacity for 24 hours is probably not.

</details>

### Your own model or a rented one?

You can rent a model and pay for each token. Or you can host a small model and pay for its machines all day. A test at full load makes the second look cheap. Real traffic is rarely full all day.

Compare the cost for each useful answer, at your real load.

- **Rented:** tokens × price for each token.
- **Hosted:** machine hours, spare machines for failures, storage, monitoring and the people who run it.

For illustration, a machine can write 1,000 tokens a second. Over a day of 86,400 seconds, that is 86.4 million tokens. Your traffic needs 13 million, so the machine is used 15% of the time. Each token then costs almost seven times more than in the full-load test.

Then check quality. A small model may need longer prompts, more retries or a human check. Those costs belong in the sum. Test both on the same questions and count only good answers.

Hosting can still win. It suits steady, high traffic, a narrow task that a small model does well, or data that must stay on your machines. A mix also works: your model handles the steady base, and the rented one takes the peaks.

Ask who updates the hosted model and who is on call. If nobody owns it, it isn't cheap.

## Part 6: Every lever that cuts the bill

[Chapter 6](#azure-production) listed the top ten. Here is the full set, with what each one saves and the trap to avoid.

| Lever | How it works | Typical impact | Watch out |
|---|---|---|---|
| **Shorter prompts** | Remove rules that do not clearly help. Write output rules once | Medium | Measure with your eval set (test cases) before and after ([Prompt engineering](#azure-prompt-engineering)) |
| **Prompt caching layout** | Fixed content first (rules, schema, examples, tool definitions). Changing content last. Keep the start exactly the same | High on long, repeated prompts | One changing time at the top breaks every cache hit |
| **Output caps** | `max_completion_tokens` / `max_output_tokens` on every call | Protects against very long outputs | If too small, answers are cut off with `length`. Watch `finish_reason` |
| **Short outputs** | Tight schemas, enums and not free text, "max 3 sentences" | High, because output is expensive | Do not remove fields that people really use |
| **Smaller models** | Use a mini or nano model where the eval says quality stays the same | Very high | Measure on your own data, not on public benchmarks |
| **Routing and cascades** | A small model sorts first. Only hard cases go to the large model | High | The sorting model's mistakes cost money too. Measure both |
| **Model router** | A Foundry model router deployment chooses a model for each request | Medium to high | Less control and harder to find bugs. The GA (generally available) router (version `2025-11-18`) has Balanced, Quality and Cost modes. Auto mode and per-request controls are still preview. Its context window is the smallest one in its pool |
| **Lower `reasoning_effort`** | Less hidden thinking on reasoning models | High for reasoning models | Hard tickets may need more. Route them, and do not lower it for all |
| **Batch API** | Jobs that run later, at about half price | High for waiting work | Not for anything a user is waiting for |
| **Semantic caching** | API Management stores answers and returns them for similar questions | High for FAQs that repeat | Wrong answers are cached too. Keep a separate cache for each tenant and language. Clear it when documents change |
| **RAG top-k and chunk size** | Fewer, better chunks using hybrid search and the semantic ranker | Medium to high | Too few chunks miss information (lower recall). Tune with search measures |
| **Summarised memory** | Carry a short summary, not the full chat | High for long chats | Summaries can lose facts. Keep ids and key values word for word |
| **Fewer tools per call** | Show only tools that fit this step | Medium | Hidden tools cannot be called. Plan the steps |
| **Embedding dimensions** (length of the number list) | `text-embedding-3` models can return fewer dimensions | Lower storage and search cost | Check search quality after you reduce them |
| **Embed once, embed again only what changed** | Hash chunks. Skip chunks that did not change | Medium | If you change the embedding model, you must embed everything again |
| **Avoid `n > 1`** | Create one answer, not several | Saves directly | You pay in full for each extra answer |
| **Remove duplicates** | Same ticket sent twice? Give the same answer | Medium | The duplicate key must include anything that changes the answer |
| **Image `detail: low`** | Small fixed token cost per image | High for work with many photos | Small text cannot be read |
| **One retry layer** | Retries happen in one place, with a limit | Stops costs from multiplying in outages | Count retries in your logs |
| **Kill switch and budgets** | Turn a feature off or down when spending jumps | Protects against disasters | Decide early who is allowed to use it |

**How to choose:** order them by **how much they save and how easy they are**. For most teams the order is:

1. output caps and short outputs;
2. a prompt layout that helps caching;
3. routing to smaller models;
4. RAG top-k;
5. batch for waiting work;
6. semantic caching;
7. provisioned throughput.

Here is that order on a grid of saving against ease. The positions are opinions that follow the order above, not measurements. Yours will depend on your traffic:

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

> **Aha!** The cheapest token is the one you never send. The second cheapest is the one the cache has already stored. The most expensive is the one that a big model writes and nobody reads.

> **Boundary check:** every lever costs you something: quality, speed, fresh data or control. Judge each one by **cost per correct answer** on your eval set, not cost per call. A cheaper model that sends twice as many tickets back to Pankaj is not cheaper.

> **Mini-challenge:** from the five leaks at the start of this page, which two levers do you use first? Which leak needs no lever at all?

<details><summary>Answer</summary>

Use summarised memory (history) and RAG top-k (ten chunks) first. Together they are 4,700 tokens per turn. Fewer tools per call and lower `reasoning_effort` come next. The retry layers need no lever, only a design fix: one retry layer, with a limit.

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

> **Watch out!** These things break the cache without any error:
>
> - putting today's date or a request id in the system prompt;
> - changing the order of tools;
> - adding a greeting for each user at the top;
> - "small" prompt changes released to one server at a time.
>
> If `cached_tokens` is always zero on long prompts, one of these is the cause.

**Edge cases and exceptions:**

- **The cache does not last long.** Entries expire after some minutes without use (check current docs). So a prompt used once an hour rarely hits. For example, one ticket comes at nine and the next one at ten. The second one pays the full price again. Group similar work together.
- **The cache belongs to one deployment.** Two deployments of the same model do not share a cache. So if you spread traffic evenly, you also have to warm up each cache.

## Part 7: Budgets, monitoring and chargeback

You can't control a cost you can't see. These tools show it, from the whole bill to one call.

**The everyday example:** an electricity bill every three months tells you that you spent too much. A smart meter tells you it was the water heater, left on since Tuesday. Cost Management is the bill. Token logs for each call are the smart meter.

> **Boundary check:** billing data is often many hours late. Budget alerts catch a month that is going wrong. Only token measures for each call catch an hour that is going wrong.

| Layer | Tool | What you get | Set this up |
|---|---|---|---|
| **The bill** | Azure Cost Management | Spend per subscription, resource group and tag. Forecasts | Budgets with alerts at 50%, 80%, 100% and forecast overspend |
| **Tags** | Azure resource tags | Who owns which spend | `app=airpure-copilot`, `env=prod`, `team=support-ai`, `costcenter=...` on every resource |
| **Platform metrics** | Azure Monitor metrics on the Foundry resource | Tokens processed (input, output), requests, throttled calls, provisioned use | Dashboards and alerts on token rate and 429s (metric names change. Check the "Monitor Azure OpenAI" page) |
| **Gateway** | API Management AI gateway policies | Token limits and quotas for each caller. Token measures with your own dimensions (labels) | Token-limit and emit-token-metric policies per product or subscription key |
| **Application** | Your logs and Application Insights | Tokens per run, per feature, per tenant, cached and reasoning tokens | The log line with no content from [Calling the model](#azure-api-calls) |
| **Quality vs cost** | Your evaluation reports | Cost per correct answer | Show tokens and cost next to accuracy on every eval run |

### API Management: the cost referee

With **API Management** in front of your model deployments ([Chapter 6](#azure-production)):

- The **token limit** policy limits tokens per minute for each subscription key, app or user. It can also set a quota per hour, day or month. One very busy client can no longer block the others. For example, a test script runs all evening by mistake. It stops at its own limit, and Pankaj still gets his drafts.
- The **emit token metric** policy sends prompt, completion and total tokens to Application Insights. You choose the **dimensions** (labels), such as subscription id, client app or tenant.
- **Semantic caching** policies find and store answers for similar prompts. They use a Redis-compatible cache and an embeddings deployment.

Over time, the policy names changed from names only for Azure OpenAI to general LLM names. Check the API Management "AI gateway" documentation for the current names.

> **Why API Management, and not Application Gateway?** The test script that runs all evening must stop at its own limit, while Pankaj keeps working. For that, the gateway must know who calls. API Management counts by key, app or user. The firewall of Application Gateway counts by address, and several apps can share one. It does stop attacks, which API Management doesn't. **I'd change when** there's one web app and no other caller. [Duel in detail](#why-apim/h-api-management-or-application-gateway)

> **Boundary check:** the referee only sees traffic that goes through it. A script that calls the Foundry endpoint directly skips every limit and measure. Allow model access only from the gateway's identity and network.

### Chargeback per tenant or team

Chargeback means each team pays for what it used. If several teams or customers share one deployment:

1. Give each a **separate APIM subscription key** (or pass a tenant id header your gateway trusts).
2. Emit token metrics with a **tenant dimension**.
3. At month end, multiply each tenant's tokens by the price variables.
4. Show each team its own cost **per useful result**, not only per token.

**Edge cases and exceptions:**

- **Shared fixed costs** (AI Search units, the APIM tier) have no tokens. Split them by an agreed rule, such as each team's share of queries, and write the rule down.
- **Shared cache savings.** When one team's calls fill the cache, the next team's calls are cheaper. Charge each team what it really got, using `cached_tokens`.

> **Real-world scenario:** the marketing team had a job to "summarise every ticket from last year in real time". AirPure showed them that it cost more than the whole live support assistant. The job moved to the Batch API the same afternoon. Showing people the cost changes behaviour faster than rules do.

### Alerts worth setting

| Alert | Fires when | Why |
|---|---|---|
| **Daily spend** | Forecast is above budget | Find leaks within a day, not at month end |
| **Tokens per run** | p95 tokens per request is up 30% week on week | A prompt or search change made requests bigger |
| **Cache hit ratio** | `cached_tokens / prompt_tokens` falls sharply | Someone broke the fixed start |
| **Reasoning share** | Reasoning tokens are above a set share of output | Reasoning effort is too high for the job |
| **429 rate** | More than a few percent of calls are throttled | Quota pressure. Retries are adding cost |
| **Cut-off answers** | `finish_reason = length` is above a limit | Caps are too small, or inputs are growing |

"Do I get a mail for all six?" asks Kavya. "Then I'll stop reading them after a week."

"The daily spend goes to you," you say. "The other five come to me."

> **Mini-challenge:** at 10:00 on Tuesday the cache hit ratio falls from 70% to zero. The only change was a deploy at 09:55. What do you check first?

<details><summary>Answer</summary>

The first 1,024 tokens of the prompt. The usual cause is a new date, request id, greeting or tool order in the fixed start. Compare the final prompt text before and after the deploy.

</details>

## The cost-control architecture at a glance

This shows how the budgets, measures and chargeback from Part 7 connect on Azure. Every box with an icon is a real Azure service, shown with Microsoft's official architecture icon. Click **Enlarge** to see it full screen.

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

Run this before launch, and again every three months.

"Every three months?" asks Kavya. "The bill was fine last time."

"It was fine in the pilot, too," you say.

**Design**
- [ ] Is this **as little freedom for the model** as the job needs (workflow before agent)?
- [ ] Is there a **cascade**: small model first, large model only when needed?
- [ ] Could any part run as **batch**?
- [ ] Did you choose the **deployment type** from real traffic data (and data rules)?

**Prompts and outputs**
- [ ] Fixed content first, changing content last. The start is **exactly the same** on every call.
- [ ] Every call has an **output cap**.
- [ ] Output schemas are **tight**: enums, short fields, no unused fields.
- [ ] Only the **tools that fit** are sent.
- [ ] Reasoning models use the **lowest effort** that passes the eval.

**Data and retrieval**
- [ ] RAG **top-k** and chunk size are tuned using search measures.
- [ ] Chat history is **summarised**, not sent again in full.
- [ ] Embeddings are calculated **once**, and again only for changed chunks.
- [ ] Images use `detail: low` unless you have proved that high detail is needed.

**Operations**
- [ ] Token counts (input, cached, output, reasoning) are **logged per call**.
- [ ] One **retry layer**, with a limit.
- [ ] Budgets and alerts in **Cost Management**; token metrics per consumer in **API Management**.
- [ ] No forgotten **provisioned** or **fine-tuned hosting** deployments in dev and test.
- [ ] Every eval report shows **cost per correct answer**.

## Mini-challenges

> **Mini-challenge 1:** Take ten real tickets in two languages. Count tokens with `o200k_base` and `cl100k_base`. How much more does the non-English version cost with each tokenizer?

> **Mini-challenge 2:** Build the Example 4 sheet for your own feature in a spreadsheet, with `P_in`, `P_cin`, `P_out` as cells. Fill them from the Azure pricing page for your region and deployment type. What happens to the monthly total if the cache hit rate falls from 80% to 0%?

> **Mini-challenge 3:** An agent always calls the same three tools in the same order. Rewrite it as a fixed workflow with one model call. Measure total input tokens before and after.

> **Mini-challenge 4:** Add an `emit token metric` policy in API Management with a `tenant` dimension, and build a workbook chart of tokens per tenant per day.

### Check yourself

1. Why can a reasoning model cost more than its visible answer suggests?

<details><summary>Answer</summary>

Hidden reasoning tokens are billed as output. They are often many times the size of the visible answer, and you never see them.

</details>

2. What breaks prompt caching, and where in the response do you see it?

<details><summary>Answer</summary>

Anything that changes the start of the prompt: a date or id at the top, tools in a new order, text for each user placed first. You see it as `cached_tokens` falling in `usage`.

</details>

3. Why does an agent with three tool calls use far more input tokens than a single call?

<details><summary>Answer</summary>

Every round sends again the rules, tools, ticket and all earlier results: 6,960 tokens, not 1,200, in Example 3.

</details>

4. When does provisioned throughput make sense, and when is it a trap?

<details><summary>Answer</summary>

It makes sense for a steady, high base level, or when waiting time must be predictable. It is a trap for uneven traffic or quiet nights, because you pay every hour.

</details>

5. Which is usually more expensive per token: input or output? What does that mean for your schema design?

<details><summary>Answer</summary>

Output. Keep schemas tight: enums, short fields, no unused or chatty fields.

</details>

6. Kavya's budget email says 312%. Which two numbers do you pull first?

<details><summary>Answer</summary>

Tokens per request (p50 and p95) by feature, from your logs, and the number of requests. Together they show whether requests got bigger or there are more of them.

</details>

## Summary

- Input, output, cached, reasoning, image and audio tokens can all cost differently.
- Price a feature by counting tokens, multiplying by price and by volume.
- Agents and chat resend text, so cost grows quickly.
- Check current prices on the Azure pricing page.
- Measure quality when you cut tokens.
- Set budgets and alerts before launch.

## Next steps

- [Choosing and customising models](#azure-models)
- [Chapter 6 · Production-ready and bulletproof](#azure-production)
- [Prompt engineering and optimization](#azure-prompt-engineering)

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

Prices, deployment types and available features change often and differ by region. Always check the current Microsoft pages before you estimate.
