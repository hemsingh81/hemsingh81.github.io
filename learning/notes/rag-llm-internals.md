---
title: Chapter 1 · How LLMs actually work: what every application engineer must know
track: RAG and LLM Applications
date: 2026-12-02
summary: Why the DocuMind prototype miscounted invoice lines, lost an answer in the middle of a 40-chunk prompt, gave different answers on every run, silently cut a termination clause and froze behind a proxy, and the mechanics that explain all five, from BPE tokenisation, logits and self-attention to the KV cache, lost in the middle, sampling, reasoning effort and SSE streaming.
---

Ask a child how many r's there are in "strawberry". A finger goes along the word, and the answer is three. A model that can write a whole poem about that strawberry may still get the number wrong. After this page, you can say why a model miscounts, forgets and changes its mind. And you can build your system so that a small mistake stays small.

## Learning objectives

After reading this page, you'll be able to:

- Explain what tokens are and why they set cost and limits.
- Describe the context window and why position in a prompt matters.
- Choose sampling and reasoning settings for a task.
- Find why a streamed answer arrives all at once.

## In short

A large language model (LLM) reads a list of **token IDs** (numbers that stand for small pieces of text). It then gives a probability (chance) for every possible next token. Chat, tools, JSON and "reasoning" are all built on one loop:

1. Score the next token.
2. Pick one.
3. Add it to the text.
4. Repeat.

If you build applications on these models, five things decide if your system works in production (real use):

1. **Tokens, not letters or words.** The model never sees letters. It sees pieces made by **byte-pair encoding (BPE)**, a method that joins common letter pairs. So it counts letters wrongly and struggles with long sums. Every limit, price and delay is also measured in tokens.
2. **Attention over a context window.** (The context window is all the text the model can handle at once.) Every output token looks back at every token in the prompt. This is called **self-attention**. Long prompts cost more and take longer before the first word appears. The model also does not read them evenly. It uses information in the **middle** less reliably than at the start or end.
3. **The KV cache.** The model saves its working results for every prompt token, so it does not calculate them again while it writes. This is why the first token of a long prompt is slow and later tokens come at a steady speed. It is also why **prompt caching** (reusing the saved work) can cut cost and delay when prompts start the same way.
4. **Sampling.** The model gives probabilities. A **sampler** picks the actual text from them. Settings such as temperature, top-p and penalties change the choice. Even with a fixed seed (a fixed starting number for random choices), you may not get the same output.
5. **Streaming.** Tokens arrive one at a time over **server-sent events (SSE)**. Something between the model and the browser may hold the data back (buffer it), such as a proxy, compression or a gateway rule. Then the user waits a long time again.

Key facts, as of December 2026:

- The top models are **GPT-6.x** (for example `gpt-6.3-astra`, `gpt-6.2-sol`) and **GPT-5.6**. Their windows are about **1,050,000 tokens**, shared by input, output and reasoning. **GPT-4o and GPT-4.1 are deprecated (being removed); the o-series retired on 2026-11-19.**
- Use the **v1 API** (`/openai/v1/`, plain `OpenAI()` client) and the **Responses API**. `reasoning_effort` (how much the model thinks) takes `none` to `max`, depending on the model. You pay for reasoning tokens as output.
- **Prompt caching** needs the first 1,024 tokens to be identical and reports `cached_tokens`. GPT-5.6+ adds breakpoints, a TTL (how long it is kept) and `cache_write_tokens`.

> 🔗 **Deep dive:** are words like "token", "context window" or "temperature" new to you? Then first read [Chapter 1 · How AI actually thinks](#azure-how-ai-thinks) in the Azure AI Playbook. Also read [Calling the model: requests and responses](#azure-api-calls) for the parts of a request and response. The Playbook is for beginners. This track goes deeper.

## Words you need

| Word | Simple meaning |
|---|---|
| Token | A small piece of text that the model reads, such as a word or part of a word |
| Tokenizer | The tool that splits text into tokens |
| Prompt | All the text you send to the model |
| Chunk | A small piece of a document |
| Context window | The most tokens one request can hold |
| Attention | How each token looks at other tokens to get its meaning |
| TTFT | Time to first token: the wait before the answer starts |
| Sampling | Picking the next token from the probabilities |
| Temperature | A setting for how random the pick is |
| Reasoning effort | How much hidden thinking the model does |
| Streaming | Sending the answer piece by piece |
| Buffering | Holding data back before passing it on |
| Truncation | Cutting text off because it is too long |

## The production AI failure

Count the failures while you read. The rest of the chapter explains each one.

### Week 1, Thursday 14:00: the demo

Meeting room two, 13:58. Nikhil's laptop shows a chat box, a blinking cursor and the logo of the possible customer. Across the table sit their finance lead and their legal lead. The finance lead has a printed invoice face down. The legal lead has a copy of the master services agreement (the main contract), full of yellow markers.

Sunita says quietly, "Twenty minutes. Keep it boring." It will not be boring.

DocuMind AI is six weeks old. Its offer is simple: upload your contracts, policies, product manuals and support articles, and ask questions in plain English. **Sunita**, the CEO and founder, has set up a demo with the finance and legal leads of a possible customer.

She has asked **Nikhil**, the AI engineer, to show the prototype (first quick version) that he built in one weekend.

The prototype is small and simple. Almost everyone builds this shape first:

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

*Nikhil's prototype: one loader, fixed chunks of 1,000 characters, one vector index (a store for search by meaning), one prompt. Every box will be replaced over the next ten months. But on day one it was the right thing to build.*

It worked very well on the ten documents that Nikhil tested. The demo uses the customer's own sample set: 312 PDFs, with invoices, a master services agreement and many policies.

### 14:07: "How many line items are on invoice 4471, and what's the total?"

The finance lead asks the first question. The invoice has 23 line items. The bot answers, with no doubt: "Invoice 4471 has 21 line items with a total of £48,317.50." The real total is £48,371.50. Two digits are swapped, and two lines are missing.

Nobody in the room knows yet that the model never saw "£48,371.50" as a number. It saw a few tokens, something like `£`, `48`, `,`, `371`, `.`, `50`. It "added" by guessing likely next tokens.

Counting 23 rows was even harder. The table had become one long line of text, and the edges of the rows were lost.

### 14:12: the answer in the middle

The legal lead asks: "What's the notice period for terminating the master services agreement for convenience?" (This means: how much warning must you give to end the contract without a special reason?) Nikhil's code gets the top 40 chunks, about 9,000 tokens. It puts them all into the prompt, most similar first.

The chunk with the answer is the **19th** of 40. It says: "either party may terminate for convenience on ninety (90) days' written notice".

The bot replies: "The agreement doesn't specify a notice period for termination for convenience." The answer was in the prompt. The model did not use it.

### 14:15: a different answer every time

Sunita tries to save the moment and asks the same question again. This time the bot says "30 days". The third time, it says "90 days". Nikhil had left the temperature (randomness setting) at **1.0**, the default in the sample code he copied. So every run picks a different path through the probabilities.

### 14:20: the missing clause

The legal lead tries another way: "Summarise the termination section of the MSA." (MSA means master services agreement.) Nikhil's prototype has a safety step. If the prompt is too long, it cuts it to fit a token limit.

It cuts from the end. The termination section of the MSA is near the end, and the cut falls in the middle of a clause. The summary leaves out clause 14.4 (ending the contract when a company cannot pay its debts). Nothing in the answer says that text was cut.

### 14:26: the spinner

Last, the customer asks for a longer answer: "Draft a one-page summary of the payment terms across all invoices." The browser shows a loading symbol. Thirty seconds. Forty-five.

At 62 seconds, the whole answer appears at once. At that moment the customer's legal lead says she has another meeting. Nikhil had turned on streaming in the code.

But a reverse proxy (a server in front of the app) on the demo VM held the response back. Its idle timeout (longest quiet time) was close to stopping the connection.

### What the room took away

**Vikram**, the CTO, asks you, the new principal AI architect, to explain on Monday what happened, in a way the whole team can act on.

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

*Each failure comes from one part of how models work: tokenisation, position for attention, cutting text, sampling, and sending the data.*

Your Monday note starts with a sentence that sets the tone for this whole track: **"Nikhil built exactly what the tutorials teach. Every one of these failures comes from how the model works, and every one has a known engineering fix."**

The rest of this chapter is that note, in more detail.

| Problem in the demo | Cause | Where the fix is |
|---|---|---|
| Wrong line count and swapped digits | Tokenisation, and doing sums by guessing the next token | Read numbers out with code or a layout model (a model that reads page structure). Let tools do maths ([Chapter 4](#rag-ingestion), [Chapter 9](#rag-tool-calling)). |
| Answer in chunk 19 of 40 ignored | Lost in the middle: too much context | Get fewer, better chunks. Rerank (sort again). Put the most useful at the start and end ([Chapter 7](#rag-hybrid-rerank)). |
| Different answers on each run | Sampling at temperature 1.0 | Lower temperature for factual tasks. Measure how much answers differ. |
| Clause 14.4 cut with no warning | Cutting text without checking | Count tokens before sending. Never cut inside a document without saying so. Check `status` and finish reasons (why the model stopped). |
| Waiting 62 seconds | The proxy buffers SSE | Turn off buffering and compression on the streaming path. Send heartbeat events (small "still alive" signals). |

## Under the hood

Here you follow your text from the moment it is cut into tokens to the moment the answer reaches the screen. A **token** is a small piece of text.

> [!IMPORTANT]
> Count tokens with the model's own tokenizer. A guess from the number of words can be badly wrong, especially in other languages.

### 1. Tokenisation: the model reads chunks, not letters

**In plain English:** before a model reads anything, a fixed dictionary cuts your text into pieces and replaces each piece with a number. The model only ever does maths on those numbers. Almost every surprise in this chapter starts here.

#### The analogy: a phrasebook, not an alphabet

Think of learning a language from a small book that lists only common pieces: "the", "ing", "tion", "contract", "termin", "ate". To write any word, you join pieces. A common word is one piece.

A rare word is several pieces. A new word still works. In the worst case you spell it with very small pieces, down to single bytes (units of computer data).

A tokenizer does this. It turns text into a list of **token IDs** from a fixed vocabulary (word list). Modern models often have around 100,000 to 200,000 entries. The model only ever sees those IDs.

But a traveller with such a book can still read out the letters when needed. The model cannot look inside a token. It had to learn the letters in `berry` from its training text, and it can be wrong.

#### Byte-pair encoding, worked by hand

The usual method is **byte-pair encoding (BPE)**. Training a BPE tokenizer is a simple loop:

1. Start with every word split into single characters (in practice, bytes).
2. Count every pair of neighbours in the training text.
3. Join the most common pair into a new symbol and add it to the vocabulary.
4. Repeat until the vocabulary is the size you want.

Here is a very small training run. The training text has four words, with how often each appears:

| Word | Count | Initial split |
|---|---|---|
| low | 5 | l o w |
| lower | 2 | l o w e r |
| newest | 6 | n e w e s t |
| widest | 3 | w i d e s t |

Count the neighbour pairs. Count each pair once for every time its word appears.

- `e s` is in "newest" (6) and "widest" (3), so it scores 9.
- `s t` also scores 9.
- `l o` and `o w` score 7 (5 from "low", 2 from "lower").
- `w e` scores 8 (6 from "newest", 2 from "lower").

The joins, in order:

| Step | Pair merged | Score | New symbol | "newest" now looks like |
|---|---|---|---|---|
| 1 | e + s | 9 | es | n e w es t |
| 2 | es + t | 9 | est | n e w est |
| 3 | l + o | 7 | lo | n e w est |
| 4 | lo + w | 7 | low | n e w est |
| 5 | n + e | 6 | ne | ne w est |
| 6 | ne + w | 6 | new | new est |

After step 2, `w e` fell from 8 to 2, because "newest" now reads `w est`. Each join changes later counts. So the **order** of the join list is part of the tokenizer.

Now encode a word that the tokenizer never saw: **"lowest"**.

1. Start from characters: `l o w e s t`.
2. Apply the joins in order: `e s` → `es`, `es t` → `est`, `l o` → `lo`, `lo w` → `low`.
3. The result is **`low` + `est`**, two tokens.

The tokenizer handled a new word by reusing pieces it learned from other words.

```mermaid
flowchart LR
  Text["Raw text<br/>Termination: 90 days"] --> Bytes["UTF-8 bytes"]
  Bytes --> Pre["Pre-tokenise with a regex<br/>words, digit groups, spaces, punctuation"]
  Pre --> Merge["Apply the BPE merge list<br/>in learned order"]
  Merge --> Ids["Token IDs<br/>for example 4 to 7 integers"]
  Ids --> Model["Model input"]
  Vocab["Vocabulary and merges<br/>fixed at training time"] --> Merge
```

*Real tokenizers work on bytes. They first split text with a regular expression (a text pattern), so joins never cross the edge of a word or a digit group. Then they apply the learned joins. The vocabulary is fixed when the model is trained.*

Real tokenizers add two details:

- **Byte-level BPE.** The starting alphabet is the 256 possible byte values, not characters. So any text in any language, including emoji and random data, can be encoded. In the worst case it is one token per byte.
- **Pre-tokenisation.** Before joining, a regular expression splits text into pieces: words with the space before them, runs of digits, and punctuation. Joins never cross these edges. In OpenAI tokenizers from the GPT-4 time onwards (`cl100k_base`, `o200k_base`), runs of digits are first split into groups of **at most three**. Check your model's tokenizer. The code later in this chapter prints the real split.

#### What real strings look like

These are illustrative (example) splits of text from DocuMind's documents. The exact edges depend on the tokenizer. Treat them as typical, and run the code in the implementation section to see your model's real splits.

| Text | Illustrative split | Tokens | Why it matters |
|---|---|---|---|
| `termination` | `termination` | 1 | Common English words are often one token |
| ` Termination` | ` Termination` | 1 | The space before and the capital letter give a *different* token |
| `strawberry` | `str` `aw` `berry` | 2–3 | The model never sees the three r's as separate units |
| `£48,371.50` | `£` `48` `,` `371` `.` `50` | about 6 | Digits come in groups of up to three |
| `48371.50` | `483` `71` `.` `50` | about 4 | Without the comma, the "same" number splits differently |
| `ERR-9042B` | `ERR` `-` `904` `2` `B` | about 5 | Codes break into pieces, which harms pure vector search ([Chapter 7](#rag-hybrid-rerank)) |
| `Kündigungsfrist` | `K` `ünd` `igung` `sf` `rist` | about 5 | Text that is not English uses more tokens per word |

#### Why LLMs fail at counting letters and at arithmetic

Ask "How many r's are in strawberry?" and you ask about units the model cannot see. It gets two or three token IDs. It must have *learned* which letters each one holds.

Reasoning models do better: they spell the word in their reasoning, one letter per token. But this is a workaround. It does not change what the model sees.

Sums are even harder, for three reasons:

1. **Digits are grouped in different ways.** `48,371.50` and `48371.50` split into different groups. People add by lining up columns, and tokens have no columns.
2. **Carrying goes the wrong way.** When you add, you start at the right and carry to the left. The model writes from left to right. So it must "know" the carry before it has worked it out. For short sums it has learned patterns by heart. For long sums of many numbers, errors build up.
3. **Counting needs a clear unit.** Nikhil's PDF loader turned the invoice table into one stream of text. The model had to guess where each line item started, from tokens such as `\n`, spaces and repeated product codes. Two lines with long descriptions that continued onto a second line in the PDF looked like four pieces. Two short lines joined into one.

> **Aha!** A better prompt does not fix the invoice. The fix is to stop using a next-token guesser as a calculator. Read the table as structure (rows and cells) with a layout model, then let code add the rows. Or give the model a calculator tool. The model's job is to explain the answer, not to calculate it. [Chapter 4](#rag-ingestion) covers parsing that keeps the layout. [Chapter 9](#rag-tool-calling) covers tools.

> **Try this yourself:** run the tokenizer code from the implementation section on `£48,371.50`, `48371.50` and `48 371,50` (the French way of writing it). Count the tokens and see where the digit groups fall. Then ask a chat model to add 23 random six-digit numbers, and compare with Python's `sum()`.

#### A real-life worked example: one clause, six languages

DocuMind supports six languages, and Anjali planned the first support index budget using English text. Here is the same 48-word termination clause in three of them. The counts are **illustrative**. Run `show_split` on your own documents for real ones.

| Version | Words | Tokens (illustrative) | Five such chunks |
|---|---|---|---|
| English | 48 | about 64 | about 320 |
| German | 41 | about 85 | about 425 |
| Polish | 39 | about 95 | about 475 |

Polish has fewer words but more tokens. A budget planned on English chunks is too small for a Polish tenant (customer company). The safety step then drops chunk 5. The step did the right thing. The design mistake was earlier.

> **Limits of this idea:**
>
> - A token count belongs to one tokenizer. A count from `o200k_base` is exact for models that use it, and only an estimate for others.
> - Tokens explain why letter and sum tasks are weak. They do not mean the model always fails them. "Usually right" is still not good enough for an invoice total.
> - The vocabulary is fixed at training time. You cannot teach it `ERR-9042B` as one token.

**Edge cases and exceptions:**

- **Hidden characters from PDFs.** Special spaces, soft hyphens and zero-width characters give different tokens from plain text. So a phrase copied from a PDF may not match the "same" phrase in a filter or in a cached start of a prompt. Clean Unicode and spaces when you load documents, and keep the original only for display.
- **Spaces before words, and capitals.** ` Termination` and `Termination` are different tokens. When you check model output for an exact match or a stop sequence, first make case and spaces the same.
- **A new model version can change the encoding.** Budgets measured with the old tokenizer become wrong. Measure token counts again with every model upgrade.

> **Mini-challenge:** Anjali's first loading job guessed each chunk's size as characters divided by 4. Two weeks later, the budget log shows that chunk 5 is dropped on most Polish questions and almost never on English ones. What is happening, and what is the lasting fix?

<details><summary>Answer</summary>

"Four characters per token" is a rule of thumb for English. Polish has accented letters and many word endings, so it uses more tokens per character. The estimate was too low, and five Polish chunks did not fit. The safety step was right to drop a whole chunk and record it. The lasting fix:

- count with the real tokenizer when you load documents;
- save the token count as a field on each chunk;
- plan the budget from that field.

Set chunk size in tokens, not characters, so every language gets the same room.

</details>

### 2. Token economics: every number on your bill is a token count

**In plain English:** every request is counted in tokens, and different kinds of tokens have different prices. Your design, not the price list, decides which kind you use most.

**An example from daily life:** a print shop charges per page. Pages you bring to be read are cheap. Pages it already scanned this morning are cheaper still.

Pages it writes for you cost several times more. But the print shop gives you every page it wrote. A reasoning model also charges you for pages that you never see.

#### The rules of thumb

For English text with OpenAI-style tokenizers, use these as first estimates, then measure:

- One token is about **4 characters**.
- One token is about **0.75 words**, so 1,000 words is about 1,300 tokens.
- A full contract page of 500 to 700 words is about **650 to 950 tokens**.
- Code, JSON, tables and numbers use more tokens than normal text. Languages with other alphabets, and some European languages, use many more tokens for the same meaning.

[Tokens and cost engineering](#azure-tokens-cost) covers the basics, including the hidden extra tokens for message format, tool definitions and schemas. Here we care about what tokens do to **the design of the system**.

#### Three meters, different prices

Every call has at least three token counters with different prices (check the current Azure price list):

| Meter | What it counts | Typical relative price | Architectural lever |
|---|---|---|---|
| **Input** | Instructions, chat history, chunks, tool definitions, schemas | Base price | Get fewer, better chunks |
| **Cached input** | Input that matched a saved start of an earlier prompt | A part of the input price | Put unchanging content first, exactly the same every time |
| **Output** | Everything the model writes, **including hidden reasoning** | Several times the input price | Limit the output. Choose effort on purpose. |

On GPT-5.6 and later, there can be a charge for a fourth kind, **cache writes** (`cache_write_tokens`). So caching a prompt that you use only once costs money and gives nothing.

#### What Nikhil's 40-chunk prompt cost

Here are the tokens of the 14:12 question, measured after the demo:

```mermaid
pie title One demo question, about 10,300 input tokens
  "40 retrieved chunks" : 9050
  "System instructions" : 820
  "Chat history, 3 turns" : 310
  "The question" : 22
  "Message framing overhead" : 98
```

*88% of the input was found text, and most of it was not useful. Better search is the biggest way to save money in RAG.*

The model wrote an answer of 140 tokens. The prices here are illustrative, **not real**: input £2.00 per million tokens, output £8.00 per million. At these prices, one question costs about **2.2p**.

"2.2p? That's nothing," says Sunita.

"Our first large customer expects 20,000 questions each working day," says Manoj. "Please read the last column."

| Design | Input tokens per question | Illustrative cost per question | Per day at 20,000 | Per 22-day month |
|---|---|---|---|---|
| Prototype: 40 chunks | 10,300 | £0.022 | £440 | £9,680 |
| Top 5 chunks after reranking | 3,600 | £0.0083 | £166 | £3,650 |
| Top 5 chunks, stable 1,500-token prefix cached at 10% of the input rate | 3,600, of which 1,500 cached | £0.0056 | £112 | £2,460 |

*All prices are illustrative. The pattern matters: more exact search and caching save more than cheaper models do.*

> **Watch out!** With reasoning turned on, output tokens grow faster than you expect. A model may think for 2,000 hidden tokens and then write a 150-token answer. You pay for 2,150 output tokens. That is why [Chapter 3](#rag-context-engineering) sends simple FAQs to low reasoning effort.

#### Where the money goes in the cheapest row

This splits the cached top-5 row of that table by counter, with the same illustrative prices (cached input costs 10% of normal input):

| Meter | Tokens | Illustrative rate per million | Cost per question |
|---|---|---|---|
| Uncached input | 2,100 | £2.00 | £0.0042 |
| Cached input | 1,500 | £0.20 | £0.0003 |
| Output | 140 | £8.00 | £0.0011 |
| **Total** | | | **£0.0056** |

When search gets only the needed text, the 140 output tokens are a fifth of the bill.

> **Limits of token prices:** they let you predict the cost of one request, not of a month. The bill is tokens times number of requests, and you do not control the number of requests. Cutting input tokens only helps while recall (finding the right text) stays good: five chunks are cheaper than forty only if the answer is still in the five. None of the prices on this page are real.

**Edge cases and exceptions:**

- **Tokens you did not write.** Tool definitions and JSON schemas are sent on every call. An agent with many tools can use thousands of input tokens before it reads the question. For example, somebody only wants a new password, and the request carries the descriptions of all the contract tools. Send only the tools that one type of request needs ([Where the tokens went](#rag-tool-calling/h-where-the-tokens-went)).
- **Retries are charged twice.** A request that timed out on your side may still have finished, and been charged, on the provider's side. Log request IDs and compare your usage with the bill.

> **Mini-challenge:** another company's model has input and output prices that are both 30% lower. You test it on DocuMind's golden set (checked test questions). It needs the top 10 chunks (about 6,000 input tokens) to be as accurate as the current model. The current model needs only the top 5 (3,600 tokens). Use the illustrative prices above, with no cache. Is it cheaper per question?

<details><summary>Answer</summary>

No.

- The other model costs 6,000 × £1.40 per million = £0.0084 for input.
- Add 140 × £5.60 per million = about £0.0008 for output.
- The total is about **£0.0092**.
- The current model with the top 5 costs **£0.0083**.

The "30% cheaper" model is about 10% more expensive per question. Its first token is also slower, and it has a longer middle where answers can get lost. Compare the cost per *correct* answer at the same quality, never the price per token.

</details>

#### Tokens are also latency and memory

Tokens also affect time and memory. **Time to first token (TTFT)** grows with the input length. Total time grows with the output length. GPU (graphics processor) memory grows with the number of tokens being handled. That is why providers limit tokens per minute. The next three sections explain why.

### 3. Embeddings vs logits: the two ends of the model

People who are new to LLMs often mix up two different things that are both called "the model's output". Keeping them separate prevents many design mistakes.

**In plain English:** the same kind of network can do two jobs. An embedding model turns a passage into one point on a map, so similar passages are close together. A generative (text-writing) model turns the context into a score for every possible next token. Search uses the first. Answers use the second.

**An example from daily life:** a library has a person who files books and a storyteller. The first files every book by subject, so you can find similar ones. The storyteller reads what you give them and tells you what comes next.

You would not ask the filer for a story. And at DocuMind they are not one person with two jobs. `text-embedding-3-large` and the GPT-6.x chat model are separate models, trained separately.

They have the same kind of design, but not the same learned values (weights).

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

*The same transformer (the basic network design) does two jobs. An embedding model stops at the hidden state and combines it into one vector (list of numbers). A generative model turns the last position's hidden state into a score for every possible next token.*

- **Input embeddings** are a table inside the model: each token ID has a learned vector. You never see these.
- **Hidden states** are what each position's vector becomes after the transformer blocks: the token plus everything learned from the text around it.
- **Sentence embeddings** are the vectors you store in Azure AI Search. They come from a separate **embedding model** (such as `text-embedding-3-large`). It combines hidden states into one normalised vector (all the same length). It is trained so that similar texts are close. It does not write text.
- **Logits** come from a **generative model**. The last position's hidden state is multiplied by an **unembedding matrix** (a table of numbers). This gives one raw score for each word in the vocabulary. Softmax (a formula) turns the scores into probabilities.

Two results matter for design:

1. **You cannot use a chat model's insides as search vectors**, and you cannot write text with an embedding model. They are trained for different goals. A DocuMind index uses `text-embedding-3-large` (cut to 1,024 dimensions with MRL, as [Chapter 6](#rag-embeddings-indexes) explains). The answers come from a GPT-6.x or GPT-5.6 deployment. Changing either one is a separate decision with its own tests.
2. **Logits show the model's real doubt, before the sampler hides it.** Some deployments support `logprobs` (the log of each token's probability). This tells you how sure the model was about each token it chose. A low probability on "90" in "90 days" is worth logging. Support for `logprobs` differs between models. Microsoft's documents do not agree about GPT-6.x reasoning models, so check the current docs.

> 🔗 **Deep dive:** the beginner's idea of embeddings as "a map of meaning" is in [Embeddings: a map of meaning](#azure-how-ai-thinks/h-8-embeddings-a-map-of-meaning). The difference between embedding vectors and written text is in [Two kinds of model output you should never confuse](#azure-embeddings/h-two-kinds-of-model-output-you-should-never-confuse). How embeddings work, index types and vector sizes are in [Chapter 6](#rag-embeddings-indexes).

#### A real-life worked example: a confidence flag on "90"

Say the contract analysis deployment returns `logprobs` (check your model first). The answer says "ninety (90) days", and the token `90` has a log-probability of -0.46.

1. Convert it: e to the power of -0.46 is about **0.63**. So the model gave `90` about 63% probability, the same as the temperature 1.0 row in [section 7](#rag-llm-internals/h-7-sampling-turning-probabilities-into-text).
2. Compare it with DocuMind's review limit, say 0.8 (illustrative).
3. It is below the limit. So the result goes to Rekha's legal review list, not straight into the report.

A second contract gives -0.02 for the same token, about 0.98. It passes straight through.

> **Limits of log-probability:** it tells you how sure the model was about the token it wrote, not whether the token is true. A model can be 99% sure of a clause number that it made up. A low probability can also mean that several right answers competed, such as `90` and `ninety`. Use it to decide what a person checks. Never use it as a fact check.

**Edge cases and exceptions:**

- **Mixed embedding spaces.** You cannot compare vectors from two embedding models, or two vector sizes. The similarity scores mean nothing. Label every vector with its model and size ([Re-embedding without mixing spaces](#rag-embeddings-indexes/h-re-embedding-without-mixing-spaces)).
- **Probability split between spellings.** `90`, ` 90` and `ninety` share the model's belief. For fields that you will check, use a structured output (fixed format) with a number field, so there is only one way to write the answer.

> **Mini-challenge:** over the weekend, a teammate creates new embeddings for `support-kb` with a newer model. But the query service still embeds questions with the old model. On Monday, recall on the golden set is close to random. Why, and how do you stop it happening again?

<details><summary>Answer</summary>

Each embedding model has its own space. Do not compare an old-model question with new-model documents. It is like comparing positions on two different maps.

Save the model name on the index, and make the query service read it. Switch both together, for example by changing an alias (a second name that points to an index) ([Chapter 6](#rag-embeddings-indexes)).

</details>

### 4. Self-attention: how each token looks back at the others

**In plain English:** each token in the prompt updates its own meaning. It looks back at earlier tokens and takes information from the ones that matter. "Total" takes information from "invoice", so it knows which total it is.

#### The analogy: a meeting where everyone asks one question

Think of a meeting where each person (a token) has three cards:

- a **query** card: "what am I looking for?";
- a **key** card: "what can I offer?";
- a **value** card: "if you choose me, this is what I will tell you".

Every person compares their query with everyone's keys. They decide how much attention to give each person, and leave with a mix of their values, weighted by that attention. In a generative model there is one rule: **you can only look at people who spoke before you** (this is called causal masking). That is self-attention.

In a real meeting you choose whom to listen to, and you can change your mind. The model can't: the cards come from learned matrices (tables of numbers) that are fixed at training time. Many of these meetings (called heads) run at the same time in every layer.

#### The maths, small enough to do by hand

For each token, the model multiplies the token's hidden state by three learned matrices. This gives three vectors: **Q** (query), **K** (key) and **V** (value). Attention for one token is:

1. Score every earlier token: the dot product (multiply matching numbers and add) of my query with their key.
2. Divide by the square root of the key size, `sqrt(d_k)`, so the scores do not get too big.
3. Use softmax to turn the scores into weights that add up to 1.
4. The output is the sum of the value vectors, each multiplied by its weight.

Take three tokens from an invoice, `the invoice total`, with `d_k = 2`. Pretend the matrices have already produced these vectors:

| Token | Key K | Value V |
|---|---|---|
| the | [0, 1] | [1, 0] |
| invoice | [2, 0] | [0, 10] |
| total | [1, 1] | [5, 5] |

Work out attention for the last token, `total`, whose query is **q = [2, 1]**. It may look at all three tokens, including itself.

| Step | the | invoice | total |
|---|---|---|---|
| Dot product q · K | 2×0 + 1×1 = **1** | 2×2 + 1×0 = **4** | 2×1 + 1×1 = **3** |
| Divide by sqrt(2) ≈ 1.414 | 0.707 | 2.828 | 2.121 |
| exp() | 2.03 | 16.92 | 8.34 |
| Softmax weight (divide by 27.29) | **0.074** | **0.620** | **0.306** |

The output for `total` is the weighted sum of the values:

- first number: 0.074 × 1 + 0.620 × 0 + 0.306 × 5 = **1.60**
- second number: 0.074 × 0 + 0.620 × 10 + 0.306 × 5 = **7.73**

So `total` becomes **[1.60, 7.73]**: mostly information from "invoice", with some of its own and very little from "the". In a real model, this is how "total" learns *which* total it is: the invoice total, not the total of one line item.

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

*One attention head for one token. Real models run many heads per layer and many layers, each with its own learned Q, K and V matrices.*

A real model has many heads per layer (one may link "clause 14.4" to the heading "Termination") and many layers. For a prompt of *n* tokens, the scores form a grid of *n* × *n* (half is hidden by the mask).

If the prompt is twice as long, the grid has four times as many cells. This is the main reason why long prompts are expensive.

> **Interview tip:** you may be asked "why is attention quadratic?" (it grows with the square). Say that every token scores every earlier token, so the score grid is n by n. Then add: optimised code makes it much faster in practice, but the first reading of the prompt still grows faster than the prompt length. KV cache memory grows in a straight line with length.

#### A real-life worked example: what trimming the prompt does to the grid

Count the score grid for one head in one layer:

| Design | Prompt tokens | Grid cells (n × n) | About half, after the causal mask |
|---|---|---|---|
| Prototype: 40 chunks | 10,300 | about 106 million | about 53 million |
| Top 5 after reranking | 3,600 | about 13 million | about 6.5 million |

Making the prompt 65% shorter cuts the attention calculation by about 88%. Optimised code never stores the whole grid, but the work still grows this way.

> **Limits of attention:** it lets every token see every earlier token. It does not promise that the model looks at the right one. Attention spread thinly over thousands of similar tokens may be one reason for lost in the middle. The squared growth also matters mostly for long prompts. For short ones, other parts of each layer cost more.

**Edge cases and exceptions:**

- **Almost identical texts share attention.** Five versions of the same clause compete, and the model may mix them into an answer that no version says. Keep only the version that is in force before building the prompt ([Versions and effective dates](#rag-chunking/h-versions-and-effective-dates-the-policy-that-changed-in-june)).
- **The causal mask has a side effect.** If the question comes last, the model reads the context without knowing the question. Only the answer tokens see both. For very long prompts, some teams also put the question before the context. Measure before you do this.

> **Mini-challenge:** for comparison questions, Divya asks for the top 10 chunks instead of the top 5. The prompt grows from about 3,600 to about 6,000 tokens. That is two-thirds more tokens. About how many times bigger is the attention grid?

<details><summary>Answer</summary>

(6,000 ÷ 3,600) squared is about **2.8 times**. Tokens grew 1.67 times, but attention work grew 2.8 times. "Just add more chunks" soon gets expensive, and it makes the middle longer.

</details>

### 5. Context windows, the KV cache and why long prompts are slow

**In plain English:** the context window is the most text one request can handle. It counts what you send, what the model thinks and what it writes. The model reads your whole prompt in one go before its first word. It makes notes as it reads (the KV cache). Then it writes one token at a time and checks those notes.

**An example from daily life:** a restaurant kitchen.

- Preparation (prefill) is cutting everything before service starts. No plate goes out until it is done. A bigger order needs longer preparation.
- Plating (decode) is one dish at a time from the prepared trays.
- The trays on the counter are the KV cache. Counter space is limited, so one very big order leaves less room for others.

But a kitchen can use cut onions in any dish. Prompt caching only reuses the *start* of a prompt. From the first difference onwards, nothing is reused.

#### The context window is a budget, not a container

A model's **context window** is the largest number of tokens it can handle in one request: input, output and hidden reasoning together. On GPT-6.x the total is about 1,050,000 tokens, with at most 922,000 input and 128,000 output. You cannot use both maximum values at once.

"A million tokens! Then we can send everything," says Divya.

"You can send it," you say. "But the answer and the hidden thinking need room in the same window." Teams often forget three things about it:

1. **It is shared.** A 900,000-token prompt leaves little room for output and reasoning.
2. **It is a strict check.** Too much input fails with a 400 error. If the output budget runs out, the Responses API can return HTTP 200 (success) with `status: "incomplete"`. Your code must check.
3. **Your own code may cut first.** This happened to clause 14.4: Nikhil's budget step cut from the end and recorded nothing. The model did nothing wrong.

#### Prefill and decode: two very different phases

Writing an answer has two phases:

- **Prefill.** The model processes the whole prompt at once, many parts in parallel. For every prompt token, at every layer, it calculates keys and values and stores them. This needs a lot of computing and grows with prompt length. It is most of your **time to first token**.
- **Decode.** The model writes one token at a time. Each new token calculates its own Q, K and V and looks at **all the stored keys and values**. It then produces logits, picks a token, and adds its own K and V to the store. This phase depends on memory speed, because each step reads the whole cache.

That store is the **KV cache**. Without it, every new output token would calculate the keys and values for the whole prompt again.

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

*Prefill is one big block of work that grows with your prompt. Decode is a steady flow, and its speed depends on how much cache it must read at each step.*

#### How big is the KV cache?

Azure does not publish the insides of its hosted models. So take an **imagined open model with 70 billion parameters** (learned values). It has 80 layers and 8 key-value heads (using grouped-query attention, which shares heads). It has 128 numbers per head and 2 bytes per number.

Memory per token is:

- 2 (one K, one V) × 80 layers × 8 heads × 128 dimensions × 2 bytes = **327,680 bytes, about 320 KB**.

| Prompt length | KV cache for one request (hypothetical model) |
|---|---|
| 10,000 tokens | about 3.3 GB |
| 100,000 tokens | about 33 GB |
| 900,000 tokens | about 295 GB |

That is for **one** request, on GPUs that also hold the model itself. Providers use smaller number formats, move data between memory types and use many GPUs to make million-token windows possible. But look at the last row again. In this imagined model, that one request fills as much memory as 225 requests of 4,000 tokens each.

So answers are slower, there are limits on tokens per minute, and you pay per token.

#### Prompt caching is a KV cache you keep between requests

If two requests start with the same tokens, the keys and values for that start are the same. **Prompt caching** keeps them for a while and uses them again, so that part of prefill is skipped. On Azure OpenAI:

- The prompt must be at least **1,024 tokens**, with the first 1,024 identical. Cache hits (reused tokens) show as `usage.input_tokens_details.cached_tokens` (Responses) or `usage.prompt_tokens_details.cached_tokens` (Chat Completions).
- Up to GPT-5.5, hits above 1,024 tokens come in steps of 128 tokens. Supported models keep them `in_memory` or for a longer `24h`.
- From GPT-5.6, you can mark **explicit breakpoints** (where the cached part ends) and choose a TTL of `30m` or `12h` (Responses and Decisions APIs). `cache_write_tokens` reports writes, which can be charged.

The design rule: **unchanging content first, changing content last.** One changed character near the top makes everything after it unusable. [Chapter 3](#rag-context-engineering) builds the prompt layout around this.

#### A real-life worked example: how clause 14.4 vanished, and how the guard saves it

Here is the 14:20 request, with an illustrative limit of 8,000 tokens in the safety step:

1. The context is about 10,300 tokens. Nikhil's step cuts the joined context text from its end, before adding the question.
2. It removes 2,300 tokens. Each chunk is about 226 tokens (9,050 ÷ 40), so that is about the last ten chunks, including the end of the termination section.
3. The model summarises what it got. The answer reads well and looks complete, but clause 14.4 is missing. Nothing is logged.

The new `fit_chunks` step gets the same 8,000 tokens. It keeps whole chunks, best reranker score first, and logs about ten dropped IDs. One of them belongs to the MSA that the user named. So the answer says that it could not fit the whole agreement.

"I can work with that," says Rekha. "If you tell me that a page is missing, I go and read it. If you don't, I never look."

> **Limits of a big window:**
>
> - A bigger window raises the top limit, not the quality. The window limits what the API accepts, not what the model uses well (section 6).
> - The KV cache sizes above are for an imagined open model. Azure does not publish this, so measure TTFT instead of calculating it.
> - Prompt caching only helps when the first 1,024 tokens or more are identical and are reused before the cache expires.

**Edge cases and exceptions:**

- **Reasoning uses the output budget.** At high effort, a `max_output_tokens` of 1,200 can be used up by hidden reasoning. You get `status: "incomplete"` and no text. Set the output space according to the effort level, and log `reasoning_tokens` to tune it.
- **Chat history grows every turn.** Turn 20 sends turns 1 to 19 again, so cost and TTFT rise through the chat. Keep only recent turns or summarise the history ([Short-term memory: window, summary and budget](#rag-memory-security/h-short-term-memory-window-summary-and-budget)).
- **Data formatting can break caching.** A JSON library might change the order of keys. A tool list might be built from a collection with no fixed order. Both change the start of the prompt on every call. Always write data in the same order.

> **Mini-challenge:** two requests are sent one after the other on a GPT-5.5 deployment. What will `cached_tokens` be for the second one? (a) The prompts have exactly the same first 1,000 tokens, then differ. (b) They have exactly the same first 1,300 tokens, then differ.

<details><summary>Answer</summary>

(a) **0.** The minimum is 1,024 identical tokens at the start, and 1,000 is too few. (b) About **1,280**: the first 1,024 tokens, plus two full steps of 128 tokens (1,152 and 1,280). The part step up to 1,300 does not count.

On GPT-5.6 and later, explicit breakpoints let you choose where the cached part ends.

</details>

### 6. Lost in the middle: long context is not evenly read

**In plain English:** models do not read long prompts evenly. They use what is at the start and end of the context more reliably than what is in the middle. So *where* you put a fact affects whether the model uses it.

**An example from daily life:** a juror (a member of a court jury) is at a three-day trial. The juror remembers the first and last speeches well. But they remember little of the witness on Tuesday afternoon.

The juror forgets over time. The model doesn't: it has every token in front of it at once, with nothing lost. The problem is how its attention gets spread, and experts still argue about the cause.

#### The research

In 2023, seven researchers published **"Lost in the Middle: How Language Models Use Long Contexts"** (arXiv **2307.03172**, later in TACL 2024). They were Nelson F. Liu, Kevin Lin, John Hewitt, Ashwin Paranjape, Michele Bevilacqua, Fabio Petroni and Percy Liang.

They gave models a question and a set of documents. Exactly one document had the answer. They moved that document to every position in the context.

The result was a **U-shaped curve**. Accuracy was highest with the answer at the **start**, next at the **end**, and lowest in the **middle**. In some cases, a buried answer did worse than giving no documents at all. Models with longer windows had the same problem.

Here is the shape as points: position goes across and accuracy goes up. The values only **show the shape**. They are not the paper's numbers.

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

*Read the five points from left to right: high at the start, lower in the middle, partly higher again at the end. Exact numbers depend on the model, the task and the context length. Run the test on your own data.*

Why does it happen? It is something observed in trained models, and the causes are still discussed. One cause may be the training data. Another may be how position works over long distances. Another may be attention that prefers the first and latest tokens. For engineers, the effect matters more than the cause.

#### What it means for DocuMind

The 14:12 failure is a clear example: the answer chunk was at position 19 of 40. Three design rules follow:

1. **Send less.** The best way to avoid losing something in the middle is to have no middle. Get 50 candidates, rerank them, and send the **top 5** ([Chapter 7](#rag-hybrid-rerank)).
2. **Choose the order.** If you must send many chunks, put the best at the start and end, and weaker ones in the middle. The beginner version is in [Ordering: beat "lost in the middle"](#azure-rag-patterns/h-16-ordering-beat-lost-in-the-middle).
3. **Put the question last**, after the context. In long prompts, repeat the key instruction near the end.

#### A real-life worked example: the MSA question, reordered

After reranking, the 14:12 question returns five chunks, best first (illustrative scores):

| Rank | Chunk | Score |
|---|---|---|
| 1 | Termination for convenience: ninety days' notice | 0.94 |
| 2 | Termination for cause | 0.81 |
| 3 | Notices: how and where to serve them | 0.77 |
| 4 | Definitions | 0.62 |
| 5 | Termination for insolvency | 0.58 |

`edge_order` places them as 1, 3, 5, 4, 2. The answer chunk is now **first** of five, not 19th of 40. The weakest are in the middle, where a miss matters least.

> **Limits of ordering:**
>
> - The U-curve is a tendency, measured on certain models and tasks in 2023. Newer models show it less, to different degrees. So measure it; do not treat it as fixed.
> - Putting chunks at the edges trusts the reranker. If the reranker is wrong, its mistake sits at the edge, where the model trusts it.
> - Order does not help questions that need many facts from all over the context.

**Edge cases and exceptions:**

- **Questions that collect many items**, such as "list every termination right across these 12 contracts", have no single answer chunk. Every chunk matters. Read each document separately and combine the results in code (map-reduce), instead of one huge prompt.
- **Two versions of one clause** at positions 1 and 5 give the model two "right" answers. Filter by effective date (the date it applies from) before you order.

> **Mini-challenge:** for a comparison question, the reranker returns 8 chunks. After `edge_order`, where do the 7th and 8th best chunks go?

<details><summary>Answer</summary>

The output is 1, 3, 5, 7, 8, 6, 4, 2. The 7th best goes to position 4 and the 8th best to position 5. That is the very middle, exactly where you want the weakest evidence. The best and second best are at the two edges.

</details>

#### Needle in a haystack vs RULER

Sellers may say "near-perfect recall at 1M tokens". They usually mean a **needle-in-a-haystack (NIAH)** test. (This means finding one small thing in a very large amount of text.) Greg Kamradt published this test on GitHub in November 2023.

It hides one unusual sentence (the "needle") at different depths in a long filler text, and asks the model to find it. It gives a clear colour chart of depth against context length.

NIAH is the easiest possible long-context task: one clear fact that is not related to the text around it. Real contracts are the opposite: many similar clauses, answers that join several facts, and wrong answers that look right.

**RULER** ("RULER: What's the Real Context Size of Your Long-Context Language Models?") is by Cheng-Ping Hsieh and colleagues at NVIDIA (arXiv **2404.06654**). It adds harder made-up tasks. These include several needles and keys, and following values through several steps. They also include collecting items, and questions with misleading text added.

Many models that advertise long windows lost much accuracy well before that length, even when they passed NIAH. See the paper for exact results.

| | Needle in a haystack | RULER | Your own evaluation |
|---|---|---|---|
| Tests | One clear sentence | Several needles, tracing, collecting, questions with misleading text | Your questions on your documents |
| Good for | A quick check that the window works | Comparing the useful context length | Deciding between RAG and long context ([Chapter 2](#rag-vs-long-context)) |
| Misleading when | You read it as "the model reads 1M tokens" | You use it instead of tests for your own task | The golden set is small or easy |

> **Watch out!** "The model has a 1M-token window" says what the API accepts, not how well the model uses it. Treat the **effective** (really useful) context length for *your* task as unknown until you measure it. Expect it to be much shorter than the advertised one for questions that need several facts.

### 7. Sampling: turning probabilities into text

**In plain English:** the model never just picks a word. It gives a probability for every possible token, and a separate step, the sampler, picks one. Settings such as temperature decide how risky that pick is.

#### The analogy: a weighted raffle

After its calculation, the model holds a raffle (a lucky draw). Every possible next token has some tickets. "90" might hold 62% of them, "30" 21%, "ninety" 9%, and many rare ones share the rest. The **sampler** draws one winner. The settings change how many tickets each token has before the draw.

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

*The sampler runs once for every output token. Penalties and temperature change the scores, top-p removes the unlikely ones, and then a random draw picks the token.*

But a raffle happens once. The model draws for every token, and each draw changes the next one. If one early pick is odd, "thirty" instead of "ninety", the rest of the sentence follows it smoothly.

#### Temperature

Temperature divides every logit (raw score) before softmax.

- **Temperature 1.0** keeps the probabilities as trained.
- **Below 1** makes them sharper: the favourite gets more tickets. Close to 0, the sampler almost always takes the top token (this is called greedy decoding).
- **Above 1** makes them flatter: unlikely tokens get more tickets, so output varies more and has more errors.

An example with three possible tokens after "terminate on" and their logits: `90` = 2.0, `30` = 1.0, `ninety` = 0.5.

| Temperature | P(`90`) | P(`30`) | P(`ninety`) |
|---|---|---|---|
| 1.0 | 0.63 | 0.23 | 0.14 |
| 0.5 | 0.84 | 0.11 | 0.04 |
| 0.2 | 0.99 | 0.01 | about 0.0006 |

At 1.0, about one run in three picks something other than `90`. That is the 14:15 failure: the right answer was the favourite, but the draw was very open.

On Friday, Pankaj puts a printout on your desk. "My agents asked one question three times," he says. "Why can't they get one answer three times?" The reason is in the same table. The chance that all three answers say `90` is:

- 0.63 × 0.63 × 0.63, about **0.25**.

So three times out of four, at least one run is different, and one difference is enough to lose an agent's trust. At temperature 0.2 it is 0.99 × 0.99 × 0.99, about 0.97.

#### Top-p (nucleus sampling)

Top-p keeps only the most likely tokens whose probabilities add up to *p*, and shares the tickets among them. Take top-p 0.9 and the temperature 1.0 row above. `90` (0.63) plus `30` (0.23) is 0.86.

That is under 0.9, so `ninety` also stays. With top-p 0.8, only `90` and `30` stay. Top-p removes the long list of strange tokens but keeps the order of the favourites.

The usual advice is to change temperature **or** top-p, not both.

#### Frequency and presence penalties

Both reduce repetition. They lower the scores of tokens that are already in the output:

- **Presence penalty** takes a fixed amount from any token that has appeared at least once. It pushes the model towards new topics.
- **Frequency penalty** takes an amount based on how many times the token has appeared. It stops the same word being used again and again.

For reading out facts and for RAG answers, keep both at 0. A penalty for repeating can stop the model from repeating the exact clause number or product code that it should quote. For example, a good answer needs "14.2" three times, and the penalty makes the third one less likely.

> **Limits of temperature:** low temperature makes answers vary less. It does not fix a wrong favourite. If search missed the clause, temperature 0 gives the same wrong answer every time. Some models do not accept temperature. Then your tools are effort, structured outputs and the prompt itself.

**Edge cases and exceptions:**

- **Long answers vary more.** A small chance of a different pick at each token adds up over 500 tokens. So long free text varies much more than short extracted values. Put the key value in a structured output field and compare that.
- **Temperature and top-p together** cut twice, and the results are hard to understand. Change one and leave the other at its default.

#### Seeds and the limits of determinism

Some APIs accept a `seed`. Repeated requests with the same settings then use the same random numbers. They also return a fingerprint (ID) of the server setup, so you can see when it changed. This is **best effort**, not a promise:

- **Computer maths with decimals depends on order.** Handling your request together with others changes the order of the additions. This can change which of two almost equal tokens wins. After one different token, everything after it can differ.
- **The servers change.** Routing inside the model, model updates, new hardware and software upgrades change outputs, even with the same seed.
- **Reasoning models** may not accept `temperature` or `top_p` at all. Microsoft's reasoning page lists them as not supported for reasoning models other than GPT-6 Astra. But the GPT-6 table marks them as supported for all GPT-6.x models. Check the current docs for your exact model, and write code that handles both cases.

So **temperature 0 does not promise identical output**. Plan for differences: low temperature, structured outputs, and **tests that run each question several times** and measure how often the answers agree.

> **Mini-challenge:** DocuMind's contract analysis reads the notice period from each contract. On a golden set of 200 contracts, it gets 188 right at temperature 0.2 with one run. When each contract is run five times, 9 contracts give two different answers. What does this tell you, and what would you do?
>
> <details><summary>Answer</summary>
>
> The 94% accuracy from one run hides unstable results: 9 contracts are close to a turning point. Look at those first. Usually the contract wording is unclear, a clause is split across chunks, or it points elsewhere ("as set out in Schedule 3"). Fix search and chunking. Only release when answers agree across runs. For important values, send disagreements to Rekha's legal review list.
> </details>

### 8. Reasoning models vs chat models

**In plain English:** a reasoning model works on rough paper before it answers. You cannot read the rough paper, but you pay for every line, and you wait while it is written.

**An example from daily life:** asking a receptionist or a senior lawyer. "Where's the lift?" gets a quick answer from the receptionist. Ask the lawyer, and they open a file, think about three meanings of "lift" and charge you for an hour.

Choosing the reasoning effort is choosing who answers. But you can tell a lawyer to be brief, and they will. Effort is only a hint, not a limit. The amount of thinking changes from question to question. So `max_output_tokens` is your only hard limit on the bill.

#### What changes

A **reasoning model** writes hidden **reasoning tokens** to plan and check before the answer you see. You may get a summary, but never the raw reasoning. You still pay: reasoning tokens are charged as output and count toward `max_output_tokens` (Responses) or `max_completion_tokens` (Chat Completions). `max_tokens` does not work.

On Azure in December 2026, GPT-5.x and GPT-6.x are reasoning models, and you can set their effort higher or lower. The o-series retired on 2026-11-19. The suggested replacements are `gpt-5.6-sol` or `gpt-5.6-terra`.

#### `reasoning_effort`: the dial

| Value | Where it's accepted (model-dependent, check the docs) | Use it for |
|---|---|---|
| `none` | `gpt-5.1` (its default) and others. **Refused** by `gpt-6-astra`, `gpt-6.1-sol`, `gpt-6.2-astra` and `gpt-6.2-sol`. | Fast, chat-like answers; simple FAQ and formatting |
| `minimal` | Original GPT-5 models only. Does not work on `gpt-5.1` or later. | Old deployments |
| `low` | Most reasoning models | RAG answers based on good context |
| `medium` | Most reasoning models | Questions with several steps, comparing documents |
| `high` | Most reasoning models | Contract analysis with references between clauses, hard extraction |
| `xhigh` | GPT-6, GPT-5.6, GPT-5.5, GPT-5.4 and `gpt-5.1-codex-max` | Hard analysis where waiting does not matter |
| `max` | GPT-6 and GPT-5.6, **Responses API only** | Batch analysis done offline; rare and expensive |

The newest models also have other settings. `verbosity` sets the length of the answer (`low`, `medium`, `high`). `reasoning.mode` is `standard` or `pro`, on GPT-6 and GPT-5.6 through Responses. `reasoning.context` is `auto`, `current_turn` or `all_turns`. `all_turns` is the default on GPT-5.6 and GPT-6.

#### Tools on Chat Completions

This trap breaks working code when you upgrade the model:

- `gpt-6-sol`, `gpt-6-luna` and `gpt-6.1-terra` accept `tools` on Chat Completions **only** with `reasoning_effort: none`. `gpt-5.6-*` accepts them also when you don't send `reasoning_effort`.
- `gpt-6-astra`, `gpt-6.1-sol` and `gpt-6.2-*` **fail every time `tools` is sent** on Chat Completions.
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

*A reasoning request can use all its output budget before it writes even one word you can see. It still returns HTTP 200. So check `status` and the output, not only the HTTP code.*

> **War story:** in month 2, DocuMind's support bot answers "How do I reset my password?" with a reasoning model at `high` effort. Each answer takes about 11 seconds and is charged for about 1,800 output tokens, of which 1,700 are hidden reasoning. [Chapter 3](#rag-context-engineering) tells the story and the routing fix (send each question to suitable settings). How to prompt reasoning and chat models differently is in [Prompting reasoning models vs chat models](#azure-prompt-engineering/h-part-3-prompting-reasoning-models-vs-chat-models).

#### A real-life worked example: the password reset, priced

Now price the month 2 story above at this chapter's illustrative output price of £8.00 per million tokens:

| Setting | Output tokens | Illustrative output cost per answer | Per 1,000 FAQ answers | Time to answer |
|---|---|---|---|---|
| `high` effort | about 1,800 (1,700 hidden) | £0.0144 | £14.40 | about 11 seconds |
| `none` effort, same answer text | about 100 to 150 | about £0.001 | about £1 | a second or two (illustrative) |

The answer is the same, but the output costs about fifteen times more. [Chapter 3](#rag-context-engineering) sends easy questions to a lower effort.

> **Limits of effort:** more effort helps problems with several steps. It does not add knowledge. If the evidence is not in the context, high effort uses more tokens to reach the same "not specified", or a longer guess. Allowed effort values differ between models and APIs. A value that works on one deployment can give a 400 error on another.

**Edge cases and exceptions:**

- **An empty answer with HTTP 200.** High effort with a small `max_output_tokens` can use the whole budget on thinking. Check `status`, and set the limit for each effort level using the logged `reasoning_tokens`.
- **Defaults change with the model.** If you move a deployment to a model with a different default effort, cost and delay change in one night. Set the effort on every call.

> **Mini-challenge:** Divya's contract risk review runs at `high` effort with `max_output_tokens` of 1,200. About 7% of responses come back with `status: "incomplete"` and no text. Name two fixes, and one thing the screen must never do.

<details><summary>Answer</summary>

Fixes:

- Raise `max_output_tokens` so reasoning and answer both fit (set it from the logged `reasoning_tokens` at p99, the level that 99 of 100 requests stay under).
- Or lower the effort.
- Or split the review into smaller questions, one per clause.

The screen must never show an incomplete response as a finished review. An empty or half-written risk report that looks complete is worse than an error.

</details>

### 9. Streaming with server-sent events

**In plain English:** streaming sends the answer piece by piece while the model writes it. People can start reading after a second and do not wait for the end. It only works if nothing in between holds the pieces back.

**An example from daily life:** waiters pass soup from the kitchen, one bowl at a time, from hand to hand. If one waiter waits to fill a big pot before moving on, the guest gets everything at once, at the end, and it is cold.

Waiters get tired, and an open connection doesn't. But load balancers and proxies close a connection that is quiet for too long. That is why we send heartbeats.

#### What SSE is

Without streaming, the API returns one JSON document when the answer is complete. With streaming, it returns a `text/event-stream` response that stays open while the model writes. Each event is a few lines of text followed by an empty line:

```plaintext
event: response.output_text.delta
data: {"type":"response.output_text.delta","delta":"Either party may"}

event: response.output_text.delta
data: {"type":"response.output_text.delta","delta":" terminate"}

event: response.completed
data: {"type":"response.completed","response":{"status":"completed","usage":{...}}}
```

This shows the shape only. The Responses API streams typed events, such as text pieces (deltas) and a final "completed" event. Chat Completions streams `data:` chunks and ends with `data: [DONE]`. Check the current docs for the full list of events. Two details matter for production:

- **Errors can arrive inside a 200.** A stream can start with HTTP 200 and later send an `error` event. For example, half a sentence about a notice period is already on the screen, and then the error comes. Your client must handle errors in the middle of the stream, not only when it connects.
- **Usage arrives at the end.** Token counts come with the last event. If the client disconnects early, log what you can and check against the billing numbers.

The beginner guide is in [Part 5: Streaming, so users see words immediately](#azure-api-calls/h-part-5-streaming-so-users-see-words-immediately).

#### Why the demo froze: buffering between the model and the browser

"But I turned streaming on," says Nikhil.

"You did, and it worked," says Manoj. "Follow event 1 in the picture. It leaves the model after 1.2 seconds. Then see where it stops." SSE only works if **every step on the path** (hop) passes the data on as soon as it arrives.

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

*The model was streaming after 1.2 seconds. The browser saw nothing for 62. The proxy did exactly what its default settings told it to do.*

The usual causes, starting at the browser:

| Hop | What holds data back | Fix (check the docs for your component) |
|---|---|---|
| CDN or edge (servers near the user) | Caching or buffering on changing pages; idle timeouts | Do not cache the streaming path; check timeouts |
| Reverse proxy (for example nginx) | Buffers responses by default | Turn buffering off for this route, or send a header such as `X-Accel-Buffering: no` where it is supported |
| Compression middleware (code that shrinks responses) | Gzip waits until it has a full block | Do not compress `text/event-stream` |
| API gateway (for example API Management) | Rules that read or change the response body force buffering | Do not use body-reading rules on streaming routes; check the gateway's buffering setting |
| Your API framework | Holds output, or writes without flushing (sending now) | Flush after each event; turn off response buffering for this endpoint |
| Load balancer | Closes long connections that are quiet | Send a heartbeat comment line every 10–15 seconds; raise the timeout |

> **Watch out!** Some gateway features need the whole response. Token counting rules, content filters that check the full output, and response caching all affect streaming. For example, with the `llm-token-limit` rule in Azure API Management, streaming responses always use estimated token counts. Before a demo, test your streaming path from start to end, through every hop, with a slow, long answer.

#### A real-life worked example: finding the hop that buffers

After the demo, Manoj measures time to first token at three points for the same slow, long answer:

| Measured at | Before the fix | After the fix (illustrative) |
|---|---|---|
| DocuMind API, first delta from Azure OpenAI | 1.2 s | 1.2 s |
| Leaving the reverse proxy | 62 s | 1.2 s |
| Browser, first word painted | 62 s | 1.3 s |

The delay appears at exactly one hop, so that is where the fix goes.

> **Limits of streaming:** it makes the wait *feel* shorter. It does not change total time or cost: a 60-second answer still takes 60 seconds. It also clashes with checks that need the whole answer. You cannot check JSON, check every citation or remove personal data in text that the user has already seen. You have two choices. Check sentence by sentence as you pass it on. Or hold the stream until checks pass, and accept a later first word.

**Edge cases and exceptions:**

- **An error after some words.** A content filter or error event can arrive when half the answer is on the screen. The screen must show that the answer is not complete. It must not look finished.
- **The user leaves.** If the browser disconnects and your API does not cancel the call to the model, the model keeps writing and you keep paying. Pass the cancel signal on, as the C# relay (pass-through code) does with its token.

> **Mini-challenge:** for audit (record keeping), someone adds an API Management rule on the streaming route that logs the full response body. What will users see? Suggest a better way to meet the audit need.

<details><summary>Answer</summary>

The long loading wait comes back. A rule that reads the whole body makes the gateway hold the stream until it ends. Instead, in the DocuMind API, log usage from the final "completed" event and some facts about the response (status, sizes, chunk IDs).

</details>

### 10. The current model landscape, as of December 2026

"So which model is the best one?" asks Sunita.

"In December 2026? I can show you a table," says Vikram. "Next month, please ask again." So check the models page on Microsoft Learn before you choose.

**In plain English:** model names, limits and supported settings change every few months. Treat any table of models as a picture of one date. Keep your model choice in settings that you test, not fixed in code.

**An example from daily life:** a train timetable is right on the day it is printed. Later, some trains are removed. Check the live departure screen, not last year's paper.

But a replacement train still goes to the same station. A new model can answer the same prompt differently under the same deployment name.

| Family | Examples | Context window | Notes |
|---|---|---|---|
| GPT-6.2 | `gpt-6.2-astra`, `gpt-6.2-sol` (released 2026-11-17) | 1,050,000 total; 922,000 input; 128,000 output | Reasoning. Responses and Chat Completions. Function tools on **Responses only**. |
| GPT-6.1 | `gpt-6.1-sol`, `gpt-6.1-terra` | Same as GPT-6.2 | `gpt-6.1-sol` refuses `tools` on Chat Completions |
| GPT-6 | `gpt-6-astra`, `gpt-6-sol`, `gpt-6-luna` | Same | `gpt-6-luna` also supports the Decisions API. Some quota (usage limit) levels must ask for GPT-6 quota. |
| GPT-5.6 | `gpt-5.6-sol`, `gpt-5.6-terra`, `gpt-5.6-luna` (2026-07-09) | 1,050,000 | Replaces the retired o-series. `reasoning.mode` on Responses. Explicit cache breakpoints. |
| GPT-5.5 / GPT-5.4 | `gpt-5.5`, `gpt-5.4`, `gpt-5.4-mini`, `gpt-5.4-nano` | 1,050,000 (mini and nano: 400,000) | Still current; useful cheaper levels |
| `gpt-chat-latest` | Preview | 128,000 or 400,000 by version | Fixed reasoning level. Not recommended for production. |
| GPT-4.1, GPT-4o | — | — | **Deprecated or legacy** (old); retirements in 2027 |
| o-series | o1, o3, o4-mini and others | — | **Retired 2026-11-19** |

Two rules follow:

- **Keep deployment names in settings** (general names like `chat-primary` and `chat-fast`), and log the model family and version.
- **Treat a model upgrade as a release.** Tool support, settings and default effort change between versions, so run your test set first.

**A real example: moving `chat-primary` to a newer model.** When GPT-6.2 arrives, Vikram approves moving `chat-primary` from `gpt-5.6-sol` to `gpt-6.2-sol`. The change is one setting. The test run before release finds two breaks, both listed in this chapter's tables:

1. An old ticket sorting path still sends `tools` on Chat Completions, where `gpt-6.2-*` always fails. Fix: move it to the Responses API.
2. The FAQ route asks for `reasoning_effort: none`, which `gpt-6.2-sol` refuses. Fix: use `low`, and measure the route's cost and delay again.

> **Limits of this table:** it is for December 2026. Names, window sizes and retirement dates change. General deployment names protect your *code* from a new model name. Only a test run protects your *results* from a new model.

**Edge cases and exceptions:**

- **Regions.** A model that is GA (fully released) in one region may be missing, or have a low quota, in another. Check your regions before you design around a model.
- **Previews on customer paths.** `gpt-chat-latest` and other previews can change without notice. Do not use them on production routes.

> **Mini-challenge:** `chat-fast` will move from `gpt-5.4-mini` to `gpt-6.2-astra`. Which of these break? (a) FAQ calls with `reasoning_effort: none`; (b) ticket sorting on Chat Completions with a `tools` list; (c) a 300,000-token prompt.

<details><summary>Answer</summary>

(a) breaks: `gpt-6.2-astra` refuses effort `none`. (b) breaks: `gpt-6.2-*` fails every time `tools` is sent on Chat Completions. (c) does not break: it even repairs something. The mini model's window is 400,000 tokens, but only 272,000 of them may be input, so 300,000 was too much before. GPT-6.2 accepts it. Cost and delay will also change, so measure again even the things that do not break.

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

*Effort and model size control the same trade-off: quality against delay and cost. Most requests belong on the left.*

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

*Six mechanics (ways the model works). Every production failure in week 1 came from one of them.*

## Boundaries, trade-offs and anti-patterns

This section says when these ideas matter, and what goes wrong at the limits.

> [!WARNING]
> Never cut text silently to make it fit. The answer may then miss the very part you needed.

### When to use it

"Do I need all this for one small feature?" asks Nikhil.

"Does it call a model?" you ask. "Then yes." In practice, it means six habits:

- **Plan in token counts**: budgets, limits, delay and cost, measured with the model's own tokenizer.
- **The model for language, code for maths**: the model reads, extracts and explains. Code adds, counts and compares dates. For example, the model finds the 23 lines on invoice 4471, and code adds them up.
- **Low temperature (0 to 0.3) for answers based on sources, and for extraction**, where supported. Use higher values only for drafting.
- **Choose reasoning effort per feature**: `none` or `low` for FAQs, `medium` or `high` for analysis with several steps, `xhigh` and `max` offline.
- **Prompt caching for any unchanging start of 1,024+ tokens** that is reused before the cache expires.
- **Streaming for any answer a person waits for**, tested through every hop.

### When NOT to use it

"The window holds a million tokens, and we send 3,600," says Sunita. "Isn't that a waste?"

"We pay for what we send, not for what fits," says Vikram. More things that look clever and aren't:

- **Do not fill the context just because the window is big.** A 1M-token window is a top limit, not a goal ([Chapter 2](#rag-vs-long-context)).
- **Do not ask the model to do sums with a prompt.** For invoices, totals and dates, a check in code is cheaper and correct.
- **Do not treat temperature 0 as a promise of the same output**, and do not compare outputs byte by byte.
- **Do not use high reasoning effort by default.** It multiplies cost and delay.
- **Do not read NIAH results as proof** that the model can reason over long text.
- **Do not stream to a program** that needs the whole JSON. For example, a payment system can do nothing with half an invoice. Use structured output.

### Hard boundaries and failure modes

Read the third column first: how do you notice it? In the second row, the honest answer is "you don't". That row took clause 14.4 away.

| Boundary | What fails | How you notice | Mitigation |
|---|---|---|---|
| Context window (about 1.05M total on GPT-6.x; 922,000 input; 128,000 output) | 400 error, or HTTP 200 with `status: incomplete` | Status checks; `incomplete_details` | Count tokens before sending. Leave space for output and reasoning. |
| Your own cutting of text | Content disappears with no sign | Nothing, unless you log it | Never cut without saying so. Stop with a clear error, or drop whole documents by priority. |
| Output limit reached during reasoning | Empty or partial answer | `status: incomplete` with no text | Raise `max_output_tokens`, lower the effort, or make the task smaller |
| Lost in the middle | The answer is there but not used | Golden set accuracy drops when you add chunks | Fewer, reranked chunks; good order; question last |
| Tokens of numbers and codes | Sum errors; codes break into pieces | Number checks fail; searches for exact codes miss | Code for maths; hybrid keyword search for codes |
| Sampling differences | Different answers on each run | Repeated runs agree less often than your target | Lower temperature; structured outputs; tests with several runs |
| Settings differ by model | 400 on `temperature`, `tools` or effort `none` after an upgrade | Errors on deploy | Settings for each model; Responses API for tools |
| Prompt cache misses | Cost and TTFT higher than expected | `cached_tokens` near 0 | Unchanging content first, exactly the same every time |
| SSE buffering, or errors inside a 200 stream | Long wait, or half an answer | Browser TTFT much higher than API TTFT; no completion event | Turn off buffering on the route; heartbeats; handle `error` events |

> **Watch out!** The most dangerous failures in this table give no sign. Your own code cuts text. A reasoning model uses its whole budget on thinking. A stream ends with an error event. Each one returns HTTP 200. Watch the **content** of responses (status, finish reasons, output length, `cached_tokens`), not only HTTP codes.

> **Mini-challenge:** Pankaj asks for one promise: "the same question gets the same answer, word for word." Which one gives it: temperature 0, a fixed seed, or structured outputs?

<details><summary>Answer</summary>

None of them. Temperature 0 and seeds are best effort. Structured outputs fix the format, not the words. Only a stored answer gives identical text. Use a cache with the cleaned question, tenant and access rights as its key. Clear it when the sources change ([Semantic caching: reusing answers, carefully](#rag-multimodal-latency/h-semantic-caching-reusing-answers-carefully)).

</details>

## Architecture decision matrix

These tables help you choose settings and designs. Start with the row closest to your task.

### Prompt size: how much context to send

"More chunks, better answers. Isn't it so?" asks Divya.

"Until the right chunk gets lost between them," says Anjali. "Look at the risk column. It's lowest in the second row."

| Option | Input tokens per question (DocuMind, illustrative) | TTFT | Lost-in-the-middle risk | Cost | When to choose |
|---|---|---|---|---|---|
| 40 raw chunks (prototype) | about 10,300 | Medium | High | High | Never in production |
| Top 5 after reranking | about 3,600 | Low | Low | Low | The default for RAG questions and answers |
| Top 10 after reranking, best ones at the edges | about 6,000 | Low to medium | Medium | Medium | Comparison questions across several documents |
| One whole document (for example a 120-page MSA) | about 90,000 | High with no cache; much lower with a cache hit | Medium to high | High with no cache, lower when cached | Close work on one document, many questions per session |
| Many whole documents near the window limit | 500,000+ | Very high | Very high | Very high | Rare offline analysis; see [Chapter 2](#rag-vs-long-context) |

> **Mini-challenge:** Divya's lawyers want a "deep work" mode: about 30 questions in one session about one 120-page MSA, with references between clauses. Which row of the prompt size table do you start from, and what must be true for it to be affordable?

<details><summary>Answer</summary>

The whole-document row. Send about 90,000 tokens as an **exactly identical start** (instructions, then the MSA), with each question last. After the first question, most of those tokens should come back as `cached_tokens`, which cuts cost and TTFT.

This needs two things: nothing personal or time-based before the document, and questions that arrive before the cache expires. [Chapter 2](#rag-vs-long-context) has the maths.

</details>

### Sampling settings by task

The lower the row, the more freedom the model gets. A notice period needs none. A list of new ideas can have a lot.

| Task | Temperature (where supported) | Top-p | Penalties | Reasoning effort | Structured output |
|---|---|---|---|---|---|
| Answers from sources, with citations | 0–0.2 | default | 0 | `low` or `none` | Recommended, to link citations |
| Reading out clauses or fields | 0 | default | 0 | `low` to `medium` | Yes, strict schema (format) |
| Contract risk analysis | 0.2–0.4 | default | 0 | `medium` to `high` | Yes, for the list of findings |
| Drafting support replies | 0.5–0.7 | default | a small presence penalty is optional | `none` or `low` | Optional |
| Finding ideas and rewriting | 0.8–1.0 | 0.9–0.95 | optional | `none` | No |

### Streaming transport

Who is waiting? If it's a program, take the first row. If it's a person in a chat, take the second.

| Option | Pros | Cons | Use when |
|---|---|---|---|
| No streaming | Simple; easy to check the whole output | Long waits for long answers | Programs that read the output; structured outputs used by code |
| SSE from your API to the browser | Simple, uses normal HTTP, works through most proxies when set up well | One direction only; buffering problems | The default for chat screens |
| WebSockets | Two directions; good for voice and working together live | More servers and setup; gateway support differs | Live interactive apps |
| Asking again and again for a stored response (polling) | Still works after a disconnect | More delay; more requests | Long background jobs |

## Python, C# and Azure implementation

Here is the code for the fixes. It signs in without passwords and records what each call used.

All code below uses the **v1 API** with the plain `OpenAI` client. It uses **managed identity** (Azure login without passwords): `DefaultAzureCredential` in development, `ManagedIdentityCredential` in production. It also uses **general deployment names** in settings. `chat-primary` points to a GPT-6.x or GPT-5.6 deployment. `chat-fast` points to a smaller model of the GPT-5.4 type.

Method and type names show the **shape only — check the current SDK docs**, because the SDKs change quickly.

This is the corrected request path in Azure:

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

*There are no keys between DocuMind's services and Azure OpenAI or AI Search: every step signs in with a managed identity. Key Vault (a secure store) holds only secrets for other companies' services.*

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

The fix for clause 14.4 is a budget step that **drops whole items by priority and reports what it dropped**. It does not cut text at some random token. In the code, look for the list `dropped`: the demo had nothing like it.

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

Log `dropped` on every request. If a document that the user named is dropped, tell the user. Do not answer without it silently.

> **Mini-challenge:** a teammate "improves" `fit_chunks` by replacing the `else` branch with `break`. Their reason: once one chunk does not fit, nothing else will. Find the bug.

<details><summary>Answer</summary>

Chunks are sorted by score, not by size. A large 4th chunk might not fit, while smaller 5th and 6th chunks would. With `break`, they disappear without being logged. The silent cutting bug comes back.

</details>

**C#** (`Microsoft.ML.Tokenizers`; shape only — the tiktoken encodings come as separate data packages):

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

Note the `developer` role: on reasoning models, developer messages work the same as system messages. Do not send both in one request.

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

The invoice fix: the model reads line items into a strict schema. Code counts and adds them. The model only explains. The reading itself uses a layout model in [Chapter 4](#rag-ingestion).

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

The answer prompt receives `line_count: 23, computed_total: 48371.50` as facts to put into words.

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

For free text answers, compare cleaned extracted values (the notice period, the clause number), not whole strings. The [LLMOps and AI Evaluation track](#llmops-story) covers the full test process, including scoring with an LLM as judge and quality gates in CI (the automatic build).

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

A production version also sends a comment line (`: keep-alive`) every 10–15 seconds while the model is thinking. Then load balancers do not close the connection for being quiet before the first token.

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

Do not compress `text/event-stream` in either stack. For the proxy side, here is an nginx-style reverse proxy (check your proxy's documentation):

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

In API Management, do not use rules that read or change the response body on streaming routes. Check the gateway's response buffering setting for the operation. Token limit rules still work on streams, but with estimated counts.

### 8. Log the fields that explain cost and latency

For every call, log:

- deployment name and model version;
- input tokens, `cached_tokens`, `cache_write_tokens` (GPT-5.6+), output tokens, reasoning tokens;
- `status`;
- TTFT measured at the API and at the browser;
- number of chunks dropped by the budget step.

By default, never log the text of prompts or answers. The reasons are in [Part 11: Logging the right fields](#azure-api-calls/h-part-11-logging-the-right-fields-and-never-the-content).

### Production checklist

"Twelve points. Where do I start?" asks Nikhil.

"With the second one," you say. "The other mistakes in the demo, we could see. That one, nobody saw."

- [ ] Tokens are counted with the model's tokenizer. Every prompt has a budget with space for output and reasoning.
- [ ] No silent cutting: whole chunks are dropped by priority, and logged.
- [ ] `status` or finish reason is checked on every response. Incomplete answers are never shown as complete.
- [ ] Sums, counts, dates and totals are done in code or tools.
- [ ] Top 5–10 reranked chunks, best at the edges, question last.
- [ ] Low temperature for tasks based on sources, where supported. The code handles models that refuse it.
- [ ] Golden set questions are run several times. Agreement is a condition for release.
- [ ] Reasoning effort is chosen per feature. `reasoning_tokens` is watched. Tools go through Responses.
- [ ] Unchanging content comes first. `cached_tokens` (and `cache_write_tokens` on GPT-5.6+) is watched.
- [ ] Streaming is tested from start to end, with heartbeats and handling of errors in the middle.
- [ ] Deployment names are in settings. Model version is logged. The retirement schedule is followed.
- [ ] Managed identity on every call. No API keys.

## War stories

Three short stories. In each of them, somebody was sure that it worked.

> **War story:** *The invoice check that always agreed.* A finance team asked a chat model to "check the total" on supplier invoices. It agreed with the written total almost every time, even on invoices with errors added on purpose. The most likely words after "The stated total of £12,480.00 is" were "correct". They moved the sum into code and asked the model only to explain differences. This caught every added error. **Lesson:** a model that is asked to check a number it has just seen tends to agree. Calculate first, then explain.

> **War story:** *The prompt cache that never worked.* In DocuMind's first caching attempt in month 2, `cached_tokens` was zero. The system prompt began "Today is {date} {time}. You are assisting {user_name} from {tenant}." So no two prompts had even the same first line. They moved these details to the end. Within a day, the hit rate went from near zero to most requests. **Lesson:** anything personal or time-based goes last.

> **War story:** *Streaming worked only on a laptop.* Straight from API to browser, streaming was smooth. In staging (the test copy of production), there was a gateway, compression middleware and a company proxy. Answers arrived all at once after 30–60 seconds, and long ones hit an idle timeout. **Lesson:** test streaming through every hop with a slow, long answer, and add heartbeats.

## Interview corner

These questions test if you can explain the mechanics in plain words. Answer aloud first.

The interview question banks go further: [Tier 1](#rag-interview-tier1) covers tokens and prompts, and [Tier 3](#rag-interview-tier3) covers lost in the middle and delay.

**Q1. Why can't an LLM reliably count the letters in "strawberry" or add a column of invoice amounts?**

It never sees single letters or digits. BPE turns "strawberry" into two or three tokens. It turns numbers into digit groups that change with the format, so digits do not line up in columns.

Carrying also goes from right to left, but the model writes from left to right. A strong design reads the numbers as structured data, calculates in code or a tool, and lets the model explain.

**Q2. What is the KV cache, and why does a long prompt make the first token slow?**

Prefill calculates and stores a key and value for every prompt token at every layer. Decode then reads that cache instead of calculating again. Prefill grows faster than the prompt length, so TTFT grows with the prompt.

Cache memory grows in a straight line: about 320 KB per token for an imagined 70B-class model, so tens of gigabytes at 100,000 tokens. Prompt caching reuses the cache for a shared start across requests, so unchanging content goes first.

**Q3. What is "lost in the middle", and how do you design around it?**

Liu et al. (arXiv 2307.03172) showed a U-shaped accuracy curve: the model uses information at the start and end of a long context more reliably than in the middle. To design around it:

- send fewer, reranked chunks;
- put the best at the edges and the question last;
- measure the useful length on your own questions that need several facts.

RULER (arXiv 2404.06654) showed that many models get worse well before their advertised length.

**Q4. Temperature 0 and a fixed seed: is the output deterministic?**

No. Seeds are best effort. Batching (handling requests together) changes the order of decimal additions, which can change the winner between two almost equal tokens. Server updates also change output. Some reasoning models refuse temperature completely. Plan for differences: low temperature, structured outputs and tests with several runs that must agree.

**Q5. Streaming works locally but users see a long spinner in production. What do you check?**

Check every hop for buffering: the edge, reverse proxy, compression middleware, gateway rules that read the body, a framework that does not flush, and load balancer idle timeouts. Compare TTFT at the API with TTFT at the browser to find where the delay is.

Fix it: buffering and compression off on the streaming route, a flush after each event, and heartbeats. Also handle `error` events inside a 200.

## Check your understanding

1. Why can `£48,371.50` and `48371.50` cause a model different problems, although they are the same amount?

<details><summary>Answer</summary>

They split into tokens differently. The digits fall into different groups, so the model has no steady columns to add with. This is one reason why the fix for invoice 4471 calculates totals in code and lets the model explain them.

</details>

2. What happens if you call a reasoning model at `high` effort with `max_output_tokens` of 500 on a long contract question?

<details><summary>Answer</summary>

It may use the whole budget on hidden reasoning and return HTTP 200 with `status: "incomplete"` and little or no text. Check `status` on every response, and set the output budget to suit the effort level.

</details>

3. Questions about one fact in contracts: 40 raw chunks or the top 5 after reranking? Why?

<details><summary>Answer</summary>

The top 5. It is cheaper (about 3,600 input tokens instead of 10,300), gives the first token sooner, and leaves almost no middle where the answer can get lost. This is true if recall on the golden set stays good.

</details>

4. The system prompt starts with "Today is {date} {time}". What does this do to prompt caching?

<details><summary>Answer</summary>

No two requests have the same first tokens, so `cached_tokens` stays near zero. Put unchanging content first, exactly the same each time. Put anything personal or time-based last.

</details>

5. Streaming works directly from the API but not through the gateway. Which kind of gateway rule is the usual cause?

<details><summary>Answer</summary>

Any rule that reads or changes the whole response body, such as body logging or changing the response, forces buffering. Do not use body-reading rules on streaming routes. Compare TTFT at the API with TTFT in the browser to find the hop.

</details>

## Key takeaways

1. **The model reads token IDs, not text.** Calculate with code and let the model explain.
2. **Every limit, price and delay is measured in tokens.** Plan a budget and never cut text silently.
3. **Long prompts are slow and use a lot of memory.** Prompt caching reuses an unchanging start: put unchanging content first.
4. **The model does not read long context evenly.** Lost in the middle is real, and NIAH makes the useful length look too long. Send fewer, better chunks.
5. **Sampling is a lucky draw.** Use low temperature for facts, do not expect identical output, and test with several runs.
6. **Reasoning effort controls cost and delay.** Choose it per feature, use Responses for tools and check `status`.
7. **Streaming depends on the whole path.**
8. **Facts about models get old.** As of December 2026, GPT-6.x and GPT-5.6 lead. GPT-4o and GPT-4.1 are deprecated. The o-series retired on 2026-11-19.

Next: [Chapter 2](#rag-vs-long-context) uses these ideas on Sunita's month 1 question: fine-tune on all 50,000 PDFs, or put everything into a 1M-token prompt?

## Next steps

- [Chapter 2 · RAG vs long context vs fine-tuning: the architect's decision framework](#rag-vs-long-context)
- [Chapter 3 · Production prompt and context engineering](#rag-context-engineering)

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
