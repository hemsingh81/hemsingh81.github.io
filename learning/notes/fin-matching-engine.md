---
title: Chapter 8 · Order types, limit order books and matching engine internals
track: Finance Domain
date: 2026-12-02
summary: What market, limit, stop, stop-limit, IOC, FOK, GTC and DAY orders really do on an order book, how to calculate spread, slippage and maker-taker fees, how a limit order book applies price-time priority step by step, why a matching engine must use one thread with a sequencer and a journal to be fair and replayable, how the LMAX Disruptor and .NET 10 code with no allocations keep response times steady, where Azure really fits, and a small, tested C# order book.
---

Two customers want to sell 40 shares at the same price. One of them was first, by 22 millionths of a second, and he counted them. The other one got the trade.

After this page, you can say who must be served first, and build an order book that can prove it.

## Learning objectives

After reading this page, you'll be able to:

- Explain price-time priority and who sets the trade price
- Compare order types and time-in-force choices
- Build a limit order book and test it
- Explain why one thread per book makes matching fair and replayable
- Find the main causes of delay in a .NET service

## In short

A **matching engine** is the referee of a market. Buyers and sellers send it their orders. It decides who trades with whom, at what price, and in what order. The rules are easy to say. They are very hard to keep when the system is busy:

- **Price first.** A buyer who offers more is served first. A seller who asks less is served first.
- **Then time.** At the same price, the order that arrived first is served first. This is called **price-time priority**. It is a promise to every customer that being early matters.
- **The waiting order sets the price.** A new order may match an order already waiting in the book (the list of waiting orders). The trade happens at the price of the waiting order.

The rest of this chapter is about keeping these promises *exactly*, every time, at any speed:

- **Order types** (market, limit, stop, stop-limit) say *what price* an order will accept. **Time in force** (DAY, GTC, IOC, FOK) says *how long* it will wait.
- **Spread, slippage and fees** are what an order really costs. You can calculate them exactly from the book before you trade.
- **A fair engine uses one thread per book.** A **sequencer** (the part that numbers orders in arrival order) feeds that thread. The engine first writes every input to a **journal** (a saved log). So you can **replay** the whole day and get exactly the same trades. This is the LMAX Disruptor idea. In .NET it is available as **Disruptor-net 6.0.1** (Apache 2.0).
- **Delays come from waiting and from garbage, not from the maths.** Matching an order takes microseconds. Waiting for locks and for the garbage collector (the .NET memory cleaner) takes milliseconds.
- **Low-latency colocation is not a cloud thing.** Colocation means placing servers right next to an exchange for speed. ApexWealth's internal crossing engine (it matches customers with each other) does not race anyone. So it runs on dedicated VMs kept close together in Azure. We say clearly what that gives and what it does not.

> 🔗 **Deep dive:** [Chapter 7](#fin-trading-anatomy) explains how orders reach the engine (OMS, EMS, SOR, FIX and market data). [Chapter 9](#fin-risk-settlement) explains the checks that stop a bad order before it gets here, and what happens after a trade. [The Databases track's concurrency chapter](#db-concurrency) covers locks, isolation and deadlocks in databases. This chapter is about locks in memory.

## Words you need

| Word | Simple meaning |
|---|---|
| Order | A request to buy or sell shares |
| Order book | The list of orders that are waiting to trade |
| Bid / ask | The price a buyer offers / the price a seller wants |
| Spread | The gap between the best ask and the best bid |
| Fill | A trade that completes all or part of an order |
| Price-time priority | Best price goes first; at the same price, the earliest goes first |
| Matching engine | The program that pairs buy orders with sell orders |
| Sequencer | The one part that numbers inputs in arrival order |
| Journal | A saved log of every input, in order |
| Replay | Running the saved inputs again to get the same result |
| Latency | How long a task takes from start to end |
| p99 | 99 out of 100 requests are faster than this time |
| Lock | "I am using this. Others must wait." |
| Garbage collector (GC) | The .NET part that frees unused memory; it can pause your program |
| NBBO | The best bid and best ask across all US markets |

## The financial crisis

It starts with two screenshots and a question that nobody can answer at once.

### Year 3, month 3: the email with microseconds in it

It's 09:12 on a Thursday. Vikram is drinking coffee when his laptop makes a sound. The email from Rekha has two screenshots and one line on top.

He zooms into the times and counts the digits after the decimal point. Then he puts the cup down. The customer is right about something. Vikram does not yet know what.

ApexWealth launched two months ago, and trading volume has grown three times since then. The **internal crossing engine** matches customers' small orders against each other. These are fractional orders (part of a share) and odd-lot orders (fewer than 100 shares).

Each trade is at, or better than, the national best bid and offer (the best public prices). The engine now handles about 40% of retail (ordinary customer) orders.

**Rekha** forwarded the email to **Vikram**, and her one line on top says: "Is he right?"

The customer is an active trader who sells odd lots. He attached two screenshots from the order history in the app. The app shows acknowledgement times (when the system confirmed the order) to the microsecond:

| | His order | Another customer's order |
|---|---|---|
| Order | Sell 40 NPKIND, limit $41.25 | Sell 40 NPKIND, limit $41.25 |
| Acknowledged | 10:02:13.418204 | 10:02:13.418226 |
| What happened at 10:02:13.419 | Not filled | **Filled** against a buy of 40 at $41.25 |
| Then | NPKIND fell; his order never filled | |

His order was first by 22 microseconds, at the same price. Under price-time priority, the buyer should have traded with him. His email ends: "Either your queue is not first-come-first-served, or your timestamps are lying. Which?"

### What the investigation found

An engineer on Vikram's team wrote the crossing engine, **CrossEngine v1**, in the months before launch. On paper it was a reasonable design. A pool of worker threads each picked up the next new order.

There was a **lock on each price level** and another lock on the order-ID map. So orders at different prices could be handled at the same time. Its unit tests ran each test case on one thread, and there it worked perfectly.

Under real load, "first come" no longer meant "first served":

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

*The order in the queue was the order in which threads got the locks. It was not the order in which customers arrived. No single line of code was wrong. The design had no single place that decided the arrival order.*

Vikram's team compared gateway acknowledgement times with queue positions in the logs. In the last month they found **1,212 priority inversions**. A priority inversion is an order placed behind a later order at the same price.

Most cost the customer nothing, because both orders filled within milliseconds. **Thirty-eight** lost a fill completely, like the one in the email.

They could not replay the day to prove which trades should have happened. The engine had no journal of its inputs in sequence order. Even with a journal, running the same inputs again would not give the same answer. The threads would run in a different order.

> **Mini-challenge:** someone suggests a quick fix. Keep the worker threads, but stamp each order with the gateway's acknowledgement time. Keep every price level sorted by that time. Would that bring back price-time priority?

<details><summary>Answer</summary>

Not reliably. Two gateways have two clocks, and the clocks never agree to the microsecond. So "earlier" still depends on which clock you trust.

It can be worse. Customer A's order can reach the price level **after** B's order has already matched. Moving A to the front afterwards cannot undo a fill that already happened.

You need one place that decides arrival order **before** anything is matched: a sequencer.

</details>

### The other two findings

**Some orders were very slow.** The median (middle) order took 0.4 ms from gateway to acknowledgement. The 99th percentile (p99) took **40 ms**. For example, of 1,000 orders, about 10 needed longer than 40 ms, and one of them over 180 ms. Profiling (measuring where time goes) showed that almost none of this was matching:

```mermaid
pie title Where the 40 ms p99 went, CrossEngine v1, illustrative breakdown
  "Garbage collection pauses" : 35
  "Waiting for level and map locks" : 30
  "Thread-pool queueing" : 20
  "Cache round trips for limits" : 10
  "Actual matching and validation" : 5
```

*Every order created about 2 KB of short-lived objects. At peak volume this kept the garbage collector busy, and every pause stopped every thread.*

**Stop orders fired on old prices.** CrossEngine v1 checked stop orders on a 500 ms timer, using a saved (cached) copy of the last trade price. One afternoon the price moved a lot. NPKIND dropped to $39.98 for a moment and went straight back to $40.60.

A customer had a **sell stop at $40.00**. It fired about 1.8 seconds later from the cached $39.98. By then the market was at $40.60.

The order sold at $40.05 into an internal book with few buyers. This is the second complaint on Rekha's desk.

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

*Three problems, one cause. The engine had no single, saved answer to the question "what happened, and in what order?".*

### The review

**Prakash** explains the risk: "If we can't replay a day, we can't prove our fairness. We can't show a regulator or a customer that we were fair on that day." **Rekha** confirms that ApexWealth will review all 38 lost fills.

It will pay the customer where the customer was harmed. **Rajesh** asks the one question that matters to him: "Can we be fast *and* fair?" Vikram explains what the engineer who wrote v1 built. It was exactly what the request asked for: parallel and fast.

Nobody, including Vikram, had written "deterministic (same input, same result) and replayable" in that request.

**You** write the design rules for CrossEngine v2 on one slide:

1. **One sequencer decides arrival order.** It gives every input a sequence number before anything else happens.
2. **Every input is journaled before it is matched.** The journal is the truth. The book is only a copy built from it.
3. **One thread per book does the matching.** It uses no locks, reads no clock and uses nothing random. So replaying the journal gives the same trades, byte for byte.
4. **No garbage on the hot path** (the code that runs for every order). Create all memory in advance.
5. **Stops fire on fresh prices only.** They are checked as sequenced events, never on a timer.

## How the business actually works

One small **order book**, the list of waiting orders, is enough to see it all: order types, costs and fairness.

### The book we'll trade against

Every example in this chapter uses NPKIND's book from [Chapter 7](#fin-trading-anatomy). Each waiting order has a label so you can follow it. Inside one price level, the queue is in arrival order.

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

The **spread** is the price of trading immediately. If you want to buy *now*, you pay the ask. If you want to sell now, you get the bid. A person who buys and then sells at once loses the spread.

"Four cents on NPKIND. Is that our fee?" asks Rajesh.

"No, nobody here gets it," says Vikram. "It's the gap between the cheapest seller and the best buyer. If you buy 100 shares and sell them again at once, you lose 4 dollars."

**Everyday example:** the money exchange counter at an airport. It buys your dollars at one rate and sells them at a higher rate. The gap is its fee for being there when you need it.

A busy counter in a big airport has a small gap. A quiet counter in a tiny airport has a large gap.

| | NPKIND (US) | Sahyadri Agritech (India, fictional) |
|---|---|---|
| Best bid | $41.20 | ₹612.40 |
| Best ask | $41.24 | ₹612.55 |
| Spread | $0.04 | ₹0.15 |
| Mid | $41.22 | ₹612.475 |
| Spread in basis points of mid | 0.04 ÷ 41.22 = **9.7 bps** | 0.15 ÷ 612.475 = **2.4 bps** |
| Cost of crossing the spread on 100 shares, versus mid | 100 × $0.02 = **$2.00** | 100 × ₹0.075 = **₹7.50** |

The last row uses the **half-spread** (ask minus mid). The mid is the fairest estimate of "the price" at that moment. A small spread means a liquid market (easy to trade) and a cheap one.

A wide spread means a thin market (few orders) and an expensive one. The tick size (the smallest allowed price step) sets the lowest possible spread. It differs by venue (trading place) and by price, so check the current rules for each market.

> **Boundary check:** the quoted spread is the cost for a **small** order at **this moment**. It says nothing about depth (how many shares are waiting). 300 shares at the best ask do not help a buyer who wants 1,200, as the example below shows. The spread also changes. It is usually widest just after the market opens and around news.

**Edge cases and exceptions:**

- **Locked and crossed markets.** Across venues, the best bid can for a short time be equal to the best ask (locked) or higher than it (crossed). A crossing engine that follows the NBBO must refuse to trade on a crossed NBBO. It must not pick one side.
- **One-tick spreads.** When the spread is already one tick, you cannot offer a better price inside it. The only thing that helps is your place in the queue. So priority matters very much in liquid stocks.

### Order types and time in force

**Everyday example:** ordering a taxi. "The nearest one, right now" is a market order. "Only if it's under ₹400, and I'll wait" is a limit order. "If it starts raining, book me one" is a stop order. "If nobody accepts in a minute, forget it" is IOC. "I need a seven-seater or nothing" is FOK.

An **order type** says what price you will accept. **Time in force (TIF)** says how long the order waits. You use both together: a limit order can be DAY or GTC or IOC.

| Order type | In plain English | FIX OrdType (40) | Main risk |
|---|---|---|---|
| **Market** | "Any price, right now" | 1 | You may pay far more than you expected |
| **Limit** | "This price or better, and I'll wait" | 2 | It may never fill |
| **Stop** (stop-loss) | "If the price reaches X, then send a market order" | 3 | Fills at whatever price the market has after it fires |
| **Stop-limit** | "If the price reaches X, then send a limit order at Y" | 4 | May fire and still not fill |

| Time in force | In plain English | FIX TimeInForce (59) |
|---|---|---|
| **DAY** | Cancel whatever is left at the end of the trading day | 0 |
| **GTC** (good till cancelled) | Keep it until I cancel it, subject to the broker's maximum age | 1 |
| **IOC** (immediate or cancel) | Fill what you can right now, cancel the rest | 3 |
| **FOK** (fill or kill) | Fill all of it right now, or none of it | 4 |
| **GTD** (good till date) | Keep it until a date I name | 6 |

US shares are moving to 23/5 trading (23 hours a day, 5 days a week). So the meaning of "the end of the trading day" for a DAY order is changing. [Chapter 7](#fin-trading-anatomy) explains why you must read each venue's definition and not guess it.

#### Worked examples on the book

Each example starts from the book above.

**Market buy 1,200.** The order takes the cheapest shares first and then moves up the book:

| Step | Takes from | Shares | Price | Cost |
|---|---|---|---|---|
| 1 | a1 | 300 | $41.24 | $12,372.00 |
| 2 | a2 | 200 | $41.25 | $8,250.00 |
| 3 | a3 | 300 | $41.25 | $12,375.00 |
| 4 | a4 (part) | 400 | $41.27 | $16,508.00 |
| | **Total** | **1,200** | **avg $41.2542** | **$49,505.00** |

a4 keeps 600 shares and becomes the best ask, at $41.27.

**Limit buy 1,000 at $41.25, DAY.** It takes everything at $41.25 or better. That is a1 (300 at $41.24), a2 (200) and a3 (300) at $41.25. The total is 800 shares for $32,997.00.

The other 200 shares **rest** (wait) on the bid side at $41.25. They become the new best bid. The new spread is $41.27 − $41.25 = $0.02.

**The same order as IOC.** 800 shares fill exactly as above. The other 200 are cancelled and do not wait.

**The same order as FOK.** Only 800 shares are available at $41.25 or better. That is less than 1,000. So **nothing** trades and the whole order is cancelled. The book does not change.

**Sell stop at $41.00 for 500.** Nothing happens while NPKIND trades above $41.00. If a trade happens at $41.00 or lower, the stop **triggers** (fires). It becomes a market sell of 500.

On today's book that would take b1, b2 and 100 of b3: 200 at $41.20, 200 at $41.20 and 100 at $41.19. That is $20,599.00, an average of $41.198. In a falling market the bids will be lower by then.

That is both the purpose and the danger of stops.

**Sell stop-limit, stop $41.00, limit $40.90.** It fires in the same way, but it becomes a limit sell at $40.90. It will not sell below $40.90. So if the price jumps down past $40.90, the customer keeps the shares and also the loss.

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

*Every order type answers two questions. How much do I care about price? How much do I care about being sure that the trade happens?*

> **Boundary check:** "market" never means "any price" at ApexWealth. Market orders have a price collar (a maximum distance from the fresh NBBO, see [Chapter 9](#fin-risk-settlement)). So in practice they act as limit orders that can trade at once. Also, a stop promises that it will **fire**. It never promises a price.

**Edge cases and exceptions:**

- **GTC orders during a corporate action** (a company event such as a share split). NPKIND split 10-for-1 in year 2 ([Chapter 4](#fin-security-master)). A waiting GTC buy at $482.00 would then make no sense, because the price is now $48.20. Brokers usually adjust or cancel open orders on such events. The engine needs a sequenced "adjust" or "cancel all" input. It must never edit orders silently.
- **FOK with part-shares.** FOK checks the total available quantity in whole-number units (millionths of a share). So 0.4 of a share is 400,000 units. Rounding must never make a FOK look fillable when it is not.
- **DAY on a 23/5 market.** "End of day" is a setting for each venue. It is sent to the engine as a sequenced end-of-session input.

> **Mini-challenge:** on the first book, a customer sends a **limit sell of 600 at $41.19, IOC**. What fills, at what prices, and what is left?

<details><summary>Answer</summary>

The order takes bids from the top: b1 200 at $41.20, b2 200 at $41.20, then 200 of b3 at $41.19. All 600 fill for $8,240.00 + $8,240.00 + $8,238.00 = $24,718.00. The average is about $41.1967.

Nothing is left to cancel. The seller got $41.20 on 400 shares, one cent better than their limit, because the waiting order sets the price.

</details>

### Slippage: what the order really cost

**Slippage** is the difference between the price you expected and the price you got. You need a benchmark (a price to compare with). The fair one is the **arrival price**: the mid at the moment the order was placed.

Take the market buy of 1,200 above, with an arrival mid of $41.22:

| Measure | Calculation | Result |
|---|---|---|
| Cost at arrival mid | 1,200 × $41.22 | $49,464.00 |
| Actual cost | from the walk | $49,505.00 |
| **Slippage versus mid** | $49,505.00 − $49,464.00 | **$41.00**, or 8.3 bps |
| of which half-spread | 1,200 × ($41.24 − $41.22) | $24.00 |
| of which depth (walking the book) | 1,200 × ($41.2542 − $41.24), exactly $49,505.00 − $49,488.00 | $17.00 |

**Everyday example:** the price quoted for moving house and the final bill. The quote expected one van. You needed two, and the second came from further away. The bigger the job compared with what is available nearby, the bigger the gap.

Slippage grows with order size compared with depth.

"100 shares cost $2.00 extra," says Rajesh. "So 1,200 shares cost twelve times as much. That's $24.00 then."

"That's only the half-spread," says Vikram. "At the first price, just 300 shares are waiting. The other 900 come from higher up, and that costs $17.00 more."

The fund's 60,000-share order in Chapter 7 would have moved far up the book if sent all at once. That is exactly why the EMS (the tool that works large orders) cuts it into small pieces.

> **Boundary check:** arrival-mid slippage only measures orders that **filled**. A limit order that never filled shows no slippage, but the customer missed the trade. That is often the bigger cost, and the email in this chapter is exactly that. So report fill rates together with slippage. If not, waiting limit orders look free.

**Edge cases and exceptions:**

- **An old mid.** The "arrival" mid may already be seconds old. Then you measure slippage against a price that no longer existed. Save the age of the mid with the benchmark, as the crossing engine does with the NBBO.
- **Sliced orders.** The EMS may work one large order over an hour. Compare the whole parent order with the mid at the time the parent arrived. Do not compare each small piece with its own mid. If you do, the market's movement disappears from the numbers.

> **Mini-challenge:** what is the slippage on a **market buy of 500** on the first book, and how much of it comes from depth?

<details><summary>Answer</summary>

It takes a1 300 at $41.24 ($12,372.00) and 200 of a2 at $41.25 ($8,250.00), which is $20,622.00. At the arrival mid, 500 × $41.22 = $20,610.00. So slippage is **$12.00**. The half-spread part is 500 × $0.02 = $10.00. The depth part is the remaining **$2.00**.

</details>

### Makers, takers and fees

The order that was **already waiting** in the book offered liquidity (something others can trade with). It is the **maker**. The order that **arrived and matched it** used that liquidity.

It is the **taker**. Many exchanges charge takers a fee per share and pay makers a rebate (money back). This rewards people for showing prices that others can trade with.

**Everyday example:** a farmers' market. The seller who came at dawn and set out the food is the maker. The shopper who walks up and buys is the taker. The market charges the shopper a little and pays the seller a little. So there is always someone selling at a stall.

"So the maker is the seller," says Rajesh.

"Not always," says Vikram. "If your buy order waits in the book and a seller comes to it, you're the maker. Only one thing counts: who was already there?"

Each venue sets its own fees. In the US, Regulation NMS Rule 610(c) limits access fees (the fee to trade against a shown price). Changes made in 2024 lower that limit and add a half-penny tick for some stocks.

The date when they start has been delayed twice. It is now the **first business day of November 2027**, so check the current rules before you use any number. The figures below are **illustrative**.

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

*Fees are the cost you can see. Spread and depth are the real cost. A router (software that picks the venue) may save $0.0010 a share in fees and lose a cent on price. That is not best execution (getting the best total result for the customer).*

In ApexWealth's crossing engine, retail customers pay no fee per share. The engine's job is to give both sides a price at least as good as the public market price.

> **Boundary check:** maker and taker are roles **for each fill**, not for each order or customer. Rebates also create the wrong reasons to act. A router that chases rebates may choose a venue where orders fill less often. Missed or worse fills can then cost more than the rebate pays. Best execution looks at the total, not only the fee.

**Edge cases and exceptions:**

- **One order, both roles.** The limit buy of 1,000 at $41.25 is a taker for its first 800 shares. It becomes a maker for the 200 that wait, if they fill later.
- **Fee limits change on set dates.** The access-fee limit is configuration with a start date, as the regulation section explains. A fee written as a fixed value in code becomes wrong on a known date.

> **Mini-challenge:** use the illustrative fees. The limit buy of 1,000 at $41.25, DAY, goes to a venue that charges them, and its waiting 200 fill later. What does it pay or earn?

<details><summary>Answer</summary>

Taker fee on the 800 that matched at once: 800 × $0.0030 = **$2.40**. Maker rebate on the 200 that waited and filled later: 200 × $0.0020 = **$0.40**. The net cost is $2.00.

</details>

### How a limit order book works

#### Price levels and FIFO queues

Think of a supermarket with one checkout line for each price. Each **price level** is a line. The orders waiting at that price stand in it in **first-in, first-out (FIFO)** order. The line nearest the middle on each side (the best bid and the best ask) is served next.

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

*Price decides which line. Position in the line decides who goes first. Nothing else counts: not size, and not who the customer is.*

In a real shop, you can leave one line and join a shorter one. In the book, changing your price moves you to a different line, **at the back**. Rule 7 below explains this.

#### Price-time priority, step by step

Five events arrive at the crossing engine in this order. Watch the book after each one.

**Event 1: a6, limit sell 200 at $41.25.** The best bid is $41.20, which is below $41.25, so nothing matches. a6 joins the $41.25 queue **behind** a2 and a3.

| Ask $41.25 queue | a2: 200 → a3: 300 → a6: 200 (total 700) |
|---|---|

**Event 2: b5, limit buy 600 at $41.25.** It matches. The engine takes the best price first, then the earliest time:

| Fill | Maker | Shares | Price | b5 remaining |
|---|---|---|---|---|
| 1 | a1 | 300 | $41.24 | 300 |
| 2 | a2 | 200 | $41.25 | 100 |
| 3 | a3 (part) | 100 | $41.25 | 0 |

b5 is complete. Fill 1 is at **$41.24**, one cent better than b5's limit. The waiting order sets the price, so the taker gets the better price. The book now shows ask $41.25: a3 200 → a6 200.

**Event 3: cancel a3.** a3 leaves the queue. a6 moves to the front. a6 did not change; the order in front of it went away. Ask $41.25 now holds a6: 200.

**Event 4: market sell 500.** It takes bids from the top: b1 200 at $41.20, b2 200 at $41.20 and 100 of b3 at $41.19. b3 keeps 600.

**Event 5: b6, limit buy 300 at $41.21.** The best ask is $41.25, so nothing matches. b6 waits at $41.21. It is now the **best bid**, ahead of b3 at $41.19, because price comes before time.

The final book:

| Side | Price | Queue | Total |
|---|---|---|---|
| Ask | $41.30 | a5 | 2,000 |
| Ask | $41.27 | a4 | 1,000 |
| Ask | **$41.25** | a6 | **200** |
| Bid | **$41.21** | b6 | **300** |
| Bid | $41.19 | b3 | 600 |
| Bid | $41.15 | b4 | 1,500 |

> **Aha!** All of price-time priority answers one question: *which order is at the front of the best queue?* If the engine always knows the true arrival order, the rest is simple record keeping. CrossEngine v1's bug was never in the matching. It was in the queueing.

> **Mini-challenge:** after event 5, a market buy of 500 arrives. Which orders fill, at what prices, and what is the average price?
>
> <details><summary>Answer</summary>
>
> a6 fills 200 at $41.25, then a4 fills 300 at $41.27. Cost: $8,250.00 + $12,381.00 = $20,631.00. Average: $20,631.00 ÷ 500 = $41.262. a4 keeps 700.
>
> </details>

**Edge cases and exceptions:**

- **Partial fills keep their place.** After event 2, a3 has 200 left and is still at the front of $41.25. A partly filled order never goes to the back.
- **Self-trade.** If b5 and a3 had the same real owner, the engine would cancel the newer order. It does not let an owner trade with themselves (rule 8 below). Then the fills above would be different.
- **Part-shares.** ApexWealth's 0.4-share orders queue in the same way as whole shares. Quantities are whole numbers of millionths, so FIFO never depends on rounding.

> **Boundary check:** price-time priority is a promise about the arrival order **at the engine**, which starts at the sequencer. Delays before that point are not covered. These include the customer's network, the OMS and the pre-trade checks. So the published rules say "time of receipt by the crossing engine". Acknowledgement times must also come from that same place.

#### Pro-rata and other allocation rules

Price-time is not the only rule. Some markets, mainly some futures and options markets, use **pro-rata** matching. A new order is shared among all waiting orders at the best price, in proportion to their size.

Sometimes the first order also gets an extra share first. This rewards size, not speed. ApexWealth's crossing engine uses strict price-time.

Retail customers expect this rule and can check it from their own timestamps.

An illustrative example: two orders wait at the best bid, for 3,000 shares and 1,000 shares. A sell of 1,000 arrives. Under price-time, the first order gets all 1,000 if it arrived first.

Under pure pro-rata, they get 750 and 250 (three-quarters and one-quarter), whoever was first. Each venue's published rules say how to round odd shares and what the smallest share of a fill is.

### Stop orders, done properly

**Everyday example:** a smoke alarm. It should ring when there is smoke now. It should not ring because of burnt toast twenty minutes ago that was saved in memory. And after it rings, it cannot control how calmly people leave the building.

A stop order waits until the price reaches a **trigger price**. Then it becomes a market or limit order. Two questions decide if stops are fair: *which* price fires them, and *when* the check runs.

- **Which price.** ApexWealth fires stops on the public market's combined last-sale price. It does not use trades inside its own crossing engine. A small odd-lot trade in a small internal book should not fire everyone's stops. Also, the price status must be **fresh** (see the staleness guard, the check for old data, in [Chapter 7](#fin-trading-anatomy)).
- **When.** Each market trade that counts becomes a **sequenced input** to the engine, like an order. The engine checks stops while it processes that input. So the stop fires at a known point in the order of events. A replay fires the same stops at the same point.

"But our own engine traded at that price a second ago," says Rajesh. "Why doesn't that count?"

"Because two of our customers swapped three shares," says Vikram. "The market didn't move. Should everybody's stop fire for that?"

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

*The 500 ms timer is gone. A stop can only fire on a price that the engine has sequenced, and only if that price was fresh when it arrived.*

> **Boundary check:** fresh triggering makes stops **on time**, not safe. A real one-tick drop to $39.98 still fires a sell stop at $40.00. The order still sells into whatever bids exist at that moment. If the customer cares more about price than about getting out, use a stop-limit. A better timer will not help.

**Edge cases and exceptions:**

- **Many stops at one price.** One price event may fire dozens of stops. They wake in the order of their own sequence numbers. So the stop placed first trades first, and a replay wakes them in the same way.
- **Stop cascades** (a chain reaction). Fired sell stops push the price down, which can fire more stops. Price bands and LULD pauses (Limit Up-Limit Down, short trading halts) stop the chain; see [Chapter 9](#fin-risk-settlement). The engine must process the halt as a sequenced input between stops.

> **Mini-challenge:** replay the problem afternoon on CrossEngine v2. The $39.98 trade was real and fresh. Does the customer's sell stop at $40.00 still fire? Does the customer get a better price than v1's $40.05?

<details><summary>Answer</summary>

Yes, it fires, at the same sequenced moment as the $39.98 trade, and sells at about $39.99, as in the diagram above. That is **lower** than the $40.05 that v1 got. v2 does not promise a better price.

It promises that the stop fires on the real market at the real moment, in the same way for every customer, and that a replay shows it. The price risk belongs to the order type.

A stop-limit at, for example, $39.90 would have set a lowest price.

</details>

### Determinism: why one thread beats many

A matching engine must be **deterministic**. With the same inputs in the same order, it must produce the same trades, every time, on any machine. For example, if b5 bought 300 shares from a1 today, the replay must also give b5 those 300 from a1, and never from a2.

It is the only way to prove fairness later, and to rebuild the book after a crash. It also lets you run a hot standby (a live backup) that agrees with the main one.

Three ideas make it work. Each is simpler than what CrossEngine v1 did.

**In plain English:** write down every instruction in the exact order it arrived. Let the engine follow only that list. Then anyone can follow the same list later and must get the same trades.

**1. A sequencer decides the order of events.** Every input passes through one point, which gives it the next sequence number. Inputs are new orders, cancels, replaces, price events for stops and end of session.

After that, "earlier" means "lower sequence number" and nothing else. It is like the ticket machine at a food counter. Once everyone holds a numbered ticket, there is no argument about who came first.

**2. The journal is written before the book changes.** Each sequenced input is added to the journal (and copied to a standby) before the matcher processes it. If the machine dies, replaying the journal rebuilds the exact book.

The book in memory is only a copy. The journal is the truth. This is event sourcing (storing events, not only the current state). [Event Sourcing](#dp-cqrs-event-sourcing/h-pattern-event-sourcing) compares the two patterns.

**3. One thread owns each book.** The matcher for NPKIND is one thread that processes NPKIND's inputs in sequence order. It needs no locks, because nothing else touches NPKIND's book.

Different symbols can run on different threads or machines, because one stock's queue never affects another's. For example, NPKIND gets one thread and Sahyadri Agritech gets another. You grow by **sharding books** (splitting them across workers), never by sharing one book.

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

*The matcher waits until an input is both journaled and copied to the standby, then processes it. The fills it creates are also sequenced outputs. So later systems see them in one agreed order.*

What the matcher must never do, if it is to be deterministic:

| Forbidden inside the matcher | Why | Use instead |
|---|---|---|
| Reading the clock | Replay runs at a different time | The timestamp the sequencer stamped on the input |
| Random numbers, GUIDs | Different every run | IDs derived from the sequence number |
| Iterating a hash map to decide anything | Iteration order isn't a contract | Explicit ordered structures |
| Floating-point prices | Rounding can differ by platform and order of operations | Integer ticks |
| Calls to databases, caches, other services | Answers change and latency varies | Everything the matcher needs arrives as a sequenced input |
| Locks and multiple threads on one book | Arrival order becomes scheduling order | One thread per book |

> **Boundary check:** determinism proves the results are **the same**, not that they are **correct**. A bug in the matching rules replays perfectly every night, and the hashes (short fingerprints of the output) agree. Replay tells you the engine did the same thing twice. The priority checker and the published rules tell you it was the right thing. Replay also needs the same code and configuration. So record the engine version and every configuration change as journal inputs.

**Edge cases and exceptions:**

- **A configuration change during the day.** Suppose a new tick size or price band is applied straight to the running engine. Then the replay will differ from that point. Send the change as a sequenced input, so the replay applies it at the same place.
- **A new engine version.** Replaying last month's journal on this month's program may give a different result for a good reason (a fixed bug). Keep old versions able to run, or record which version made each day's hash.

> **Mini-challenge:** a developer adds `DateTime.UtcNow` to each fill inside the matcher, "so the reports show the real trade time". What breaks, and what should they use?

<details><summary>Answer</summary>

The overnight replay breaks. Every fill now has a different time, so the output hash never matches. That is a severity-1 (most serious) incident every night.

Use the time that the sequencer put on the input that caused the fill. It is the official time of the event, and it is the same in every replay.

</details>

### The LMAX Disruptor intuition

**Everyday example:** a sushi restaurant with a moving belt. A fixed number of plates go round and round. The chef puts food on the next empty plate.

The plates never leave the belt, so nobody washes them between courses.

On a real belt, a diner can take any plate. In the Disruptor, every reader must take slots strictly in order, and that is what makes it fair.

Around 2010 and 2011, the team at LMAX (a UK trading venue) described in public how it processed millions of orders a second. All its business logic ran on a **single thread** in Java. The centre of the design was a data structure they called the **Disruptor**. The same ideas work well in .NET.

**The ring buffer.** A normal queue creates a new object for each message. A ring buffer does not. You create a fixed array of slots in advance (for example 65,536) and reuse them for ever, going round like a clock face.

Producers (writers) write into the next free slot. Consumers (readers) read slots in order. Nothing new is created and there is no garbage.

The memory is in one continuous block, which the CPU cache (fast memory near the processor) handles well.

**Sequence numbers instead of locks.** Each producer and consumer keeps one counter: "I have finished up to slot N". A producer claims the next slot by moving a counter forward. With several producers this is one atomic operation (a step that cannot be interrupted).

With one producer it is a simple add. A consumer just waits until the counter it depends on passes the slot it wants. Claiming a slot *is* sequencing: the order in which gateways claim slots is the official arrival order.

**Sequence barriers.** Consumers can depend on each other. The journaler and the replicator (copier) both read slot N at the same time. The matcher's **barrier** says "do not touch slot N until both have passed it". This gives "journal before match" without one lock.

**Free batching.** If the matcher falls behind and finds 40 slots ready, it processes all 40 without asking again. The journaler can write 40 records to disk in one go. So when load rises, the system becomes *more* efficient, not less.

**Mechanical sympathy** (designing to suit how the hardware works). Keep busy data close together in memory. Let only one writer change each piece of memory.

Add padding (empty space) around counters, so two threads' counters do not share a 64-byte cache line. If they do, two cores fight over that line although neither really shares data. This is called **false sharing**.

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

*Every part is just a counter following another counter round the same array.*

In .NET, the **Disruptor-net** library is the maintained version. When this chapter was written, **6.0.1** was the latest stable release on NuGet (package `Disruptor`, June 2025). **7.0.0-rc2** was a pre-release.

So check NuGet for the current version. The licence is **Apache 2.0**. You do not have to use it.

One `System.Threading.Channels` channel per book, with a single reader, gives most of the fairness benefit with fewer moving parts. Use the Disruptor when you need the barriers and the last bit of speed.

> **Boundary check:** the ring has a fixed size. When it is full, producers must wait or reject. For example, if the slowest reader is 65,536 slots behind, there is no free slot for the next order. So one slow consumer slows everyone. A two-millisecond disk delay in the journaler stops the matcher behind its barrier. That is the price of "journal before match". It is why the journal is on local NVMe (a very fast disk).

**Edge cases and exceptions:**

- **Wait strategies.** A consumer that loops while waiting (busy-spinning) gives the lowest delay but uses a whole core even when idle. A consumer that sleeps saves CPU but takes longer to wake. Choose for each consumer, and measure.
- **The ring is full at the market open.** Gateways should reject with a clear "busy, retry". They should not block their own network threads with no time limit. The OMS then sends again with the same order ID.

### Latency at the edge: co-location and kernel bypass

**Co-location.** Latency is the delay between sending and receiving. A trader far from the matching engine sees an old price, and their order arrives after the price has moved. Light in fibre needs about 5 milliseconds for every 1,000 kilometres, one way, so no software can remove that. Co-location means members place servers in the same building as the engine. It helps them, but raises a fairness question: offer the same terms and equal cable lengths to everyone who buys it. Moving risk checks close to the trader raises another. If several sites accept orders, each might let a member use the same credit limit. You must then split the limit between sites or check it in one place, and each choice costs speed or unused credit. To see that delay is the cause, compare fill rates for orders that used prices of the same age.

**Kernel bypass.** Normally a network message passes through the operating system's network code before your program sees it. That takes time: interrupts, copying data and waking a waiting thread. Kernel bypass lets the program read the network card directly, using tools such as DPDK. It can lower the typical delay, but it costs you. Your program now does work the operating system did, cores stay busy while waiting, and usual monitoring tools may see nothing. Try the simpler steps first: keep some cores only for your threads and steer interrupts away from them. These mostly help the slowest cases. Measure the median and p99.9 (999 in 1,000 are faster) before and after each step, on the same hardware. On cloud virtual machines, check what the VM size and network support.

### Giving delay-sensitive work its own processors

**In plain English:** an average delay can look fine while a few requests are very slow. One cause is that the operating system moves a thread between processors, or makes it share one.

**The everyday example:** a chef who must keep changing stoves loses a moment each time, to find the pan and feel the heat again.

A moved thread loses the data held close to the old processor, in its **cache** (small, very fast memory). A shared processor means waiting for a turn. Both show up in the slowest requests.

On Kubernetes, including AKS, you can give a container processors of its own:

1. Use a separate node pool for the strict service.
2. Set the kubelet's CPU manager policy to `static`. On AKS this is part of custom node configuration, set when you add the pool.
3. Make the pod **Guaranteed**: requests equal limits for CPU and memory, in every container.
4. Ask for a whole number of CPUs. A request such as 2.5 stays in the shared pool.
5. Keep some CPU reserved for the node's own work.

This shows the resource shape only, so check the current docs.

```yaml
resources:
  requests: { cpu: "4", memory: 8Gi }
  limits:   { cpu: "4", memory: 8Gi }
```

Measure the slowest requests, such as p99.9 (999 of 1,000 are faster), before and after under the same load.

**When not to do it:** most web services don't need it. Reserved processors sit idle when the service is quiet, so you pay for them.

**The mistake people make:** they pin processors before they know the cause. Garbage collection, logging or a slow network call can produce the same slow tail.

## Boundaries, compliance and anti-patterns

These are the promises an engine must never break, plus the design choices and legal limits.

> [!IMPORTANT]
> Price comes first, then arrival time. A new order trades at the price of the order that was already waiting.

### Hard domain rules

1. **One sequencer per book decides arrival order.** The sequence number is the official answer to "who was first", not what any thread saw.
2. **Journal and copy before you match. Acknowledge only after that.** An acknowledged order must survive a crash.
3. **One writer per book.** Grow by splitting books across threads and machines. Never share a book between threads.
4. **Nothing non-deterministic inside the matcher:** no clock, no random values, no decisions based on hash order, no floating point, no I/O (no calls to disk or network).
5. **Prices are whole numbers of ticks. Quantities are whole numbers of units.** Part-shares are counted as whole millionths of a share, which matches the six decimal places in the OMS.
6. **The waiting order sets the trade price.** In the crossing engine, every trade is at or inside the NBBO that was fresh when the input was sequenced.
7. **Losing priority follows clear rules.** A cancel-replace (changing an order) that raises the quantity or changes the price goes to the back of the queue. Reducing the quantity keeps its place. Publish the rule, because customers check it.
8. **Self-trades are prevented.** When the same real owner is on both sides, the engine cancels the newer order.
9. **Stops fire only on fresh, sequenced, combined market prices.**
10. **Every trading day is replayed overnight.** The replay's output must match production (the live system) byte for byte. A mismatch is a severity-1 incident.
11. **Halts stop crossing.** A LULD pause or a regulator's halt is a sequenced input that freezes the symbol ([Chapter 9](#fin-risk-settlement)).

> **Mini-challenge:** under rule 7, a waiting sell of 500 at $41.25 is changed to 300, and another is changed to 800. Which one keeps its place, and why is the rule different for the two?

<details><summary>Answer</summary>

The change to 300 keeps its place. The change to 800 goes to the back. Making an order smaller only gives something up, so nobody behind is harmed. Making it bigger would let the extra 300 jump ahead of everyone who arrived later. That is exactly the queue-jumping that price-time priority forbids.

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

"Which row is the fastest?" asks Rajesh.

"Ask first which one is fair," says Vikram. "The locks looked fast too. Then we counted 1,212 orders in the wrong place."

> **How to choose:** start from the fairness rule, not the speed target. One sequencer, one journal, one thread per book. That design is already fast enough for almost any internal venue. Use the Disruptor, pinned cores (a thread fixed to one processor core) and dedicated hosts only when measurements show you need them.

### Regulatory and risk boundaries

- **Fair, published rules.** Price-time priority is a promise. Write down the engine's matching rules, priority rules and order types, and make sure the document matches the code. An internal crossing engine might count as an alternative trading system under Regulation ATS, which has its own disclosure duties. That is a legal question; check the current rules.
- **Best execution.** Under FINRA Rule 5310, every internal match must be at least as good as the public market for both sides. Log the NBBO and its freshness with every trade.
- **Regulation NMS.** The Order Protection Rule (Rule 611) is still in force. The SEC has only proposed to remove it. The new tick sizes and access-fee limits from the 2024 changes (Rules 612 and 610(c)) apply from the **first business day of November 2027**, after two delays. The definition of a round lot (the standard order size) is changing too. Keep tick size, round-lot size and fee limits as **configuration per instrument with a start date**, never as fixed values in code.
- **Volatility controls** (brakes for fast price moves). LULD bands and pauses, and market-wide circuit breakers, apply to the stocks the engine matches. The engine receives them as sequenced inputs. [Chapter 9](#fin-risk-settlement) explains how they work.
- **Market access.** Pre-trade controls under SEC Rule 15c3-5 still apply to orders before they can trade, including orders inside an internal venue. [Chapter 9](#fin-risk-settlement) designs them.
- **Records.** The journal is a record of every order and trade. Old journal files go to immutable (cannot be changed) Blob Storage with a locked retention policy.

"I can read our published rules, but I can't read C#," says Rekha. "How do I know that they say the same?"

"Read the tests with me," you say. "Each one is a small example with orders and shares. If a result surprises you, the rule or the code is wrong."

## Data model and state machine

The engine writes down every input, and keeps the book itself only in memory. The written record lets you replay a whole day.

### The journal and its records

**In plain English:** the journal is the engine's diary, written before anything happens. Everything else (the book, the fills, the snapshots) can be rebuilt by reading the diary again. A snapshot is a saved copy of the book at one moment.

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

Each input is a **fixed-layout 48-byte binary record**. It is the same idea as SBE (Simple Binary Encoding) from [Chapter 7](#fin-trading-anatomy). There is no parsing: the program just reads whole numbers at known positions. For example, the price always starts at byte 32, so nobody has to search for it.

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

- **Changing the record layout.** A fixed 48-byte layout cannot grow without notice. Use the reserved byte as a format version. Write new journal files in the new layout. Keep a reader for every layout that is still kept under the retention rules.
- **A half-written last record.** A crash during a write can leave fewer than 48 bytes at the end of a file. Recovery must stop at the last complete record with a checked sequence number. The length check in the replay loop does this.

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

*Three arrays and one dictionary, all created once. Each level's queue is a linked list (each item points to the next and previous) built inside the node pool, using slot numbers.*

The work should not grow with the book. For example, a cancel takes the same short time with 3 waiting orders or with 3,000:

| Operation | How | Cost |
|---|---|---|
| Add an order at a price | Append to that level's tail | O(1) |
| Cancel by order ID | Dictionary lookup to the slot, unlink from its neighbours | O(1) |
| Find best bid or ask | Stored index | O(1) |
| Move best price after a level empties | Scan to the next non-empty level within the band | O(gap in ticks), usually tiny |
| Match against the head of a level | Read the head slot | O(1) per fill |

> **Boundary check:** arrays indexed by tick are fast because the price band is narrow. NPKIND's $30 to $60 band at one cent is 3,001 levels on each side. A stock priced in fractions of a cent, or a band of several hundred dollars, multiplies that number. An empty level still uses memory. Above a few hundred thousand levels, use a sorted structure for that instrument.

> **Mini-challenge:** each `Level` struct holds two `int`s and a `long`. About how much memory do NPKIND's level arrays use?

<details><summary>Answer</summary>

16 bytes per level × 3,001 levels × 2 sides is about 96 KB. That fits easily in a CPU's L2 cache on most servers. This is one reason why finding the next best price is so cheap after a level empties.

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

- **A stop fires and is then rejected.** A fired stop goes back through `Sequenced`. So it can fail validation, for example if the symbol is halted at that moment. The customer must hear "triggered, then rejected". They must not hear nothing.
- **A cancel arrives at the same time as a fill.** A cancel sequenced after the fill that completes the order finds nothing to cancel. The OMS reports "too late to cancel". It never shows a cancelled order that also filled.

*These are the engine's states. The OMS maps them to the FIX order states of [Chapter 7](#fin-trading-anatomy). For example, Resting after a fill is PartiallyFilled, and Killed and RemainderCancelled are Canceled.*

## C# and Azure implementation

Now you see the engine in .NET code. The examples cover the order book, tests, replay and keeping delays low. You also see honestly what Azure can and can't do here.

All code targets **.NET 10 (LTS)** (long-term support). The order book is complete and needs nothing else. Library calls around it show only the general shape; check the current docs.

### 1. A compact limit order book

**In plain English:** this is the whole book in about 170 lines. It has arrays for price levels, a pool of order slots, and a dictionary to find any order by ID. All memory is created once, at the start.

- Prices are whole numbers of ticks inside a fixed band. Here one tick is $0.01, so $41.24 is 4124.
- Quantities are whole numbers of units.
- Levels are arrays indexed by tick. Each level's queue is a linked list inside a node pool created in advance.
- An order-ID map lets you cancel in O(1) (the same short time, however big the book is).
- After the book is built, no new memory is created.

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

> **Mini-challenge:** `SubmitLimit` checks `_freeTop == 0` (the pool is full) only **after** matching. Why not reject at the start when the pool is full?

<details><summary>Answer</summary>

Because an order that matches may fill completely and never need a slot. Rejecting it at the start would refuse a trade that frees slots, since every maker it fills gives one back. Only the unfilled rest needs a slot. If none is free, it is cancelled with a clear result, never dropped silently.

</details>

**Edge cases and exceptions:**

- **Duplicate order IDs** are rejected, not overwritten. An order sent again with the same ID must never create a second waiting order.
- **A price outside the band** is rejected before anything else runs. So a typing mistake such as $4,125.00 cannot point past the end of the array.

The book leaves out these things on purpose. In production they go here:
- self-trade prevention: a check on the owner before each fill;
- cancel-replace with the priority rule above;
- stop orders: a waiting list for each trigger price, woken by price events;
- DAY expiry: an end-of-session input;
- the NBBO band: passed in as the limit for market orders and checked for limit orders.

### 2. Unit tests: the walkthrough as code

Each test builds the NPKIND book from this chapter and then checks one promise.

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

> **Boundary check:** these tests prove the promises for examples we chose by hand. They cannot prove that no order of events causes a priority inversion. Two things cover the rest: the overnight replay with the priority checker, and random tests that compare the book with a slow, simple model that is clearly correct.

The tests use LINQ and lists freely. Only the book itself must create no new memory. The determinism test is a small version of the overnight replay below.

### 3. Sequencer, journal and matcher with Disruptor-net

The ring's slot type is a struct that can change and is reused for ever. Gateways claim slots (this is sequencing). The journaler and replicator read at the same time.

The matcher runs behind both. The Disruptor-net 6.0.1 API names here show **only the general shape**. Check the project's README for the current value-type disruptor and handler interfaces.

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

Two details matter more than they seem. First, the ring gives the sequence number, so two gateways can never disagree about who was first. Second, the **sequencing step** reads the arrival time and stores it in the record. Nothing reads the clock for it again. The matcher only sees the stored value.

Acknowledgements and fills go into an output ring. A publisher thread turns them into FIX execution reports (order status messages) for the OMS. Away from the hot path, it also sends trade events to Event Hubs for market data and post-trade, as in [Chapter 7](#fin-trading-anatomy).

### 4. Replay: proving the day was fair

Every night a job replays the day's journal into new books. It compares a hash of the outputs with the hash that production recorded.

**In plain English:** run yesterday again from the diary and check that you get exactly the same trades. If you do not, something in the engine does not follow the rules you think it follows.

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

If the replay hash is different from production's, something non-deterministic got in: a clock read, a loop over a dictionary, or a field with no starting value. That is a severity-1, because nobody can explain the engine's behaviour.

CrossEngine v2's CI (the automatic build and test system) also runs a **priority checker** on every replay. For each fill, it checks that no waiting order at the same price with a lower sequence number was skipped.

> **Mini-challenge:** the replay fails with "Journal gap at 1,204,331". Production ran well all day. What happened, and can the day still be proved?

<details><summary>Answer</summary>

A record is missing from the archived journal. The cause may be a lost file, a bad copy or a half-finished write. Production built its book from the inputs it received, so trading may have been fine.

But this file cannot **prove** the day. Get the standby's copy of the journal, which received every input before matching, and replay that. If both copies are damaged, it is an incident for Rekha as well as for engineering.

</details>

### 5. Avoiding garbage-collection pauses in .NET

The .NET garbage collector is very good for business software and risky for a matching engine. When the heap (the program's memory area) fills with short-lived objects, a collection pauses threads. The more memory you create per order, the more often this happens. CrossEngine v1 created about 2 KB per order:
- a `class` object for each order;
- a `List` for each price level;
- LINQ inside the matching loop;
- building text strings for logs;
- boxed values (values wrapped as objects) in a dictionary.

**Everyday example:** a busy restaurant where the kitchen stops all work whenever the sink is full, so that it can be cleared. If you use fewer plates, or reuse them, the kitchen never stops.

The rule for the hot path is simple: **create no new memory for each order during normal running.** The methods:

| Technique | What it replaces | Example in the order book above |
|---|---|---|
| Preallocated arrays of structs | A `class` per order | `OrderNode[]` pool with a free list |
| Integer indices as links | Object references in linked lists | `Prev` and `Next` are `int` slot numbers |
| Dictionaries sized up front | Growing collections | `Dictionary<long, int>` created with full capacity |
| `Span<T>` and `BinaryPrimitives` | String or JSON parsing | Fixed-layout binary input records |
| `in` parameters and `readonly record struct` | Copying or boxing results | `IFillSink.OnFill(in Fill)` |
| No LINQ, lambdas or `async` on the hot path | Hidden allocations | Plain `for` and `while` loops |
| Logging off the hot path | String formatting per order | Outputs go to a ring; a separate thread logs |

Then measure. Do not just hope:

- In a test, check that the memory counter for the matching thread does not change over 10,000 orders (the last test in section 2).
- Watch the number and length of GC pauses in production with `dotnet-counters` or your monitoring tools.
- Consider `GCSettings.LatencyMode = GCLatencyMode.SustainedLowLatency` and server GC for the engine process. Both have costs (more memory, different pauses). Measure them with your own load, and check the current .NET GC documentation for .NET 10.

> **Watch out!** "Zero allocations" (no new memory) describes normal running, not start-up. Pools, arrays and dictionaries are created once when the engine starts and after each snapshot restore. Warm up the engine with a replay before you let it trade, so that the JIT (the .NET just-in-time compiler) and the pools are ready.

Settings for the engine host process (general shape only; check the current .NET 10 runtime configuration docs):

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

And the cache-line padding that stops two threads' sequence counters from slowing each other:

```csharp
[StructLayout(LayoutKind.Explicit, Size = 128)]
public struct PaddedSequence
{
    [FieldOffset(64)] public long Value;   // 64 bytes either side: no other hot field shares its line
}
```

Disruptor-net already pads its own sequences. You need this only for counters that you add.

### 6. Latency budgets

A latency budget gives each step a share of the time target, like a home budget gives each bill a share of the salary. ApexWealth's target for CrossEngine v2 is **p99 under 500 µs (microseconds) from gateway receipt to acknowledgement**, inside one Azure proximity placement group (VMs placed close together).

The numbers are **illustrative**, from ApexWealth's own tests. Yours will be different.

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

"5 µs for the matching?" asks Rajesh. "All this work, for that one small line?"

"The matching was never the problem," says Vikram. "Look for the biggest number in the new column. Copying to the standby takes 100 µs, and we chose that."

"Then let's leave it out."

"We could," you say. "But then one crash can lose an order that we have already confirmed."

> **Boundary check:** you cannot add p99 values together. The slowest 1% of journal writes and the slowest 1% of copies rarely hit the same order. So the sum of the step p99s is higher than the real end-to-end p99. For the same reason, the v1 column does not add up to its 40 ms total. There are also garbage-collection pauses that belong to no step. Set a budget for each step, but send alerts on the **measured end-to-end** p99 and p99.9.

> **Mini-challenge:** a new fraud check adds 60 µs at p99 to the pre-trade limits step. Does CrossEngine v2 still meet its target?

<details><summary>Answer</summary>

By the budget, yes: about 260 µs against a 500 µs target. But measure it from end to end before you say so. Also watch p99.9: a check that sometimes calls another service can add milliseconds.

If it needs data from somewhere else, send that data in as sequenced events, as is already done for limits.

</details>

### 7. Where Azure fits, honestly

Professional trading firms that compete on speed put their servers **inside the exchange's data centre** (colocation). They use special network cards and sometimes microwave links between exchanges. They measure in nanoseconds.

No public cloud region offers this, and Microsoft publishes no reference design for trading platforms. Do not claim anything different in an interview or a design review.

"So Azure is too slow for us?" asks Rajesh.

"For a race, yes," says Vikram. "But who are we racing? Our customers trade with each other, at the public price."

ApexWealth's crossing engine matches **its own customers**, at prices tied to the public NBBO. So it needs **consistency**: a steady p99, fairness, and recovery without losing acknowledged orders.

This is what it uses. Sizes, features and advice change, so check the current docs:

- **Dedicated VMs, not shared or auto-scaled computers.** Use VM sizes with local NVMe for the journal and with accelerated networking (a faster network path). If you must have hardware used by only one customer, use Azure Dedicated Host.
- **A proximity placement group** for the gateways, the main engine and the hot standby, so the network trips between them stay short. The cost: it keeps VMs physically close, usually inside one datacentre. So you lose some of the safety of spreading across availability zones (separate sites in one region).
- **A warm DR (disaster recovery) copy in another zone or region.** It is rebuilt from journal files sent every second to immutable Blob Storage. It takes longer to take over and may lose the last second. That is why the hot standby exists. [RPO and RTO: two numbers that design everything](#az-bcdr/h-rpo-and-rto-two-numbers-that-design-everything) explains the general BCDR (business continuity and disaster recovery) choices.
- **Pinned threads.** The matcher thread is fixed to one processor core. The operating system puts nothing else on it. This is the general shape only, so check your OS and runtime options.
- **Everything else stays cloud-native** (normal cloud services). The OMS, EMS, market data sharing and post-trade run on AKS, Service Bus and Event Hubs, as in [Chapter 7](#fin-trading-anatomy). Only the engine is special.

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

*ApexWealth chooses dedicated VMs in a proximity placement group. It gets most of the consistency for a small part of the work of colocation.*

> **Why virtual machines, and not a managed service such as App Service?** The matcher needs one fixed processor core and a journal on a local disk. That means control of the operating system, and App Service doesn't give it. The price is real: you patch the system, and you build the standby yourself. For all other parts, the managed way is better. **I'd change when** a steady response time no longer matters, for example in a prototype. [Duel in detail](#why-app-service/h-app-service-or-a-virtual-machine)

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

*Only the three boxes in the placement group are special. Everything they talk to is normal Azure.*

> **Boundary check:** a proximity placement group asks Azure to put VMs close together. It does not promise that space is available. A resize or redeploy can fail if the datacentre has no room for that size. So create the whole group at the same time and keep spare capacity reserved. Check the current docs for how allocation works.

Failover (switching to the standby) is simple on purpose. The hot standby has processed every journaled input, so it can continue at the next sequence number. A lease with an epoch number (a counter that goes up at each takeover) makes sure the old main engine cannot keep accepting orders.

See [Leader election with a Blob lease, plus an epoch for fencing](#sd-coordination/h-leader-election-with-a-blob-lease-plus-an-epoch-for-fencing). The warm DR copy in another zone takes minutes to start and may lose up to one second of inputs. The OMS fixes this by asking again for the state of every order that was still in progress.

### Production checklist

"Which of these points would have saved us the 1,212?" asks Prakash.

"The first one would have prevented them," you say. "And with the priority checker, we would have seen them after the first night."

- [ ] Each book has exactly one sequencer and one matcher thread. There are no locks on the matching path.
- [ ] Inputs are journaled and copied before matching. Acknowledgements are sent only after that.
- [ ] The matcher reads no clock, no random numbers and no outside services. Prices are whole numbers of ticks.
- [ ] Tick size, round lot, price band and fee limits are per-instrument configuration with start dates, ready for the November 2027 Regulation NMS changes.
- [ ] Every internal match is at or inside the NBBO, and the NBBO's freshness is saved with the trade.
- [ ] Stop orders fire only on fresh, sequenced, combined market prices.
- [ ] The overnight replay matches production's output hash, and the priority checker finds no inversions.
- [ ] A test proves that the matching path creates no new memory during normal running. GC pauses are watched in production.
- [ ] p50, p99 and p99.9 latency are measured for each step against the budget, with alerts on the p99.
- [ ] Switching to the hot standby is protected by an epoch and practised every month. Rebuilding DR from the journal is practised every quarter.
- [ ] Journal files are archived to immutable storage with a locked retention policy.
- [ ] The published matching rules match the code, and the compliance team has approved both.

## War stories

Read each story up to the word **Lesson**, stop, and say the lesson yourself. Then compare.

> **War story:** *The stops that sold at the lowest price.* In the US Flash Crash of 6 May 2010, a large automatic sell programme traded E-mini futures. It sold a fixed share of the market volume and ignored price and time. Buyers quickly disappeared. Prices in many shares fell very fast and came back within minutes. CME's Stop Logic feature paused E-mini trading for 5 seconds at 2:45:28 p.m. Many prices lasted only moments. Any stop order fired in that time became a market order and sold to whatever buyers were left. **Lesson:** a stop order tells the system to sell to whoever is there at the worst moment. Fire stops on fresh combined prices, publish the rule, and consider making stop-limit the default for retail stops. (Source: joint CFTC-SEC staff report, 30 September 2010.)

> **War story:** *The replay that did not agree.* A team was proud of its new single-threaded engine. The first overnight replay gave a different hash. After two days they found the cause. Self-trade prevention looked for "other orders from this owner" by looping over a hash set. It cancelled the first one it found. The loop order depended on how the set had been filled and on its size. These were different in the long-running production process and the new replay process. **Lesson:** you can lose determinism in very harmless-looking places. Replay every day from the first day, and treat a mismatch as an incident, not as an interesting puzzle.

> **War story:** *The logger on the hot path.* An engine's p99 doubled after a release that only "added some debug logging". Each log call built a text string from the order's fields, even when debug logging was off. This is because the arguments were prepared before the log level was checked. Ten new objects per order led to a garbage-collection pause every few seconds. **Lesson:** the hot path writes binary records to a ring. A separate thread turns them into text and logs them.

## Interview corner

"One thread is faster, because nobody waits for a lock," says a candidate.

"True," says Vikram. "And why is it also fairer?"

Most people prepare only the first half of Q1. Practise the second half too, slowly and aloud. A clear reason matters more than a fast reply.

**Q1. Why is a single-threaded matching engine faster and fairer than a multi-threaded one?**

It is fairer because one thread reads one sequenced stream of inputs. So arrival order is clear: the sequence number decides who was first, not the thread that got a lock. It is faster because matching takes only microseconds.

In multi-threaded designs the cost is waiting for locks, cores passing memory back and forth, and switching between threads. You grow by splitting books across threads, never by sharing one book. See [Tier 3 of the interview bank](#fin-interview-tier3).

**Q2. Walk me through a limit buy that partly crosses the book.**

It takes the best ask first. It then moves up price levels while the price is at or below its limit. At each level it fills the queue in arrival order, and each fill is at the waiting order's price.

The rest waits at its limit price, at the back of that level's queue, if its time in force allows. IOC cancels the rest. FOK would have refused the whole order at the start.

On NPKIND's book, 1,000 at $41.25 fills 800 for $32,997.00, and 200 wait as the new best bid.

**Q3. How do you make a matching engine recoverable and provably correct?**

Give every input a sequence number. Journal and copy it before matching. Keep the matcher deterministic: no clocks, random values, floating point or I/O inside.

Then you can rebuild the book by replaying the journal. A hot standby can run in step with the main engine. A nightly replay can prove the day's trades by comparing output hashes.

A priority checker on the replay proves that no order was skipped.

**Q4. Where does a cloud like Azure fit for low-latency trading?**

To be honest, the cloud does not host the speed race. Firms that compete on speed put servers in exchange data centres. Some venues do not race, such as an internal crossing engine tied to the NBBO.

They need steady delay more than the lowest delay. A sensible design is: dedicated VMs with local NVMe and accelerated networking in a proximity placement group. Put a hot standby next to them, and a warm DR copy rebuilt from an archived journal.

Everything around the engine stays cloud-native. [Tier 2 of the interview bank](#fin-interview-tier2) covers the OMS side.

## Check your understanding

**1. The best ask is two sells waiting at $41.25. A buy of 300 at $41.27 arrives. At what price does it trade, and with whom?**

<details><summary>Answer</summary>

At $41.25, the waiting price, and with the earlier of the two sells first.

</details>

**2. What happens to a FOK buy of 1,000 at $41.25 on the first book?**

<details><summary>Answer</summary>

Only 800 are available at $41.25 or better. So the order is cancelled and the book does not change.

</details>

**3. Why can't per-level locks give price-time priority?**

<details><summary>Answer</summary>

Queue order becomes the order in which threads get the locks, not the arrival order. Only a single sequencer decides arrival order.

</details>

**4. The replay hash differs from production. What are the usual suspects?**

<details><summary>Answer</summary>

Reading a clock, looping over a hash map, a value that was never set, a configuration change that was not sequenced, or a different engine version.

</details>

**5. Dedicated VMs in a placement group, or exchange colocation, for ApexWealth's crossing engine?**

<details><summary>Answer</summary>

Dedicated VMs. The engine needs steady delay, not a race. Colocation pays for speed it does not need.

</details>

## Key takeaways

1. **Price, then time, and the waiting order sets the price.** Everything else is record keeping.
2. **Order types answer "what price?". Time in force answers "how long?".** Work through market, limit, stop, IOC and FOK on a real book before you code them.
3. **Spread and depth cost more than fees.** Measure slippage against the arrival mid.
4. **One sequencer, one journal, one thread per book.** This makes an engine fair, recoverable and replayable.
5. **Delay comes from waiting and garbage.** Create memory in advance. Use structs and index numbers. Keep logging and I/O away from the hot path. Prove "no new memory" in a test.
6. **Be honest about the cloud.** Dedicated VMs in a proximity placement group give you consistency, not colocation.

## Next steps

- [Chapter 9 · Pre-trade risk, post-trade settlement and market protections](#fin-risk-settlement)
- [Chapter 7 · Anatomy of a trading platform: OMS, EMS, market data and FIX](#fin-trading-anatomy)

## Sources

- Martin Thompson, Dave Farley, Michael Barker, Patricia Gee and Andrew Stewart, *Disruptor: High performance alternative to bounded queues for exchanging data between concurrent threads* (LMAX, 2011). See also the [LMAX Disruptor project](https://lmax-exchange.github.io/disruptor/)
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
- [Customize node configuration for AKS node pools](https://learn.microsoft.com/en-us/azure/aks/custom-node-configuration)
- [Control CPU management policies on the node](https://kubernetes.io/docs/tasks/administer-cluster/cpu-management-policies/)
