---
title: Chapter 7 · Anatomy of a trading platform: OMS, EMS, market data and FIX
track: Finance Domain
date: 2026-12-02
summary: How an order really travels from a phone or a fund manager's screen to an exchange and back, why the order management system and the execution management system must stay separate, how market data is layered, conflated and checked for staleness, how FIX sessions, sequence numbers, resends and execution reports work, and how to build an idempotent order aggregate, a QuickFIX/n execution-report handler, a staleness guard and an Event Hubs tick pipeline in .NET 10.
---

Next to the price, there's a small green dot. It says "Live", and right now that isn't true. After this chapter, you know every system behind the **Buy** button and the one job that each of them has. You can follow an order to its last share, and you can say how old a price is before somebody trusts it.

## Learning objectives

After reading this page, you'll be able to:

- Explain the jobs of the OMS, EMS and smart order router
- Follow an order's life from request to fill
- Record fills once, using the right FIX fields
- Decide what to do when a price is old or missing
- Keep a FIX session safe across restarts

## In short

A trading platform looks like one button: **Buy**. Behind it are at least five systems, each with one job. Most launch-week disasters happen when two of them quietly do each other's work.

- The **order management system (OMS)** is the official record of *what the customer asked for*. It holds the order, its state and its fills (done trades). It also holds the positions it creates and the checks it passed. It is like a restaurant's order book at the front desk.
- The **execution management system (EMS)** decides *how to get it done*: cutting a big order into small ones, choosing timing, watching the market. It is the kitchen.
- The **smart order router (SOR)** chooses *where* each small order goes: which exchange, which broker, or ApexWealth's own internal matching engine. It is the runner who knows which supplier has stock today.
- **Brokers** are members of exchanges. ApexWealth is not a member, so it reaches US and Indian exchanges through brokers. **Venues** are where buyers and sellers really meet: exchanges such as Nasdaq, NYSE and NSE, and internal matching engines.
- **Market data** is the stream of prices that all these systems read. It comes in layers (best price only, total size at each price, every single order). It can stop updating without anyone knowing, unless you build something that notices.
- **FIX** is the message language most of them use with each other. It has two layers. The **session layer** (logon, heartbeats, sequence numbers, resends) makes a network connection behave like a reliable, ordered list. The **application layer** (new order, cancel, replace, execution report) carries the business.

Key facts to remember:

- **ExecType (150) says what just happened. OrdStatus (39) says where the order now stands.** A fill is **ExecType F (Trade)**, since FIX 4.4. **OrdStatus 5 (Replaced) is deprecated (no longer to be used) since FIX 4.3**: after a replace you get ExecType 5 with the order's real status (New or PartiallyFilled).
- **PossDupFlag (43) = Y means "you may already have this".** The receiver must check **ClOrdID** (the client's order ID) for orders and **ExecID** for executions before acting. Sequence numbers protect the connection; IDs protect the business.
- **FIX Latest** is the only FIX application version still being developed, and **FIX 4.4 is still widely used** on broker links. **QuickFIX/n is at v1.14.1** (NuGet `QuickFIXn.Core`).
- **US equities moved to 23/5 (23 hours, 5 days) on 6 December 2026.** The SIPs (the official combined price feeds) now run from 9:00 p.m. ET Sunday to 8:00 p.m. ET Friday, with a one-hour maintenance break each night. Overnight trading started that Sunday on exchanges with SEC approval. Each exchange needs its own approval, and not all joined at launch, so check each venue's notices.

> 🔗 **Deep dive:** this chapter is the first half of a trade.
>
> - The second half, from pre-trade risk to T+1 settlement, is in [Chapter 9](#fin-risk-settlement).
> - What happens inside a venue when two orders meet is in [Chapter 8](#fin-matching-engine).
> - How a fill becomes ledger entries is in [Chapter 2](#fin-ledger).
> - The people and the crisis map are in [the ApexWealth & Trade story](#fin-story).

## Words you need

| Word | Simple meaning |
|---|---|
| Order | An instruction to buy or sell |
| Fill | A part of an order that has really traded |
| OMS | The system that records what was asked for |
| EMS | The system that decides how to carry it out |
| Child order | A small piece cut from a big (parent) order |
| Venue | A place where buyers and sellers trade |
| Broker | A firm that is allowed to trade on an exchange |
| Market order | Trade now at the best price available |
| Limit order | Trade only at this price or better |
| Quote | The current buy and sell prices |
| Stale | Old, no longer correct |
| FIX | The standard message language of trading |
| Sequence number | A message counter, to spot gaps and repeats |
| Execution report | A message saying what happened to an order |
| Idempotent | Safe to receive twice with the same result |

## The financial crisis

### Year 3, month 1: launch week

In year 3, ApexWealth & Trade launches trading. It offers US shares in the app, with fractional shares ("buy $50 of NorthPeak"). It offers Indian shares through a broker partner, and FIX connections for institutional (professional) clients. The first of these is ApexWealth's own **Apex Balanced Growth Fund**.

**Vikram**, head of trading technology, has prepared for eleven months. Load tests passed at five times the expected volume. Every broker's certification script (a test: "send this order, expect this reply") passed. On Monday, **Rajesh** buys the first share himself.

Tuesday is the day it all goes wrong, in four different ways. Three of them come before lunch.

At 09:40 on Tuesday, Vikram stands behind the trading desk with a coffee he has not touched. Four dashboards are all green. Order volume is twice Monday's. The app's price tiles keep changing quickly, like an airport departures board. "Boring is good," he tells you. "Boring is what we built for."

Two minutes later, one tile stops changing. Nobody notices, because a price that does not move looks exactly like a price that is fine.

### 09:42: four seconds of a price that wasn't there

At 09:41 ET a news headline appears: the made-up **NorthPeak Industries (NPKIND)** raises its profit forecast for the year. NPKIND starts rising.

At 09:42:07, the network connection between ApexWealth's feed handler (the program that reads prices) and its data vendor stops delivering data. It does not disconnect. It just goes silent.

The feed handler's heartbeat timeout is 30 seconds (how long it waits before worrying), so nothing notices. The last NPKIND quote, a selling (ask) price of **$41.20**, stays in the price cache with nothing to replace it.

The app keeps showing it next to a small green "Live" dot.

The data comes back at 09:42:11. In those 4.1 seconds, 112 retail (ordinary) customers tap **Buy** on NPKIND with a market order, each seeing $41.20. The orders reach the market just as the data catches up. They fill at an average of **$41.95**.

| Customer view | What happened |
|---|---|
| Screen showed ask $41.20 | Real ask was moving through $41.60 to $42.10 |
| Bought $1,000 "worth", expecting 24.27 shares | Received 23.84 shares at $41.95 |
| Expected cost of 100 shares: $4,120.00 | Actual cost: $4,195.00, $75.00 more |

One of the 112 customers writes to support: "I pressed Buy at 41.20. Why did I pay 41.95?"

The exchange handled every order correctly. The price was real. What was wrong was the **picture** ApexWealth showed on screen. The pre-trade price check was also wrong: it compared each order with the same old $41.20 and saw nothing strange.

### 10:14: the deployment that replayed the morning

At 10:14 a normal deployment (software release) restarts the institutional FIX gateway. A contractor built it in the rush to launch. It keeps its sequence numbers **in memory**, because that was faster in the load test. Nobody wrote down why this mattered.

It restarts expecting the client's next message to be number 1. The client's system logs on with number **4,813**. Following the FIX rules exactly, the gateway sends a **ResendRequest** for the "missing" 4,812 messages.

The client, also following the rules, resends the morning's messages marked **PossDupFlag = Y** ("you may already have this"). These include 46 **NewOrderSingle** (new order) messages for orders already accepted and often filled.

The order system identifies orders by its own internal ID and never checks the client's **ClOrdID**. So it creates 46 new orders. Vikram uses the institutional kill switch (emergency stop) at 10:19.

Before that, **31** of the orders have traded a second time: **92,400 shares** across nine companies, about **$3.8 million** of buying nobody asked for.

```mermaid
timeline
  title Year 3, month 1, launch Tuesday, times in ET
  section Morning
    09.41 : NPKIND guidance headline
    09.42 : Feed silent for 4.1 seconds, 112 market orders priced off a stale ask
    10.14 : FIX gateway restarts with an empty in-memory sequence store
    10.15 : ResendRequest, client resends 46 orders with PossDup Y
    10.19 : Kill switch, 31 duplicates already executed
  section Midday
    11.30 : Fund parent order for 60000 NPKIND sliced by the algo
    11.34 : Parent shows Filled after the first child fills
    11.52 : Parent shows Rejected after a child is rejected, the order is re-sent
  section Evening
    16.00 : Close
    18.30 : Reconciliation against broker drop copies finds 1140 breaks
    21.00 : Incident review opens
```

*Four separate failures with one root cause: the system trusted that each message meant what it seemed to mean.*

### 11:30: the parent order that took its child's status

At 11:30 **Anita**'s team sends a rebalancing order for the fund: buy **60,000 NPKIND** with a VWAP algorithm. VWAP means volume-weighted average price: spread the buying in line with market volume, so you do not push the price.

One trading service, **TradeCore**, holds the fund's order *and* cuts it into child orders, all in one table with one status column. When the first 2,000-share child fills at 11:34, a database join on a shared reference updates the parent's row too.

Anita's screen says **Filled**. "Sixty thousand shares in four minutes?" says Anita. "That was easy." At 11:52 a broker rejects another child, and the parent says **Rejected**. Anita's trader reasonably sends the order again, while the algorithm keeps working on the first one.

By the end of the day the fund has bought **104,000 NPKIND** instead of 60,000. This also breaks the fund's limit on one company from [Chapter 6](#fin-rebalancing-risk).

### 18:30: the fills that never arrived

At 18:30, **Pankaj**, who runs operations and reconciliation (matching records), compares positions with the brokers' **drop copies**. A drop copy is a second, read-only stream of every execution report, for an independent record. He finds **1,140 breaks** (mismatches): shares the broker says a customer owns but ApexWealth's books do not, or the opposite.

```mermaid
pie title The 1,140 position breaks on launch Tuesday, by cause
  "Partial fill, then cancelled, never booked" : 806
  "Partial fill, then expired at the close, never booked" : 219
  "Duplicate fill booked twice from a PossDup resend" : 63
  "Fill arriving during PendingCancel, discarded" : 52
```

*Almost 90% of the breaks came from one bug: the execution report handler only recorded a trade when the order became fully filled.*

The handler looked at **OrdStatus** and recorded the whole quantity when it became **Filled**. An order that filled 300 of 1,000 shares and was then cancelled ended as **Canceled**, so its 300 shares were never recorded. Another 52 fills arrived while a cancel was still on its way, and were thrown away.

"Nobody stole these shares," says Pankaj. "We just never wrote them down."

### The incident review

At 21:00 Vikram opens the review. **Prakash**, the Chief Risk Officer, asks: "How many customers hold positions we can't see? What would this have cost on a volatile day?" **Rekha**, head of compliance, has a question too. She asks if the 112 NPKIND customers were treated fairly and what must be reported.

**Seema** has the cost: **$27,300** to undo the duplicate institutional buying, and **$41,880** to repay the 112 NPKIND customers the gap between shown and filled prices. (All amounts are illustrative.)

Seema's repayment figure uses the numbers on this page.

- The 112 orders bought **55,840 shares** in total (illustrative; a few large orders made up much of it).
- Each share cost $41.95 − $41.20 = **$0.75** more than the price on screen.
- 55,840 × $0.75 = **$41,880**.

The duplicate buying is a different sum. Selling 92,400 unwanted shares cost about $0.30 each in price moves and fees, roughly **$27,300**.

> **Mini-challenge:** the client's system resent 46 NewOrderSingle messages, all marked PossDupFlag = Y. Only 31 traded a second time. Which single check, in which system, would have stopped all 46?

<details><summary>Answer</summary>

A lookup in the **OMS** on the client's SenderCompID (the client's FIX name) plus **ClOrdID** plus trade date, before creating anything. All 46 ClOrdIDs were already known. Saving sequence numbers safely in the gateway would have stopped the resend.

But the ClOrdID check protects the money whatever the session layer does. The other 15 had just not reached the market before the kill switch.

</details>

Vikram says what needs to be said first: "The contractor who built the gateway did what our load test rewarded. The developer who wrote the handler built what the certification script tested, and the script only had full fills. The system let all of this through. We're here to fix the system."

**You** are asked to lead the fix. Your first slide has four lines:

1. **Separate what was asked for from how it is being done.** OMS and EMS become two systems with two state machines, linked only by IDs.
2. **Record every execution, not every status.** Only ExecType F with LastQty and LastPx (size and price of this fill), deduplicated by ExecID, moves a position.
3. **Make every incoming order idempotent on ClOrdID**, and keep FIX sequence numbers on durable storage (it survives a restart).
4. **Treat price freshness as data.** Every price carries its age. An old price is shown as old, and order entry knows the difference.

## How the business actually works

From outside, it's one button. Behind it, an order goes from hand to hand, and every hand can lose it or take it twice. **FIX** is the standard message language that these hands speak.

### Two kinds of customer, two kinds of flow

**The everyday example:** a city has taxis and freight trains. A taxi takes one passenger a short way, right now, and a two-minute wait is a failure. A freight train carries a thousand tonnes across the country.

What matters is that it arrives complete and cheaply, not that it leaves this second. Build one road for both, and either the taxis are slow or the freight train comes off the road.

Start with who sends orders, because it decides almost everything else. For example, five seconds are long for a person with a phone. For a fund that buys until 16:00, they're nothing.

- A **retail** order comes from a person using the app. It is small, often a market order, sometimes fractional, and expects an answer in under a second.
- An **institutional** order comes from a professional investor, such as a fund or pension scheme. It is large, usually a limit order or an algorithm, and may take hours. A good average price matters much more than speed.

| | Retail flow | Institutional flow |
|---|---|---|
| Who | People on the app | Funds, pension schemes, ApexWealth's own funds |
| Typical size | $50 to $5,000; 0.5 to 100 shares | 10,000 to 500,000 shares |
| How it arrives | HTTPS from the app to ApexWealth's API | FIX session from the client's OMS |
| Typical order type | Market, or limit near the current price | Limit, or an algorithm such as VWAP or TWAP |
| Fractional shares | Yes, in the US | No |
| What "good" means | Fast, fair, close to the price on screen | Low market impact, good average price |
| Time to complete | Milliseconds to seconds | Minutes to days |
| Post-trade | Settles into the customer's account | Allocated across sub-accounts, then confirmed and affirmed ([Chapter 9](#fin-risk-settlement)) |

A worked example, the same day for each:

- **A retail customer in New Jersey** buys **$500 of NPKIND** when the ask is $41.24.
  - That is 500 ÷ 41.24 = **12.124151** shares.
  - The 12 whole shares can go to market as an **odd lot** (fewer than 100 shares). How round lots are defined is changing under the SEC's 2024 amendments, so check the current rules.
  - The fraction, 0.124151 shares worth $5.12, cannot go to an exchange at all. ApexWealth fills it from its own stock, or matches it against another customer's fractional sell in its **internal crossing engine**, explained in [Chapter 8](#fin-matching-engine).
- **A retail customer in Pune** buys **40 shares** of a made-up NSE-listed company, **Sahyadri Agritech**, with a limit of **₹612.50**.
  - That is at most 40 × ₹612.50 = **₹24,500.00** before charges.
  - It goes to NSE through ApexWealth's Indian broker partner.
  - ApexWealth does not match Indian orders internally or offer fractional Indian shares. The design sends every Indian order to the exchange. Anything else needs a check against current SEBI rules.
- **The Apex Balanced Growth Fund** buys **60,000 NPKIND** with a VWAP algorithm from 11:30 to 16:00.
  - At an average of $41.30 that is **$2,478,000**.
  - If the market trades 6 million NPKIND in that time, the algorithm aims to be about 1% of the volume in every slice.

> **Aha!** Retail flow is many small, fast orders that each need one answer. Institutional flow is a few big, slow orders that each need *hundreds* of answers, one per child order and one per fill. A platform built for one shape breaks on the other.

> **Boundary check:** "retail is small" is usual, not a rule. A rich retail customer can send a $400,000 market order. A small institution can send 200 shares. Route by the order's **size and type**, not by where it came from. Otherwise a large retail market order will eat through all the prices, like a fund that forgot its algorithm.

**Edge cases and exceptions:**

- **Notional orders** (orders by money amount). "Buy $500 of NPKIND" has no share quantity until a price is known. The OMS must fix the quantity at execution and record the price it used. Otherwise the customer's confirmation cannot be rebuilt.
- **Fractional sells.** A customer selling 0.124151 shares can only be filled internally. If there is no buyer, ApexWealth buys it into its own stock. That makes ApexWealth a principal (trading for itself) in that trade, with the disclosures that requires; check the current rules.

> **Mini-challenge:** the customer in New Jersey buys **$500 of NPKIND**, but when the order executes the ask is $41.30, not $41.24. How many shares do they get?

<details><summary>Answer</summary>

$500 ÷ $41.30 = **12.106537** shares. It is rounded down to six decimal places, so the cost never goes over $500. That is 12 whole shares to market and 0.106537 matched internally. The dollar amount was fixed; the quantity changed with the price.

</details>

### OMS, EMS, SOR, brokers and venues

Here is the full restaurant comparison.

- The **front desk** (OMS) writes down what each diner ordered, checks they can pay and tells them when it is ready.
- The **kitchen** (EMS) decides how to cook it: one big pot or several pans, now or in groups.
- The **runner** (SOR) knows which supplier has the freshest ingredients today at the best price.
- The **suppliers** are venues. Some sell only to trade accounts, which is what brokers are.

But in a restaurant, a burnt dish is just cooked again. In trading, a child order that is rejected or half done has already changed the world, because some shares really traded. The kitchen cannot start clean. It can only report exactly what happened.

| System | Owns | Answers the question | State it keeps | Who looks at it |
|---|---|---|---|---|
| **OMS** | The customer's order, compliance checks, positions, allocations | "What did the customer ask for, and how much is done?" | Parent orders, fills booked, positions | Customers, portfolio managers, operations, compliance |
| **EMS** | Execution strategy, algorithms, child orders | "How do we work this order in the market?" | Child orders, schedules, market data snapshots | Traders, the algo engine |
| **SOR** | Venue choice per child order | "Where should these 300 shares go right now?" | Venue quotes, fees, fill rates | Nobody directly; it's automatic |
| **FIX gateway** | Sessions with brokers and clients | "Did that message arrive, once, in order?" | Sequence numbers, message store | Operations |
| **Broker** | Exchange membership, clearing, risk | "Can this firm send this order to this exchange?" | Their own OMS | ApexWealth's operations |
| **Venue** | Matching buyers and sellers | "Who trades with whom, at what price?" | The order book | Everyone, through market data |

One rule would have stopped the 11:30 disaster. **The OMS owns parent orders, the EMS owns child orders, and neither ever writes the other's state.** The EMS reports progress to the OMS as fills, each with its own ID.

The OMS works out the parent's state from its own rules. A rejected child is the EMS's problem, to retry or escalate. It is never the parent's status.

```mermaid
flowchart LR
  subgraph clients["Order sources"]
    App["Retail app<br/>HTTPS"]
    Inst["Institutional client<br/>FIX in"]
    Robo["Robo rebalancer<br/>internal API"]
  end
  subgraph oms["OMS: what was asked"]
    Parent["Parent order<br/>state machine"]
    Pos["Positions and<br/>buying power"]
  end
  subgraph ems["EMS: how to do it"]
    Algo["Algo engine<br/>VWAP, TWAP"]
    Router["Smart order router"]
  end
  Cross["Internal crossing engine<br/>fractional and odd lots"]
  BrokerUS["US executing broker<br/>FIX out"]
  BrokerIN["India broker partner<br/>FIX out"]
  App --> Parent
  Inst --> Parent
  Robo --> Parent
  Parent -->|"parent order"| Algo
  Algo -->|"child orders"| Router
  Router --> Cross
  Router --> BrokerUS
  Router --> BrokerIN
  Pos --- Parent
```

*Orders go only one way along the arrows. Fills come back the same way, each with an ID the OMS can use to remove duplicates.*

**Retail orders also go through the EMS**, though most have only one child. Every order is treated the same way (one parent, one or more children). So there is exactly one piece of code that records fills, and institutional orders test it heavily every day.

> **Boundary check:** separating OMS and EMS stops one system overwriting the other's state. It does not stop a person sending again an order the OMS still shows as working. For that, the OMS must show the parent's true progress (CumQty filled so far, LeavesQty still open, children working). It must also warn about a very similar order for the same account and instrument. For example, a second order for 60,000 NPKIND on the same day should make the screen ask: again?

**Edge cases and exceptions:**

- **The algorithm finishes early.** A VWAP that has bought 60,000 shares by 14:00 must stop. The EMS reports "done for the day", and the OMS marks the parent Filled from CumQty, not just because the EMS says so.
- **A child the OMS has never heard of.** If the EMS retries a timed-out child with a new ClOrdID, both children may fill. Record every child against its parent before sending it. The EMS must keep the total of open child quantities at or below the parent's LeavesQty.

> **Mini-challenge:** at 11:52, after the fix, a broker rejects one of the fund's 2,000-share child orders. What does Anita's screen show for the parent?

<details><summary>Answer</summary>

The same as before: **PartiallyFilled**, with the same CumQty and LeavesQty, because a rejected child changes neither. The EMS retries the 2,000 shares by another route or passes it to the trader. Nothing on screen says "rejected", so nobody has a reason to send again.

</details>

#### What the smart order router weighs

**In plain English:** the SOR is a navigation system for orders. It knows every road (venue), the toll on each (fee), today's traffic (shown size and fill rates) and the law (never pass a better protected price).

When a child order of 300 NPKIND is ready, the SOR looks at every venue it can reach and asks:

- where is the best price?
- how much is available there?
- what does it cost to trade there?
- how likely is the order to fill?

In the US it must also follow the **Order Protection Rule** (Regulation NMS Rule 611). It stops you trading at a worse price when a better protected price is shown elsewhere. The rule is still in force.

The SEC only **proposed** removing it on 11 June 2026, and no final decision has been found, so check the current rules.

Best execution (getting the client a good deal) is the duty behind all this. FINRA Rule 5310 requires "reasonable diligence to ascertain the best market". It weighs the market's nature, the order's size and type, the markets checked, how reachable the quotes are and the order's terms.

The SOR is where those words become code. Rekha looks there first when a customer complains.

| Factor | Example for 300 NPKIND buy | Weight in ApexWealth's SOR |
|---|---|---|
| Price | Venue A ask $41.24, venue B ask $41.25 | Highest: never send to a worse shown price |
| Size available | A shows 200, B shows 1,000 | Split: 200 to A, 100 to B |
| Fee | Taker fee (for taking a shown order) differs by venue (illustrative) | Used only to break ties, never above price |
| Fill probability | A's shown size often disappears | Learnt from history, reviewed monthly |
| Latency (delay) | The broker path to A is slower | Matters for retail market orders |
| Internal cross | A matching customer sell exists at or inside the best bid and offer | Preferred for fractions and odd lots, only at a price at least as good as the market |

> **Watch out!** An SOR that puts fees above price fails best execution. Fees are real money to the firm, but the duty is to the customer. Keep the scoring order in code that compliance can review, and log every decision with the quotes it saw.

> **Boundary check:** best execution is judged over many orders, not one order with hindsight. A routing choice that was reasonable with the quotes available can be defended, even if the price moved a millisecond later. A choice made on an **old** quote cannot. That is why the SOR reads the price's status as well as the price.

> **Mini-challenge:** venue A shows 200 at $41.24. Venue B shows 1,000 at $41.25 with a lower fee. Compliance asks why 200 went to A. What is the answer, and what must the log contain?

<details><summary>Answer</summary>

A had the better shown price, and price comes before fees in the scoring order. Skipping A for B would also trade through a protected quote. The log needs the quotes from both venues with their times and statuses, the score for each venue and the split chosen (200 to A, 100 to B).

</details>

### The order lifecycle across systems

Follow one retail order from the tap to the recorded fill. The customer in New Jersey buys 20 NPKIND with a limit of $41.30. (These are whole shares, so it can go to market.)

```mermaid
sequenceDiagram
  participant C as Customer app
  participant API as Order API
  participant OMS as OMS
  participant Risk as Pre-trade risk
  participant EMS as EMS and SOR
  participant GW as FIX gateway
  participant BR as US broker
  participant V as Exchange
  participant L as Ledger
  C->>API: POST /orders, idempotency key k-7f3a, buy 20 NPKIND limit 41.30
  API->>OMS: create parent P-1001 if k-7f3a is new
  OMS->>Risk: buying power 20 x 41.30 = 826.00, price collar against a FRESH quote
  Risk-->>OMS: pass, hold 826.00
  OMS-->>C: 202 Accepted, status PendingNew
  OMS->>EMS: work P-1001
  EMS->>GW: child C-1001-1, ClOrdID APX-C-1001-1
  GW->>BR: 35=D NewOrderSingle
  BR->>V: native order
  V-->>BR: accepted
  BR-->>GW: 35=8 ExecType 0 New
  V-->>BR: trade 20 at 41.26
  BR-->>GW: 35=8 ExecType F, LastQty 20, LastPx 41.26, ExecID E-88
  GW->>EMS: child fill E-88
  EMS->>OMS: fill E-88 for P-1001, 20 at 41.26
  OMS->>L: post trade 825.20, release hold of 0.80
  OMS-->>C: push notification, Filled 20 at 41.26
```

*Every arrow back up the chain carries the same execution ID, E-88. Every step uses it to remove duplicates.*

**Edge cases and exceptions:**

- **A fill before the acknowledgement** (the "I got it" reply). Messages can overtake each other between systems. The state machine allows PendingNew → PartiallyFilled, so an early ExecType F is recorded, not rejected.
- **The 202 that never arrived** (the "Accepted" reply). If the app times out before seeing it, it retries with the same idempotency key, k-7f3a. It gets P-1001's current state back, not a second order.
- **A limit buy filled below the limit.** That is normal and good for the customer; the hold (reserved money) for the difference is released. A fill **above** a buy limit is a broker error. Record it, flag it and raise it with the broker.

**Pankaj:** "The customer taps, sees nothing and taps again. Do we have two orders now?"

**Vikram:** "No. The app sends the same key, so we answer with the first order."

Here is the money at each step, for that one order:

| Step | Amount | Where it lives |
|---|---|---|
| Buying power hold at order entry | 20 × $41.30 = **$826.00** | OMS hold, against wallet cash |
| Fill | 20 × $41.26 = **$825.20** | Execution, then ledger |
| Hold released | $826.00 − $825.20 = **$0.80** | Back to available cash |
| Settlement | $825.20 moves on T+1 | Ledger and broker ([Chapter 9](#fin-risk-settlement)) |

The ledger entries on trade date, simplified (the full list of accounts is in [Chapter 2](#fin-ledger)):

| Account | Debit | Credit |
|---|---|---|
| Customer securities position, NPKIND (at cost) | $825.20 | |
| Customer cash, pending settlement | | $825.20 |

> **Boundary check:** the hold is sized from the limit price, so it always covers a limit buy. A **market** buy has no limit. So the hold comes from a collar (the latest fresh price plus a margin) and can still be too small in a fast market. [Chapter 9](#fin-risk-settlement/h-part-a-pre-trade-risk) designs the collars and what happens when a fill goes past them.

### Where the internal crossing engine fits

Fractional shares cannot go to an exchange. So ApexWealth runs an **internal crossing engine** (its own matching system). There, one customer's fractional or odd-lot order can meet another's, and any rest is filled from ApexWealth's own stock.

**Rekha:** "So we're a little exchange now, and we make our own prices?"

**Vikram:** "No. We never make a price. We only borrow the market's."

**Rekha:** "And if the borrowed price is old?"

**Vikram:** "Then on every match, one of our customers pays too much. So the engine has to stop."

The engine matches **at or inside the national best bid and offer** (NBBO, the best buy and sell prices across all exchanges). That is why an old NBBO is so dangerous there.

Whether such a system falls under Regulation ATS (rules for alternative trading systems) is a legal question; check the current rules for your own. [Chapter 8](#fin-matching-engine) explains it.

**The everyday example:** a swap shelf in your neighbourhood. You need half a bag of flour and a neighbour has half a bag spare. You swap at the supermarket's price, and both of you skip the trip.

The shelf never makes up a price; it uses the supermarket's. If the supermarket's price tag is out of date, every swap is unfair to someone.

> **Boundary check:** matching at or inside the NBBO is fair only if the NBBO is current. On an old or late price, the crossing engine stops and sends orders outside (see the status table below). It also never matches Indian orders: every one of those goes to the exchange.

> **Mini-challenge:** at 09:31:30 one customer buys 0.4 NPKIND and another sells 0.4. The NBBO is $41.20 bid and $41.24 ask, both fresh. At what price would a midpoint cross fill, and who gains?

<details><summary>Answer</summary>

At the mid (middle price), **$41.22**. The buyer pays $0.02 a share less than the ask. The seller gets $0.02 more than the bid.

On 0.4 shares that is under a cent each, but it is never worse than the market. Whether ApexWealth matches at the mid or another price inside the spread is a policy it must disclose; [Chapter 8](#fin-matching-engine) covers it.

</details>

### Market data: the prices everyone reads

Every system above reads prices: to show them, check buying power, route, match and set collars (price limits). If prices are old, every one of those decisions is wrong, and none of them raises an error. For example, the price check at 09:42 compared an old price with itself and was happy.

#### The order book, at three levels of detail

Picture a market stall with two queues. On the left, buyers hold up cards: "I'll pay $41.20 for 200". On the right, sellers: "I'll sell 300 at $41.24".

The highest buyer's price is the **bid**. The lowest seller's price is the **ask** (or offer). The gap between them is the **spread**.

That is the **order book**, and market data is how you see it from outside.

Here is NPKIND's book at 09:31:30, the same book that [Chapter 8](#fin-matching-engine) will match against:

| Side | Price | Orders in queue (time order) | Total at level |
|---|---|---|---|
| Ask | $41.30 | a5: 2,000 | 2,000 |
| Ask | $41.27 | a4: 1,000 | 1,000 |
| Ask | $41.25 | a2: 200, a3: 300 | 500 |
| Ask | **$41.24** | a1: 300 | **300** |
| Bid | **$41.20** | b1: 200, b2: 200 | **400** |
| Bid | $41.19 | b3: 700 | 700 |
| Bid | $41.15 | b4: 1,500 | 1,500 |

The same book seen through the three standard levels of market data:

| Level | What you get | NPKIND example | Who needs it |
|---|---|---|---|
| **L1** (top of book) | Best bid and ask with sizes, plus last trade | Bid $41.20 × 400, ask $41.24 × 300, last $41.22 × 100 | The app, buying power, collars |
| **L2** (depth by price) | Total size at each price level, several levels deep | The "Total at level" column above | The SOR, the algo engine, slippage estimates |
| **L3** (order by order) | Every individual order, with its ID and queue position | a2 and a3 separately, in arrival order | Market makers, queue-position models, matching engines |

Spread and mid, step by step:

- spread = $41.24 − $41.20 = **$0.04**;
- mid = ($41.20 + $41.24) ÷ 2 = **$41.22**;
- spread in basis points (hundredths of a per cent) of the mid = 0.04 ÷ 41.22 × 10,000 = **9.7 bps**.

> **Aha!** L1 tells you the price of the *next* share. L2 tells you the price of the *next thousand*. A retail customer buying 10 shares needs only L1. The fund buying 60,000 needs more.

> **Boundary check:** the shown book is not the whole market. Venues allow hidden and reserve orders (only partly shown), and other venues have their own books. So at some prices there is more than you see. At others, shown size disappears as you send orders to it. For example, the 1,000 shares at $41.27 are one single order, and its owner can take it back at any moment. Depth is an estimate of cost, never a quote.

> **Mini-challenge:** a customer sends a market order to buy **600** NPKIND into the book above, and nothing else changes. What do they pay on average?

<details><summary>Answer</summary>

They go up through the book:

- 300 from a1 at $41.24 ($12,372.00);
- 200 from a2 at $41.25 ($8,250.00);
- 100 from a3 at $41.25 ($4,125.00).

Total **$24,747.00**, average **$41.245**, half a cent above the best ask. L1 alone would have promised $41.24 for all 600.

</details>

#### Ticks and candles

A **tick** is one change: a new quote or a trade. On a busy news day, a popular US share can produce thousands of ticks a second across all venues. A **candle** (or bar) squeezes a period of trades into five numbers: **O**pen, **H**igh, **L**ow, **C**lose and **V**olume, so it is called **OHLCV**.

Six NPKIND trades between 09:31:00 and 09:32:00, by exchange timestamp:

| Time | Price | Shares | Price × shares |
|---|---|---|---|
| 09:31:02.114 | $41.22 | 100 | $4,122.00 |
| 09:31:09.870 | $41.24 | 300 | $12,372.00 |
| 09:31:15.003 | $41.19 | 200 | $8,238.00 |
| 09:31:28.551 | $41.25 | 500 | $20,625.00 |
| 09:31:41.207 | $41.27 | 150 | $6,190.50 |
| 09:31:55.640 | $41.23 | 250 | $10,307.50 |
| **Total** | | **1,500** | **$61,855.00** |

The 09:31 candle: **O $41.22, H $41.27, L $41.19, C $41.23, V 1,500**. The minute's VWAP is $61,855.00 ÷ 1,500 = **$41.2367**.

Three rules that keep candles honest:

1. **Group by exchange time, with half-open edges** (start included, end not). A trade at 09:31:59.990 that reaches you at 09:32:00.020 belongs to the 09:31 candle. One at exactly 09:32:00.000 starts the next.
2. **Not every trade moves the high and low.** Sale-condition codes in the SIP documents say which trades update high, low or last. Check the current versions instead of writing a fixed list into code.
3. **Candles get corrected.** Trades can be cancelled later, so closed bars must be able to be calculated again.

**The everyday example:** a cricket scorecard sums up an innings as runs, wickets, overs and top score, without every ball. It is useful, but if the umpire later reverses a decision, you must redo the scorecard from the ball-by-ball record. Candles are the scorecard; ticks are the ball-by-ball record.

**Edge cases and exceptions:**

- **Out-of-order arrival.** Trades from different venues reach you in a different order from exchange time. Sort by exchange time within the allowed delay; never by arrival time.
- **Empty minutes.** A quiet share may have no trades in a minute. Decide whether to publish no candle, or a flat one at the last price. Write it down and tell every user of the data.

> **Mini-challenge:** at 09:45 the 09:31:28.551 trade (500 at $41.25) is cancelled. What are the corrected 09:31 candle and VWAP?

<details><summary>Answer</summary>

O **$41.22**, H **$41.27**, L **$41.19**, C **$41.23**, V **1,000**. VWAP: ($61,855.00 − $20,625.00) ÷ 1,000 = **$41.23**. Only the volume and VWAP changed, which is easy to miss if you only look at the prices.

</details>

#### Conflation: when you can't keep up, keep the latest

During the NPKIND headline, the feed sent about 2,000 NPKIND quote updates a second. A phone can usefully show about four. If you queue the rest, it falls further behind every second.

**Conflation** means "for each symbol, keep only the newest value, and send it when the reader is ready". It is like a station departures board that only shows what is true now.

```mermaid
flowchart LR
  Feed["Vendor feed<br/>every tick"] --> Handler["Feed handler<br/>stamps receive time"]
  Handler --> Full["Full stream<br/>every tick, every trade"]
  Handler --> Latest["Latest-value table<br/>one slot per symbol"]
  Full --> Store["Tick store and candles"]
  Full --> Risk["Risk and SOR<br/>read latest from full"]
  Latest -->|"every 250 ms"| UI["App price stream"]
  Latest -->|"on demand"| Collar["Order entry collar"]
```

*Two paths from one feed: one that loses nothing, for anything that counts, and one that keeps only the latest, for anything a person looks at.*

What you may conflate, and what you never may:

| Consumer | Conflate? | Why |
|---|---|---|
| App price display | Yes, latest per symbol every 250 ms | People cannot read faster |
| Order entry collar | Yes, but read the *newest* value with its age | It needs the current price, not history |
| Candles and volume | **Never** | Every trade counts towards V and VWAP |
| Tick store for audit | **Never** | You must be able to show what you saw |
| L2 depth for the SOR | Per level, latest size | In-between sizes at a level do not matter; the levels do |

> **Watch out!** Conflation can hide old data if you are not careful. A conflated stream that sends "the latest value" every 250 ms will keep sending the same value for ever when the feed dies. Every conflated message must carry the **age** of the value inside it, not just a new send time.

> **Boundary check:** conflation drops in-between values on purpose. Anything that must see every change must read the complete (lossless) stream. Examples are a stop order that should trigger on a brief touch, a volume counter or a market abuse check. If a decision could differ depending on which ticks were skipped, it must not use the conflated path.

#### SIP versus direct feeds

In the US, each exchange publishes its own data. The **securities information processors (SIPs)**, run under the CTA and UTP plans (the industry agreements for these feeds), combine quotes and trades from every exchange into one stream.

They calculate the **national best bid and offer (NBBO)**. Exchanges also sell their own **direct feeds**. These usually arrive sooner (one step fewer) and can include the full depth.

| | SIP | Direct feeds |
|---|---|---|
| Coverage | All exchanges, consolidated | One exchange each |
| Depth | Top of book per exchange, NBBO, trades | Often full L2 or L3 |
| Speed | An extra consolidation hop | Faster, especially when colocated |
| You build | Nothing; the NBBO is computed for you | Your own consolidated book from many feeds |
| Typical user | Retail brokers, most displays, reference prices | Market makers, high-frequency firms, venues |
| ApexWealth uses it for | App display, crossing-engine reference, collars | Not used: the latency gain is meaningless from the cloud |

**The everyday example:** the SIP is the market page of the morning newspaper: everything in one place, a little later than the news itself. Direct feeds are like phoning each source yourself. It is faster with more detail, but now you must put the story together and sort out differences.

> **Boundary check:** "direct is faster" only matters if your own path is short. From a cloud region, the network delay is far bigger than the SIP's combining delay. So ApexWealth would add complexity and gain nothing. Many rules also use the SIP's NBBO as the official reference.

India works differently. NSE is the main venue for most popular shares, and ApexWealth gets its data through a licensed vendor. There is no SIP to combine feeds, but the same layers (L1, depth, trades) and the same old-data problems apply.

```mermaid
quadrantChart
  title Market data sources for ApexWealth, speed vs depth
  x-axis Slower to arrive --> Faster to arrive
  y-axis Top of book only --> Full depth
  quadrant-1 Professional speed and depth
  quadrant-2 Deep but delayed
  quadrant-3 Display only
  quadrant-4 Fast reference price
  SIP via vendor: [0.45, 0.2]
  Exchange direct L3 colocated: [0.95, 0.95]
  Exchange direct L2 via vendor: [0.6, 0.7]
  Delayed 15 minute data: [0.05, 0.15]
  NSE feed via vendor: [0.5, 0.55]
  Broker quote snapshot: [0.25, 0.1]
```

*ApexWealth is in the middle of the chart on purpose. It is not racing anyone. It needs prices that are correct and whose age it knows.*

#### Staleness detection: making age a first-class field

On launch Tuesday, the feed went silent and the cache kept serving its last value. The fix is not one timeout. It is three questions asked all the time, at three levels.

**In plain English:** a price is only useful if you know how old it is. The guard asks three things: "is the connection alive, is this share just quiet, and is the data arriving late?" It attaches the answer to every price.

**The everyday example:** a train driver's safety pedal. If the driver does not press it every few seconds, the train assumes something is wrong and brakes, however normal things look through the window. The feed's heartbeat is that press. No press means no trust, even if the last price looked fine.

**1. Is the feed alive?** Every feed sends a heartbeat at least once a second and numbers its messages. If there is no message of *any* kind for 500 ms, or a missing number is not recovered within 200 ms, every symbol on that feed becomes **stale**.

**2. Is this symbol quiet or stale?** A rarely traded share may not change for minutes. If the feed is alive, it is just **quiet**, and its last price is still the price. If the feed is dead, every symbol is stale, however recently it changed.

**3. Is the data late?** Each message carries the exchange's time. If the delay from exchange to receipt is over 250 ms in normal hours, the feed is **delayed**. In a moving market that is as dangerous as silence.

```mermaid
flowchart TB
  Start["Price requested<br/>for NPKIND"] --> SessionQ{"Is NPKIND in a<br/>trading session?"}
  SessionQ -->|"no, closed or halted"| Closed["Status: closed or halted<br/>show last close, block market orders"]
  SessionQ -->|"yes"| FeedQ{"Feed heartbeat<br/>within 500 ms?"}
  FeedQ -->|"no"| Stale["Status: stale<br/>grey price, block market orders"]
  FeedQ -->|"yes"| GapQ{"Sequence gaps<br/>recovered?"}
  GapQ -->|"no"| Stale
  GapQ -->|"yes"| LagQ{"Exchange to receive lag<br/>under 250 ms?"}
  LagQ -->|"no"| Delayed["Status: delayed<br/>show age, limit orders only"]
  LagQ -->|"yes"| Fresh["Status: fresh or quiet<br/>normal trading"]
```

*Every price ApexWealth shows or uses now has one of five statuses. The app, the collar, the SOR and the crossing engine each decide what they may do with each status.*

What each status allows:

| Status | App shows | Market orders | Limit orders | Crossing engine | Stop triggers |
|---|---|---|---|---|---|
| Fresh or quiet | Price, live | Allowed | Allowed | Crosses | Active |
| Delayed | Price with age, amber | Blocked | Allowed with warning | Routes out | Suspended |
| Stale | Price greyed with "as of 09:42:07" | Blocked | Allowed with warning | Routes out | Suspended |
| Halted | "Trading paused" | Queued or rejected per venue rules | Queued or rejected per venue rules | Stops | Suspended |
| Closed | Last close | Queued for the next session, with consent | Allowed if TIF permits | Stops | Suspended |

The limits are ApexWealth's own choices for normal hours, not industry standards. Adjust them for each session and feed, and write down why.

> **Boundary check:** the guard tells you the data is old. It cannot tell you the price now. Blocking market orders protects customers from an old picture. But a fresh price can still move between the check and the execution, which is what collars and limit prices are for. The staleness check is a gate, not a guarantee.

**Edge cases and exceptions:**

- **Clock skew (clocks that disagree).** The delay check compares the exchange's clock with yours. If your server clock is wrong by 300 ms, everything looks delayed (or, worse, early). Keep servers on a controlled time source and alert on a negative delay.
- **A live heartbeat over a dead channel.** Some vendors send heartbeats for each connection while one symbol channel inside it stops. Where the vendor gives sequence numbers per channel, track gaps per channel, not only per connection.
- **Halts are silent too.** A halted (paused) share stops updating for a good reason. The session calendar must learn about halts from the venue's status messages. Otherwise the guard calls a halt "stale", and the app says the wrong thing.

> **Mini-challenge:** replay 09:42 with the new guard. The last feed message arrives at 09:42:07.000 and the feed comes back at 09:42:11.100. From when is a market order on NPKIND rejected, and what does the app show?

<details><summary>Answer</summary>

From **09:42:07.500**, when 500 ms pass with no message of any kind. Market orders get "Price is Stale" and a suggestion to use a limit order. The price tile turns grey with "as of 09:42:07". Taps in the first half second still pass. That is why the collar in [Chapter 9](#fin-risk-settlement) is the second defence.

</details>

#### 23/5 trading: the day no longer has an end

US share trading now runs **23 hours a day, five days a week**. Under the SEC-approved CTA and UTP plan changes, from **Sunday 6 December 2026** the SIPs run from **9:00 p.m. ET Sunday to 8:00 p.m. ET Friday**, with a **one-hour maintenance break from 8:00 to 9:00 p.m.** each night.

This chapter was first written on 2 December, when this was still a plan. Press reports from launch week say overnight trading began that Sunday evening, with Nasdaq among the first exchanges (reported in the press, not from an SEC document).

Each exchange still needs its own SEC approval to trade overnight, and not every venue joined at launch, so check each venue's notices.

The LULD plan (limit up, limit down: limits on how far a price may move) adds **20% overnight price bands**. They are fixed bands from 9:00 p.m. to 4:00 a.m. ET.

```mermaid
gantt
  title One weekday in US equities under the 23/5 schedule, ET
  dateFormat HH:mm
  axisFormat %H:%M
  section SIP data
  Overnight session continues : night1, 00:00, 04:00
  Early session : pre, 04:00, 09:30
  Regular session : reg, 09:30, 16:00
  Late session : post, 16:00, 20:00
  SIP maintenance gap : crit, gap, 20:00, 21:00
  Overnight session starts : night2, 21:00, 23:59
  section ApexWealth platform
  Overnight staleness thresholds : t1, 00:00, 04:00
  Regular staleness thresholds : t2, 09:30, 16:00
  Batch window moved here : crit, batch, 20:00, 21:00
```

*The early and late session times shown are the usual extended hours. Each venue sets its exact times, so check the current rules. Only the 8 to 9 p.m. break is a real silent period each night.*

What 23/5 changes for the platform:

- **Silence at 8 p.m. is now normal**, so the staleness guard needs the session calendar.
- **Few people trade overnight.** Limits need overnight values, and overnight market orders need a closer look ([Chapter 9](#fin-risk-settlement)).
- **The end-of-day job has no quiet time.** It runs in the one-hour gap or all the time.
- **"DAY" needs a definition.** Does a DAY order placed at 22:00 Sunday end at 16:00 or 20:00 on Monday? Take it from each venue's rules; never assume.
- **FIX sessions no longer reset every night.** Many partners move to weekly sessions; agree this with each one.

> **Boundary check:** "23/5" does not mean "every share, every venue, every hour". Venues joined on different dates, few people trade overnight, and holidays still close the market. The platform's calendar must be per venue and per symbol, loaded from the venues' own notices.

### FIX: the language of orders

#### What FIX looks like

FIX (Financial Information eXchange) has been the common language between buy-side firms (investors), brokers and venues since the 1990s. The **FIX Trading Community** maintains it. In its classic form, **tag=value**, a message is a list of numbered fields.

They are separated by an invisible SOH character, written here as `|`. The example is split over four lines to fit the page; on the network it is one line:

```text
8=FIX.4.4|9=176|35=D|34=215|49=APEXWT|56=BRKUS|
52=(UTC send time)|11=APX-C-1001-1|1=APX-RETAIL-01|
55=NPKIND|54=1|38=1000|40=2|44=41.30|59=0|
60=(UTC transact time)|10=128|
```

**The everyday example:** a customs form with numbered boxes. Box 11 is always "your reference", box 55 always "the goods", box 38 always "how many". The form is ugly, but every border post in the world knows where to look.

Read it as:

- FIX.4.4, message type **D** (NewOrderSingle);
- number 215, from APEXWT to BRKUS;
- client order ID APX-C-1001-1;
- buy (54=1) 1,000 NPKIND, limit (40=2) at $41.30, DAY (59=0).

Tags 9 (body length) and 10 (checksum, an error check) hold illustrative values.

**FIX Latest** (FIX 5.0 SP2 plus extension packs) can run over FIXT.1.1 or the FIX4 session profile. ApexWealth's brokers offer **FIX 4.4**. The message types and tags in this chapter are the same in both.

#### The session layer: turning a socket into a ledger of messages

TCP (the basic internet connection protocol) keeps the order of data within one connection. But connections drop, programs restart, and a message can be half sent at that moment. FIX's session layer adds what TCP cannot: **every message ever sent on a session has a number, and both sides remember the numbers after reconnecting.**

Think of numbered pages in a fax. If page 7 arrives after page 5, you call the sender: "please send again from page 6". If page 4 arrives again marked "COPY", you check if you already filed page 4.

The session messages:

| MsgType | Name | What it does |
|---|---|---|
| A | Logon | Opens the session: who I am, heartbeat interval (tag 108), and optionally reset sequence numbers (tag 141) |
| 0 | Heartbeat | "I'm alive", sent when nothing else was sent for the heartbeat interval |
| 1 | TestRequest | "Are you alive?" Sent when nothing has arrived; the reply is a Heartbeat that repeats the TestReqID (tag 112) |
| 2 | ResendRequest | "Send me messages BeginSeqNo (7) to EndSeqNo (16) again"; EndSeqNo 0 means "up to the latest" |
| 4 | SequenceReset | With GapFillFlag (123) = Y: "skip to NewSeqNo (36), nothing in between is worth resending". Without it: an emergency reset |
| 5 | Logout | Closes the session cleanly |
| 3 | Reject | The session rejects a badly formed message: bad tag, wrong format, missing required field |

Each side applies these sequence number rules to every incoming message:

| Inbound MsgSeqNum (34) compared with expected | PossDupFlag (43) | What the receiver does |
|---|---|---|
| Equal | Any | Process it; expect the next number |
| Higher | Any | There is a gap: send ResendRequest for the missing numbers, and hold this one |
| Lower | Y | A resent copy of something already received: check OrigSendingTime (122), then usually ignore it at session level |
| Lower | N or absent | Serious error: the two sides disagree about history. Log out and call the other firm |

And these are the rules for answering a ResendRequest:

- **Application messages** (orders, execution reports) are sent again with their **original** sequence number, **PossDupFlag = Y** and **OrigSendingTime** set to the first send time.
- **Session messages** (heartbeats, test requests, logons) are never sent again. A SequenceReset with GapFillFlag = Y replaces them.
- **Old business messages may be gap-filled** (skipped) instead of sent again. An order from three hours ago probably should not be sent again. Whether to resend or gap-fill old orders is agreed with each partner in their **rules of engagement** (the agreed connection rules).

> **Boundary check:** the session layer promises that each side sees every message, in order, at least once. It does **not** promise exactly once, and it knows nothing about orders. Anything that moves money must still be idempotent on a business ID.

**Edge cases and exceptions:**

- **Two copies, one session.** A failover (switch to a backup) may start a second gateway while the first is still alive. Both send with the same sequence numbers, and the other side disconnects. Protect the store with a lease (a time-limited lock) and an epoch (a version number), as in [Leader election with a Blob lease, plus an epoch for fencing](#sd-coordination/h-leader-election-with-a-blob-lease-plus-an-epoch-for-fencing).
- **A ResendRequest you cannot answer.** If your store lost the messages, you can only gap-fill. Agree beforehand what happens to business messages that are gap-filled, so both sides check their orders instead of guessing.

> **Mini-challenge:** after the fix, the gateway expects incoming **4,813**, and the client logs on with **4,800** and no PossDupFlag. What should the gateway do?

<details><summary>Answer</summary>

A lower sequence number **without** PossDup is the serious case: the two sides disagree about history. The gateway logs out with a reason, and operations call the client. Accepting it could mean processing messages already processed. Asking for a resend makes no sense, because nothing is missing.

</details>

There is also **PossResend (97)**, a flag at the application level. It means "I'm sending this business message again with a **new** sequence number, because I'm not sure you got it the first time", usually after the sender restarts. Session rules cannot catch it, because the number is new. Only the business ID can.

> **Aha!** The 10:14 duplicates were not a protocol failure. Both FIX engines followed the rules. The gateway lost its memory, asked for history and got it, correctly marked as possible duplicates. The business layer ignored the mark. **Sequence numbers protect the connection. ClOrdID and ExecID protect the money.**

Here is the restart on launch Tuesday as it happened, and as it should have been handled:

```mermaid
sequenceDiagram
  participant Cl as Client FIX engine
  participant GW as ApexWealth gateway
  participant OMS as OMS
  Note over GW: restart at 10.14, in-memory store lost, expects 1
  Cl->>GW: 35=A Logon, 34=4813, 108=30
  GW->>GW: 4813 is higher than expected 1, gap detected
  GW->>Cl: 35=A Logon reply
  GW->>Cl: 35=2 ResendRequest, 7=1, 16=0
  Cl->>GW: 35=4 SequenceReset, 123=Y, 36=12, admin messages 1 to 11 gap-filled
  Cl->>GW: 35=D, 34=12, 43=Y, 122=09.31.04, 11=FND-77
  GW->>OMS: NewOrderSingle FND-77, PossDup Y
  alt launch Tuesday
    OMS->>OMS: new internal ID, no ClOrdID check
    OMS-->>GW: order created again
  else after the fix
    OMS->>OMS: lookup client APEXFND plus FND-77 plus trade date
    OMS-->>GW: already known, return current state
  end
  Cl->>GW: further resent messages up to 4812
  Cl->>GW: 35=D, 34=4813, new business resumes
```

*After the fix, the gateway's store is on durable disk, so a restart creates no gap. The OMS removes duplicates anyway, because one safety net is not enough.*

#### The application messages

| MsgType | Name | Direction at ApexWealth | Meaning |
|---|---|---|---|
| D | NewOrderSingle | Client to ApexWealth; ApexWealth to broker | A new order |
| F | OrderCancelRequest | Same | Cancel what is left |
| G | OrderCancelReplaceRequest | Same | Change quantity, price or other terms |
| 8 | ExecutionReport | Broker to ApexWealth; ApexWealth to client | Anything that happened to an order: accepted, filled, cancelled, replaced, rejected |
| 9 | OrderCancelReject | Same as 8 | A cancel or replace was refused, for example because the order already filled |
| 3 | Reject | Either way | Session level: the message itself was badly formed |
| j | BusinessMessageReject | Either way | The message was valid FIX, but the application cannot process it, for example an unsupported message type |

Notice the three different kinds of "no".

- A refused **new order** is an **ExecutionReport with ExecType 8**.
- A refused **cancel or replace** is an **OrderCancelReject (9)**, and the order continues unchanged.
- A **Reject (3)** or **BusinessMessageReject (j)** never became a business event at all.

On launch day, TradeCore treated all three as "order rejected".

> **Mini-challenge:** a customer cancels the 1,000-share order. The broker replies **35=9 OrderCancelReject**, because the order filled a millisecond earlier. What should the app tell them?

<details><summary>Answer</summary>

"Too late to cancel: your order filled", with the fill details from the ExecType F that arrived. The order is **Filled**, not "rejected". If it showed "rejected", the customer would think they have no shares, and some would buy again.

</details>

#### The key tags

The first table is checked against the FIX Latest Orchestra repository (the official machine-readable list). Check the second against it before you write any values into code.

| Tag | Name | Meaning |
|---|---|---|
| 11 | ClOrdID | The sender's ID for this order (or this version of it) |
| 37 | OrderID | The receiver's ID for the order |
| 17 | ExecID | Unique ID of this execution report |
| 54 | Side | 1 = Buy, 2 = Sell, 5 = SellShort |
| 38 | OrderQty | Total quantity ordered |
| 44 | Price | Limit price |
| 40 | OrdType | 1 = Market, 2 = Limit, 3 = Stop, 4 = StopLimit, P = Pegged |
| 59 | TimeInForce | 0 = Day, 1 = GTC, 3 = IOC, 4 = FOK, 6 = GTD |
| 14 | CumQty | Total filled so far |
| 151 | LeavesQty | Still open for execution |
| 6 | AvgPx | Average price of all fills so far |
| 39 | OrdStatus | Current state of the order |
| 150 | ExecType | What this report is about |

| Tag | Name | Meaning |
|---|---|---|
| 34 | MsgSeqNum | Session sequence number |
| 43 | PossDupFlag | Y = possible duplicate, resent with the original number |
| 97 | PossResend | Y = possibly sent before, with a new number |
| 122 | OrigSendingTime | Time of the original send, on resent messages |
| 41 | OrigClOrdID | The ClOrdID of the order being cancelled or replaced |
| 31 | LastPx | Price of this fill |
| 32 | LastQty | Quantity of this fill |
| 55 | Symbol | The instrument |
| 60 | TransactTime | When the business event happened |

#### ExecType versus OrdStatus

This pair caused 1,025 of launch day's 1,140 breaks. **ExecType is the headline** of the news ("order partly filled"). **OrdStatus is the state of the order** after it ("partly filled, still working"). Usually they agree. When they do not, it matters:

- A fill while a cancel is waiting has **ExecType F** and **OrdStatus 6** (PendingCancel). Launch-day code saw "being cancelled" and threw away a real trade.
- A replace after a partial fill has **ExecType 5** and **OrdStatus 1**. OrdStatus 5 (Replaced) is deprecated since FIX 4.3.
- A final cancel after partial fills has **ExecType 4**, **OrdStatus 4** and a **CumQty** above zero. Those shares were recorded when each ExecType F arrived.

**The everyday example:** a hospital ward. ExecType is the nurse's note on what just happened ("gave 5 mg at 10:02"). OrdStatus is the board above the bed ("stable, observation"). You could never work out the medicine given from the board; you add up the notes.

When several statuses are true at once, FIX sets an order of priority (PendingCancel wins over PartiallyFilled, for example). Use the table in the specification; do not invent one.

The values you will see on everyday orders:

| ExecType (150) | Meaning | Usual OrdStatus (39) after it |
|---|---|---|
| A | PendingNew | A PendingNew |
| 0 | New | 0 New |
| **F** | **Trade (a fill)** | 1 PartiallyFilled or 2 Filled, or 6 or E if a cancel or replace is pending |
| E | PendingReplace | E PendingReplace |
| 5 | Replaced | 0 New or 1 PartiallyFilled, **never rely on 5** |
| 6 | PendingCancel | 6 PendingCancel |
| 4 | Canceled | 4 Canceled |
| 8 | Rejected | 8 Rejected |
| C | Expired | C Expired |
| 3 | DoneForDay | 3 DoneForDay |
| G and H | TradeCorrect and TradeCancel | Recomputed from the corrected fills |

ExecType has no values 1 or 2. Older FIX versions used ExecType 1 and 2 for partial and full fills, and anything still sending them is older than FIX 4.4.

> **Interview tip:** "We book positions only from ExecType F, using LastQty and LastPx, deduplicated by ExecID. OrdStatus drives the screen, never the ledger." This one sentence shows you have run a trading system, not only read about one.

#### A partially filled order, message by message

The New Jersey customer's bigger order: buy **1,000 NPKIND, limit $41.30, DAY**. While it is open, the customer reduces it to 800 shares, then cancels the rest.

```mermaid
sequenceDiagram
  participant OMS as ApexWealth OMS and gateway
  participant BR as Broker
  OMS->>BR: 35=D, 11=APX-9-1, 38=1000, 44=41.30, 59=0
  BR-->>OMS: 35=8, 150=A, 39=A, 17=X1, 14=0, 151=1000
  BR-->>OMS: 35=8, 150=0, 39=0, 37=B-555, 17=X2, 14=0, 151=1000
  BR-->>OMS: 35=8, 150=F, 39=1, 17=X3, 32=300, 31=41.24, 14=300, 151=700, 6=41.24
  OMS->>BR: 35=G, 11=APX-9-2, 41=APX-9-1, 38=800, 44=41.30
  BR-->>OMS: 35=8, 150=E, 39=E, 17=X4, 11=APX-9-2
  BR-->>OMS: 35=8, 150=5, 39=1, 17=X5, 38=800, 14=300, 151=500
  BR-->>OMS: 35=8, 150=F, 39=1, 17=X6, 32=200, 31=41.25, 14=500, 151=300, 6=41.244
  OMS->>BR: 35=F, 11=APX-9-3, 41=APX-9-2
  BR-->>OMS: 35=8, 150=6, 39=6, 17=X7, 14=500, 151=300
  BR-->>OMS: 35=8, 150=F, 39=6, 17=X8, 32=100, 31=41.26, 14=600, 151=200
  BR-->>OMS: 35=8, 150=4, 39=4, 17=X9, 14=600, 151=0, 6=41.2467
  Note over OMS: book X3, X6 and X8 only, 600 shares, 24748.00
```

*Nine execution reports, three fills. Launch-day code recorded zero shares for this order, because its last status was Canceled.*

The sums the OMS must reproduce exactly:

| ExecID | ExecType | LastQty | LastPx | Value | CumQty | LeavesQty | AvgPx |
|---|---|---|---|---|---|---|---|
| X3 | F | 300 | $41.24 | $12,372.00 | 300 | 700 | $41.24 |
| X5 | 5 (replace to 800) | | | | 300 | 500 | $41.24 |
| X6 | F | 200 | $41.25 | $8,250.00 | 500 | 300 | $20,622.00 ÷ 500 = $41.244 |
| X8 | F (during PendingCancel) | 100 | $41.26 | $4,126.00 | 600 | 200 | $24,748.00 ÷ 600 = $41.2467 |
| X9 | 4 Canceled | | | | 600 | 0 | $41.2467 |

ApexWealth now runs three checks on every execution report:

1. **CumQty equals the total of LastQty for every ExecType F recorded for that order.** If not, a fill is missing or doubled. Raise a break at once; do not wait until 18:30.
2. **CumQty + LeavesQty = OrderQty** while the order is live. LeavesQty = 0 once it is done.
3. **AvgPx is calculated again from recorded fills** with `decimal`. It is compared with the broker's value, allowing a difference agreed with the broker (brokers round AvgPx differently).

Also notice the **ClOrdID chain**: APX-9-1, then APX-9-2 (the replace), then APX-9-3 (the cancel). Each points back through OrigClOrdID. The broker's OrderID, B-555, stays the same all the time. ApexWealth stores the whole chain, because any execution report may mention any of those ClOrdIDs.

> **Boundary check:** the three checks catch a missing or doubled fill on one order. They cannot catch an order ApexWealth does not know about (a child the EMS sent but never recorded). Only drop-copy reconciliation catches that: compare every execution the broker reports with every one you recorded.

**Edge cases and exceptions:**

- **Trade corrections.** An **ExecType G** changes a fill's price or quantity, and **H** cancels it. Both name the original ExecID in ExecRefID. Record them as changes to that fill, never as new trades.
- **Trades cancelled hours later (busted trades).** A venue can cancel trades after the close if the price was clearly wrong. Positions, the customer's statement and the ledger must all be able to undo a recorded fill.

> **Mini-challenge:** after X9, the broker sends **ExecType H** (TradeCancel) for **X6**. What are the order's new CumQty, value and AvgPx?

<details><summary>Answer</summary>

Remove 200 at $41.25. CumQty is **400**. Value is $24,748.00 − $8,250.00 = **$16,498.00**. AvgPx is $16,498.00 ÷ 400 = **$41.245**. The position falls by 200 shares, the ledger posts a reversal, and the order stays Cancelled.

</details>

#### SBE and FIXP: FIX in binary

Tag=value text is easy to read but slow to process. For links where speed matters, the FIX Trading Community publishes **Simple Binary Encoding (SBE)**, a compact binary format, and **FIXP**, a light session layer for any format.

- **SBE 1.0** is the Technical Standard. **SBE 2.0** is still a release candidate (not final) and does not work with 1.0 on the wire.
- **FIXP 1.0** is the Technical Standard, and 1.1 is a draft.

Many exchanges also use their own binary protocols, so check each venue's current documents.

ApexWealth's broker links stay on tag=value FIX 4.4. The time to read the text is tiny compared with a cloud network step. Binary formats are worth it inside one very fast system, which is why [Chapter 8](#fin-matching-engine)'s crossing engine uses them.

> **Boundary check:** a faster format saves microseconds of reading. It does not change the session rules: sequence numbers, resends and idempotency on ClOrdID and ExecID apply the same over FIXP. Changing format never fixes a duplicate order bug.

## Boundaries, compliance and anti-patterns

Most of these rules would have made launch Tuesday a boring day. Vikram would have finished his coffee.

> [!IMPORTANT]
> Record a trade from the fill message and ignore duplicates by its ExecID. The order status is only for screens.

### Hard domain rules

**Prakash:** "Thirteen rules. Which one do people break first?"

**Vikram:** "Number 2. A fill comes in after a cancel. It looks wrong, so somebody throws it away."

**Prakash:** "And then?"

**Vikram:** "Then the broker says that our customer owns shares, and we say no. And the broker is right."

1. **Positions move only on fills.** ExecType F records a trade using LastQty and LastPx; G (TradeCorrect) and H (TradeCancel) change one. OrdStatus never moves a position.
2. **A fill is a fact, whatever you think the order's state is.** Fills during PendingCancel or PendingReplace are normal. A fill after you believe the order is cancelled is a venue or broker error: record it, flag it and call the broker. Never throw it away.
3. **Every execution report is idempotent on broker plus ExecID.** Every incoming client order is idempotent on SenderCompID plus ClOrdID plus trade date. The same ClOrdID with *different* contents is a rejection, not a duplicate.
4. **The OMS owns parent state; the EMS owns child state.** They share IDs and fills, never status columns.
5. **FIX sequence stores are on durable storage, and each session runs in exactly one place.** Two gateway copies on one session damage sequence numbers faster than any bug. Never set reset-on-logon in production unless the other firm has agreed.
6. **Each new order, cancel and replace gets a new ClOrdID**, unique for at least the trading day, with OrigClOrdID linking the chain.
7. **Money and quantities are `decimal`.** Fractional US share quantities have a fixed number of decimals (ApexWealth uses six). Never `double`; [Chapter 2](#fin-ledger) gives the $14,000 reason.
8. **Every price carries its age and status.** No price is shown or used without them.
9. **No market order on a price that is not fresh.**
10. **Keep three times apart:** the exchange's event time, the time ApexWealth received the message, and TransactTime on the order. Store all three in UTC.
11. **A cancel is a request, not a fact.** The order is not cancelled until the execution report with ExecType 4 says so.
12. **CumQty greater than OrderQty is an overfill** (more filled than ordered). Stop the order and alert a person. Do not "correct" it in code.
13. **Compare with drop copies all day,** every five minutes, not once at 18:30.

### When to use which architecture

| Decision | Choose | When | Avoid |
|---|---|---|---|
| OMS and EMS | Two services with separate stores | Any platform with algorithms or child orders | One "TradeCore" with a shared status column |
| Buy or build the OMS | Buy, when you are a traditional asset manager | Standard workflows, regulatory reporting included | Building your own, unless trading *is* your product, as it is for ApexWealth |
| FIX engine | A proven library (QuickFIX/n) or a paid engine | Tag=value broker links | Your own parsers and session code |
| Gateway hosting | VMs or a Kubernetes StatefulSet with a persistent disk, one active and one standby | Long-lived sessions with durable stores | Auto-scaled stateless pods, where any pod may take a session |
| Execution events between services | Service Bus with sessions keyed by order ID | Order kept per order, duplicate detection on MessageId | Event Hubs, where order is kept per partition, not per order |
| Ticks and market data history | Event Hubs partitioned by symbol, with Capture | High volume, replay, many groups of readers | Service Bus, which is made for commands, not huge streams |
| Latest prices for the app | Azure Managed Redis, with age and status in every value | Shared cache that is mostly read | A cached value with no timestamp |
| Order and execution store | Azure SQL Database with unique constraints and ledger tables, or PostgreSQL | Strong consistency, audit | A document store without a unique rule on ExecID |

> **Mini-challenge:** a teammate proposes Event Hubs for execution reports "because it's faster", partitioned by symbol. What goes wrong for the fund's 60,000-share order?

<details><summary>Answer</summary>

Order is kept per partition, here per symbol, which happens to cover one order's fills. But:

- Event Hubs has no duplicate detection for each message;
- the reader must save its position (checkpoint) carefully;
- a busy share like NPKIND on a news day puts every order's fills into one partition.

Service Bus sessions keyed by order ID give first-in, first-out per order, locking and duplicate detection, which fills need. Keep Event Hubs for ticks.

</details>

> 🔗 **Deep dive:** keeping order per order with Service Bus sessions is in [Per-order ordering with Service Bus sessions](#messaging-delivery/h-4-per-order-ordering-with-service-bus-sessions). The idempotent consumer is in [The idempotent consumer with an EF Core inbox](#messaging-delivery/h-2-the-idempotent-consumer-with-an-ef-core-inbox). Running exactly one gateway per session needs leader election with fencing: [Leader election with a Blob lease, plus an epoch for fencing](#sd-coordination/h-leader-election-with-a-blob-lease-plus-an-epoch-for-fencing).

### Regulatory and risk boundaries

- **Best execution.** FINRA Rule 5310 in the US; the MiFID II Article 27 duty in the EU, where the RTS 28 report has been removed. Log every routing decision with the quotes it saw, so you can answer a complaint with evidence.
- **Order Protection Rule.** Regulation NMS Rule 611 is still in force (removal only proposed, June 2026). Check the current rules.
- **Market access.** SEC Rule 15c3-5 requires pre-trade financial and regulatory controls under the broker-dealer's "direct and exclusive control". ApexWealth's brokers use their own, and ApexWealth uses its own before sending; [Chapter 9](#fin-risk-settlement) designs them.
- **Records.** Orders, execution reports and routing decisions are official books and records. Cohasset Associates assessed Azure immutable Blob Storage with a **locked** time-based retention policy against SEC 17a-4(f), FINRA 4511 and CFTC 1.31(c)-(d). Rules for reporting the order audit trail (in the US, for example, the Consolidated Audit Trail) are outside this chapter; check the current rules.
- **India.** All Indian orders go to the exchange through a SEBI-registered broker partner. SEBI's rules for brokers, algorithm orders and retail API access change often. Check the current circulars before adding any automation for Indian retail customers.
- **Customer communication.** If a price is delayed, say so on screen. If an order type is not available because data is old, say why.

## Data model and state machine

Look at the keys of two tables: the one for fills, and the one for orders from clients. The second key would have stopped the replay of 10:14.

### The tables

```mermaid
erDiagram
  PARENT_ORDER ||--o{ CHILD_ORDER : "worked as"
  PARENT_ORDER ||--o| INBOUND_CLIENT_ORDER : "created from"
  PARENT_ORDER ||--o{ ORDER_EVENT : "history"
  CHILD_ORDER ||--o{ CL_ORD_ID_LINK : "identified by"
  CHILD_ORDER ||--o{ EXECUTION : "reported by"
  EXECUTION ||--o| PARENT_FILL : "booked as"
  PARENT_ORDER ||--o{ PARENT_FILL : "filled by"
  PARENT_ORDER {
    bigint parent_order_id PK
    bigint account_id
    varchar instrument_id
    char side
    char ord_type
    decimal limit_px
    decimal order_qty
    char time_in_force
    varchar state
    decimal cum_qty
    decimal cum_value
    int version
  }
  INBOUND_CLIENT_ORDER {
    varchar sender_comp_id PK
    varchar cl_ord_id PK
    date trade_date PK
    bigint parent_order_id FK
    binary request_hash
  }
  CHILD_ORDER {
    bigint child_order_id PK
    bigint parent_order_id FK
    varchar broker_id
    varchar venue
    varchar broker_order_id
    decimal order_qty
    varchar state
  }
  CL_ORD_ID_LINK {
    varchar cl_ord_id PK
    bigint child_order_id FK
    varchar orig_cl_ord_id
    varchar kind
  }
  EXECUTION {
    varchar broker_id PK
    varchar exec_id PK
    bigint child_order_id FK
    char exec_type
    char ord_status
    decimal last_qty
    decimal last_px
    decimal cum_qty
    decimal leaves_qty
    datetime2 transact_time
    datetime2 received_at
    bit poss_dup
  }
  PARENT_FILL {
    bigint parent_order_id FK
    varchar exec_ref PK
    decimal qty
    decimal px
  }
  ORDER_EVENT {
    bigint parent_order_id PK
    int event_seq PK
    varchar event_type
    nvarchar payload
  }
```

*The primary keys are the idempotency rules. EXECUTION's key means the same ExecID cannot be stored twice. INBOUND_CLIENT_ORDER's key means a repeated (PossDup) order cannot be created twice.*

Notes on the model:

- `instrument_id` is the security master's ID from [Chapter 4](#fin-security-master), never the ticker.
- `EXECUTION` is an **append-only ledger table** in Azure SQL Database. The database digest proves no row was changed.
- `ORDER_EVENT` is the history Rekha reads when a customer asks "what happened to my order?". Making it the main source of truth is event sourcing; the trade-offs are in [Event Sourcing](#dp-cqrs-event-sourcing/h-pattern-event-sourcing).

> **Mini-challenge:** a reviewer suggests using only `exec_id` as the primary key of `EXECUTION`, because "ExecIDs are unique". What can go wrong?

<details><summary>Answer</summary>

An ExecID is unique only within the broker that made it. Two brokers can both send "E-88". With a key on `exec_id` alone, the second broker's real fill would be dropped as a duplicate: a missing position, with no warning. The key must be broker plus ExecID.

</details>

### The order state machine

**Seema:** "The customer pressed Cancel. Why doesn't the order just go to Cancelled?"

**Vikram:** "Because the market may be faster. Until the broker says yes, a fill can still come in."

```mermaid
stateDiagram-v2
  [*] --> PendingNew: accepted by OMS, sent to market
  PendingNew --> New: ExecType 0
  PendingNew --> Rejected: ExecType 8
  PendingNew --> PartiallyFilled: ExecType F before the ack
  New --> PartiallyFilled: ExecType F, CumQty below OrderQty
  New --> Filled: ExecType F, CumQty equals OrderQty
  PartiallyFilled --> PartiallyFilled: ExecType F
  PartiallyFilled --> Filled: ExecType F, last shares
  New --> PendingCancel: cancel sent
  PartiallyFilled --> PendingCancel: cancel sent
  PendingCancel --> PendingCancel: ExecType F, still pending
  PendingCancel --> Cancelled: ExecType 4
  PendingCancel --> Filled: ExecType F, too late to cancel
  PendingCancel --> PartiallyFilled: cancel rejected, CumQty above 0
  PendingCancel --> New: cancel rejected, CumQty is 0
  New --> PendingReplace: replace sent
  PartiallyFilled --> PendingReplace: replace sent
  PendingReplace --> PartiallyFilled: ExecType 5 or replace rejected, CumQty above 0
  PendingReplace --> New: ExecType 5 or replace rejected, CumQty is 0
  PendingReplace --> Filled: ExecType F, last shares
  New --> Expired: time in force ends
  PartiallyFilled --> Expired: time in force ends
  Filled --> [*]
  Cancelled --> [*]
  Rejected --> [*]
  Expired --> [*]
```

*"Replaced" is an event, not a state: after ExecType 5 the order is New or PartiallyFilled again, with new terms. FIX spells the status Canceled. ApexWealth's own code uses Cancelled and converts it clearly.*

Two design choices make this state machine safe:

- **The part of the state driven by fills is calculated, not stored.** New, PartiallyFilled and Filled come from comparing CumQty with OrderQty. Only the waiting and final states are set by events. A bug cannot leave an order "Filled" with 300 of 1,000 shares done.
- **Allowed moves are a table, checked on every event.** An event may not be allowed in the current state (a second ExecType 0, a Replaced with no waiting replace). Such an event goes to a review queue. It does not silently change anything.

> **Boundary check:** the state machine is ApexWealth's view of the order, built from messages that can arrive late, twice or out of order. For example, it can still say "working" when the venue has already filled everything. It is not the venue's truth. When the two differ, the venue wins, and the drop copy is how you find out.

## C# and Azure implementation

Example 2 stops the replay of 10:14, and example 4 is for the silent feed at 09:42.

All code targets **.NET 10 (LTS)**. Library APIs are an outline only. Check the current docs.

### 1. The order aggregate: a deterministic state machine

The order object (aggregate) is a pure function: state plus event gives new state. No clock, no database, no randomness. So replaying the same events always gives the same order.

```csharp
using System.Collections.Immutable;

namespace ApexWealth.Trading.Orders;

public enum OrderSide : byte { Buy = 1, Sell = 2 }

public enum OrderState : byte
{
    PendingNew, New, PartiallyFilled, Filled,
    PendingCancel, PendingReplace, Cancelled, Rejected, Expired
}

// EventId is ExecID for execution reports, or "CXLREJ:" + ClOrdID for an OrderCancelReject.
public abstract record OrderEvent(string EventId);
public sealed record Acknowledged(string EventId, string VenueOrderId) : OrderEvent(EventId);
public sealed record TradeReported(string EventId, decimal LastQty, decimal LastPx) : OrderEvent(EventId);
public sealed record CancelPending(string EventId) : OrderEvent(EventId);
public sealed record CancelConfirmed(string EventId) : OrderEvent(EventId);
public sealed record CancelRejected(string EventId) : OrderEvent(EventId);
public sealed record ReplacePending(string EventId) : OrderEvent(EventId);
public sealed record ReplaceConfirmed(string EventId, decimal NewOrderQty, decimal? NewLimitPx) : OrderEvent(EventId);
public sealed record ReplaceRejected(string EventId) : OrderEvent(EventId);
public sealed record VenueRejected(string EventId, string Reason) : OrderEvent(EventId);
public sealed record ExpiredByVenue(string EventId) : OrderEvent(EventId);

public sealed record ApplyResult(Order Order, bool Duplicate, TradeReported? ToBook, string? Alert);

public sealed record Order(
    long OrderId,
    string InstrumentId,
    OrderSide Side,
    decimal OrderQty,
    decimal? LimitPx,
    OrderState State,
    decimal CumQty,
    decimal CumValue,
    bool NeedsReview,
    ImmutableHashSet<string> SeenEventIds,
    int Version)
{
    public static Order Create(long id, string instrumentId, OrderSide side, decimal qty, decimal? limitPx)
    {
        if (qty <= 0m || decimal.Round(qty, 6) != qty)
            throw new ArgumentOutOfRangeException(nameof(qty), "Quantity must be positive with at most 6 decimals.");
        return new(id, instrumentId, side, qty, limitPx, OrderState.PendingNew, 0m, 0m, false,
                   ImmutableHashSet<string>.Empty, 0);
    }

    public bool IsTerminal => State is OrderState.Filled or OrderState.Cancelled
                                    or OrderState.Rejected or OrderState.Expired;
    public decimal LeavesQty => IsTerminal ? 0m : OrderQty - CumQty;
    public decimal AvgPx => CumQty == 0m ? 0m
        : decimal.Round(CumValue / CumQty, 6, MidpointRounding.ToEven);

    public ApplyResult Apply(OrderEvent e)
    {
        if (SeenEventIds.Contains(e.EventId))
            return new(this, Duplicate: true, ToBook: null, Alert: null);

        (Order, TradeReported?, string?) outcome = e switch
        {
            TradeReported t      => ApplyTrade(t),
            Acknowledged         => (State == OrderState.PendingNew ? this with { State = OrderState.New } : this, null, null),
            CancelPending        => (Require(e, OrderState.New, OrderState.PartiallyFilled) with { State = OrderState.PendingCancel }, null, null),
            CancelConfirmed      => (Require(e, OrderState.PendingCancel, OrderState.New, OrderState.PartiallyFilled)
                                        with { State = OrderState.Cancelled }, null, null),
            CancelRejected       => (Require(e, OrderState.PendingCancel) with { State = Working() }, null, null),
            ReplacePending       => (Require(e, OrderState.New, OrderState.PartiallyFilled) with { State = OrderState.PendingReplace }, null, null),
            ReplaceConfirmed r   => ApplyReplace(r),
            ReplaceRejected      => (Require(e, OrderState.PendingReplace) with { State = Working() }, null, null),
            VenueRejected        => (Require(e, OrderState.PendingNew) with { State = OrderState.Rejected }, null, null),
            ExpiredByVenue       => (Require(e, OrderState.New, OrderState.PartiallyFilled, OrderState.PendingCancel)
                                        with { State = OrderState.Expired }, null, null),
            _ => throw new InvalidOperationException($"Unknown event {e.GetType().Name}")
        };

        var (next, toBook, alert) = outcome;
        return new(next with { SeenEventIds = SeenEventIds.Add(e.EventId), Version = Version + 1 },
                   Duplicate: false, toBook, alert);
    }

    // New, PartiallyFilled and Filled are derived from quantities, never stored by hand.
    private OrderState Working() =>
        CumQty == OrderQty ? OrderState.Filled
        : CumQty > 0m ? OrderState.PartiallyFilled
        : OrderState.New;

    private (Order, TradeReported?, string?) ApplyTrade(TradeReported t)
    {
        if (t.LastQty <= 0m || t.LastPx <= 0m)
            throw new InvalidOperationException($"Fill {t.EventId} has no quantity or price.");
        if (State == OrderState.Rejected)
            throw new InvalidOperationException($"Fill {t.EventId} on rejected order {OrderId}.");

        var cum = CumQty + t.LastQty;
        if (cum > OrderQty)
            throw new OverfillException(OrderId, OrderQty, cum);   // stop, alert a human

        var lateFill = State is OrderState.Cancelled or OrderState.Expired;
        var state = cum == OrderQty ? OrderState.Filled
            : State is OrderState.PendingCancel or OrderState.PendingReplace
                    or OrderState.Cancelled or OrderState.Expired ? State   // pending and terminal states outrank fills
            : OrderState.PartiallyFilled;

        var next = this with
        {
            CumQty = cum,
            CumValue = CumValue + t.LastQty * t.LastPx,
            State = state,
            NeedsReview = NeedsReview || lateFill
        };
        return (next, t, lateFill ? $"Late fill {t.EventId} after {State} on order {OrderId}" : null);
    }

    private (Order, TradeReported?, string?) ApplyReplace(ReplaceConfirmed r)
    {
        var o = Require(r, OrderState.PendingReplace);
        if (r.NewOrderQty < CumQty)
            throw new InvalidOperationException($"Replace {r.EventId} below filled quantity.");
        var replaced = o with { OrderQty = r.NewOrderQty, LimitPx = r.NewLimitPx ?? LimitPx };
        return (replaced with { State = replaced.Working() }, null, null);
    }

    private Order Require(OrderEvent e, params OrderState[] allowed) =>
        Array.IndexOf(allowed, State) >= 0 ? this
        : throw new IllegalTransitionException(OrderId, State, e.GetType().Name);
}

public sealed class OverfillException(long orderId, decimal orderQty, decimal cumQty)
    : Exception($"Order {orderId}: CumQty {cumQty} exceeds OrderQty {orderQty}.");

public sealed class IllegalTransitionException(long orderId, OrderState state, string evt)
    : Exception($"Order {orderId}: {evt} is not allowed in state {state}.");
```


**Edge cases and exceptions:**

- **Corrections are not included yet.** The aggregate above handles fills but not ExecType G or H. Add `TradeCorrected` and `TradeCancelled` events that change CumQty and CumValue for the named ExecID, and let them move an order back from Filled to PartiallyFilled.
- **Errors inside `Apply`.** An overfill or a move that is not allowed raises an error instead of returning. The caller must catch it, put the event in the review queue and stop trading the order. It must not retry for ever.

Replaying the partly filled order from the FIX example proves the launch-day bug is gone:

```csharp
var o = Order.Create(9, "NPKIND-US-0001", OrderSide.Buy, 1000m, 41.30m);
o = o.Apply(new Acknowledged("X2", "B-555")).Order;
o = o.Apply(new TradeReported("X3", 300m, 41.24m)).Order;
o = o.Apply(new ReplacePending("X4")).Order;
o = o.Apply(new ReplaceConfirmed("X5", 800m, null)).Order;
o = o.Apply(new TradeReported("X6", 200m, 41.25m)).Order;
o = o.Apply(new CancelPending("X7")).Order;
var r = o.Apply(new TradeReported("X8", 100m, 41.26m));   // fill during PendingCancel: booked
o = r.Order.Apply(new CancelConfirmed("X9")).Order;
o = o.Apply(new TradeReported("X8", 100m, 41.26m)).Order;  // PossDup resend: ignored

// o.State == Cancelled, o.CumQty == 600m, o.CumValue == 24748.00m, o.AvgPx == 41.246667m
```

### 2. Inbound orders: idempotent on ClOrdID

The institutional gateway records every incoming NewOrderSingle before the OMS sees it. A primary-key error means "already known".

```sql
CREATE TABLE trading.inbound_client_order (
    sender_comp_id  varchar(32)   NOT NULL,
    cl_ord_id       varchar(64)   NOT NULL,
    trade_date      date          NOT NULL,
    parent_order_id bigint        NOT NULL,
    request_hash    binary(32)    NOT NULL,
    first_seen_at   datetime2(6)  NOT NULL,
    CONSTRAINT pk_inbound_client_order PRIMARY KEY (sender_comp_id, cl_ord_id, trade_date)
);

CREATE TABLE trading.execution (
    broker_id       varchar(16)   NOT NULL,
    exec_id         varchar(64)   NOT NULL,
    child_order_id  bigint        NOT NULL,
    exec_type       char(1)       NOT NULL,
    ord_status      char(1)       NOT NULL,
    last_qty        decimal(18,6) NULL,
    last_px         decimal(18,6) NULL,
    cum_qty         decimal(18,6) NOT NULL,
    leaves_qty      decimal(18,6) NOT NULL,
    transact_time   datetime2(6)  NULL,
    received_at     datetime2(6)  NOT NULL,
    poss_dup        bit           NOT NULL,
    CONSTRAINT pk_execution PRIMARY KEY (broker_id, exec_id)
) WITH (LEDGER = ON (APPEND_ONLY = ON));   -- shape only: check the ledger table syntax
```

```csharp
public sealed class InboundOrderRegistry(SqlConnection db)
{
    public async Task<InboundResult> RegisterAsync(InboundOrder o, long newParentId, CancellationToken ct)
    {
        var hash = o.ContentHash();   // SHA-256 over side, symbol, qty, price, type, TIF, account
        const string insert = """
            INSERT trading.inbound_client_order
                (sender_comp_id, cl_ord_id, trade_date, parent_order_id, request_hash, first_seen_at)
            VALUES (@s, @c, @d, @p, @h, SYSUTCDATETIME());
            """;
        try
        {
            await using var cmd = new SqlCommand(insert, db);
            cmd.Parameters.AddWithValue("@s", o.SenderCompId);
            cmd.Parameters.AddWithValue("@c", o.ClOrdId);
            cmd.Parameters.AddWithValue("@d", o.TradeDate);
            cmd.Parameters.AddWithValue("@p", newParentId);
            cmd.Parameters.AddWithValue("@h", hash);
            await cmd.ExecuteNonQueryAsync(ct);
            return InboundResult.Created(newParentId);
        }
        catch (SqlException ex) when (ex.Number is 2627 or 2601)   // duplicate key
        {
            var existing = await LoadAsync(o.SenderCompId, o.ClOrdId, o.TradeDate, ct);
            return existing.RequestHash.AsSpan().SequenceEqual(hash)
                ? InboundResult.AlreadyKnown(existing.ParentOrderId)        // PossDup or retry: report current state
                : InboundResult.ConflictingReuse(existing.ParentOrderId);   // same ID, different order: reject
        }
    }

    private Task<InboundRow> LoadAsync(string s, string c, DateOnly d, CancellationToken ct) =>
        throw new NotImplementedException("SELECT by primary key");
}
```

Under 23/5, the "trade date" of an overnight order comes from the venue's calendar, not from the server clock. Agree it with each client in the rules of engagement.

### 3. The FIX execution-report handler with QuickFIX/n

QuickFIX/n **v1.14.1** (NuGet `QuickFIXn.Core` plus the FIX 4.4 message package; BSD-style QuickFIX Software License 1.0). The handler does one thing: save each report safely and idempotently, then return. Business logic happens later, per order, in order. Field accessor names below are an outline only. Check the current QuickFIX/n docs.

```csharp
using QuickFix;
using QuickFix.Fields;

public sealed class BrokerFixApplication(IExecutionJournal journal, ILogger<BrokerFixApplication> log)
    : MessageCracker, IApplication
{
    public void FromApp(Message message, SessionID sessionId) => Crack(message, sessionId);

    public void OnMessage(QuickFix.FIX44.ExecutionReport er, SessionID s)
    {
        var report = new ExecutionReportRecord(
            BrokerId:     s.TargetCompID,
            ExecId:       er.ExecID.getValue(),
            ClOrdId:      er.ClOrdID.getValue(),
            OrigClOrdId:  er.IsSetOrigClOrdID() ? er.OrigClOrdID.getValue() : null,
            ExecType:     er.ExecType.getValue(),
            OrdStatus:    er.OrdStatus.getValue(),
            LastQty:      er.IsSetLastQty() ? er.LastQty.getValue() : 0m,
            LastPx:       er.IsSetLastPx() ? er.LastPx.getValue() : 0m,
            CumQty:       er.CumQty.getValue(),
            LeavesQty:    er.LeavesQty.getValue(),
            TransactTime: er.IsSetTransactTime() ? er.TransactTime.getValue() : null,
            PossDup:      er.Header.IsSetField(Tags.PossDupFlag) && er.Header.GetBoolean(Tags.PossDupFlag),
            PossResend:   er.Header.IsSetField(Tags.PossResend) && er.Header.GetBoolean(Tags.PossResend));

        // Append to a local journal on a persistent disk and flush BEFORE returning.
        // If the process dies first, the session's inbound sequence number is not
        // advanced, so the broker will resend this report with PossDup Y, and the
        // ExecID key absorbs the duplicate downstream.
        journal.AppendAndFlush(report);
    }

    public void OnMessage(QuickFix.FIX44.OrderCancelReject r, SessionID s) =>
        journal.AppendAndFlush(CancelRejectRecord.From(r, s));   // EventId "CXLREJ:" + ClOrdID

    public void OnMessage(QuickFix.FIX44.BusinessMessageReject r, SessionID s) =>
        log.LogError("BusinessMessageReject from {Broker}: {Text}", s.TargetCompID,
                     r.IsSetText() ? r.Text.getValue() : "(no text)");

    public void OnCreate(SessionID s) { }
    public void OnLogon(SessionID s) => log.LogInformation("FIX logon {Session}", s);
    public void OnLogout(SessionID s) => log.LogWarning("FIX logout {Session}", s);
    public void ToAdmin(Message m, SessionID s) { }
    public void FromAdmin(Message m, SessionID s) { }
    public void ToApp(Message m, SessionID s) { }
}
```

Exactly when QuickFIX/n moves the incoming sequence number forward, compared with `FromApp`, is an internal detail. Check the source for your version before you rely on the comment above. The journal (the saved log of reports) makes the design safe either way.

A forwarder reads the journal and sends each record to a Service Bus queue with **sessions**:

- `SessionId` = the parent order ID (first-in, first-out per order);
- `MessageId` = broker ID plus ExecID (duplicate detection when sending, with a window of up to 7 days).

Duplicate detection helps, but it is not a guarantee. The `execution` table's primary key is the guarantee.

The session settings that matter (outline only; check the QuickFIX/n configuration reference):

```ini
[DEFAULT]
ConnectionType=initiator
FileStorePath=/fix/store          # persistent disk, never the in-memory store
FileLogPath=/fix/log
PersistMessages=Y
ResetOnLogon=N
ResetOnLogout=N
ResetOnDisconnect=N
HeartBtInt=30
ReconnectInterval=5
UseDataDictionary=Y
DataDictionary=/fix/spec/FIX44.xml

[SESSION]
BeginString=FIX.4.4
SenderCompID=APEXWT
TargetCompID=BRKUS
TimeZone=Eastern Standard Time    # the times below are ET; without this they're read as UTC
StartDay=sunday                   # weekly session for 23/5, agreed with the broker
StartTime=20:30:00
EndDay=friday
EndTime=20:15:00
SocketConnectHost=fix.broker.example
SocketConnectPort=9443
SSLEnable=Y
```

### 4. The market data staleness guard

Read `Evaluate` from top to bottom. It asks if the feed is alive before it asks if the share is just quiet.

```csharp
public enum PriceStatus : byte { Fresh, Quiet, Delayed, Stale, Halted, Closed, Unknown }

public sealed record StalenessPolicy(TimeSpan FeedSilence, TimeSpan GapRecovery, TimeSpan MaxLag, TimeSpan QuietAfter);

public sealed record Quote(string Symbol, string FeedId, decimal Bid, decimal Ask,
                           DateTimeOffset ExchangeTime, DateTimeOffset ReceivedAt);

public sealed record PriceView(Quote? Quote, PriceStatus Status, TimeSpan Age);

public sealed class StalenessGuard(TimeProvider clock, ISessionCalendar calendar,
                                   IReadOnlyDictionary<SessionKind, StalenessPolicy> policies)
{
    private sealed record FeedState(long LastSeq, DateTimeOffset LastMessageAt, DateTimeOffset? GapSince, TimeSpan Lag);

    private readonly ConcurrentDictionary<string, FeedState> _feeds = new();
    private readonly ConcurrentDictionary<string, Quote> _latest = new();

    // Called for EVERY feed message, heartbeats included.
    public void OnFeedMessage(string feedId, long seq, DateTimeOffset exchangeTime)
    {
        var now = clock.GetUtcNow();
        _feeds.AddOrUpdate(feedId,
            _ => new FeedState(seq, now, null, now - exchangeTime),
            (_, prev) => new FeedState(
                Math.Max(seq, prev.LastSeq),
                now,
                seq > prev.LastSeq + 1 ? prev.GapSince ?? now : prev.GapSince,
                now - exchangeTime));
    }

    public void OnGapRecovered(string feedId)
    {
        if (_feeds.TryGetValue(feedId, out var p))
            _feeds.TryUpdate(feedId, p with { GapSince = null }, p);   // lost race: the next message decides
    }

    public void OnQuote(Quote q) => _latest[q.Symbol] = q;

    public PriceView Evaluate(string symbol)
    {
        var now = clock.GetUtcNow();
        if (!_latest.TryGetValue(symbol, out var q)) return new(null, PriceStatus.Unknown, TimeSpan.Zero);

        var age = now - q.ExchangeTime;
        var session = calendar.SessionAt(symbol, now);
        if (session.IsHalted) return new(q, PriceStatus.Halted, age);
        if (!session.IsOpen) return new(q, PriceStatus.Closed, age);

        var p = policies[session.Kind];
        if (!_feeds.TryGetValue(q.FeedId, out var feed)
            || now - feed.LastMessageAt > p.FeedSilence
            || (feed.GapSince is { } g && now - g > p.GapRecovery))
            return new(q, PriceStatus.Stale, age);

        if (feed.Lag > p.MaxLag) return new(q, PriceStatus.Delayed, age);
        return new(q, now - q.ReceivedAt > p.QuietAfter ? PriceStatus.Quiet : PriceStatus.Fresh, age);
    }
}
```

The order entry rule, and a test that replays 09:42 with a fake clock:

```csharp
public static OrderDecision CheckPrice(PriceView v, OrderType type) =>
    type == OrderType.Market && v.Status is not (PriceStatus.Fresh or PriceStatus.Quiet)
        ? OrderDecision.Reject("PRICE_NOT_FRESH",
            $"Price is {v.Status}, {v.Age.TotalSeconds:0.0}s old. Please use a limit order.")
        : OrderDecision.Accept();

[Fact]
public void Market_order_is_blocked_when_the_feed_goes_silent()
{
    var clock = new FakeTimeProvider(DateTimeOffset.Parse("2027-01-05T14:42:07Z"));
    var guard = new StalenessGuard(clock, RegularHoursCalendar.Instance, Policies.Default);
    guard.OnFeedMessage("vendor-a", 1001, clock.GetUtcNow());
    guard.OnQuote(new Quote("NPKIND", "vendor-a", 41.18m, 41.20m, clock.GetUtcNow(), clock.GetUtcNow()));

    clock.Advance(TimeSpan.FromMilliseconds(600));   // no heartbeat for 600 ms

    var view = guard.Evaluate("NPKIND");
    Assert.Equal(PriceStatus.Stale, view.Status);
    Assert.False(CheckPrice(view, OrderType.Market).Accepted);
}
```

**Edge cases and exceptions:**

- **Unknown symbols.** A symbol with no quote yet returns `Unknown`, which `CheckPrice` treats like stale for market orders. That is on purpose: do not trust a first quote before the feed has shown it is alive.
- **Memory.** `_latest` keeps one quote per symbol for ever. For a few thousand symbols that is tiny. For millions of options, remove symbols nobody has asked for.
- **Policy per session.** `policies[session.Kind]` raises an error if a session type has no policy. That is the right failure: a missing overnight limit should stop the release in tests, not quietly use normal-hours values.

`FakeTimeProvider` comes from `Microsoft.Extensions.TimeProvider.Testing`. The date in the test is any date.

### 5. Ticks into Event Hubs

Every tick goes to Event Hubs, partitioned by symbol, so each symbol's ticks stay in order. Capture writes them to Blob Storage for audit and replay. A candle builder and the conflated app stream read them through separate consumer groups.

Event Hubs keeps data up to 7 days on Standard and 90 days on Premium or Dedicated.

```csharp
public sealed class TickPublisher : IAsyncDisposable
{
    private readonly EventHubBufferedProducerClient _producer;

    public TickPublisher(TokenCredential credential, ILogger<TickPublisher> log)
    {
        _producer = new EventHubBufferedProducerClient(
            "evhns-apex-mdata.servicebus.windows.net", "ticks-us", credential,
            new EventHubBufferedProducerClientOptions { MaximumWaitTime = TimeSpan.FromMilliseconds(20) });

        // Required before the first enqueue.
        _producer.SendEventBatchFailedAsync += args =>
        {
            log.LogError(args.Exception, "Tick batch failed on partition {Partition}", args.PartitionId);
            return Task.CompletedTask;   // the feed handler re-requests the range from the vendor
        };
    }

    public async ValueTask PublishAsync(TickRecord t, CancellationToken ct)
    {
        var data = new EventData(BinaryData.FromObjectAsJson(t)) { MessageId = $"{t.FeedId}:{t.Seq}" };
        await _producer.EnqueueEventAsync(data, new EnqueueEventOptions { PartitionKey = t.Symbol }, ct);
    }

    public ValueTask DisposeAsync() => _producer.DisposeAsync();   // flushes buffered events
}

public sealed record TickRecord(string Symbol, string FeedId, long Seq, char Kind,
                                decimal Price, long Size, DateTimeOffset ExchangeTime, DateTimeOffset ReceivedAt);
```

> **Boundary check:** Event Hubs keeps each partition in order. But a producer with a buffer can retry a failed batch, so a tick may be stored twice. The `MessageId` of feed plus sequence number lets the candle builder drop duplicates. Without it, a retried batch would count NPKIND's volume twice.

The candle builder is an `EventProcessorClient` with Blob checkpoints. It groups by `ExchangeTime` and closes a minute only after waiting two seconds for late data. It writes candles to a PostgreSQL table partitioned by day (see [the Databases track's PostgreSQL scale chapter](#db-postgres-scale)).

How the reader works is in [The Event Hubs-native way: EventProcessorClient with Blob checkpoints](#messaging-kafka/h-4-the-event-hubs-native-way-eventprocessorclient-with-blob-checkpoints).

### 6. The Azure shape

```mermaid
flowchart LR
  App["Retail app"] --> AFD["Azure Front Door"]
  AFD --> AKS["Azure Kubernetes Service<br/>Order API, OMS, EMS, SOR"]
  Clients["Institutional clients<br/>FIX over TLS"] --> GWin["FIX gateways<br/>VMs, active-passive"]
  GWin --> SB["Service Bus<br/>sessions per order"]
  AKS --> SB
  SB --> GWout["Broker FIX gateways<br/>VMs, persistent disks"]
  GWout --> SB
  Vendor["Market data vendors"] --> FH["Feed handlers"]
  FH --> EH["Event Hubs<br/>ticks by symbol"]
  EH --> Redis["Azure Managed Redis<br/>latest price with age"]
  AKS --> SQL["Azure SQL Database<br/>orders, ledger tables"]
  EH --> Blob["Storage Account<br/>Capture, immutable"]
  AKS --> KV["Key Vault"]
```

*The FIX gateways are the only parts that keep state and run as a single copy. So they run on VMs with persistent disks and a lease, not on auto-scaled pods. The network link to each broker (private link, VPN or carrier network) is agreed per broker.*

> **Boundary check:** this design is about correctness, not speed. Nothing sits in the same building as an exchange (colocated), and it does not need to. ApexWealth wins by recording fills exactly once and showing prices honestly. A firm competing on microseconds would build a very different, mostly non-cloud, platform.

Everything signs in with managed identity. Password-style (local) sign-in is turned off on Service Bus, Event Hubs, SQL and Storage. This is set up in [Chapter 4 of the Security and Identity track](#sec-managed-identity). Microsoft does not publish a standard design for trading platforms; this design is ApexWealth's own.

### Production checklist

**Rekha:** "The kill switch is the last line. Is it the least important one?"

**Vikram:** "No. On that Tuesday it saved us 15 orders. But we pressed it five minutes after the restart."

**Rekha:** "And why do we test it every month?"

**Vikram:** "Because a switch that nobody has ever pressed is only decoration."

- [ ] OMS and EMS are separate services with separate stores; the EMS never writes parent state.
- [ ] Positions are recorded only from ExecType F (and adjusted by G and H), using LastQty and LastPx.
- [ ] `execution` has a primary key on broker plus ExecID; `inbound_client_order` on SenderCompID, ClOrdID and trade date.
- [ ] Fills are accepted in every state; late fills are recorded and flagged.
- [ ] CumQty, LeavesQty and AvgPx are calculated again from recorded fills and checked on every report.
- [ ] FIX stores are on persistent disks; each session runs in exactly one active copy with a fenced lease.
- [ ] Reset policy, session timetable and resend-or-gap-fill rules are agreed in writing with each partner.
- [ ] Every price carries exchange time, receive time and status; market orders are blocked unless fresh or quiet.
- [ ] Staleness limits exist for each session (regular, extended, overnight), and the 20:00 to 21:00 break is in the calendar.
- [ ] Drop-copy reconciliation runs every five minutes, and breaks alert the operations queue.
- [ ] Routing decisions are logged with the quotes seen, to immutable storage with a locked retention policy.
- [ ] A kill switch for each client and for everything exists, is tested monthly, and is one click for the trading desk.

## War stories

Look at the clock in the first story, and at the calendar in the second.

> **War story:** *Forty-five minutes.* On 1 August 2012, Knight Capital's order router was trying to fill 212 customer orders. In the first 45 minutes after the market opened, it sent more than 4 million orders to the market. It traded more than 397 million shares and lost more than $460 million. In October 2013 the SEC brought its first Market Access Rule case about it, with a $12 million fine. **Lesson:** a router that does not compare what it sent with what it was asked to do will keep going. You must have parent-child quantity checks, and a kill switch someone can actually reach. (Source: SEC press release 2013-222.)

> **War story:** *The Monday morning reset.* A firm and its broker both reset sequence numbers to 1 every Sunday night. Then the broker moved to weekly sessions and forgot to tell anyone. On Monday the firm logged on with 1, but the broker expected 18,002. A number that is too low, without PossDupFlag, is the serious case from the table above. So the broker's engine logged the firm out. The firm's engine tried to log on again and again, right through the market open. **Lesson:** session timetables and reset policy are part of the contract with each partner. With 23/5 now live, check every one of them again.

**Rajesh:** "Forty-five minutes. Could that happen to us?"

**Vikram:** "It did, only smaller. We had 46 orders instead of 4 million. That's why the switch is one click away now."

## Interview corner

Prakash always has one more question: "And if that fails too?" So say your answer aloud together with its second half. Then compare.

**Q1. What's the difference between an OMS and an EMS, and why keep them apart?**

The OMS is the official record of what the customer asked for: the parent order, compliance checks, positions and allocations. The EMS decides how to carry it out: algorithms, child orders and venue choice through the SOR.

Keeping them apart means a child's rejection or partial fill cannot overwrite the parent's state. The EMS reports fills with IDs, and the OMS works out the parent's state itself. Mixing them is how a fund ends up buying 104,000 shares instead of 60,000. More in [Tier 2 of the interview bank](#fin-interview-tier2).

**Q2. A FIX message arrives with PossDupFlag = Y. What do you do?**

At session level, if its sequence number was already processed, the engine normally drops it after checking OrigSendingTime. At business level I never trust the session layer alone. I look up ClOrdID (for orders) or ExecID (for executions).

If I have seen it, I return or keep the current state without acting again. If the ClOrdID exists with different contents, I reject it. PossResend is harder because the sequence number is new, so only the business ID can catch it.

**Q3. Why book fills from ExecType rather than OrdStatus?**

ExecType says what happened in this report. OrdStatus says the order's state after it. A fill during a waiting cancel has ExecType F and OrdStatus 6.

A final cancel after partial fills has OrdStatus 4 with CumQty above zero. Recording from OrdStatus loses those shares. I record each ExecType F once by ExecID using LastQty and LastPx, then check that CumQty equals the total of recorded fills.

**Q4. How do you stop customers trading on a stale price?**

- Make age and status part of every price.
- Track feed heartbeats and sequence gaps.
- Tell a quiet symbol apart from a dead feed.
- Measure the delay from exchange to receipt.
- Include the session calendar in the check.

Then decide for each user of prices what each status allows. For example: no market orders unless fresh, no internal matching, no stop triggers, and a clear "delayed" label in the app. [Tier 3 of the interview bank](#fin-interview-tier3) takes this into the earnings-gap scenario.

## Check your understanding

**1. Which field books a position: ExecType or OrdStatus?**

<details><summary>Answer</summary>

**ExecType F**, using LastQty and LastPx, deduplicated by broker plus ExecID. OrdStatus describes the order after it and drives the screen.

</details>

**2. The FIX gateway restarts and its sequence store survives. Does a resend happen?**

<details><summary>Answer</summary>

No. The gateway expects exactly the number the client sends, so there is no gap and nothing to resend. A resend happens only when the store was lost or a message really went missing.

</details>

**3. What happens if the app's price stream is conflated and the feed dies?**

<details><summary>Answer</summary>

Without an age field, the conflated stream keeps sending the last value every 250 ms, and it looks live. With age and status in every message, the price tile turns grey and market orders are blocked once the guard says the feed is stale.

</details>

**4. A fill arrives while the order is PendingCancel. Book it or discard it?**

<details><summary>Answer</summary>

Record it. A cancel is only a request; the fill is a fact. The order stays PendingCancel until ExecType 4 or a cancel reject arrives.

</details>

**5. Ticks for 2,000 symbols: Service Bus or Event Hubs?**

<details><summary>Answer</summary>

Event Hubs, partitioned by symbol, with Capture for replay. Service Bus sessions are for per-order commands and executions, where order per order and duplicate detection matter more than volume.

</details>

**6. Which would you choose for the institutional FIX gateway: autoscaled stateless pods, or active-passive VMs with persistent disks?**

<details><summary>Answer</summary>

Active-passive with persistent disks and a fenced lease. A FIX session has saved state (sequence numbers and the message store), and two live copies on one session damage it.

</details>

## Key takeaways

1. **OMS owns the request, EMS owns the execution.** Share IDs and fills, never state.
2. **Record ExecType F, deduplicated by ExecID.** OrdStatus is for screens; fills are for ledgers. OrdStatus 5 is deprecated, and fills during waiting states are normal.
3. **Sequence numbers protect the connection; ClOrdID and ExecID protect the money.** Keep FIX stores on durable disk and run one copy per session.
4. **Every price carries its age.** Tell apart fresh, quiet, delayed, stale, halted and closed, and decide for each user what each allows.
5. **Conflate for eyes, never for counting.**
6. **23/5 removes the quiet night.** It started on 6 December 2026: plan again for staleness limits, batch job times, DAY orders and FIX session timetables.

## Next steps

- [Chapter 8 · Order types, limit order books and matching engine internals](#fin-matching-engine)
- [Chapter 6 · Portfolio construction, rebalancing and risk](#fin-rebalancing-risk)

## Sources

- FIX Trading Community: [FIX Latest and the end of numbered versions](https://fixtrading.org/transition-from-fix-5-0-sp2-to-fix-latest-completed/), [FIX Latest Orchestra repository](https://fixtrading.org/packages/fix-latest-orchestra-repository/) and [orchestrations on GitHub](https://github.com/FIXTradingCommunity/orchestrations/tree/master/FIX%20Standard)
- FIX Trading Community: [FIXP](https://www.fixtrading.org/standards/fixp/) and [Simple Binary Encoding](https://github.com/FIXTradingCommunity/fix-simple-binary-encoding)
- QuickFIX/n: [GitHub repository](https://github.com/connamara/quickfixn) and [QuickFIXn.Core on NuGet](https://www.nuget.org/packages/QuickFIXn.Core)
- SEC: [Regulation NMS Rule 611 rescission proposal, File S7-2026-20](https://www.sec.gov/rules-regulations/2026/06/s7-2026-20)
- SEC: [Market Access Rule, Release 34-63241](https://www.sec.gov/files/rules/final/2010/34-63241.pdf) and [Knight Capital enforcement action, press release 2013-222](https://www.sec.gov/newsroom/press-releases/2013-222)
- FINRA: [Rule 5310, Best Execution and Interpositioning](https://www.finra.org/rules-guidance/rulebooks/finra-rules/5310)
- ESMA: [MiFID II and MiFIR review](https://www.esma.europa.eu/trading/mifid-ii-and-mifir-review)
- CTA and UTP plans: [extended SIP operating hours, Federal Register 14 August 2026](https://www.govinfo.gov/content/pkg/FR-2026-08-14/html/2026-16572.htm) and [UTP SIP extended trading hours FAQ](https://www.utpplan.com/DOC/Nasdaq%20UTP%20SIP%20Extended%20Trading%20Hours%20FAQ%20Finalized%20Version%201.pdf)
- LULD plan: [overnight amendment](https://cdn.luldplan.com/plan-amendments/LULD_Overnight_Amendment_Final.pdf)
- 23/5 launch: [AP report on the overnight launch, 7 December 2026](https://abc7news.com/post/us-stock-markets-launch-overnight-trading-late-sunday/20126657/)
- Microsoft Learn: [Azure Event Hubs overview](https://learn.microsoft.com/en-us/azure/event-hubs/event-hubs-about), [Service Bus message sessions](https://learn.microsoft.com/en-us/azure/service-bus-messaging/message-sessions) and [duplicate detection](https://learn.microsoft.com/en-us/azure/service-bus-messaging/duplicate-detection)
- Microsoft Learn: [Azure SQL ledger overview](https://learn.microsoft.com/en-us/sql/relational-databases/security/ledger/ledger-overview) and [immutable Blob Storage](https://learn.microsoft.com/en-us/azure/storage/blobs/immutable-storage-overview)
- Microsoft Learn: [the event-driven architecture style](https://learn.microsoft.com/en-us/azure/architecture/guide/architecture-styles/)
- Larry Harris, *Trading and Exchanges: Market Microstructure for Practitioners* (Oxford University Press), for order books, market data and the economics of venues
- Barry Johnson, *Algorithmic Trading and DMA*, for OMS, EMS, algorithms and FIX order flow, in general terms
