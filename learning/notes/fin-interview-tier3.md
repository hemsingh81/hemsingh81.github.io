---
title: Interview bank · Tier 3, matching engines, risk latency, reconciliation and settlement failures
track: Finance Domain
date: 2026-12-02
summary: Eighteen principal-level FinTech and capital markets scenarios, from deterministic matching engines and 50-microsecond pre-trade risk to ledgers handling 50,000 transfers a second, NAV deadlines, T+1 fails, the EU and UK cutover, WORM audit trails, kill switches and Knight Capital, each answered with ApexWealth & Trade numbers, diagrams, red flags and Chief Risk Officer follow-ups.
---

The repair is done. Now prove it: to the CFO, to an auditor, and to a customer who couldn't pay their bill this afternoon. What would you show them?

All 18 questions here have such a second half. After this page, you can design for the worst day, show afterwards what really happened, and say what you'd trade away.

## Learning objectives

After reading this page, you'll be able to:

- Design a matching engine that's fair, fast and replayable
- Keep pre-trade risk checks fast and correct
- Scale a ledger and recover from corrupted balances
- Manage reconciliation breaks and settlement fails
- Design audit trails, kill switches and safe releases

## In short

Tier 1 checked that you know what a double-entry ledger, a NAV and a limit order are. Tier 2 checked that you can model a wallet, a tax lot and a FIX session. Tier 3 checks something harder: **can the firm trust you with its money flow on its worst day?**

These 18 questions (Q39 to Q56) are asked in the final interview round. The roles are principal FinTech architect, a head of trading technology or a capital markets solutions architect. The Chief Risk Officer is often there.

At ApexWealth & Trade that is **Prakash**, and he asks most of the follow-ups below. He does not care whether you can repeat the FIX specification. He cares whether a customer can end the day owing money they never agreed to spend, and whether the firm can prove to a regulator what happened.

Every answer uses **ApexWealth & Trade**, the FinTech from this track. It works in the US and India. It has a wallet and payments app (year 1), and a robo-advisor with its own funds (year 2).

In year 3 it added a trading platform for retail and institutional clients, with an internal crossing engine for fractional and odd-lot orders. Its earlier crises were:
- the **$14,000** rounding difference;
- the **$500** wallet balance spent twice;
- the missed **NorthPeak Industries (NPKIND)** 10-for-1 split across **50,000** portfolios;
- the late NAV of the **Apex Balanced Growth Fund**;
- the **Lumora Health (LUMORA)** results price jump.

All securities and amounts are fictional and illustrative. Nothing here is investment, tax or legal advice.

The questions fall into four parts:

- **Part 1**, matching and latency (Q39 to Q43)
- **Part 2**, money correctness (Q44 to Q47)
- **Part 3**, asset management at scale (Q48 to Q50)
- **Part 4**, settlement and regulation (Q51 to Q56)

The exact follow-up about a market order in an 18% results jump is under **Q42**, with a full worked answer.

## How principal-level FinTech answers differ

A senior engineer makes the system fast. A principal makes it **correct, stoppable and explainable first, and fast second**. Prakash says it directly when he interviews architects:

> **Prakash:** "Latency wins us customers. Correctness keeps our licence. If you ever trade one for the other without telling me, you're the incident."

| Lens | Senior answer | Principal answer |
|---|---|---|
| **Money** | Uses `decimal` | Names the unit (minor units or price ticks), the rounding rule, who gets the leftover, and how the books prove it every day |
| **Latency** | "Make it faster" | Sets a time budget for each step in microseconds, says where the slowest cases come from and what is kept off the hot path on purpose |
| **Failure** | Adds retries | Designs for the **unknown** state: a payment that may have happened, an order the exchange may have filled |
| **Risk** | Adds a check | Puts controls in layers by how much damage they limit: per order, per account, per strategy, per gateway, whole firm, each with a kill switch |
| **Regulation** | "Compliance will check" | Knows which rule shapes the design (Market Access Rule, T+1, record keeping) and says what is not yet final |
| **People** | Solves it alone | Says who decides: Prakash on risk limits, Rekha on regulatory reporting, Seema on the books, Pankaj on breaks and fails |

### The answer shape that works

```mermaid
flowchart TB
  A["1 · Clarify<br/>asset class, market, volumes, who holds the money"] --> B["2 · Name the invariant<br/>what must never be wrong"]
  B --> C["3 · Budget<br/>latency, throughput and cut-off times in numbers"]
  C --> D["4 · Design<br/>state machine, data flow, single writer"]
  D --> E["5 · Unknown states<br/>timeouts, gaps, partial fills, failover"]
  E --> F["6 · Controls<br/>limits, kill switches, reconciliation"]
  F --> G["7 · Evidence<br/>audit trail, replay, what the regulator sees"]
```

> **Aha!** Step 2 is where principals stand out. These are invariants (rules that must always hold): "debits equal credits", "no account goes below zero without an approved credit line", "every order has exactly one final state". Another is "price-time priority holds". Name yours before you draw any box. Then you can judge every later choice against it. For example, "every order has exactly one final state" already tells you what to do after a timeout: ask the exchange, don't guess.

### How these answers are scored

Interviewers at this level usually look for four things:

1. **Reasoning from the invariant:** did you start from what must never be wrong, not from a list of products?
2. **Numbers:** can you put microseconds, transfers per second, dollars and rupees on the design, and do the sums add up?
3. **Handling the unknown:** when the network, the exchange or the payment provider goes silent, does your design know what it knows?
4. **Communication:** could both Seema (CFO) and a junior developer follow you?

Practise the fourth point out loud:

**The candidate:** "It's a single-threaded, deterministic state machine."

**Prakash:** "Say it again, for Seema."

**The candidate:** "The same orders in the same sequence always give the same trades. So we can show her any day again."

Each question below has a **Short answer**, a **Full answer** with ApexWealth numbers and diagrams, **What great candidates add** and **Red flags**. It ends with two or three **Interviewer / Chief Risk Officer follow-ups**. The chapters behind them are [Chapter 8, matching engine internals](#fin-matching-engine) and [Chapter 9, pre-trade risk and settlement](#fin-risk-settlement).

The money questions build on [Chapter 2, the ledger](#fin-ledger) and the fund questions on [Chapter 5, NAV](#fin-portfolio-nav).

---
## Part 1 · Matching and latency

**The candidate:** "I'd make the engine faster first, with more threads."

**Prakash:** "Two customers both say that they were first. Who's right?"

**The candidate:** "With many threads, I couldn't tell you."

**Prakash:** "So what comes before the speed?"

**The candidate:** "One number for every order, before anybody works on it."

A good answer in this part can still say, a year later, who was first.

### Q39. Design ApexWealth's crossing engine so that any day can be replayed exactly, and a server failure loses no acknowledged order. Use a primary, a secondary and a sequencer.

> **The idea:** If every input gets one number and is written down first, the engine can be a calculator that always gives the same answer. A second copy can then follow along and take over.

**Short answer:**
- Put a **sequencer** in front of the engine. It gives every input (new order, cancel, market data tick, configuration change, timer) one global sequence number and a time. It writes it to a copied **journal** (saved log) before anyone acts on it.
- The matching engine is a **single-threaded, deterministic state machine** (same inputs, same result) that reads only that journal.
- A primary and a secondary both read the same sequenced stream and calculate the same state. Only the primary publishes.
- On failover (switching over), the secondary is promoted with a new **epoch** (a takeover counter). It continues from the last sequence it applied, and later systems drop repeated outputs by sequence number.
- Replay is then easy: feed yesterday's journal into the same program version and you get yesterday's fills, byte for byte.

**Full answer:**

Think of a chess game. You can rebuild it exactly from its list of moves, because chess has no dice and players take turns. The sequencer writes the list of moves.

The engine is the board. Suppose the engine looks at nothing except the list (no clock, no random numbers, no second thread). Then any copy of the board given the same moves ends in the same position.

Vikram's first crossing engine (year 3, month 3) used many threads and read `DateTime.UtcNow` inside the matching loop. Two replays of the same day gave different fills. So nobody could answer a complaint with certainty.

```mermaid
sequenceDiagram
  autonumber
  participant GW as FIX and API gateways
  participant SEQ as Sequencer
  participant J as Replicated journal
  participant P as Engine primary
  participant S as Engine secondary
  participant OUT as Drop-copy and OMS
  GW->>SEQ: NewOrderSingle, ClOrdID A-77, buy 0.4 sh at 50.00
  SEQ->>J: append seq 1,204,551, ts 14:02:11.000412
  J-->>SEQ: durable on 2 of 3 replicas
  SEQ-->>GW: accepted, seq 1,204,551
  J->>P: seq 1,204,551
  J->>S: seq 1,204,551
  P->>P: match, emit fill out-seq 88,019
  S->>S: match, compute same out-seq 88,019, do not publish
  P->>OUT: ExecutionReport, ExecType F, out-seq 88,019, epoch 7
  Note over P,S: Every 10,000 inputs both engines hash their book and compare
```

The design has five rules. Each one exists because something broke without it:

| Rule | Why | What it rules out |
|---|---|---|
| One sequencer stamps every input | One order of events, one truth | Two gateways deciding priority between themselves |
| Journal before acting | No acknowledged order can be lost | Confirming from memory, then crashing |
| Single-threaded engine logic | The same input order gives the same output | Lock waiting deciding who fills first |
| Time comes from the sequencer's stamp | Replays do not depend on today's clock | `DateTime.UtcNow`, timers firing at different moments |
| Prices and quantities are whole numbers | The same arithmetic on every machine | `double` errors, related to Amit's $14,000 bug |

Prices are stored as **whole ticks**: with a tick of $0.01, $50.00 is `5000`. ApexWealth's fractional quantities are stored as whole **micro-shares** (millionths of a share), so 0.4 shares is `400000`. Every comparison uses whole numbers.

**Failover.** The secondary holds the same state, microseconds behind. When the primary misses its heartbeats, an arbiter (a judge process) that holds a lease raises the epoch from 7 to 8 and promotes the secondary.

The secondary publishes the outputs after the last out-seq that later systems confirmed. Those systems ignore anything at or below the highest out-seq they have seen, so sending again is harmless. An old primary that is still running (a zombie) still stamps epoch 7, and every receiver rejects it.

This is a **fencing token**, explained in [leader election with an epoch](#sd-coordination/h-leader-election-with-a-blob-lease-plus-an-epoch-for-fencing).

```mermaid
flowchart LR
  subgraph zoneA["Availability zone 1"]
    SEQ1["Sequencer leader"]
    PRI["Engine primary<br/>epoch 7"]
  end
  subgraph zoneB["Availability zone 2"]
    SEQ2["Sequencer follower"]
    SEC["Engine secondary"]
  end
  subgraph zoneC["Availability zone 3"]
    SEQ3["Sequencer follower"]
    ARB["Arbiter lease"]
  end
  SEQ1 -->|"replicate, ack on 2 of 3"| SEQ2
  SEQ1 -->|"replicate"| SEQ3
  SEQ1 --> PRI
  SEQ2 --> SEC
  ARB -->|"promote on missed heartbeats"| SEC
  PRI -->|"outputs with epoch"| DC["Drop-copy, OMS, ledger"]
```

**The numbers.** A 6.5-hour session with 20,000 inputs a second of about 128 bytes each is 20,000 × 128 × 23,400 ≈ 60 GB of journal per day. That is cheap to keep for years.

The cost that matters is the acknowledgement. You wait for 2 of 3 copies in **different zones** (separate datacentre sites). This adds a trip between zones to every reply. It is usually under 2 ms in Azure; measure your region.

For a retail crossing engine, this is a good trade: no acknowledged order is ever lost. A venue that competes on microseconds would keep primary and backup in one building and copy to a disaster recovery site later (asynchronously).

Say which one you are building, in [RPO and RTO](#az-bcdr/h-rpo-and-rto-two-numbers-that-design-everything) terms.

> **Watch out!** Looping over a hash map in an order you do not control makes the two engines differ over time. So does a different .NET patch version on the secondary. The regular comparison of book hashes (fingerprints) is your smoke alarm.

**What great candidates add:**
- **Market data, configuration changes and kill switches as sequenced inputs**, so stops fire on a sequenced price and a replay knows exactly when a limit changed.
- Does an internal crossing engine need registration (for example as an alternative trading system in the US)? This is a legal question for Rekha's team. Check the current rules.

**Red flags:**
- "We'll use a distributed database with strong consistency for the order book." The book lives in memory and is owned by one thread. The database is for the journal and the results.
- Matching the same symbol on two active nodes. Two writers means two opinions about priority.
- No answer for the zombie primary.

**Interviewer / Chief Risk Officer follow-up:** *The primary and secondary book hashes disagree at 11:14. What do you do, live?*

**Answer:** Treat it as a failure of determinism, not a small hardware problem. The arbiter marks the secondary as unhealthy, because it is no longer safe to switch to. Trading continues on the primary, whose outputs customers have already seen.

We find the first sequence number where they differ by replaying the window of 10,000 inputs on a third machine. Then we compare program versions, configuration and input bytes. Until it is fixed, Prakash decides whether running without a safe backup is acceptable, or whether we pause crossing and send everything to brokers.

**Interviewer / Chief Risk Officer follow-up:** *Why not let each gateway timestamp orders with a precise clock and sort them, instead of a central sequencer?*

**Answer:** Two clocks never agree exactly, and the order of events is what we are selling. Gateways whose clocks differ by a few microseconds would disagree on who was first, and the engine would have to wait for "late" messages anyway.

A single sequencer makes "who was first?" a fact, not a measurement. Gateway times are still useful for measuring delay and for audit. See [clocks you can't trust](#sd-coordination/h-part-e-clocks-you-can-t-trust).

---

### Q40. Customers complain that orders placed earlier got filled later. Guarantee price-time priority under peak load, and explain what "fair" means when the engine is overloaded.

> **The idea:** "Earlier" needs one agreed meaning: the sequence number. Fairness under load means keeping that order and refusing extra work openly.

**Short answer:**
- Price-time priority means the **best price fills first, and at the same price, the earliest order fills first**.
- "Earliest" must be one fact that anyone can check: the **sequence number the sequencer gave**. The engine must apply orders in that order on a single thread.
- Under load, fairness means three more things. Every participant's messages wait in arrival order. No single client can block the others (limits per client). The system **rejects** extra work quickly, and never silently changes the order.
- The rulebook says all of this in writing.

**Full answer:**

In year 3, month 3, a customer complained. Two odd-lot sell orders for the fictional stock NPKIND arrived at the same price, $41.25, 22 microseconds apart. Then a buy of 40 at $41.25 arrived:

| Arrival order | Order | Quantity | Acknowledged |
|---|---|---|---|
| 1 | A, sell at $41.25 | 40 | 10:02:13.418204 |
| 2 | B, sell at $41.25 | 40 | 10:02:13.418226 |

The correct result is that A fills 40 and B waits. What really happened: B filled and A never did, because NPKIND then fell. CrossEngine v1 had a pool of worker threads, with a lock on each price level and another on the order-ID map.

A's thread waited for the map lock while a cancel held it. So B joined the $41.25 queue first. A month of logs showed 1,212 priority inversions (later orders placed ahead), and 38 of them cost a customer a fill.

The fix was not a better lock. The fix was removing the lock.

```mermaid
sequenceDiagram
  autonumber
  participant G1 as Worker thread 1
  participant G2 as Worker thread 2
  participant L as Price level 41.25 lock
  participant M as Matching loop
  G1->>L: wait, order A acked at 418204 but the map lock is held
  G2->>L: acquire, append B acked at 418226
  G1->>L: acquire, append A behind B
  M->>L: buy 40 at 41.25 arrives, match head of queue
  L-->>M: head of queue is B
  M-->>G2: fill B 40
  Note over G1,M: Arrival order held, application order did not
```

The new design:

1. **Gateways never touch the book.** They check the input, run pre-trade risk and pass messages to the sequencer.
2. **The sequencer combines the gateway queues by arrival**, stamps them and journals them. Only that stamp counts for priority.
3. **One thread per book applies them in sequence.** Each price level is a first-in, first-out queue. This is a linked list of order records created in advance. So "earliest" simply means "front of the list".
4. **Priority rules are written clearly**: reducing quantity keeps your place; increasing quantity or changing price loses it, because a bigger order would otherwise jump the queue.

```mermaid
flowchart LR
  C1["Client 1<br/>throttle 200 msg per s"] --> GA["Gateway A"]
  C2["Client 2<br/>throttle 200 msg per s"] --> GA
  C3["Client 3<br/>throttle 200 msg per s"] --> GB["Gateway B"]
  GA -->|"bounded queue"| SQ["Sequencer<br/>merge by arrival, stamp"]
  GB -->|"bounded queue"| SQ
  SQ --> BK1["Book thread NPKIND"]
  SQ --> BK2["Book thread LUMORA"]
  SQ -->|"queue full"| REJ["Fast reject<br/>with reason, never silent delay"]
```

**What "fair" means under overload.** Suppose a news event sends 300,000 messages a second to an engine built for 100,000. You have three choices, and only one is fair:

| Option | What happens | Fair? |
|---|---|---|
| Queue everything | Delay grows to seconds, and all prices are old when orders arrive | No: everyone gets a worse price than they asked for, and cannot see why |
| Drop at random | Some orders disappear | No: money instructions are lost at random |
| Limit each client, reject the extra with a reason | Every client gets a guaranteed share; extra messages get a clear reject | Yes, and it is documented |

Little's Law shows the problem with queueing. At 300,000 arrivals a second and 100,000 processed, the queue grows by 200,000 a second. After 5 seconds, a new order waits behind a million others, about 10 seconds. See [Little's Law](#sd-numbers/h-little-s-law-the-one-formula-you-ll-use-every-week) and [load shedding](#sd-resilience/h-load-shedding-and-admission-control) (rejecting extra work).

Two policy choices must be written down, not left to the code.
- **Cancels** often get a separate lane, so that a customer can always pull back an order during a rush. This changes the order between a cancel and a new order.
- **Fractions**: a 0.4-share sell may meet three 0.2-share buys at one price. First-in, first-out fills the first two. If the firm prefers sharing in proportion (pro-rata) for fractions, the disclosures (customer terms) must say so.

**What great candidates add:**
- A **fairness test in CI** (the automatic build): a million random orders run with different thread timings must give identical fills. Check them against a separate simple matcher.
- **Periodic batch auctions** (matching all orders at set times) are a known alternative that reduces the value of tiny speed differences. They have their own costs.
- Logging the **place in the queue at entry** for every order, so a complaint can be answered from the journal in minutes.

**Red flags:**
- "We'll make the lock fairer." A fair lock is not the same as order priority.
- Using the receive times of several gateway machines as the priority key.
- Queueing silently under load, so delay grows and nobody is told.

**Interviewer / Chief Risk Officer follow-up:** *A sell stop on NPKIND triggered off a cached price that was 1.8 seconds old. How does your design stop that?*

**Answer:** Market data enters the engine through the sequencer like any other input. So the engine always knows the sequence and time of its last price for each symbol. A stop order only fires on a **sequenced trade or quote event**, never on a saved "last price".

The engine also has an old-data rule for each symbol. If no price has arrived for 1 second in normal hours (an illustrative number, set by how often the stock trades), the symbol is marked old.

Then stops are held and market orders are rejected with the reason "market data unavailable". When the feed returns, the first fresh price is checked in sequence. Because it is all in the journal, a replay shows exactly which stops were held and why.

**Interviewer / Chief Risk Officer follow-up:** *A large client says your throttles are unfair because they send ten times more orders than anyone else. What's your answer?*

**Answer:** Fairness means equal treatment under published rules, not equal results for different amounts of traffic. The limit levels are in the client agreement, set by Prakash's risk policy. A client can ask for a higher level with matching credit limits.

We will not let one client's burst add delay to everyone else's orders, because that would quietly move priority in their favour.

---

### Q41. The crossing engine's p99 latency is 40 ms. Get it under 500 microseconds in .NET 10 without the garbage collector getting in the way.

> **The idea:** The slow cases mostly come from waiting: for memory clean-up, locks and thread switching. Remove the waiting before you tune the code.

**Short answer:**
- Most of a 40 ms tail (the slowest cases) in .NET is **garbage collection pauses, lock waiting and switching between threads**, not slow code.
- Remove all three from the hot path. Create everything in advance at start-up (order records, messages, buffers). Use structs and `Span<T>`.
- Pass messages through a **ring buffer** (the Disruptor pattern) to one **pinned thread** (fixed to a core) that loops while waiting.
- Move logging, saving and anything that creates objects to other threads.
- Then prove it with a test that fails the build if the hot path creates even one byte of new memory. Measure the slow cases with a histogram, not an average.

**Full answer:**

Think of a restaurant kitchen during service. Creating objects is taking a new pan. Garbage collection is the moment the whole kitchen stops to wash up. You want enough clean pans stacked before the doors open, and washing only when it is quiet.

Where the 40 ms came from, measured with a delay histogram over a busy hour:

| Cause | Share of p99 tail | Fix |
|---|---|---|
| Gen0 and Gen1 garbage collections (GCs), caused by about 2 KB of new objects per order | About 35% | No new objects on the hot path |
| Waiting for price-level and order-ID map locks | About 30% | One writer, no locks |
| Waiting in the thread pool because of `async` and `Task` | About 20% | A simple loop on its own thread |
| Network calls to a cache for limits | About 10% | Limits in memory, updated by sequenced events |
| Actual matching and checks | About 5% | Nothing: matching was never the problem |

```mermaid
flowchart LR
  NIC["Network input"] --> DEC["Decoder thread<br/>parse into preallocated slot"]
  DEC --> RB["Ring buffer<br/>Disruptor-net 6.0.1"]
  RB --> ENG["Engine thread<br/>pinned core, busy spin"]
  ENG --> RB2["Output ring buffer"]
  RB2 --> PUB["Publisher thread<br/>FIX and drop-copy"]
  RB2 --> JRN["Journal thread<br/>batch write"]
  RB2 --> LOG["Log thread<br/>binary events"]
```

The rules for the hot path:

- **Create in advance.** At start-up, create 2 million order records in an array, with a list of free positions. No `new` for each order.
- **Structs and spans.** Fixed-layout message structs in ring-buffer slots; read bytes with `ReadOnlySpan<byte>`, never `string.Split`.
- **Whole-number prices.** `long` ticks and `long` micro-shares. `decimal` is still right for ledger money. On the hot path a 64-bit whole number is faster and just as exact for a fixed tick.
- **No hidden memory creation.** No LINQ, lambdas that capture variables, boxing, `async` or exceptions for normal control in the engine loop.
- **Threads.** One engine thread per group of books, fixed to its own core, looping and never sleeping. The price of fast slow-cases is one full core per engine.
- **GC and warm-up.** Use a low-latency GC mode with a large Gen0 budget (`GCSettings.LatencyMode` and runtime GC settings). This is the general shape only, so check the current docs for .NET 10. Run a fake trading session at start-up. Then the JIT compiler (tiered JIT and dynamic PGO) has optimised the busy methods before the open.

A test that makes sure it stays true:

```csharp
[Fact]
public void Matching_hot_path_allocates_nothing()
{
    var engine = TestEngines.WarmCrossingEngine(symbols: 50, restingOrders: 100_000);
    var input = TestOrders.RandomStream(seed: 42, count: 1_000_000);

    long before = GC.GetAllocatedBytesForCurrentThread();
    foreach (ref readonly var msg in input.AsSpan())
        engine.Apply(in msg);                      // struct in, struct events out
    long after = GC.GetAllocatedBytesForCurrentThread();

    Assert.Equal(0, after - before);
}
```

Measure what customers feel. Vikram's team set this budget for CrossEngine v2, with the illustrative ApexWealth load inside one Azure proximity placement group:
- matching itself about 5 µs at p99;
- about 200 µs at p99 from gateway receipt to acknowledgement;
- this includes the batched journal write (40 µs) and the copy to the standby (100 µs).

That is inside the 500 µs target, down from 40 ms. Network time from the customer is extra, and in a cloud region it is usually the larger number.

**What great candidates add:**
- They separate **engine delay** from **end-to-end delay** and say which one the customer feels.
- They name the licence and version of what they would use: Disruptor-net 6.0.1 is Apache 2.0. They would still read the code before putting it on the money path.
- They mention **coordinated omission**: a load test tool that waits for each reply reports the slow cases as better than they are. Use a fixed-rate tool and a histogram.

**Red flags:**
- "Turn off the GC." You cannot, and no-GC regions only delay the pause.
- Averages instead of percentiles.
- Rewriting in C++ as the first answer. The language is rarely the problem; new objects, locks and thread switches are.

**Interviewer / Chief Risk Officer follow-up:** *You've made one thread do all the matching. What happens when that thread is busy for 200 µs on a huge sweep?*

**Answer:** Every order behind it on that book waits. That is on purpose, because price-time priority requires it: you cannot match the next order until the book shows this one. We limit the harm in three ways.

Books are split across several engine threads by symbol, so a large order on LUMORA does not delay NPKIND. Order size limits in pre-trade risk limit how many price levels one order can pass through.

And we watch the processing time of each book; a book that is often busy gets its own thread.

**Interviewer / Chief Risk Officer follow-up:** *How do you know the zero-allocation property still holds after next month's release?*

**Answer:** The memory test runs on every pull request that touches the engine. There is also a delay test that replays a real busy day from the journal at a fixed rate. Creating new memory fails the build.

A change of more than 10% in p99.9 needs Vikram's approval. In production, any Gen1 collection in the engine process during trading hours calls the on-call engineer.

---

### Q42. Pre-trade risk must add less than 50 microseconds per order. Which checks run, where do they run, and how do you keep them correct?

> **The idea:** A network call can't fit in this time budget. Keep the data in memory, next to the order, with one owner for each group of accounts.

**Short answer:**
- Run every check **inside the process, in memory, on the order's path**, with no network call.
- Keep data for each account (buying power, open orders, positions) owned by a **single writer per group of accounts**. Keep fixed data (limits, restricted lists, reference prices) as read-only copies that are swapped in one step.
- The checks are those the US Market Access Rule (SEC Rule 15c3-5) expects: credit and capital limits, and blocks on wrong orders (size, total value, price collars). Regulatory checks are also needed.
- Each check is a few whole-number comparisons. The expensive part is the **buying-power hold**, which must happen together with accepting the order (atomically).

**Full answer:**

An airport gate agent checks boarding passes against a list already on the desk. Nobody phones the airline for each passenger. Anything that needs a phone call (a credit committee, a manual review) happens before the order, not during it.

The Market Access Rule says broker-dealers with market access must keep credit or capital limits, set in advance, for each customer and for the firm. They must block wrong orders and run regulatory checks before the order. All of this must be under their "direct and exclusive control". That shapes the list:

| Check | Example limit (illustrative) | Cost |
|---|---|---|
| Duplicate ClOrdID per session | Reject repeats in a 24-hour window | Hash lookup |
| Max quantity per order | 50,000 shares retail | 1 comparison |
| Max notional per order | $250,000 retail | 1 multiply, 1 comparison |
| Price collar vs reference | Limit within 5% of reference for stocks above $3 | 2 comparisons |
| Market data freshness | Reference tick under 1 s old | 1 comparison |
| Restricted and halted list | Symbol not restricted or halted | Bitset lookup |
| Short sale locate | Locate on file for SellShort | Lookup |
| Buying power and hold | Cash plus credit minus holds covers the worst case | Read, compare, write |
| Order rate per account | 20 orders a second | Token bucket |

Prakash approved a **time budget** for an institutional order. It runs from arrival at the gateway to leaving on the network. It is for a tuned .NET 10 machine with its own cores, and it is shown below. These are illustrative p99 targets, about 84 µs in total. The p50 total is about 27 µs.

```mermaid
pie title Order path budget at p99, about 84 microseconds
  "Gateway parse, session, throttle" : 20
  "Risk, all stateless checks" : 4
  "Risk, buying-power reservation" : 2
  "OMS order ID and state transition" : 3
  "Journal write, batched" : 40
  "Router, venue selection and encoding" : 15
```

The pre-trade checks themselves take about 6 µs of that at p99, well inside the 50 µs they are allowed to add. The journal write is the biggest item, and it is what lets you audit the decision.

Correct results come from three habits:
- **Single writer:** the account group's thread is the only code that changes buying power. So two orders from one customer cannot both spend the same dollars (the wallet's $500 double-spend, now in trading).
- **Snapshots:** limits change through an approved process and become a fixed copy (snapshot) with a version number. Every decision records the version it used.
- **Fail closed:** if the reference price is old or the limits snapshot is missing, market orders are rejected, not allowed through.

**What great candidates add:**
- 50 µs is possible only **inside** the process; one network call to a risk service would use more than the whole budget. The code can still be a library that Prakash's team owns.
- Every rejection is logged with the check, the limit and the snapshot version.
- **Pre-trade** checks (they block, in microseconds) are separate from **post-trade** monitoring (milliseconds to minutes): positions across venues, stops on losses, surveillance (watching for abuse).

**Red flags:**
- "We call the risk microservice over gRPC." That takes hundreds of microseconds at best.
- Reading buying power from a cache and writing it later. That is a race.
- No price collar on market orders.

**Interviewer / Chief Risk Officer follow-up:** *"A customer of your retail trading platform sends a Market Order as a major earnings surprise hits. The stock price gaps up 18% in 50 milliseconds as the platform routes it. How do pre-trade buying-power collars and order state transitions protect both the customer and your brokerage from negative account balances?"*

**Answer:**

In plain English: a market order says "buy now at whatever the price is". That is fine when the price hardly moves between the tap and the fill. It is dangerous when the price jumps faster than the customer can see. The protection has four parts that work together:
1. **collar** the price (set a limit around it);
2. **convert** the market order into a marketable limit order;
3. **hold** buying power at that limit;
4. move the order through **clear states**, so the hold is always released or turned into a real charge.

**The example, with numbers** (year 3, month 6, from [Chapter 9](#fin-risk-settlement)). Lumora Health (LUMORA) has a reference price of **$50.00** and a best offer of **$50.02**. A customer with a cash account has **$10,000.00** of settled cash and nothing else.

She taps "Buy 190 LUMORA at market". At 10:30, surprise results come out, and within **50 milliseconds** the best offer jumps from $50.02 to **$59.03** (+18%).

| | Old design (what happened) | With a 5% collar and a hold |
|---|---|---|
| Order sent | Market, 190 shares | Limit $52.52, 190 shares, Day |
| Buying power checked at | $50.02, the last offer | $52.52, the limit price |
| Hold placed | 190 × $50.02 = $9,503.80 | 190 × $52.52 + $5.00 fee buffer = **$9,983.80** |
| During the price jump | 60 filled at an average of $54.97 ($3,298.20), then LULD Limit State and a 5-minute pause | Nothing offered at or below $52.52, so the order waits |
| During the pause | A 30-second timer marks the order Done and releases $6,205.60; she spends $6,600.00 on another stock | The order stays live and the hold stays; available is $16.20 |
| Reopening auction at $58.40 | The other 130 filled: 130 × $58.40 = $7,592.00 | Still waiting at $52.52 until she cancels or raises it |
| Customer balance | $10,000.00 − $3,298.20 − $6,600.00 − $7,592.00 = **−$7,490.20** | $10,000.00, of which $9,983.80 is held; never below zero |
| Who takes the loss | The broker pays $7,490.20, then asks the customer for it; by the close, 312 accounts were below zero by $412,600 | Nobody |

**Step 1: the collar.** When the order arrives, pre-trade risk takes a **reference price**: the best offer from a fresh quote (under 1 second old). It uses the last trade only within the old-data limit.

It applies a collar: 5% for stocks above $3.00, wider for cheaper stocks (illustrative levels; ApexWealth's real values are Prakash's policy). For a buy: limit = reference × (1 + 5%) = $50.02 × 1.05 = $52.521, rounded **down** to the $0.01 tick = **$52.52**.

Rounding up would let the customer pay more than the collar promised. For a sell, the limit is reference × 0.95, rounded **up**. The limit is also capped at the upper LULD band.

**Step 2: change it to a marketable limit order.** The order leaves ApexWealth as a **limit order at $52.52** (OrdType 2), not a market order (OrdType 1). It is "marketable" because $52.52 is above the best offer, so it normally fills at once at the real market price.

The limit matters only when the market moves away fast. ApexWealth sends it as a **Day** order (TimeInForce 0). In a price jump, the app says clearly: "Your order is waiting at $52.52 because the price moved more than 5%." The customer can cancel it or raise the limit, which runs all the checks again. (Some brokers send IOC instead, so nothing waits. In both cases the customer never pays more than the price she was shown.)

**Step 3: the buying-power hold.** The account group's thread calculates the worst case at the **limit**, not the last price. That is 190 × $52.52 = $9,978.80, plus a $5.00 fee buffer = $9,983.80. It checks the available buying power (settled cash $10,000.00 minus existing holds $0.00).

It places a hold of $9,983.80 and only then sends the order. Both steps are one atomic action on the single writer. So a second order one microsecond later sees $16.20 available, not $10,000.00.

**Step 4: the state machine.** Every change of state moves money in the hold records:

```mermaid
stateDiagram-v2
  [*] --> Received
  Received --> RiskRejected: collar or buying power fails
  Received --> PendingNew: hold placed at limit price
  PendingNew --> Working: venue or engine accepts, OrdStatus 0
  PendingNew --> Rejected: venue rejects, release hold
  Working --> PartiallyFilled: ExecType F, debit fill, keep remaining hold
  PartiallyFilled --> PartiallyFilled: further fill
  PartiallyFilled --> Filled: last fill, release unused hold
  Working --> Filled: full fill, release unused hold
  Working --> Canceled: customer cancel or end of day, release hold
  PartiallyFilled --> Canceled: cancel or end of day, release rest of hold
  Working --> Paused: LULD trading pause, keep hold
  Paused --> Working: market reopens
  Working --> UnknownAtVenue: no response before timeout
  UnknownAtVenue --> Working: status reply received
  UnknownAtVenue --> Canceled: cancel confirmed
  RiskRejected --> [*]
  Rejected --> [*]
  Filled --> [*]
  Canceled --> [*]
```

The rules for the states:

- **Hold until the final state.** Money stays held in `PendingNew`, `Working`, `PartiallyFilled` and, very importantly, `Paused` and `UnknownAtVenue`. If the market pauses or the gateway times out, we do not know whether the venue will fill us. So we release nothing until an execution report, a status reply or a confirmed cancel arrives. Releasing on a local timer is exactly how the old design got −$7,490.20.
- **A fill turns hold into a charge.** A fill of 40 shares at $52.40 takes $2,096.00 from cash. It reduces the hold by 40 × $52.52 = $2,100.80. The $4.80 difference returns to buying power at once. The other 150 shares stay held at 150 × $52.52 + $5.00 = $7,883.00 until they fill or are cancelled.
- **A final state releases the rest.** On `Canceled`, `Rejected` or `Filled`, any remaining hold is released in the same atomic step that records the final state.
- **Fills use ExecType F (Trade)**, and the order status moves through 0 (New), 1 (PartiallyFilled), 2 (Filled) or 4 (Canceled). OrdStatus 5 (Replaced) is deprecated, so ApexWealth does not use it.

Here is a partial fill during the jump, to show that the numbers stay safe whatever happens:

| Event | Filled | Cash | Hold | Available |
|---|---|---|---|---|
| Accepted | 0 | $10,000.00 | $9,983.80 | $16.20 |
| Fill 40 at $52.40 | 40 | $7,904.00 | $7,883.00 | $21.00 |
| Price gaps to $59.03, customer cancels the remainder | 40 | $7,904.00 | $0.00 | $7,904.00 |

The worst case for this customer is that she paid $52.52 a share. That is exactly what the collar told her could happen. She can never go below zero, because the hold was set at the worst price at which the order could fill.

```mermaid
sequenceDiagram
  autonumber
  participant C as Customer app
  participant R as Pre-trade risk
  participant A as Account partition
  participant V as Broker or venue
  C->>R: Buy 190 LUMORA at market
  R->>R: reference offer 50.02, fresh, collar 5 pct, limit 52.52
  R->>A: reserve 190 x 52.52 + 5.00 = 9,983.80
  A-->>R: hold placed, available 16.20
  R->>V: NewOrderSingle, OrdType 2, Price 52.52, TIF 0
  V-->>R: ExecutionReport, ExecType 0, OrdStatus 0, resting
  Note over V: Earnings surprise, offers jump to 59.03 in 50 ms
  Note over V: LULD Limit State, then a 5-minute pause
  R->>A: order Paused, keep the 9,983.80 hold
  R-->>C: Your order is waiting at 52.52 because the price moved more than 5 pct
```

**What else protects the firm.** The collar protects one order. Firm-wide credit limits under the Market Access Rule and the old-data rule protect the rest. Company results usually come out **outside normal hours**, when many brokers accept only limit orders; this one came at 10:30.

In normal hours, **Limit Up-Limit Down** bands (5% for Tier 1 stocks above $3.00, 10% for Tier 2) turn an 18% jump into a limit state. If it does not end within 15 seconds, there is a 5-minute pause.

LUMORA is Tier 2, so trades could happen only between $45.00 and $55.00 around its $50.00 reference. But a market order that **waits through the pause** can fill in the reopening auction at the new price.

That is how the last 130 shares in the old design filled at $58.40. LULD is the market's control; the collar is ours.

**For margin accounts**, the hold is against margin buying power, not cash. The FINRA Rule 4210 changes replaced the pattern day trader rule with intraday margin standards (from 4 June 2026, with compliance by 20 October 2027).

So the state machine is the same, but the buying-power formula is different. Check the current rules before you quote one.

**Interviewer / Chief Risk Officer follow-up:** *A customer says, "I chose a market order. Why did you change it into a limit order without asking?"*

**Answer:** We tell customers before they ask. The order screen says "Market orders are protected with a 5% price limit", and the confirmation shows the limit used. Both are in the order-handling terms that Rekha's team owns.

Without the limit, the LUMORA order filled 60 shares at $54.97 and 130 at $58.40 in the reopening auction. The customer ended at −$7,490.20, money she did not know she was spending. FINRA Rule 5310 asks for reasonable effort to get the best price in the current conditions, and a collar that blocks an 18% jump fits that.

A customer who wants a different limit can enter one.

---

### Q43. Stream live prices to 1 million connected retail clients. Market data went stale for 4.1 seconds last month while prices kept displaying. Design it so that can't happen silently again.

> **The idea:** A person can't read every price change, so send only the newest state. Each price also needs a time, so an old one looks old.

**Short answer:**
- Separate **ingest** (taking in exchange or vendor feeds as internal price messages) from **distribution** (sending to clients).
- Retail screens do not need every price change. So **conflate**: keep only the newest state for each symbol and send each client at most a few updates a second for each symbol. Group them into one frame.
- Send through a layer of WebSocket edge servers (Azure Web PubSub or your own gateways) that hold the subscriptions.
- Every message carries a **sequence number and a source time**, every channel has a **heartbeat**, and the client greys out any price older than a limit.
- Old data must look old.

**Full answer:**

Think of a stadium scoreboard: thousands of small events happen, but the board updates a few times a second and everyone reads the same board. If its feed dies, a good board shows "updating…" and does not freeze on the last score.

**The numbers** (illustrative peak, year 3):

| Quantity | Value |
|---|---|
| Concurrent clients | 1,000,000 |
| Symbols subscribed per client, average | 20 |
| Symbols in the universe | 6,000 |
| Raw quote and trade updates, peak | 200,000 a second |
| Conflation rate per symbol per client | 4 a second |
| Frames per client per second | at most 4, each carrying every changed symbol |
| Frame size, average | about 300 bytes after compression |
| Outbound | 4 × 1,000,000 × 300 B ≈ 1.2 GB a second, about 9.6 Gbps |
| Connections per edge node (illustrative) | 25,000, so 40 nodes plus 50% headroom = 60 |

Without conflation, one busy stock such as LUMORA during results (for example 5,000 updates a second with 300,000 clients watching). It would alone be 1.5 billion messages a second. Conflation is not a small improvement; it is the design.

```mermaid
flowchart LR
  subgraph ingest["Ingest"]
    FEED["Exchange and vendor feeds"] --> FH["Feed handlers<br/>A and B lines, gap detection"]
    FH --> NORM["Normaliser<br/>sequence, source time"]
  end
  NORM --> EH["Event Hubs<br/>partition by symbol"]
  EH --> CONF["Conflator<br/>latest state per symbol, 250 ms tick"]
  CONF --> EDGE["Azure Web PubSub<br/>or WebSocket edge nodes"]
  EDGE --> APP["1M clients<br/>age check per price"]
  CONF --> SNAP["Snapshot store<br/>Azure Managed Redis"]
  SNAP -.->|"join or reconnect"| EDGE
```

Five design points matter most:

1. **Two lines and gap detection.** Feed handlers combine the A and B copies of a feed by sequence number. A gap asks for a snapshot (a full current copy).
2. **Split by symbol.** Order only matters within one symbol ([why a key gives you ordering](#messaging-delivery/h-why-a-key-gives-you-ordering)).
3. **Snapshot plus changes.** A client that connects gets a numbered snapshot from the snapshot store, then the changes; a sequence gap is fixed with a new snapshot.
4. **Entitlements (who may see what) checked when subscribing.** Venues treat real-time and delayed data differently and often charge per user. So the edge checks rights and logs who saw what. Check each venue's current policies.
5. **Separate from trading.** Pre-trade risk reads its own numbered reference data, so a slow screen can never cause a wrong collar.

**The 4.1-second old-data incident** (year 3, month 1). The connection between a feed handler and the market data vendor went quiet without disconnecting, and the handler's 30-second heartbeat timeout noticed nothing. The conflator kept sending the last state again, with new frame times, next to a green "Live" dot.

In those 4.1 seconds, 112 customers bought NPKIND at market while looking at a $41.20 ask, and filled at an average of $41.95. The fix is **honest times**:

```mermaid
sequenceDiagram
  autonumber
  participant FH as Feed handler
  participant CF as Conflator
  participant ED as Edge
  participant CL as Client
  FH->>CF: NPKIND quote, ask 41.20, seq 9,001, source time 09:42:07.100
  CF->>ED: frame, NPKIND seq 9,001, source time 09:42:07.100
  ED->>CL: frame
  Note over FH: Vendor connection goes quiet but stays open
  CF->>ED: heartbeat every 250 ms, last source time 09:42:07.100
  ED->>CL: heartbeat with last source time
  CL->>CL: age over 2 s, grey out NPKIND, show delayed badge
  CF->>CF: no NPKIND tick for 1 s in regular hours, flag symbol stale
  CF-->>FH: health alarm, fail over to B line
```

The rule: frames carry the **source time** of the data, never the time of sending. The client calculates age = now − source time (corrected for clock difference using heartbeats) and changes the display when the age passes 2 seconds.

The same old-data flag goes to pre-trade risk, which rejects market orders on that symbol (Q42).

**Build or buy the edge?** ApexWealth chose the managed Azure Web PubSub service for the retail apps. Check the current limits for connections and messages per unit before sizing. For institutional clients, it chose its own binary edge on AKS. [Web PubSub vs SignalR Service](#sd-networking/h-real-time-on-azure-web-pubsub-vs-signalr-service) and [scaling WebSockets](#sd-scaling/h-scaling-websockets-the-connection-is-state) compare the options.

**What great candidates add:**
- **Reconnect storms**: after an edge server restarts, 25,000 clients reconnect at once. Random waiting times before retry and snapshot reads from Redis keep it calm.
- **Send per symbol, not per client**: the conflator publishes LUMORA once to the LUMORA group.
- **Time from price to screen** measured by test clients as a product metric (covered in the [Observability and SRE track](#sre-story)).

**Red flags:**
- Sending every tick to every client.
- Frames stamped with the send time, so old data looks fresh.
- Using the display feed as the risk reference price.

**Interviewer / Chief Risk Officer follow-up:** *A client screenshots a price that "never existed" and says they traded on it. How do you answer?*

**Answer:** From the records. Every frame carries a symbol sequence number and source time, and the conflator saves what it published for each symbol. We match the screenshot's number with the normalised feed and the venue's record.

It may be a real quote, a delayed one shown without a warning label, or a display bug. If our screen was wrong and the customer acted on it, Rekha's team decides how to put it right. We can prove exactly what we showed and when.

**Interviewer / Chief Risk Officer follow-up:** *Exchange fees for real-time data are per user. Finance says the bill is too high. What can architecture do?*

**Answer:** Make the rights match the real use. Show delayed data on screens that do not need real-time data. Switch to real-time when the user opens an order screen, if the venue's terms allow it. Count real-time users from the edge's rights log, so that idle sessions are not billed. The policy belongs to Seema and Rekha; the design makes it possible.

---

## Part 2 · Money correctness

**The candidate:** "50,000 transfers a second? I'd add servers until it fits."

**Prakash:** "Almost every transfer also touches our fee account. Where do your new servers stand?"

**The candidate:** "In a queue, all in front of the same account."

**Prakash:** "Then tell me about that account."

### Q44. The ledger must post 50,000 transfers a second at peak. A handful of accounts (fees, settlement, the omnibus) touch almost every transfer. Design it.

> **The idea:** One account that every transfer touches makes everyone queue. Split the accounts across shards, and split the busy ones too.

**Short answer:**
- Keep the ledger **append-only** (entries are added, never changed) and treat balances as calculated from it.
- **Shard by account** (split the data by account), so most transfers use only one shard.
- Fix **hot accounts** (accounts used by almost every transfer) by splitting each into N sub-accounts that are added up for reports. Or post them in **batches**.
- Run one **single writer per shard** that applies transfers in batches (group commit), so one database trip carries hundreds of transfers.
- Transfers between shards go through a **clearing account** on each shard, in two steps, each balanced on its own.
- Customer accounts with limits still get an exact, atomic balance check.

**Full answer:**

In double entry, every transfer writes at least two entries that add up to zero. So 50,000 transfers a second is at least 100,000 entries a second. The problem is not the total; it is the **hot spots**.

Every top-up, settlement and payout added a fee to `Revenue:Fees`, and every trade used `Omnibus:Settlement:USD`. One balance row under a lock handles a few thousand updates a second at best (measure yours). So at 50,000, the fee account becomes a queue for the whole ledger.

It is the same hot key problem as a flash sale, now in accounting ([hot-key fixes](#sd-replication-sharding/h-hot-key-fixes)).

**A quick calculation with 16 shards:**

| Quantity | Value |
|---|---|
| Transfers at peak | 50,000 a second |
| Shards, by hash of the customer account ID | 16 |
| Transfers per shard | 3,125 a second |
| Batch window per shard writer | 2 ms |
| Transfers per batch | about 6 |
| Commits per shard | 500 a second, each a single multi-row insert |
| Fee sub-accounts | 64, so 50,000 ÷ 64 ≈ 780 postings a second each |

```mermaid
flowchart LR
  API["Transfer API<br/>idempotency key"] --> RT["Router<br/>hash of debit account"]
  RT --> W1["Shard 1 writer<br/>single thread, 2 ms batches"]
  RT --> W2["Shard 2 writer"]
  RT --> W16["Shard 16 writer"]
  W1 --> DB1["Azure SQL Database<br/>append-only entries"]
  W2 --> DB2["Azure SQL Database"]
  W16 --> DB16["Azure SQL Database"]
  W1 -.->|"fee leg to sub-account 1 of 64"| DB1
  DB1 --> RB["Balance projections<br/>and daily trial balance"]
  DB2 --> RB
  DB16 --> RB
```

**Three ways to reduce load on a hot account**, and when each fits:

| Technique | How it works | Good for | Cost |
|---|---|---|---|
| **Sub-accounts** | `Revenue:Fees` becomes `Revenue:Fees:00` to `:63`; the posting picks one by transfer ID | Accounts that only receive money (no balance check needed) | Reports must add 64 rows |
| **Delayed batch posting** | Customer entries post for each transfer; the fee entry goes to a holding (suspense) account on each shard, and a job posts one total every second | House accounts where exact values during the day are not needed | The house balance is one second behind |
| **Single writer with balance in memory** | One thread owns the account, keeps the balance in memory and journals the entries | Accounts that **need** a balance check, like the omnibus | Limited to what one thread can do, with group commit |

**The customer side stays exact.** Remember the wallet double-spend from year 1, month 2: a $500.00 balance and two $400.00 transfers at once. It cannot happen when each account belongs to one shard writer. The writer applies the first $400.00 (balance $100.00). It rejects the second with "insufficient funds", before either is saved.

There is no row lock and no race, because there is only one writer. [The Databases track on concurrency](#db-concurrency) covers isolation levels and locking. Here, the single writer means the database only ever gets inserts.

**Transfers between shards.** Customer A on shard 3 pays customer B on shard 11. One transaction across two databases is expensive. So split it into two balanced halves through clearing accounts:

```mermaid
sequenceDiagram
  autonumber
  participant API as Transfer API
  participant S3 as Shard 3 writer
  participant OB as Outbox relay
  participant S11 as Shard 11 writer
  API->>S3: transfer T-901, A pays B 250.00, key T-901
  S3->>S3: Dr A 250.00, Cr Clearing-3-to-11 250.00, plus outbox row
  S3-->>API: accepted, pending credit
  OB->>S11: credit leg T-901
  S11->>S11: Dr Clearing-11-from-3 250.00, Cr B 250.00, dedupe on T-901
  S11-->>OB: done
  Note over S3,S11: Clearing-3-to-11 and Clearing-11-from-3 net to zero at every reconciliation
```

Each half balances on its own shard. A check during the day confirms that every pair of clearing accounts adds to zero, so a stuck transfer shows within minutes. [Make it one write](#messaging-outbox/h-the-insight-make-it-one-write) explains the outbox that makes the second half reliable.

**What great candidates add:**
- The **transfer ID as idempotency key** on both halves, so a repeated relay cannot credit B twice.
- Hashing the **customer ID**, not the account ID, so a customer's wallet and trading cash are on one shard.
- **Daily balance snapshots**, so a balance is "snapshot plus today's entries". [The Databases track on PostgreSQL at scale](#db-postgres-scale) covers splitting entries by date.

**Red flags:**
- `UPDATE accounts SET balance = balance + @x` on the hot path. That is the year 1 changing balance again, now at 50,000 a second.
- A transaction across shards for every transfer.
- Sub-accounts for an account that needs a balance check, with no answer for how to check it.

**Interviewer / Chief Risk Officer follow-up:** *A shard writer crashes mid-batch. What state is the ledger in?*

**Answer:** Exactly the state of the last saved batch. A batch is one database transaction, so either all six transfers in it are saved or none are. The writer replies to callers only after saving, so no caller believes in a transfer that is not there.

On restart, the new writer (with a higher epoch, so the old one cannot write) reloads balances from the latest snapshot plus later entries. Callers who timed out retry with the same idempotency key, which either finds the saved transfer or applies it for the first time.

**Interviewer / Chief Risk Officer follow-up:** *Seema wants the fee revenue balance to the cent, intraday, for a board slide. Your design posts fees once a second. Is that a problem?*

**Answer:** No. Revenue during the day = the posted `Revenue:Fees` sub-accounts + the fee holding balances on each shard, both exact to the cent. The holding account has a rule so that it cannot hide anything else: it only receives fee entries and only moves them to revenue. It must be zero after the end-of-day run.

---

### Q45. ApexWealth moves money between USD and INR. Design multi-currency reconciliation, including what happens to the breaks.

> **The idea:** Each currency is checked against its own outside source. Every difference gets a type, an owner and a proper way to close it.

**Short answer:**
- Reconcile **each side in its own currency** with an independent source:
  - the USD side against the US bank and card processor files;
  - the INR side against the Indian partner bank statement;
  - the currency exchange against the FX provider's confirmation.
- Match on stable references and compare amounts in **minor units**, with no allowed difference by default.
- Label every mismatch as a **break** with a type (timing, amount, missing, duplicate), an owner, an age and a size (materiality).
- Breaks have a lifecycle. They are closed only by a **correcting ledger entry or a proven explanation**, never by editing data.

**Full answer:**

Reconciliation is like checking your card statement against your receipts, every day, for each currency and each other party. The ledger is only a claim until the outside world agrees.

**A money transfer example.** A US customer sends **$1,000.00** to a family member's bank account in India.

| Leg | ApexWealth ledger | Outside source | Source amount |
|---|---|---|---|
| USD debit | Dr Customer wallet $1,000.00, Cr FX clearing USD $995.00, Cr Revenue fees $5.00 | US partner bank statement, outgoing to FX provider | $995.00 |
| FX conversion | $995.00 at 83.1600 = ₹82,744.20 | FX provider confirmation | ₹82,744.20 at 83.1600 |
| INR credit | Dr FX clearing INR ₹82,744.20, Cr Payout clearing INR ₹82,744.20 | Indian partner bank statement | ₹82,744.20 paid, plus a separate ₹2.50 charge line |

The rate is illustrative: mid-market ₹84.00 to the dollar, and ApexWealth's customer rate 1% worse at ₹83.16, as in [Chapter 2](#fin-ledger).

ApexWealth's INR bank balance is ₹2.50 lower than its ledger expects: a **break**. The statement has a ₹2.50 charge line (illustrative). The contract says the firm pays it, and the receiver got the full ₹82,744.20.

To fix it: Dr Bank charges expense ₹2.50, Cr Bank INR ₹2.50, with the break ID as a reference. If the charge had been taken from the receiver's money, we would have to repay the customer instead. That is why break types matter.

**Minor units differ by currency.** USD and INR use 2 decimal places, JPY 0, KWD and BHD 3 (ISO 4217). Store whole numbers in minor units with the currency: ₹82,744.20 is `8274420` paise. If the FX provider rounds for each trade and the ledger for each transfer, you will get 1-paisa breaks for ever.

So the contract fixes where and how to round. Amit's $14,000 was the same kind of bug.

**The life of a break**, which Pankaj's operations team works from:

```mermaid
stateDiagram-v2
  [*] --> Open: matcher finds a difference
  Open --> AutoResolved: known rule, timing or fee pattern
  Open --> Investigating: assigned to an owner
  Investigating --> PendingCorrection: cause found, correcting entry drafted
  PendingCorrection --> Resolved: entry approved by a second person and posted
  Investigating --> Escalated: over 3 days or over 10,000 USD
  Escalated --> PendingCorrection
  Investigating --> WrittenOff: under materiality, approved by finance
  AutoResolved --> [*]
  Resolved --> [*]
  WrittenOff --> [*]
```

**How the matcher works.** For each currency and value date:
1. match on the strongest key first (the end-to-end reference that ApexWealth puts on every payment);
2. then on weaker keys (amount, date, other party);
3. then on known patterns (fees, splits);
4. then label what is left.

Timing breaks are the most common and least worrying. A payment sent at 23:58 New York time appears on the Indian statement the next calendar day, so the matcher waits one cycle. **Age** is the worrying measure: a 30-day-old break is a loss nobody has admitted, or a customer who has not noticed yet.

**What great candidates add:**
- Reconciling **balances as well as transactions**, because matched transactions can agree while the opening balance was already wrong.
- Reading both formats for a while: the period when SWIFT allowed both MT and MX for cross-border payment instructions ended on 22 November 2025. But MT9xx statements are deprecated, not removed.
- **Breaks as a measure**: count, value and age for each other party, reviewed every week. See [reconciliation as the safety net](#services-resilience/h-step-10-reconciliation-the-safety-net).

**Red flags:**
- Allowing "a few cents" of difference by default. Allowed differences hide repeated errors; set them for each known cause.
- Reconciling only converted amounts in one reporting currency.
- Closing breaks by editing the ledger row.

**Interviewer / Chief Risk Officer follow-up:** *The FX provider's confirmation file is late every Friday. Your matcher raises 3,000 breaks each weekend. What do you change?*

**Answer:** A missing file is one exception for the whole **feed**, not 3,000 transaction breaks. The matcher first checks that the file is complete (the file is expected, and the record count at its end is correct).

It raises one "source missing" alert, while transactions wait in a "pending source" state with their own deadline. Meanwhile we reconcile the cash side through the bank, so if real money is wrong, we still know.

**Interviewer / Chief Risk Officer follow-up:** *Who can approve a write-off, and why does it matter?*

**Answer:** A write-off moves a difference into an expense account, so it is money leaving the books. It needs two people: the analyst who investigated and a finance approver from Seema's team. The limits depend on the amount (illustrative: up to $50 for operations leads, up to $5,000 for the financial controller, above that the CFO).

The break ID links the approval, the evidence and the ledger entry in the audit trail. Without this two-person rule, write-offs are the easiest place to hide fraud.

---

### Q46. Design exactly-once money movement between ApexWealth's ledger and an external payment provider.

> **The idea:** You can't make two separate systems act in one step. Record your intention with a unique key, then keep asking until you know the result.

**Short answer:**
- True exactly-once across two systems does not exist. What you build is **effectively once** (it acts as if it happened once).
- First write the intention and an **idempotency key** in your ledger (money moved to a "pending" account). Then send it to the provider **with the same key**.
- Treat every timeout as **unknown, not failed**. Find out what happened by asking the provider about that key, never by sending a new request.
- Post the final entries only after a definite answer.
- Daily **reconciliation** against the provider's settlement file catches anything that was missed.

**Full answer:**

Think of posting a cheque. If you hear nothing, you do not write a second cheque. You phone the bank and ask if cheque number 4521 has been paid. The cheque number is the idempotency key. The phone call is the status check. The bank statement at month end is reconciliation.

In year 1, week 2, ApexWealth charged 1,180 customers twice, $96,420 in repeated card charges. The cause was that a retry after a timeout made a second card charge with a new request. The new design:

```mermaid
sequenceDiagram
  autonumber
  participant APP as Payout service
  participant LED as Ledger
  participant OB as Outbox relay
  participant PSP as Payment provider
  APP->>LED: Dr Wallet 400.00, Cr Payouts pending 400.00, key PO-5521, plus outbox row
  OB->>PSP: create payout, Idempotency-Key PO-5521
  PSP--xOB: timeout, no response
  OB->>OB: mark PO-5521 Unknown, do not retry with a new key
  OB->>PSP: retry same request, Idempotency-Key PO-5521
  PSP-->>OB: 200, payout already exists, status processing
  PSP-->>APP: webhook, PO-5521 paid
  APP->>LED: Dr Payouts pending 400.00, Cr Bank clearing 400.00
  Note over LED,PSP: Next morning, the settlement file lists PO-5521 once, reconciliation matches
```

The payout's state machine is what keeps it safe:

```mermaid
stateDiagram-v2
  [*] --> Reserved: ledger hold posted, outbox row written
  Reserved --> Sent: request delivered with key
  Sent --> Unknown: timeout or 5xx
  Unknown --> Sent: retry same key
  Unknown --> Paid: status inquiry says paid
  Sent --> Paid: success or webhook
  Sent --> Failed: definitive decline
  Unknown --> Failed: provider confirms not created
  Failed --> Reversed: Dr Payouts pending, Cr Wallet
  Paid --> Settled: matched in settlement file
  Settled --> [*]
  Reversed --> [*]
```

The rules that make it work:

| Rule | Why |
|---|---|
| Ledger first, then the outside world | You can always undo your own pending entry; you cannot undo a payout already sent |
| One key for each business intention, used again on every retry | The provider removes repeats; a new key is a new payout |
| Timeout means Unknown | A timeout tells you nothing about whether the payout happened |
| Never reverse from Unknown | If you reverse an unknown payout that was really paid, the customer gets the money twice |
| Webhooks must be safe to repeat and may arrive before your own reply | Handle "paid" for a payout you still think is Sent |
| The settlement file is the final word | Webhooks get lost; the file does not |

Providers keep idempotency keys only for a limited time (check your provider's current documents), so retries must finish well before that. The UPI collect timeouts in year 1 were the same problem on a different payment system.

They were fixed the same way: an Unknown state plus status checks by transaction reference. (NPCI stopped P2P collect requests from 1 October 2025, according to secondary sources. But the pattern applies to every payment system that can time out.) The general theory is in [exactly-once, the myth and the careful version](#messaging-delivery/h-exactly-once-the-myth-and-the-careful-version) and [how an idempotency key works](#services-resilience/h-how-an-idempotency-key-works).

**What great candidates add:**
- A **timer on Unknown**: after 30 minutes it goes to Pankaj's queue, and the customer sees "processing", not "failed".
- The provider's idempotency is only as good as **their** storage, so reconciliation is still required.
- Webhook signatures are checked, and a webhook is only a hint to go and fetch the status.

**Red flags:**
- "We use a distributed transaction with the provider." Providers do not join your transactions.
- Creating the idempotency key inside the HTTP retry code, so each retry gets a new key.
- Treating a 500 error as "failed" and returning the money to the customer's wallet.

**Interviewer / Chief Risk Officer follow-up:** *The settlement file shows PO-5521 paid twice. Your ledger shows once. What now?*

**Answer:** Pankaj's team raises a duplicate break and asks the provider whether the second payout used the same key (their bug) or a different one (ours). The extra $400.00 has left the omnibus account. So we post Dr Receivable (money owed to us) $400.00, Cr Bank clearing $400.00 and start to get it back.

The customer is not charged twice; the firm carries the amount owed. If it was our bug, a test now proves that two payouts cannot share one intention.

**Interviewer / Chief Risk Officer follow-up:** *Why not just make everything synchronous and wait for the provider before writing anything?*

**Answer:** Because then a crash between "provider said paid" and "we wrote it down" loses the record of money that left. If we write the intention first, our ledger always knows about every payout that may exist.

Waiting calls are fine for the user's experience, but the saved record must come before the action in the outside system.

---

### Q47. A bad deployment corrupted account balances for three hours before anyone noticed. Rebuild them, and prove to the auditors that the result is right.

> **The idea:** The list of entries is the truth, and balances are only sums of it. So rebuild the sums, explain each difference and correct with new entries.

**Short answer:**
- Stop the damage from spreading. Find the **source of truth** (the append-only journal of entries, checked against outside statements).
- **Rebuild balances as a projection** (a view calculated from the entries) in a separate environment.
- Compare the rebuild with the damaged state, account by account, and explain every difference.
- Fix with **correcting entries** (never by editing rows), approved by two people.
- Prove that the data is sound with ledger digests (fingerprints) and a separate reconciliation, and tell customers and regulators what you must tell them.

**Full answer:**

In year 1, month 2, ApexWealth stored `Account.Balance` as a column that was overwritten, so there was nothing to rebuild from. By year 3 the ledger was append-only, with balances as projections. That is why the firm could survive this incident.

**The incident.** A release at 13:00 changed the fee calculator. For three hours, a bug took the transfer fee twice in the **balance projection** for 12,400 wallet accounts, while the entries themselves were correct. Customers saw balances $1.00 to $25.00 too low. Some got "insufficient funds" for payouts they could afford.

```mermaid
timeline
  title Balance corruption, year 3, a Tuesday
  13.00 : Deployment of fee calculator v41
  13.05 : Projection starts double-counting fees for 12,400 accounts
  15.40 : Support sees a rise in insufficient funds complaints
  16.05 : Intraday reconciliation flags projection vs entries mismatch
  16.10 : Projection writes frozen, payouts from affected accounts paused
  16.30 : Rollback to v40, rebuild started in a side environment
  18.45 : Rebuild verified, swapped in, payouts resumed
```

**The rebuild, step by step:**

```mermaid
flowchart TB
  F["1 · Freeze<br/>stop projection writes, pause payouts for affected accounts"] --> S["2 · Pick the truth<br/>append-only entries, digest verified"]
  S --> V["3 · Verify the truth<br/>ledger digest check, bank statement reconciliation"]
  V --> R["4 · Rebuild<br/>replay entries into a new projection, side environment"]
  R --> D["5 · Diff<br/>rebuilt vs corrupted, per account"]
  D --> E["6 · Explain<br/>every difference has a cause"]
  E --> X["7 · Correct<br/>swap projection, or post correcting entries"]
  X --> P["8 · Prove<br/>independent reconciliation, audit pack"]
```

Two cases need different fixes:

| What was corrupted | Fix | Why |
|---|---|---|
| The **projection** (calculated balances); entries are correct | Rebuild the projection from entries and swap it in | Nothing in the books was wrong; only the view was |
| The **entries** themselves (for example a fee posted twice) | Post a **correcting entry** for each affected transfer: Dr Revenue fees, Cr Customer wallet, reason code, incident ID | The books must show both the error and its correction |

The numbers: 12,400 accounts × about 9 entries since the last snapshot ≈ 112,000 entries to replay, which takes seconds. The slow part is the **comparison**. For example, an account that shows $1.00 too little is explained when it paid one fee of $1.00 in those three hours. The double fee explained 12,398 accounts. A separate, older bug explained 2, and these went to the breaks queue and were not "fixed" silently.

**Proving the data is sound.** The entries are in an **Azure SQL Database append-only ledger table**, with automatic digest storage in Blob Storage that cannot be changed. The check calculates the hashes again and fails on any mismatch, so the auditors can see that no entry changed.

Then there is a separate check that Seema signs. The total wallet balances in the rebuilt projection must equal the omnibus bank balance on the partner bank's statement. You subtract a list of payments still on the way.

[The event sourcing pattern](#dp-cqrs-event-sourcing/h-pattern-event-sourcing) covers rebuilding read models in general.

**What great candidates add:**
- **Pause only what is unsafe**: payouts from affected accounts, not the whole platform.
- **Customers who were harmed**: rejected payouts, failed bill payments, fees from other companies. Rekha's team decides how to put it right and whether to tell a regulator; check the current rules for each licence.
- The missing control: a **projection check during the day** every 5 minutes on a sample of accounts, which would have found this at 13:10, not 16:05.

**Red flags:**
- "Restore last night's backup." That loses every real transaction since midnight.
- Fixing balances with `UPDATE` statements, even with a ticket number.
- Rebuilding directly in production, with no comparison.

**Interviewer / Chief Risk Officer follow-up:** *Suppose the entries table itself was corrupted, not just the projection. What is your source of truth then?*

**Answer:** The digests tell us which blocks of entries are sound, and up to which point. After that, we rebuild the damaged period from separate records: the outbox and event log, provider and bank settlement files, and card network files.

Every rebuilt entry is marked as rebuilt, with its evidence, and reconciled against the bank, with Seema and the auditors involved. For example, the evidence can be one line in the bank's file. All this work is exactly why entries are append-only and have digests.

**Interviewer / Chief Risk Officer follow-up:** *How do you stop the same bug class from shipping again?*

**Answer:** A property-based test (a test with many random inputs) on every pull request that changes fee or projection code. It posts random transfers and checks that a projection rebuilt from entries equals the one updated step by step. For example, ten random transfers with fees must give the same balance both ways. Also a canary (a small trial) that compares old and new projections on copied live traffic before switching over ([automated rollback](#services-deployments/h-automated-rollback-let-the-robots-pull-the-brake)). And the check during the day. The developer who released v41 did nothing unusual; the pipeline had no test that could catch it, and that is what we fixed.

---

## Part 3 · Asset management at scale

**The candidate:** "The sums for 500 funds are quick. I only need enough machines."

**Prakash:** "It's evening, and one price hasn't arrived. What do your machines do?"

**The candidate:** "One fund waits. The other 499 go on."

**Prakash:** "Draw me that."

### Q48. ApexWealth now runs 500 funds. Every NAV must be calculated, checked and published before the distribution cut-off. Design the NAV pipeline.

> **The idea:** A NAV can't be calculated until its inputs are ready. Order the steps and the funds so one missing input delays only what depends on it.

**Short answer:**
- NAV (net asset value, the value of one fund unit) is a **data-readiness problem**, not a computing problem.
- For each fund, build a chain of dependent steps: positions after the day's trades, then prices at the **valuation point**, then FX at the agreed fixing time. Next come accruals and fees, corporate actions and the calculation. Last come **tolerance checks**, a human approval for exceptions, then publication.
- Run funds separately, in order of deadline, so one fund's missing price does not delay the other 499.
- Keep a saved, numbered copy of every input, so any NAV can be calculated again and explained later.

**Full answer:**

NAV per unit is simple: (market value of assets − liabilities, including fees owed) ÷ units outstanding, at the valuation point. For the **Apex Balanced Growth Fund** on day 120 (year 2, month 5), the corrected figures are:

| Item | Amount |
|---|---|
| Equities at closing prices (US $15,792,500; Indian ₹1,218,000,000 at the 16:00 fix of 87.00 = $14,000,000) | $29,792,500 |
| Corporate notes at dirty prices (clean plus accrued interest) | $7,980,000 |
| Cash and dividends receivable | $5,152,500 |
| **Total assets** | **$42,925,000** |
| Accrued management fee, custody and administration | $30,000 |
| Redemptions payable | $95,000 |
| **Total liabilities** | **$125,000** |
| **Net assets** | **$42,800,000** |
| Units outstanding | 4,000,000 |
| **NAV per unit** | **$10.7000** |

The crisis in year 2, month 5 broke three of these lines at once: FX taken at the wrong time (85.70 instead of 87.00). There was also a missed $26,750 management fee accrual and an ignored cut-off.

The published NAV was $10.7598. That is 0.56% too high and over the 0.50% error limit, and it moved $239,118.73 of value between investors. **The computing work is small**: 500 funds × 400 holdings = 200,000 valuations, which takes seconds.

Waiting for inputs and clearing exceptions take the time. So the design is about **dependencies and deadlines**:

```mermaid
flowchart LR
  POS["Positions<br/>trades to the cut-off"] --> CALC["NAV calculation<br/>per fund"]
  PX["Prices at valuation point<br/>primary and secondary source"] --> CALC
  FX["FX at the agreed fixing time"] --> CALC
  ACC["Accruals<br/>fees, interest, expenses"] --> CALC
  CA["Corporate actions<br/>ex-date events"] --> CALC
  CAP["Unit register<br/>subscriptions and redemptions"] --> CALC
  CALC --> TOL["Tolerance checks<br/>price moves, NAV move vs benchmark"]
  TOL -->|"clean"| PUB["Publish<br/>distributors, website, regulators"]
  TOL -->|"exceptions"| REV["Fund accountant review<br/>four eyes"]
  REV --> PUB
```

The evening timeline for funds valued at the US market close (times in ET, illustrative):

```mermaid
gantt
  title NAV evening for US-close funds, times ET
  dateFormat HH:mm
  axisFormat %H:%M
  section Inputs
  Market close and closing prices        :a1, 16:00, 20m
  Bond evaluated prices                  :a2, 16:00, 30m
  FX snapshot at agreed fixing           :a3, 16:00, 10m
  Trade capture to cut-off               :a4, 16:00, 30m
  section Calculation
  First NAV run, all ready funds         :b1, 16:30, 15m
  Tolerance checks and exceptions        :b2, 16:45, 45m
  Re-runs for corrected inputs           :b3, 17:15, 20m
  section Publish
  Four-eyes sign-off                     :c1, 17:15, 30m
  Publish to distributors, by 18.00      :c2, 17:45, 15m
```

**Tolerance checks** (checks for values outside normal limits) turn silent errors into exceptions before publication:

| Check | Example rule (illustrative) | Catches |
|---|---|---|
| Old price | Same price as yesterday for a heavily traded stock | Feed not updated |
| Price move | Over 10% from yesterday, with no corporate action | Wrong price, missed split (the NPKIND case) |
| NAV move compared with benchmark | Fund moved 2% more than its benchmark | Missing position, wrong FX |
| Accrual check | Daily fee accrual differs from rate × net assets ÷ 365 | Missed accrual |

**India adds a second clock.** SEBI's rules set the NAV used for a purchase. It depends on when the money is **realised** (received) in the scheme before the cut-off. The cut-off is 1:30 p.m. for liquid and overnight funds, and 3:00 p.m. for others. It is 3:00 p.m. for redemptions (withdrawals from the fund).

The SEBI (Mutual Funds) Regulations, 2026 replaced the 1996 Regulations from 1 April 2026, so check the current rules. Market close, order cut-off and publication deadline are three different times. Set them for each fund, and never write them into the code.

**Publishing part of the set** is the key operating choice. If 497 funds pass and 3 have exceptions, publish the 497. Holding all 500 punishes every investor in the other 497.

**What great candidates add:**
- **A version for every input** (price set v2, FX set v1, positions as of trade sequence N). Then any NAV can be calculated again exactly, months later.
- **A NAV error policy**: what size of error matters, who decides on compensation, who is told. It differs by country and fund type; check the current rules.
- The official NAV kept separate from the estimated values shown in apps during the day.

**Red flags:**
- One huge batch job for all funds, all or nothing.
- Prices taken "whenever the job runs" and not at the valuation point.
- No second price source and no check for old prices.

**Interviewer / Chief Risk Officer follow-up:** *At 17:30 you find the FX snapshot for 40 funds was taken at 15:00 instead of 16:00. The publication deadline is 18:00. What do you do?*

**Answer:** Run the 40 funds again with the correct FX set: inputs have versions, so it takes seconds. The tolerance checks run again, and Anita's fund accounting lead approves. If that cannot finish by 18:00, those 40 are published late, with a notice to distributors, and are not published wrong.

A late NAV is an incident; a wrong NAV that people traded on means paying compensation. The other 460 publish on time. Afterwards, we change the FX job to fail loudly if its time is not the set fixing time.

**Interviewer / Chief Risk Officer follow-up:** *Why do customers see "+12%" in the app while the factsheet says "+7%"?*

**Answer:** They answer different questions, and both are correct.
- The fund report (factsheet) shows **time-weighted return (TWR)**. It removes the effect of customers' deposits and withdrawals and measures the manager. GIPS requires TWR for composites (groups of similar portfolios) and pooled funds.
- The app showed **money-weighted return**, which includes the timing of that customer's own payments.
- A customer invested $10,000 at launch and added $7,600 at the day-60 low ($9.50). She had $19,260 on day 120: about 12% on her money (Modified Dietz 12.03%, IRR 12.12%). The fund's NAV went from $10.00 to $10.70, a TWR of 7.00%.

The fix is better labels: show both numbers, named in plain English ("how the fund did" and "how your money did"), with a one-line explanation. [Chapter 5](#fin-portfolio-nav) explains the formulas.

---

### Q49. The NorthPeak Industries 10-for-1 split was missed. Replay it correctly across 50,000 portfolios, including history, without stopping the platform.

> **The idea:** Don't overwrite history. Add the split at its true date, replay forward into a new version, and compare before you switch.

**Short answer:**
- Store positions as **events over time**. Insert the corporate action at its **ex-date**, and replay forward for each portfolio into a **new version** of the calculated views (positions, lots, cost basis, valuations, returns).
- Run the replay in parallel, split by portfolio, safe to repeat for each run ID, and compare old and new for every portfolio.
- Keep **two time lines**: when something was true (valid time) and when the firm knew it (record time). Then statements already sent can still be explained.
- Switch in the corrected views after approval. Handle real trades made on wrong data as a separate task to put customers right.

**Full answer:**

A 10-for-1 split is like changing a $10 note for ten $1 coins. The customer's wealth does not change: they have ten times as many shares, each worth a tenth. Quantity × 10, price ÷ 10, total cost the same.

**What went wrong**, for one customer (illustrative numbers). She bought 12 NPKIND shares at $482.00, total cost $5,784.00. Before the open on the ex-date, the custodian's position file correctly showed 120 shares.

But ApexWealth's security master had skipped the split record. So the valuation priced those 120 shares at the last price before the split, $482.00.

| | Before split | Ex-date 07:00, system view (wrong) | Ex-date, correct |
|---|---|---|---|
| Shares | 12 | 120 | 120 |
| Price used | $482.00 | $482.00 (old, not adjusted) | $48.20 (adjusted) |
| Market value | $5,784.00 | $57,840.00 | $5,784.00 |
| Cost basis per share | $482.00 | $482.00 | $48.20 |
| Return shown | 0% | **+900%** | 0% |

That was the "+900%" morning for the 38,000 portfolios held in whole shares at the custodian. The other 12,000, fractional positions on ApexWealth's own books, had the opposite fault after the open. Their 1.5 shares were never multiplied by 10 but were priced at the live $48.20.

They showed $72.30 instead of $723.00, a **−90%** "loss". Price history also needed changes: a chart that shows $482.00 and then $48.20 looks like a 90% crash. To avoid this, old prices are divided by 10 for display and return calculations.

**The replay:**

```mermaid
flowchart TB
  CA["Corporate action event<br/>NPKIND split 10 for 1, ex-date"] --> SM["Security master<br/>new version, adjustment factor 10"]
  SM --> SEL["Select affected portfolios<br/>holders on the record date, 50,000"]
  SEL --> PART["Partition by portfolio<br/>500 batches of 100"]
  PART --> RP["Replay per portfolio<br/>from ex-date, run ID R-17"]
  RP --> NEW["New projection version v2<br/>positions, lots, values, returns"]
  NEW --> DIFF["Diff v1 vs v2<br/>per portfolio"]
  DIFF --> SIGN["Sign-off<br/>Anita and Seema"]
  SIGN --> SWAP["Swap read model to v2"]
  DIFF --> REM["Remediation list<br/>trades made on wrong values"]
```

**Size.** ApexWealth applied the split by 16:30 the same day. But the wrong values had already been saved in the day's valuations, return series and performance history, which still showed the spike on Wednesday. Plan the replay for the bad case anyway, a split found 40 trading days late: 50,000 × 40 = 2,000,000 portfolio-days to value again.

At 2 ms each across 64 workers, that is about a minute. The limit is **safety**, not computing power: batches that are safe to repeat under run R-17, and v2 written beside v1, never over it.

**Two time lines.** The app had already shown 38,000 customers a +900% gain and 12,000 a −90% loss, and the daily valuation snapshots recorded it. You cannot change what was shown, and you should not pretend it did not happen. So the store keeps both:

| Valid time (true on) | Record time (known on) | NPKIND shares | Cost per share | Source |
|---|---|---|---|---|
| Ex-date | Ex-date, 07:00 | 120 | $482.00 | Original, wrong |
| Ex-date | Ex-date, 16:30 | 120 | $48.20 | Correction, run R-17 |

"What did we show the customer at 07:30 on the ex-date?" reads the first row. "What was the true position on the ex-date?" reads the newest record for that valid time. This is a **bitemporal** (two time lines) model.

[Snapshots and versioning events](#dp-interview-senior/h-q24-event-sourcing-when-do-you-need-snapshots-and-how-do-you-version-events) explains more. Customers see a message at the top: "Your NPKIND history was corrected for a 10-for-1 split."

**Real effects.** At 10:20 the rebalancer saw the 12,000 fractional portfolios as holding far too little NPKIND and queued buy orders for all of them. Nisha paused it at 10:31, nine minutes before the orders would have gone to the broker. If they had gone, they would have been real trades at real prices. That is why the replay produces a **list of cases to put right** for Anita and Rekha. For any trade made on wrong data, would the customer be better off if it had not happened, and by how much? That is a compensation decision, not a code change. The tax lots of any such trades need checking too.

**What great candidates add:**
- A security master **keyed on a permanent internal ID**, not the ticker (the same crisis had a ticker change break history).
- The rebalancer **leaves out securities with waiting or unconfirmed corporate actions** that day.
- **Daily price limit checks**: a 90% "drop", or an old pre-split price with no corporate action recorded, is an exception on day 1. [Chapter 4](#fin-security-master) has the adjustment table for splits, dividends and mergers.

**Red flags:**
- Writing over historical rows.
- A replay that runs once over all 50,000 portfolios in a single transaction.
- Treating messages to customers as optional.

**Interviewer / Chief Risk Officer follow-up:** *Halfway through the replay, a worker crashes. Some portfolios are on v2, some aren't. What does the customer see?*

**Answer:** Still v1, for everyone, because the read model does not switch until the whole run is checked. Each write is keyed on (portfolio, date, run ID). So a crashed batch simply runs again and writes over its own part rows with the same values.

When all 500 batches are complete and the comparison has no unexplained changes, one atomic change switches the pointer from v1 to v2. To go back, we switch it back.

**Interviewer / Chief Risk Officer follow-up:** *How do you stop the next corporate action being missed?*

**Answer:** Three checks. First, two separate sources for corporate actions (a data vendor and the custodian's notices), reconciled every day. Second, a daily position reconciliation with the custodian. Third, the valuation limit check. Any one of the three would have caught NPKIND on the ex-date.

---

### Q50. A model change means 2 million robo-advisor accounts need to rebalance. Last time, the rebalancer sold everything at 09:30 and moved the price. Do it properly.

> **The idea:** Customers have different accounts, but the market only needs to see the difference between all buys and all sells. Send that, slowly.

**Short answer:**
- Do not trade 2 million accounts; trade the **net** of 2 million accounts.
- Only rebalance accounts outside their **drift band** (the allowed distance from the target mix).
- Net buys against sells across accounts (and against today's deposits and withdrawals), and match what you can **inside** the firm.
- Send the rest to market as **block orders** (large combined orders), with **participation limits** (a cap on your share of traded volume). Use a plan that can take several days.
- Share the fills back to accounts fairly at the average price, follow tax rules for each account, and check concentration limits before and after.

**Full answer:**

Think of 2 million people who each want to swap some apples for oranges at one market stall at 9:30. If they all go at once, the seller raises the price of oranges. Suppose one buyer collects all the orders, pairs up people who want to swap with each other, and then buys the remaining oranges slowly during the day. Then the price hardly moves.

**Last time** (year 2, month 9), the robo-advisor had 182,000 accounts. 141,000 of them sold the Larkspur Total US Equity ETF (LRKUSE) at 09:30 in one burst. The average fill was $89.19 against a $90.00 price on arrival, and the trading cost customers $1,206,600.

**The numbers** below are for a model change at 2 million accounts (illustrative). The model moves 3% of every balanced portfolio from the fictional bond ETF **APXBND** to the fictional share ETF **APXEQX**.

| Step | Value |
|---|---|
| Accounts on the model | 2,000,000 |
| Average balanced portfolio | $6,000 |
| Gross sell of APXBND, if every account trades | 3% × $12.0bn = $360M |
| Accounts outside a ±2% drift band after the model change | 1,400,000 |
| Gross sell after drift band | $252M |
| Netted against new deposits buying APXBND today | −$40M |
| Crossed internally against other models buying APXBND | −$32M |
| **Net to market** | **$180M** |
| APXBND average daily volume | $600M |
| Participation cap | 10% of volume |
| Days to complete | $180M ÷ $60M = **3 trading days** |

Selling $360M at the open, in an ETF that trades $600M a day, would push 60% of a full day's volume into the first minutes. A widely used rule of thumb says the price effect grows with about the square root of your size compared with the volume.

With the cap and netting, ApexWealth trades at 10% participation.

```mermaid
flowchart LR
  ACC["2M accounts<br/>model weights vs holdings"] --> DB["Drift band filter<br/>trade only beyond 2 pct"]
  DB --> TAX["Tax and rules per account<br/>wash sale, lots, minimums"]
  TAX --> NET["Net across accounts<br/>and today's cash flows"]
  NET --> X["Internal cross<br/>fractional and odd-lot engine"]
  X --> BLK["Block orders per security"]
  BLK --> ALGO["Execution schedule<br/>10 pct participation, 3 days"]
  ALGO --> FILL["Fills"]
  FILL --> ALLOC["Allocate to accounts<br/>pro rata, same average price"]
  ALLOC --> LED["Ledger and positions"]
```

**Fairness across accounts.** Every account that takes part gets a share in proportion (pro-rata) of each day's fills at that day's average price. So no account is filled first because of its ID or size. The rule is written down, and the sharing can be repeated exactly from the fill records.

**Tax.** In the US, the wash sale rule cancels a tax loss in this case. You sell at a loss, and you buy a substantially identical security within 30 days before or after the sale. This is a 61-day window, and it counts purchases by a spouse or in an IRA.

The rebalancer checks recent buys, including dividend reinvestment, before selling a lot at a loss. It uses **specific identification** of lots (choosing which shares to sell) where allowed. The UK uses matching rules instead (same day, next 30 days, then the section 104 pool).

These are examples; check the current rules. The tax-loss harvesting crisis in year 2 came from ignoring exactly this: wash sales cancelled $1.87M of the $9.2M of harvested losses.

**Concentration.** ApexWealth's combined holding in APXEQX may be going to exceed an illustrative 5% of the fund's units. Then the plan slows down, or the model team picks another fund. Nisha owns these limits.

```mermaid
quadrantChart
  title Execution choices for a 180M net order
  x-axis Low market impact --> High market impact
  y-axis Low timing risk --> High timing risk
  quadrant-1 Avoid
  quadrant-2 Patient and costly in drift
  quadrant-3 Target zone
  quadrant-4 Fast and expensive
  Sell all at the open: [0.9, 0.15]
  One day at 30 pct volume: [0.7, 0.3]
  Three days at 10 pct: [0.3, 0.45]
  Two weeks at 2 pct: [0.1, 0.85]
  Netting plus cross then three days: [0.25, 0.35]
```

**What great candidates add:**
- **Tracking error during the change**: for three days accounts are between two models. Nisha weighs this against the price effect saved.
- **Plans that are hard to guess**: if you trade the same size at the same minute every day, others can trade ahead of you.
- **No trading** in a security with a halt, a waiting corporate action or old data (Q49).

**Red flags:**
- Market orders for each account at the open.
- No drift bands, so very small rebalances create millions of very small trades and fees.
- Ignoring wash sales because "the tax team handles that".

**Interviewer / Chief Risk Officer follow-up:** *On day 2, APXBND falls 3%. Customers who were filled on day 1 got a better price than those filled on day 3. Is that unfair?*

**Answer:** No customer got a better day than another. Each account received a pro-rata share of each day's fills, so every account got the **same mix** of day 1, day 2 and day 3 prices.

Filling accounts one after another would give some customers all day 1 prices and others all day 3 prices, and that would be unfair. The rule and the average prices are shown in the confirmations.

**Interviewer / Chief Risk Officer follow-up:** *Why not just route all 1.4 million account orders to the market as fractional orders and let the broker handle it?*

**Answer:** Because the broker would then see 1.4 million very small orders in the same direction, and has no duty to net them for us. We would pay for the price effect, and the message load would hit our market access limits. Also, our pre-trade risk would check 1.4 million orders, not a few blocks. Netting and crossing first is cheaper for customers and safer for the firm. Sharing back to accounts is our job, and our ledger records it.

---

## Part 4 · Settlement and regulation

**The candidate:** "For the worst case, we have a kill switch."

**Prakash:** "When did somebody last test it?"

**The candidate:** "I don't know."

**Prakash:** "Then we have a button, and a hope."

A good answer adds who uses it, when it was last tested, and what proof it leaves.

### Q51. Institutional trades are failing to settle on T+1 because allocations and affirmations arrive late. Design fail management.

> **The idea:** Most failures are caused on the trade date, by late information. Find likely fails that evening, while there's still time to act.

**Short answer:**
- A **fail** is a trade that does not settle on time. Most T+1 fails are decided on **trade date (T)**, so manage them on that day.
- Capture allocations (which client accounts get the shares) electronically as soon as the block fills. Send confirmations and chase affirmations (the client's agreement) against the industry target of 9:00 p.m. ET on T.
- Publish a **predicted fails list** each evening.
- On T+1, work on fails in order of value and age: fix instructions, borrow or call back securities, arrange money, and use partial settlement where possible.
- Track every fail as a state machine with an owner, a cost and a reason code, and use the reasons to fix the earlier steps.

**Full answer:**

Settlement is the moment when shares and cash actually change hands. The US standard has been **T+1 since 28 May 2024** under the changed SEC Rule 15c6-1. **Rule 15c6-2** added same-day allocation, confirmation and affirmation for institutional trades. Every manual step that used to happen "tomorrow morning" now has to happen tonight.

**The crisis in year 3, month 6.** On the LUMORA Thursday, Anita's desk spent the evening undoing the fat-finger block (a very large order typed by mistake, Q54). So allocations for **47 other blocks** went out at 22:40 ET, after the 21:00 affirmation target.

Trades not affirmed on T could not move into automatic settlement overnight. On Friday morning Pankaj's team found **19 settlement fails worth $31.6 million**.

```mermaid
gantt
  title Institutional trade day under US T+1, times ET, illustrative
  dateFormat HH:mm
  axisFormat %H:%M
  section Trade date T
  Block executes through the day            :t1, 09:30, 390m
  Allocations received electronically       :t2, 16:00, 90m
  Confirmations sent to client              :t3, 16:30, 120m
  Affirmations, target by 21.00             :t4, 17:00, 240m
  Predicted fails list published            :milestone, t5, 21:00, 0m
  section Night into T+1
  Overnight settlement processing           :n1, 21:00, 180m
```

| Fail reason | ApexWealth's 19 fails on T+1, month 6 | Upstream fix |
|---|---|---|
| Allocation or affirmation after the cut-off | 11 | Electronic allocation at fill time, client SLA |
| Standing settlement instruction mismatch | 3 | Golden source of instructions, validated at onboarding |
| Securities on loan, recall too late | 2 | Borrow checks at trade time, recall notices tracked |
| Cash leg not funded, FX not done | 2 | Funding forecast on T, FX booked on T |
| Error-account trade booked to the wrong account | 1 | Error-account bookings checked before allocations go out |

**The fail state machine**, owned by Pankaj:

```mermaid
stateDiagram-v2
  [*] --> Executed
  Executed --> Allocated: allocation received
  Allocated --> Affirmed: client affirms on T
  Allocated --> Unaffirmed: no affirmation by target
  Unaffirmed --> Affirmed: chased and affirmed
  Affirmed --> Settled: settles on T+1
  Affirmed --> Failing: shares or cash missing on T+1
  Unaffirmed --> Failing: cannot match on T+1
  Failing --> PartiallySettled: partial delivery
  PartiallySettled --> Settled: remainder delivered
  Failing --> Settled: fixed and settled late
  Failing --> CloseOut: regulatory close-out or buy-in
  CloseOut --> Settled
  Settled --> [*]
```

Each failing item has its value, age in days, other party, reason code and an owner. The daily fails meeting works through the list from the top, by value × age. Close-out and buy-in duties differ by market. In the US, Regulation SHO covers fails to deliver for shares. In the EU, CSDR settlement discipline adds cash penalties. Check the current rules for each market and do not write them into the code.

**Where the industry is.** DTCC's own data shows how the US change went:
- affirmation by 9:00 p.m. on T rose from 88.39% before T+1 (May 2024) to 94.80% (April 2026 snapshot);
- the NSCC fail rate moved from 2.00% to 2.14%;
- the DTC fail rate moved from 2.83% to 3.01%.

Fails did not disappear; the work moved earlier. ApexWealth's target after the fix: 99% affirmed by 21:00 and fails under 1% by value.

**What great candidates add:**
- **Straight-through allocation** (no manual steps): the OMS knows the sub-accounts before it trades, so allocations are created at fill time.
- The **predicted fails list** as the main tool: a fail found at 21:00 on T can often be fixed; one found at 10:00 on T+1 usually cannot.
- **Customers do not feel fails**: a retail seller expects cash on T+1, so the firm covers any gap and tracks the cost. [Chapter 9](#fin-risk-settlement) goes through the settlement day.

**Red flags:**
- "Settlement is the custodian's problem."
- Allocations by spreadsheet and email.
- No reason codes, so the same fail repeats every week.

**Interviewer / Chief Risk Officer follow-up:** *A client is always late with allocations and refuses to change. What do you do?*

**Answer:** Show the cost and put it in the contract. We show the client their affirmation rate and what their fails cost (funding, penalties where they apply, staff time). We offer the easy way: allocation rules agreed in advance in the OMS.

If nothing changes, the agreement can pass the costs on or require money in advance. Prakash sets how much risk we accept; we do not quietly accept a client who keeps causing fails.

**Interviewer / Chief Risk Officer follow-up:** *How does T+1 change the funding problem for the Apex Balanced Growth Fund?*

**Answer:** The fund pays for US purchases on T+1, so cash must be ready one day earlier. It may sell foreign shares that settle more slowly and buy US shares that settle on T+1. Then it can be short of cash for a day and needs a small overdraft or some spare cash.

FX for foreign trades has to be booked on T. That is why the EU and UK change (Q52) matters even to a US fund: it removes some of these gaps.

---

### Q52. The EU and the UK move to T+1 on 11 October 2027. ApexWealth's funds hold European and UK equities and some institutional clients trade them. Plan the cutover.

> **The idea:** A rule change date belongs in settings, not in code. Watch the changeover days, when old and new settlement cycles finish together.

**Short answer:**
- Know exactly what is law and what is not. EU T+1 is law under **Regulation (EU) 2025/2075**, and applies from **11 October 2027**. The UK has set the same target date, but here is the status as of 2 December 2026. The **final statutory instrument (SI, the legal text) has not been laid** before Parliament.
- Make the settlement cycle a **setting with a start date** for each market and instrument, not a fixed value in the code.
- Plan the **double-settlement day**: trades from Friday 8 October (still T+2) and Monday 11 October (T+1) both settle on **Tuesday 12 October 2027**. This is subject to the final transition rules and holiday calendars.
- Then fix the steps that T+1 squeezes: allocation, FX funding, calling back lent securities and corporate action dates.

**Full answer:**

**What is actually decided** (check the current rules before you quote these in an interview):

| Item | Status as of 2 December 2026 |
|---|---|
| EU T+1 | Law: Regulation (EU) 2025/2075 amends CSDR Article 5(2), applies from 11 October 2027 |
| EU settlement discipline | Delegated Regulation (EU) 2026/1536 published 14 October 2026; the exact phase-in is not confirmed |
| UK T+1 | Target 11 October 2027; draft SI published 20 November 2025; final SI not yet laid |
| Switzerland | Aligned with the same date |
| UK authorised funds | The FCA expects them to move to T+2 from 11 October 2027 |
| US | Already T+1 since 28 May 2024 |

```mermaid
timeline
  title From T+2 to T+1 in Europe
  May 2024 : US, Canada and Mexico move to T+1
  Oct 2025 : EU T+1 regulation adopted and published
  Nov 2025 : UK draft SI published
  Oct 2026 : EU settlement discipline amendments published
  Mid 2027 : Industry testing, and the final UK SI if laid
  11 Oct 2027 : EU, UK and Swiss T+1 go live
```

**The cutover week**, illustrative, assuming no holidays:

| Trade date | Cycle | Settles |
|---|---|---|
| Thursday 7 Oct 2027 | T+2 | Monday 11 Oct |
| Friday 8 Oct 2027 | T+2 | **Tuesday 12 Oct** |
| Monday 11 Oct 2027 | T+1 | **Tuesday 12 Oct** |
| Tuesday 12 Oct 2027 | T+1 | Wednesday 13 Oct |

On Tuesday 12 October, two trade dates settle together.

**Pankaj:** "But the new rule starts on Monday. Isn't Monday our hard day?"

**The candidate:** "On Monday, only Thursday's trades settle. On Tuesday, Friday's and Monday's come together."

**Pankaj:** "Two days of money and shares, all at once. Then Tuesday needs the funding and my people."

```mermaid
gantt
  title Cutover plan, illustrative
  dateFormat YYYY-MM-DD
  axisFormat %b %Y
  section Build
  Effective-dated settlement calendar     :b1, 2027-01-04, 60d
  Allocation and affirmation automation    :b2, 2027-01-18, 120d
  FX funding on trade date                 :b3, 2027-02-01, 90d
  section Test
  Internal parallel run with T+1 dates     :t1, 2027-05-03, 60d
  Industry test windows                    :t2, 2027-07-05, 70d
  section Go live
  Freeze and dress rehearsal               :g1, 2027-09-20, 14d
  Cutover and double settlement day        :milestone, g2, 2027-10-11, 0d
  Hypercare                                :g3, 2027-10-11, 21d
```

**What changes in ApexWealth's systems:**

- **Settlement date calculation.** `SettlementCycle(market, instrumentType, tradeDate)` reads a table with start dates, so 8 October gets T+2 and 11 October gets T+1 from the same code.
- **Funding.** A US fund buying German shares needs euros on T+1. So FX is booked on T, and the treasury team forecasts needs for each currency on T.
- **Securities lending.** Notices to call back lent shares go out on T, right after the sale.
- **Corporate actions.** The link between ex-date and record date changes with the cycle. In the US change, the ex-date became the same day as the record date for most events. Check European market practice for each event type.
- **Funds.** UK authorised funds move to T+2 for dealing in their own units. So a fund's cash flows and the securities it holds may settle on different cycles. Anita's team models the gap.

**What great candidates add:**
- A **separate switch for the UK** apart from the EU one, tested both ways, in case the UK SI is late or changed.
- The **US evidence**: affirmation improved but fail rates did not fall, so invest in automation on the trade date.
- Brokers and custodians involved early, because their cut-off times will move too.

**Red flags:**
- Treating the UK date as law today.
- A code release on the cutover weekend that changes a fixed value in the code.
- Forgetting the double-settlement day.

**Interviewer / Chief Risk Officer follow-up:** *If the UK SI isn't laid in time and the EU goes live alone, what breaks?*

**Answer:** Work that crosses borders. A client who sells UK shares (T+2) to buy EU shares (T+1) has a one-day money gap. Shares listed in two places may settle on different cycles at each venue.

Because the cycle is a setting for each market, the system copes. For example, the EU row changes on 11 October 2027, and the UK row simply stays at T+2. The risk is in operations, so Pankaj needs both runbooks and the treasury team covers the gap. Rekha watches the UK law and tells us which setting to turn on.

**Interviewer / Chief Risk Officer follow-up:** *Why not just switch everything to T+1 early to be safe?*

**Answer:** Because settling earlier than the market's agreed cycle is not a choice we can make alone. The other party and the settlement system follow the market rule. We can be **ready** early (allocations and affirmations on T, FX on T) without changing the agreed settlement date.

Working at T+1 speed in a T+2 market simply means fewer fails.

---

### Q53. Design an audit trail that regulators will trust. Admins could edit the old audit table.

> **The idea:** Regulators need to trust that records weren't changed, even by admins. Make records add-only, and keep proof where those admins can't alter it.

**Short answer:**
- Trust comes from making changes to records **impossible or visible**, and from **independent checking**.
- Write every order event, risk decision, override, configuration change and admin action as an **append-only** record (added, never changed).
- Store it in **Azure SQL Database ledger tables**. Their **digests** (fingerprints) are saved automatically to **immutable Blob Storage** (cannot be changed) or **Azure confidential ledger**.
- Copy the raw event stream to **WORM storage** (write once, read many) with a locked rule that keeps data for a set time.
- Split duties so that nobody who runs the system can delete data or shorten the keeping time. Check the digests on a schedule with a job that the operators do not control.

**Full answer:**

The audit in year 1, month 6 found an audit table that admins could `UPDATE`. An audit trail that the people being audited can edit is a diary, not evidence. The fix has three layers:

```mermaid
flowchart LR
  SRC["Order, risk, ledger, admin and config events"] --> EH["Event Hubs<br/>canonical audit events"]
  EH --> SQL["Azure SQL Database<br/>append-only ledger tables"]
  EH --> CAP["Event Hubs Capture"]
  CAP --> WORM["Storage Account<br/>immutable, locked retention"]
  SQL -->|"automatic digest storage"| DIG["Immutable Blob Storage<br/>or Azure confidential ledger"]
  DIG --> VER["Verification job<br/>separate identity, daily"]
  SQL --> VER
  VER --> RPT["Integrity report<br/>to Rekha and the auditors"]
```

| Layer | What it gives | Facts to get right |
|---|---|---|
| **Ledger tables** | Every insert is hashed into blocks; the hash of the latest block is the database digest | Append-only ledger tables allow INSERT only; updatable ledger tables keep history |
| **Digest storage** | Digests are saved outside the database, so a database admin cannot rewrite history and the digest together | Automatic digest storage writes to immutable Blob Storage or to Azure confidential ledger |
| **WORM copy** | The raw stream cannot be deleted or changed during the keeping period | A **locked** time-based policy can be made longer but not shorter or deleted; only a locked policy meets SEC Rule 17a-4(f) |

Cohasset Associates has assessed Microsoft's immutable Blob Storage against SEC 17a-4(f), FINRA 4511 and CFTC 1.31(c)-(d). The report is in the Service Trust Center. The rules that apply to ApexWealth in the US and India set the keeping period for each record type. Rekha's team owns the list (check the current rules).

For investigations with no known end date, a **legal hold** keeps data until someone removes the hold on purpose.

**Azure confidential ledger** runs in trusted execution environments (protected hardware). It gives a **Merkle-tree receipt** (a proof built from hashes) for every transaction, and is public or private (public by default, fixed when created). Deleting it is a hard delete, so who can access it matters as much as the WORM policy.

**What goes in an audit event:**
- who (user or workload identity);
- what (action, values before and after);
- when (sequencer time and clock time);
- where (service, version);
- why (ticket, approval ID);
- the inputs to the decision (for risk: the check, the limit, the snapshot version).

An auditor can then see that rule version 31 collared the LUMORA order in Q42 at $52.52.

**Separation of duties.** The platform team can write events but not delete them. A separate identity sets the retention (keeping) policies and locks them, and Azure Policy refuses unlocked policies on audit containers. [Break-glass and PIM](#sec-interview-tier3/h-q49-design-break-glass-access-and-privileged-identity-management-for-vaultpay-s-entra-tenant-and-azure-estate) covers the design of high-level access.

**What great candidates add:**
- **As little personal data as possible** in WORM records. Use references where the rules allow, because you cannot carry out erasure requests on immutable storage. Confirm with lawyers how keeping and erasing rules fit together.
- **Tested reading**: an archive that nobody can search within a day is no use to an examiner.
- US regulatory audit reporting, such as the Consolidated Audit Trail, as a separate duty with its own formats; check the current rules.

**Red flags:**
- "We log to Log Analytics, that's our audit trail." Operational logs have different keeping periods and access rules.
- Unlocked immutability policies in production.
- One admin role can both write events and change retention.

**Interviewer / Chief Risk Officer follow-up:** *A regulator asks you to prove an order event from 18 months ago wasn't changed. Walk me through it.*

**Answer:** We fetch the event from the ledger table, and the block it belongs to. We also fetch the stored digest for that period from immutable storage (or the confidential ledger receipt). The check calculates the hashes again from the event up to the digest.

If they match, the event is as it was written. We also show the WORM copy of the raw event stream, with its locked retention policy, and the access logs showing that nobody changed the policy.

Two separate copies that agree, plus a cryptographic check, is the answer.

**Interviewer / Chief Risk Officer follow-up:** *An admin with full Azure owner rights goes rogue. What can they still do?*

**Answer:** They can stop **new** events from being written. We find this within minutes, because the check job and alerts on the event rate notice a gap. They cannot change or delete existing records under a locked policy.

They cannot rewrite ledger history without breaking the digests stored elsewhere. The remaining defence is in how the organisation works: owner rights are only given just in time with approval. There are alerts on any change to the audit subscription.

The digest store is in a separate subscription with separate owners.

---

### Q54. Design ApexWealth's kill switch and market-access controls. Last quarter, someone typed 1,000,000 shares instead of 1,000.

> **The idea:** A kill switch stops harm quickly, so build it in layers. Stopping must be easy, and restarting must need more care.

**Short answer:**
- A **kill switch** is a control that stops trading fast. Put controls in **layers**, each with a limit and a kill switch: per order (size, total value, collar) and per account. Also per strategy or algorithm, per gateway session, per venue and for the whole firm.
- A kill switch does three things in order: **block new orders, cancel open orders, disconnect sessions**.
- It fires **automatically** on limits for order rate, loss and exposure (money at risk), and **by hand** by one authorised person. Turning trading back on needs **two**.
- It fails closed, it is a sequenced input to every engine, and it is tested every day.
- All of this is under the firm's direct and exclusive control, as the Market Access Rule requires.

**Full answer:**

**The fat finger** (year 3, month 6). A junior execution trader on Anita's desk meant to buy 1,000 LUMORA for the Apex Balanced Growth Fund. The last trade was at $50.00 (about $50,000).

A switch for the quantity unit was left on "Thousands" from a bond order form. It sent a VWAP algorithm order for **1,000,000 shares**, about **$50,000,000**. Nothing stopped it.

Through the price jump, the LULD pause and the reopening auction at $58.40, it bought **238,000 shares for $13,227,348.00**. Then a desk head finished cancelling the small child orders by hand, 11 minutes 30 seconds after seeing it.

The per-order limits from Q42, at Chapter 9's illustrative institutional values, stop it in microseconds:

| Check | Limit (illustrative, institutional) | Order | Result |
|---|---|---|---|
| Max quantity | 100,000 shares | 1,000,000 | Reject |
| Max notional | $5,000,000 | $50,000,000 | Reject |
| Share of average daily volume | 10% of 2,400,000 ADV = 240,000 shares | 41.7% of ADV | Reject |
| Unusual for this client | 20 × the 90-day median of $48,000 = $960,000 | $50,000,000 | Hold for approval |
| Per-client daily credit threshold | $25,000,000 | $50,000,000 | Reject |

Hard limits reject an order. A soft limit such as "unusual for this client" holds the order for a second confirmation or a risk approval. A trader who really needs a big order asks the risk desk for a temporary limit. It is approved, has an end time and is logged.

**The layers:**

```mermaid
flowchart TB
  O["Order level<br/>qty, notional, collar, duplicate"] --> A["Account level<br/>buying power, position, daily loss"]
  A --> S["Strategy or algo level<br/>message rate, order to fill ratio, P and L"]
  S --> G["Gateway session level<br/>messages per second, reject rate"]
  G --> V["Venue or broker level<br/>gross notional per minute"]
  V --> F["Firm level<br/>credit and capital thresholds"]
  KS["Kill switch service<br/>sequenced command"] -.-> S
  KS -.-> G
  KS -.-> F
```

**The kill switch state machine:**

```mermaid
stateDiagram-v2
  [*] --> Active
  Active --> Throttled: soft threshold, rate limited
  Throttled --> Active: back under threshold
  Active --> Halted: hard threshold or manual kill
  Throttled --> Halted: hard threshold or manual kill
  Halted --> Cancelling: mass cancel of open orders
  Cancelling --> Disconnected: sessions logged out
  Disconnected --> ReArmPending: request to resume
  ReArmPending --> Active: approved by two people
  ReArmPending --> Disconnected: rejected
```

**Automatic triggers** (illustrative values, set by Prakash's policy):
- over 500 orders a second from one strategy;
- an order-to-fill ratio over 50:1 in a minute;
- a reject rate over 20%;
- a daily loss over $250,000 for a strategy;
- a total order value over $50M in a minute across the firm;
- or the same order pattern repeating more than 100 times in a second (a runaway loop).

**Design features that matter:**
- **Sequenced.** The kill command enters each engine through the sequencer (Q39), so its effect is deterministic and visible in a replay.
- **Fail closed.** Each gateway holds a lease (a short-term permission) from the kill switch service. If it cannot renew the lease for 2 seconds, it stops accepting new orders by itself.
- **Independent.** The kill switch runs on separate infrastructure from the trading path and has its own release pipeline, so a bad trading release cannot turn it off.
- **Practised.** Every morning before the open, a test account is killed and turned back on in production, and the result is logged. A switch that has never been used may not work.

Feature flags and kill switches for normal product features are a different, gentler tool; see [feature flags](#services-deployments/h-strategy-5-feature-flags-the-remote-control-for-your-code). A market access kill switch is a control required by regulators, with an audit trail (Q53).

**What great candidates add:**
- **No automatic selling of positions**: selling everything in a panic can lose more than the runaway orders did, so a person decides.
- **Limited kills**: stopping one algorithm should not stop retail customers.
- **Near misses** (soft-limit confirmations, slowed traffic) reviewed every week to adjust limits.

**Red flags:**
- Only one switch for the whole firm, so nobody dares to press it.
- The kill switch built as a feature flag inside the same service it controls.
- Turning trading back on with one click.

**Interviewer / Chief Risk Officer follow-up:** *Your kill switch fires at 10:02 on a busy morning, and it was a false alarm. What's the cost, and how do you reduce false alarms without weakening it?*

**Answer:** The cost is a few minutes with no trading in the affected area, which is cheap compared with the other risk. We reduce false alarms by limiting the area affected, and by adjusting limits from near-miss data.

We also use soft limits that slow traffic before hard limits stop it. We never add a delay before the hard kill, because runaway orders do their damage in the first seconds.

**Interviewer / Chief Risk Officer follow-up:** *Who is allowed to press the manual kill?*

**Answer:** Prakash, the head of trading, the head of trading technology and the risk officer on duty. Each uses their own identity, with no approval step, because speed matters. Turning it back on needs two of them. Every use, automatic or by hand, creates an incident record with the trigger, scope and timeline.

---

### Q55. What are the lessons of Knight Capital for ApexWealth's trading platform?

> **The idea:** A bad release, unused old code and ignored warnings can combine in minutes. Automatic limits must stop what people are too slow to stop.

**Short answer:**
- On 1 August 2012, in the first 45 minutes after the market opened, Knight Capital's router did this. It sent more than 4 million orders while trying to fill 212 customer orders. It traded more than 397 million shares and lost more than $460 million.
- The SEC's later order (October 2013, its first Market Access Rule case, with a $12 million penalty) describes three problems. An incomplete release switched on old, unused code through a flag that had been given a new use. Nobody acted on warnings. Automatic controls were missing.
- The lessons: **releases must be checkable**, and **unused code must be deleted**. Also, **flags must never be used again**, and **automatic kill switches for the whole firm** must stop runaway activity in seconds.

**Full answer:**

In an interview, speak about incidents carefully: in general terms, from the public record. The SEC press release and order are the sources (listed at the end).

```mermaid
timeline
  title Knight Capital, from the public record
  Before the open : New router code deployed to servers by hand
  : One server keeps old, unused code
  : Repurposed flag will activate that old code
  09.30 : Market opens, the old code starts sending child orders
  First 45 minutes : More than 4 million orders for 212 customer orders
  : More than 397 million shares traded
  End of day : Loss of more than 460 million dollars
  Oct 2013 : SEC brings its first Market Access Rule case, 12 million dollar penalty
```

**The lessons, linked to ApexWealth's design:**

| What happened, in general terms | ApexWealth's control | Where in this bank |
|---|---|---|
| Not every server got the new code | Engines refuse to start if their build hash (fingerprint) differs from the cluster's; the release checks every node | Q39 |
| An old flag was given a new meaning | Flags are never used again; retired flags are deleted with their code | Q41, code review |
| Old, unused code stayed in production | Unused code is removed; the build fails on handlers that nothing uses | Release policy |
| Warnings before the open were not acted on | Checks before the open are a required list with a named owner, not emails | Q54 |
| No automatic stop on runaway orders | Automatic kill on order rate, order-to-fill ratio and order value per minute | Q54 |
| The firm's own controls were not enough | Market Access Rule controls owned by the risk team, tested daily | Q42, Q54 |

**How to tell the story kindly.** The engineers worked inside a weak system. It let a manual release miss a server, it let a flag change its meaning, and it had no automatic brake. The point is not who typed what.

The point is that the firm's controls did not stop a known kind of failure. ApexWealth looks at its own incidents the same way, including Amit's `double` rounding: the code review and the type system let it through. So the fix was in the system.

**The numbers that make it real for Prakash.** If an ApexWealth algorithm ran away at 4 million orders in 45 minutes, that is about 1,500 orders a second. The automatic trigger of 500 orders a second from one strategy (Q54) would fire within the first second, after a few hundred orders at most. With a trigger of $50M a minute for the whole firm, the most money at risk before a stop is limited and known in advance. That is the goal.

**What great candidates add:**
- **Release practice**: build files that never change after building, automatic release to every node, [automated rollback](#services-deployments/h-automated-rollback-let-the-robots-pull-the-brake).
- The Market Access Rule had applied for about a year by then: controls on paper are not controls that work.
- **Live exposure** (money at risk now): if the firm can only calculate it at the end of the day, the kill switch is the only defence.

**Red flags:**
- Blaming one engineer.
- Getting the facts wrong or making them more dramatic.
- "That couldn't happen to us because we use containers."

**Interviewer / Chief Risk Officer follow-up:** *Our deployments are automated. Why do we still need the build-hash check?*

**Answer:** Because automation can fail too: a node that was offline during the release, a pipeline that retried and skipped one, or a manual emergency fix. The build hash check is a different kind of control: it does not trust the release process, it checks the result.

For a deterministic engine (Q39), a different build also breaks replay, so the check protects correct results as well as safety.

**Interviewer / Chief Risk Officer follow-up:** *What would you put on the pre-open checklist?*

**Answer:** Build hashes agree on every node. The limits snapshot is loaded with the expected version. Reference data and today's corporate actions are loaded and reconciled.

Market data is fresh on both lines. The kill switch is tested on the test account. The drop copy (a copy of every trade report) is reaching risk.

Sessions with brokers are logged on with the expected sequence numbers. Each item is automated where possible and approved by a named person on duty. A red item blocks the open for the affected area.

---

### Q56. Should ApexWealth's trading platform run in the cloud or in colocation next to the exchanges?

> **The idea:** Don't choose one place for everything. Ask of each part how much a few microseconds are really worth.

**Short answer:**
- Decide **for each component**, by how much microseconds are worth to it.
- ApexWealth is not a high-frequency trader: it sends customer orders to brokers and matches fractional and odd-lot orders inside the firm. So the OMS, pre-trade risk, ledger, market data distribution and the crossing engine fit well in Azure, with copies across zones and tuned VMs.
- **Colocation** (placing your servers inside the exchange's datacentre) is worth its cost only for parts whose value depends on being microseconds from a venue. Examples are direct market access gateways or market making, if the business ever does that.
- Then the usual answer is a mix: a small part in the colocation site, joined to the cloud by private connections.

**Full answer:**

Colocation means renting rack space in the exchange's own datacentre, like opening a shop inside the market hall and not across town. It is worth it if your profit depends on being first, and not if your customers cannot notice the difference.

**The delay picture**, rough sizes only (measure your own; they differ by region and venue):

| Path | Typical scale |
|---|---|
| Inside one process (Q41 engine) | Microseconds |
| VM to VM in the same Azure zone | Tens to low hundreds of microseconds |
| Across zones in one region | Under about 2 ms |
| Azure region to an exchange data centre | Milliseconds, depending on distance |
| Colocated cross-connect to the exchange | Microseconds |
| Retail customer's phone to ApexWealth | Tens to hundreds of milliseconds |

The last row decides most of it. A retail order already spends tens of milliseconds on mobile networks. A few more milliseconds from Azure to the broker do not change the customer's result. What changes the result is correctness, collars and old-data checks (Q42, Q43).

```mermaid
quadrantChart
  title Where each component belongs
  x-axis Low latency sensitivity --> High latency sensitivity
  y-axis Low need for elasticity --> High need for elasticity
  quadrant-1 Hybrid, edge in colo
  quadrant-2 Cloud native
  quadrant-3 Cloud, steady VMs
  quadrant-4 Colocation candidates
  Retail market data fan-out: [0.3, 0.9]
  Customer apps and APIs: [0.15, 0.8]
  OMS and ledger: [0.35, 0.3]
  Crossing engine: [0.6, 0.25]
  Pre-trade risk: [0.65, 0.4]
  Broker FIX gateways: [0.55, 0.2]
  Future market making: [0.95, 0.15]
```

**Cloud concerns, and the answers:**

| Concern | Answer in Azure |
|---|---|
| Uneven speed (jitter) from shared hardware | Dedicated hosts for the engine, proximity placement groups and accelerated networking; check current support in your region and measure p99.9 |
| Maintenance events | Scheduled events give notice; switch to the secondary engine (Q39) before maintenance |
| Determinism and failover | The same as anywhere: sequencer, journal, epochs (Q39) |
| Regulators and outsourcing rules | Rules on operational resilience and outsourcing apply in the US and India; Rekha's team lists them; check the current rules, including any rules to keep payments data inside India |
| No vendor blueprint | Microsoft has no official reference architecture for a trading platform; the closest Azure Architecture Center material covers banking change and event-driven styles, so you must justify the design yourself |

```mermaid
flowchart LR
  subgraph az["Azure region, three zones"]
    APP["Azure Front Door<br/>customer apps"] --> OMS["OMS and pre-trade risk<br/>Azure Kubernetes Service"]
    OMS --> XE["Crossing engine<br/>dedicated hosts"]
    OMS --> LED["Azure SQL Database<br/>ledger"]
    OMS --> GW["Broker FIX gateways"]
  end
  subgraph colo["Optional future colocation"]
    EDGE["Venue gateways<br/>direct market access"]
  end
  GW -->|"private connectivity"| BRK["Brokers"]
  OMS -.->|"ExpressRoute, only if needed"| EDGE
```

**The decision ApexWealth made**: everything in Azure, in one primary region, with a warm (ready) second region for disaster recovery. The crossing engine is on dedicated hosts, and broker connections use private links. Colocation was written down as an option with a trigger.

If the firm starts market making or direct market access, where measured delay affects the quality of execution, look at it again. The choice between build, buy and rent, including the cost of leaving, follows [the TCO iceberg](#ea-build-buy/h-tco-the-iceberg-under-the-price-tag).

**What great candidates add:**
- A decision you can **reverse**: no cloud-only dependencies on the engine's hot path, so a later move is a new deployment, not a rewrite.
- **Data on execution quality** as the test: if delay makes no measurable difference, there is no business case.
- The extra work of colocation: hardware, support on site, separate security controls and a second network.

**Red flags:**
- "Trading must be on-premises" or "everything must be cloud" as a slogan.
- Quoting microsecond numbers for cloud networks without having measured them.
- Claiming a Microsoft reference architecture for trading.

**Interviewer / Chief Risk Officer follow-up:** *The Azure region has a major outage during market hours. What happens to customers' open orders?*

**Answer:** Open orders at brokers stay live, so the first job is to protect them. Broker sessions use cancel-on-disconnect where the broker supports it (check each broker's terms), with a phone and web portal runbook as backup.

The crossing engine's journal is copied to the second region, so no acknowledged order is lost. We switch over by the disaster recovery (DR) plan, reconcile open orders and fills with each broker's drop copy, and only then open again. Customers see a status page, not old prices.

**Interviewer / Chief Risk Officer follow-up:** *What would make you change your answer and move the engine to colocation?*

**Answer:** Evidence: market making, a venue where participants compete on speed, or analysis of execution quality showing that delay loses better prices. Then the part that needs the lowest delay moves into colocation, everything else stays in Azure, and private links join them. The design already allows it.

---

## Rapid-fire round

One breath for each answer. Then comes: "And how would you show me that?"

| Question | One-line answer |
|---|---|
| What makes a matching engine replayable? | One sequencer, a journal written before acting, single-threaded logic, sequencer time, integer prices. |
| What decides "earliest" in price-time priority? | The sequence number the sequencer assigned, nothing else. |
| Biggest cause of slow cases in .NET? | Garbage collection caused by creating objects, then locks, then thread switches. |
| Which US rule shapes pre-trade risk? | SEC Rule 15c3-5, the Market Access Rule. |
| Market order in an 18% price jump? | Collar, change to a marketable limit order, hold at the limit price plus a fee buffer, keep the hold through pauses and unknowns, release only on a final state. |
| FIX ExecType for a fill? | F (Trade). OrdStatus 5 (Replaced) is deprecated. |
| Retail market data to 1M clients? | Conflate per symbol, snapshot plus changes, source times, grey out old prices. |
| Timeout from a payment provider means? | Unknown, not failed. Ask by the same key. |
| Corrupted balances? | Rebuild the projection from append-only entries, diff, explain, correct with entries. |
| NAV for 500 funds is limited by? | Inputs being ready and exceptions, not computing. |
| Rebalancing 2M accounts? | Drift bands, net, cross internally, block orders under a participation cap. |
| US settlement cycle? | T+1 since 28 May 2024, with same-day allocation, confirmation and affirmation under Rule 15c6-2. |
| EU T+1? | Regulation (EU) 2025/2075, applies from 11 October 2027. |
| UK T+1? | Target 11 October 2027; final SI not laid as of 2 December 2026. |
| WORM for SEC 17a-4(f) on Azure? | Immutable Blob Storage with a locked time-based retention policy. |
| Kill switch actions, in order? | Block new orders, cancel open orders, disconnect sessions. |
| Knight Capital in one line? | Over 4 million orders in 45 minutes for 212 customer orders, a loss of over $460 million. |
| Cloud or colocation for ApexWealth? | Cloud for everything now; colocation only for a latency-critical edge if the business changes. |

## Questions to ask your interviewer

At principal level, the questions you ask are also judged:

- "Which invariant would hurt you most if it broke tomorrow: the ledger balancing, an account going negative, or price-time priority?"
- "How do you replay a trading day today, and how long does it take?"
- "What's your oldest open reconciliation break, and why is it still open?"
- "When did someone last pull the kill switch, and what happened?"
- "What's your affirmation rate by 9 p.m. on trade date, and who owns it?"
- "How are you preparing for 11 October 2027 in Europe, given the UK instrument isn't final?"

## Where to go next

| Day | Study | Practise |
|---|---|---|
| 1 | [The ApexWealth & Trade story](#fin-story) and the [cheat sheet](#fin-cheatsheet) | Draw the three pillars and the money path from memory |
| 2 | [Chapter 2, the ledger](#fin-ledger) | Q44 and Q47 out loud, with the 16-shard sums |
| 3 | [Chapter 1, payments](#fin-payments) | Q46, then draw the payout state machine |
| 4 | [Chapter 3, compliance](#fin-compliance) | Q45 and Q53 |
| 5 | [Chapter 5, NAV](#fin-portfolio-nav) and [Chapter 4, security master](#fin-security-master) | Q48 and Q49 |
| 6 | [Chapter 6, rebalancing and risk](#fin-rebalancing-risk) | Q50 with your own numbers |
| 7 | [Chapter 7, trading anatomy](#fin-trading-anatomy) | Q43, then the stale-data sequence |
| 8 | [Chapter 8, matching engine](#fin-matching-engine) | Q39 to Q41 on a whiteboard |
| 9 | [Chapter 9, risk and settlement](#fin-risk-settlement) | Q42 with the LUMORA follow-up, timed at 8 minutes |
| 10 | [Tier 1](#fin-interview-tier1) and [Tier 2](#fin-interview-tier2) | Rapid-fire, one minute per answer |
| 11 | This page | Q51, Q52, Q54 and Q55 as a mock with a friend playing Prakash |
| 12 | Sibling tracks | [Sharding and hot keys](#sd-replication-sharding/h-hotspots-and-the-celebrity-problem), [the outbox](#messaging-outbox), [Databases on concurrency](#db-concurrency) and [zero-downtime ledger schema changes](#db-schema-migrations) |

> 🔗 **Deep dive:** For PCI DSS scope reduction on the card side of ApexWealth's wallet, see [the Security track's PCI question](#sec-interview-tier3/h-q55-the-pci-dss-assessment-is-in-five-months-vaultpay-s-whole-azure-estate-is-currently-considered-in-scope-how-do-you-reduce-pci-scope). Data governance is in [Data and AI governance](#ea-data-ai/h-data-ownership-every-dataset-needs-a-name-on-it). Latency and incident monitoring are covered in the [Observability and SRE track](#sre-story).

## Summary

- One sequence of inputs and one thread per book make an engine fair and replayable.
- Keep risk checks in memory on the order's path.
- Keep ledgers append-only, and rebuild balances from them when in doubt.
- Treat unknown outcomes and late confirmations as tracked states with owners.
- Put layered limits, kill switches and audit proof in place before you need them.

## Sources

- SEC, T+1 FAQ and Release No. 34-96930 (Rules 15c6-1 and 15c6-2): https://www.sec.gov/exams/educationhelpguidesfaqs/t1-faq and https://www.sec.gov/rules/final/2023/34-96930.pdf
- SEC, Market Access Rule, Release 34-63241 (Rule 15c3-5): https://www.sec.gov/files/rules/final/2010/34-63241.pdf
- SEC, Knight Capital press release and order (2013): https://www.sec.gov/newsroom/press-releases/2013-222 and https://www.sec.gov/files/litigation/admin/2013/34-70694.pdf
- Joint CFTC-SEC staff report on the market events of 6 May 2010: https://www.sec.gov/news/studies/2010/marketevents-report.pdf
- LULD Plan and annual reports: https://www.luldplan.com/
- FINRA Rule 5310, best execution: https://www.finra.org/rules-guidance/rulebooks/finra-rules/5310
- FINRA Regulatory Notice 26-10 (Rule 4210 intraday margin): https://www.finra.org/rules-guidance/notices/26-10
- DTCC, comments on T+1 progress (30 May 2024): https://www.dtcc.com/press-releases/2024/dtcc-comments-on-industrys-t1-progress
- EUR-Lex, Regulation (EU) 2025/2075: https://eur-lex.europa.eu/eli/reg/2025/2075/oj/eng
- EUR-Lex, Delegated Regulation (EU) 2026/1536: https://eur-lex.europa.eu/eli/reg_del/2026/1536/oj/eng
- HM Treasury, accelerated settlement (T+1): https://www.gov.uk/government/publications/accelerated-settlement-t1
- FCA, about T+1 settlement: https://www.fca.org.uk/markets/about-t1-settlement
- SEBI, optional T+0 circular (December 2024) and mutual fund NAV FAQ: https://www.sebi.gov.in/legal/circulars/dec-2024/enhancement-in-the-scope-of-optional-t-0-rolling-settlement-cycle-in-addition-to-the-existing-t-1-settlement-cycle-in-equity-cash-markets_89443.html and https://www.sebi.gov.in/sebi_data/faqfiles/sep-2024/1727242783639.pdf
- GIPS Standards for Firms (2020): https://www.gipsstandards.org/wp-content/uploads/2021/03/2020_gips_standards_firms.pdf
- IRS Publication 550 (wash sales and basis): https://www.irs.gov/publications/p550
- HMRC Capital Gains Manual, share matching rules: https://www.gov.uk/hmrc-internal-manuals/capital-gains-manual/cg51560
- SIX, ISO 4217 currency list: https://www.six-group.com/dam/download/financial-information/data-center/iso-currrency/lists/list-one.xml
- SWIFT, MT and ISO 20022 coexistence: https://www.swift.com/standards/iso-20022/iso-20022-faqs/mt-iso-20022-conversion
- FIX Trading Community, FIX Latest Orchestra repository: https://fixtrading.org/packages/fix-latest-orchestra-repository/
- Microsoft Learn, ledger overview and automatic digest storage: https://learn.microsoft.com/en-us/sql/relational-databases/security/ledger/ledger-overview and https://learn.microsoft.com/en-us/sql/relational-databases/security/ledger/ledger-how-to-enable-automatic-digest-storage
- Microsoft Learn, immutable storage for Azure Blob Storage: https://learn.microsoft.com/en-us/azure/storage/blobs/immutable-storage-overview
- Microsoft Learn, Azure confidential ledger overview: https://learn.microsoft.com/en-us/azure/confidential-ledger/overview
- Microsoft Learn, Event Hubs overview: https://learn.microsoft.com/en-us/azure/event-hubs/event-hubs-about
- Microsoft Learn, floating-point numeric types (`decimal`): https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/builtin-types/floating-point-numeric-types
- Microsoft Learn, banking system cloud transformation on Azure: https://learn.microsoft.com/en-us/industry/financial-services/architecture/banking-system-cloud-transformation-content
- Disruptor-net: https://github.com/disruptor-net/Disruptor-net
- Larry Harris, *Trading and Exchanges: Market Microstructure for Practitioners* (Oxford University Press, 2003)
