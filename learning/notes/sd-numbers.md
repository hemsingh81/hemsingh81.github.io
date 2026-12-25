---
title: Numbers every engineer should know
track: System Design
date: 2026-12-01
summary: Latency numbers, powers of two, availability nines, Little's Law and a step-by-step back-of-the-envelope method, with four fully worked PulseStream estimates and an Azure capacity-planning toolkit.
---

How many requests will your app get in its busiest second? You don't need the exact answer. But is it ten, or ten thousand? If you can't say, every plan sounds good. After this page, you can work it out with paper and a pen, in a few minutes, before anybody buys or builds something.

## Learning objectives

After reading this page, you'll be able to:

- Compare the speed of memory, disk and network.
- Turn daily traffic into requests per second.
- Explain availability targets and how parts combine.
- Use Little's Law to size a system.
- Estimate traffic, storage and capacity step by step.

## In short

When we design a system, we argue about **numbers**:

- How many requests?
- How much data?
- How long does each step take?
- How much downtime (time when it does not work) is acceptable?

You do not need exact numbers. You need the **right order of magnitude** (roughly how big: tens, thousands or millions). You need it fast, on a whiteboard.

This page gives you the numbers to remember, a method for estimates, and four worked PulseStream estimates. You can copy them in any interview or design review.

> **Related tracks:** [Databases in Depth: Database internals and latency cheat sheet](#db-cheatsheet); [Observability and SRE: SRE and KQL cheat sheet](#sre-cheatsheet).

## Words you need

| Word | Simple meaning |
|---|---|
| Estimate | A quick, rough calculation |
| Latency | How long one request takes |
| QPS | Queries (requests) per second |
| Peak | The busiest time |
| DAU | Daily active users: people who use the app in one day |
| Availability | The share of time that the system works |
| Round trip | A message goes there and an answer comes back |
| Cache | A small, fast copy of data that is used often |
| Bandwidth | How much data moves each second |
| Ingress / egress | Data coming in / data going out |
| Concurrency | How many things happen at the same time |
| Fan-out | One event is sent to many receivers |
| Replica | A second copy of data or a server |
| Bottleneck | The one part that slows everything else |

## The hook: Meera's napkin

It is 4 p.m. on Friday, the day after the launch-week failure (see [the PulseStream story](#sd-story)). The Pune office still smells of last night's pizza. The whiteboard still says "WHY 100%??" in Amit's handwriting. Priya has agreed to go live again on Saturday. Rajesh has already told 40,000 sneaker collectors.

Amit has a plan. "Let's move to Kubernetes. Let's put the database on its own group of servers. Let's add Kafka for comments and a Redis cluster for everything."

Meera does not say no. She takes a paper napkin and a pen. "Before we buy anything, tell me the numbers. How many viewers on Saturday?"

"Maybe 20,000?" says Rajesh.

"How often does each browser ask for new comments?"

"Every second," says Amit. "That is what broke us."

Meera writes: **20,000 viewers × 1 request per second = 20,000 requests per second.**

"And how many comments do people actually *write*?"

You check the logs from Thursday. "About one comment per hundred viewers per minute."

Meera writes: **20,000 ÷ 100 = 200 comments per minute ≈ 3–4 comments per second.**

She draws a circle around the two numbers. "So we do 20,000 reads every second to deliver **4 new things every second**. That is not a scaling problem. It is a design problem. The server should *push* (send) new comments. The browsers should not ask 20,000 times a second. Then we send about one message per second to each viewer, in groups. One good server can keep that many connections open."

Amit looks at the napkin. "So we do not need Kubernetes on Saturday."

"Not on Saturday," says Meera. "We need three changes, and we have one day:

- **push instead of poll** (the server sends; the browser does not keep asking);
- the database on its own disk;
- the videos on another disk, away from the database."

Saturday's stream had 23,000 viewers. Nothing failed.

The same napkin again, without the tomato sauce:

```mermaid
flowchart TB
  V["20,000 viewers on Saturday"] --> POLL["Each browser polls every second<br/>20,000 reads per second"]
  V --> W["About 1 comment per 100 viewers per minute<br/>3 to 4 new comments per second"]
  POLL --> R{"20,000 reads a second<br/>to deliver 4 new things?"}
  W --> R
  R -->|"a design problem, not a scaling problem"| FIX["Push instead of poll<br/>database on its own disk<br/>videos on another disk"]
  FIX --> SAT["Saturday: 23,000 viewers<br/>nothing fell over"]
```

> **Aha!** Ten minutes of simple maths saved a month of setup work. **An estimate does not need to be exact. It needs to find the one number that changes the decision.** Here, it was the ratio: 20,000 reads per second for 4 writes per second. That ratio showed that the method was wrong. It did not show a need for more servers.

## Latency numbers every engineer should know

**Latency** is the time you wait for something to finish. Don't learn the exact values. Look how big the jump is from one group of rows to the next.

> [!IMPORTANT]
> These numbers are rough sizes. Measure your own system before you rely on them.

These numbers come from a famous list. **Jeff Dean** at Google and **Peter Norvig** made it popular. Here they are updated for modern hardware.

- Treat them as **rough sizes**, not exact rules.
- Real values depend on hardware, load and distance. So **measure your own** before you rely on them.
- What matters is the **ratios** (how much bigger one is than another).
- Memory (RAM) is about 100× slower than an L1 cache hit (the tiny memory inside the chip).
- A round trip inside a datacentre is thousands of times slower than memory.
- Crossing an ocean is hundreds of times slower again.

**In plain English:** every request is a chain of waits: for the chip, memory, disk and network. These numbers tell you about how long each wait is. So you can see which wait will be the biggest before you build.

| Operation | Approximate time | Order of magnitude | Notes |
|---|---|---|---|
| L1 cache reference | \~1 ns | 10⁰ ns | On-chip, tiny |
| Branch mispredict | \~3–5 ns | 10⁰ ns | |
| L2 cache reference | \~4 ns | 10⁰ ns | |
| L3 cache reference | \~10–40 ns | 10¹ ns | Shared across cores |
| Main memory (RAM) reference | \~100 ns | 10² ns | About 100× L1 |
| Send 1 KB over a 10 Gbps network | \~1 µs | 10³ ns | Only the time to put the bits on the wire |
| Read 4 KB at random from an NVMe SSD | \~20–100 µs | 10⁴–10⁵ ns | Older SATA SSDs: \~100–150 µs |
| Read 1 MB sequentially from memory | \~tens of µs | 10⁴ ns | Limited by memory speed |
| Read 1 MB sequentially from NVMe SSD | \~0.2–1 ms | 10⁵–10⁶ ns | A few GB/s |
| Round trip within one datacentre | \~0.5 ms | 10⁵ ns | Same building, same network |
| Round trip between availability zones (separate buildings) in one Azure region | under \~2 ms | 10⁶ ns | Microsoft designs zones for a round trip of less than about 2 ms |
| Disk (HDD) seek | \~2–10 ms | 10⁶–10⁷ ns | Spinning disks: avoid for random reads |
| Read 1 MB sequentially from an HDD | \~5–10 ms | 10⁷ ns | Plus the seek |
| DNS lookup, not cached | \~20–120 ms | 10⁷–10⁸ ns | Cached: near zero |
| Round trip between Azure regions on the same continent | \~10–70 ms | 10⁷ ns | Depends on distance |
| Round trip between continents | \~80–300 ms | 10⁸ ns | Speed of light in fibre cable, plus routing |
| TLS + TCP connection setup to a far server | 1–3 round trips | | This is why reusing connections and ending them near the user matter ([Ch 1](#sd-networking)) |

> **Watch out!** Microsoft publishes measured **round-trip times between Azure regions** on Microsoft Learn ("Azure network round-trip latency statistics"). If your design depends on time between regions, look up the two regions you use. "Same continent" can mean 15 ms (two regions in Western Europe) or 70 ms (east and west coasts of the US).

#### Each number, made memorable

You remember a number when you can picture it and use it. You must also know when to stop trusting it. Each row below shows what it feels like, a worked estimate, and when it stops being true. The estimates are illustrative (examples only) unless the page already gives them.

| Number | Feels like | Worked estimate | Stops being true when |
|---|---|---|---|
| **L1 hit, \~1 ns** | The pen already in your hand | Adding a million numbers that are in cache takes around a millisecond | The data is bigger than the core's small L1. Or two cores keep writing the same cache line (false sharing). |
| **Branch mispredict, \~3–5 ns** (the chip guesses wrong at an `if`) | Taking the wrong road and turning back | An `if` that is hard to guess, over a million random values, can cost a few extra milliseconds. Sorted data costs almost nothing. | The pattern is easy to guess, or the code has no branches |
| **RAM, \~100 ns** | A book from the shelf across the room | Walking a linked list of a million nodes ≈ 1M × 100 ns = **100 ms**. Reading an array of a million items takes a few ms, because the chip reads ahead. | You read in order (reading ahead hides the wait), or the memory belongs to another CPU chip (slower) |
| **1 KB on 10 Gbps, \~1 µs** | The time to *post* a letter, not to deliver it | 10,000 messages of one KB = 10 ms of wire time. The extra work for each message costs much more. | The link is slower (1 Gbps is 8 µs). It never includes the round trip, which is \~500× longer. |
| **NVMe random 4 KB, \~20–100 µs** (a fast disk) | Getting a file from the cabinet down the corridor | A query needs 200 random page reads that are not in memory ≈ 200 × 100 µs = **20 ms** | The disk is busy (requests wait in a queue), or it is a cloud disk over the network, often nearer a millisecond (check your disk type) |
| **1 MB sequential from RAM, tens of µs** | Turning quickly through a book in your hands | Reading a 1 GB table in memory ≈ 1,000 × \~30 µs ≈ **30 ms** | The data no longer fits in RAM, and the machine starts using the disk |
| **1 MB sequential from NVMe, \~0.2–1 ms** | Reading a chapter aloud | Reading all of a 100 GB table at \~2 GB/s ≈ **50 seconds** | A cloud disk's speed limit (MB/s for each disk type) slows you long before the device does |
| **Datacentre round trip, \~0.5 ms** | Walking to a teammate's desk | An endpoint that makes 20 Redis or SQL calls one after another waits ≈ **10 ms** on the network alone | Calls cross zones (2–4× more), go through extra proxies or sidecars, or the network is busy (some calls take very long) |
| **Cross-zone round trip, under \~2 ms** | Going to the next building | Copying to another zone before saying "done" adds \~1–2 ms per commit (save). A job with 500 commits one after another takes \~1 second more. | It is a design goal for the round trip, not a promise for each request. It says nothing about cross-region. |
| **HDD seek, \~10 ms** (an old spinning disk) | Driving to the shop for milk | 1,000 random reads ≈ **10 seconds**: launch week's comment writes, waiting behind video files | You read in order (spinning disks do this well), or you use SSDs, as almost everyone does now |
| **Uncached DNS, \~20–120 ms** | Calling a phone help line to get a number | A page that looks up six outside domains one after another spends up to \~0.7 s on DNS (browsers usually do several at once) | The answer is cached: then it is near zero |
| **Same-continent regions, \~10–70 ms** | A flight inside one country | If each write waits for another region at a 30 ms round trip, one writer working one at a time does at most \~**33 commits a second** | Pairs of regions differ a lot: look up your pair |
| **Cross-continent, \~80–300 ms** | Posting a letter to another country | An app that makes 8 calls one after another from São Paulo to Pune (330 ms) waits ≈ **2.6 seconds** | Never stops being true for writes (physics decides). For reads, a cache near the user makes the distance not matter. |
| **TCP + TLS setup, 1–3 round trips** | Saying hello to each other before a meeting | 3 × 150 ms = **450 ms** for every new long-distance connection | The connection is reused (zero), or HTTP/3 joins the setup steps ([Ch 1](#sd-networking)) |

> **Boundary check:** (where this idea stops being true) these are rough sizes for **one** operation on a system that is not busy. Under load, queues form in front of every resource. The p99 latency (the slowest 1 in 100) can be 10× the normal value. Use the table to compare designs. Then measure the real system at the percentile you promise.

### Four rules hiding in that table

"What does a faster line to New York cost?" Rajesh asks.

"Nobody sells one," you say. "That's rule 4. But rules 1 to 3 cost only a little thinking."

1. **Memory is fast, disk is slow, network is slower, and oceans are slowest.** Design so that the common path uses memory, the rare path uses disk, and almost nothing waits for a reply across an ocean.
2. **Reading in order is better than random reading.** Reading 1 MB in one go from an SSD is much faster per byte than 256 random 4 KB reads. This is *why* LSM-trees and logs exist ([Ch 5](#sd-storage-engines)).
3. **Round trips are the main cost.** A request makes 10 calls, one after another, to a database 1 ms away. It waits at least 10 ms on the network, however fast the database is. Group the calls, run them together, or cache. For example, if Raju's screen needs his name, his picture and his cart, ask for all three in one call.
4. **Nobody can change physics.** Light in fibre cable travels about 200,000 km per second. Mumbai to New York is about 12,500 km in a straight line. So even a perfect round trip takes about 125 ms. Real routes are longer. Money cannot fix this. Only **moving the data closer** can ([Ch 1](#sd-networking), [Ch 11](#sd-multi-region)).

> **Mini-challenge:** the profile endpoint calls Redis 30 times in a loop. Each call is a round trip of about 0.5 ms in the same zone. During a zone failure, the app servers move to another zone, but Redis does not. What happens to the endpoint's latency? What is the one-line fix?

<details><summary>Answer</summary>

30 × 0.5 ms = 15 ms becomes 30 × \~2 ms = **\~60 ms**. No code changed. This is rule 3: round trips are the main cost.

The fix: get all 30 keys in one round trip (a multi-key get or a pipeline). Then it takes \~2 ms, even across zones. The loop was always the bug. The zone move only showed it.

</details>

### The humanised version

Nanoseconds are hard to feel. So multiply everything by a billion. Then an L1 cache hit takes **one second**:

| Operation | Real time | If an L1 hit took 1 second… |
|---|---|---|
| L1 cache hit | \~1 ns | 1 second: one heartbeat |
| Main memory | \~100 ns | \~1.7 minutes: make a cup of tea |
| NVMe SSD random read | \~20–100 µs | \~5.5 hours to \~1.2 days: a long working day |
| Datacentre round trip | \~0.5 ms | \~5.8 days: a week's holiday |
| Cross-zone round trip | \~2 ms | \~23 days: most of a month |
| HDD seek | \~10 ms | \~4 months: a full season |
| Cross-continent round trip | \~150 ms | \~4.75 years: a university degree |

In a four-month queue, you could learn to play the guitar. A waiting thread (worker) can't use the time like that. It stays blocked until the answer comes back, and so do its connection and memory. That is why latency becomes a capacity problem in [Little's Law](#sd-numbers/h-little-s-law-the-one-formula-you-ll-use-every-week).

> **Aha!** Now look at PulseStream's launch-week bug again. Every comment write waited behind video file writes on the **same disk**. In the "one second" scale, each comment stood in a four-month queue behind "copy this 200 MB file". Putting the database on its own disk was not a small improvement. It saved the system.

## Powers of two and data sizes

We measure storage and memory in powers of two. For estimates, **round them to powers of ten**. The error is small and the maths becomes easy.

**In plain English:** computers count in twos and people count in tens. The two almost match: 1,024 is nearly 1,000. If you treat them as equal, you can do maths in your head. The price is a small error that grows.

**An everyday example:** you say "a dozen" when you have 13 rolls. That is fine for planning a picnic, but wrong for a bill. Rounded powers of two are the same: good for sizing, wrong for billing.

| Power | Exact value | Approximately | Name |
|---|---|---|---|
| 2¹⁰ | 1,024 | 1 thousand (10³) | 1 KB |
| 2²⁰ | 1,048,576 | 1 million (10⁶) | 1 MB |
| 2³⁰ | 1,073,741,824 | 1 billion (10⁹) | 1 GB |
| 2⁴⁰ | \~1.1 × 10¹² | 1 trillion (10¹²) | 1 TB |
| 2⁵⁰ | \~1.13 × 10¹⁵ | 1 quadrillion (10¹⁵) | 1 PB |

**How big is the error?** It grows with each step:

- about 2.4% at KB;
- 4.9% at MB;
- 7.4% at GB;
- 10% at TB;
- 12.6% at PB.

On a whiteboard, this does not matter. On a 40 TB limit, 10% is 4 TB that you do not really have.

> **Boundary check:** rounding is for **deciding**, not for contracts. Memory and some cloud limits use binary units (GiB, TiB). Disk sellers and network speeds use decimal units. So when you are close to a limit, convert exactly. Read which unit the documents mean.

**Special cases:**

- **Characters are not bytes.** A 280-character comment in English is \~280 bytes in UTF-8. The same comment in Hindi (Devanagari) is \~840 bytes, at 3 bytes a character. PulseStream's Indian creators make the comment storage estimate three times bigger.
- **JSON takes a lot of space, and compression helps.** Field names repeat in every object. So a "1 KB" record can be 2 KB when sent, and then shrink 3–5× with compression. Say which size you mean.

Common sizes to remember (assumptions for estimates, not standards):

| Thing | Rough size |
|---|---|
| ASCII character | 1 byte (UTF-8 non-Latin characters: 2–4 bytes) |
| Integer / long | 4 / 8 bytes |
| GUID / UUID | 16 bytes (36 as a string) |
| Timestamp | 8 bytes |
| A short post or comment with metadata | \~0.5–1 KB |
| A user profile row | \~1–2 KB |
| A JSON API response for one screen | \~5–50 KB |
| A thumbnail image | \~20–50 KB |
| A phone photo | \~1–4 MB |
| One minute of 1080p phone video as uploaded | \~50–150 MB |
| One minute of streamed 720p video | \~10–20 MB (about 1.5–3 Mbps) |

> **Watch out!** People often mix up **bits** and **bytes**. Network speeds are in **bits** per second (Mbps, Gbps). Storage is in **bytes**. Divide bits by 8 to get bytes. A "1 Gbps" link moves at most about 125 MB per second.

> **Mini-challenge:** Nisha must copy a 1 TB database backup to another region over a 1 Gbps link. Amit says, "A gigabit a second, a thousand gigabytes: about seventeen minutes." How long will it really take?

<details><summary>Answer</summary>

Amit mixed up bits and bytes.

- 1 TB = 8,000 gigabits.
- At 1 Gbps, that is **8,000 seconds, about 2.2 hours** at full speed.

Real copies rarely stay at full speed (extra protocol data, other traffic). So plan for about 3 hours. Or copy from storage to storage, so the data does not go through your link at all.

</details>

## Time conversions

**In plain English:** people give traffic numbers per day, but servers fail per second. You need a fast way to change one into the other. It should guess a little high.

**An everyday example:** a wedding cook is told "600 guests over the evening". The cook still needs to know how many come in the ten minutes after the ceremony. Per day is the guest list. Per second is the queue at the food table.

| Period | Seconds | Estimation shortcut |
|---|---|---|
| One minute | 60 | |
| One hour | 3,600 | |
| One day | 86,400 | **≈ 10⁵** (about 16% high: a safe guess on the high side) |
| One month (30 days) | \~2.6 million | ≈ 2.5 × 10⁶ |
| One year | \~31.5 million | ≈ 3 × 10⁷ ("π × 10⁷" is a famous approximation) |

The most useful conversion in system design:

```text
1 million requests per day   ~ 12 requests per second
1 billion requests per day   ~ 12,000 requests per second
```

Remember those two lines. Then you can change any "per day" number to "per second" in your head.

**Worked example: when the average is not true.** PulseStream's feed gets 3 billion requests a day. The shortcut gives 30,000 a second. Here is what the server really sees on that day (the shape is illustrative):

| Moment | Requests per second | Versus the average |
|---|---|---|
| 04:00 in India, quiet | \~8,000 | 0.25× |
| The daily average | \~35,000 | 1× |
| 21:00 evening peak | \~100,000 | \~3× |
| The first minute of a Priya Drop | 1,000,000+ at the edge | 30× or more |

> **Boundary check:** dividing by 10⁵ gives an **average**, and real traffic is never average. The 16% extra is very small next to a 3× daily peak or a 30× event. So always multiply by a peak factor, and say which one.

## Availability: what the nines really mean

**In plain English:** availability is the share of time (or of requests) that work. The "nines" are a short way to say how much failure you are allowed. Each extra nine is ten times stricter.

**An everyday example:** a small shop that is "open 99% of the time" is closed 3.65 days a year. That is fine if it is one long holiday in August. It is very annoying if it is fifteen minutes every afternoon when school ends.

But users do not plan around your downtime. The same downtime hurts much more in the evening peak or during a Drop than at 4 a.m.

| Availability | Downtime per year | Per month (\~30.4 days) | Per week |
|---|---|---|---|
| 99% ("two nines") | \~3.65 days | \~7.3 hours | \~1.68 hours |
| 99.9% ("three nines") | \~8.77 hours | \~43.8 minutes | \~10.1 minutes |
| 99.95% | \~4.38 hours | \~21.9 minutes | \~5.0 minutes |
| 99.99% ("four nines") | \~52.6 minutes | \~4.4 minutes | \~1.0 minute |
| 99.999% ("five nines") | \~5.26 minutes | \~26 seconds | \~6 seconds |

> **Aha!** At four nines, you can be down for about **four minutes a month**. A person needs more time than that to wake up, find a laptop and read an alert. **Anything above three nines needs automation**: automatic failover (switch to a backup), automatic rollback (undo a release) and automatic scaling. People are too slow.

**Worked example: PulseStream's month at three nines.**

- A 99.9% monthly target allows about **43.8 minutes** of downtime.
- One bad release takes 30 minutes to undo.
- One expired certificate (security file) takes 15 minutes.
- Together they make 45 minutes. The whole month's allowance is gone by the 12th.

That allowance is called an **error budget** ([SLIs, SLOs and error budgets](#sre-slos/h-error-budgets-a-spending-allowance)).

> **Boundary check:** a nine means nothing until you say **what** you measure and **where**. For example, 99.99% of requests at the server can hide a mobile network that is broken for everyone in one city. 99.99% of minutes can hide a checkout that fails in every Drop. An SLA is a contract about money back. It does not measure what users felt.

**Special cases:**

- **Part of the system is down.** If checkout fails but browsing works, are you "down"? Define availability for each user task, not for each server.
- **Short failures that your checks miss.** A check every 5 minutes cannot see a 2-minute outage. Measure from real requests, not only from test checks.

### Composite availability: chains and pairs

Real systems have many parts. You combine their availabilities in two ways.

**In series** (a request needs *all* of them): multiply.

```text
A_total = A1 x A2 x A3 x ...

Example: Front Door 99.99% -> API 99.95% -> Database 99.99%
A_total ~ 0.9999 x 0.9995 x 0.9999 ~ 0.9993
        -> about 99.93%
```

Every part you add **in the request path** lowers the total. A chain is always weaker than its weakest link.

That multiplication is only true if the request **needs** every part. You can make a part optional. For example, show default suggestions if the ranking service is down. Then it is no longer in the chain, and its failures do not count against the total.

**In parallel** (a request needs *any one* of them): multiply the *failure* probabilities.

```text
A_total = 1 - (1 - A1) x (1 - A2)

Example: two independent regions, each 99.9%
A_total = 1 - (0.001 x 0.001) = 0.999999
        -> "six nines" on paper
```

"Six nines!" Rajesh says. "Can I put that on the website?"

"Who releases the software to the two regions?" Meera asks.

"I do," Amit says. "To both. With one click."

"Then one bad click stops both," Meera says. "So it isn't six nines."

In the picture, that click is the box with the dotted lines:

```mermaid
flowchart TB
  subgraph SER["In series: multiply, about 99.93%"]
    direction LR
    FD["Front Door<br/>99.99%"] --> API["API<br/>99.95%"] --> DB["Database<br/>99.99%"]
  end
  subgraph PAR["In parallel: six nines on paper"]
    direction LR
    R1["Region 1<br/>99.9%"]
    R2["Region 2<br/>99.9%"]
    SH["Shared cause: same bad deploy,<br/>certificate or DNS"]
    SH -.->|"fails both at once"| R1
    SH -.->|"fails both at once"| R2
  end
```

> **Watch out!** The parallel formula assumes that failures are **independent** (one does not cause the other). They rarely are. Two regions with the same buggy release, the same expired certificate or the same wrong DNS setting fail *together*. Real availability with many regions is far below the maths on paper. That is why [Ch 11](#sd-multi-region) insists on releasing to one region at a time, and on parts that fail separately.

**Special cases:**

- **Retries change the maths.** A part that sometimes fails for a moment looks more available if you retry (try again). But retries during a real outage multiply the load ([Ch 8 · How bad is a retry storm?](#sd-resilience/h-how-bad-is-a-retry-storm)).

> **Try this yourself:** Find the published SLA for three Azure services you use (each service has an SLA page on Microsoft's site). Multiply them for your request path. Then add your own code at a realistic 99.9%. The result is the best availability your users can see, even before one bad release.

## Little's Law: the one formula you'll use every week

**Little's Law** (John D. C. Little, 1961) connects three things in any stable system (one where work does not keep piling up):

```text
L = lambda x W

L = average number of items in the system (concurrency)
lambda = average arrival rate (requests per second)
W = average time each item spends in the system (seconds)
```

It works for requests in a server, people in a coffee queue, messages in a queue and connections in a database pool (a set of ready connections).

**In plain English:** the number of things inside a system = how fast they arrive × how long each one stays. If they arrive faster, or each one stays longer, the crowd inside grows by the same amount.

**An everyday example:**

- A restaurant gets 30 new diners an hour. Each stays one hour. So about 30 tables are full at any moment.
- The kitchen slows down, and each meal takes two hours. The same 30 arrivals an hour now need **60** tables.

The customers are the same, but you need twice the space. One difference: a full restaurant sends people away at the door. A server does not, unless you build that door yourself ([Ch 8 · Load shedding and admission control](#sd-resilience/h-load-shedding-and-admission-control)).

"So for 100,000 requests a second, I need room for 100,000?" Amit asks.

"How long does each one stay?" you ask.

"50 milliseconds."

"Then most of them have left before the next ones come in. Let's count."

**Example 1: how many requests are running at once?**
PulseStream's API receives 100,000 requests per second, and each takes 50 ms on average.
L = 100,000 × 0.05 = **5,000 requests running at any moment**. If each server can safely handle 200 at once, you need at least 25 servers, plus some spare.

**Example 2: how big must the database connection pool be?**
The feed service runs 2,000 database queries per second, each holding a connection for 20 ms.
L = 2,000 × 0.02 = **40 connections busy on average**. Make the pool bigger than that (say 60–80). Also check the database's maximum number of connections across *all* app servers.

**Example 3: why slow things are dangerous.**
The payments service slows from 200 ms to 5 seconds per call (W × 25). Requests arrive at the same rate. So the number of requests waiting for payments grows **25×**. Threads, connections and memory fill up, and everything else stops. This is a cascading failure (one failure causes the next), and one formula explains it. The fixes are timeouts, circuit breakers and bulkheads, in [Ch 8](#sd-resilience).

> **Aha!** Little's Law shows why **latency is a capacity problem**. If each request takes twice as long, you need twice the resources, even if traffic does not change.

> **Boundary check:** Little's Law is true for **long-time averages in a stable system**. If requests arrive faster than the system can finish them, it never settles. The queue grows until something times out or fails. The law gives the average, not the p99. It also does not show how fast waits grow when the system gets close to 100% busy.

**Special cases:**

- **Retries raise λ (the arrival rate).** In an incident, each failed call comes back two or three times. So arrivals rise exactly when W rises. Both numbers grow at the same time.
- **The cost of each waiting request depends on the code.** With blocking calls, each running request holds a thread. With async I/O (the thread does other work while waiting), it holds only a little memory. L is the same, but the system breaks at a very different point.

## Latency budgets for chained and parallel calls

**Give every step a share of the time.** A latency budget splits the page's time limit between its parts. Say which users it covers, for example 95 of every 100 requests. For illustration, take 600 ms. Keep 100 for the network and your own code and 100 in reserve, which leaves 400 for calls.

Calls in a chain add up. Calls made in parallel cost as much as the slowest one. So draw which call needs the answer of another. If the profile takes 100 ms and then three independent calls run together with 300 ms, the total fits. Set each timeout from its share, not from a library default. Decide what the page may leave out when a call is late, such as suggestions, and what it can't, such as a price.

**Fan-out makes rare slowness common.** A request that waits for many servers is as slow as the slowest one. Suppose each server is slow 1 time in 100. A request to 80 servers then meets a slow one in about 55 of 100 cases, because `1 - 0.99^80` is about 0.55. So the page's middle value is set by the servers' worst moments.

You can reduce it. Ask fewer servers, by keeping data that is read together on one shard. Send a second copy of a slow request to another replica after a short delay, only for safe reads and within a small extra load. Set a deadline and return a partial answer. Measure latency for each server and for the whole request, and track percentiles such as p99, not averages.

## When a server is nearly full, waiting explodes

**Utilisation** is the share of time a server is busy. Waiting doesn't grow evenly with it. Requests arrive in bunches, and a server with free time can clear a small queue. A nearly full server never catches up.

For one server with random arrivals and random service times, the response time is about the working time divided by the free share. With 10 ms of work:

| Busy | Response time |
|---|---|
| 50% | 20 ms |
| 80% | 50 ms |
| 90% | 100 ms |
| 99% | 1,000 ms |

So a server at 90% that gets 10% more traffic moves to 99%, and the response becomes ten times slower, not 10% slower. Uneven arrivals and uneven work make it worse. Kingman's formula estimates the wait: `ρ ÷ (1 − ρ) × (Ca² + Cs²) ÷ 2 × service time`. Here ρ is utilisation. Ca and Cs measure how uneven arrivals and service times are.

Many workers sharing **one** queue cope much better, so they can run busier. Workers that each have their own queue, such as one consumer per partition, act like single servers. Then one slow message or a busy key builds a line while others are idle. Share the queue, add partitions or spread busy keys.

Averages hide the problem. A five-minute CPU figure can look fine while some seconds are completely full. Also the true limit may be a thread pool or database connections, not CPU. Plan spare room for bursts and a lost server, often around 60 to 70% at normal peak, and confirm with a load test that shows where p99 bends.

## Small delays and extra bytes: storage, compression and batching

**Storage delay adds up in a chain.** Some jobs write one record, wait, then write the next. Their run time is roughly the number of writes multiplied by the delay of each. For illustration, 10 million writes at 0.2 ms take about 33 minutes. At 1.5 ms they take over 4 hours. This often appears after old batch jobs move to new servers with disks across a network. Measure the count and delay of writes first. Then batch the writes, run independent parts in parallel, choose a faster disk type, or save checkpoints less often.

**Compression trades CPU for bytes.** It pays when the network is slow or costly, and loses when it isn't. A 4 KB reply on a 25 Gbps link takes about 1.3 microseconds to send. Saving most of that by spending far more CPU time on both sides makes servers busier and queues longer. Compress for users on phones. Inside a data centre, measure first, use a fast level and skip small messages.

**Batching trades waiting for throughput.** Saving 200 records in one commit (final save) shares its cost. At a busy time the batch fills at once. At a quiet time, a single record waits for the timer to end, so a 40 ms timer adds about 40 ms to nearly every request. Make the rule "send when full, or when the previous write ends", or use a very short timer that grows with load. Check latency at the quiet hour, not only at peak, and count chains of several writes, because the waits add.

## Bytes per second: the limit that CPU graphs hide

A network link carries only so many bytes each second. Large replies can fill it while the CPU looks half asleep. Then requests queue, and adding CPU changes nothing.

Think of a wide kitchen with one narrow door. More cooks don't get the plates out any faster.

Multiply the reply size by the replies per second. For illustration, a server sends 2,000 category pages a second, each 500 KB. That is 1 GB a second, or about 8 gigabits a second. A server size with less outgoing bandwidth than that will choke. In Azure, each virtual machine size has its own expected network bandwidth, so look it up.

To fix it, first send less: fewer items per page, fewer fields, compression and a cache at the edge. Then add servers or choose a size with more bandwidth.

The same limit bites when saved data is sent all at once. Suppose log agents lose their connection for two hours. For illustration, each server saves 1 MB a minute, so each holds 120 MB. When the link returns, 500 servers try to send 60 GB together. That can fill disks and crowd out real user traffic.

Plan for it before it happens:

- Cap the send rate of each agent, so catching up takes longer but harms nobody.
- Add a random delay, so they don't all start together.
- Cap the saved size on disk, and decide what gets dropped first.
- Keep errors and audit records. Sample or drop routine debug lines.
- Send fresh data first when you need live alerts.

Watch bytes sent, dropped packets and disk space beside CPU. The mistake is to size every server by CPU alone.

## Measure the whole wait, from tap to screen

Users don't feel your server time. They feel the time from their tap until the screen is useful. That includes name lookup, connections, network trips, downloads and the work their device does.

Think of ordering food. A cook who needs two minutes is no help if the delivery takes forty.

This sketch splits one page view into parts. The numbers are for illustration.

| Part | Time |
|---|---|
| Server work | 80 ms |
| Connecting and network trips | 600 ms |
| Downloading images and scripts | 900 ms |
| Reading and drawing on a cheap phone | 1,200 ms |

Here, making the server twice as fast saves 40 ms out of 2,780. Nobody will notice.

Use the same method each time:

1. Write down where the clock starts and where it stops.
2. Measure on real devices and networks, and look at slow users, not only the average.
3. Split the time into parts, and work on the biggest part.
4. Before you release a new platform, compare the same pages with the old one.

The same rule makes comparisons fair. Suppose a new cloud service is timed from the user's screen. The old system is timed only inside the machine. The new one will look slow even if it isn't. Time the same journey, with the same start and end. Check where the data sits too, because a new front that calls back to an old database pays that trip every time.

The mistake is to report a fast server and stop there. A page can have quick replies and still show a blank screen for seconds, because of extra files, redirects or heavy scripts.

## Speed promises: what to ask a supplier

A supplier's numbers can be true and still tell you little. Two kinds need care: uptime and top speed.

An **uptime** promise says how often the service works. It often says nothing about how fast. A service that answers every call after ten seconds can still count as "up". Think of a shop that promises to open every day, but not how long you queue.

So put speed into the agreement. Say which operation, measured where, and at which percentile (the share of calls that must be that fast). Say over which period, at what load, and what happens when it is missed. Design for a miss too: set a timeout, and decide what the user sees or what can wait in a queue.

A **top throughput** claim is often measured with the system completely full. At that point, requests wait in long queues. The useful number is the throughput you get while replies stay inside your time limit.

This table shows one test, with numbers for illustration.

| Requests per second | p99 (99 in 100 are faster) |
|---|---|
| 2,000 | 90 ms |
| 5,000 | 180 ms |
| 8,000 | 2,500 ms |

If your limit is 200 ms, this system gives you about 5,000, not 8,000.

Ask for the request sizes, the mix of reads and writes, the data volume and the test length. Then run your own test with your own mix. The mistake is to size the system from the biggest number on the slide.

## The back-of-the-envelope method, step by step

A **back-of-the-envelope** estimate is a quick, rough calculation.

> [!TIP]
> Say each assumption aloud or write it down. Your reasoning matters more than the final number.

"How often does a user open the app?" you ask.

"I don't know," Rajesh says.

"Then guess, and write a question mark next to it."

"Ten times a day? With a big question mark."

"Good. If that number decides something, we'll measure it."

The interviewer (or Meera) will score your **reasoning** (how you think), not your final number. Use the same eight steps every time:

1. **Users.** Start from daily active users (DAU) or monthly active users (MAU). If you only have MAU, a popular app often has a DAU/MAU ratio of \~20–50%. Say which you choose.
2. **Actions per user per day.** How many times does each user do the thing you are designing (open the feed, upload, send a message)?
3. **Requests per day → average QPS.** Requests/day ÷ 10⁵ ≈ average requests per second.
4. **Peak QPS.** Multiply the average by a **peak factor**: \~2–3× for normal daily peaks. Use \~10× or more for events (a Drop, a cricket or football final, New Year's Eve). Size the system for the peak, not the average.
5. **Read/write split.** Most consumer apps mostly read (often 10:1 to 100:1). Writes and reads scale in different ways, so estimate both.
6. **Storage.** Size per item × new items per day × days you keep them × (1 + extra space for indexes and metadata) × number of copies (if you pay for copies yourself).
7. **Bandwidth.** Ingress (data in) = write QPS × request size. Egress (data out) = read QPS × response size. For network links, change bytes/s to bits/s (×8).
8. **Memory for cache and servers.** Cache: use the **80/20 rule** (about 20% of items get about 80% of reads). So cache \~20% of the data used in a day or week. Servers: peak QPS ÷ QPS per server (from a load test) ÷ target busy level (\~0.6–0.7), plus spare servers for failures.

Then **sanity-check** (ask: does this answer make sense?). If your chat app needs 40 PB of RAM, something is wrong by a factor of 1,000.

> **Boundary check:** an estimate helps you **choose a design**. It is not a promise about capacity. One assumption usually decides the answer (often the peak factor or what one server can do). So name it. Before you buy anything, replace it with a number from a load test.

```mermaid
flowchart TB
  U["1 · Users<br/>DAU or MAU"] --> A["2 · Actions per user per day"]
  A --> Q["3 · Average QPS<br/>requests per day ÷ 10^5"]
  Q --> P["4 · Peak QPS<br/>× peak factor"]
  P --> RW["5 · Read and write split"]
  RW --> S["6 · Storage<br/>size × count × retention × copies"]
  RW --> B["7 · Bandwidth<br/>QPS × payload size"]
  RW --> M["8 · Memory and servers<br/>80/20 cache, QPS per server"]
  S --> C["Sanity check<br/>does the order of magnitude make sense?"]
  B --> C
  M --> C
```

## Worked estimate 1: the home feed at 100M DAU

**The question:** How much traffic does PulseStream's home feed get, and how much cache does it need? (Full design: [Case 3](#sd-case-news-feed).)

**Assumptions (say them aloud):**
- 100 million DAU.
- Each user opens the app about 10 times a day. Each visit loads the first feed page and about 2 more while scrolling: **\~30 feed-page requests per user per day**.
- Each page has 20 posts. The API returns only the post details (\~1 KB per post). Small images and videos come from the CDN, not the API.
- About 10% of DAU post something each day: **10 million new posts per day**.

**Traffic:**

```text
Feed reads/day   = 100M x 30 = 3 x 10^9 requests/day
Average QPS      = 3 x 10^9 / 10^5 = 30,000 QPS
                   (exact: ~34,700)
Peak QPS (x 3)   ~ 100,000 QPS
Post writes/day  = 10M ~ 100 writes/s average,
                   ~300/s peak
Read:write ratio ~ 300 : 1
                   -> design mainly for fast reads
```

**Bandwidth (API only):**

```text
Response size    = 20 posts x 1 KB    = ~20 KB
Peak egress      = 100,000 x 20 KB    = 2 GB/s ~ 16 Gbps
```

That is a lot for one region. It is fine when spread across regions and compressed (JSON compresses well, often 3–5×).

**Cache for feeds made in advance:**
PulseStream can prepare each active user's feed early, as a list of post IDs (fan-out on write, [Case 3](#sd-case-news-feed)):

```text
Feed cache = 100M users x 500 post IDs x 8 bytes
           = 4 x 10^11 bytes = 400 GB
With one replica for availability = 800 GB
```

**Cache for post bodies:**

```text
New post data/day = 10M x 1 KB = 10 GB/day
Hot set (last ~3 days, most reads hit recent posts) ~ 30 GB
```

"300 reads for every write," Amit says. "Then I spend my week on the reads."

"Yes," you say. "Until Priya writes one post, and 40 million people follow her."

**What the numbers tell you:**
- Feed **reads** are by far the biggest load: design for reads first.
- 800 GB of feed cache will not fit in one Redis server. You will **shard the cache** (split it across servers, [Ch 6](#sd-caching)).
- Post bodies are small. A 30 GB set of popular data is easy.
- Writes are very small (\~300/s), *except* when one post must be copied into **40 million** follower feeds. That is the celebrity problem. It is why Priya's posts need a different path ([Case 3](#sd-case-news-feed)).

> **Boundary check:** this estimate stops being true if each post gets bigger (rich cards make the 20 KB much bigger). It also changes if many users are inactive. If only a third open the app, making feeds for everyone wastes most of the 800 GB.

## Worked estimate 2: video uploads, storage and egress

Text is light, video is heavy. **Egress** is data that leaves your cloud, and here it's the number that hurts.

**The question:** How much storage and bandwidth does PulseStream's video platform need? (Full design: [Case 5](#sd-case-video).)

**Assumptions:**
- 1% of DAU upload one video per day: **1 million uploads per day**.
- Average upload: a 60-second phone video, **\~50 MB**.
- PulseStream transcodes (converts) each upload into 4 versions (1080p, 720p, 480p, 240p). Together they are about **60% of the original** (\~30 MB). It also keeps the original.
- Each DAU watches \~30 videos a day, for \~15 seconds each on average, at \~2 Mbps (mostly 720p on mobile).

**Upload (ingress):**

```text
Ingress/day     = 1M x 50 MB              = 50 TB/day
Average ingress = 50 x 10^12 / 86,400
                ~ 580 MB/s ~ 4.6 Gbps
Peak (x 3)      ~ 14 Gbps
```

**Storage:**

```text
Stored per video = 50 MB original + 30 MB renditions = 80 MB
New storage/day  = 1M x 80 MB  = 80 TB/day
Per year         ~ 80 TB x 365 ~ 29 PB/year
                 (logical size, before redundancy)
```

Azure Blob Storage makes the copies for you. You choose the redundancy (copy) option: LRS, ZRS, GRS and so on. The price per GB depends on it. So you do not multiply by 3 yourself, but you **do** pay more per GB for more copies.

**Viewing (egress):**

```text
Per user/day = 30 videos x 15 s x 2 Mbps = 900 Mb ~ 112 MB
Total/day    = 100M x 112 MB            ~ 11 PB/day
Average      = 11 x 10^15 / 86,400      ~ 130 GB/s ~ 1 Tbps
Peak (x 2-3) ~ 2-3 Tbps
```

"29 petabytes a year!" Meera says. "What's the biggest piece?"

"The originals," you say. "50 of every 80 megabytes. And almost nobody watches an original."

"Then why do we keep them for ever?"

That's the right question, and the third point answers it.

**What the numbers tell you:**
- **Never** send uploads or video data through your API servers. 14 Gbps of uploads would need many servers doing nothing but copying bytes. The app uploads **directly to Blob Storage** with a short-life SAS token (temporary access key, [Ch 10](#sd-data-pipelines)).
- Egress is measured in **terabits per second**. Only a CDN can serve that, and **egress becomes one of your biggest costs**. Good video compression formats and smart default quality save real money.
- 29 PB a year means **lifecycle policies** (rules for old files) matter. Move originals to cheaper storage after 30 days, or delete them after you check the converted copies.

> **Boundary check:** the egress number assumes 15 seconds per video at 2 Mbps. Autoplay, a higher default quality or longer watching each raise it in the same proportion. So calculate again when the video player's defaults change.

## Worked estimate 3: live comments and WebSocket connections

**The question:** How many real-time connections must PulseStream keep open, and how do live comments reach everyone? (Patterns: [Ch 1](#sd-networking); full design: [Case 4](#sd-case-chat).)

**Assumptions:**
- 100M DAU, each with the app open for **\~30 minutes a day**.
- The busiest time is in the evening, at about **2.5×** the daily average.
- Priya's biggest live stream: **2 million** simultaneous viewers.
- About 2% of viewers comment once a minute during a stream.

**Connections open at once, using Little's Law:**

```text
Average concurrency = DAU x (minutes online per day / 1,440)
                    = 100M x (30 / 1,440)
                    ~ 2.1 million connections
Peak (x 2.5)        ~ 5 million connections
```

**Live comments in Priya's stream:**

```text
Comments in   = 2M x 2% per minute = 40,000 comments/min
              ~ 670 comments/s
Simple fan-out  = 670 x 2M viewers
              ~ 1.3 billion deliveries/s
              <- impossible, and unreadable
```

No person can read 670 comments per second anyway. So the design **picks a few and groups them**. Each viewer gets one group per second with at most \~10 chosen comments.

```text
Batched fan-out = 2M viewers x 1 batch/s
                = 2 million messages/s
```

The two designs side by side:

```mermaid
flowchart TB
  IN["2 million viewers<br/>2% comment once a minute"] --> C["About 670 comments per second"]
  C -->|"simple: every comment to every viewer"| N["About 1.3 billion deliveries per second<br/>impossible, and unreadable"]
  C -->|"pick a few and group them"| S["One batch per viewer per second<br/>at most about 10 highlighted comments"]
  S --> B["2 million messages per second<br/>a problem you can solve by sizing"]
```

This is still big. But now a real-time service can handle it if you give it the right size. It no longer breaks the laws of physics.

**Servers or service units:**

```text
If one well-tuned server holds ~50,000 mostly idle
WebSockets (measure this!):
5M peak connections / 50,000 ~ 100 servers,
plus headroom, spread across zones
```

With a managed service (Azure runs it for you) such as **Azure Web PubSub**, you buy capacity in **units**. Each unit supports a fixed number of open connections and messages. Divide your peak connections by the limit per unit (**check the current limits on Microsoft Learn**). Also check the message limit against your fan-out.

**What the numbers tell you:**
- For real-time features, you size mainly by the **number of connections**, not the number of requests.
- The **fan-out maths** decides the design of comments. Picking and grouping are not extra features. Without them, the feature cannot work at this size.

> **Boundary check:** "50,000 sockets per server" is the least certain number here. It depends on memory per connection, TLS, message rate and the runtime, so measure it. Also, the 2.5× evening peak is not true for a world event, when everyone joins in the same minute.

## Worked estimate 4: a Drop's checkout peak

Ten seconds, once. No daily average helps you here.

**The question:** Priya announces a Drop of **10,000 pairs** of limited sneakers. How hard does it hit checkout? (Full design: [Case 2](#sd-case-flash-sale).)

**Assumptions:**
- **5 million** users are waiting when the Drop opens.
- Almost all of them tap "Buy" in the first **10 seconds**.
- Users who do not want to wait tap or retry about **3 times** each.
- The payment service allows \~**500 payment approvals per second** for PulseStream.

**The burst:**

```text
Requests at the edge = 5M users x 3 taps / 10 s
                     = 1.5 million requests/s
Successful orders possible = 10,000
Success rate = 10,000 / 5,000,000 = 0.2%
```

**The bottleneck:**

```text
Time to authorise 10,000 payments at 500/s = 20 seconds
```

These numbers force the design into this funnel (wide at the top, narrow at the bottom):

```mermaid
flowchart TB
  U["5 million users<br/>about 3 taps each in 10 seconds"] --> E["1.5 million requests per second<br/>at the edge"]
  E -->|"99.8%"| NO["Sold out, or you're in the queue<br/>a cheap, fair no before any database"]
  E -->|"admitted"| Q["Waiting room, rate limits<br/>and a queue in front of checkout"]
  Q --> INV["Atomic stock counter<br/>10,000 units"]
  INV --> PAY["Payment provider<br/>about 500 authorisations per second"]
  PAY --> DONE["10,000 orders<br/>about 20 seconds of payments"]
```

**What the numbers tell you:**
- **99.8% of requests will be told "sold out" or "you are in the queue".** The design's main job is to say "no" cheaply and fairly, near the user. It must do this *before* the request reaches a database.
- There are only **10,000 units** of stock. One fast, safe counter is enough (for example, a Redis `DECR`). So storage is not the hard part. The hard part is **controlling who gets in**: a waiting room, rate limits and a queue before checkout ([Ch 8](#sd-resilience), [Case 2](#sd-case-flash-sale)).
- The payment service (500/s) is the **real bottleneck**. Everything before it should feed it at a steady 500/s, not send it 1.5 million/s.

> **Aha!** The biggest number here (1.5 million requests/s) is mostly **requests that you reject on purpose**. Estimates often show this: the right design does not serve the whole peak. It **politely refuses most of it**.

> **Boundary check:** this assumes users stop after three taps. Automatic retries in the app, or a "try again" button with no waiting time, can multiply the load again. Also, 500 approvals a second is the service's limit for **you**. Check it with them before the Drop, not during it ([Case 2 · Admission and inventory](#sd-case-flash-sale/h-admission-and-inventory)).

## Capacity planning on Azure: methods, not magic numbers

> [!CAUTION]
> Service limits change. Check the current numbers on Microsoft Learn before you design with them.

Each Azure service measures capacity in its own unit. Here is how to think about the main ones. Limits change, so **always check the current numbers on Microsoft Learn** before you put them in a design.

### Cosmos DB: request units (RU/s)

Cosmos DB charges and limits you in **request units (RUs)**. Microsoft says one RU is about the cost of a **point read of a 1 KB item** (reading one item by ID and partition key). For example, one post of 1 KB, read by its ID, costs about one RU. Writes, queries and bigger items cost more.

**Method:**
1. Measure the RU cost of each operation in a test (the response headers show it for each request).
2. Multiply by its peak rate and add them up: `total RU/s = Σ (operations/s × RU per operation)`.
3. Add some spare (\~20–30%). Think about **autoscale** (capacity goes up and down automatically) if traffic jumps a lot.
4. Check the limits per partition:
   - Each **physical partition** (real storage block) has a maximum speed and size.
   - Each **logical partition** (all items with the same partition key value) has a maximum size.
   - Commonly quoted numbers are about 10,000 RU/s and 50 GB per physical partition, and 20 GB per logical partition. Check the current numbers.
   - These limits are why the **partition key choice** matters so much ([Ch 4](#sd-replication-sharding)).

```text
Example:
  20,000 feed-item point reads/s x 1 RU  = 20,000 RU/s
  2,000 post writes/s x ~10 RU (indexed) = 20,000 RU/s
  Total ~ 40,000 RU/s
  -> with 25% headroom ~ 50,000 RU/s
```

### Event Hubs: throughput and partitions

In the Standard tier, you buy **throughput units**. The documents have long said that each allows about 1 MB/s or 1,000 events/s coming in. Each also allows about 2 MB/s going out (check current numbers; Premium and Dedicated tiers use different units). **Partitions** decide how many readers can work at the same time.

**Method:**
1. Peak MB/s and events/s coming in → throughput units needed (take the higher of the two). For example, 5 MB/s with 3,000 events/s needs five units, because the megabytes decide.
2. How many readers must work at once at peak → partition count (one reader per partition per consumer group). On some tiers, you cannot easily change partitions later, so plan for growth.
3. Data going out = data coming in × number of consumer groups that read it.

### Azure Managed Redis: memory first, then throughput

**Method:**
1. Memory = number of keys × (key size + value size + per-key overhead of roughly 50–100 bytes).
2. Add \~25% for wasted space (fragmentation) and growth. Double it if you need a replica.
3. Check by **load testing** that the chosen size (SKU) can do your operations per second. For large caches, use a clustered SKU and spread the keys across shards.

```text
Example: 100M session keys
  x (40 B key + 200 B value + 80 B overhead)
  = 100M x 320 B = 32 GB
  -> + 25% ~ 40 GB -> with a replica ~ 80 GB
```

### App Service, Container Apps and VMs: requests per instance

"At night, one server is enough," Amit says. "So the minimum is one."

"And at 21:00, when Priya starts?" you ask. "New servers need time to wake up. The viewers don't wait."

**Method:**
1. **Load-test** one server (instance). Find how many requests per second it handles at your target p95 latency. Do not guess this number.
2. `instances = peak RPS ÷ (RPS per instance × target busy level of ~0.6–0.7)`.
3. Add **N+1** (at least one spare) so losing one server, or a whole availability zone, does not overload the others. Zone-redundant plans spread servers across zones and need a minimum number (check current rules).
4. Set the autoscale **minimum** to what you need at a normal peak, not to 1. Then the first minute of a spike does not hit a few cold servers ([Ch 3](#sd-scaling)).

> **Boundary check:** each method changes demand into the service's own unit. But every unit has a **limit per partition or per server**, and averages hide it. 50,000 RU/s spread evenly is easy. 50,000 RU/s with one very busy partition key gets throttled (slowed or refused). Check the busiest key, not only the total.

**Special cases:**

- **Bigger items cost more than you think.** RU cost grows with item size and the number of indexed fields. Measure with real documents, not a 1 KB test item.
- **Redis memory is more than your data.** Copying to replicas, wasted space and background saves can need extra memory for a short time. Keep some spare.

```text
Example: 100,000 peak RPS; one instance handles
  2,000 RPS at p95 < 100 ms
instances = 100,000 / (2,000 x 0.65) ~ 77
  -> round up, spread across 3 zones -> ~81-90
```

## Common estimation mistakes

Read the left column first, and count how many you've made yourself. Nobody has to know.

| Mistake | Why it hurts | Fix |
|---|---|---|
| Sizing for the **average** | The system fails at the daily peak or the first big event | Always multiply by a peak factor and say which one |
| Mixing up **bits and bytes** | Bandwidth wrong by 8× | Network in bits/s, storage in bytes; divide by 8 |
| Forgetting **replication and indexes** | Storage wrong by 2–5× | Add index space and replica copies clearly |
| Ignoring the **read/write split** | You improve writes in a system with 300 reads for each write | Estimate reads and writes separately |
| **False precision** (too exact: "34,722 QPS") | Wastes time and suggests you do not know what matters | Round to one main digit: "about 35K" |
| Forgetting **fan-out** | One write becomes 40 million writes | Ask "who receives this?" for every write |
| Forgetting **retries** | Real load during an incident is 2–3× the "real" demand | Include retries in peak estimates |
| Assuming **independent failures** | Availability on paper is far above reality | Look for shared parts: DNS, login, releases, certificates |
| Treating **latency** as different from capacity | Slow services use up threads and connection pools | Use Little's Law: concurrency = rate × time |
| Never **sanity-checking** | 40 PB of RAM for a chat app | Compare with something you know: "Is that more than a big company's whole datacentre?" |

## The one-page cheat sheet

Print this, or copy it into your notes.

```text
LATENCY (orders of magnitude; measure your own)
  L1 ~1 ns | RAM ~100 ns | SSD random ~20-100 us
  DC round trip ~0.5 ms | Cross-zone < ~2 ms
  HDD seek ~10 ms | Same-continent regions ~10-70 ms
  Cross-continent ~80-300 ms

SIZES
  2^10 ~ 10^3 (KB) | 2^20 ~ 10^6 (MB) | 2^30 ~ 10^9 (GB)
  2^40 ~ 10^12 (TB) | 2^50 ~ 10^15 (PB)
  1 Gbps ~ 125 MB/s

TIME
  1 day ~ 10^5 s | 1 month ~ 2.5 x 10^6 s
  1 year ~ 3 x 10^7 s
  1M/day ~ 12/s | 1B/day ~ 12K/s

AVAILABILITY (downtime per month)
  99.9% ~ 44 min | 99.95% ~ 22 min
  99.99% ~ 4.4 min | 99.999% ~ 26 s
  Serial: multiply
  Parallel: 1 - product of failure rates
            (if independent!)

LITTLE'S LAW
  concurrency = arrival rate x time in system

METHOD
  DAU -> actions/day -> avg QPS (/10^5)
  -> peak (x2-3, events x10+)
  -> read/write split
  -> storage (size x count x retention x copies)
  -> bandwidth (QPS x payload) -> cache (80/20)
  -> servers (/ RPS per instance / 0.65, + N+1)
  -> sanity check
```

## Mini-challenges

> **Mini-challenge 1:** PulseStream has 100M DAU. Each user sends 20 direct messages a day. Each is about 200 bytes and is kept for 5 years. Without counting copies, how much storage do messages need?

<details><summary>Answer</summary>

100M × 20 = 2 × 10⁹ messages/day × 200 B = 4 × 10¹¹ B = **400 GB/day**. × 365 × 5 ≈ **730 TB**, before indexes and replicas. Write QPS: 2 × 10⁹ ÷ 10⁵ = **20,000 messages/s on average**, \~60,000/s at peak.

</details>

> **Mini-challenge 2:** A request goes Front Door → API Management → your API → Redis → Cosmos DB. Suppose each part is 99.95% available (an example number, not a real SLA). What is the best availability you can promise?

<details><summary>Answer</summary>

0.9995⁵ ≈ **0.9975**, about **99.75%**: about 1.8 hours of downtime a month. Every extra step in the main path costs you.

</details>

> **Mini-challenge 3:** The search service handles 5,000 requests per second with an average latency of 80 ms. During an incident, latency rises to 2 seconds. How many requests are running before and during?

<details><summary>Answer</summary>

- Before: 5,000 × 0.08 = **400**.
- During: 5,000 × 2 = **10,000**, a 25× jump.

Say each server has 200 worker threads and there are 10 servers (2,000 total). Then the system is full. Requests start to wait and time out. Timeouts and load shedding ([Ch 8](#sd-resilience)) exist for exactly this.

</details>

> **Mini-challenge 4:** Priya has 40 million followers. Suppose PulseStream copies each of her posts into every follower's ready-made feed. Each insert takes 0.1 ms of one worker's time. How long would one post take with 100 workers?

<details><summary>Answer</summary>

40M × 0.1 ms = 4,000 seconds of work ÷ 100 workers = **40 seconds per post**. She posts several times a day, and other celebrities do the same. That is why celebrity posts are **pulled when someone reads** instead of pushed ([Case 3](#sd-case-news-feed)).

</details>

> **Mini-challenge 5:** You need a Redis cache for 50 million user profiles at \~1 KB each. Only the most active 20% need to be cached. How much memory do you need, with one replica?

<details><summary>Answer</summary>

50M × 20% = 10M profiles × (1 KB + \~100 B extra) ≈ **11 GB**, + 25% spare ≈ 14 GB, × 2 for the replica ≈ **28 GB**.

</details>

## Key takeaways

- **Rough size is more useful than exact numbers.** Memory is \~100 ns, a datacentre round trip is \~0.5 ms and crossing an ocean is \~100+ ms. These ratios shape designs.
- **1 day ≈ 10⁵ seconds.** 1 million per day ≈ 12 per second.
- **Size for the peak**, and say which peak factor you used.
- **Estimate reads and writes separately**, and always ask about **fan-out**.
- **Little's Law** (concurrency = rate × time) turns latency into capacity.
- **Each nine costs 10×**, and parts in a chain multiply.
- On Azure, change demand into each service's capacity unit (**RU/s, throughput units, memory, instances**). Check the current limits before you decide.

## Next steps

- [The PulseStream story](#sd-story)
- [Chapter 1 · Networking, DNS, CDNs and the edge](#sd-networking)
- [The 45-minute system design interview](#sd-interview-framework)

## Sources

- Jeff Dean, "Designs, Lessons and Advice from Building Large Distributed Systems" (LADIS 2009) and "Numbers Everyone Should Know" (talks, 2009–2010).
- Peter Norvig, "Teach Yourself Programming in Ten Years" (norvig.com): the original approximate timing table.
- Colin Scott, "Latency Numbers Every Programmer Should Know" (interactive, github.com/colin-scott): how the numbers have shifted over time.
- John D. C. Little, "A Proof for the Queuing Formula: L = λW", *Operations Research* (1961).
- Betsy Beyer et al. (eds.), *Site Reliability Engineering* (Google, O'Reilly, 2016): availability targets and error budgets.
- Alex Xu, *System Design Interview: An Insider's Guide*, volume 1, "Back-of-the-envelope estimation".
- Microsoft Learn, "Azure network round-trip latency statistics".
- Microsoft Learn, "What are availability zones?": the low-latency connection between zones.
- Microsoft Learn, "Request Units in Azure Cosmos DB" and "Partitioning and horizontal scaling in Azure Cosmos DB".
- Microsoft Learn, "Scaling with Event Hubs" and "Event Hubs quotas and limits".
- Microsoft Learn, "Azure Web PubSub service limits".
- Microsoft Learn, Azure Managed Redis documentation: choosing a SKU.
- Microsoft Learn, "Virtual machine network bandwidth".
