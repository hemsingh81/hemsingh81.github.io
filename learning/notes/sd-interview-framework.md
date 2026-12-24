---
title: The 45-minute system design interview
track: System Design
date: 2026-12-01
summary: A time-boxed framework for system design interviews, from clarifying requirements to deep dives, with a scoring rubric by level, a full mock interview on PulseStream's trending hashtags, the anti-patterns to avoid and a three-week prep plan.
---

Somebody stops you in the street and asks the way to the station. You explain it well: second left, over the bridge, then right. After a minute they say: "I'm on a bicycle, by the way."

You'd like that minute back. After this page, you can lead a 45-minute design interview in eight timed steps. And you have an answer ready when a question surprises you.

## Learning objectives

After reading this page, you'll be able to:

- Explain what an interviewer looks for at each level.
- Follow eight timed steps in a 45-minute interview.
- Lead the discussion and still follow the interviewer.
- Answer "what if" questions with options and trade-offs.

## In short

A system design interview is not a quiz with one right answer. It is **45 minutes where someone watches how you think**:

- Do you ask the right questions?
- Do you find the size of the problem with real numbers?
- Do you draw a sensible design?
- Do you go deep where it matters?
- Do you talk honestly about trade-offs and failure?

This page gives you:

- a step-by-step method with a time limit for each step;
- a scoring table for each job level;
- a full mock (practice) interview using PulseStream's "trending hashtags";
- the mistakes that make strong engineers fail;
- a three-week plan that uses every page in this section.

## Words you need

| Word | Simple meaning |
|---|---|
| Interviewer | The person who asks you the questions |
| Candidate | The person being interviewed (you) |
| Requirements | What the system must do, and how well |
| Trade-off | What you lose to get something else |
| Deep dive | A detailed look at one hard part |
| QPS | Queries (requests) per second |
| API | The set of calls that one program offers to another |
| Partition key | The field that decides where each piece of data is stored |
| Cache | A small, fast copy of data that is used often |
| Edge | Servers close to the user |
| Stale | Old; not updated yet |
| Deduplication | Removing repeated items |
| Hot key | One key that gets far more traffic than others |
| SLO | A reliability target |

## What interviewers actually assess

Imagine the interviewer with a score sheet with six boxes. They do not check if you chose the same database as they would. They check for **signals** (signs of skill).

| Signal | What they look for | The question in their head |
|---|---|---|
| **Requirements clarity** | You find out what to build, for whom, and how big, before you draw anything | "Would this person build the right thing?" |
| **Estimation** | Quick, sensible numbers that drive real decisions | "Can they tell 100 QPS from 100,000 QPS, and does it change their design?" |
| **Design** | A clean, working overall design with a clear flow of data | "Does this really work from start to end?" |
| **Trade-offs** | You name other options and say why you chose one | "Do they understand *why*, or are they repeating from memory?" |
| **Depth** | You can go deep on 2–3 hard parts (storage, consistency, hot keys, failure) | "Where does their knowledge stop?" |
| **Communication** | You lead the talk, think aloud, check with them and use their hints | "Would I enjoy designing with this person?" |

Meera and Amit interview for PulseStream. After one round, Amit looks at his sheet: "They chose another database than we did. Is that a minus?"

"They told us why, and what it costs," says Meera. "That's a plus, and in two boxes."

### The rubric by level

The rubric (scoring table) changes with the job level you apply for. For example, "How fresh must the list be?" is a good question at every level. A staff candidate may also ask: "What do users do with this list? Do they need all of it?"

| Signal | Mid-level (SDE II) | Senior | Staff / Principal |
|---|---|---|---|
| **Requirements** | Asks about main features and rough size | Separates what it does from how well it does it; names the hardest requirement | Questions the requirement itself; finds what the business really needs; cuts the scope firmly |
| **Estimation** | Gets QPS and storage about right with help | Estimates without being asked and uses numbers to choose parts | Estimates what **drives the cost** and the bottleneck; knows which numbers are weak |
| **Design** | A working design with standard parts | A solid design with caching, partitioning and async (background) work where needed | A design that can grow: version 1 now, version 2 at 10×, with a way to move between them |
| **Trade-offs** | Names one other option when asked | Compares 2–3 options with clear rules | Compares across cost, team, operations, risk and time |
| **Depth** | Good in one area | Deep in 2–3 areas: storage, consistency, scaling | Deep wherever the interviewer asks; sees knock-on effects |
| **Failure thinking** | Mentions replicas and retries | Designs for partial failure: timeouts, idempotency (safe to repeat), backpressure (telling senders to slow down) | Designs for a whole region failing, bad releases, misuse and recovery; talks about SLOs |
| **Communication** | Clear when guided | Leads the interview with a little help | Leads fully; teaches the interviewer something; manages time |

> **Aha!** For senior level and higher, **the interviewer's hints are also a test**. "Have you thought about what happens if that cache goes down?" is not small talk. It means "go deep here now". Strong candidates hear the hint, accept it and change direction: "Good point, let me look at that failure case."

## The time-boxed framework

**Time-boxed** means each step gets a fixed amount of time. There are eight steps from questions to summary.

> [!IMPORTANT]
> Don't start by drawing boxes. Ask questions first, so you design the right thing.

Forty-five minutes goes very fast. Give each step a time limit and watch the clock.

```mermaid
flowchart TB
  S1["1 · Clarify requirements<br/>~5 min"] --> S2["2 · Estimate<br/>~4 min"]
  S2 --> S3["3 · API design<br/>~3 min"]
  S3 --> S4["4 · Data model<br/>~4 min"]
  S4 --> S5["5 · High-level design<br/>~8 min"]
  S5 --> S6["6 · Deep dives, pick 2 or 3<br/>~15 min"]
  S6 --> S7["7 · Bottlenecks, failures, trade-offs<br/>~4 min"]
  S7 --> S8["8 · Wrap-up<br/>~2 min"]
```

The times are a guide, not a law. The interviewer may want to spend 25 minutes on one deep dive. Then follow them. That is where the score is.

### Step 1: Clarify requirements (~5 minutes)

Never start by drawing. Start by asking. You are looking for the **two or three requirements that decide the design**.

**Functional requirements** (what it does):
- Who are the users? What are the 3 most important actions?
- What is included in this interview, and what can we skip? (Login, payments and admin tools are usually left out.)
- Is it mostly reading or mostly writing?
- Any real-time needs (live updates, notifications)?

**Non-functional requirements** (how well it does it):
- **Scale:** daily active users, requests per second, data size, growth.
- **Latency:** what must feel instant? (p99 under 200 ms? under 1 second?)
- **Availability:** can it be down for a minute? Which parts are most important?
- **Consistency:** is old (stale) data OK? For how long? Which data must never be wrong?
- **Durability:** can we ever lose data? Which data?
- **Location and law:** users all over the world? Rules about where data must stay?
- **Cost:** any budget constraints?

Then **repeat the requirements** in one go. **Write them down** where the interviewer can see them. For example: "So: 100M DAU, mostly reads (100:1), p99 reads under 200 ms. The feed can be a few seconds old, posts must never be lost. Did I miss anything?"

> **Watch out!** Do not ask twenty questions in a row like a form. Ask questions whose answers **change your design**. "Should the trending list be per country?" changes the design. "What colour is the button?" does not.

### Step 2: Back-of-the-envelope estimates (~4 minutes)

Use round numbers and say your assumptions aloud. You need **rough size**, not exact numbers. See [Numbers every engineer should know](#sd-numbers) for the latency table and the conversions.

You will make these four estimates in almost every interview:
1. **QPS:** `DAU × actions per user per day ÷ 86,400`, then × 2–10 for peak.
2. **Storage:** `items per day × size × retention`.
3. **Bandwidth:** `QPS × response size`.
4. **Memory for cache:** the popular part × size (often "20% of data gets 80% of reads").

Then **use the numbers**: "That is ~50,000 reads per second at peak. That is too many for one database, so we need caching and replicas." An estimate that changes no decision was a waste of time.

### Step 3: API design (~3 minutes)

Define the 3–5 main operations. Choose a style and say why. For example: REST for public create, read, update and delete; gRPC between services; WebSockets/SSE for live updates.

```text
POST /v1/posts                  { text, mediaIds[] }           → { postId }
GET  /v1/feed?cursor=…&limit=20                                 → { items[], nextCursor }
GET  /v1/trending?region=IN&window=1h                           → { hashtags[] }
```

Mention **pagination** (returning results page by page; use a cursor, not an offset), **idempotency keys** (so a repeated write happens once) for important writes, and **rate limits**. One sentence each is enough.

### Step 4: Data model (~4 minutes)

List the main objects and their key fields. List the **access patterns** (how each is read). Choose storage for each. Say the **partition key** aloud, because size problems and hotspots come from it.

For example, you say: "I store posts by author."

The interviewer asks: "And if one author gets most of the readers?"

That's a good moment, not a bad one. You're talking about a hotspot before you've drawn a single box.

| Entity | Key fields | Main access pattern | Store | Partition key |
|---|---|---|---|---|
| Post | postId, authorId, text, createdAt | By id; by author newest first | Document DB | authorId (or postId) |
| Hashtag count | tag, window, count | Top-K per region per window | In-memory sorted sets | region + window |

### Step 5: High-level design (~8 minutes)

Draw the boxes and arrows for the **main read path and the main write path**. Keep it simple first: client → edge → gateway → services → data, plus background work where needed. Follow one request through it from start to end.

Say what you keep **simple on purpose** for now: "I will start with one region and add more regions if we have time."

### Step 6: Deep dives (~15 minutes)

This is where most of the score is. Choose the **2–3 hardest parts**, or follow the interviewer. Common deep dives:
- The **hot path** (busiest path): the operation that runs 100,000 times a second.
- **Storage and partitioning**: shard key, hotspots, rebalancing.
- **Consistency**: what can be old, what cannot, and how you make sure of it.
- **Fan-out or adding up**: feeds, counters, top-K (the K most popular items).
- **Failure**: what happens when X stops working.

For each: say the problem, give 2 options, choose one with a reason, and say what your choice costs.

For example: "Everybody likes the same post, and its counter is too busy. I can keep one counter, or 16 small ones and add them up. I take 16. The price is a total that's a few seconds old."

### Step 7: Bottlenecks, failure modes and trade-offs (~4 minutes)

Go through the design and look for:
- **Single points of failure.** What has no second copy?
- **Hotspots.** One celebrity, one hashtag, one shard.
- **Overload.** Retry storms, thundering herds (many requests at once), slow services that you depend on (see [Chapter 8](#sd-resilience)).
- **Times when data can be lost.** Copying to replicas later (async), caches used as the only true copy.
- **Cost.** The one part that makes most of the bill.

### Step 8: Wrap-up (~2 minutes)

Sum up in 30 seconds: "Here is the design, here is why, and here is what I would do next with more time." Name many regions, abuse detection (finding misuse), and a check of exact vs rough counting. Ending with **what you would improve** shows good judgement.

## A full mock interview: PulseStream's trending hashtags

A **mock interview** is a practice interview. Here is a full one of 45 minutes, made shorter. **I** is the interviewer; **C** is the candidate.

Don't only read it. Cover each answer of **C** with your hand and say your own first.

### Minutes 0–5: requirements

> **I:** Design the "Trending hashtags" feature for PulseStream. Users see the top trending hashtags.
>
> **C:** Let me make sure I build the right thing. Is trending for the whole world, or for each country or region?
>
> **I:** Per country, plus a global list.
>
> **C:** Over what time period? "Most used in the last hour" works very differently from "today".
>
> **I:** Last hour, and last 24 hours.
>
> **C:** How fresh must the list be? Updated every second, or every minute or two?
>
> **I:** Within about a minute is fine.
>
> **C:** Do we count every use the same? Or should one user posting the same tag 500 times count once? And do we need spam protection?
>
> **I:** Good question. One user should count once per tag per time window. Assume a simple bot filter already exists before this.
>
> **C:** How many items in the list? Top 10?
>
> **I:** Top 10, maybe top 50 later.
>
> **C:** And do you want exact counts, or is "about the top 10" OK? It changes the design a lot.
>
> **I:** The order should be right for tags that are clearly trending. Small mistakes near the bottom are fine.
>
> **C:** Let me repeat it. Top 10 hashtags per country and for the world, over 1-hour and 24-hour windows. Updated within a minute. One count per user per tag per window. Rough counting is OK for the many rare tags. Reads must be fast, because this is on the home screen. Right?
>
> **I:** Yes.

**Why this scores well:** the candidate found the three requirements that decide the design: **time windows**, **freshness** (how new the data is) and **exact vs rough**. They asked about removing duplicates, which most candidates miss.

### Minutes 5–9: estimates

> **C:** Let me find the size. 100M DAU. Say 20M posts a day and 500M comments a day. Say \~30% of posts and \~5% of comments have hashtags, with 2 tags each on average: (6M + 25M) × 2 ≈ **60M hashtag events a day**. That is 60M ÷ 86,400 ≈ **700 events a second** on average. Peaks around big Drops could be 10×. So I will design for **\~10,000 events a second**.
>
> Reads: the trending box loads with the home screen. Say 100M DAU × 10 home screen loads a day = 1 billion reads a day ≈ **12,000 reads a second**, with peaks around **50,000–100,000**. But it is the **same small list** for everyone in a country. So it is very easy to cache.
>
> Different hashtags: maybe 5–10 million different tags a day, mostly used once or twice. There are a huge number of rare tags (the "long tail").
>
> **C:** So writes are not large. Reads are high but very easy to cache. The hard part is **finding the top-K over sliding time windows across millions of different tags**, and counting each user once.

**Why this scores well:** the numbers at once showed the candidate where the hard part is, and where it is not.

Amit reads the notes later and stops at the second number: "100,000 reads a second! Isn't that the hard part?"

"It's one small list for a whole country," says Meera. "A copy at the edge can answer that. Look at the third number."

Each number leads to its own decision:

```mermaid
flowchart TB
  w["About 60M hashtag events a day<br/>700 a second, design for 10,000"] -->|"modest writes"| d1["One event stream<br/>partitioned by tag"]
  r["About 1 billion reads a day<br/>peaks of 50,000 to 100,000 a second"] -->|"same list per country"| d2["Edge cache absorbs reads<br/>the API sees a few hundred a second"]
  t["5 to 10 million distinct tags a day<br/>mostly used once or twice"] -->|"huge long tail"| d3["The real problem<br/>top-K over sliding windows"]
```

### Minutes 9–12: API

> **C:** One read API for apps:
> `GET /v1/trending?scope=IN&window=1h` → `{ generatedAt, items: [{ tag, score, rank }] }`
> The write side is internal (only for our own services). When posts and comments are created, the services send a `HashtagUsed` event `{ tag, userId, postId, country, timestamp }`. Apps get no new write API.

### Minutes 12–16: data model

> **C:**
> - **Event stream:** `HashtagUsed` events, partitioned by **tag**, so one tag's counts are computed in one place.
> - **Duplicate check data:** for each (tag, window, user), a "seen" mark with a TTL (expiry time) equal to the window.
> - **Counts:** for each (scope, window, tag) → count. A scope is one country or the whole world.
> - **Result:** for each (scope, window) → the top-50 list, made in advance. That is very small: 250 scopes × 2 windows × 50 entries.

### Minutes 16–24: high-level design

```mermaid
flowchart TB
  PS["Post and comment services"] -->|"HashtagUsed events"| EH["Event stream<br/>partitioned by tag"]
  EH --> SP["Stream processor<br/>remove duplicates, count per window"]
  SP --> TK["Top-K aggregator<br/>per country and global"]
  TK --> RS["Results store<br/>top-50 per scope and window"]
  C["Mobile app"] --> CDN["Edge cache<br/>TTL 30 s"]
  CDN --> API["Trending API"]
  API --> RS
```

> **C:** Write path: services send events to a stream (on Azure, Event Hubs). A stream processor handles the events as they arrive. It can be Azure Stream Analytics, Spark Structured Streaming on Databricks, or our own consumers. It does three things:
>
> - removes duplicate (user, tag, window) events;
> - keeps counts per tag per country for each time window;
> - every 30 seconds, sends out the top candidates.
>
> Then an aggregator (a part that adds results together) joins the candidates from all partitions into the true top-50 for each scope. It writes them to a results store, for example Redis sorted sets.
>
> Read path: the app calls the Trending API, which sits behind the edge cache with a 30-second TTL. Everyone in India sees the same list, so the CDN answers almost all of the 100,000 reads a second. The API itself may get only a few hundred requests a second.

For example, Raju opens the app in Pune. His list was made at most 30 seconds ago, and it lay in the edge cache for at most 30 seconds. So it's about a minute old, as the interviewer asked. And nobody had to count anything while Raju was waiting.

### Minutes 24–39: deep dives

> **I:** Let's look more at the counting. You said "windowed counts". How do you do a sliding 1-hour window (always the last 60 minutes) over millions of tags?
>
> **C:** Two options.
>
> - **Exact sliding windows**: keep every event for an hour and count. It is accurate, but uses a lot of memory with millions of different tags.
> - **Hopping windows with buckets** (the window moves in small steps): split the hour into 60 one-minute buckets per tag. Each minute, add the newest bucket and subtract the one that left the window.
>
> That is 60 small counters per active tag, which is much cheaper. "Within a minute" freshness matches our requirement exactly. I would choose buckets.
>
> For 24 hours: 24 one-hour buckets per tag, built from the minute buckets.
>
> **I:** There are millions of different tags, and most are used once. Do you keep counters for all of them?
>
> **C:** That is the long-tail problem. I use two methods.
>
> - First, a **Count-Min Sketch**. It is a fixed-size table of counters with several hash functions. It estimates any tag's count with a constant amount of memory. It can count too high, never too low. The table size limits the error.
> - Second, a **heavy-hitters heap** (a list of the most used tags). I keep exact counters only for tags whose estimate passes a set level. I also keep a min-heap (the smallest item is on top) of the current top-K.
>
> A tag used twice never gets an exact counter. You said small errors at the bottom are fine, so this fits very well.

Follow a tag that was used only twice. It stops at the first question:

```mermaid
flowchart TB
  ev["HashtagUsed event"] --> cms["Add to the Count-Min Sketch<br/>fixed memory, may over-count"]
  cms --> est{"Estimate above<br/>the threshold?"}
  est -->|"no, long tail"| skip["No exact counter<br/>a tag used twice stays here"]
  est -->|"yes"| exact["Exact counter for the tag"]
  exact --> heap["Min-heap of the current top-K"]
  heap -->|"every 30 s"| out["Top candidates<br/>to the aggregator"]
```

> **I:** You partition by tag. What happens when one hashtag suddenly gets very popular? Say #AnushkaDrop gets 40% of all events.
>
> **C:** Then one stream partition gets 40% of the load. This is a common "hot key" problem. The fix is **counting in two stages**.
>
> - In stage one, I add a random number to the key (a **salted key**): tag + random 0–15. So #AnushkaDrop spreads over 16 partitions.
> - Each one sends its part count every few seconds.
> - Stage two is partitioned by the real tag. It adds the 16 part counts.
>
> That is cheap, because it is 16 numbers, not millions of events.

The two stages as a picture:

```mermaid
flowchart LR
  ev["AnushkaDrop events<br/>40% of all traffic"] --> salt["Salt the key<br/>tag + random 0 to 15"]
  salt --> p1["Partition 0<br/>partial count"]
  salt --> p2["Partitions 1 to 14<br/>partial counts"]
  salt --> p3["Partition 15<br/>partial count"]
  p1 --> sum["Stage 2, keyed by the real tag<br/>sums 16 numbers"]
  p2 --> sum
  p3 --> sum
  sum --> topk["Top-K per scope"]
```

> **I:** And removing duplicate users?
>
> **C:** To do it exactly, we must remember every (user, tag) pair for the window. For popular tags, that is tens of millions of pairs. There are two options:
>
> - a set per tag with a TTL (exact, but uses a lot of memory);
> - a **probabilistic structure** (gives a close answer, not an exact one). A HyperLogLog per (tag, bucket) gives a rough count of **different users**. That is exactly what we want to rank by.
>
> HyperLogLog uses about 12 KB per counter, however many users there are, with about 1% error. Redis supports it. So the score becomes "different users per tag per window", and duplicates are already removed.
>
> **I:** Nice. Last one: the stream processor crashes. What happens?
>
> **C:** The stream keeps the events (for at least a day). The processor saves **checkpoints** (its position and its data) as it works. After a restart, it continues from the last checkpoint and reads a few seconds of events again.
>
> - Reading them again could count those seconds twice.
> - HyperLogLog does not change when the same user is added again, so it protects us.
> - For simple counters, I would save the checkpoint and the count in one step, or accept a very small extra count.
>
> While this happens, users still see the last published list. It is a little old, which is much better than an empty box. I would send an alert if `generatedAt` is older than 3 minutes.

### Minutes 39–43: bottlenecks and trade-offs

> **C:** Things I'd watch:
> - **Freshness vs cost:** updating every 30 seconds is cheap. Updating every second would cost much more, with little value to users.
> - **Misuse:** groups can work together to push a trend. Counting different users helps, and later we would add a trust score per account.
> - **Accuracy:** sketches can count rare tags too high. This only matters near the cut-off. We could check the top-50 candidates with exact counters.
> - **Single region:** if the stream's region fails, trending gets old but the app still works. For a feature that is not critical, that is an acceptable loss of quality.

Nobody had asked about misuse or a lost region. "They attack their own design," Amit writes on his sheet. "Now I have no questions left."

### Minutes 43–45: wrap-up

> **C:** Summary: events go into a stream partitioned by tag, with salting for hot tags. A two-stage processor keeps per-minute buckets and uses HyperLogLog to count different users. An aggregator writes top-50 lists to Redis every 30 seconds. The edge cache serves reads. With more time, I would add speed scoring (trending means *growing*, not only *big*), processing inside each region for data rules, and protection against misuse.

### The scorecard

| Signal | Rating | Why |
|---|---|---|
| Requirements | Strong | Found windows, freshness, rough vs exact and duplicates |
| Estimation | Strong | Numbers drove the design (cache handles reads; long tail is the hard part) |
| Design | Strong | Clean write and read paths; results made in advance |
| Trade-offs | Strong | Exact vs buckets; sketches; freshness vs cost |
| Depth | Strong | Count-Min Sketch, heavy hitters, salting, HyperLogLog, checkpoints |
| Failure | Good | Recovers after a crash and still shows old data; could add more regions |
| Communication | Strong | Led the interview, repeated requirements back, followed every hint |

**Result: hire at senior level; strong sign of staff level.** For a clear staff result, the candidate could have raised the product question "speed of growth, not total count" earlier. They could also have compared the cost of this pipeline with a simpler batch job (a job that runs now and then).

## Driving vs being driven

A strong candidate **leads** the interview. They set the plan, say when they move on, and watch the time. For example: "The overall design is clear now. I would like to go deep on the counting. Is that OK?"

But leading does not mean ignoring the interviewer. The best steps:

1. **Suggest:** "I suggest we look at X next."
2. **Check:** "Or is there an area you want to focus on?"
3. **Follow:** if they change direction, go with them at once and politely.

For example, you want to talk about counting, and they ask about spam. "Good, spam first," you say. "After that, I'd like to come back to the counting." You follow them, and you still have a plan.

If you are stuck, **think aloud**. "I am comparing two options here: A, which is simpler but has this problem, and B…" Silence gets zero. Thinking aloud gets points even if you do not reach the answer.

## Handling "what if…" follow-ups

The follow-up questions decide your level. This pattern works every time:

1. **Repeat the case** in one sentence, so you both understand it.
2. **Name the effect:** what breaks, and for whom?
3. **Give two options**, with their costs.
4. **Choose one**, and say what you would monitor.

Take this one: "What if the cache cluster goes down?"

A first answer is often: "Then we start it again."

The interviewer waits a moment. "And until it's back, what do the users see?"

Now the same question with the four steps:

> "All reads would then go to the API and the results store. At 100,000 requests a second, the store would be overloaded. So it would stop working, not only slow down.
>
> - Option one: serve a fixed backup list from the edge, a few minutes old.
> - Option two: request coalescing (joining the same requests) in the API. One request per scope refreshes the data while the others wait.
>
> I would do both: the edge backup so users still get a list, and coalescing to protect the store. I would also alert if the edge cache hit ratio (share of requests it answers) drops below 95%."

## Anti-patterns that sink strong engineers

An **anti-pattern** is a common habit that causes harm. Good engineers have them too, and most of all when they're nervous. Read the second column first and be honest: which one is yours?

| Anti-pattern | What it looks like | Why it hurts | Do this instead |
|---|---|---|---|
| **Jumping to boxes** | Drawing Kafka and Redis in minute one | You design before you know the problem | Spend 5 minutes on requirements first |
| **Buzzword soup** (many trendy names) | "We'll use microservices, Kubernetes, Kafka, GraphQL and a service mesh" | Shows memory, not judgement | Add each part only to solve a problem you stated |
| **No numbers** | "It needs to scale" | You cannot explain any choice | Estimate QPS, storage and the hot path; use them |
| **Ignoring failure** | A design where nothing ever breaks | Real systems fail all the time | Go through the design asking "what if this stops?" |
| **Over-engineering** (building too much) | Many active regions for an internal tool with 1,000 users | Shows poor cost judgement | Design for the size given; explain how it would grow |
| **One true answer** | Defending a choice as "obviously right" | Interviewers want trade-offs | "I would choose X because…, and the cost is…" |
| **Monologue** (only you talk) | 20 minutes without checking with them | You miss hints and run out of time | Check with them at every new step |
| **Deep dive too early** | 15 minutes on a database index before any design exists | No full picture | Overall design first, then detail |
| **Ignoring the hint** | Interviewer asks about hot keys; candidate continues with login | You missed the most important signal | Change at once to what they asked |

## Talking about Azure without sounding vendor-locked

> [!TIP]
> Say the idea first, the Azure product second and another option third.

You will often interview at companies that use other clouds, or with people who care about ideas, not products.

Sooner or later somebody says: "We don't use Azure here. What's left of your design?" With this kind of answer, everything is left:

> "I need a log of events that is saved safely, split into partitions, and can be read again. On Azure, that is **Event Hubs**, which also works with the Kafka protocol. Elsewhere it is Kafka itself or Kinesis. The design only assumes a 'partitioned log with consumer offsets'."

Learn the first two columns well. The third one helps you when the company uses another cloud:

| Concept | Azure | Common equivalents |
|---|---|---|
| Global HTTP edge entry, CDN, WAF | Front Door | CloudFront + WAF, Cloud CDN + Cloud Armor, Cloudflare |
| L4 load balancer | Azure Load Balancer | NLB, Cloud Load Balancing (TCP) |
| L7 load balancer | Application Gateway | ALB, HTTP(S) Load Balancing |
| API gateway | API Management | API Gateway, Apigee, Kong |
| Partitioned event log | Event Hubs (Kafka endpoint) | Kafka, Kinesis, Pub/Sub |
| Message queue with DLQ | Service Bus | SQS, RabbitMQ, Pub/Sub |
| Globally distributed NoSQL | Cosmos DB | DynamoDB global tables, Spanner (relational), Cassandra |
| Managed relational at scale | Azure SQL Hyperscale | Aurora, AlloyDB, Cloud SQL |
| In-memory cache | Azure Managed Redis | ElastiCache, Memorystore |
| Object storage | Blob Storage | S3, GCS |
| Search | Azure AI Search | OpenSearch/Elasticsearch |
| Stream processing | Stream Analytics, Databricks | Kinesis Analytics/Flink, Dataflow |

> **Aha!** Name the managed service you would really use, and give a reason. This scores better than plain boxes. "Cosmos DB, because we need writes in many regions and we can tune consistency" shows real experience. But you must also be able to explain what it does inside.

## Every classic question has one "make-or-break" deep dive

Most interview problems look different, but each one depends on **one main difficulty**. Find it early and spend your deep-dive time there. For example, a chat app also needs a login, profiles and pictures. But nobody loses this interview because of the profile picture. They lose it when two messages arrive in the wrong order.

| Classic question | The make-or-break deep dive | The trap most candidates fall into | Read |
|---|---|---|---|
| URL shortener | Making short, unique IDs at large size without one counter that everything waits for | Hashing long URLs and ignoring collisions (two URLs getting the same code) | [Case study 1](#sd-case-url-shortener), [Ch 9](#sd-coordination) |
| Rate limiter | The method, and keeping counts the same across many gateway servers | Each server counts alone, so users get several times their limit | [Case study 1](#sd-case-url-shortener), [Ch 8](#sd-resilience) |
| Flash sale | Many buyers for the same stock: never sell too much when they all come at once | Lowering one counter in a database row with 1M buyers at the same time | [Case study 2](#sd-case-flash-sale) |
| News feed | Fan-out on write vs read, and the celebrity problem | Pushing a celebrity's post into 40M feeds while the user waits | [Case study 3](#sd-case-news-feed) |
| Chat | Message order, delivery receipts and managing connections | Treating chat as asking again and again (polling) | [Case study 4](#sd-case-chat) |
| Video platform | The upload and conversion pipeline, and CDN delivery cost | Sending uploads through the API servers | [Case study 5](#sd-case-video) |
| Nearby search | Indexing by location: geohash, quadtree or a database geo-index | Checking every store and calculating each distance | [Case study 6](#sd-case-proximity) |
| Key-value store | Partitioning, replication and consistency (quorums) | Saying only "it's replicated" with no detail | [Ch 4](#sd-replication-sharding), [Ch 7](#sd-consistency) |
| Distributed cache | Removing old items, stampedes and invalidation (removing outdated data) | "Just add Redis" with no plan for failure | [Ch 6](#sd-caching) |
| Search / typeahead (suggestions while typing) | Inverted indexes, ranking and structures for word beginnings | `LIKE '%term%'` on the main database | [Ch 10](#sd-data-pipelines) |
| Global system of any kind | RPO/RTO per feature and handling conflicts | "All regions are active, so we lose no data" | [Ch 11](#sd-multi-region) |

> **Mini-challenge:** cover the middle column. For each question, say the make-or-break deep dive aloud before you look. If you can do all eleven, you are well prepared.

## A reusable answer template

Copy this into your notes. Practise filling it in for any problem. Look for the arrow under ESTIMATES. If you can't finish that line, your numbers haven't decided anything yet.

```text
1. REQUIREMENTS
   Functional (top 3):      ...
   Out of scope:            ...
   Scale:                   DAU ..., read:write ..., data size ..., growth ...
   Latency:                 p99 ... for ...
   Availability:            ... (critical paths: ...)
   Consistency:             strong for ..., eventual (≤ ... s) for ...
   Durability:              never lose ...
   Geography / compliance:  ...

2. ESTIMATES
   Write QPS: ... avg, ... peak     Read QPS: ... avg, ... peak
   Storage: ... per day × ... retention = ...
   Bandwidth: ...                   Cache memory: ...
   → So the design needs: ...

3. API
   ...

4. DATA MODEL
   Entity | key fields | access pattern | store | partition key

5. HIGH-LEVEL DESIGN
   Write path: ...
   Read path:  ...

6. DEEP DIVES (2–3)
   Problem → option A vs B → choice → cost of the choice

7. BOTTLENECKS & FAILURES
   SPOFs: ...   Hotspots: ...   Overload: ...   Data-loss windows: ...   Cost driver: ...

8. WRAP-UP
   Summary in 3 sentences. Next steps: ...
```

## A three-week preparation plan

Fifteen to thirty minutes on weekdays, longer at weekends. Each week ends with a timed mock interview, spoken aloud.

"I don't know anybody who can play the interviewer," you may say. A friend who knows nothing about computers can do it. They need only two questions: "Why?" and "What if that breaks?"

**Week 1: the building blocks**

| Day | Read | Practise |
|---|---|---|
| 1 | [The PulseStream story](#sd-story), [Numbers every engineer should know](#sd-numbers) | Estimate QPS and storage for three apps you use daily |
| 2 | [Ch 1 · Networking, DNS, CDNs and the edge](#sd-networking) | Explain "what happens when you type a URL" in 3 minutes |
| 3 | [Ch 2 · Load balancers, proxies and gateways](#sd-load-balancing) | Compare L4 vs L7 out loud |
| 4 | [Ch 3 · Scaling out and statelessness](#sd-scaling) | Find the state in a design and move it out |
| 5 | [Ch 4 · Replication, partitioning and sharding](#sd-replication-sharding) | Choose shard keys for 3 data models |
| 6 | [Ch 5 · SQL vs NoSQL and storage engines](#sd-storage-engines), [Ch 6 · Distributed caching](#sd-caching) | Explain B-tree vs LSM-tree with a drawing |
| 7 | [Interview Tier 1](#sd-interview-tier1) | **Mock 1:** [URL shortener](#sd-case-url-shortener), timed |

**Week 2: distributed systems**

| Day | Read | Practise |
|---|---|---|
| 8 | [Ch 7 · CAP, PACELC and consistency models](#sd-consistency) | Pick a consistency level for 5 features and justify each |
| 9 | [Ch 8 · Rate limiting and fault tolerance](#sd-resilience) | Code a token bucket from memory |
| 10 | [Ch 9 · IDs, locks, consensus and clocks](#sd-coordination) | Explain Raft leader election in 2 minutes |
| 11 | [Ch 10 · Blobs, search and data pipelines](#sd-data-pipelines) | Design a chunked upload flow |
| 12 | [Ch 11 · Multi-region and disaster recovery](#sd-multi-region) | Write RPO/RTO for 5 features |
| 13 | [Interview Tier 2](#sd-interview-tier2) | Answer 5 questions out loud, with follow-ups |
| 14 | [Case study 2 · Global flash-sale checkout](#sd-case-flash-sale) | **Mock 2:** flash sale, timed |

**Week 3: full designs and the staff level**

| Day | Read | Practise |
|---|---|---|
| 15 | [Case study 3 · Notifications and news feed](#sd-case-news-feed) | Fan-out on write vs read, with a celebrity |
| 16 | [Case study 4 · Chat and presence](#sd-case-chat) | Delivery receipts and ordering |
| 17 | [Case study 5 · Video upload and streaming](#sd-case-video) | Transcoding pipeline and costs |
| 18 | [Case study 6 · Proximity search](#sd-case-proximity) | Geohash vs quadtree |
| 19 | [Interview Tier 3](#sd-interview-tier3) | 3 staff-level questions, with every follow-up |
| 20 | This page, again | Fill the template for a problem you've never seen |
| 21 | Rest, then one final mock | **Mock 3:** a random case study, with a friend playing interviewer |

> **Try this yourself:** record your mock interviews (sound is enough). Listen once. You will hear the long silences, the requirements you skipped and the "um, so basically" habits. You never notice these while speaking. One listen is worth five more practice runs.

## Check your knowledge

**1. What should you do before you draw any boxes?**

<details><summary>Show answer</summary>

Ask questions to find the requirements. Look for the two or three requirements that decide the design.

</details>

**2. Which step gets the most time in the 45 minutes?**

<details><summary>Show answer</summary>

The deep dives, at about 15 minutes. You choose two or three of the hardest parts, or follow the interviewer.

</details>

**3. How do you answer a "what if" follow-up?**

<details><summary>Show answer</summary>

Repeat the case and name its effect. Then give two options with their costs, choose one and say what you would monitor.

</details>

## Summary

- The interviewer scores how you think, not whether you pick the same database.
- Ask about requirements first, then estimate the size.
- Keep to the time limits, and give the deep dives the most time.
- Lead the discussion, but follow when the interviewer wants another area.
- Name the idea first, then the Azure product, then another option.

## Next steps

- [Numbers every engineer should know](#sd-numbers)
- [Interview bank · Tier 1, core building blocks](#sd-interview-tier1)

## Sources

- Alex Xu, *System Design Interview: An Insider's Guide* (volume 1) and Alex Xu & Sahn Lam (volume 2): the four-step interview framework and case studies.
- Martin Kleppmann, *Designing Data-Intensive Applications*: the foundations behind every deep dive.
- Jeff Dean, "Numbers Everyone Should Know" (latency numbers, popularised from his talks).
- Graham Cormode and S. Muthukrishnan, "An Improved Data Stream Summary: The Count-Min Sketch and its Applications" (2005).
- Philippe Flajolet et al., "HyperLogLog: the analysis of a near-optimal cardinality estimation algorithm" (2007).
- Microsoft Learn: Azure Event Hubs, Azure Stream Analytics windowing functions (tumbling, hopping, sliding, session), Azure Managed Redis data types (sorted sets, HyperLogLog).
- Microsoft Learn: Azure Architecture Center, "Architecture styles" and the Well-Architected Framework (for naming trade-offs consistently).
