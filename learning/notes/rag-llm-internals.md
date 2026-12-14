---
title: Chapter 1 · How LLMs actually work: what every application engineer must know
track: RAG and LLM Applications
date: 2026-12-02
summary: Why the DocuMind prototype miscounted invoice lines, lost an answer in the middle of a 40-chunk prompt, gave different answers on every run, silently cut a termination clause and froze behind a proxy, and the mechanics that explain all five, from BPE tokenisation, logits and self-attention to the KV cache, lost in the middle, sampling, reasoning effort and SSE streaming.
---

## In short

A large language model is a machine that reads a list of **token IDs** and produces a probability for every possible next token. Everything else (chat, tools, JSON, "reasoning") is built on top of that one loop: score the next token, pick one, append it, repeat.

If you build applications on these models, five mechanics decide whether your system works in production:

1. **Tokens, not characters or words.** The model never sees letters. It sees chunks produced by **byte-pair encoding (BPE)**. That's why it miscounts letters, struggles with long arithmetic, and why every limit, price and latency figure is quoted in tokens.
2. **Attention over a context window.** Every output token looks back at every token in the prompt through **self-attention**. Long prompts cost more, take longer before the first word appears, and are not read evenly: information in the **middle** of a long prompt is used less reliably than information at the start or end.
3. **The KV cache.** The model stores intermediate results for every prompt token so it doesn't recompute them while it writes. That cache is why the first token of a long prompt is slow, why later tokens come at a steady pace, and why **prompt caching** can cut cost and latency when your prompts share a prefix.
4. **Sampling.** The model produces probabilities; a **sampler** turns them into text. Temperature, top-p and penalties shape that choice. Even with a fixed seed, you don't get guaranteed determinism.
5. **Streaming.** Tokens arrive one at a time over **server-sent events (SSE)**. Anything between the model and the browser that buffers (a reverse proxy, a compression middleware, a gateway policy) turns streaming back into a long wait.

Key facts, as of December 2026:

- The flagships are **GPT-6.x** (for example `gpt-6.2-astra`, `gpt-6.2-sol`) and **GPT-5.6**, with windows of about **1,050,000 tokens** shared by input, output and reasoning. **GPT-4o and GPT-4.1 are deprecated; the o-series retired on 2026-11-19.**
- Use the **v1 API** (`/openai/v1/`, plain `OpenAI()` client) and the **Responses API**. `reasoning_effort` takes `none` to `max` depending on the model, and reasoning tokens are billed as output.
- **Prompt caching** needs 1,024 identical leading tokens and reports `cached_tokens`; GPT-5.6+ adds breakpoints, a TTL and `cache_write_tokens`.

> 🔗 **Deep dive:** if words like "token", "context window" or "temperature" are new to you, read [Chapter 1 · How AI actually thinks](#azure-how-ai-thinks) in the Azure AI Playbook first, and [Calling the model: requests and responses](#azure-api-calls) for the anatomy of a request and response. The Playbook is the beginner's on-ramp; this track is the engineering depth.

## The production AI failure

### Week 1, Thursday 14:00: the demo

Meeting room two, 13:58. Nilesh's laptop shows a chat box, a blinking cursor and the prospect's logo. Across the table sit the prospect's finance lead, with a printed invoice face down in front of them, and the legal lead, with a copy of the master services agreement bristling with yellow tabs. Jayashree murmurs, "Twenty minutes. Keep it boring." It won't be.

DocuMind AI is six weeks old. Its pitch is simple: upload your contracts, policies, product manuals and support articles, and ask questions in plain English. **Jayashree Mokashi**, the CEO and founder, has booked a demo with a prospective customer's finance and legal leads. She has asked **Nilesh Bapat**, the AI engineer, to show the prototype he built over a weekend.

The prototype is honest and small. It's the shape almost everyone builds first:

```mermaid
flowchart LR
  subgraph ingest["Weekend ingestion"]
    PDF["PDF loader<br/>text only"] --> Split["Split every<br/>1,000 characters"]
    Split --> Emb["Azure OpenAI<br/>embeddings"]
    Emb --> Idx["Azure AI Search<br/>one vector index"]
  end
  subgraph ask["Weekend question path"]
    Q["User question"] --> Top["Top 40 chunks<br/>by vector similarity"]
    Top --> Prompt["One prompt:<br/>instructions, 40 chunks, question"]
    Prompt --> Chat["Azure OpenAI<br/>chat model, temperature 1.0"]
    Chat --> Proxy["Reverse proxy<br/>on the demo VM"]
    Proxy --> UI["Browser"]
  end
  Idx --> Top
```

*Nilesh's prototype: one loader, fixed 1,000-character chunks, one vector index, one prompt. Every box will be replaced over the next ten months, but on day one it was the right thing to build.*

It worked beautifully on the ten documents Nilesh tested it with. The demo uses the customer's own sample pack: 312 PDFs, including invoices, a master services agreement and a stack of policies.

### 14:07: "How many line items are on invoice 4471, and what's the total?"

The finance lead asks the first question. The invoice has 23 line items. The bot answers, confidently, "Invoice 4471 has 21 line items with a total of £48,317.50." The real total is £48,371.50. Two digits are swapped, and two lines are missing.

Nobody in the room knows yet that the model never saw "£48,371.50" as a number. It saw a handful of tokens, something like `£`, `48`, `,`, `371`, `.`, `50`, and it did addition by predicting plausible next tokens. Counting 23 rows of a table that had been flattened into one long line of text, with row boundaries lost, was even harder.

### 14:12: the answer in the middle

The legal lead asks: "What's the notice period for terminating the master services agreement for convenience?" Nilesh's code retrieves the top 40 chunks, about 9,000 tokens, and stuffs them into the prompt in similarity order. The chunk that contains the answer ("either party may terminate for convenience on ninety (90) days' written notice") is the **19th** of 40.

The bot replies: "The agreement doesn't specify a notice period for termination for convenience." The answer was in the prompt. The model didn't use it.

### 14:15: a different answer every time

Jayashree, trying to rescue the moment, asks the same question again. This time the bot says "30 days". The third time, it says "90 days". Nilesh had left the temperature at **1.0**, the default in the sample code he copied, so every run samples a different path through the probabilities.

### 14:20: the missing clause

The legal lead tries a different approach: "Summarise the termination section of the MSA." Nilesh's prototype has a guard: if the prompt is too long, it trims it to fit a token budget. It trims from the end. The MSA's termination section sits near the end of the stuffed context, and the cut lands mid-clause. The summary omits clause 14.4 (termination for insolvency) entirely, and nothing in the response says anything was cut.

### 14:26: the spinner

Finally, the customer asks for a longer answer: "Draft a one-page summary of the payment terms across all invoices." The browser shows a spinner. Thirty seconds. Forty-five. At 62 seconds, the whole answer appears at once, just as the customer's legal lead says she has another meeting. Nilesh had enabled streaming in the code. A reverse proxy on the demo VM was buffering the response, and its idle timeout was close to firing.

### What the room took away

**Anand Deshmukh**, the CTO, asked you, the new principal AI architect, to explain on Monday what had happened, in a way the whole team could act on.

```mermaid
timeline
  title Week 1, the demo, five failures in 20 minutes
  section Arithmetic and counting
    14.07 : 21 line items instead of 23
          : Total with two digits swapped
  section Long prompts
    14.12 : Answer in chunk 19 of 40 ignored
    14.20 : Silent truncation drops clause 14.4
  section Sampling
    14.15 : Three runs, three notice periods
  section Delivery
    14.26 : Streaming buffered by a proxy, 62 second wait
```

*Each failure maps to one mechanic: tokenisation, attention position, truncation, sampling, and transport.*

Your Monday note starts with the sentence that sets the tone for the rest of this track: **"Nilesh built exactly what the tutorials teach. Every one of these failures is a property of how the model works, and every one has a known engineering fix."** The rest of this chapter is that note, expanded.

| Symptom in the demo | Mechanic behind it | Where the fix lives |
|---|---|---|
| Wrong line count and swapped digits | Tokenisation, and arithmetic by next-token prediction | Extract numbers with code or a layout model; let tools do maths ([Chapter 4](#rag-ingestion), [Chapter 9](#rag-tool-calling)) |
| Answer in chunk 19 of 40 ignored | Lost in the middle; too much context | Retrieve fewer, better chunks; rerank; order by relevance at the edges ([Chapter 7](#rag-hybrid-rerank)) |
| Different answers per run | Sampling at temperature 1.0 | Lower temperature for factual tasks; evaluate variance |
| Clause 14.4 silently cut | Truncation without detection | Count tokens before sending; never cut mid-document silently; check `status` and finish reasons |
| 62-second spinner | Proxy buffering of SSE | Disable buffering and compression on the stream path; heartbeat events |

## Under the hood

### 1. Tokenisation: the model reads chunks, not letters

**In plain English:** before a model reads anything, a fixed dictionary chops your text into pieces and swaps each piece for a number. The model only ever does maths on those numbers. Almost every surprise in this chapter starts here.

#### The analogy: a phrasebook, not an alphabet

Imagine learning a language from a phrasebook that only lists common fragments: "the", "ing", "tion", "contract", "termin", "ate". To write any word, you string fragments together. Common words get one fragment. Rare words get several. A word you've never seen still works, because in the worst case you can spell it with tiny fragments, down to single bytes.

That's what a tokenizer does. It turns text into a sequence of **token IDs** from a fixed vocabulary (often around 100,000 to 200,000 entries in modern models), and the model only ever sees those IDs.

Where the analogy breaks: a traveller with a phrasebook can still sound out the letters when they need to. The model can't look inside a token. Whatever it knows about the letters in `berry`, it had to learn from training text, and it can be wrong.

#### Byte-pair encoding, worked by hand

The standard algorithm is **byte-pair encoding (BPE)**. Training a BPE tokenizer is a simple greedy loop:

1. Start with every word split into single characters (in practice, bytes).
2. Count every adjacent pair across the training text.
3. Merge the most frequent pair into a new symbol and add it to the vocabulary.
4. Repeat until the vocabulary is the size you want.

Here's a toy training run. The corpus has four words, with their counts:

| Word | Count | Initial split |
|---|---|---|
| low | 5 | l o w |
| lower | 2 | l o w e r |
| newest | 6 | n e w e s t |
| widest | 3 | w i d e s t |

Count the adjacent pairs, weighting each by the word's frequency. `e s` appears in "newest" (6) and "widest" (3), so it scores 9. `s t` also scores 9. `l o` and `o w` score 7 (5 from "low", 2 from "lower"). `w e` scores 8 (6 from "newest", 2 from "lower").

The merges, in order:

| Step | Pair merged | Score | New symbol | "newest" now looks like |
|---|---|---|---|---|
| 1 | e + s | 9 | es | n e w es t |
| 2 | es + t | 9 | est | n e w est |
| 3 | l + o | 7 | lo | n e w est |
| 4 | lo + w | 7 | low | n e w est |
| 5 | n + e | 6 | ne | ne w est |
| 6 | ne + w | 6 | new | new est |

After step 2, `w e` dropped from 8 to 2, because "newest" now reads `w est`. Merges change later counts, so the **order** of the merge list is part of the tokenizer.

Now encode a word the tokenizer never saw: **"lowest"**. Start from characters, `l o w e s t`, and apply the merge list in order: `e s` → `es`, `es t` → `est`, `l o` → `lo`, `lo w` → `low`. Result: **`low` + `est`**, two tokens. The tokenizer generalised to a new word by reusing pieces it learned elsewhere.

```mermaid
flowchart LR
  Text["Raw text<br/>Termination: 90 days"] --> Bytes["UTF-8 bytes"]
  Bytes --> Pre["Pre-tokenise with a regex<br/>words, digit groups, spaces, punctuation"]
  Pre --> Merge["Apply the BPE merge list<br/>in learned order"]
  Merge --> Ids["Token IDs<br/>for example 4 to 7 integers"]
  Ids --> Model["Model input"]
  Vocab["Vocabulary and merges<br/>fixed at training time"] --> Merge
```

*Production tokenizers work on bytes, pre-split text with a regular expression so merges never cross word or digit-group boundaries, then apply the learned merges. The vocabulary is frozen when the model is trained.*

Production tokenizers add two details:

- **Byte-level BPE.** The base alphabet is the 256 possible byte values, not characters. Any string in any language, including emoji and binary junk, can be encoded, because the worst case is one token per byte.
- **Pre-tokenisation.** Before merging, a regular expression splits text into pieces (words with their leading space, runs of digits, punctuation). Merges never cross those boundaries. In the OpenAI tokenizers of the GPT-4 era onwards (`cl100k_base`, `o200k_base`), runs of digits are split into groups of **at most three** before merging. Check the tokenizer your model uses; the code later in this chapter prints the real split.

#### What real strings look like

Here are illustrative splits of strings from the DocuMind corpus. Exact boundaries depend on the tokenizer, so treat the splits as typical, and run the code in the implementation section to see your model's real ones.

| Text | Illustrative split | Tokens | Why it matters |
|---|---|---|---|
| `termination` | `termination` | 1 | Common English words are often one token |
| ` Termination` | ` Termination` | 1 | The leading space and capital give a *different* token |
| `strawberry` | `str` `aw` `berry` | 2–3 | The model never sees the three r's as separate units |
| `£48,371.50` | `£` `48` `,` `371` `.` `50` | about 6 | Digits arrive in groups of up to three |
| `48371.50` | `483` `71` `.` `50` | about 4 | Without the comma, the "same" number splits differently |
| `ERR-9042B` | `ERR` `-` `904` `2` `B` | about 5 | Codes fragment, which hurts pure vector search ([Chapter 7](#rag-hybrid-rerank)) |
| `Kündigungsfrist` | `K` `ünd` `igung` `sf` `rist` | about 5 | Non-English text costs more tokens per word |

#### Why LLMs fail at counting letters and at arithmetic

Ask "How many r's are in strawberry?" and the model is asked about units it can't see. It receives two or three token IDs and must have *learned* which letters each contains. Reasoning models do better by spelling the word out in their reasoning, one letter per token, but that's a workaround, not a change in what the model sees.

Arithmetic is harder still, for three reasons:

1. **Digits are grouped inconsistently.** `48,371.50` and `48371.50` split into different groups. Column alignment, which is how people add, doesn't exist in token space.
2. **Carrying runs the wrong way.** When you add, you start from the rightmost digit and carry left. The model writes left to right, so it must "know" the carry before it has computed it. For short sums it has memorised patterns; for long sums of many numbers, errors accumulate.
3. **Counting needs a stable unit.** Nilesh's PDF loader flattened the invoice table into one stream of text. The model had to infer where each line item started from tokens such as `\n`, spaces and repeated SKU prefixes. Two lines whose descriptions wrapped onto a second line in the PDF looked like four fragments; two short lines merged into one.

> **Aha!** The fix for the invoice isn't a better prompt. It's to stop asking a next-token predictor to be a calculator. Extract the table as structure (rows and cells) with a layout model, then let code sum the rows, or give the model a calculator tool. The model's job is to explain the answer, not to compute it. [Chapter 4](#rag-ingestion) covers layout-aware parsing; [Chapter 9](#rag-tool-calling) covers tools.

> **Try this yourself:** run the tokenizer code from the implementation section on `£48,371.50`, `48371.50` and `48 371,50` (the French format). Count the tokens and look at where the digit groups fall. Then ask a chat model to add 23 random six-digit numbers, and compare its answer to Python's `sum()`.

#### A real-life worked example: one clause, six languages

DocuMind serves six languages, and Gitanjali sized the first support-index budget on English text. Here's the same 48-word termination clause in three of them. The counts are **illustrative**; run `show_split` on your own corpus for real ones.

| Version | Words | Tokens (illustrative) | Five such chunks |
|---|---|---|---|
| English | 48 | about 64 | about 320 |
| German | 41 | about 85 | about 425 |
| Polish | 39 | about 95 | about 475 |

Fewer words, more tokens. A budget sized on English chunks overflows for a Polish tenant, and the guard drops chunk 5: correct behaviour from the guard, a design bug upstream.

> **Boundary check:** token counts belong to one tokenizer. A count from `o200k_base` is exact for models that use it and only an estimate for any other. Tokenisation explains why letter-level and arithmetic tasks are fragile; it doesn't mean the model always fails them. "Usually right" is still not good enough for an invoice total. And the vocabulary is frozen at training time: you can't teach it `ERR-9042B` as one token.

**Edge cases and exceptions:**

- **Invisible characters from PDFs.** Non-breaking spaces, soft hyphens and zero-width characters tokenise differently from plain text, so a phrase copied from a PDF may not match the "same" phrase in a filter or a cached prefix. Normalise Unicode and whitespace at ingestion, and keep the original only for display.
- **Leading spaces and capitals.** ` Termination` and `Termination` are different tokens. Stop sequences and exact-match checks on model output should normalise case and whitespace before comparing.
- **A model upgrade can change the encoding.** Budgets measured with the old tokenizer drift. Re-measure token counts as part of every model upgrade.

> **Mini-challenge:** Gitanjali's first ingestion job estimated each chunk's size as characters divided by 4. Two weeks later, the budget log shows chunk 5 dropped on most Polish questions and almost no English ones. What's going on, and what's the lasting fix?

<details><summary>Answer</summary>

"Four characters per token" is an English rule of thumb. Polish, with its diacritics and inflections, costs more tokens per character, so the estimate undercounted and five "budget-sized" Polish chunks didn't fit. The guard behaved correctly by dropping a whole chunk and logging it. The lasting fix is to count with the real tokenizer at ingestion, store the token count as a field on each chunk, and budget from that field. Size chunks in tokens, not characters, so every language gets the same room.

</details>

### 2. Token economics: every number on your bill is a token count

**In plain English:** every request is metered in tokens, and the meters run at different rates. Your architecture, not the price list, decides which meter does most of the running.

**The everyday analogy:** a print shop charges per page. Pages you bring in to be read are cheap. Pages it already scanned for you this morning are cheaper still. Pages it writes for you cost several times more. Where the analogy breaks: the print shop hands you every page it wrote. A reasoning model bills you for pages you never see.

#### The rules of thumb

For English prose with OpenAI-style tokenizers, use these as starting estimates, then measure:

- About **4 characters** per token.
- About **0.75 words** per token, so 1,000 words is roughly 1,300 tokens.
- A dense contract page of 500 to 700 words is roughly **650 to 950 tokens**.
- Code, JSON, tables and numbers are denser in tokens than prose; non-Latin scripts and some European languages cost noticeably more tokens for the same meaning.

The beginner treatment, including the hidden overhead of message framing, tool definitions and schemas, is in [Tokens and cost engineering](#azure-tokens-cost). Here we care about what tokens do to **architecture**.

#### Three meters, different prices

Every call has at least three token meters, priced differently (check the current Azure price list):

| Meter | What it counts | Typical relative price | Architectural lever |
|---|---|---|---|
| **Input** | Instructions, history, chunks, tool definitions, schemas | Base rate | Retrieve fewer, better chunks |
| **Cached input** | Input that matched a cached prefix | A fraction of input | Stable content first, byte-identical |
| **Output** | Everything written, **including hidden reasoning** | Several times input | Cap output; choose effort deliberately |

On GPT-5.6 and later, a fourth meter, **cache writes** (`cache_write_tokens`), can be charged, so caching a prompt used once costs money and buys nothing.

#### What Nilesh's 40-chunk prompt cost

Here's the token breakdown of the 14:12 question, measured after the demo:

```mermaid
pie title One demo question, about 10,300 input tokens
  "40 retrieved chunks" : 9050
  "System instructions" : 820
  "Chat history, 3 turns" : 310
  "The question" : 22
  "Message framing overhead" : 98
```

*88% of the input was retrieved text, and most of it was irrelevant. Retrieval quality is the biggest cost lever in RAG.*

The model wrote a 140-token answer. At illustrative prices (input £2.00 per million tokens, output £8.00 per million, **not real prices**), that's roughly **2.2p per question**. Now multiply by the 20,000 questions a working day DocuMind's first enterprise customer expects:

| Design | Input tokens per question | Illustrative cost per question | Per day at 20,000 | Per 22-day month |
|---|---|---|---|---|
| Prototype: 40 chunks | 10,300 | £0.022 | £440 | £9,680 |
| Top 5 chunks after reranking | 3,600 | £0.0083 | £166 | £3,650 |
| Top 5 chunks, stable 1,500-token prefix cached at 10% of the input rate | 3,600, of which 1,500 cached | £0.0056 | £112 | £2,460 |

*All prices are illustrative. The shape is what matters: retrieval precision and caching beat model discounts.*

> **Watch out!** Output tokens dominate faster than you expect when you turn on reasoning. A reasoning model that thinks for 2,000 hidden tokens before writing a 150-token answer bills you for 2,150 output tokens. That's why [Chapter 3](#rag-context-engineering) routes simple FAQs away from high reasoning effort.

#### Where the money goes in the cheapest row

Split the cached top-5 row of that table into its meters, using the same illustrative prices (cached input at 10% of the input rate):

| Meter | Tokens | Illustrative rate per million | Cost per question |
|---|---|---|---|
| Uncached input | 2,100 | £2.00 | £0.0042 |
| Cached input | 1,500 | £0.20 | £0.0003 |
| Output | 140 | £8.00 | £0.0011 |
| **Total** | | | **£0.0056** |

Once retrieval is lean, 140 output tokens are a fifth of the bill.

> **Boundary check:** token prices make one request's cost predictable, not the month's. The bill is tokens times volume, and volume is the term you don't control. Cutting input tokens only pays while recall holds: five chunks are cheaper than forty only if the answer is still in the five. None of the prices on this page are real.

**Edge cases and exceptions:**

- **Tokens you didn't write.** Tool definitions and JSON schemas are sent on every call. An agent with dozens of tools can spend thousands of input tokens before it reads the question. Send only the tools a route needs ([Where the tokens went](#rag-tool-calling/h-where-the-tokens-went)).
- **Retries bill twice.** A request that timed out on your side may have completed, and been billed, on the provider's. Log request IDs and reconcile usage with billing.

> **Mini-challenge:** a rival model's input and output prices are both 30% lower. On DocuMind's golden set, though, it needs the top 10 chunks (about 6,000 input tokens) to match the accuracy the current model gets from the top 5 (3,600 tokens). Using the illustrative prices above, uncached, is it cheaper per question?

<details><summary>Answer</summary>

No. The rival costs 6,000 × £1.40 per million = £0.0084 for input, plus 140 × £5.60 per million = about £0.0008 for output: about **£0.0092**. The current model's top-5 design costs **£0.0083**. The "30% cheaper" model is about 10% dearer per question, and it has a slower first token and more middle for answers to get lost in. Compare cost per *correct* answer at equal quality, never price per token.

</details>

#### Tokens are also latency and memory

Tokens are also time and memory: **time to first token (TTFT)** grows with input length, total time grows with output length, and GPU memory grows with tokens in flight, which is why providers rate-limit by tokens per minute. The next three sections explain why.

### 3. Embeddings vs logits: the two ends of the model

Engineers new to LLMs often blur two different things that both get called "the model's output". Keeping them apart avoids a whole class of design mistakes.

**In plain English:** the same kind of network can do two jobs. An embedding model turns a passage into one point on a map, so similar passages sit close together. A generative model turns the context into a score for every possible next token. Search uses the first; answers use the second.

**The everyday analogy:** a library employs a cataloguer and a storyteller. The cataloguer files every book by subject so you can find its neighbours. The storyteller reads what you hand over and tells you what comes next. You wouldn't ask the cataloguer for a story, or the storyteller to shelve. Where the analogy breaks: at DocuMind they aren't one person with two hats. `text-embedding-3-large` and the GPT-6.x chat model are separate models trained separately. They share an architecture family, not weights.

#### The forward pass in one picture

```mermaid
flowchart LR
  Ids["Token IDs"] --> EmbT["Input embedding table<br/>one learned vector per token ID"]
  EmbT --> Pos["Add position information"]
  Pos --> Blocks["Transformer blocks x N<br/>attention, then feed-forward"]
  Blocks --> Hid["Final hidden state<br/>one vector per position"]
  Hid --> Pool["Embedding model:<br/>pool and normalise"]
  Pool --> Vec["Sentence embedding<br/>for search"]
  Hid --> Unemb["Generative model:<br/>unembedding matrix"]
  Unemb --> Logits["Logits<br/>one score per vocabulary entry"]
  Logits --> Soft["Softmax and sampler"]
  Soft --> Next["Next token"]
```

*The same transformer skeleton serves two purposes. An embedding model stops at the hidden state and pools it into one vector. A generative model projects the last position's hidden state onto the vocabulary to score every possible next token.*

- **Input embeddings** are a lookup table inside the model: each token ID maps to a learned vector. You never see these.
- **Hidden states** are what each position's vector becomes after the transformer blocks: the token plus everything inferred from its context.
- **Sentence embeddings**, the vectors you store in Azure AI Search, come from a separate **embedding model** (such as `text-embedding-3-large`) that pools hidden states into one normalised vector, trained so that similar texts land nearby. It doesn't generate text.
- **Logits** come from a **generative model**: the last position's hidden state times an **unembedding matrix**, giving one raw score per vocabulary entry. Softmax turns them into probabilities.

Two consequences matter for architecture:

1. **You can't use a chat model's internals as search vectors**, and you can't generate text with an embedding model. They're trained for different objectives. A DocuMind index uses `text-embedding-3-large` (truncated to 1,024 dimensions with MRL, as [Chapter 6](#rag-embeddings-indexes) explains); the answers come from a GPT-6.x or GPT-5.6 deployment. Changing either one is a separate decision with its own evaluation.
2. **Logits are the model's honest uncertainty, before the sampler hides it.** Where your deployment supports `logprobs`, the per-token log-probabilities of the chosen tokens tell you how confident the model was. A low-probability "90" in "90 days" is a signal worth logging. Support for `logprobs` varies by model; Microsoft's documentation is inconsistent on GPT-6.x reasoning models, so check the current docs.

> 🔗 **Deep dive:** the beginner's view of embeddings as "a map of meaning" is in [Embeddings: a map of meaning](#azure-how-ai-thinks/h-8-embeddings-a-map-of-meaning), and the distinction between embedding vectors and generated text is in [Two kinds of model output you should never confuse](#azure-embeddings/h-two-kinds-of-model-output-you-should-never-confuse). Embedding internals, index structures and dimension choices are in [Chapter 6](#rag-embeddings-indexes).

#### A real-life worked example: a confidence flag on "90"

Suppose the contract-analysis deployment returns `logprobs` (check your model first). The answer reads "ninety (90) days", and the token `90` has a log-probability of -0.46.

1. Convert it: e to the power of -0.46 is about **0.63**. The model gave `90` roughly 63% of its probability, the same as the temperature-1.0 row in [section 7](#rag-llm-internals/h-7-sampling-turning-probabilities-into-text).
2. Compare it with DocuMind's review threshold, say 0.8 (illustrative).
3. Below the threshold, so the extraction goes to Mrunal's legal review queue instead of straight into the report.

A second contract returns -0.02 for the same token, about 0.98, and passes straight through.

> **Boundary check:** a log-probability says how sure the model was of the token it wrote, not whether the token is true. A model can be 99% sure of a clause number it invented. A low probability can also mean several right answers competed, such as `90` and `ninety`. Use it to triage what a person checks, never as a fact check.

**Edge cases and exceptions:**

- **Mixed embedding spaces.** Vectors from two embedding models, or two dimension settings, aren't comparable, and their similarity scores are meaningless. Tag every vector with its model and dimensions ([Re-embedding without mixing spaces](#rag-embeddings-indexes/h-re-embedding-without-mixing-spaces)).
- **Probability split across spellings.** `90`, ` 90` and `ninety` share the model's belief. For fields you'll check, use a structured output with an integer field, so there's only one way to write the answer.

> **Mini-challenge:** a teammate re-embeds `support-kb` with a newer embedding model over the weekend, but the query service still embeds questions with the old one. On Monday, recall on the golden set is close to random. Why, and how do you stop it happening again?

<details><summary>Answer</summary>

Each embedding model defines its own space, so comparing an old-model query with new-model documents compares coordinates on two different maps. Store the model tag on the index, make the query service read it, and switch both together, for example by swapping an alias ([Chapter 6](#rag-embeddings-indexes)).

</details>

### 4. Self-attention: how each token looks back at the others

**In plain English:** each token in the prompt updates its own meaning by glancing back at earlier tokens and borrowing from the ones that matter. "Total" borrows from "invoice", so it knows which total it is.

#### The analogy: a meeting where everyone asks one question

Picture a meeting where each attendee (a token) has three cards:

- a **query** card: "what am I looking for?";
- a **key** card: "what do I offer?";
- a **value** card: "if you pick me, here's what I'll tell you".

Every attendee compares their query against everyone's keys, decides how much attention to pay to each person, and leaves with a weighted blend of their values. In a generative model there's one rule: **you can only look at people who spoke before you** (causal masking). That's self-attention.

Where the analogy breaks: in a real meeting you choose whom to listen to, and you can change your mind. In the model, the cards are produced by learned matrices fixed at training time, and there are dozens of these meetings (heads) running in parallel in every layer.

#### The maths, small enough to do by hand

For each token, the model computes three vectors by multiplying the token's hidden state by three learned matrices: **Q** (query), **K** (key) and **V** (value). Attention for one token is:

1. Score every earlier token: the dot product of my query with their key.
2. Divide by the square root of the key dimension, `sqrt(d_k)`, to keep scores in a sensible range.
3. Softmax the scores into weights that sum to 1.
4. Output the weighted sum of the value vectors.

Take a three-token fragment from an invoice, `the invoice total`, with `d_k = 2`. Pretend the projections have already produced these vectors:

| Token | Key K | Value V |
|---|---|---|
| the | [0, 1] | [1, 0] |
| invoice | [2, 0] | [0, 10] |
| total | [1, 1] | [5, 5] |

Compute attention for the last token, `total`, whose query is **q = [2, 1]**. It may look at all three tokens, including itself.

| Step | the | invoice | total |
|---|---|---|---|
| Dot product q · K | 2×0 + 1×1 = **1** | 2×2 + 1×0 = **4** | 2×1 + 1×1 = **3** |
| Divide by sqrt(2) ≈ 1.414 | 0.707 | 2.828 | 2.121 |
| exp() | 2.03 | 16.92 | 8.34 |
| Softmax weight (divide by 27.29) | **0.074** | **0.620** | **0.306** |

The output for `total` is the weighted sum of the values:

- first number: 0.074 × 1 + 0.620 × 0 + 0.306 × 5 = **1.60**
- second number: 0.074 × 0 + 0.620 × 10 + 0.306 × 5 = **7.73**

So `total` comes out as **[1.60, 7.73]**: mostly "invoice-flavoured" information, with some of itself and very little of "the". In a real model, that's how "total" learns *which* total: the invoice's, not a line item's.

```mermaid
flowchart TB
  subgraph tokens["Tokens so far"]
    T1["the<br/>K 0,1 and V 1,0"]
    T2["invoice<br/>K 2,0 and V 0,10"]
    T3["total<br/>K 1,1 and V 5,5"]
  end
  Q3["Query of total<br/>2, 1"] --> S["Scores 1, 4, 3<br/>scaled by sqrt 2"]
  T1 --> S
  T2 --> S
  T3 --> S
  S --> W["Softmax weights<br/>0.074, 0.620, 0.306"]
  W --> Out["Weighted sum of values<br/>1.60, 7.73"]
  T1 -.-> Out
  T2 -.-> Out
  T3 -.-> Out
```

*One attention head for one token. Real models run dozens of heads per layer and dozens of layers, each with its own learned Q, K and V projections.*

A real model runs many heads per layer (one may link "clause 14.4" to the heading "Termination") and many layers. And for a prompt of *n* tokens, the scores form an *n* × *n* grid (half masked): double the prompt and the grid has four times the cells. That's the root of why long prompts are expensive.

> **Interview tip:** asked "why is attention quadratic?", say every token scores every earlier token, so the score matrix is n by n. Then add the nuance: optimised kernels make it much faster in practice, but prefill still grows faster than linearly with prompt length, and KV-cache memory grows linearly.

#### A real-life worked example: what trimming the prompt does to the grid

Count the score grid for one head in one layer:

| Design | Prompt tokens | Grid cells (n × n) | About half, after the causal mask |
|---|---|---|---|
| Prototype: 40 chunks | 10,300 | about 106 million | about 53 million |
| Top 5 after reranking | 3,600 | about 13 million | about 6.5 million |

Cutting the prompt by 65% cuts the attention arithmetic by about 88%. Optimised kernels never store the whole grid, but the work still grows this way.

> **Boundary check:** attention lets every token see every earlier token; it doesn't promise the model will look at the right one. Weight spread thinly over thousands of similar tokens is one suggested contributor to lost in the middle. The quadratic term also matters mainly for long prompts: for short ones, the rest of each layer dominates the cost.

**Edge cases and exceptions:**

- **Near-duplicates dilute attention.** Five versions of the same clause compete for the same weight, and the model may blend them into an answer no version says. Filter to the effective version before the prompt ([Versions and effective dates](#rag-chunking/h-versions-and-effective-dates-the-policy-that-changed-in-june)).
- **The causal mask cuts both ways.** With the question last, context tokens are processed without knowing it; only the answer tokens see both. For very long prompts, some teams state the question before the context too. Measure before adopting it.

> **Mini-challenge:** Sushma asks for the top 10 chunks instead of the top 5 on comparison questions, taking the prompt from about 3,600 to about 6,000 tokens. Tokens grow by two-thirds. By roughly what factor does the attention grid grow?

<details><summary>Answer</summary>

(6,000 ÷ 3,600) squared is about **2.8 times**. Tokens grew 1.67 times; attention work grew 2.8 times. "Just add more chunks" gets expensive quickly, and adds middle.

</details>

### 5. Context windows, the KV cache and why long prompts are slow

**In plain English:** the context window is the most the model can handle in one request, counting what you send, what it thinks and what it writes. The model reads your whole prompt in one burst before its first word, makes notes as it reads (the KV cache), and then writes one token at a time, consulting those notes.

**The everyday analogy:** a restaurant kitchen. Prep (prefill) is chopping everything before service: no plate leaves until it's done, and a bigger order means longer prep. Plating (decode) is one dish at a time from the prepped trays. The trays on the counter are the KV cache, and counter space is finite, so one enormous order crowds out everyone else's. Where the analogy breaks: a kitchen can reuse chopped onions for any dish. Prompt caching only reuses a *prefix*: the first ingredient that differs throws away everything after it.

#### The context window is a budget, not a container

A model's **context window** is the maximum number of tokens it can attend over in one request: input, output and hidden reasoning together. On GPT-6.x the total is about 1,050,000 tokens, with at most 922,000 input and 128,000 output. You can't use both maxima at once.

Three things about the window catch teams out:

1. **It's shared.** A 900,000-token prompt leaves little room for output and reasoning.
2. **It's checked, not negotiated.** Too much input fails with a 400; running out of output budget can return HTTP 200 with `status: "incomplete"` on the Responses API. Your code must check.
3. **Your own code can truncate first.** That's what happened to clause 14.4: Nilesh's budget guard cut from the end, without logging. The model did nothing wrong.

#### Prefill and decode: two very different phases

Generation has two phases:

- **Prefill.** The model processes the whole prompt in one big parallel pass. For every prompt token, at every layer, it computes keys and values and stores them. This is compute-heavy and grows with prompt length. Its duration is most of your **time to first token**.
- **Decode.** The model generates one token at a time. Each new token computes its own Q, K and V, attends over **all the stored keys and values**, produces logits, samples, and appends its own K and V to the store. This phase is memory-bandwidth-heavy: each step reads the whole cache.

That store is the **KV cache**. Without it, every new output token would recompute keys and values for the whole prompt again.

```mermaid
sequenceDiagram
  participant App as DocuMind API
  participant GW as Azure OpenAI front end
  participant GPU as Serving GPU
  participant KV as KV cache in GPU memory
  App->>GW: POST responses, 10,300 input tokens
  GW->>GPU: schedule request
  Note over GPU,KV: Prefill phase
  GPU->>KV: compute and store K and V for all 10,300 tokens, every layer
  GPU-->>App: first output token, TTFT about prefill time plus queueing
  Note over GPU,KV: Decode phase, one step per token
  loop for each output token
    GPU->>KV: read all stored K and V
    GPU->>GPU: attend, compute logits, sample
    GPU->>KV: append this token's K and V
    GPU-->>App: next token over SSE
  end
  GPU-->>App: response completed with usage
```

*Prefill is one large burst of work that grows with your prompt; decode is a steady drip whose speed depends on how much cache must be read per step.*

#### How big is the KV cache?

Azure doesn't publish hosted-model internals, so take a **hypothetical 70-billion-parameter open model** with grouped-query attention: 80 layers, 8 key-value heads, 128 dimensions per head, 2-byte numbers.

Per token: 2 (one K, one V) × 80 layers × 8 heads × 128 dimensions × 2 bytes = **327,680 bytes, about 320 KB**.

| Prompt length | KV cache for one request (hypothetical model) |
|---|---|
| 10,000 tokens | about 3.3 GB |
| 100,000 tokens | about 33 GB |
| 900,000 tokens | about 295 GB |

That's for **one** request, on GPUs that also hold the model weights. Providers use quantised caches, paging and multi-GPU serving to make million-token windows possible, but a 900,000-token prompt still ties up far more hardware, for far longer, than a 4,000-token one. Hence slower answers, tokens-per-minute limits and per-token prices.

#### Prompt caching is a KV cache you keep between requests

If two requests start with the same tokens, the keys and values for that prefix are the same. **Prompt caching** keeps them for a while and reuses them, skipping that part of prefill. On Azure OpenAI:

- The prompt must be at least **1,024 tokens**, with the first 1,024 identical. Hits appear as `usage.input_tokens_details.cached_tokens` (Responses) or `usage.prompt_tokens_details.cached_tokens` (Chat Completions).
- Up to GPT-5.5, hits beyond 1,024 tokens come in 128-token increments, with `in_memory` or extended `24h` retention on supported models.
- From GPT-5.6, you can mark **explicit breakpoints** and choose a TTL of `30m` or `12h` (Responses and Decisions APIs); `cache_write_tokens` reports writes, which can be charged.

The design rule: **stable content first, variable content last.** One changed character near the top invalidates everything after it. [Chapter 3](#rag-context-engineering) builds the prompt layout around this.

#### A real-life worked example: how clause 14.4 vanished, and how the guard saves it

Here's the 14:20 request, with an illustrative guard limit of 8,000 tokens:

1. The stuffed context is about 10,300 tokens. Nilesh's guard trims the joined context string from its end before appending the question.
2. It removes 2,300 tokens. At about 226 tokens per chunk (9,050 ÷ 40), that's roughly the last ten chunks, including the end of the termination section.
3. The model summarises what it was given. The answer is fluent, complete-looking and missing clause 14.4. Nothing is logged.

The replacement `fit_chunks` guard, given the same 8,000 tokens, keeps whole chunks by reranker score and logs about ten dropped IDs. One belongs to the MSA the user named, so the answer says it couldn't fit the whole agreement instead of pretending.

> **Boundary check:** a bigger window raises the ceiling, not the quality; the window limits what the API accepts, not what the model uses well (section 6). The KV-cache sizes above are for a hypothetical open model. Azure doesn't publish hosted internals, so measure TTFT rather than derive it. Prompt caching only helps with an identical prefix of at least 1,024 tokens, reused within the cache lifetime.

**Edge cases and exceptions:**

- **Reasoning eats the output budget.** At high effort, `max_output_tokens` of 1,200 can be spent entirely on hidden reasoning, giving `status: "incomplete"` and no visible text. Size the output reserve by effort level, and log `reasoning_tokens` to tune it.
- **Chat history grows every turn.** Turn 20 resends turns 1 to 19, so cost and TTFT creep up all conversation long. Window or summarise history ([Short-term memory: window, summary and budget](#rag-memory-security/h-short-term-memory-window-summary-and-budget)).
- **Serialisers break caching.** A JSON library that reorders keys, or a tool list built from an unordered collection, changes the prefix bytes on every call. Serialise deterministically.

> **Mini-challenge:** predict `cached_tokens` for the second of two back-to-back requests on a GPT-5.5 deployment. (a) The prompts share their first 1,000 tokens exactly, then differ. (b) They share their first 1,300 tokens exactly, then differ.

<details><summary>Answer</summary>

(a) **0.** The minimum is 1,024 identical leading tokens, and 1,000 falls short. (b) About **1,280**: the first 1,024 tokens, plus two whole 128-token increments (1,152 and 1,280); the partial increment up to 1,300 doesn't count. On GPT-5.6 and later, explicit breakpoints let you choose where the cached prefix ends instead.

</details>

### 6. Lost in the middle: long context is not evenly read

**In plain English:** long prompts aren't read evenly. Models use what sits at the start and the end of the context more reliably than what's buried in the middle, so *where* you put a fact affects whether it gets used.

**The everyday analogy:** a juror at a three-day trial remembers the opening statements and the closing speeches, and goes hazy on Tuesday afternoon's witness. Where the analogy breaks: the juror's memory fades over time. The model has every token in front of it at once, perfectly preserved. It isn't forgetting; it's how its attention ends up distributed, and the cause is still debated.

#### The research

In 2023, Nelson F. Liu, Kevin Lin, John Hewitt, Ashwin Paranjape, Michele Bevilacqua, Fabio Petroni and Percy Liang published **"Lost in the Middle: How Language Models Use Long Contexts"** (arXiv **2307.03172**, later in TACL 2024). They gave models a question plus a set of documents, exactly one of which contained the answer, and moved that document through every position in the context.

The result was a **U-shaped curve**: accuracy highest with the answer at the **start**, next at the **end**, lowest in the **middle**. In some settings, a buried answer did worse than no documents at all, and longer-window models weren't immune.

Here's the shape plotted as points, position across and accuracy up. The values are **illustrative of the shape**, not the paper's numbers.

```mermaid
quadrantChart
  title Lost in the middle, illustrative U-curve
  x-axis Answer near the start --> Answer near the end
  y-axis Lower accuracy --> Higher accuracy
  quadrant-1 End of context, recovers
  quadrant-2 Start of context, strongest
  quadrant-3 Middle, weakest
  quadrant-4 Middle, weakest
  Position 1: [0.05, 0.88]
  Position 5: [0.25, 0.66]
  Position 10: [0.45, 0.52]
  Position 15: [0.65, 0.55]
  Position 20: [0.95, 0.78]
```

*Read the five points left to right: high at the start, a dip through the middle, a partial recovery at the end. Exact numbers depend on model, task and context length. Run the experiment on your own data.*

Why? It's an empirical property of trained models, with causes still debated: training data, positional behaviour over long distances, and attention that favours the first and most recent tokens. For engineers, the consequence matters more than the cause.

#### What it means for DocuMind

The 14:12 failure was a textbook case: the answer chunk sat at position 19 of 40. Three design rules follow:

1. **Send less.** The best way to avoid losing something in the middle is not to have a middle. Retrieve 50 candidates, rerank, and send the **top 5** ([Chapter 7](#rag-hybrid-rerank)).
2. **Order deliberately.** If you must send many chunks, put the strongest at the start and end, weaker ones in the middle. The beginner version is in [Ordering: beat "lost in the middle"](#azure-rag-patterns/h-16-ordering-beat-lost-in-the-middle).
3. **Put the question last**, after the context, and repeat the key instruction near the end for long prompts.

#### A real-life worked example: the MSA question, reordered

After reranking, the 14:12 question returns five chunks, best first (scores illustrative):

| Rank | Chunk | Score |
|---|---|---|
| 1 | Termination for convenience: ninety days' notice | 0.94 |
| 2 | Termination for cause | 0.81 |
| 3 | Notices: how and where to serve them | 0.77 |
| 4 | Definitions | 0.62 |
| 5 | Termination for insolvency | 0.58 |

`edge_order` places them as 1, 3, 5, 4, 2. The answer chunk is now **first** of five instead of 19th of 40, and the weakest sit in the middle, where a lapse costs least.

> **Boundary check:** the U-curve is a tendency measured on particular models and tasks in 2023. Newer models flatten it to varying degrees, so it's a reason to measure, not a constant. Edge ordering trusts the reranker: if the reranker is wrong, its mistake sits confidently at the edge. And ordering does nothing for questions that need many facts spread across the whole context.

**Edge cases and exceptions:**

- **Aggregation questions** such as "list every termination right across these 12 contracts" have no single needle; every chunk matters. Extract per document and combine in code (map-reduce) instead of one giant prompt.
- **Two versions of one clause** at positions 1 and 5 give the model two "right" answers. Filter by effective date before ordering.

> **Mini-challenge:** for a comparison question, the reranker returns 8 chunks. After `edge_order`, at which positions do the 7th- and 8th-best chunks land?

<details><summary>Answer</summary>

The output is 1, 3, 5, 7, 8, 6, 4, 2. The 7th-best lands at position 4 and the 8th-best at position 5: the dead centre, which is exactly where you want your weakest evidence. The best and second-best hold the two edges.

</details>

#### Needle in a haystack vs RULER

When vendors advertise "near-perfect recall at 1M tokens", they usually mean a **needle-in-a-haystack (NIAH)** test. That harness, published on GitHub by Greg Kamradt in November 2023, hides one out-of-place sentence (the "needle") at various depths in a long filler text and asks the model to retrieve it. It produces a neat heat map of depth against context length.

NIAH is the easiest possible long-context task: one distinctive fact, unrelated to its surroundings. Real contracts are the opposite: many similar clauses, answers that combine several facts, and plausible distractors.

**RULER** ("RULER: What's the Real Context Size of Your Long-Context Language Models?", Cheng-Ping Hsieh and colleagues at NVIDIA, arXiv **2404.06654**) adds harder synthetic tasks: multiple needles and keys, multi-hop variable tracing, aggregation and QA with distractors. Many models advertising long windows lost substantial accuracy well before their advertised length, even when they passed NIAH. Check the paper for exact results.

| | Needle in a haystack | RULER | Your own evaluation |
|---|---|---|---|
| Tests | One distinctive sentence | Multi-needle, tracing, aggregation, QA with distractors | Your questions on your documents |
| Good for | Smoke test that the window works | Comparing effective context length | Deciding RAG vs long context ([Chapter 2](#rag-vs-long-context)) |
| Misleading when | Read as "the model reads 1M tokens" | Used instead of task-specific tests | The golden set is small or easy |

> **Watch out!** "The model has a 1M-token window" is a statement about what the API accepts, not about how well the model uses it. Treat the **effective** context length for *your* task as an unknown to measure, and expect it to be much shorter than the advertised one for multi-fact questions.

### 7. Sampling: turning probabilities into text

**In plain English:** the model never picks a word outright. It produces a probability for every candidate, and a separate step, the sampler, draws one. Settings such as temperature decide how adventurous that draw is.

#### The analogy: a weighted raffle

After the forward pass, the model holds a raffle. Every possible next token has some tickets: "90" might hold 62% of them, "30" 21%, "ninety" 9%, and a long tail shares the rest. The **sampler** draws one winner. The settings change how many tickets each token holds before the draw.

```mermaid
flowchart LR
  L["Logits for every<br/>vocabulary token"] --> Pen["Frequency and presence<br/>penalties lower repeated tokens"]
  Pen --> Temp["Divide by temperature"]
  Temp --> Sm["Softmax into probabilities"]
  Sm --> TopP["Top-p: keep the smallest set<br/>whose probabilities reach p"]
  TopP --> Draw["Random draw<br/>seeded where supported"]
  Draw --> Tok["Chosen token,<br/>appended to the context"]
  Tok --> L
```

*The sampler runs once per output token. Penalties and temperature reshape the scores, top-p trims the tail, then a random draw picks the token.*

Where the analogy breaks: a raffle is drawn once. The model draws for every token, and each draw changes the next raffle. One odd early pick, "thirty" instead of "ninety", and the rest of the sentence commits to it fluently.

#### Temperature

Temperature divides every logit before softmax.

- **Temperature 1.0** leaves the distribution as trained.
- **Below 1** sharpens it: the favourite gains tickets. As it approaches 0, the sampler almost always takes the top token (greedy decoding).
- **Above 1** flattens it: unlikely tokens gain tickets, so output becomes more varied and more error-prone.

A worked example with three candidate tokens after "terminate on" and their logits: `90` = 2.0, `30` = 1.0, `ninety` = 0.5.

| Temperature | P(`90`) | P(`30`) | P(`ninety`) |
|---|---|---|---|
| 1.0 | 0.63 | 0.23 | 0.14 |
| 0.5 | 0.84 | 0.11 | 0.04 |
| 0.2 | 0.99 | 0.01 | about 0.0006 |

At 1.0, roughly one run in three picks something other than `90`. That's the 14:15 failure: the right answer was the favourite, but the raffle was wide open.

Satish's Friday printout follows from the same table. If his agents ask one question three times, the chance that all three answers say `90` is 0.63 × 0.63 × 0.63, about **0.25**. Three times out of four, at least one run disagrees, and one disagreement is enough to lose an agent's trust. At temperature 0.2 it's 0.99 cubed, about 0.97.

#### Top-p (nucleus sampling)

Top-p keeps only the most likely tokens whose probabilities add up to *p*, and redistributes the tickets among them. With top-p 0.9 and the temperature-1.0 row above, `90` (0.63) plus `30` (0.23) is 0.86, which is under 0.9, so `ninety` also stays. With top-p 0.8, only `90` and `30` survive. Top-p cuts the long tail of bizarre tokens without fixing the order of the favourites. The usual advice is to tune temperature **or** top-p, not both.

#### Frequency and presence penalties

Both reduce repetition by lowering the logits of tokens that have already appeared in the output:

- **Presence penalty** subtracts a flat amount from any token that has appeared at least once. It nudges the model towards new topics.
- **Frequency penalty** subtracts an amount proportional to how many times the token has appeared. It discourages the same word being used again and again.

For factual extraction and RAG answers, leave both at 0. Penalising repetition can push the model away from repeating the exact clause number or product code it should quote.

> **Boundary check:** low temperature reduces variance; it doesn't fix a wrong favourite. If retrieval missed the clause, temperature 0 gives you the same wrong answer every time, consistently. On models that reject temperature, your levers are effort, structured outputs and the prompt itself.

**Edge cases and exceptions:**

- **Long answers drift more.** A small per-token chance of a different pick compounds over 500 tokens, so long free-text answers vary far more than short extractions. Extract the key field with a structured output and compare that.
- **Temperature and top-p together** trim twice and make results hard to reason about. Tune one and leave the other at its default.

#### Seeds and the limits of determinism

Some APIs accept a `seed` so that repeated requests with identical parameters draw the same raffle numbers, and return a fingerprint of the backend configuration so you can tell when it changed. Treat this as **best effort**:

- **Floating-point arithmetic isn't associative.** Batching with other requests changes the order of additions, which can flip a near-tie between two tokens. Once one token differs, everything after it can differ.
- **Serving changes.** Expert routing, model updates, hardware moves and kernel upgrades change outputs, even with the same seed.
- **Reasoning models** may not accept `temperature` or `top_p` at all. Microsoft's reasoning documentation lists them as unsupported for reasoning models other than GPT-6 Astra, while the GPT-6 table ticks them for all GPT-6.x models. Check the current docs for your exact model, and code defensively.

So **temperature 0 doesn't guarantee identical output**. Design for variance: low temperature, structured outputs, and **evaluation that runs each question several times** and measures agreement.

> **Mini-challenge:** DocuMind's contract-analysis feature extracts the notice period from each agreement. On a golden set of 200 contracts, it gets 188 right at temperature 0.2 on a single run. Running each contract five times shows that 9 contracts produce two different answers across the runs. What does that tell you, and what would you do?
>
> <details><summary>Answer</summary>
>
> The 94% single-run accuracy hides instability: 9 contracts sit near a decision boundary. Look at those first; they're usually ambiguous drafting, a clause split across chunks, or a cross-reference ("as set out in Schedule 3"). Fix retrieval and chunking, gate releases on agreement across runs, and for high-stakes extraction route disagreements to Mrunal's legal review queue.
> </details>

### 8. Reasoning models vs chat models

**In plain English:** a reasoning model works on scrap paper before it answers. You don't get to read the scrap paper, but you pay for every line of it, and you wait while it's written.

**The everyday analogy:** asking a receptionist versus asking a barrister. "Where's the lift?" gets an instant answer from the receptionist. Ask the barrister and they open a file, consider three readings of "lift" and bill you for an hour. Reasoning effort is choosing who answers. Where the analogy breaks: you can tell a barrister to keep it short, and they will. Effort is a hint, not a cap. The amount of thinking varies question by question, so `max_output_tokens` is your only hard limit on the bill.

#### What changes

A **reasoning model** writes hidden **reasoning tokens** to plan and check before the visible answer. You may get a summary, never the raw reasoning, but you pay for it: reasoning tokens are billed as output and count toward `max_output_tokens` (Responses) or `max_completion_tokens` (Chat Completions); `max_tokens` doesn't work.

On Azure in December 2026, GPT-5.x and GPT-6.x are reasoning models whose effort you dial up or down. The o-series retired on 2026-11-19; the recommended replacements are `gpt-5.6-sol` or `gpt-5.6-terra`.

#### `reasoning_effort`: the dial

| Value | Where it's accepted (model-dependent, check the docs) | Use it for |
|---|---|---|
| `none` | `gpt-5.1` (its default) and others; **rejected** by `gpt-6-astra`, `gpt-6.1-sol`, `gpt-6.2-astra` and `gpt-6.2-sol` | Fast, chat-like answers; simple FAQ and formatting |
| `minimal` | Original GPT-5 models only; doesn't work on `gpt-5.1` or later | Legacy deployments |
| `low` | Most reasoning models | Grounded RAG answers over good context |
| `medium` | Most reasoning models | Multi-step questions, comparisons across documents |
| `high` | Most reasoning models | Contract analysis with cross-references, tricky extraction |
| `xhigh` | GPT-6, GPT-5.6, GPT-5.5, GPT-5.4 and `gpt-5.1-codex-max` | Hard analysis where latency doesn't matter |
| `max` | GPT-6 and GPT-5.6, **Responses API only** | Offline batch analysis, rare and expensive |

Related controls on the newest models include `verbosity` (`low`, `medium`, `high`), `reasoning.mode` (`standard` or `pro`, on GPT-6 and GPT-5.6 via Responses) and `reasoning.context` (`auto`, `current_turn` or `all_turns`, where `all_turns` is the default on GPT-5.6 and GPT-6).

#### Tools on Chat Completions

This is the trap that breaks working code during a model upgrade:

- `gpt-5.6-*`, `gpt-6-sol`, `gpt-6-luna` and `gpt-6.1-terra` accept `tools` on Chat Completions **only** with `reasoning_effort: none`.
- `gpt-6-astra`, `gpt-6.1-sol` and `gpt-6.2-*` **fail whenever `tools` is sent** on Chat Completions.
- Microsoft recommends the **Responses API** for tool calling. DocuMind uses Responses everywhere.

```mermaid
stateDiagram-v2
  [*] --> Queued: request accepted
  Queued --> Prefill: scheduled
  Prefill --> Reasoning: effort above none
  Prefill --> Writing: effort none
  Reasoning --> Writing: plan complete
  Reasoning --> Incomplete: output cap hit while reasoning
  Writing --> Completed: answer finished
  Writing --> Incomplete: output cap hit while writing
  Writing --> ToolCall: model requests a tool
  ToolCall --> [*]: app runs the tool and sends a new request
  Completed --> [*]
  Incomplete --> [*]: HTTP 200 with status incomplete
```

*A reasoning request can run out of output budget before it writes a single visible word. That still returns HTTP 200, so check `status` and the output, never just the HTTP code.*

> **War story:** in month 2, DocuMind's support bot answers "How do I reset my password?" with a reasoning model at `high` effort. Each answer takes 9 seconds and bills about 1,800 output tokens, of which 1,700 are hidden reasoning. [Chapter 3](#rag-context-engineering) tells that story and the routing fix. Prompting differences between reasoning and chat models are in [Prompting reasoning models vs chat models](#azure-prompt-engineering/h-part-3-prompting-reasoning-models-vs-chat-models).

#### A real-life worked example: the password reset, priced

Price the month-2 war story above at this chapter's illustrative output rate of £8.00 per million tokens:

| Setting | Output tokens | Illustrative output cost per answer | Per 1,000 FAQ answers | Time to answer |
|---|---|---|---|---|
| `high` effort | about 1,800 (1,700 hidden) | £0.0144 | £14.40 | about 9 seconds |
| `none` effort, same answer text | about 100 to 150 | about £0.001 | about £1 | a second or two (illustrative) |

Same answer, about fifteen times the output cost. [Chapter 3](#rag-context-engineering) routes easy questions to a lower effort.

> **Boundary check:** more effort helps multi-step problems; it doesn't add knowledge. If the evidence isn't in the context, high effort spends more tokens arriving at the same "not specified", or at a more elaborate guess. Accepted effort values differ by model and API, so a value that works on one deployment can return a 400 on the next.

**Edge cases and exceptions:**

- **An empty answer with HTTP 200.** High effort plus a small `max_output_tokens` can spend the whole budget thinking. Check `status`, and set the cap per effort level from logged `reasoning_tokens`.
- **Defaults change with the model.** A deployment moved to a model with a different default effort changes cost and latency overnight. Set effort explicitly on every call.

> **Mini-challenge:** Sushma's contract-risk review runs at `high` effort with `max_output_tokens` of 1,200. About 7% of responses come back with `status: "incomplete"` and no visible text. Name two fixes, and one thing the UI must never do.

<details><summary>Answer</summary>

Raise `max_output_tokens` so reasoning and answer both fit (size it from the logged `reasoning_tokens` at p99), or lower the effort, or split the review into smaller per-clause questions. The UI must never show an incomplete response as a finished review: an empty or half-written risk report that looks complete is worse than an error.

</details>

### 9. Streaming with server-sent events

**In plain English:** streaming sends the answer piece by piece as the model writes it, so people start reading after a second instead of waiting for the end. It only works if nothing in between holds the pieces back.

**The everyday analogy:** a relay of waiters carrying soup from the kitchen a bowl at a time. If one waiter in the chain insists on filling a whole tureen before walking on, the diner gets everything at once, at the end, lukewarm. Where the analogy breaks: waiters get tired, but an open connection doesn't. Idle timers on load balancers and proxies do close quiet connections, though, which is why heartbeats exist.

#### What SSE is

Without streaming, the API returns one JSON document when the answer is complete. With streaming, it returns a `text/event-stream` response that stays open while the model writes. Each event is a few lines of text followed by a blank line:

```plaintext
event: response.output_text.delta
data: {"type":"response.output_text.delta","delta":"Either party may"}

event: response.output_text.delta
data: {"type":"response.output_text.delta","delta":" terminate"}

event: response.completed
data: {"type":"response.completed","response":{"status":"completed","usage":{...}}}
```

Shape only — the Responses API streams typed events such as text deltas and a final completed event; Chat Completions streams `data:` chunks and ends with `data: [DONE]`. Check the current docs for the full event list. Two details matter for production:

- **Errors can arrive inside a 200.** A streaming response can start with HTTP 200 and later deliver an `error` event. Your client must handle errors mid-stream, not only at connection time.
- **Usage arrives at the end.** Token counts come with the final event. If the client disconnects early, log what you can and reconcile from billing metrics.

The beginner walkthrough is in [Part 5: Streaming, so users see words immediately](#azure-api-calls/h-part-5-streaming-so-users-see-words-immediately).

#### Why the demo froze: buffering between the model and the browser

SSE only works if **every hop** passes bytes through as they arrive.

```mermaid
sequenceDiagram
  participant B as Browser
  participant P as Reverse proxy on the VM
  participant API as DocuMind API
  participant AOAI as Azure OpenAI
  B->>P: GET /ask?stream=1
  P->>API: forward request
  API->>AOAI: POST responses with stream true
  AOAI-->>API: event 1, first tokens after 1.2 s
  API-->>P: event 1
  Note over P: proxy buffering on, holds bytes
  AOAI-->>API: events 2 to 900 over 60 s
  API-->>P: events 2 to 900
  Note over P: buffer still filling, browser shows spinner
  AOAI-->>API: response.completed at 61 s
  API-->>P: final event, connection closes
  P-->>B: whole body at 62 s, all at once
```

*The model streamed from 1.2 seconds. The browser saw nothing for 62. The proxy was doing exactly what its default configuration told it to do.*

The usual culprits, from the browser inwards:

| Hop | What buffers | Fix (check your component's docs) |
|---|---|---|
| CDN or edge | Caching or buffering on dynamic paths; idle timeouts | Bypass caching on the stream path; check timeouts |
| Reverse proxy (for example nginx) | Response buffering on by default | Turn buffering off for the route, or send a header such as `X-Accel-Buffering: no` where supported |
| Compression middleware | Gzip waits to fill a compression block | Exclude `text/event-stream` from compression |
| API gateway (for example API Management) | Policies that read or transform the response body force buffering | Avoid body-reading policies on streaming routes; check the gateway's buffering setting |
| Your API framework | Output buffering, or writing without flushing | Flush after each event; disable response buffering for the endpoint |
| Load balancer | Idle timeouts on long-lived connections | Send a heartbeat comment line every 10–15 seconds; raise the timeout |

> **Watch out!** Some gateway features need the whole response. Token-counting policies, content filters that inspect the full output, and response caching all interact with streaming. With Azure API Management's `llm-token-limit` policy, for example, streaming responses always use estimated token counts. Test your streaming path end to end, through every hop, with a slow, long answer, before you demo it.

#### A real-life worked example: finding the hop that buffers

After the demo, Pradyumna measures time to first token at three points for the same slow, long answer:

| Measured at | Before the fix | After the fix (illustrative) |
|---|---|---|
| DocuMind API, first delta from Azure OpenAI | 1.2 s | 1.2 s |
| Leaving the reverse proxy | 62 s | 1.2 s |
| Browser, first word painted | 62 s | 1.3 s |

The gap opens at exactly one hop, so that's where the fix goes.

> **Boundary check:** streaming improves *perceived* latency, not total time or cost; a 60-second answer still takes 60 seconds. It also conflicts with checks that need the whole answer. You can't validate JSON, verify every citation or redact personal data in text the user has already seen. Either check sentence by sentence as you relay, or hold the stream until checks pass and accept a later first word.

**Edge cases and exceptions:**

- **An error after the words.** A content-filter or error event can arrive after half the answer is on screen. The UI must be able to mark the answer as incomplete, not leave half an answer looking finished.
- **The user leaves.** If the browser disconnects and your API doesn't cancel the upstream call, the model keeps writing and you keep paying. Pass cancellation through, as the C# relay does with its token.

> **Mini-challenge:** for audit, someone adds an API Management policy on the streaming route that logs the full response body. Predict what users see, and suggest a better way to meet the audit need.

<details><summary>Answer</summary>

The spinner comes back: a policy that reads the whole body makes the gateway buffer the stream until it ends. Log usage from the final completed event and metadata (status, sizes, chunk IDs) at the DocuMind API instead.

</details>

### 10. The current model landscape, as of December 2026

Model names on Microsoft Learn change monthly, so treat this table as a snapshot dated December 2026 and check the models page before you choose.

**In plain English:** model names, limits and supported parameters change every few months. Treat any table of models as a dated snapshot, and treat your model choice as configuration you test, not code you hard-wire.

**The everyday analogy:** a railway timetable is right on the day it's printed; then trains are withdrawn. Check the departures board, not last year's printout. Where the analogy breaks: a replacement train still reaches the same station, but a new model can answer the same prompt differently behind the same deployment name.

| Family | Examples | Context window | Notes |
|---|---|---|---|
| GPT-6.2 | `gpt-6.2-astra`, `gpt-6.2-sol` (released 2026-11-17) | 1,050,000 total; 922,000 input; 128,000 output | Reasoning; Responses and Chat Completions; function tools on **Responses only** |
| GPT-6.1 | `gpt-6.1-sol`, `gpt-6.1-terra` | Same as GPT-6.2 | `gpt-6.1-sol` rejects `tools` on Chat Completions |
| GPT-6 | `gpt-6-astra`, `gpt-6-sol`, `gpt-6-luna` | Same | `gpt-6-luna` also supports the Decisions API; some quota tiers must request GPT-6 quota |
| GPT-5.6 | `gpt-5.6-sol`, `gpt-5.6-terra`, `gpt-5.6-luna` (2026-07-09) | 1,050,000 | Replacement for retired o-series; `reasoning.mode` on Responses; explicit cache breakpoints |
| GPT-5.5 / GPT-5.4 | `gpt-5.5`, `gpt-5.4`, `gpt-5.4-mini`, `gpt-5.4-nano` | 1,050,000 (mini and nano: 400,000) | Still current; useful cheaper tiers |
| `gpt-chat-latest` | Preview | 128,000 or 400,000 by version | Fixed reasoning level; not recommended for production |
| GPT-4.1, GPT-4o | — | — | **Deprecated or legacy**; retirements in 2027 |
| o-series | o1, o3, o4-mini and others | — | **Retired 2026-11-19** |

Two rules follow. **Keep deployment names in configuration** (generic names like `chat-primary` and `chat-fast`) and log the model family and version. And **treat a model upgrade as a release**: tool support, parameters and default effort change between versions, so run your evaluation set first.

**A real-life worked example: moving `chat-primary` up a generation.** When GPT-6.2 arrives, Anand approves moving `chat-primary` from `gpt-5.6-sol` to `gpt-6.2-sol`. The change is one configuration value. The evaluation run before release finds two breaks, both from this chapter's tables:

1. A legacy ticket-triage path still sends `tools` on Chat Completions, where `gpt-6.2-*` always fails. Fix: move it to the Responses API.
2. The FAQ route asks for `reasoning_effort: none`, which `gpt-6.2-sol` rejects. Fix: use `low`, and re-measure the route's cost and latency.

> **Boundary check:** this snapshot is December 2026; names, windows and retirement dates move. Generic deployment names protect your *code* from a rename. Only an evaluation run protects your *behaviour* from a new model.

**Edge cases and exceptions:**

- **Regional availability.** A model that's GA in one region may be missing, or quota-limited, in another. Check your regions before designing around a model.
- **Previews on customer paths.** `gpt-chat-latest` and other previews can change behaviour without notice. Keep them off production routes.

> **Mini-challenge:** `chat-fast` is about to move from `gpt-5.4-mini` to `gpt-6.2-astra`. Which of these break? (a) FAQ calls with `reasoning_effort: none`; (b) ticket classification on Chat Completions with a `tools` array; (c) a 300,000-token prompt.

<details><summary>Answer</summary>

(a) breaks: `gpt-6.2-astra` rejects effort `none`. (b) breaks: `gpt-6.2-*` fails whenever `tools` is sent on Chat Completions. (c) works on both: 300,000 tokens fits the mini model's 400,000 window and the GPT-6.2 window. Cost and latency will change too, so re-measure even what doesn't break.

</details>

```mermaid
quadrantChart
  title Choosing a model tier for a DocuMind feature
  x-axis Simple, single-fact task --> Complex, multi-step task
  y-axis Latency tolerant --> Latency critical
  quadrant-1 Medium effort, stream, cache prefix
  quadrant-2 Small model, effort none or low
  quadrant-3 Batch with a small model
  quadrant-4 Flagship at high effort, offline
  Support FAQ answer: [0.15, 0.9]
  Ticket classification: [0.2, 0.35]
  Grounded policy QA: [0.45, 0.8]
  Contract clause extraction: [0.7, 0.4]
  Cross-contract risk review: [0.9, 0.15]
  Live contract chat: [0.75, 0.85]
```

*Effort and model size are dials on the same trade-off: quality against latency and cost. Most traffic belongs on the left.*

```mermaid
mindmap
  root((What the model really does))
    Tokens
      BPE merges
      Digit groups
      Language cost
    Attention
      Query key value
      Quadratic prefill
      Causal mask
    Memory
      KV cache
      Prompt caching
      Shared window
    Position
      Lost in the middle
      NIAH vs RULER
      Effective length
    Sampling
      Temperature
      Top p
      Penalties
      Seeds are best effort
    Delivery
      Reasoning effort
      SSE events
      Buffering hops
```

*Six mechanics. Every production failure in week 1 traced back to one of them.*

## Boundaries, trade-offs and anti-patterns

### When to use it

Use the knowledge in this chapter whenever you design or debug anything that calls a model. Specifically:

- **Token counts as your unit of design**: budgets, quotas, latency and cost, measured with the model's own tokenizer.
- **The model for language, code for arithmetic**: the model reads, extracts and explains; code adds, counts and compares dates.
- **Low temperature (0 to 0.3) for grounded answers and extraction**, where supported; higher only for drafting.
- **Reasoning effort per feature**: `none` or `low` for FAQs, `medium` or `high` for multi-step analysis, `xhigh` and `max` offline.
- **Prompt caching for any stable prefix of 1,024+ tokens** reused within the cache lifetime.
- **Streaming for any answer a person waits for**, tested through every hop.

### When NOT to use it

- **Don't stuff the context because the window is big.** A 1M-token window is a ceiling, not a target ([Chapter 2](#rag-vs-long-context)).
- **Don't prompt the model into arithmetic.** For invoices, totals and dates, a check in code is cheaper and correct.
- **Don't treat temperature 0 as determinism**, or compare outputs byte for byte.
- **Don't default to high reasoning effort.** It multiplies cost and latency.
- **Don't read NIAH results as proof of long-context reasoning.**
- **Don't stream to a machine consumer** that needs the whole JSON; use structured output.

### Hard boundaries and failure modes

| Boundary | What fails | How you notice | Mitigation |
|---|---|---|---|
| Context window (about 1.05M total on GPT-6.x; 922,000 input; 128,000 output) | 400 error, or HTTP 200 with `status: incomplete` | Status checks; `incomplete_details` | Count tokens before sending; leave headroom for output and reasoning |
| Your own truncation | Content silently disappears | Nothing, unless you log it | Never truncate silently; fail loudly or drop whole documents by priority |
| Output cap reached during reasoning | Empty or partial visible answer | `status: incomplete` with no text | Raise `max_output_tokens`, lower effort, or shorten the task |
| Lost in the middle | Answer present but unused | Golden-set accuracy drops with more chunks | Fewer, reranked chunks; ordering; question last |
| Tokenisation of numbers and codes | Arithmetic errors; codes split into fragments | Numeric checks fail; exact-code queries miss | Code for maths; hybrid keyword search for codes |
| Sampling variance | Different answers per run | Agreement across repeated runs below target | Lower temperature; structured outputs; multi-run evaluation |
| Parameter support varies by model | 400 on `temperature`, `tools` or effort `none` after an upgrade | Errors on deploy | Per-model capability config; Responses API for tools |
| Prompt cache misses | Cost and TTFT higher than expected | `cached_tokens` near 0 | Stable, byte-identical prefix first |
| SSE buffering, or errors inside a 200 stream | Spinner, or half an answer | Browser TTFT far above API TTFT; no completion event | Buffering off on the route; heartbeats; handle `error` events |

> **Watch out!** The most dangerous failures in this table are the silent ones: your own truncation, a reasoning model that used its whole budget thinking, and a stream that ended with an error event. Each one returns HTTP 200. Monitor the **content** of responses (status, finish reasons, output length, `cached_tokens`), not only HTTP codes.

> **Mini-challenge:** Satish asks for one guarantee: "the same question gets the same answer, word for word." Temperature 0, a fixed seed, or structured outputs: which one delivers it?

<details><summary>Answer</summary>

None of them. Temperature 0 and seeds are best effort, and structured outputs fix the shape, not the words. Identical text needs a stored answer: a cache keyed on the normalised question, tenant and access rights, invalidated when sources change ([Semantic caching: reusing answers, carefully](#rag-multimodal-latency/h-semantic-caching-reusing-answers-carefully)).

</details>

## Architecture decision matrix

### Prompt size: how much context to send

| Option | Input tokens per question (DocuMind, illustrative) | TTFT | Lost-in-the-middle risk | Cost | When to choose |
|---|---|---|---|---|---|
| 40 raw chunks (prototype) | about 10,300 | Moderate | High | High | Never in production |
| Top 5 after reranking | about 3,600 | Low | Low | Low | Default for RAG Q&A |
| Top 10 after reranking, ordered at the edges | about 6,000 | Low to moderate | Moderate | Moderate | Comparison questions across several documents |
| One whole document (for example a 120-page MSA) | about 90,000 | High without caching; much lower with a cache hit | Moderate to high | High uncached, lower cached | Deep work on one document, many questions per session |
| Many whole documents near the window limit | 500,000+ | Very high | Very high | Very high | Rare offline analysis; see [Chapter 2](#rag-vs-long-context) |

> **Mini-challenge:** Sushma's lawyers want a "deep work" mode: about 30 questions in one session about a single 120-page MSA, with cross-references. Which row of the prompt-size table would you start from, and what must be true for it to be affordable?

<details><summary>Answer</summary>

The whole-document row: about 90,000 tokens sent as a **byte-identical prefix** (instructions, then the MSA), with each question last. After the first question, most of those tokens should come back as `cached_tokens`, cutting cost and TTFT, provided nothing personal or time-dependent sits before the document and questions arrive within the cache lifetime. [Chapter 2](#rag-vs-long-context) has the maths.

</details>

### Sampling settings by task

| Task | Temperature (where supported) | Top-p | Penalties | Reasoning effort | Structured output |
|---|---|---|---|---|---|
| Grounded Q&A with citations | 0–0.2 | default | 0 | `low` or `none` | Recommended for citation binding |
| Clause or field extraction | 0 | default | 0 | `low` to `medium` | Yes, strict schema |
| Contract risk analysis | 0.2–0.4 | default | 0 | `medium` to `high` | Yes, for the findings list |
| Support reply drafting | 0.5–0.7 | default | small presence penalty optional | `none` or `low` | Optional |
| Brainstorming and rewording | 0.8–1.0 | 0.9–0.95 | optional | `none` | No |

### Streaming transport

| Option | Pros | Cons | Use when |
|---|---|---|---|
| No streaming | Simple; easy to validate whole output | Long waits for long answers | Machine consumers; structured outputs consumed by code |
| SSE from your API to the browser | Simple, HTTP-native, works through most proxies when configured | One-way; buffering pitfalls | Default for chat UIs |
| WebSockets | Two-way; good for voice and live collaboration | More infrastructure; gateway support varies | Real-time interactive apps |
| Polling a stored response | Survives disconnects | Higher latency; more requests | Long-running background jobs |

## Python, C# and Azure implementation

All code below uses the **v1 API** with the plain `OpenAI` client, **managed identity** (`DefaultAzureCredential` in development, `ManagedIdentityCredential` in production), and **generic deployment names** in configuration: `chat-primary` maps to a GPT-6.x or GPT-5.6 deployment, and `chat-fast` to a smaller GPT-5.4-class deployment. Method and type names are **shape only — check the current SDK docs**; the SDKs move quickly.

The Azure shape of the corrected request path:

```mermaid
flowchart LR
  B["Browser"] --> FD["Azure Front Door<br/>caching bypassed on stream path"]
  FD --> API["DocuMind API<br/>Azure Container Apps"]
  API --> APIM["API Management<br/>no body-reading policy on streams"]
  APIM --> AOAI["Azure OpenAI<br/>v1 Responses API"]
  API --> Search["Azure AI Search<br/>srch-documind-prod"]
  API --> Redis["Azure Managed Redis<br/>answer and session cache"]
  API -.-> Entra["Microsoft Entra ID<br/>managed identity tokens"]
  APIM -.-> Entra
  API --> KV["Key Vault<br/>non-Azure secrets only"]
```

*No keys between DocuMind's services and Azure OpenAI or AI Search: every hop authenticates with a managed identity. Key Vault holds only third-party secrets.*

### 1. The client, with managed identity

**Python** (`openai`, `azure-identity`):

```python
# client.py
import os
from azure.identity import DefaultAzureCredential, ManagedIdentityCredential, get_bearer_token_provider
from openai import OpenAI

SCOPE = "https://cognitiveservices.azure.com/.default"

def make_client() -> OpenAI:
    if os.getenv("APP_ENV") == "production":
        credential = ManagedIdentityCredential(client_id=os.environ["AZURE_CLIENT_ID"])
    else:
        credential = DefaultAzureCredential()
    token_provider = get_bearer_token_provider(credential, SCOPE)
    # v1 API: no api-version; the SDK calls token_provider to refresh tokens.
    return OpenAI(
        base_url=f"{os.environ['AOAI_ENDPOINT'].rstrip('/')}/openai/v1/",
        api_key=token_provider,
    )

CHAT_PRIMARY = os.getenv("DEPLOYMENT_CHAT_PRIMARY", "chat-primary")  # GPT-6.x or GPT-5.6 family
CHAT_FAST = os.getenv("DEPLOYMENT_CHAT_FAST", "chat-fast")           # smaller GPT-5.4-class model
```

**C# (.NET 10)** (`OpenAI`, `Azure.Identity`):

```csharp
// AiClients.cs: shape only, check the current OpenAI .NET SDK for type names.
#pragma warning disable OPENAI001
using System.ClientModel.Primitives;
using Azure.Core;
using Azure.Identity;
using OpenAI;
using OpenAI.Responses;

public static class AiClients
{
    private const string Scope = "https://cognitiveservices.azure.com/.default";

    public static OpenAIResponseClient CreateResponses(IConfiguration config, IHostEnvironment env, string deploymentKey)
    {
        TokenCredential credential = env.IsProduction()
            ? new ManagedIdentityCredential(ManagedIdentityId.FromUserAssignedClientId(config["Identity:ClientId"]!))
            : new DefaultAzureCredential();

        var policy = new BearerTokenPolicy(credential, Scope);
        var endpoint = new Uri($"{config["AzureOpenAI:Endpoint"]!.TrimEnd('/')}/openai/v1/");

        return new OpenAIResponseClient(
            model: config[$"Deployments:{deploymentKey}"]!,   // "chat-primary" or "chat-fast"
            authenticationPolicy: policy,
            options: new OpenAIClientOptions { Endpoint = endpoint });
    }
}
```

### 2. Count tokens and never truncate silently

The fix for clause 14.4 is a budget guard that **drops whole items by priority and reports what it dropped**, instead of cutting text at an arbitrary token.

**Python** (`tiktoken`; `o200k_base` is the encoding for recent OpenAI models, but check which one your model uses):

```python
# budget.py
from dataclasses import dataclass
import tiktoken

ENC = tiktoken.get_encoding("o200k_base")

def count(text: str) -> int:
    return len(ENC.encode(text))

def show_split(text: str) -> list[str]:
    """Print the real token boundaries, for example for '£48,371.50' or 'strawberry'."""
    return [ENC.decode([t]) for t in ENC.encode(text)]

@dataclass
class Chunk:
    id: str
    text: str
    score: float  # reranker score, higher is better

@dataclass
class Budgeted:
    kept: list[Chunk]
    dropped: list[str]
    tokens: int

def fit_chunks(chunks: list[Chunk], fixed_prefix_tokens: int, question_tokens: int,
               window_input_limit: int, reserve_output: int, max_context_tokens: int) -> Budgeted:
    budget = min(window_input_limit - reserve_output, max_context_tokens) - fixed_prefix_tokens - question_tokens
    kept, dropped, used = [], [], 0
    for c in sorted(chunks, key=lambda c: c.score, reverse=True):
        n = count(c.text)
        if used + n <= budget:
            kept.append(c)
            used += n
        else:
            dropped.append(c.id)          # whole chunk dropped, never cut mid-clause
    return Budgeted(kept, dropped, used)

if __name__ == "__main__":
    for s in ["strawberry", "£48,371.50", "48371.50", "ERR-9042B", "Kündigungsfrist"]:
        print(f"{s!r:22} -> {show_split(s)}")
```

Log `dropped` on every request. If a document the user named explicitly is dropped, tell the user rather than answering without it.

> **Mini-challenge:** a teammate "optimises" `fit_chunks` by replacing the `else` branch with `break`, reasoning that once one chunk doesn't fit, nothing else will. Spot the bug.

<details><summary>Answer</summary>

Chunks are sorted by score, not size. A large 4th chunk might not fit while smaller 5th and 6th chunks would. With `break` they vanish without being logged: a quiet return of the truncation bug.

</details>

**C#** (`Microsoft.ML.Tokenizers`; shape only — the tiktoken encodings ship as separate data packages):

```csharp
// TokenBudget.cs
using Microsoft.ML.Tokenizers;

public sealed record Chunk(string Id, string Text, double Score);
public sealed record Budgeted(IReadOnlyList<Chunk> Kept, IReadOnlyList<string> Dropped, int Tokens);

public sealed class TokenBudget
{
    private readonly Tokenizer _tok = TiktokenTokenizer.CreateForEncoding("o200k_base");

    public int Count(string text) => _tok.CountTokens(text);

    public Budgeted Fit(IEnumerable<Chunk> chunks, int fixedPrefix, int question,
                        int inputLimit, int reserveOutput, int maxContext)
    {
        var budget = Math.Min(inputLimit - reserveOutput, maxContext) - fixedPrefix - question;
        var kept = new List<Chunk>();
        var dropped = new List<string>();
        var used = 0;
        foreach (var c in chunks.OrderByDescending(c => c.Score))
        {
            var n = Count(c.Text);
            if (used + n <= budget) { kept.Add(c); used += n; }
            else dropped.Add(c.Id);   // drop whole chunks, and log them
        }
        return new Budgeted(kept, dropped, used);
    }
}
```

### 3. Order chunks for the edges, question last

```python
# ordering.py
def edge_order(chunks_best_first: list) -> list:
    """Place the strongest chunks at the start and end, weaker ones in the middle.
    Input [1,2,3,4,5] (best first) -> output [1,3,5,4,2]."""
    front, back = [], []
    for i, c in enumerate(chunks_best_first):
        (front if i % 2 == 0 else back).append(c)
    return front + back[::-1]

def build_input(system_rules: str, chunks: list, question: str) -> list[dict]:
    context = "\n\n".join(f"[{c.id}]\n{c.text}" for c in edge_order(chunks))
    return [
        {"role": "developer", "content": system_rules},          # stable prefix: cacheable
        {"role": "user", "content": f"Sources:\n{context}\n\nQuestion: {question}\n"
                                     "Answer only from the sources and cite source IDs."},
    ]
```

Note the `developer` role: on reasoning models, developer messages are equivalent to system messages, and you shouldn't send both in one request.

### 4. Call the Responses API, set effort, and check what came back

**Python:**

```python
# answer.py
from client import make_client, CHAT_PRIMARY
client = make_client()

def answer(messages: list[dict], effort: str = "low", max_out: int = 1200) -> dict:
    resp = client.responses.create(
        model=CHAT_PRIMARY,
        input=messages,
        reasoning={"effort": effort},       # model-dependent: none, low, medium, high, xhigh, max
        max_output_tokens=max_out,           # includes hidden reasoning tokens
        store=False,
    )
    usage = resp.usage
    result = {
        "status": resp.status,                                   # "completed" or "incomplete"
        "text": resp.output_text,
        "input_tokens": usage.input_tokens,
        "cached_tokens": usage.input_tokens_details.cached_tokens,
        "output_tokens": usage.output_tokens,
        "reasoning_tokens": usage.output_tokens_details.reasoning_tokens,
    }
    if resp.status == "incomplete":
        # HTTP 200, but the answer is cut or missing. Never show it as complete.
        result["incomplete_reason"] = getattr(resp.incomplete_details, "reason", None)
    return result
```

**C#:**

```csharp
// AnswerService.cs: shape only, check the current SDK for option and property names.
#pragma warning disable OPENAI001
using OpenAI.Responses;

public sealed class AnswerService(OpenAIResponseClient client, ILogger<AnswerService> log)
{
    public async Task<string> AnswerAsync(IReadOnlyList<ResponseItem> input, CancellationToken ct)
    {
        var options = new ResponseCreationOptions
        {
            ReasoningOptions = new ResponseReasoningOptions { ReasoningEffortLevel = ResponseReasoningEffortLevel.Low },
            MaxOutputTokenCount = 1200,
            StoredOutputEnabled = false,
        };

        OpenAIResponse response = await client.CreateResponseAsync(input, options, ct);

        log.LogInformation("status={Status} in={In} cached={Cached} out={Out}",
            response.Status,
            response.Usage.InputTokenCount,
            response.Usage.InputTokenDetails?.CachedTokenCount,
            response.Usage.OutputTokenCount);

        if (response.Status == ResponseStatus.Incomplete)
            throw new IncompleteAnswerException(response.IncompleteStatusDetails?.Reason?.ToString());

        return response.GetOutputText();
    }
}

public sealed class IncompleteAnswerException(string? reason)
    : Exception($"Model returned an incomplete answer: {reason ?? "unknown"}");
```

### 5. Let code do the arithmetic

The invoice fix: the model extracts line items into a strict schema; code counts and sums; the model only explains. Extraction itself comes from a layout model in [Chapter 4](#rag-ingestion).

```python
# invoice_check.py
from decimal import Decimal

def verify_invoice(lines: list[dict], stated_total: str) -> dict:
    """lines: [{'description': str, 'amount': '1234.50'}, ...] from structured extraction."""
    computed = sum(Decimal(l["amount"]) for l in lines)
    stated = Decimal(stated_total.replace(",", "").replace("£", ""))
    return {
        "line_count": len(lines),
        "computed_total": str(computed),
        "stated_total": str(stated),
        "matches": computed == stated,
    }
```

The answer prompt receives `line_count: 23, computed_total: 48371.50` as facts to phrase.

### 6. Measure sampling variance before you ship

```python
# variance.py
from collections import Counter
from answer import answer

def agreement(messages: list[dict], runs: int = 5, effort: str = "low") -> tuple[float, Counter]:
    outs = Counter(answer(messages, effort=effort)["text"].strip().lower() for _ in range(runs))
    top_share = outs.most_common(1)[0][1] / runs
    return top_share, outs

# Release gate example: every golden-set question must reach agreement >= 0.8 across 5 runs.
```

For free-text answers, compare normalised extracted fields (the notice period, the clause number) rather than whole strings. The full evaluation workflow, including LLM-as-judge scoring and CI gates, is covered in the [LLMOps and AI Evaluation track](#llmops-story).

### 7. Stream through every hop without buffering

**Python** (FastAPI relay):

```python
# stream_api.py
import json
from fastapi import FastAPI
from fastapi.responses import StreamingResponse
from client import make_client, CHAT_PRIMARY

app = FastAPI()
client = make_client()

@app.post("/ask/stream")
def ask_stream(body: dict):
    def events():
        stream = client.responses.create(model=CHAT_PRIMARY, input=body["messages"],
                                         reasoning={"effort": "low"}, max_output_tokens=1200,
                                         stream=True)
        for ev in stream:
            if ev.type == "response.output_text.delta":
                yield f"event: delta\ndata: {json.dumps({'t': ev.delta})}\n\n"
            elif ev.type == "error":
                yield f"event: error\ndata: {json.dumps({'message': 'model error'})}\n\n"
                return
            elif ev.type == "response.completed":
                u = ev.response.usage
                yield f"event: done\ndata: {json.dumps({'status': ev.response.status, 'out': u.output_tokens})}\n\n"
    return StreamingResponse(events(), media_type="text/event-stream", headers={
        "Cache-Control": "no-cache, no-transform",
        "X-Accel-Buffering": "no",      # asks nginx-style proxies not to buffer
    })
```

A production version also sends a comment line (`: keep-alive`) every 10–15 seconds while the model is reasoning, so idle timeouts on load balancers don't close the connection before the first token.

**C# (.NET 10)** (minimal API; `TypedResults.ServerSentEvents` is new in ASP.NET Core 10, shape only):

```csharp
// Program.cs (excerpt)
#pragma warning disable OPENAI001
using System.Net.ServerSentEvents;
using System.Runtime.CompilerServices;
using OpenAI.Responses;

app.MapPost("/ask/stream", (AskRequest req, OpenAIResponseClient ai, HttpContext http, CancellationToken ct) =>
{
    http.Response.Headers.CacheControl = "no-cache, no-transform";
    http.Response.Headers["X-Accel-Buffering"] = "no";
    return TypedResults.ServerSentEvents(Relay(ai, req, ct));
});

static async IAsyncEnumerable<SseItem<string>> Relay(OpenAIResponseClient ai, AskRequest req,
    [EnumeratorCancellation] CancellationToken ct)
{
    var options = new ResponseCreationOptions { MaxOutputTokenCount = 1200 };
    await foreach (var update in ai.CreateResponseStreamingAsync(req.ToInputItems(), options, ct))
    {
        switch (update)
        {
            case StreamingResponseOutputTextDeltaUpdate d:
                yield return new SseItem<string>(d.Delta, eventType: "delta");
                break;
            case StreamingResponseErrorUpdate:
                yield return new SseItem<string>("model error", eventType: "error");
                yield break;
            case StreamingResponseCompletedUpdate c:
                yield return new SseItem<string>(c.Response.Status.ToString()!, eventType: "done");
                break;
        }
    }
}
```

Exclude `text/event-stream` from response compression in both stacks. The proxy side, for an nginx-style reverse proxy (check your proxy's documentation):

```nginx
location /ask/stream {
    proxy_pass http://documind_api;
    proxy_http_version 1.1;
    proxy_set_header Connection "";
    proxy_buffering off;          # pass bytes through as they arrive
    proxy_cache off;
    gzip off;                     # compression would buffer
    proxy_read_timeout 300s;      # long answers and reasoning pauses
}
```

In API Management, keep streaming routes free of policies that read or rewrite the response body, and check the gateway's response-buffering setting for the operation. Token-limit policies still work on streams, but with estimated counts.

### 8. Log the fields that explain cost and latency

Log for every call: deployment name, model version, input tokens, `cached_tokens`, `cache_write_tokens` (GPT-5.6+), output tokens, reasoning tokens, `status`, TTFT measured at the API, TTFT measured at the browser, and the number of chunks dropped by the budget guard. Never log prompt or answer content by default; the reasons are in [Part 11: Logging the right fields](#azure-api-calls/h-part-11-logging-the-right-fields-and-never-the-content).

### Production checklist

- [ ] Tokens counted with the model's tokenizer; every prompt has a budget with output and reasoning headroom.
- [ ] No silent truncation: whole chunks dropped by priority, and logged.
- [ ] `status` or finish reason checked on every response; incomplete answers never shown as complete.
- [ ] Arithmetic, counting, dates and totals computed in code or tools.
- [ ] Top 5–10 reranked chunks, strongest at the edges, question last.
- [ ] Low temperature for grounded tasks where supported; code tolerates models that reject it.
- [ ] Golden-set questions run several times; agreement is a release gate.
- [ ] Reasoning effort chosen per feature; `reasoning_tokens` monitored; tools via Responses.
- [ ] Stable prefix first; `cached_tokens` (and `cache_write_tokens` on GPT-5.6+) monitored.
- [ ] Streaming tested end to end, with heartbeats and mid-stream error handling.
- [ ] Deployment names in configuration; model version logged; retirement schedule tracked.
- [ ] Managed identity on every call; no API keys.

## War stories

> **War story:** *The invoice check that always agreed.* A finance team asked a chat model to "check the total" on supplier invoices. It agreed with the stated total almost every time, including on invoices with planted errors, because the likeliest continuation of "The stated total of £12,480.00 is" was "correct". Moving the sum into code and asking the model only to explain mismatches caught every planted error. **Lesson:** a model asked to verify a number it has just been shown is biased towards agreeing. Compute, then explain.

> **War story:** *The prompt cache that never hit.* DocuMind's first caching attempt in month 2 showed `cached_tokens` at zero. The system prompt began "Today is {date} {time}. You are assisting {user_name} from {tenant}." so no two prompts shared even their first line. Moving those details to the end took the hit rate from near zero to most requests within a day. **Lesson:** anything personal or time-dependent goes last.

> **War story:** *Streaming worked only on a laptop.* Direct from API to browser, streaming was smooth. In staging, behind a gateway, a compression middleware and a corporate proxy, answers arrived all at once after 30–60 seconds, and long ones hit an idle timeout. **Lesson:** test streaming through every hop with a slow, long answer, and add heartbeats.

## Interview corner

These questions are developed further in the interview banks: [Tier 1](#rag-interview-tier1) covers tokens and prompts, and [Tier 3](#rag-interview-tier3) covers lost in the middle and latency.

**Q1. Why can't an LLM reliably count the letters in "strawberry" or add a column of invoice amounts?**

It never sees letters or digits individually. BPE turns "strawberry" into two or three tokens, and numbers into digit groups that shift with formatting, so there's no column alignment, and carries run right to left while the model writes left to right. The robust design extracts numbers as structure, computes in code or a tool, and lets the model explain.

**Q2. What is the KV cache, and why does a long prompt make the first token slow?**

Prefill computes and stores a key and value for every prompt token at every layer; decode attends over that cache instead of recomputing it. Prefill grows faster than linearly with prompt length, so TTFT grows with the prompt, and cache memory grows linearly (about 320 KB per token for a hypothetical 70B-class model, so tens of gigabytes at 100,000 tokens). Prompt caching reuses a shared prefix's cache across requests, so stable content goes first.

**Q3. What is "lost in the middle", and how do you design around it?**

Liu et al. (arXiv 2307.03172) showed a U-shaped accuracy curve: information at the start and end of a long context is used more reliably than information in the middle. Send fewer, reranked chunks, put the strongest at the edges and the question last, and measure effective length on your own multi-fact questions; RULER (arXiv 2404.06654) showed many models degrade well before their advertised length.

**Q4. Temperature 0 and a fixed seed: is the output deterministic?**

No. Seeds are best effort: batching changes floating-point summation order, which can flip near-ties, and backend updates change output. Some reasoning models reject temperature entirely. Design for variance with low temperature, structured outputs and multi-run evaluation gated on agreement.

**Q5. Streaming works locally but users see a long spinner in production. What do you check?**

Every hop for buffering: edge, reverse proxy, compression middleware, gateway policies that read the body, a framework that doesn't flush, and load balancer idle timeouts. Compare TTFT at the API with TTFT at the browser to find the gap. Fix with buffering and compression off on the stream route, a flush per event and heartbeats, and handle `error` events inside a 200.

## Check your understanding

1. Why can `£48,371.50` and `48371.50` give a model different trouble, even though they're the same amount?

<details><summary>Answer</summary>

They tokenise differently: the digits fall into different groups, so there's no stable column alignment for the model to add with. That's one reason the fix for invoice 4471 computes totals in code and lets the model explain them.

</details>

2. What happens if you call a reasoning model at `high` effort with `max_output_tokens` of 500 on a long contract question?

<details><summary>Answer</summary>

It may spend the whole budget on hidden reasoning and return HTTP 200 with `status: "incomplete"` and little or no visible text. Check `status` on every response, and size the output budget for the effort level.

</details>

3. Single-fact Q&A over contracts: 40 raw chunks or the top 5 after reranking? Why?

<details><summary>Answer</summary>

The top 5. It's cheaper (about 3,600 input tokens instead of 10,300), gets the first token out sooner, and leaves almost no middle for the answer to get lost in, provided recall on the golden set holds.

</details>

4. The system prompt starts with "Today is {date} {time}". What does that do to prompt caching?

<details><summary>Answer</summary>

No two requests share their first tokens, so `cached_tokens` stays near zero. Stable content goes first, byte-identical; anything personal or time-dependent goes last.

</details>

5. Streaming works direct from the API but not through the gateway. Which kind of gateway policy is the usual suspect?

<details><summary>Answer</summary>

Anything that reads or rewrites the whole response body, such as body logging or response transformation, forces buffering. Keep streaming routes free of body-reading policies, and compare TTFT at the API with TTFT in the browser to find the hop.

</details>

## Key takeaways

1. **The model reads token IDs, not text.** Compute with code; let the model explain.
2. **Every limit, price and latency is in tokens.** Budget explicitly and never truncate silently.
3. **Long prompts are slow and memory-hungry.** Prompt caching reuses a stable prefix: stable content first.
4. **Long context isn't read evenly.** Lost in the middle is real and NIAH overstates effective length. Send fewer, better chunks.
5. **Sampling is a raffle.** Low temperature for facts, no byte-for-byte determinism, multi-run evaluation.
6. **Reasoning effort is a cost and latency dial.** Choose it per feature; use Responses for tools; check `status`.
7. **Streaming is a property of the whole path.**
8. **Model facts expire.** As of December 2026, GPT-6.x and GPT-5.6 lead; GPT-4o and GPT-4.1 are deprecated; the o-series retired on 2026-11-19.

Next: [Chapter 2](#rag-vs-long-context) takes these mechanics into Jayashree's month-1 question: fine-tune on all 50,000 PDFs, or put everything in a 1M-token prompt?

## Sources

- Liu, N. F., Lin, K., Hewitt, J., Paranjape, A., Bevilacqua, M., Petroni, F., Liang, P. [Lost in the Middle: How Language Models Use Long Contexts](https://arxiv.org/abs/2307.03172). arXiv 2307.03172 (2023); TACL 2024.
- Hsieh, C.-P., Sun, S., Kriman, S., Acharya, S., Rekesh, D. and others (NVIDIA). [RULER: What's the Real Context Size of Your Long-Context Language Models?](https://arxiv.org/abs/2404.06654). arXiv 2404.06654 (2024).
- Kamradt, G. [Needle in a Haystack: pressure testing LLMs](https://github.com/gkamradt/LLMTest_NeedleInAHaystack). GitHub repository, November 2023.
- Sennrich, R., Haddow, B., Birch, A. [Neural Machine Translation of Rare Words with Subword Units](https://arxiv.org/abs/1508.07909). arXiv 1508.07909 (2015): the paper that brought BPE to neural language models.
- Vaswani, A. and others. [Attention Is All You Need](https://arxiv.org/abs/1706.03762). arXiv 1706.03762 (2017): the transformer and scaled dot-product attention.
- OpenAI. [tiktoken](https://github.com/openai/tiktoken): the BPE tokenizer library for OpenAI models.
- Microsoft Learn. [Foundry Models sold directly by Azure](https://learn.microsoft.com/en-us/azure/foundry/foundry-models/concepts/models-sold-directly-by-azure): model families, context windows (checked December 2026).
- Microsoft Learn. [Model deprecations and retirements](https://learn.microsoft.com/en-us/azure/foundry/openai/concepts/model-retirement-schedule): o-series retirement on 2026-11-19; GPT-4o and GPT-4.1 dates.
- Microsoft Learn. [Reasoning models](https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/reasoning): `reasoning_effort` values, unsupported parameters, tool restrictions on Chat Completions.
- Microsoft Learn. [Prompt caching](https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/prompt-caching): 1,024-token minimum, `cached_tokens`, breakpoints, TTL and `cache_write_tokens`.
- Microsoft Learn. [Azure OpenAI API version lifecycle (v1 API)](https://learn.microsoft.com/en-us/azure/foundry/openai/api-version-lifecycle) and [Responses API](https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/responses).
- Microsoft Learn. [Azure API Management `llm-token-limit` policy](https://learn.microsoft.com/en-us/azure/api-management/llm-token-limit-policy): streaming uses estimated token counts.
- Microsoft Learn. [Microsoft.ML.Tokenizers](https://learn.microsoft.com/en-us/dotnet/ai/how-to/use-tokenizers) for .NET token counting.
- WHATWG. [HTML Living Standard: server-sent events](https://html.spec.whatwg.org/multipage/server-sent-events.html).
