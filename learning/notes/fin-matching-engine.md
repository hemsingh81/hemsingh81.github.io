---
title: Chapter 8 · Order types, limit order books and matching engine internals
track: Finance Domain
date: 2026-12-02
summary: What market, limit, stop, stop-limit, IOC, FOK, GTC and DAY orders really do on a real book, how spread, slippage and maker-taker fees are worked out, how a limit order book enforces price-time priority step by step, why a matching engine must be single-threaded, sequenced and journaled to be fair and replayable, how the LMAX Disruptor and allocation-free .NET 10 code keep latency flat, where Azure honestly fits, and a compact, tested C# order book.
---

## In short

A **matching engine** is the referee of a market. Buyers and sellers leave orders with it; it decides who trades with whom, at what price, and in what order. The rules are simple to say and very hard to keep under load:

- **Price first.** A buyer offering more is served before a buyer offering less. A seller asking less is served before a seller asking more.
- **Then time.** At the same price, whoever arrived first is served first. That's **price-time priority**, and it's a promise to every customer that being early counts.
- **The resting order sets the price.** When a new order crosses the book, it trades at the price of the order that was already waiting.

Everything else in this chapter follows from keeping those promises *exactly*, every time, at any speed:

- **Order types** (market, limit, stop, stop-limit) say *what price* an order will accept. **Time in force** (DAY, GTC, IOC, FOK) says *how long* it will wait.
- **Spread, slippage and fees** are what an order actually costs, and they can be computed exactly from the book before you trade.
- **A fair engine is single-threaded per book.** One thread, fed by one **sequencer** that stamps the official arrival order, writing every input to a **journal** first, so that the whole day can be **replayed** and produce exactly the same trades. That is the LMAX Disruptor idea, available in .NET as **Disruptor-net 6.0.1** (Apache 2.0).
- **Latency comes from contention and garbage, not from arithmetic.** Matching an order takes microseconds; waiting for locks and for the garbage collector takes milliseconds.
- **Low-latency colocation is not a cloud thing.** ApexWealth's internal crossing engine doesn't race anyone, so it runs on dedicated VMs kept close together in Azure, and is honest about what that does and doesn't buy.

> 🔗 **Deep dive:** how orders reach the engine (OMS, EMS, SOR, FIX and market data) is in [Chapter 7](#fin-trading-anatomy). The checks that stop a bad order before it gets here, and what happens after a trade, are in [Chapter 9](#fin-risk-settlement). Locks, isolation and deadlocks in databases are covered in [the Databases track's concurrency chapter](#db-concurrency); this chapter is about the in-memory kind.

## The financial crisis

### Year 3, month 3: the email with microseconds in it

It's 09:12 on a Thursday. Hrishikesh is halfway through a coffee when his laptop chimes. The email from Sudha has two screenshots and one line on top. He zooms into the timestamps, counts the digits after the decimal point, and puts the cup down. The customer is right about something, and he doesn't yet know what.

Two months after launch, trading volume at ApexWealth has tripled. The **internal crossing engine**, which matches customers' fractional and odd-lot orders against each other at or inside the national best bid and offer, now handles about 40% of retail order flow.

On a Thursday morning, **Sudha Kelkar** forwards an email to **Hrishikesh Apte** with one line on top: "Is he right?"

The customer is an active retail trader who sells odd lots. He attached two screenshots from the app's own order history, which shows acknowledgement times to the microsecond:

| | His order | Another customer's order |
|---|---|---|
| Order | Sell 40 NPKIND, limit $41.25 | Sell 40 NPKIND, limit $41.25 |
| Acknowledged | 10:02:13.418204 | 10:02:13.418226 |
| What happened at 10:02:13.419 | Not filled | **Filled** against a buy of 40 at $41.25 |
| Then | NPKIND fell; his order never filled | |

His was first by 22 microseconds, at the same price. Under price-time priority the buyer should have traded with him. His email ends: "Either your queue is not first-come-first-served, or your timestamps are lying. Which?"

### What the investigation found

The crossing engine, **CrossEngine v1**, was written by an engineer on Hrishikesh's team in the months before launch. It was a reasonable design on paper: a pool of worker threads, each picking up the next incoming order, with a **lock on each price level** and another on the order-ID map, so that orders at different prices could be handled in parallel. Its unit tests ran each scenario on one thread, where it was perfect.

Under real load, "first come" stopped meaning "first served":

```mermaid
sequenceDiagram
  participant GW as Gateway
  participant T1 as Worker thread 1
  participant T2 as Worker thread 2
  participant M as Order-ID map lock
  participant L as Level 41.25 lock
  GW->>T1: sell 40 at 41.25, customer A, acked 10.02.13.418204
  GW->>T2: sell 40 at 41.25, customer B, acked 10.02.13.418226
  T1->>M: wait, a cancel on thread 3 holds the map lock
  T2->>M: lock, register B, unlock
  T2->>L: lock, append B to the 41.25 queue, unlock
  M-->>T1: lock granted at 10.02.13.418291
  T1->>L: lock, append A BEHIND B, unlock
  GW->>T2: buy 40 at 41.25
  T2->>L: lock, match head of queue
  L-->>T2: B filled, A still waiting
```

*The order in the queue was the order in which threads won locks, not the order in which customers arrived. Nothing in the code was wrong line by line; the design had no single place where arrival order was decided.*

When Hrishikesh's team compared gateway acknowledgement times with queue positions recorded in the logs, they found **1,212 priority inversions** in the previous month: orders placed behind a later order at the same price. Most cost the customer nothing because both orders filled within milliseconds. **Thirty-eight** cost a fill entirely, like the one in the email.

They could not replay the day to prove which trades should have happened. The engine had no journal of its inputs in sequence order, and even if it had, running the same inputs again would not give the same answer, because thread scheduling would differ.

> **Mini-challenge:** a quick fix is proposed: keep the worker threads, but stamp each order with the gateway's acknowledgement time and keep every price level sorted by that timestamp. Would that restore price-time priority?

<details><summary>Answer</summary>

Not reliably. Two gateways have two clocks that never agree to the microsecond, so "earlier" still depends on whose clock you trust. Worse, customer A's order can reach the level **after** B's has already matched; sorting it to the front afterwards can't undo a fill that's already happened. Priority needs one place that decides arrival order **before** anything is matched: a sequencer.

</details>

### The other two findings

**Latency had a long tail.** The median order took 0.4 ms from gateway to acknowledgement. The 99th percentile (p99) took **40 ms**, and one order in a thousand took over 180 ms. Profiling showed almost none of that was matching:

```mermaid
pie title Where the 40 ms p99 went, CrossEngine v1, illustrative breakdown
  "Garbage collection pauses" : 35
  "Waiting for level and map locks" : 30
  "Thread-pool queueing" : 20
  "Cache round trips for limits" : 10
  "Actual matching and validation" : 5
```

*Every order allocated about 2 KB of short-lived objects. At peak volume that kept the garbage collector busy, and every pause stopped every thread.*

**Stop orders fired on old prices.** CrossEngine v1 checked stop orders on a 500 ms timer against a cached copy of the last trade price. On one volatile afternoon NPKIND dipped to $39.98 for a moment and bounced straight back to $40.60. A customer's **sell stop at $40.00** triggered from the cached $39.98 about 1.8 seconds later, when the market was already at $40.60, and sold at $40.05 into a thin internal book. That's the second complaint on Sudha's desk.

```mermaid
timeline
  title Year 3, month 3, the crossing engine review
  section Week 1
    Thursday : Customer email with microsecond timestamps
    Friday : Log analysis finds 1212 priority inversions in a month
  section Week 2
    Monday : Replay impossible, no sequenced journal
    Tuesday : Profiling shows p99 of 40 ms, mostly GC and locks
    Thursday : Second complaint, a stop triggered on a 1.8 second old price
  section Weeks 3 to 8
    Design : Single-threaded matcher per book, sequencer, journal
    Build : Allocation-free order book, event-driven stop triggers
    Prove : Shadow run and replay of every day, priority checker in CI
```

*Three problems, one cause: the engine had no single, recorded answer to the question "what happened, in what order?".*

### The review

**Damodar Pai** frames the risk: "If we can't replay a day, we can't prove to a regulator or a customer that we were fair on that day." **Sudha** confirms ApexWealth will review all 38 lost fills and compensate where the customer was harmed. **Vishwanath Kamat** asks the one question that matters to him: "Can we be fast *and* fair?" Hrishikesh is clear that the engineer who wrote v1 built what the brief asked for, parallel and fast, and that nobody, himself included, had written "deterministic and replayable" into that brief.

**You** write the design principles for CrossEngine v2 on one slide:

1. **One sequencer decides arrival order**, and stamps every input with a sequence number before anything else happens.
2. **Every input is journaled before it is matched.** The journal is the truth; the book is a cache of it.
3. **One thread per book matches**, with no locks, no clock reads and no randomness, so replaying the journal gives the same trades, byte for byte.
4. **No garbage on the hot path.** Preallocate everything.
5. **Stops trigger on fresh prices only**, evaluated as sequenced events, never on a timer.

## How the business actually works

### The book we'll trade against

Every example in this chapter uses NPKIND's book from [Chapter 7](#fin-trading-anatomy), with each resting order labelled so you can follow it. Queue order within a price level is arrival order.

| Side | Price | Queue (first to last) | Total |
|---|---|---|---|
| Ask | $41.30 | a5: 2,000 | 2,000 |
| Ask | $41.27 | a4: 1,000 | 1,000 |
| Ask | $41.25 | a2: 200, then a3: 300 | 500 |
| Ask | **$41.24** | a1: 300 | **300** |
| Bid | **$41.20** | b1: 200, then b2: 200 | **400** |
| Bid | $41.19 | b3: 700 | 700 |
| Bid | $41.15 | b4: 1,500 | 1,500 |

### The bid-ask spread

The **spread** is the price of immediacy. If you want to buy *now*, you pay the ask; if you want to sell now, you get the bid. Someone who bought and immediately sold would lose the spread.

**The everyday analogy:** the currency booth at an airport. It buys dollars from you at one rate and sells them at a higher one; the gap is its fee for being there when you need it. A busy booth in a big airport has a narrow gap; a lonely kiosk at a tiny one has a wide gap.

| | NPKIND (US) | Sahyadri Agritech (India, fictional) |
|---|---|---|
| Best bid | $41.20 | ₹612.40 |
| Best ask | $41.24 | ₹612.55 |
| Spread | $0.04 | ₹0.15 |
| Mid | $41.22 | ₹612.475 |
| Spread in basis points of mid | 0.04 ÷ 41.22 = **9.7 bps** | 0.15 ÷ 612.475 = **2.4 bps** |
| Cost of crossing the spread on 100 shares, versus mid | 100 × $0.02 = **$2.00** | 100 × ₹0.075 = **₹7.50** |

The last row uses the **half-spread** (ask minus mid), because the mid is the fairest estimate of "the price" at that instant. Tight spreads mean liquid, cheap markets; wide spreads mean thin, expensive ones. Tick size (the smallest allowed price step) sets a floor on the spread, and it varies by venue and price; check the current rules for each market.

> **Boundary check:** the quoted spread is the cost for a **small** order at **this instant**. It says nothing about depth: 300 shares at the best ask doesn't help a 1,200-share buyer, as the walk below shows. And it moves: spreads are usually widest just after the open and around news.

**Edge cases and exceptions:**

- **Locked and crossed markets.** Across venues the best bid can briefly equal (locked) or exceed (crossed) the best ask. A crossing engine pegged to the NBBO must refuse to cross on a crossed NBBO rather than pick a side.
- **One-tick spreads.** When the spread is already one tick, price can't improve inside it; the only lever left is queue position, which is why priority matters so much in liquid stocks.

### Order types and time in force

**The everyday analogy:** ordering a taxi. "Whatever's nearest, right now" is a market order. "Only if it's under ₹400, and I'll wait" is a limit. "If it starts raining, book me one" is a stop. "If nobody accepts in a minute, forget it" is IOC; "I need a seven-seater or nothing" is FOK.

An **order type** says what price you'll accept. **Time in force (TIF)** says how long the order waits. They combine: a limit order can be DAY or GTC or IOC.

| Order type | In plain English | FIX OrdType (40) | Main risk |
|---|---|---|---|
| **Market** | "Any price, right now" | 1 | You may pay far more than you expected |
| **Limit** | "This price or better, and I'll wait" | 2 | It may never fill |
| **Stop** (stop-loss) | "If the price reaches X, then send a market order" | 3 | Fills at whatever the market is after the trigger |
| **Stop-limit** | "If the price reaches X, then send a limit order at Y" | 4 | May trigger and still not fill |

| Time in force | In plain English | FIX TimeInForce (59) |
|---|---|---|
| **DAY** | Cancel whatever is left at the end of the trading day | 0 |
| **GTC** (good till cancelled) | Keep it until I cancel it, subject to the broker's maximum age | 1 |
| **IOC** (immediate or cancel) | Fill what you can right now, cancel the rest | 3 |
| **FOK** (fill or kill) | Fill all of it right now, or none of it | 4 |
| **GTD** (good till date) | Keep it until a date I name | 6 |

What "the end of the trading day" means for a DAY order is changing as US equities move to 23/5 trading; [Chapter 7](#fin-trading-anatomy) explains why each venue's definition has to be read, not assumed.

#### Worked examples on the book

Each example starts from the book above.

**Market buy 1,200.** The order takes the cheapest shares first and walks up the book:

| Step | Takes from | Shares | Price | Cost |
|---|---|---|---|---|
| 1 | a1 | 300 | $41.24 | $12,372.00 |
| 2 | a2 | 200 | $41.25 | $8,250.00 |
| 3 | a3 | 300 | $41.25 | $12,375.00 |
| 4 | a4 (part) | 400 | $41.27 | $16,508.00 |
| | **Total** | **1,200** | **avg $41.2542** | **$49,505.00** |

a4 keeps 600 shares and becomes the best ask at $41.27.

**Limit buy 1,000 at $41.25, DAY.** It takes everything at $41.25 or better: a1 (300 at $41.24), a2 (200) and a3 (300) at $41.25, which is 800 shares for $32,997.00. The remaining 200 shares **rest** on the bid side at $41.25, becoming the new best bid. New spread: $41.27 − $41.25 = $0.02.

**The same order as IOC.** 800 shares fill exactly as above; the other 200 are cancelled instead of resting.

**The same order as FOK.** Only 800 shares are available at $41.25 or better, fewer than 1,000, so **nothing** trades and the whole order is killed. The book is untouched.

**Sell stop at $41.00 for 500.** Nothing happens while NPKIND trades above $41.00. If a trade prints at $41.00 or lower, the stop **triggers** and becomes a market sell of 500, which would take b1, b2 and 100 of b3 on today's book (200 at $41.20, 200 at $41.20, 100 at $41.19: $20,599.00, average $41.198). In a falling market the bids will be lower by then, which is the point and the danger of stops.

**Sell stop-limit, stop $41.00, limit $40.90.** Triggers the same way, but becomes a limit sell at $40.90: it will not sell below $40.90, so if the market gaps through $40.90 the customer keeps the shares and the loss.

```mermaid
flowchart TB
  Q1{"Must it trade<br/>right now?"} -->|"yes"| Q2{"Is any price<br/>acceptable?"}
  Q1 -->|"no, I can wait"| Q4{"Only if the price<br/>moves to a level?"}
  Q2 -->|"yes"| Mkt["Market order<br/>with a collar in Chapter 9"]
  Q2 -->|"no"| Q3{"All or nothing?"}
  Q3 -->|"yes"| FOK["Limit, FOK"]
  Q3 -->|"no"| IOC["Limit, IOC"]
  Q4 -->|"no"| Lim["Limit, DAY or GTC"]
  Q4 -->|"yes"| Q5{"Is a price floor<br/>more important than exit?"}
  Q5 -->|"yes"| SL["Stop-limit"]
  Q5 -->|"no"| Stop["Stop"]
```

*Every order type is an answer to two questions: how much do I care about price, and how much do I care about certainty of execution?*

> **Boundary check:** "market" never means "any price" at ApexWealth. Market orders are capped by a price collar from the fresh NBBO ([Chapter 9](#fin-risk-settlement)), which turns them into marketable limits in practice. And a stop guarantees a **trigger**, never a price.

**Edge cases and exceptions:**

- **GTC orders across a corporate action.** When NPKIND split 10-for-1 in year 2 ([Chapter 4](#fin-security-master)), a resting GTC buy at $482.00 would have been absurd at $48.20. Broker practice is to adjust or cancel open orders on such events; the engine needs a sequenced "adjust" or "cancel all" input, never a silent edit.
- **FOK with fractional quantities.** FOK checks total available quantity in integer units (millionths of a share), so 0.4 of a share is 400,000 units, and rounding must never make a FOK look fillable when it isn't.
- **DAY on a 23/5 market.** "End of day" is a configured session boundary per venue, sent to the engine as a sequenced end-of-session input.

> **Mini-challenge:** on the original book, a customer sends a **limit sell of 600 at $41.19, IOC**. What fills, at what prices, and what's left?

<details><summary>Answer</summary>

It crosses the bids from the top: b1 200 at $41.20, b2 200 at $41.20, then 200 of b3 at $41.19. All 600 fill for $8,240.00 + $8,240.00 + $8,238.00 = $24,718.00, an average of about $41.1967. Nothing is left to cancel. The seller got $41.20 on 400 shares, a cent better than their limit, because the resting order sets the price.

</details>

### Slippage: what the order really cost

**Slippage** is the difference between the price you expected and the price you got. It needs a benchmark, and the honest benchmark is the **arrival price**: the mid when the order was placed.

For the market buy of 1,200 above, arrival mid $41.22:

| Measure | Calculation | Result |
|---|---|---|
| Cost at arrival mid | 1,200 × $41.22 | $49,464.00 |
| Actual cost | from the walk | $49,505.00 |
| **Slippage versus mid** | $49,505.00 − $49,464.00 | **$41.00**, or 8.3 bps |
| of which half-spread | 1,200 × ($41.24 − $41.22) | $24.00 |
| of which depth (walking the book) | 1,200 × ($41.2542 − $41.24), exactly $49,505.00 − $49,488.00 | $17.00 |

**The everyday analogy:** the quoted price for moving house versus the final invoice. The quote assumed one van; you needed two, and the second came from further away. The bigger the job relative to what's available nearby, the bigger the gap.

Slippage scales with size relative to depth. 100 shares would have cost only the half-spread ($2.00). The fund's 60,000-share order in Chapter 7 would have walked far up the book if sent at once, which is exactly why the EMS slices it.

> **Boundary check:** arrival-mid slippage only measures orders that **filled**. A limit order that never filled has no slippage on paper, but the customer missed the trade, which is often the bigger cost (the email in this chapter's crisis is exactly that). Report fill rates alongside slippage, or patient limit orders look free.

**Edge cases and exceptions:**

- **A stale mid.** If the "arrival" mid was already seconds old, slippage is measured against a price that no longer existed. Record the mid's freshness with the benchmark, as the crossing engine does with the NBBO.
- **Sliced orders.** For an order the EMS works over an hour, compare the whole parent order to the mid at the parent's arrival, not each slice to its own; otherwise market drift disappears from the numbers.

> **Mini-challenge:** what is the slippage on a **market buy of 500** on the original book, and how much of it is depth?

<details><summary>Answer</summary>

It takes a1 300 at $41.24 ($12,372.00) and 200 of a2 at $41.25 ($8,250.00): $20,622.00. At arrival mid, 500 × $41.22 = $20,610.00, so slippage is **$12.00**. Half-spread is 500 × $0.02 = $10.00; depth is the remaining **$2.00**.

</details>

### Makers, takers and fees

The order that was **already resting** in the book provided liquidity; it's the **maker**. The order that **arrived and crossed** took liquidity; it's the **taker**. Many exchanges charge takers a fee per share and pay makers a rebate, to reward people for posting prices others can trade against.

**The everyday analogy:** a farmers' market. The stallholder who set up at dawn and laid out the produce is the maker; the shopper who walks up and buys is the taker. The market charges the shopper a little and pays the stallholder a little, so there's always someone behind a stall.

Fee schedules are set by each venue, and US access fees are capped by Regulation NMS Rule 610(c). The 2024 amendments lower that cap and introduce a half-penny tick for some stocks, but their compliance date has been postponed twice and is now the **first business day of November 2027**, so check the current rules before you use any number. The figures below are **illustrative**.

| | Per share, illustrative | On the 1,200-share market buy |
|---|---|---|
| Taker fee | $0.0030 | 1,200 × $0.0030 = $3.60 |
| Maker rebate (paid to a1 to a4's owners) | $0.0020 | 1,200 × $0.0020 = $2.40 |
| Venue's net | $0.0010 | $1.20 |

```mermaid
pie title Cost of the 1,200-share market buy versus arrival mid, illustrative fee
  "Half-spread" : 24.00
  "Depth, walking the book" : 17.00
  "Taker fee" : 3.60
```

*Fees are the visible cost. Spread and depth are the real one. A router that saves $0.0010 a share in fees and loses a cent of price is not doing best execution.*

In ApexWealth's crossing engine, retail customers pay no per-share fee; the crossing engine's job is to give both sides a price at least as good as the public market's.

> **Boundary check:** maker and taker are roles **per fill**, not per order or per customer. And rebates create incentives: a router chasing rebates may post on a venue where orders fill less often, which can cost more in missed or worse fills than the rebate pays. Best execution judges the total, not the fee line.

**Edge cases and exceptions:**

- **One order, both roles.** The limit buy of 1,000 at $41.25 is a taker for its first 800 shares and becomes a maker for the 200 that rest, if they fill later.
- **Fee caps change by date.** The access-fee cap is date-effective configuration, as the regulatory section explains; a fee constant in code becomes wrong on a known date.

> **Mini-challenge:** using the illustrative fees, what does the limit buy of 1,000 at $41.25, DAY, pay or earn on a venue that charges them, if its resting 200 later fills?

<details><summary>Answer</summary>

Taker fee on the 800 that crossed: 800 × $0.0030 = **$2.40**. Maker rebate on the 200 that rested and later filled: 200 × $0.0020 = **$0.40**. Net cost $2.00.

</details>

### How a limit order book works

#### Price levels and FIFO queues

Think of a supermarket with one checkout lane per price. Each **price level** is a lane; the orders resting at that price stand in it in **first-in, first-out (FIFO)** order. The lane nearest the middle on each side, the best bid and the best ask, is the one that serves next.

```mermaid
flowchart LR
  subgraph bids["Bid side, best first"]
    B4120["41.20<br/>b1 200, then b2 200"]
    B4119["41.19<br/>b3 700"]
    B4115["41.15<br/>b4 1500"]
  end
  subgraph asks["Ask side, best first"]
    A4124["41.24<br/>a1 300"]
    A4125["41.25<br/>a2 200, then a3 300"]
    A4127["41.27<br/>a4 1000"]
    A4130["41.30<br/>a5 2000"]
  end
  Incoming["Incoming buy<br/>crosses from the best ask upwards"] --> A4124
  A4124 --> A4125
  A4125 --> A4127
  Incoming2["Incoming sell<br/>crosses from the best bid downwards"] --> B4120
  B4120 --> B4119
```

*Price decides which lane; position in the lane decides who goes first. Nothing else counts: not size, not who the customer is.*

Where the analogy breaks: in a supermarket you can leave one lane and join a shorter one. In the book, changing your price moves you to a different lane **at the back**, as rule 7 below spells out.

#### Price-time priority, step by step

Five events arrive at the crossing engine in this sequence. Follow the book after each one.

**Event 1: a6, limit sell 200 at $41.25.** The best bid is $41.20, below $41.25, so nothing crosses. a6 joins the $41.25 queue **behind** a2 and a3.

| Ask $41.25 queue | a2: 200 → a3: 300 → a6: 200 (total 700) |
|---|---|

**Event 2: b5, limit buy 600 at $41.25.** It crosses. The engine serves the best price first, then time:

| Fill | Maker | Shares | Price | b5 remaining |
|---|---|---|---|---|
| 1 | a1 | 300 | $41.24 | 300 |
| 2 | a2 | 200 | $41.25 | 100 |
| 3 | a3 (part) | 100 | $41.25 | 0 |

b5 is complete. Notice fill 1 is at **$41.24**, a cent better than b5's limit: the resting order sets the price, so the taker gets the improvement. The book now shows ask $41.25: a3 200 → a6 200.

**Event 3: cancel a3.** a3 leaves the queue. a6 moves to the front, not because it changed, but because the order ahead of it went. Ask $41.25 now holds a6: 200.

**Event 4: market sell 500.** It crosses the bids from the top: b1 200 at $41.20, b2 200 at $41.20, and 100 of b3 at $41.19. b3 keeps 600.

**Event 5: b6, limit buy 300 at $41.21.** The best ask is $41.25, so nothing crosses. b6 rests at $41.21, which is now the **best bid**, ahead of b3 at $41.19, because price beats time.

The final book:

| Side | Price | Queue | Total |
|---|---|---|---|
| Ask | $41.30 | a5 | 2,000 |
| Ask | $41.27 | a4 | 1,000 |
| Ask | **$41.25** | a6 | **200** |
| Bid | **$41.21** | b6 | **300** |
| Bid | $41.19 | b3 | 600 |
| Bid | $41.15 | b4 | 1,500 |

> **Aha!** The whole of price-time priority is the answer to one question: *which order is at the head of the best queue?* If the engine always knows the true arrival order, the rest is bookkeeping. CrossEngine v1's bug was never in the matching; it was in the queueing.

> **Mini-challenge:** after event 5, a market buy of 500 arrives. Which orders fill, at what prices, and what is the average price?
>
> <details><summary>Answer</summary>
>
> a6 fills 200 at $41.25, then a4 fills 300 at $41.27. Cost: $8,250.00 + $12,381.00 = $20,631.00. Average: $20,631.00 ÷ 500 = $41.262. a4 keeps 700.
>
> </details>

**Edge cases and exceptions:**

- **Partial fills keep their place.** After event 2, a3 has 200 left and is still at the head of $41.25. Being partly filled never sends an order to the back.
- **Self-trade.** If b5 and a3 belonged to the same beneficial owner, the engine would cancel the newer order rather than let the owner trade with itself (rule 8 below), and the fill sequence above would change.
- **Fractional quantities.** ApexWealth's 0.4-share orders queue exactly like whole shares; quantities are integer millionths, so FIFO never depends on rounding.

> **Boundary check:** price-time priority is a promise about the **engine's** arrival order, which starts at the sequencer. Delays before that point (the customer's network, the OMS, pre-trade checks) are outside it. That's why the published rules say "time of receipt by the crossing engine", and why acknowledgement timestamps must come from the same place.

#### Pro-rata and other allocation rules

Price-time is not the only rule. Some markets, notably some futures and options markets, use **pro-rata** matching, where an incoming order is shared among all resting orders at the best price in proportion to their size, sometimes with a priority slice for the first order. It rewards size rather than speed. ApexWealth's crossing engine uses strict price-time, because it's the rule retail customers expect and can verify from their own timestamps.

A worked example, illustrative: two orders rest at the best bid, 3,000 shares and 1,000 shares, and a sell of 1,000 arrives. Under price-time the first order gets all 1,000 if it arrived first. Under pure pro-rata, they get 750 and 250, three-quarters and one-quarter, whoever was first. Rounding odd shares and minimum allocation sizes are part of each venue's published rule.

### Stop orders, done properly

**The everyday analogy:** a smoke alarm. It should go off when there's smoke now, not because someone burnt toast twenty minutes ago and the reading was cached. And once it goes off, it can't choose how calmly people leave the building.

A stop order sleeps until a **trigger price** is reached, then wakes up as a market or limit order. Two questions decide whether stops are fair: *which* price triggers them, and *when* the check runs.

- **Which price.** ApexWealth triggers stops on the consolidated last-sale price from the public market, not on trades inside its own crossing engine (an odd-lot print in a small internal book shouldn't be able to set off everyone's stops), and only when that price's status is **fresh** in the sense of [Chapter 7](#fin-trading-anatomy)'s staleness guard.
- **When.** Every qualifying market trade becomes a **sequenced input** to the engine, just like an order. The engine checks stops as it processes that input, so the trigger happens in a known order relative to everything else, and a replay triggers the same stops at the same point.

```mermaid
sequenceDiagram
  participant MD as Market data handler
  participant SG as Staleness guard
  participant SQ as Sequencer
  participant ME as Matching thread
  participant OUT as Execution reports
  MD->>SG: SIP trade NPKIND 39.98, exchange time t
  SG-->>MD: status fresh
  MD->>SQ: PriceEvent NPKIND 39.98, fresh
  SQ->>ME: seq 88412, PriceEvent
  ME->>ME: find stops with trigger at or above 39.98 on the sell side
  ME->>ME: convert sell stop S-77 to market, match against the book
  ME->>OUT: S-77 triggered, filled 25 at 39.99
  Note over MD,SG: if the status were stale or delayed, no PriceEvent is sent and stops stay dormant
```

*The 500 ms timer is gone. A stop can only trigger on a price the engine has sequenced, and only if that price was fresh when it arrived.*

> **Boundary check:** fresh triggering makes stops **timely**, not safe. A genuine one-tick dip to $39.98 still triggers a sell stop at $40.00, and the order still sells into whatever bids exist at that moment. If the customer cares more about price than exit, the answer is a stop-limit, not a better timer.

**Edge cases and exceptions:**

- **Many stops at one trigger.** When one price event triggers dozens of stops, they wake in the order of their own sequence numbers, so the earliest-placed stop trades first, and a replay wakes them identically.
- **Stop cascades.** Triggered sell stops push the price down, which can trigger more stops. Price bands and LULD pauses ([Chapter 9](#fin-risk-settlement)) are the circuit breaker; the engine must process the halt as a sequenced input between triggers.

> **Mini-challenge:** replay the crisis afternoon on CrossEngine v2. The $39.98 print was genuine and fresh. Does the customer's sell stop at $40.00 still trigger, and does the customer get a better price than v1's $40.05?

<details><summary>Answer</summary>

Yes, it triggers, at the same sequenced moment as the $39.98 print, and sells at about $39.99, as in the diagram above. That's actually **lower** than the $40.05 v1 got. v2 doesn't promise a better price; it promises that the stop fires on the real market at the real moment, the same way for every customer, and that a replay shows it. The price risk belongs to the order type: a stop-limit at, say, $39.90 would have set a floor.

</details>

### Determinism: why one thread beats many

A matching engine has to be **deterministic**: given the same inputs in the same order, it must produce the same trades, every time, on any machine. That's not an engineering nicety. It's the only way to prove fairness after the fact, to rebuild the book after a crash, and to run a hot standby that agrees with the primary.

Three ideas make it work, and each is simpler than what CrossEngine v1 did.

**In plain English:** if you write down every instruction in the exact order it arrived, and the engine only ever follows that list, then anyone can follow the same list later and must end up with the same trades. That's how you prove you were fair.

**1. A sequencer decides the order of the world.** Every input (new order, cancel, replace, price event for stops, end of session) passes through one point that gives it the next sequence number. From then on, "earlier" means "lower sequence number", and nothing else. The analogy is the ticket machine at a deli counter: arguing about who walked in first is pointless once everyone holds a numbered ticket.

**2. The journal is written before the book is touched.** Each sequenced input is appended to a journal (and copied to a standby) before the matcher processes it. If the machine dies, replaying the journal rebuilds the exact book. The book in memory is a cache; the journal is the truth. If this sounds like event sourcing, it is: the patterns are compared in [Event Sourcing](#dp-cqrs-event-sourcing/h-pattern-event-sourcing).

**3. One thread owns each book.** The matcher for NPKIND is one thread processing NPKIND's inputs in sequence order, with no locks because nothing else touches NPKIND's book. Different symbols can run on different threads or machines, because NPKIND's queue never interacts with another stock's queue. You scale by **sharding books**, never by sharing one.

```mermaid
flowchart LR
  GW1["Gateway A<br/>parse, validate"] --> SEQ["Sequencer<br/>one sequence number per input"]
  GW2["Gateway B<br/>parse, validate"] --> SEQ
  MD["Fresh price events<br/>for stops"] --> SEQ
  SEQ --> J["Journal<br/>local NVMe, batched flush"]
  SEQ --> R["Replicator<br/>to hot standby"]
  J --> M["Matcher thread<br/>one per book shard"]
  R --> M
  M --> OUT["Output events<br/>fills, acks, book changes"]
  OUT --> PUB["Publisher<br/>execution reports, market data"]
```

*The matcher waits until an input is both journaled and replicated, then processes it. Fills it produces are themselves sequenced outputs, so downstream consumers see them in one agreed order.*

What "deterministic" rules out inside the matcher:

| Forbidden inside the matcher | Why | Use instead |
|---|---|---|
| Reading the clock | Replay runs at a different time | The timestamp the sequencer stamped on the input |
| Random numbers, GUIDs | Different every run | IDs derived from the sequence number |
| Iterating a hash map to decide anything | Iteration order isn't a contract | Explicit ordered structures |
| Floating-point prices | Rounding can differ by platform and order of operations | Integer ticks |
| Calls to databases, caches, other services | Answers change and latency varies | Everything the matcher needs arrives as a sequenced input |
| Locks and multiple threads on one book | Arrival order becomes scheduling order | One thread per book |

> **Boundary check:** determinism proves **consistency**, not **correctness**. A bug in the matching rules replays perfectly, every night, and the hashes agree. Replay tells you the engine did the same thing twice; the priority checker and the published rules tell you it was the right thing. Replay also needs the same code and configuration, so record the engine version and every configuration change as journal inputs.

**Edge cases and exceptions:**

- **A configuration change mid-day.** A new tick size or price band applied directly to the running engine makes the replay diverge from that point. Send it as a sequenced input instead, so the replay applies it at the same position.
- **A new engine version.** Replaying last month's journal on this month's binary may legitimately differ (a fixed bug). Keep old versions runnable, or record which version produced each day's hash.

> **Mini-challenge:** a developer adds `DateTime.UtcNow` to each fill inside the matcher, "so the reports show the real trade time". What breaks, and what should they use?

<details><summary>Answer</summary>

The overnight replay: every fill now carries a different time, so the output hash never matches, and that's a severity-1 every night. Use the timestamp the sequencer stamped on the input that caused the fill. It's the official time of the event, and it's the same on every replay.

</details>

### The LMAX Disruptor intuition

**The everyday analogy:** a conveyor-belt sushi restaurant. A fixed number of plates go round and round; the chef puts food on the next empty plate, diners take plates in order, and nobody washes up between courses because the plates never leave the belt. Where the analogy breaks: on the belt, a diner can grab any plate. In the Disruptor, every consumer must take slots strictly in order, which is exactly what makes it fair.

Around 2010 and 2011 the team behind LMAX, a UK trading venue, described publicly how it processed millions of orders a second on a **single business-logic thread** in Java. The core was a data structure they called the **Disruptor**, and the ideas carry straight over to .NET.

**The ring buffer.** Instead of a queue that allocates a node per message, preallocate a fixed array of slots (say 65,536) and reuse them forever, wrapping round like a clock face. Producers write into the next free slot; consumers read slots in order. No allocation, no garbage, and the memory is contiguous, which the CPU cache loves.

**Sequence numbers instead of locks.** Each producer and consumer keeps a single counter: "I have finished up to slot N". A producer claims the next slot by advancing a counter (one atomic operation when several producers compete; a plain increment with one). A consumer simply waits until the counter of whatever it depends on passes the slot it wants. Claiming a slot *is* sequencing: the order in which gateways claim slots is the official arrival order.

**Sequence barriers.** Consumers can depend on each other. The journaler and the replicator both read slot N in parallel; the matcher's **barrier** says "don't touch slot N until both have passed it". That gives "journal before match" without a single lock.

**Batching for free.** If the matcher falls behind and finds 40 slots ready, it processes all 40 without asking again, and the journaler can flush 40 records to disk in one write. Under load, the system gets *more* efficient, not less.

**Mechanical sympathy.** Design for how hardware actually behaves: keep hot data contiguous, keep one writer per piece of memory, and pad counters so two threads' counters don't share a 64-byte cache line (**false sharing**, where two cores fight over a cache line neither is really sharing).

```mermaid
flowchart TB
  subgraph ring["Ring buffer, 65536 preallocated slots"]
    S1["slot n-2<br/>matched"]
    S2["slot n-1<br/>journaled, replicated"]
    S3["slot n<br/>being journaled"]
    S4["slot n+1<br/>claimed by gateway"]
  end
  P["Gateways claim slots<br/>claim order is arrival order"] --> S4
  JR["Journaler cursor"] --> S3
  RP["Replicator cursor"] --> S3
  BL["Matcher barrier<br/>min of journaler and replicator"] --> S2
```

*Every participant is just a counter chasing another counter round the same array.*

In .NET, the **Disruptor-net** library is the maintained port: when this chapter was written, **6.0.1** was the latest stable release on NuGet (package `Disruptor`, June 2025) and **7.0.0-rc2** a pre-release, so check NuGet for the current version. The licence is **Apache 2.0**. You don't have to use it. A single-reader `System.Threading.Channels` channel per book gets you most of the fairness benefit with less machinery; the Disruptor earns its place when you need the barrier graph and the last factor of throughput.

> **Boundary check:** the ring is bounded. When it's full, producers must wait or reject, so a slow consumer slows everyone: a two-millisecond disk stall in the journaler stalls the matcher behind its barrier. That's the price of "journal before match", and why the journal sits on local NVMe.

**Edge cases and exceptions:**

- **Wait strategies.** A busy-spinning consumer gives the lowest latency and burns a whole core even when idle; a blocking strategy saves CPU and adds wake-up latency. Pick per consumer, and measure.
- **The ring is full at the open.** Gateways should reject with a clear "busy, retry" rather than block their own network threads indefinitely; the OMS then resends with the same order ID.

## Boundaries, compliance and anti-patterns

### Hard domain rules

1. **One sequencer per book decides arrival order.** The sequence number, not any thread's view, is the official answer to "who was first".
2. **Journal and replicate before you match; acknowledge only after.** An acknowledged order must survive a crash.
3. **One writer per book.** Scale by sharding books across threads and machines. Never share a book between threads.
4. **Nothing non-deterministic inside the matcher:** no clock, no randomness, no hash-order decisions, no floating point, no I/O.
5. **Prices are integer ticks; quantities are integer units.** Fractional shares are counted in millionths of a share as integers, matching the six decimal places in the OMS.
6. **The resting order sets the trade price**, and in the crossing engine every trade is at or inside the NBBO that was fresh when the input was sequenced.
7. **Losing priority is explicit.** A cancel-replace that raises quantity or changes price goes to the back of the queue; a quantity reduction keeps its place. Publish the rule; it's what customers check.
8. **Self-trades are prevented** when the same beneficial owner is on both sides, by cancelling the newer order.
9. **Stops trigger only on fresh, sequenced, consolidated prices.**
10. **Every trading day is replayed overnight**, and the replay's output must match production byte for byte. A mismatch is a severity-1 incident.
11. **Halts stop crossing.** A LULD pause or regulatory halt is a sequenced input that freezes the symbol ([Chapter 9](#fin-risk-settlement)).

> **Mini-challenge:** under rule 7, a resting sell of 500 at $41.25 is amended to 300, and another to 800. Which keeps its place, and why is the rule asymmetric?

<details><summary>Answer</summary>

The reduction to 300 keeps its place; the increase to 800 goes to the back. Reducing size only gives up a claim, so nobody behind is harmed. Increasing size would let an order jump ahead of everyone who arrived after it for the extra 300, which is exactly the queue-jumping price-time priority forbids.

</details>

### When to use which architecture

| Choice | Option | Use when | Avoid when |
|---|---|---|---|
| Concurrency | Locks per level | Never for a matching engine | Always: arrival order becomes lock order |
| | One global lock | Prototypes, very low volume | Anything with a latency target |
| | One thread per book, fed by a channel | Most internal crossing engines | You need multi-stage barriers at the highest throughput |
| | Disruptor ring with barriers | Journal, replicate and match as a pipeline, high throughput | The team can't operate it; start with channels |
| Price levels | Array indexed by tick, within a price band | Bounded band, fast best-price moves | Very wide price ranges or very small ticks: memory grows with the band |
| | Sorted tree of levels | Unbounded ranges, many sparse levels | You need allocation-free inserts; tree nodes allocate |
| Durability | Journal on local NVMe plus synchronous replica | Low latency with crash safety | No replica: a lost local disk loses acknowledged orders |
| | Journal on a remote managed disk or database | Simplicity matters more than latency | A p99 target in the hundreds of microseconds |
| Hosting | Dedicated VMs in a proximity placement group | ApexWealth's case | You compete on speed with colocated firms |

> **How to choose:** start from the fairness rule, not the speed target. One sequencer, one journal, one thread per book. That design is already fast enough for almost any internal venue; reach for the Disruptor, pinned cores and dedicated hosts only when measurements show you need them.

### Regulatory and risk boundaries

- **Fair, published rules.** Price-time priority is a promise. Document the crossing engine's matching rules, priority rules and order types, and make the documentation match the code. Whether an internal crossing engine is an alternative trading system under Regulation ATS, with its own disclosure duties, is a legal question; check the current rules.
- **Best execution.** Every cross must be at least as good as the public market for both sides, under FINRA Rule 5310. Log the NBBO and its freshness with every trade.
- **Regulation NMS.** The Order Protection Rule (Rule 611) is still in force; the SEC has only proposed rescinding it. Tick sizes and access-fee caps from the 2024 amendments (Rules 612 and 610(c)) apply from the **first business day of November 2027**, after two postponements, and the round-lot definition is changing too. Keep tick size, round-lot size and fee caps as **date-effective configuration per instrument**, never constants.
- **Volatility controls.** LULD bands and pauses, and market-wide circuit breakers, apply to the stocks the engine crosses. The engine consumes them as sequenced inputs; [Chapter 9](#fin-risk-settlement) covers the mechanics.
- **Market access.** Pre-trade controls under SEC Rule 15c3-5 still apply to orders before they can trade, including inside an internal venue's flow; [Chapter 9](#fin-risk-settlement) designs them.
- **Records.** The journal is a record of every order and trade. Archived segments go to immutable Blob Storage with a locked retention policy.

## Data model and state machine

### The journal and its records

**In plain English:** the journal is the engine's diary, written before anything happens. Everything else, the book, the fills, the snapshots, can be rebuilt by reading the diary again.

```mermaid
erDiagram
  INSTRUMENT_CONFIG ||--o{ INPUT_COMMAND : "governs"
  JOURNAL_SEGMENT ||--|{ INPUT_COMMAND : "contains"
  INPUT_COMMAND ||--o{ OUTPUT_EVENT : "produces"
  SNAPSHOT }o--|| JOURNAL_SEGMENT : "taken after"
  REPLAY_RUN }o--|| JOURNAL_SEGMENT : "verifies"
  INSTRUMENT_CONFIG {
    int symbol_id PK
    varchar instrument_id
    bigint tick_size_micros
    bigint band_min_ticks
    bigint band_max_ticks
    int round_lot
    date effective_from PK
  }
  JOURNAL_SEGMENT {
    bigint first_seq PK
    bigint last_seq
    varchar blob_uri
    binary sha256
    datetime2 sealed_at
  }
  INPUT_COMMAND {
    bigint seq PK
    bigint ingress_ns
    tinyint command_type
    int symbol_id FK
    bigint order_id
    tinyint side
    bigint price_ticks
    bigint qty_units
    tinyint tif
  }
  OUTPUT_EVENT {
    bigint out_seq PK
    bigint input_seq FK
    tinyint event_type
    bigint taker_order_id
    bigint maker_order_id
    bigint price_ticks
    bigint qty_units
  }
  SNAPSHOT {
    bigint at_seq PK
    varchar blob_uri
    binary sha256
  }
  REPLAY_RUN {
    date trading_day PK
    binary production_hash
    binary replay_hash
    bit matched
  }
```

*Only INPUT_COMMAND is the truth. Output events, snapshots and the book in memory can all be rebuilt from it.*

Each input is a **fixed-layout 48-byte binary record**, the same idea as SBE from [Chapter 7](#fin-trading-anatomy): no parsing, just reading integers at known offsets.

| Offset | Bytes | Field |
|---|---|---|
| 0 | 8 | Sequence number |
| 8 | 8 | Ingress time, nanoseconds since the session started, stamped by the sequencer |
| 16 | 1 | Command type: 1 new limit, 2 new market, 3 cancel, 4 price event, 5 halt, 6 end of session |
| 17 | 1 | Side |
| 18 | 1 | Time in force |
| 19 | 1 | Reserved |
| 20 | 4 | Symbol ID |
| 24 | 8 | Order ID |
| 32 | 8 | Price in ticks |
| 40 | 8 | Quantity in units |

**Edge cases and exceptions:**

- **Changing the record layout.** A fixed 48-byte layout can't grow silently. Use the reserved byte as a format version, write new segments in the new layout, and keep a reader for every layout that's still inside retention.
- **A torn final record.** A crash mid-write can leave fewer than 48 bytes at the end of a segment. Recovery must stop at the last complete, sequence-checked record, which is what the replay loop's length check does.

### The in-memory structures

```mermaid
classDiagram
  class OrderBook {
    -Level[] bids
    -Level[] asks
    -OrderNode[] nodes
    -int[] freeList
    -Dictionary~long,int~ byId
    -int bestBid
    -int bestAsk
    +SubmitLimit(id, side, priceTicks, qty, tif, sink) SubmitOutcome
    +SubmitMarket(id, side, qty, sink) SubmitOutcome
    +Cancel(id) bool
  }
  class Level {
    +int Head
    +int Tail
    +long TotalQty
  }
  class OrderNode {
    +long OrderId
    +long Qty
    +int PriceIdx
    +int Prev
    +int Next
    +Side Side
  }
  class IFillSink {
    +OnFill(in Fill fill)
  }
  OrderBook "1" *-- "many" Level : price levels by tick
  OrderBook "1" *-- "many" OrderNode : preallocated pool
  Level ..> OrderNode : head and tail slots
  OrderBook ..> IFillSink : emits fills
```

*Three arrays and one dictionary, all allocated once. A level's queue is an intrusive doubly linked list threaded through the node pool by slot number.*

How each operation performs:

| Operation | How | Cost |
|---|---|---|
| Add an order at a price | Append to that level's tail | O(1) |
| Cancel by order ID | Dictionary lookup to the slot, unlink from its neighbours | O(1) |
| Find best bid or ask | Stored index | O(1) |
| Move best price after a level empties | Scan to the next non-empty level within the band | O(gap in ticks), usually tiny |
| Match against the head of a level | Read the head slot | O(1) per fill |

> **Boundary check:** arrays indexed by tick are fast because the band is narrow. NPKIND's $30 to $60 band at one cent is 3,001 levels per side. A sub-penny stock, or a band of several hundred dollars, multiplies that, and an empty level still costs memory. Beyond a few hundred thousand levels, switch to a sorted structure for that instrument.

> **Mini-challenge:** each `Level` struct holds two `int`s and a `long`. Roughly how much memory do NPKIND's level arrays take?

<details><summary>Answer</summary>

16 bytes per level × 3,001 levels × 2 sides is about 96 KB. That fits comfortably in a CPU's L2 cache on most servers, which is part of why the best-price scan after a level empties is so cheap.

</details>

### An order's life inside the engine

```mermaid
stateDiagram-v2
  [*] --> Sequenced: input journaled and replicated
  Sequenced --> Rejected: fails validation or outside the band
  Sequenced --> Killed: FOK and not enough liquidity
  Sequenced --> Dormant: stop order
  Dormant --> Sequenced: fresh price event crosses the trigger
  Dormant --> Cancelled: cancel
  Sequenced --> Matching: crosses the book
  Sequenced --> Resting: does not cross, DAY or GTC
  Matching --> Filled: nothing left
  Matching --> Resting: remainder, DAY or GTC
  Matching --> RemainderCancelled: remainder, IOC or market
  Resting --> Resting: partly filled as maker
  Resting --> Filled: fully filled as maker
  Resting --> Cancelled: cancel
  Resting --> Expired: end of session for DAY
  Filled --> [*]
  Cancelled --> [*]
  RemainderCancelled --> [*]
  Killed --> [*]
  Rejected --> [*]
  Expired --> [*]
```

**Edge cases and exceptions:**

- **A stop wakes up and is rejected.** A triggered stop goes back through `Sequenced`, so it can fail validation, for example if the symbol is halted at that moment. The customer must hear "triggered, then rejected", not silence.
- **Cancel races a fill.** A cancel sequenced after the fill that completes the order finds nothing to cancel. The OMS reports "too late to cancel", never a cancelled order that also filled.

*These are the engine's states. The OMS maps them onto the FIX order states of [Chapter 7](#fin-trading-anatomy): Resting after a fill is PartiallyFilled, Killed and RemainderCancelled are Canceled, and so on.*

## C# and Azure implementation

All code targets **.NET 10 (LTS)**. The order book is complete and self-contained; library APIs around it are shape only — check the current docs.

### 1. A compact limit order book

**In plain English:** this is the whole book in about 170 lines: arrays for price levels, a pool of order slots, and a dictionary to find any order by ID. Everything is allocated once, up front.

Prices are integer ticks (here one tick is $0.01, so $41.24 is 4124) inside a fixed band. Quantities are integer units. Levels are arrays indexed by tick; each level's queue is an intrusive linked list through a preallocated node pool; an order-ID map gives O(1) cancels. After construction, nothing allocates.

```csharp
namespace ApexWealth.Crossing;

public enum Side : byte { Buy = 1, Sell = 2 }
public enum Tif : byte { Day, Gtc, Ioc, Fok }

public enum SubmitOutcome : byte
{
    Rested, Filled, PartiallyFilledAndRested, PartiallyFilledAndCancelled, Cancelled, Rejected
}

public readonly record struct Fill(long MatchSeq, long TakerId, long MakerId, Side TakerSide, long PriceTicks, long Qty);

public interface IFillSink { void OnFill(in Fill fill); }

/// <summary>Single-threaded by design: exactly one thread may call into a given book.</summary>
public sealed class OrderBook
{
    private struct OrderNode
    {
        public long OrderId;
        public long Qty;          // remaining quantity
        public int PriceIdx;
        public int Prev, Next;    // slot numbers in _nodes, -1 for none
        public Side Side;
    }

    private struct Level { public int Head, Tail; public long TotalQty; }

    private readonly long _minTick;
    private readonly Level[] _bids, _asks;
    private readonly OrderNode[] _nodes;
    private readonly int[] _free;
    private int _freeTop;
    private readonly Dictionary<long, int> _byId;
    private int _bestBid = -1;    // highest bid index with orders, -1 if none
    private int _bestAsk;         // lowest ask index with orders, _asks.Length if none
    private long _matchSeq;

    public OrderBook(long minTick, long maxTick, int capacity)
    {
        _minTick = minTick;
        int levels = checked((int)(maxTick - minTick + 1));
        _bids = new Level[levels];
        _asks = new Level[levels];
        Array.Fill(_bids, new Level { Head = -1, Tail = -1 });
        Array.Fill(_asks, new Level { Head = -1, Tail = -1 });
        _bestAsk = levels;
        _nodes = new OrderNode[capacity];
        _free = new int[capacity];
        for (int i = 0; i < capacity; i++) _free[i] = capacity - 1 - i;
        _freeTop = capacity;
        _byId = new Dictionary<long, int>(capacity);
    }

    public long BestBidTicks => _bestBid >= 0 ? _bestBid + _minTick : 0;
    public long BestAskTicks => _bestAsk < _asks.Length ? _bestAsk + _minTick : 0;
    public long DepthAt(Side side, long priceTicks) => (side == Side.Buy ? _bids : _asks)[Idx(priceTicks)].TotalQty;
    public int RestingOrders => _byId.Count;

    public SubmitOutcome SubmitLimit(long orderId, Side side, long priceTicks, long qty, Tif tif, IFillSink sink)
    {
        if (qty <= 0 || priceTicks < _minTick || priceTicks >= _minTick + _bids.Length || _byId.ContainsKey(orderId))
            return SubmitOutcome.Rejected;

        int limit = Idx(priceTicks);
        if (tif == Tif.Fok && Available(side, limit, qty) < qty)
            return SubmitOutcome.Cancelled;                       // killed: nothing trades

        long remaining = Match(orderId, side, limit, qty, sink);
        if (remaining == 0) return SubmitOutcome.Filled;

        bool traded = remaining < qty;
        if (tif is Tif.Ioc or Tif.Fok || _freeTop == 0)            // a full pool never drops an order silently
            return traded ? SubmitOutcome.PartiallyFilledAndCancelled : SubmitOutcome.Cancelled;

        Rest(orderId, side, limit, remaining);
        return traded ? SubmitOutcome.PartiallyFilledAndRested : SubmitOutcome.Rested;
    }

    /// <summary>A market order is an IOC limit at the edge of the band. The band itself is the
    /// price collar, set from the fresh NBBO outside the book (Chapter 9).</summary>
    public SubmitOutcome SubmitMarket(long orderId, Side side, long qty, IFillSink sink) =>
        SubmitLimit(orderId, side, side == Side.Buy ? _minTick + _asks.Length - 1 : _minTick, qty, Tif.Ioc, sink);

    public bool Cancel(long orderId)
    {
        if (!_byId.Remove(orderId, out int slot)) return false;
        Unlink(slot);
        _free[_freeTop++] = slot;
        return true;
    }

    private long Match(long takerId, Side side, int limit, long qty, IFillSink sink)
    {
        long remaining = qty;
        if (side == Side.Buy)
            while (remaining > 0 && _bestAsk <= limit)
                remaining = MatchLevel(takerId, side, _asks, _bestAsk, remaining, sink);
        else
            while (remaining > 0 && _bestBid >= 0 && _bestBid >= limit)
                remaining = MatchLevel(takerId, side, _bids, _bestBid, remaining, sink);
        return remaining;
    }

    private long MatchLevel(long takerId, Side takerSide, Level[] levels, int idx, long remaining, IFillSink sink)
    {
        while (remaining > 0 && levels[idx].Head != -1)
        {
            int slot = levels[idx].Head;                          // time priority: always the head
            long qty = Math.Min(remaining, _nodes[slot].Qty);
            _nodes[slot].Qty -= qty;
            levels[idx].TotalQty -= qty;
            remaining -= qty;
            sink.OnFill(new Fill(++_matchSeq, takerId, _nodes[slot].OrderId, takerSide, idx + _minTick, qty));

            if (_nodes[slot].Qty == 0)
            {
                _byId.Remove(_nodes[slot].OrderId);
                Unlink(slot);                                     // may move the best price
                _free[_freeTop++] = slot;
            }
        }
        return remaining;
    }

    private void Rest(long orderId, Side side, int idx, long qty)
    {
        int slot = _free[--_freeTop];
        ref Level level = ref (side == Side.Buy ? _bids : _asks)[idx];
        _nodes[slot] = new OrderNode { OrderId = orderId, Qty = qty, PriceIdx = idx, Side = side, Prev = level.Tail, Next = -1 };
        if (level.Tail != -1) _nodes[level.Tail].Next = slot; else level.Head = slot;
        level.Tail = slot;
        level.TotalQty += qty;
        _byId.Add(orderId, slot);
        if (side == Side.Buy) { if (idx > _bestBid) _bestBid = idx; }
        else if (idx < _bestAsk) _bestAsk = idx;
    }

    private void Unlink(int slot)
    {
        ref OrderNode node = ref _nodes[slot];
        ref Level level = ref (node.Side == Side.Buy ? _bids : _asks)[node.PriceIdx];
        level.TotalQty -= node.Qty;                               // zero after a full fill; the remainder on cancel
        if (node.Prev != -1) _nodes[node.Prev].Next = node.Next; else level.Head = node.Next;
        if (node.Next != -1) _nodes[node.Next].Prev = node.Prev; else level.Tail = node.Prev;
        if (level.Head != -1) return;

        if (node.Side == Side.Buy && node.PriceIdx == _bestBid)
            while (_bestBid >= 0 && _bids[_bestBid].Head == -1) _bestBid--;
        else if (node.Side == Side.Sell && node.PriceIdx == _bestAsk)
            while (_bestAsk < _asks.Length && _asks[_bestAsk].Head == -1) _bestAsk++;
    }

    private long Available(Side takerSide, int limit, long needed)
    {
        long sum = 0;
        if (takerSide == Side.Buy)
            for (int i = _bestAsk; i <= limit && i < _asks.Length && sum < needed; i++) sum += _asks[i].TotalQty;
        else
            for (int i = _bestBid; i >= limit && i >= 0 && sum < needed; i--) sum += _bids[i].TotalQty;
        return sum;
    }

    private int Idx(long priceTicks) => (int)(priceTicks - _minTick);
}
```

> **Mini-challenge:** `SubmitLimit` checks `_freeTop == 0` (pool full) only **after** matching. Why not reject up front when the pool is full?

<details><summary>Answer</summary>

Because a crossing order may fill completely and never need a slot. Rejecting it up front would refuse a trade that frees slots (every maker it fills returns one). Only the remainder needs a slot, and if none is free it's cancelled with an explicit outcome, never silently dropped.

</details>

**Edge cases and exceptions:**

- **Duplicate order IDs** are rejected, not overwritten: a resent order with the same ID must never create a second resting order.
- **A price outside the band** is rejected before anything else runs, so a fat-fingered $4,125.00 can't index past the array.

What it deliberately leaves out, and where it goes in production: self-trade prevention (a check on the owner before each fill), cancel-replace with the priority rule above, stop orders (a dormant list per trigger price, woken by price events), DAY expiry (an end-of-session input), and the NBBO band (passed in as the limit for market orders and checked for limit orders).

### 2. Unit tests: the walkthrough as code

Each test builds the NPKIND book from this chapter, then checks one promise.

```csharp
public sealed class CollectingSink : IFillSink
{
    public List<Fill> Fills { get; } = new();
    public void OnFill(in Fill fill) => Fills.Add(fill);
}

public sealed class OrderBookTests
{
    private static (OrderBook Book, CollectingSink Sink) NpkindBook()
    {
        var book = new OrderBook(minTick: 3_000, maxTick: 6_000, capacity: 1_024);   // $30.00 to $60.00
        var setup = new CollectingSink();
        book.SubmitLimit(101, Side.Sell, 4124, 300, Tif.Day, setup);    // a1
        book.SubmitLimit(102, Side.Sell, 4125, 200, Tif.Day, setup);    // a2
        book.SubmitLimit(103, Side.Sell, 4125, 300, Tif.Day, setup);    // a3
        book.SubmitLimit(104, Side.Sell, 4127, 1_000, Tif.Day, setup);  // a4
        book.SubmitLimit(105, Side.Sell, 4130, 2_000, Tif.Day, setup);  // a5
        book.SubmitLimit(201, Side.Buy, 4120, 200, Tif.Day, setup);     // b1
        book.SubmitLimit(202, Side.Buy, 4120, 200, Tif.Day, setup);     // b2
        book.SubmitLimit(203, Side.Buy, 4119, 700, Tif.Day, setup);     // b3
        book.SubmitLimit(204, Side.Buy, 4115, 1_500, Tif.Day, setup);   // b4
        Assert.Empty(setup.Fills);
        return (book, new CollectingSink());
    }

    [Fact]
    public void Price_then_time_priority()
    {
        var (book, sink) = NpkindBook();
        var outcome = book.SubmitLimit(301, Side.Buy, 4125, 600, Tif.Day, sink);   // event 2 of the walkthrough

        Assert.Equal(SubmitOutcome.Filled, outcome);
        Assert.Equal(new[] { (101L, 4124L, 300L), (102L, 4125L, 200L), (103L, 4125L, 100L) },
                     sink.Fills.Select(f => (f.MakerId, f.PriceTicks, f.Qty)));
        Assert.Equal(200, book.DepthAt(Side.Sell, 4125));                          // a3 keeps 200, still first
    }

    [Fact]
    public void Market_buy_walks_the_book_to_the_worked_average()
    {
        var (book, sink) = NpkindBook();
        book.SubmitMarket(302, Side.Buy, 1_200, sink);

        long qty = sink.Fills.Sum(f => f.Qty);
        long valueInTicks = sink.Fills.Sum(f => f.Qty * f.PriceTicks);
        Assert.Equal(1_200, qty);
        Assert.Equal(4_950_500, valueInTicks);                                       // $49,505.00
        Assert.Equal(41.2542m, decimal.Round(valueInTicks / 100m / qty, 4));
        Assert.Equal(4127, book.BestAskTicks);
        Assert.Equal(600, book.DepthAt(Side.Sell, 4127));
    }

    [Fact]
    public void Limit_remainder_rests_as_the_new_best_bid()
    {
        var (book, sink) = NpkindBook();
        Assert.Equal(SubmitOutcome.PartiallyFilledAndRested, book.SubmitLimit(303, Side.Buy, 4125, 1_000, Tif.Day, sink));
        Assert.Equal(800, sink.Fills.Sum(f => f.Qty));
        Assert.Equal(4125, book.BestBidTicks);
        Assert.Equal(4127, book.BestAskTicks);
    }

    [Fact]
    public void Ioc_cancels_the_remainder()
    {
        var (book, sink) = NpkindBook();
        Assert.Equal(SubmitOutcome.PartiallyFilledAndCancelled, book.SubmitLimit(304, Side.Buy, 4125, 1_000, Tif.Ioc, sink));
        Assert.Equal(800, sink.Fills.Sum(f => f.Qty));
        Assert.Equal(4120, book.BestBidTicks);                                       // nothing rested
    }

    [Fact]
    public void Fok_kills_without_touching_the_book()
    {
        var (book, sink) = NpkindBook();
        Assert.Equal(SubmitOutcome.Cancelled, book.SubmitLimit(305, Side.Buy, 4125, 1_000, Tif.Fok, sink));
        Assert.Empty(sink.Fills);
        Assert.Equal(300, book.DepthAt(Side.Sell, 4124));
    }

    [Fact]
    public void Cancel_is_constant_time_and_moves_the_queue_up()
    {
        var (book, sink) = NpkindBook();
        Assert.True(book.Cancel(102));                                               // a2 leaves
        book.SubmitLimit(306, Side.Buy, 4125, 400, Tif.Day, sink);
        Assert.Equal(103, sink.Fills[1].MakerId);                                    // a3 is now first at 41.25
        Assert.False(book.Cancel(102));                                              // already gone
    }

    [Fact]
    public void Same_inputs_give_identical_fills()
    {
        var (b1, s1) = NpkindBook();
        var (b2, s2) = NpkindBook();
        foreach (var (book, sink) in new[] { (b1, s1), (b2, s2) })
        {
            book.SubmitLimit(401, Side.Sell, 4125, 200, Tif.Day, sink);
            book.SubmitLimit(402, Side.Buy, 4125, 600, Tif.Day, sink);
            book.Cancel(103);
            book.SubmitMarket(403, Side.Sell, 500, sink);
            book.SubmitLimit(404, Side.Buy, 4121, 300, Tif.Day, sink);
        }
        Assert.Equal(s1.Fills, s2.Fills);
        Assert.Equal(4121, b1.BestBidTicks);
    }

    [Fact]
    public void Steady_state_allocates_nothing()
    {
        var (book, _) = NpkindBook();
        var counting = new CountingSink();
        for (int i = 0; i < 10_000; i++) Cycle(book, counting, i);                  // warm up JIT and dictionary

        long before = GC.GetAllocatedBytesForCurrentThread();
        for (int i = 10_000; i < 20_000; i++) Cycle(book, counting, i);
        Assert.Equal(0L, GC.GetAllocatedBytesForCurrentThread() - before);

        static void Cycle(OrderBook b, IFillSink s, int i)
        {
            b.SubmitLimit(1_000_000 + i, Side.Buy, 4118, 10, Tif.Day, s);
            b.Cancel(1_000_000 + i);
        }
    }

    private sealed class CountingSink : IFillSink
    {
        public long Count;
        public void OnFill(in Fill fill) => Count++;
    }
}
```

> **Boundary check:** these tests prove the promises on hand-picked scenarios. They can't prove there's no inversion on some sequence nobody thought of. The overnight replay with the priority checker, and randomised tests that compare the book against a slow, obviously correct reference model, cover the rest.

The tests use LINQ and lists freely; only the book itself must be allocation-free. The determinism test is the small version of the overnight replay below.

### 3. Sequencer, journal and matcher with Disruptor-net

The ring's slot type is a mutable struct reused forever. Gateways claim slots (that's sequencing), the journaler and replicator read in parallel, and the matcher runs behind both. Disruptor-net 6.0.1 API names here are **shape only** — check the project's README for the current value-type disruptor and handler interfaces.

```csharp
using System.Buffers.Binary;
using Disruptor;
using Disruptor.Dsl;

public struct OrderCommand
{
    public long Seq;
    public long IngressNs;
    public byte Type;        // 1 limit, 2 market, 3 cancel, 4 price event, 5 halt, 6 end of session
    public Side Side;
    public Tif Tif;
    public int SymbolId;
    public long OrderId;
    public long PriceTicks;
    public long Qty;

    public readonly void WriteTo(Span<byte> rec, long seq)   // the 48-byte layout from the data model
    {
        BinaryPrimitives.WriteInt64LittleEndian(rec[0..], seq);
        BinaryPrimitives.WriteInt64LittleEndian(rec[8..], IngressNs);
        rec[16] = Type; rec[17] = (byte)Side; rec[18] = (byte)Tif; rec[19] = 0;
        BinaryPrimitives.WriteInt32LittleEndian(rec[20..], SymbolId);
        BinaryPrimitives.WriteInt64LittleEndian(rec[24..], OrderId);
        BinaryPrimitives.WriteInt64LittleEndian(rec[32..], PriceTicks);
        BinaryPrimitives.WriteInt64LittleEndian(rec[40..], Qty);
    }
}

public sealed class JournalHandler(string path) : IValueEventHandler<OrderCommand>
{
    private readonly FileStream _file = new(path, FileMode.Append, FileAccess.Write, FileShare.Read, 1 << 20);
    private readonly byte[] _rec = new byte[48];

    public void OnEvent(ref OrderCommand cmd, long sequence, bool endOfBatch)
    {
        cmd.WriteTo(_rec, sequence);                       // the ring sequence IS the arrival order
        _file.Write(_rec);
        if (endOfBatch) _file.Flush(flushToDisk: true);    // one durable write per batch, not per order
    }
}

public sealed class MatchingHandler(OrderBook[] books, IFillSink outputs) : IValueEventHandler<OrderCommand>
{
    public void OnEvent(ref OrderCommand cmd, long sequence, bool endOfBatch)
    {
        var book = books[cmd.SymbolId];
        _ = cmd.Type switch
        {
            1 => book.SubmitLimit(cmd.OrderId, cmd.Side, cmd.PriceTicks, cmd.Qty, cmd.Tif, outputs),
            2 => book.SubmitMarket(cmd.OrderId, cmd.Side, cmd.Qty, outputs),
            3 => book.Cancel(cmd.OrderId) ? SubmitOutcome.Cancelled : SubmitOutcome.Rejected,
            _ => SubmitOutcome.Rejected                    // price events, halts and session ends: omitted here
        };
    }
}

// Wiring, once at start-up.
var disruptor = new ValueDisruptor<OrderCommand>(() => default, ringBufferSize: 1 << 16);
disruptor.HandleEventsWith(new JournalHandler("/nvme/journal/npkind-shard-0.bin"), new ReplicationHandler(standby))
         .Then(new MatchingHandler(books, outputRing));
disruptor.Start();

// Gateway thread: claim, fill, publish. The claim order is the official arrival order.
using (var scope = disruptor.PublishEvent())
{
    ref var cmd = ref scope.Event();
    cmd.IngressNs = sessionClock.ElapsedNanoseconds;
    cmd.Type = 1; cmd.Side = Side.Sell; cmd.Tif = Tif.Day;
    cmd.SymbolId = npkindSymbolId; cmd.OrderId = 7_001; cmd.PriceTicks = 4125; cmd.Qty = 40;
}
```

Two details matter more than they look. The sequence number is assigned by the ring, so two gateways can never disagree about who was first. And the ingress timestamp is read **by the sequencing step**, stored in the record, and never read again from a clock; the matcher only ever sees the stored value.

Acknowledgements and fills go into an output ring. A publisher thread turns them into FIX execution reports for the OMS and, off the hot path, sends trade events to Event Hubs for market data and post-trade, as in [Chapter 7](#fin-trading-anatomy).

### 4. Replay: proving the day was fair

Every night a job replays the day's journal into fresh books and compares a hash of the outputs with the hash production recorded.

**In plain English:** run yesterday again from the diary, and check that you get exactly the same trades. If you don't, something in the engine isn't following the rules you think it is.

```csharp
public sealed class HashingSink : IFillSink
{
    private ulong _hash = 14695981039346656037UL;                       // FNV-1a offset basis
    public ulong Hash => _hash;

    public void OnFill(in Fill f)
    {
        Mix(f.MatchSeq); Mix(f.TakerId); Mix(f.MakerId); Mix((long)f.TakerSide); Mix(f.PriceTicks); Mix(f.Qty);
    }

    private void Mix(long v)
    {
        for (int i = 0; i < 8; i++) { _hash ^= (byte)(v >> (8 * i)); _hash *= 1099511628211UL; }
    }
}

public static ulong ReplayDay(string journalPath, Func<OrderBook[]> freshBooks)
{
    var books = freshBooks();
    var sink = new HashingSink();
    var handler = new MatchingHandler(books, sink);
    Span<byte> rec = stackalloc byte[48];
    using var file = File.OpenRead(journalPath);
    long expected = 0;
    while (file.ReadAtLeast(rec, 48, throwOnEndOfStream: false) == 48)
    {
        var cmd = OrderCommandReader.Read(rec);
        if (cmd.Seq != expected++) throw new InvalidDataException($"Journal gap at {expected - 1}");
        handler.OnEvent(ref cmd, cmd.Seq, endOfBatch: false);
    }
    return sink.Hash;
}
```

If the replay hash differs from production's, something non-deterministic crept in: a clock read, a dictionary iteration, an uninitialised field. That's a severity-1, because it means the engine's behaviour can't be explained. CrossEngine v2's CI also runs a **priority checker** over every replay: for each fill, no resting order at the same price with a lower sequence number may have been skipped.

> **Mini-challenge:** the replay throws "Journal gap at 1,204,331". Production ran fine all day. What happened, and is the day provable?

<details><summary>Answer</summary>

A record is missing from the archived journal: a lost segment, a bad copy or a torn write. Production's own book was built from inputs it saw, so trading may have been fine, but the day can't be **proven** from this file. Fetch the standby's copy of the journal, which received every input before matching, and replay that. If both are damaged, it's an incident for Sudha as well as engineering.

</details>

### 5. Avoiding garbage-collection pauses in .NET

The .NET garbage collector is excellent for business software and a hazard for a matching engine. When the heap fills with short-lived objects, a collection pauses threads; the more you allocate per order, the more often that happens. CrossEngine v1 allocated about 2 KB per order: a `class` per order, a `List` per price level, LINQ in the matching loop, string formatting for logs, boxed values in a dictionary.

**The everyday analogy:** a busy restaurant where the kitchen stops all service whenever the sink is full, so the washer-up can clear it. Serve on fewer plates, or reuse them, and the kitchen never stops.

The rule for the hot path is simple to state: **allocate nothing per order in the steady state.** The techniques:

| Technique | What it replaces | Example in the order book above |
|---|---|---|
| Preallocated arrays of structs | A `class` per order | `OrderNode[]` pool with a free list |
| Integer indices as links | Object references in linked lists | `Prev` and `Next` are `int` slot numbers |
| Dictionaries sized up front | Growing collections | `Dictionary<long, int>` created with full capacity |
| `Span<T>` and `BinaryPrimitives` | String or JSON parsing | Fixed-layout binary input records |
| `in` parameters and `readonly record struct` | Copying or boxing results | `IFillSink.OnFill(in Fill)` |
| No LINQ, lambdas or `async` on the hot path | Hidden allocations | Plain `for` and `while` loops |
| Logging off the hot path | String formatting per order | Outputs go to a ring; a separate thread logs |

Then measure, don't hope:

- Assert in a test that the allocation counter for the matching thread doesn't move across 10,000 orders (the last test in section 2).
- Watch GC counts and pause times in production with `dotnet-counters` or your metrics pipeline.
- Consider `GCSettings.LatencyMode = GCLatencyMode.SustainedLowLatency` and server GC for the engine process. Both are trade-offs (more memory, different pause behaviour); measure them on your own workload and check the current .NET GC documentation for .NET 10.

> **Watch out!** "Zero allocations" is a property of the steady state, not of start-up. Pools, arrays and dictionaries are allocated once when the engine starts and after each snapshot restore. Warm the engine up with a replay before you let it trade, so the JIT and the pools are ready.

Process-level settings for the engine host (shape only — check the current .NET 10 runtime configuration docs):

```xml
<PropertyGroup>
  <ServerGarbageCollector>true</ServerGarbageCollector>
  <ConcurrentGarbageCollection>true</ConcurrentGarbageCollection>
  <TieredPGO>true</TieredPGO>
  <InvariantGlobalization>true</InvariantGlobalization>
</PropertyGroup>
```

```csharp
GCSettings.LatencyMode = GCLatencyMode.SustainedLowLatency;   // measure before and after

var matcherThread = new Thread(RunMatcherLoop) { IsBackground = false, Priority = ThreadPriority.Highest, Name = "match-npkind" };
matcherThread.Start();   // core pinning and isolation are OS settings; check your platform's options
```

And the cache-line padding that keeps two threads' sequence counters from fighting:

```csharp
[StructLayout(LayoutKind.Explicit, Size = 128)]
public struct PaddedSequence
{
    [FieldOffset(64)] public long Value;   // 64 bytes either side: no other hot field shares its line
}
```

Disruptor-net already pads its own sequences; you need this for counters you add yourself.

### 6. Latency budgets

A latency budget gives each stage a share of the target, the way a household budget gives each bill a share of the salary. ApexWealth's target for CrossEngine v2 is **p99 under 500 µs from gateway receipt to acknowledgement**, inside one Azure proximity placement group. The numbers are **illustrative**, from ApexWealth's own benchmarks; yours will differ.

| Stage | v1 p99 | v2 budget at p99 | What changed |
|---|---|---|---|
| Gateway parse and validate | 900 µs | 20 µs | Binary records and `Span` instead of JSON |
| Pre-trade limits | 2,500 µs | 15 µs | Limits held in memory, updated by sequenced events, no cache round trip |
| Sequencing | implicit in locks | 1 µs | One atomic claim on the ring |
| Journal, batched | none | 40 µs | Append to local NVMe, flush per batch |
| Replicate to standby | none | 100 µs | One network round trip within the placement group |
| Match | 12,000 µs of lock waits | 5 µs | One thread, no locks |
| Publish acknowledgement | 1,500 µs | 20 µs | Preformatted binary, sent from a ring |
| **Total** | **about 40,000 µs** | **about 200 µs, target under 500 µs** | |

Two lessons hide in that table. First, the matching itself was never the problem: 5 µs out of 200. Second, the biggest new cost, replication, is a deliberate choice: it's what makes a crash survivable without losing an acknowledged order.

> **Boundary check:** p99s don't add. The slowest 1% of journal writes and the slowest 1% of replications rarely hit the same order, so the sum of stage p99s overstates the end-to-end p99, and the v1 column's stages don't sum to its 40 ms total for the same reason, plus the garbage-collection pauses that belong to no stage. Budget per stage, but alert on the **measured end-to-end** p99 and p99.9.

> **Mini-challenge:** a new fraud check adds 60 µs at p99 to pre-trade limits. Does CrossEngine v2 still meet its target?

<details><summary>Answer</summary>

On the budget, yes: about 260 µs against a 500 µs target. But measure it end to end before saying so, and watch the p99.9, where a check that occasionally calls out to another service can add milliseconds. If it needs data from elsewhere, deliver that data as sequenced events, as the limits already are.

</details>

### 7. Where Azure fits, honestly

Professional trading firms that compete on speed put their servers **inside the exchange's data centre** (colocation), use specialised network cards and sometimes microwave links between exchanges, and measure in nanoseconds. That world is not available in any public cloud region, and Microsoft publishes no reference architecture for trading platforms. Don't pretend otherwise in an interview or a design review.

ApexWealth doesn't need that world. Its crossing engine matches **ApexWealth's own customers** against each other at prices pegged to the public NBBO. It isn't racing anyone to a queue at an exchange. What it needs is **consistency**: a flat p99, fairness, and recovery without losing acknowledged orders.

What it uses, all hedged because sizes, features and guidance change (check the current docs):

- **Dedicated VMs, not shared or autoscaled compute.** VM sizes with local NVMe for the journal and accelerated networking. If single-tenant hardware is required, Azure Dedicated Host.
- **A proximity placement group** for the gateways, the engine primary and the hot standby, so their network round trips stay short. The trade-off: a proximity placement group keeps VMs physically close, which typically means within one datacentre, so it gives up some of the resilience of spreading across availability zones.
- **A warm DR copy in another zone or region**, rebuilt from journal segments shipped every second to immutable Blob Storage. It takes longer to take over and may lose the last second, which is why the hot standby exists. BCDR trade-offs in general are in [RPO and RTO: two numbers that design everything](#az-bcdr/h-rpo-and-rto-two-numbers-that-design-everything).
- **Pinned threads.** The matcher thread is pinned to a core the operating system doesn't schedule anything else on (shape only; check your OS and runtime options).
- **Everything else stays cloud-native.** The OMS, EMS, market data distribution and post-trade run on AKS, Service Bus and Event Hubs as in [Chapter 7](#fin-trading-anatomy). Only the engine is special.

```mermaid
quadrantChart
  title Hosting options for the crossing engine
  x-axis Low operational burden --> High operational burden
  y-axis Variable latency --> Consistent latency
  quadrant-1 Specialist, only if racing
  quadrant-2 Sweet spot for ApexWealth
  quadrant-3 Fine for the OMS, not the engine
  quadrant-4 Effort without payoff
  Azure Container Apps: [0.15, 0.2]
  AKS shared node pool: [0.35, 0.3]
  AKS dedicated pool with pinned CPUs: [0.6, 0.6]
  Dedicated VMs in a placement group: [0.55, 0.8]
  Azure Dedicated Host plus placement group: [0.7, 0.85]
  Exchange colocation outside Azure: [0.95, 0.97]
```

*ApexWealth picks dedicated VMs in a proximity placement group: most of the consistency for a fraction of the effort of colocation.*

```mermaid
flowchart LR
  OMS["OMS and SOR<br/>Azure Kubernetes Service"] -->|"FIX over private link"| GW["Engine gateways<br/>dedicated VMs"]
  subgraph ppg["Proximity placement group, one zone"]
    GW --> PRI["Engine primary<br/>sequencer, journal, matcher"]
    PRI --> STBY["Hot standby<br/>replays in lockstep"]
  end
  PRI -->|"journal segments every second"| BLOB["Storage Account<br/>immutable, locked retention"]
  BLOB --> DR["Warm DR engine<br/>other zone, rebuilt from journal"]
  PRI -->|"trades, off the hot path"| EH["Event Hubs"]
  EH --> MON["Azure Monitor<br/>latency and replay results"]
  KV["Key Vault"] --> GW
```

*Only the three boxes in the placement group are special. Everything they talk to is ordinary Azure.*

> **Boundary check:** a proximity placement group asks Azure to place VMs close together; it doesn't guarantee capacity. A resize or redeploy can fail if the datacentre has no room for that size, so create the whole group together and keep spare capacity reserved. Check the current docs for allocation behaviour.

Failover is deliberately simple. The hot standby has processed every journaled input, so it can take over at the next sequence number; a lease with an epoch number (see [Leader election with a Blob lease, plus an epoch for fencing](#sd-coordination/h-leader-election-with-a-blob-lease-plus-an-epoch-for-fencing)) makes sure the old primary can't keep accepting orders. The warm DR copy in another zone takes minutes and may lose up to a second of inputs, which the OMS resolves by re-querying the state of every order that was in flight.

### Production checklist

- [ ] Each book has exactly one sequencer and one matcher thread; no locks on the matching path.
- [ ] Inputs are journaled and replicated before matching; acknowledgements are sent only after.
- [ ] The matcher reads no clock, no random numbers and no external services; prices are integer ticks.
- [ ] Tick size, round lot, price band and fee caps are date-effective configuration per instrument, ready for the November 2027 Regulation NMS changes.
- [ ] Every cross is at or inside the NBBO, and the NBBO's freshness is recorded with the trade.
- [ ] Stop orders trigger only on fresh, sequenced, consolidated prices.
- [ ] The overnight replay matches production's output hash, and the priority checker finds no inversions.
- [ ] A test proves zero steady-state allocations on the matching path; GC pauses are monitored in production.
- [ ] p50, p99 and p99.9 latency are measured per stage against the budget, with alerts on the p99.
- [ ] Hot standby failover is fenced by an epoch and rehearsed monthly; DR rebuild from journal is rehearsed quarterly.
- [ ] Journal segments are archived to immutable storage with a locked retention policy.
- [ ] The published matching rules match the code, and compliance has signed off both.

## War stories

> **War story:** *The stops that sold the bottom.* In the US Flash Crash of 6 May 2010, a large automated sell programme in E-mini futures, executed at a fixed share of volume with no regard to price or time, met evaporating liquidity. Prices in many stocks collapsed and recovered within minutes, and CME's Stop Logic functionality paused E-mini trading for 5 seconds at 2:45:28 p.m. Many prices existed only for moments, and any stop order triggered in that window became a market order into whatever liquidity was left. **Lesson:** a stop order is an instruction to sell into whatever liquidity exists at the worst moment. Trigger on fresh consolidated prices, publish the rule, and consider whether retail stops should become stop-limits by default. (Source: joint CFTC-SEC staff report, 30 September 2010.)

> **War story:** *The replay that disagreed.* A team proud of its new single-threaded engine ran the first overnight replay and got a different hash. After two days they found it: self-trade prevention looked up "other orders from this owner" by iterating a hash set, and picked the first one it found to cancel. The iteration order depended on insertion history and capacity, which differed between the long-running production process and the fresh replay process. **Lesson:** determinism is lost in the most innocent places. Replay every day from day one, and treat a mismatch as an incident, not a curiosity.

> **War story:** *The logger on the hot path.* An engine's p99 doubled after a release that only "added some debug logging". Each log call formatted a string with the order's fields, even when the debug level was off, because the arguments were evaluated before the level check. Ten allocations per order became a garbage-collection pause every few seconds. **Lesson:** the hot path writes binary records to a ring; a separate thread formats and logs them.

## Interview corner

**Q1. Why is a single-threaded matching engine faster and fairer than a multi-threaded one?**

Fairer because one thread processing a sequenced input stream makes arrival order explicit: the sequence number decides who was first, not whichever thread won a lock. Faster because matching is microseconds of work; the cost in multi-threaded designs is lock contention, cache-line ping-pong and context switches. You scale by sharding books across threads, never by sharing one. More in [Tier 3 of the interview bank](#fin-interview-tier3).

**Q2. Walk me through a limit buy that partly crosses the book.**

It takes the best ask first and walks up price levels while the price is at or below its limit, filling each level's queue in arrival order, each fill at the resting order's price. Whatever's left rests at its limit price at the back of that level's queue, if its time in force allows; IOC cancels it and FOK would have refused the whole order up front. On NPKIND's book, 1,000 at $41.25 fills 800 for $32,997.00 and rests 200 as the new best bid.

**Q3. How do you make a matching engine recoverable and provably correct?**

Sequence every input, journal and replicate it before matching, and keep the matcher deterministic: no clocks, randomness, floating point or I/O inside. Then the book can be rebuilt by replaying the journal, a hot standby can run in lockstep, and a nightly replay can prove the day's trades by comparing output hashes. A priority checker over the replay proves no order was skipped.

**Q4. Where does a cloud like Azure fit for low-latency trading?**

Honestly: it doesn't host the speed race. Firms competing on latency colocate in exchange data centres. A venue that doesn't race, like an internal crossing engine pegged to the NBBO, needs consistent rather than minimal latency, so dedicated VMs with local NVMe and accelerated networking in a proximity placement group, a hot standby beside it and a warm DR copy rebuilt from an archived journal are a sensible design. Everything around the engine stays cloud-native. [Tier 2 of the interview bank](#fin-interview-tier2) covers the OMS side.

## Check your understanding

**1. The best ask is two sells resting at $41.25. A buy of 300 at $41.27 arrives. At what price does it trade, and with whom?**

<details><summary>Answer</summary>

At $41.25, the resting price, with the earlier of the two sells first.

</details>

**2. What happens to a FOK buy of 1,000 at $41.25 on the original book?**

<details><summary>Answer</summary>

Only 800 are available at $41.25 or better, so it's killed and the book is untouched.

</details>

**3. Why can't per-level locks give price-time priority?**

<details><summary>Answer</summary>

Queue order becomes the order in which threads win locks, not arrival order. Only a single sequencer decides arrival.

</details>

**4. The replay hash differs from production. What are the usual suspects?**

<details><summary>Answer</summary>

A clock read, hash-map iteration, uninitialised state, an unsequenced configuration change, or a different engine version.

</details>

**5. Dedicated VMs in a placement group, or exchange colocation, for ApexWealth's crossing engine?**

<details><summary>Answer</summary>

Dedicated VMs. The engine needs consistent latency, not a race; colocation buys speed it doesn't need.

</details>

## Key takeaways

1. **Price, then time, and the resting order sets the price.** Everything else is bookkeeping.
2. **Order types answer "what price?", time in force answers "how long?".** Work through market, limit, stop, IOC and FOK on a real book before you code them.
3. **Spread and depth cost more than fees.** Measure slippage against arrival mid.
4. **One sequencer, one journal, one thread per book.** That's what makes an engine fair, recoverable and replayable.
5. **Latency is contention and garbage.** Preallocate, use structs and indices, keep logging and I/O off the hot path, and prove zero allocations in a test.
6. **Be honest about the cloud.** Dedicated VMs in a proximity placement group buy consistency, not colocation.

## Sources

- Martin Thompson, Dave Farley, Michael Barker, Patricia Gee and Andrew Stewart, *Disruptor: High performance alternative to bounded queues for exchanging data between concurrent threads* (LMAX, 2011), and the [LMAX Disruptor project](https://lmax-exchange.github.io/disruptor/)
- Martin Fowler, [The LMAX Architecture](https://martinfowler.com/articles/lmax.html)
- Disruptor-net: [GitHub repository](https://github.com/disruptor-net/Disruptor-net) and [NuGet package](https://www.nuget.org/packages/Disruptor)
- SEC: [Regulation NMS tick size and access fee amendments, fact sheet](https://sec.gov/files/34-101070-fact-sheet.pdf) and [compliance date extension, 2026](https://public-inspection.federalregister.gov/2026-11997.pdf)
- SEC: [Rule 611 rescission proposal, File S7-2026-20](https://www.sec.gov/rules-regulations/2026/06/s7-2026-20)
- FINRA: [Rule 5310, Best Execution and Interpositioning](https://www.finra.org/rules-guidance/rulebooks/finra-rules/5310)
- LULD plan: [luldplan.com](https://www.luldplan.com/)
- CFTC and SEC staff: [Findings regarding the market events of May 6, 2010](https://www.sec.gov/news/studies/2010/marketevents-report.pdf)
- FIX Trading Community: [FIX Latest Orchestra repository](https://fixtrading.org/packages/fix-latest-orchestra-repository/), for OrdType and TimeInForce values
- Microsoft Learn: [Fundamentals of garbage collection](https://learn.microsoft.com/dotnet/standard/garbage-collection/fundamentals) and [GC latency modes](https://learn.microsoft.com/dotnet/standard/garbage-collection/latency)
- Microsoft Learn: [Proximity placement groups](https://learn.microsoft.com/azure/virtual-machines/co-location), [Accelerated networking](https://learn.microsoft.com/azure/virtual-network/accelerated-networking-overview) and [Azure Dedicated Host](https://learn.microsoft.com/azure/virtual-machines/dedicated-hosts)
- Microsoft Learn: [immutable Blob Storage](https://learn.microsoft.com/en-us/azure/storage/blobs/immutable-storage-overview)
- Larry Harris, *Trading and Exchanges: Market Microstructure for Practitioners* (Oxford University Press), for order types, priority rules, spreads and market impact
