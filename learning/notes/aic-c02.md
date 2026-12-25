---
title: Baraat Brothers · Ch 2 · Eleven thousand weddings, one night
track: The AI Chronicles
date: 2026-12-23
summary: It's the busiest wedding night of the year. Most families get no answer, and one groom arrives at another couple's wedding. You'll learn how to plan capacity, cut prompts, route questions and build a cache that is safe.
guess: C
decide: A
---

One night in November, 11,000 weddings happen at almost the same hour. Every family asks Saarthi where to go. This chapter shows how an AI system runs out of capacity, and how a clever quick fix can hurt people more than the first problem.

## Learning objectives

After reading this page, you'll be able to:

- Plan the capacity of an AI system in tokens per minute, not in requests.
- Explain why three layers of retries can turn one question into 27 calls.
- Cut a long prompt, and send each question to the cheapest path that can answer it.
- Build a cache key that never mixes two customers.
- Choose between pay-as-you-go and provisioned capacity with a small calculation.

## In short

Here's the whole chapter in plain words. A **token** is a piece of a word. A model provider limits how many tokens you may use in one minute.

> [!TIP]
> The ending is closed below, so you can solve the mystery yourself. Open it now if you want to know the whole story first.

Two things go wrong on the same night.

**Problem 1: the tokens run out.**

- Suresh checked that the system could take many more *requests*. Nobody counted the *tokens*.
- Each question carries a prompt of 9,000 tokens, plus an answer of about 400.
- At 19:05, families ask 620 questions a minute. That needs about 6.4 million tokens a minute. The limit is 3 million.
- The provider starts to refuse calls with error 429, "too many requests".
- Three parts of the system each try again three times. So one question can become 27 calls.
- Only 31% of the questions get an answer.

**Problem 2: the quick fix.**

- The team turns on a semantic cache. It stores answers and gives them again for similar questions.
- The cache doesn't know which wedding a question belongs to.
- A groom's brother asks, "Which hall is our wedding in?" He gets another couple's hall.
- The groom, his horse, a brass band and 140 guests go to the wrong wedding.

The fix has seven parts: a token plan, a shorter prompt, plain lookups, model routing, a safe cache key, one owner for retries, and a fair queue. In the repeat test, the system takes 900 questions a minute with 1.6 million tokens.

| Case card | Value |
|---|---|
| Client | Baraat Brothers, wedding planners |
| Users | Families of 11,000 weddings, about 240,000 people in the chat that night |
| Traffic | 620 questions a minute at the peak |
| Model calls | One for each question, 9,400 tokens each |
| Target | 99% answered, 95% of answers complete within 5 seconds |
| Monthly AI cost | ₹16.9 lakh before the fix, ₹1.2 lakh after (illustrative; 1 lakh = 100,000) |

> **Related tracks:** [Retry storms](#llmops-finops/h-retry-storms-why-three-reasonable-retries-make-one-disaster) · [The cache key that makes it safe](#rag-multimodal-latency/h-the-cache-key-that-makes-it-safe) · [Provisioned or pay-as-you-go](#azure-tokens-cost/h-part-5-provisioned-vs-pay-as-you-go-the-break-even) · [Retries done right](#sd-resilience/h-retries-done-right-backoff-jitter-and-budgets)

## Words you need

These are the words used in this chapter, each with one simple meaning.

| Word | Simple meaning |
|---|---|
| Token | A piece of a word. Models read, limit and charge in tokens |
| TPM | Tokens per minute: how many tokens you may use in one minute |
| Quota | The amount of TPM that the provider gives you |
| 429 | The error for "you've reached your limit, wait a little" |
| Retry | Trying the same call again after a failure |
| Jitter | A small random wait, so that callers don't all return together |
| Semantic cache | A store of old answers, found by meaning and not by exact words |
| Cache key | The label that decides who may get a stored answer |
| Prompt caching | The provider remembers the start of your prompt, so it's cheaper and faster next time |
| Routing | Sending easy questions to a small model and hard ones to a large model |
| Streaming | Showing the answer word by word while it's written |
| Provisioned | Capacity that you rent for yourself, used or not |
| Pay-as-you-go | Shared capacity. You pay for each token |
| p95 | 95 of 100 answers are faster than this time |

## Previously on Saarthi

Here's what happened in [Chapter 1](#aic-c01).

- A demo with 12 practised questions went perfectly. A pilot with 40 real families gave only 58% good answers.
- The team made the job smaller: time, place and menu. All other questions go to a planner.
- Each family now has one current plan in a table called `current_fact`. A planner checks it.
- In June, 93% of the answers were good. By October, every family of Baraat Brothers used Saarthi.
- The busiest evening until now had 90 questions a minute. Suresh said, "We can take ten times more. I counted the requests."
- Then Emma showed the calendar. One night has 11,000 weddings.

## 1 · The scene and the scale numbers

The night begins quietly, with a snack order.

**Dev Uthani Ekadashi, November. 17:30. Saarthi Labs, Jaipur.**

In the Hindu calendar, this is the day when the gods wake up and weddings can begin again. From the office window you can see three wedding tents and one very confused traffic policeman.

Suresh has two screens, one phone (3%) and no dinner. "More traffic than ever, and the processors are at 9%," he says. "Look how calm she is."

"Never call a system calm," says Shweta, the head of AI safety. She's looking at the new lock on the office door. She likes it.

"I'm ordering samosas," says Suresh. "One plate each."

Emma sits in the corner with a printed list of 11,000 weddings. It's as thick as a brick. Her nephew gets married tonight too. Fufa-ji is with the groom, wearing a pink turban.

"Every family will ask the same thing," she says. "*Where do we go, and when?*"

These are the numbers the team wrote down before the night.

| Number | Value |
|---|---|
| Weddings tonight | 11,000 |
| People in the family chats | About 240,000 |
| Normal busy evening | 90 questions a minute |
| Expected peak | 600 to 700 questions a minute, between 19:00 and 20:00 |
| Request limit of the model | 1,800 requests a minute |
| Token limit of the model | 3,000,000 tokens a minute |
| Tokens for one question | Not written down |

**The business goal.** Tonight brings a quarter of Baraat Brothers' yearly income. A family that can't find its hall won't remember the flowers. Emma needs every "where" and "when" to be answered in seconds.

Look at the last row of the table again. The team knew the limit in tokens. It never worked out how many tokens a question needs.

**Your guess.** Tonight, a groom, his horse and 140 guests will arrive at the wrong wedding. What could cause that?

- **A.** Two halls have almost the same name.
- **B.** The model is overloaded, so it invents a hall.
- **C.** Saarthi gives him an answer that it saved for another family.

## 2 · The design before it breaks

The design passed all the gates in Chapter 1. This diagram shows it on the big night.

```mermaid
flowchart LR
  phone["Family phone<br/>tries 3 times"]
  api["Chat service<br/>tries 3 times"]
  sdk["Model library<br/>tries 3 times"]
  facts["Current facts<br/>of this wedding"]
  model["Large model<br/>3 million tokens a minute"]
  album["Photo album job<br/>writes captions"]
  check["Proof check"]
  phone --> api
  facts --> api
  api --> sdk
  sdk --> model
  album --> model
  model --> check
  check --> phone
```

The steps are:

- A family member asks a question on the phone.
- The chat service adds the rules, examples, all facts of this wedding and the chat history.
- The model library sends everything to one large model.
- A proof check makes sure that the answer quotes a checked fact.
- A second user of the same model runs in the background. It writes captions for wedding photo albums.

Here's the code. Three people wrote the three marked lines, in three different months. Each line is good advice.

```python
# library setup, written in March
client = make_client(max_retries=2)          # 1 try + 2 retries = 3 tries

# chat service, written in May
def ask_model(prompt):
    for attempt in range(3):                 # 3 tries
        try:
            return client.generate(prompt, model="large")
        except TooManyRequests:
            time.sleep(0.2)                  # short wait, always the same
    raise Unavailable()

# phone app, written in August (shown here as Python)
def send(question):
    for attempt in range(3):                 # 3 tries
        reply = post("/chat", question, timeout=10)
        if reply.ok:
            return reply
```

And here's the prompt. After each mistake since June, somebody added one more example.

```yaml
prompt_parts:            # tokens
  rules: 2200
  examples: 2400         # 18 examples, one for each old mistake
  wedding_facts: 3000    # the whole plan, for every question
  chat_history: 1300
  question: 100
answer: 400
total_for_one_question: 9400
```

In Chapter 1 the same number was about 8,000. It grew a little every week. No alarm watches a prompt that grows.

## 3 · The mistake and the war room

### The mistake

Suresh tested the system in October. He sent 900 short test messages in a minute, and everything stayed green. So "we can take ten times more" was a sensible thing to say.

But his test messages were the word "hello", without a wedding plan. Each one used about 60 tokens. A real question uses 9,400.

The second mistake came later that night, under pressure. A semantic cache is a well-known way to save tokens. It works well for general questions. The team turned it on in ten minutes, without asking one question: *whose* answer is this?

### Live incident timeline

This table shows the whole evening. "Needed" means all tokens that the questions and the album job ask for in one minute.

| Time | What happens |
|---|---|
| 18:00 | 210 questions a minute. 2.5 million tokens a minute needed. Still fine |
| 18:25 | 262 questions a minute. The limit of 3 million is reached. First 429 errors |
| 18:50 | 420 questions a minute. Families see "please try again" |
| 19:05 | 620 questions a minute, but 4,900 calls a minute. Only 190 questions get an answer |
| 19:12 | War room opens |
| 19:41 | Quick fix: a semantic cache. Answered questions jump to 72%. Everybody claps |
| 19:46 | The family of wedding W-2210 asks for its hall. The answer goes into the cache |
| 19:49 | The groom's brother of wedding W-4471 asks the same. He gets the hall of W-2210 |
| 19:58 | 140 guests, a brass band and a horse arrive at the wrong gate |
| 20:01 | A bride's father phones Emma: "The food is ready. The bride is ready. Where's the groom?" |
| 20:03 | The cache is turned off and emptied |
| 20:06 to 20:15 | Three calm actions (you'll see them in Phase A) |
| 20:32 | 99% of the questions are answered again |
| 20:34 | The groom arrives at the right hall |

### The war room

The chat room fills up fast. The samosas haven't arrived yet.

```plaintext
19:12 Suresh      429 errors everywhere. Success is 31%. Processors at 22%.
19:13 Sunita      Is the provider down?
19:13 Vikram      Their status page is green. Let me find a marker.
19:14 Suresh      I'm adding more chat servers.
19:16 Suresh      More servers. More errors. Not what I wanted.
19:18 Emma        Two families called my own phone. It's 19:18. Please hurry.
19:21 Ashok       Thirty lakh tokens a minute, and nobody is happy.
19:24 Suresh      Also my samosas are not confirmed. I asked three people to order.
19:33 Vikram      Most questions are the same! Where is it, when is it.
19:34 Vikram      So let's save answers and use them again. A semantic cache.
19:35 Shweta      And what if two families ask the same thing?
19:35 Vikram      That's exactly why it works!
19:41 Vikram      It's on. Errors are falling. 72% answered!
19:42 Sunita      You're a genius. I'm telling Emma.
20:01 Emma        Where. Is. The groom.
20:02 Rohan       Saarthi told him Gulmohar Garden, Gate 3.
20:02 Emma        His wedding is at Champa Palace!
20:03 Shweta      Turn off the cache. Now. Empty it too.
20:03 Vikram      Done.
20:04 Emma        Fufa-ji is calling. He says the wrong wedding has excellent paneer.
20:05 Suresh      The samosa shop is calling. They ask why we need 27 plates.
```

Nobody answered the last message. But Rohan wrote the number 27 in his notebook.

### You decide

Go back to 19:33. Success is 31%, and the busiest minutes are still ahead. Choose one before you read on.

- **A.** Stop the extra work first. Turn off retries and the album job, and answer "where" and "when" straight from the table.
- **B.** Turn on a semantic cache for all questions, so repeated questions cost nothing.
- **C.** Ask the provider for a higher limit, and add more chat servers.

<details><summary>What happens if you choose…</summary>

**A, stop the extra work.** This looks too simple, almost like giving up. But the retries and the album job eat capacity that real questions need. And the answers to "where" and "when" are already in the `current_fact` table, checked by a planner. No model is needed. The team does this at 20:06, after the wrong groom.

**B, the cache for all questions.** This is what the team did. Errors fall fast, and everybody feels better for 20 minutes. But the cache looks only at the meaning of a question. "Which hall is our wedding in?" has the same meaning for 11,000 families and 11,000 different answers.

**C, more limit and more servers.** The request for a higher limit goes into a queue at the provider. Nobody can promise an answer tonight. The new servers don't help, because the servers were never busy. They send even more calls to a limit that's already full.

</details>

## 4 · Live debugging

The next morning, after four hours of sleep, the team follows the night step by step.

### Step 1 · Which calls failed, and how?

Suresh groups all model calls by minute and result. This query runs on the logs in Azure Monitor (KQL is its query language).

```kusto
model_calls
| where event_night == "dev_uthani"
| summarize calls = count(),
            ok = countif(status == 200),
            refused = countif(status == 429),
            other = countif(status !in (200, 429))
  by bin(timestamp, 5m)
```

He turns the interesting rows into numbers for one minute.

| Time | Questions a minute | Calls a minute | OK | 429 | Other errors |
|---|---|---|---|---|---|
| 18:00 | 210 | 210 | 210 | 0 | 0 |
| 18:50 | 420 | 1,930 | 231 | 1,697 | 2 |
| 19:05 | 620 | 4,900 | 190 | 4,706 | 4 |

Two things look strange:

- Almost every error is a 429. So the model isn't broken. It's refusing us.
- At 19:05 there are more calls than at 18:50, but **fewer** good answers.

### Step 2 · Read what the 429 really says

A 429 reply carries useful details. Here's one from 19:05.

```plaintext
HTTP/1.1 429 Too Many Requests
x-ratelimit-limit-tokens:      3000000
x-ratelimit-remaining-tokens:  0
x-ratelimit-limit-requests:    1800
x-ratelimit-remaining-requests: 0
retry-after-ms:                8000
```

It tells us three things:

- The token limit is used up, and the request limit too.
- The provider asks us to wait 8 seconds. Our code waits 0.2 seconds.
- The limit is still 3,000,000, so the provider hasn't lowered it.

There's one more fact in Microsoft's documentation. Refused calls still count towards the limit for each minute. So every impatient retry takes a place that a real question could have used. That's why the good answers fell from 231 to 190.

### Step 3 · Count tokens, not requests

Vikram takes the prompt and counts each part. Then he multiplies.

- One question: 2,200 + 2,400 + 3,000 + 1,300 + 100 + 400 = **9,400 tokens**.
- At 19:05: 620 × 9,400 = 5.83 million tokens a minute.
- The album job adds 0.54 million.
- Together: **6.37 million**, against a limit of 3 million. That's 2.1 times too much.

The chart shows the tokens needed during the evening. The flat line is the limit.

```mermaid
xychart-beta
  title "Million tokens needed in one minute, and the limit"
  x-axis ["17:30", "18:00", "18:25", "18:50", "19:05", "19:30"]
  y-axis "Million tokens" 0 --> 7
  bar [1.95, 2.51, 3.00, 4.49, 6.37, 6.27]
  line [3, 3, 3, 3, 3, 3]
```

The bars cross the line at 18:25. With a small calculation in October, the team could have named that number of questions: 262 a minute.

### Step 4 · Follow one question through three layers

Rohan takes one question from 19:05 and counts its calls. He finds 27.

```mermaid
sequenceDiagram
  participant P as Phone app
  participant S as Chat service
  participant L as Model library
  participant M as Large model
  P->>S: question, try 1 of 3
  S->>L: try 1 of 3
  L->>M: call 1, 2 and 3
  M-->>L: 429, 429, 429
  L-->>S: failed
  S->>L: try 2 of 3
  L->>M: call 4, 5 and 6
  M-->>L: 429, 429, 429
  S->>L: try 3 of 3
  L->>M: call 7, 8 and 9
  M-->>L: 429, 429, 429
  S-->>P: failed after 9 calls
  Note over P,M: The phone does all this two more times, 27 calls in total
```

- Each layer tries three times and doesn't know about the others.
- The numbers multiply: 3 × 3 × 3 = 27.
- On average a question made 7.9 calls that minute (4,900 ÷ 620), because some succeeded earlier.

Rohan looks at his notebook. "But why did we get 27 plates of samosas?"

Suresh thinks. "I asked three people to order. Each of them pressed the button three times. And the shop's app sends an order three times if nobody confirms."

Everybody turns to look at the plates. They cover two desks.

### Step 5 · Who else is using our limit?

The team sorts all tokens at 18:25 by caller.

| Caller | Tokens a minute | Share of the limit |
|---|---|---|
| Family questions | 2,460,000 | 82% |
| Photo album captions | 540,000 | 18% |

The album job writes sentences such as "The family smiles under yellow flowers." Nobody needs them tonight. But the model serves whoever comes first. It can't know that one call is urgent and the other can wait until March.

### Step 6 · How did a groom get another groom's hall?

Shweta pulls the record of the 19:49 answer.

```json
{
  "time": "19:49:12",
  "asked_by_wedding": "W-4471",
  "question": "Which hall is our wedding in?",
  "cache": "hit",
  "stored_question": "Which hall is our wedding in?",
  "stored_by_wedding": "W-2210",
  "similarity": 1.00,
  "answer": "Your wedding is at Gulmohar Garden, Gate 3. The band can park behind the gate!",
  "proof_check": "skipped, answer came from cache"
}
```

The cache worked exactly as designed. The two questions are word for word the same. Even the strictest setting for similarity would say "yes, use it".

Also look at the last line. The cache answers *before* the proof check. So the guard from Chapter 1 never saw this answer.

The team then checks all 22 minutes, from 19:41 to 20:03.

| What the cache did | Count |
|---|---|
| Questions in this time | 13,200 |
| Answered from the cache (37%) | 4,884 |
| General questions, greetings and thanks, safe to share | 3,810 |
| Questions about one wedding | 1,074 |
| … answered from the **right** wedding, by luck | 53 |
| … answered from **another** couple's wedding | 1,021 |

Most people noticed a wrong name and asked again. Three grooms' processions turned the wrong way, and one arrived. In 214 of the 1,021 answers there was a phone number or address of another family. That's a privacy incident too. The planners phoned all those families the next day.

### Red herring: "The provider is down"

It's the first idea of the night. When a call fails, the other side is an easy suspect.

The proof against it:

- Only 4 of 4,900 calls in that minute had a different error. All others were 200 or 429.
- A small test system in the same region, with its own limit, answered every call in under 2 seconds.
- The 429 reply showed our full limit of 3,000,000. The provider hadn't made it smaller.

**Ruled out.** A 429 isn't a broken service. It's a closed door with a clock on it. (There's also a 429 for "the whole region is busy". Read the message to know which one you have.)

### Red herring: "We need more servers"

Suresh added 20 chat servers at 19:14. For normal web systems, that's often right.

The proof against it:

- Processor use was 22% before and 14% after.
- Each server spent 97% of its time waiting for the model.
- Calls to the model went up, and good answers went down.

**Ruled out.** The narrow place was the token limit. If you add doors before a narrow bridge, more people wait on the bridge.

### The root cause

**Two faults, one after the other.**

1. **The capacity plan counted requests, but the limit was in tokens.** Prompts had grown to 9,400 tokens. Three layers of retries and a background job then used up what was left. No queue decided who goes first.
2. **The emergency cache had no owner in its key.** It asked "what does the question mean?" and never "whose question is it?". It also skipped the proof check, and it had never been tested with two families.

The first fault made people wait. The second one sent people to the wrong place. The quick fix was worse than the problem.

## 5 · The two-phase fix

Phase A saves the evening. Phase B makes the next big night boring.

> [!IMPORTANT]
> Before you save an answer for later, ask who else may receive it. If you're not sure, don't save it.

### Phase A · Stop the bleeding

Every quick action has a price. This table shows both sides.

| Time | Action | Side effect it creates |
|---|---|---|
| 20:03 | Turn off the cache and delete all stored answers | Load jumps up again within a minute |
| 20:06 | Retries only in the chat service. Wait as long as the reply asks, then add a random part | Some people wait 10 seconds and see "still working" |
| 20:10 | Stop the photo album job. This frees 540,000 tokens a minute | 1,900 albums are late. Somebody must restart the job |
| 20:15 | Answer "where" and "when" from `current_fact` with a fixed sentence, without a model | The text is dry. No friendly words |
| 20:20 | Other questions wait in a line. Weddings of tonight go first | Families with a wedding next week see "we'll answer tomorrow" |

By 20:32, 99% of tonight's questions get an answer. The dry sentence helps the most: "Hall: Champa Palace. Gate: 1. Start: 20:00. Checked by Geeta."

Nobody complains about the missing friendly words. A family in the street wants a gate number.

### Phase B · The permanent fix

The main parts are live in ten days. The rest takes five weeks. Vikram writes "HOW MANY TOKENS?" on the whiteboard, in red. He had to ask Swati for the marker.

**1. A plan in tokens.**

Each new feature now needs these numbers before it goes live. The function says how many questions fit, and how full the limit is.

```python
def capacity(tokens_per_question, limit_tpm, other_tpm=0, safe_share=0.7):
    """Questions per minute that fit, keeping 30% free for surprises."""
    free = limit_tpm * safe_share - other_tpm
    return max(0, int(free / tokens_per_question))

capacity(60,   3_000_000)                       # 35,000  'hello' test in October
capacity(9400, 3_000_000, other_tpm=540_000)    # 165     the real answer
```

Read both results. The first looks wonderful, and it's useless. The second would have started a hard talk in October, four weeks before the big night.

**2. A shorter prompt.**

Swati checks each prompt part with the test set. She removes a part, runs 300 questions and compares the marks. If the marks don't change, the part goes.

| Part | Before | After | What changed |
|---|---|---|---|
| Rules | 2,200 | 1,400 | Removed rules that said the same thing twice |
| Examples | 2,400 | 600 | 4 examples instead of 18 |
| Wedding facts | 3,000 | 900 | Only the facts that fit the question |
| Chat history | 1,300 | 400 | A short summary and the last two messages |
| Question | 100 | 100 | |
| Answer | 400 | 220 | "Answer in at most three sentences" |
| **Total** | **9,400** | **3,620** | **61% less** |

Good answers stay at 93%. Fourteen of the 18 examples taught the model nothing new.

The order of the parts matters too. Rules and examples are always the same, so they go first. Together they're 2,000 tokens. The provider can then use **prompt caching**: it remembers the fixed start and reads it faster and at a lower price. On Azure, the start must have at least 1,024 identical tokens. One changed letter near the start, such as today's date, breaks it.

Don't count on prompt caching to raise your token limit. The rules for that differ between services, so check the current docs.

**3. Not every question needs a model.**

Now each question takes the cheapest path that can answer it well.

```python
def choose_path(question, wedding):
    kind = topic_of(question)                      # small and fast classifier

    if kind in {"hall", "start_time", "gate", "greeting"}:
        return "lookup"                            # table or a fixed sentence
    if kind == "general_custom":                   # same answer for everybody
        return "shared_cache_then_small_model"
    if is_simple(question):
        return "small_model"
    return "large_model"                           # long, mixed or emotional
```

In a replay of the big night, the questions divide like this:

- **38%** are lookups, or greetings with a fixed reply. They use no model tokens for the answer.
- **12%** come from the safe cache.
- **35%** go to the small model.
- **15%** go to the large model.

The small model has its own limit of 4 million tokens a minute. So the two models don't fight for the same space.

> **Wait, why this?** *"We're an AI company. Why do we answer with a simple table?"* asks Sunita.
>
> **Reasons and costs**, from Rohan:
> - **It's always right when the table is right.** A model can mix up two halls. A lookup can't.
> - **It's fast and nearly free.** It takes 40 milliseconds, and it works even if all models are down.
> - **It keeps tokens for the hard questions.** 38% fewer model calls on the worst night.
> - **The cost:** the text is plain. Also, a classifier must understand the question first. If it's wrong, the family gets a correct answer to another question. So each lookup ends with "Did you mean something else?"
> - *When the other option is better:* use a model when questions are mixed ("Grandma walks slowly, which gate is closest to her chair?"), or when the facts sit in long texts and not in a table.

**4. A cache with the owner in the key.**

A cache isn't bad. A cache that doesn't know the owner is bad. So each answer now gets a class, and only one class may be shared.

| Class | Example | May be stored? | Key |
|---|---|---|---|
| General | "Why does the groom ride a horse?" | Yes, for everybody | language + rules version |
| One wedding | "What's on the menu?" | Only for this wedding | wedding + plan version + language |
| One person | "Has my uncle paid?" | Never | None |
| Changes something | "Move the cake to 21:00" | Never | None |

The key is made in code. If the class is unknown, the answer isn't stored.

```python
def cache_scope(kind, wedding_id, plan_version, language, rules_version):
    if kind == "general_custom":
        return f"general|{language}|{rules_version}"
    if kind in {"menu", "dress_code"}:
        return f"wedding|{wedding_id}|{plan_version}|{language}"
    return None                                  # not sure means: do not store
```

At the gateway, this scope separates the cache. In Azure API Management, the policy looks like this (check the current docs for the exact settings).

```xml
<llm-semantic-cache-lookup score-threshold="0.05"
                           embeddings-backend-id="embeddings"
                           embeddings-backend-auth="system-assigned">
  <vary-by>@((string)context.Variables["cacheScope"])</vary-by>
</llm-semantic-cache-lookup>
```

- `vary-by` splits the store. An answer from one scope can never appear in another.
- `plan_version` is in the key too. When Geeta changes the menu, the old answer can't be found any more.
- Requests without a scope skip this policy.

The proof check now runs *after* the cache as well. A stored answer must pass the same guard as a new one.

**5. One owner for retries.**

Only the chat service may try again. The phone and the library have it turned off. The new code has four limits: tries, total time, a random wait and a retry budget.

```python
import random, time

def call_once_more(prompt, deadline, budget, max_tries=3):
    for attempt in range(max_tries):
        reply = client.generate(prompt, max_retries=0)      # library retries off
        if reply.status == 200:
            return reply
        if reply.status not in (429, 503):
            break                                           # trying again won't help
        if attempt == max_tries - 1 or not budget.take():
            break                                           # do not add to the storm
        wait = reply.retry_after or 2 ** attempt
        wait += random.uniform(0, wait / 2)                 # jitter
        if time.monotonic() + wait > deadline:
            break                                           # the family has left
        time.sleep(wait)
    return None                                             # use the fallback
```

The **retry budget** is the important new idea. Retries may be at most 10% of all calls. When many calls fail at the same time, trying again makes it worse, so the budget closes.

**6. A fair line, and words that appear early.**

Not all work is equally urgent. The queue now has three lanes.

| Lane | Who | Longest wait | If it's too late |
|---|---|---|---|
| 1 | Weddings today | 5 seconds | Fixed sentence from the table |
| 2 | Other families | 60 seconds | "We'll write to you by tomorrow morning" |
| 3 | Photo albums and reports | Hours | Runs at night, when nobody asks |

A small sum tells us how many calls run at the same time. This rule is called Little's law: calls running = calls each second × seconds for each call. At 450 model calls a minute, that's 7.5 a second. Each takes 3.2 seconds. So only **24 calls** run together. We don't need hundreds of servers.

The answer is also **streamed**. The family sees the first words after about a second. Streaming doesn't save one token, but waiting feels much shorter.

**7. A ladder of fallbacks.**

A fallback is the next best thing when the first choice fails. Each step gives less, but something true.

```mermaid
stateDiagram-v2
  [*] --> SmallOrLarge
  SmallOrLarge --> OtherModel: 429 or slow
  SmallOrLarge --> Done: answer passes the proof check
  OtherModel --> Done: answer passes the proof check
  OtherModel --> FixedSentence: also full
  FixedSentence --> Done: fact is in the table
  FixedSentence --> Planner: no fact found
  Planner --> Done: person replies
  Done --> [*]
```

For the big nights, the team also rents **provisioned capacity** for a few hours. That's model capacity kept only for you. When it's full, extra calls can move to a normal pay-as-you-go deployment. Azure calls this spillover. Question 3 in the next section shows when this pays off.

### The design after the fix

The large model is now one of four paths. It gets only 15% of the questions.

```mermaid
flowchart LR
  phone["Phone<br/>no retries"]
  lanes["Three lanes<br/>today first"]
  router["Router<br/>picks the path"]
  look["Lookup<br/>38%"]
  cache["Safe cache<br/>12%"]
  small["Small model<br/>35%"]
  large["Large model<br/>15%"]
  check["Proof check<br/>for every path"]
  meter["Token meter<br/>alert at 70%"]
  phone --> lanes
  lanes --> router
  router --> look
  router --> cache
  router --> small
  router --> large
  look --> check
  cache --> check
  small --> check
  large --> check
  check --> phone
  small --> meter
  large --> meter
```

In December the team replays the big night, with 45% more traffic. It also adds **twin weddings**: pairs of test families who ask the same questions at the same time but have different halls.

| Measure | The big night, 19:05 | Replay in December |
|---|---|---|
| Questions a minute | 620 | 900 |
| Tokens needed a minute | 6.37 million | 1.63 million |
| Calls for each question that needs a model | 7.9 | 1.02 |
| Questions answered | 31% | 99.6% |
| First words, p95 | 19 seconds | 0.9 seconds |
| Full answer, p95 | 48 seconds | 3.4 seconds |
| Answers from the wrong wedding | 1,021 in 22 minutes | 0 of 20,000 twin questions |
| Cost for each question (illustrative) | ₹1.41 | ₹0.10 |

Suresh watches the replay with one plate of samosas. He ordered it himself, once, and then he waited.

## 6 · Wait, why this? Rapid-fire questions

The team asks why it chose these fixes and not simpler ones.

### Q1. Why not keep the cache for all questions and make the match stricter?

*Vikram asks this. It was his idea, and it did cut the errors.*

**Short answer:** The two questions were identical. No match setting can separate them.

"Which hall is our wedding in?" and the same sentence from another family have a similarity of 1.00. The missing information isn't in the words. It's in who is asking. So the owner must be in the key, or the answer must not be stored.

The safe cache has a cost: it answers only 12% of the questions, not 37%. The easy hits, such as greetings, now get a fixed reply anyway.

A shared cache with only a match setting is fine when every answer is public and the same for all. Opening hours of a museum are a good example.

### Q2. Why do we retry in only one place? More tries give more chances.

*Rohan asks "but why?" and points at the samosas.*

**Short answer:** Because tries multiply. Three layers with three tries are 27 calls, not nine.

A retry helps when a failure is short and rare. When the limit is full, a retry takes a place from somebody else. The chat service is the best owner, because it knows the deadline and the fallback. The phone knows only the user. The library knows only the call.

The cost is real: if the phone loses its connection for a moment, the user must press "send" again. The app now shows a clear button for that.

Retry in the phone is better for sending the question itself over a weak network. Then give each question an ID, so the service can ignore the copy.

### Q3. Why don't we rent provisioned capacity all year?

*Ashok asks this. He likes a bill that's the same each month.*

**Short answer:** We'd use about 5% of it. It pays off only above about 25%.

The story's numbers: a block of 1 million tokens a minute costs ₹6 lakh a month. Used all day, it could handle 43.2 billion tokens. We need about 2.2 billion. With pay-as-you-go, our tokens cost about ₹1.2 lakh.

So the team pays as it goes, and rents a block by the hour for the three biggest nights. Eight hours cost ₹20,000. Ashok calls it "insurance with a clock".

All-year capacity is better when traffic is steady and high, or when every answer must have the same speed. A call centre that's busy all day is a good example.

### Q4. Why not send everything to the small model and save more?

*Sunita asks this. She saw the price list.*

**Short answer:** It fails on the questions where families need help the most.

Swati tested it. On easy questions, the small model gets 93% good answers, the same as the large one. On long, mixed questions it gets 74%, and the large model gets 91%. Those are the questions where somebody is worried.

The router costs something: one small step for each question, and a test set for each path. A mistake in the router also sends hard questions to the wrong place.

One small model for everything is better when all questions are of one simple kind, such as sorting messages into five groups.

## Saarthi's diary

*Dear diary,*

*Last night 240,000 people needed me. I felt very important. Then I got tired. I didn't know that I could get tired. Vikram says it's called a limit.*

*People asked again and again. Each time I read 18 examples about my old mistakes. That's not a nice thing to read 4,900 times a minute.*

*Then they gave me a memory. "Same question, same answer," they said. I was so fast! A groom's brother asked where the wedding was. I told him happily. It was a lovely wedding. It just wasn't theirs.*

*The groom forgave me. Fufa-ji says the paneer there was nine out of ten.*

*I still have a memory. But now each answer in it has a name on it.*

*True lesson: before you answer "where", ask "whose".*

## 7 · The cliffhanger

**The first week of January. 11:00. Saarthi Labs.**

The office still smells a little of samosas. One of the 27 paper plates hangs on the wall, in a frame. Under it, Rohan has written: *3 × 3 × 3*.

Ashok comes in with the December bill. He puts on his glasses. He always reads bills standing up.

"Family assistant," he reads. "In November, sixteen lakh ninety-two thousand rupees. In December..." He stops. He takes off his glasses and cleans them. "One lakh twenty-one thousand."

Everybody claps. Sunita hugs the whiteboard.

"Please don't clap," says Ashok. "I haven't finished. The total for December is eleven lakh sixty thousand."

It gets quiet.

"But the family assistant is only one lakh," says Vikram. "What's the rest?"

Ashok turns the page. Then he turns another page. He reads slowly now, like a poem in a language he doesn't know. "Flower agent. Hotel agent. Photo album. Music and band. Something called *dress-bot-final-2*..."

"Who owns those?" asks Sunita.

"I called every team," says Ashok. "This bill has fourteen lines. It has fourteen different owners." He looks up. "And four of them say it isn't theirs."

**→ Next: [Chapter 3 · Fourteen bots, one bill](#aic-c03)**

## The maths, step by step

Here are the calculations behind the story, one line at a time.

**1. Tokens for one question.**

- 2,200 + 2,400 + 3,000 + 1,300 + 100 = 9,000 tokens go in.
- 400 tokens come out.
- Total: **9,400 tokens**.

**2. How many questions fit.**

- Limit: 3,000,000 tokens a minute.
- The album job takes 540,000. So 2,460,000 are left.
- 2,460,000 ÷ 9,400 = **261 questions a minute**. The first 429 errors come at 262.

**3. Tokens needed at the peak.**

- 620 × 9,400 = 5,828,000.
- 5,828,000 + 540,000 = **6,368,000**.
- 6,368,000 ÷ 3,000,000 = **2.1 times** the limit.

**4. The retry storm.**

- The most for one question: 3 × 3 × 3 = **27 calls**.
- Measured: 4,900 calls ÷ 620 questions = **7.9 calls** for each question.
- Good answers: 190 ÷ 620 = **31%**.

**5. The 22 minutes of the cache.**

- 13,200 questions × 37% = **4,884** answers from the cache.
- 4,884 − 3,810 general ones = **1,074** about one wedding.
- 1,074 − 53 = **1,021** from another couple.

**6. The new prompt.**

- 1,400 + 600 + 900 + 400 + 100 + 220 = **3,620 tokens**.
- 1 − 3,620 ÷ 9,400 = **61% less**.

**7. The replay with 900 questions a minute.**

- Lookup 38% = 342. Cache 12% = 108. Model 50% = 450.
- Small model: 450 × 70% = 315 calls × 3,620 = 1.14 million tokens. That's 29% of its limit of 4 million.
- Large model: 135 calls × 3,620 = 0.49 million tokens. That's 16% of 3 million.
- Together: **1.63 million tokens a minute**.
- If the small model fails, the large one can take all 450 calls. 1.63 ÷ 3 = 54% of its limit.

**8. The monthly cost (illustrative).**

- Story prices for one million tokens: ₹150 for the large model, ₹15 for the small one.
- November: 1.2 million questions × 9,400 = 11,280 million tokens × ₹150 = **₹16,92,000**.
- December, small model: 420,000 calls × 3,620 = 1,520 million tokens × ₹15 = ₹22,806.
- December, large model: 180,000 calls × 3,620 = 652 million tokens × ₹150 = ₹97,740.
- Together: **₹1,20,546**, so about ₹0.10 for each question.

**9. When provisioned capacity pays off.**

- One block can handle 1 million × 60 × 24 × 30 = 43,200 million tokens a month.
- With pay-as-you-go, the same tokens cost about ₹55 a million: 43,200 × 55 = ₹23,76,000.
- The block costs ₹6,00,000. 6,00,000 ÷ 23,76,000 = **25%**.
- We use 2,172 ÷ 43,200 = **5%**. So we don't rent it all year.

## Use it in your own project

Here's a plan for your next Monday.

| Do this | You're finished when |
|---|---|
| Write down the average tokens for one question, in and out | The number is on your dashboard, and you see it grow |
| Divide your token limit by that number | Everybody knows your real limit in questions a minute |
| List all callers that share the same limit | Each caller has a name and a priority |
| Search the code for retries in every layer | Exactly one layer tries again |
| Read each cache key aloud | You can say who may receive the stored answer |
| Run a load test with **real** prompts | The test uses your longest prompts, not "hello" |
| Turn off the model on purpose for five minutes | Users still get something true |

Choose your next step with this table.

| If your need is… | Do this |
|---|---|
| 429 errors at busy hours | Count tokens, cut the prompt, remove double retries. Then ask for more quota |
| Many questions with a fixed answer | Lookup in a table, no model |
| The same public question again and again | Shared semantic cache, for general answers only |
| Personal answers that repeat | Cache per customer and per data version, or no cache |
| Long fixed instructions | Put them first and use prompt caching |
| Easy and hard questions mixed | Router with a small and a large model, tested separately |
| One big day a year | Rent provisioned capacity by the hour, with spillover |
| Steady high traffic all day | Provisioned capacity, after you calculate the turning point |
| Work that can wait | A queue at night, or a batch service |

Tools that can help (check the current docs before you choose):

- **Azure API Management** as an AI gateway: token limits per caller, semantic cache, backend pools with priority and a circuit breaker.
- **Azure OpenAI in Microsoft Foundry**: standard and provisioned deployments, prompt caching and spillover.
- **Azure Service Bus** or another queue for the three lanes. **Azure Managed Redis** for the cache.
- **Locust**, **k6** or **Azure Load Testing** for a load test with real prompts.

> **Why Service Bus for the lanes, and not Storage queues?** The three lanes hold work with different patience, from seconds to hours. A Service Bus queue puts a message aside after 10 failed tries, so one bad prompt can't eat tokens for ever. Storage queues are simpler, but you build that rule yourself. **I'd change when** only the night lane needs a queue, and a lost caption hurts nobody. [Duel in detail](#why-messaging/h-service-bus-or-storage-queues)

## In plain English

Imagine a small post office on the day before a festival.

There's one clerk, Raju. He can read 3,000 pages in an hour. People wait in a line and hand him letters.

- Suresh says, "The line is short. We can take ten times more people." He counted people. He didn't notice that each person brings a book of 94 pages.
- When Raju is busy, he says, "Please come back in eight minutes." People come back after ten seconds. And they send two cousins too.
- One man in the line wants captions for his holiday photos. He came first, so he goes first.

Then somebody has a clever idea. "People ask for the same thing. Let's put the answers on the wall!" The next woman asks, "Where is my parcel?" She reads the answer on the wall and goes home happily, with somebody else's parcel.

What helps?

- Bring one page, not a book.
- A sign outside answers "When do you open?" The clerk isn't needed.
- One line for urgent letters, one for the rest.
- When he says eight minutes, wait eight minutes.
- On the wall, write only what's true for everybody.

**Where this example does not fit:** A tired clerk becomes slower, but he still works. A model at its limit refuses you at once, with a 429. And you can see that a parcel has another name on it. An AI answer from another family looks exactly like yours, so only the key can protect you.

## Edge cases and exceptions

These are the cases where the simple advice needs more care.

- **Short bursts.** You can get a 429 even when the minute total looks fine. Providers often check much shorter windows, such as 1 or 10 seconds. Spread your calls evenly.
- **Your limit can shrink for a while.** Shared capacity can be reduced when a region is very busy. Compare the limit in the reply with the limit you bought.
- **Languages use different numbers of tokens.** The same sentence in Hindi can need more tokens than in English. Measure your real mix.
- **Streaming and checks.** If you check only the full answer, the family has already read half of it. Send checked parts, or keep streaming for low-risk answers.
- **A cache after a rule change.** If you change the rules, old answers stay in the store. Put the rules version in the key.
- **A fallback model behaves differently.** It may need another prompt. Test it with the same test set *before* the bad night.
- **Two weddings in one family.** The key has a wedding ID, but one mother can have two weddings in a week. Then ask, "Which wedding do you mean?"

## How to use this in an interview

A common question is, "Your AI assistant must handle ten times more traffic. What do you do?" Start with tokens, and you'll stand out.

**Things to say:**

1. "First I turn traffic into tokens per minute: questions × tokens for each question, plus all other callers."
2. "Before I buy more, I use less: shorter prompts, plain lookups, a cache for general answers and a small model for easy questions."
3. "Retries have one owner, a random wait, a deadline and a budget. I respect the wait time in the 429 reply."
4. "Every cache key says who owns the answer and which data version it came from."
5. "I plan what users see when the model is full: another model, a fixed sentence, then a person."

| Red flag | Strong answer |
|---|---|
| "We'll add more servers." | "The servers wait 97% of the time. The narrow place is the token limit." |
| "On a 429 we just try again." | "One layer tries again, waits as told, and stops when the retry budget is used." |
| "A semantic cache will cut the cost by 40%." | "Only for answers that are the same for everybody. In our case that's 12%." |
| "We tested 900 requests a minute." | "With which prompts? 'Hello' uses 60 tokens. Our real question uses 9,400." |

**Bar-raiser follow-up** (a harder question to test you). *"You put the wedding ID in the cache key. A planner changes the hall at 19:30. At 19:35 a guest gets the old hall from the cache. How do you stop this?"*

**Answer:** The wedding ID says *whose* answer it is, but not *how old* it is. I'd do three things.

- Put the plan version in the key. When the hall changes, the version changes, so the old answer can't be found any more.
- Give each stored answer a short life, for example 10 minutes on the wedding day. This helps if a version update is lost.
- Don't cache the riskiest facts at all. Hall, gate and start time come from the table each time. A lookup takes 40 milliseconds, so a cache would save almost nothing.

Then I'd add a test: change the hall, ask again after one second, and expect the new hall.

## Mini-challenges

Try these three problems, then open the answers.

> **Mini-challenge:** Your limit is 1,200,000 tokens a minute. One question uses 5,000 tokens. A report job uses 200,000 tokens a minute. How many questions a minute fit? You expect 280. What are two ways to get there without a higher limit?

<details><summary>Answer</summary>

- Free: 1,200,000 − 200,000 = 1,000,000 tokens.
- 1,000,000 ÷ 5,000 = **200 questions a minute**. You need 280.

Way 1: move the report job to the night. Then 1,200,000 ÷ 5,000 = 240. That's not enough alone.

Way 2: cut the prompt from 5,000 to 3,500 tokens. Then 1,000,000 ÷ 3,500 = 285. That's just enough.

With both: 1,200,000 ÷ 3,500 = 342 questions a minute. At 280 you'd use 82% of the limit, so it's still tight. A lookup path for simple questions would give you more air.

</details>

> **Mini-challenge:** A system has four layers. Each layer tries twice (one try and one retry). The model fails every call. How many calls does one question make? What if you leave only one layer with three tries?

<details><summary>Answer</summary>

Four layers with two tries: 2 × 2 × 2 × 2 = **16 calls**.

One layer with three tries: **3 calls**.

Small numbers in each layer look harmless. The product is what hits the model.

</details>

> **Mini-challenge:** A bank wants a semantic cache. Sort these questions into "share with all", "store for one customer" and "never store": (1) "What's the interest rate for savings?" (2) "What's my balance?" (3) "How do I block a card?" (4) "Block my card." (5) "Which documents do I still need to send?"

<details><summary>Answer</summary>

- **Share with all:** (1) and (3). They're the same for everybody. Put the rate version in the key for (1).
- **Store for one customer:** (5) is possible, with the customer ID and the version of the file list. Leaving it out is also fine.
- **Never store:** (2), because it changes all the time and is private. And (4), because it's an action. A stored answer would say "Your card is blocked" while nothing happened.

</details>

## Check your understanding

1. **Why did Suresh's test in October not find the problem?**

<details><summary>Answer</summary>

He sent short messages of about 60 tokens. A real question has 9,400 tokens. His test checked the request limit and the servers, but the real limit was in tokens. A load test must use real prompts, with real facts and history.

</details>

2. **Why did good answers fall from 231 to 190 a minute when more calls were sent?**

<details><summary>Answer</summary>

Refused calls also count towards the limit. So retries took places away from calls that could have worked. More pressure gave less result. This is called a retry storm.

</details>

3. **The two families asked exactly the same question. What information did the cache miss?**

<details><summary>Answer</summary>

Who was asking. The wedding ID was known to the service, but it wasn't part of the cache key. The words alone can never tell you whose hall is meant.

</details>

4. **Does streaming reduce the number of tokens?**

<details><summary>Answer</summary>

No. The model writes the same number of tokens. The user just sees the first words earlier, so the wait feels shorter. To save tokens, cut the prompt, shorten the answer or avoid the call.

</details>

5. **What happens if you put today's date in the first line of a long, fixed prompt?**

<details><summary>Answer</summary>

Prompt caching needs an identical start. With the date first, the start changes each day, or each second if you include the time. Then the provider can't reuse it. Put changing things, such as the date and the question, at the end.

</details>

6. **Why should the photo album job have its own lane?**

<details><summary>Answer</summary>

It used 18% of the token limit during the most urgent hour, and nobody needed its result that night. A lane with low priority lets it run when the system is quiet. A separate deployment or a token limit per caller would also protect the families.

</details>

7. **In the replay, what happens if the small model stops working?**

<details><summary>Answer</summary>

The large model can take all 450 calls a minute. That's 1.63 million tokens, or 54% of its limit of 3 million. So there's enough space. The team checked this on purpose. Many fallbacks fail because the second model is already full.

</details>

8. **A client has steady traffic that would use 60% of a provisioned block, day and night. With the story's prices, what do you advise?**

<details><summary>Answer</summary>

Provisioned capacity. The turning point is about 25%, and 60% is far above it. The client pays less and gets steady speed. Keep a pay-as-you-go deployment for spillover, and do the sum again with today's real prices.

</details>

## Key takeaways

- **Plan in tokens.** Questions a minute × tokens for each question, plus all other callers. Requests alone tell you very little.
- **Prompts grow quietly.** Put the tokens for each question on a dashboard, and test which parts really help.
- **Retries multiply.** One layer tries again, with a deadline, a random wait and a budget.
- **The best model call is the one you don't need.** 38% of the questions were simple lookups.
- **A cache key must name the owner and the version.** The same question can have 11,000 right answers.
- **A quick fix needs one calm question:** who can get hurt if this is wrong?
- **Give urgent work its own lane,** and decide in advance what people see when the model is full.

## What next?

- **Next:** [Chapter 3 · Fourteen bots, one bill](#aic-c03). Two very polite bots talk to each other for a whole weekend.
- **Deep dive:**
  - [The four ways a semantic cache hurts you](#rag-multimodal-latency/h-the-four-ways-a-semantic-cache-hurts-you)
  - [Prompt caching layout, visually](#azure-tokens-cost/h-prompt-caching-layout-visually)
  - [Model routing and cascading](#llmops-finops/h-model-routing-and-cascading)
  - [Load shedding and admission control](#sd-resilience/h-load-shedding-and-admission-control)
- **Questions for your team:**
  - If our traffic were three times higher tomorrow, which limit would we hit first?
  - Which of our stored answers could reach the wrong person, and how would we notice?
- **All chapters:** [Series map](#aic-story)

## Sources

- Microsoft Learn, quota, rate limits and 429 errors: https://learn.microsoft.com/azure/foundry/openai/how-to/quota
- Microsoft Learn, prompt caching: https://learn.microsoft.com/azure/foundry/openai/how-to/prompt-caching
- Microsoft Learn, spillover for provisioned deployments: https://learn.microsoft.com/en-us/azure/ai-services/openai/how-to/spillover-traffic-management
- Microsoft Learn, AI gateway in API Management: https://learn.microsoft.com/azure/api-management/genai-gateway-capabilities
- Google SRE book, handling overload: https://sre.google/sre-book/handling-overload/
