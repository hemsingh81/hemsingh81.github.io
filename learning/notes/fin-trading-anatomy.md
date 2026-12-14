---
title: Chapter 7 · Anatomy of a trading platform: OMS, EMS, market data and FIX
track: Finance Domain
date: 2026-12-02
summary: How an order really travels from a phone or a fund manager's screen to an exchange and back, why the order management system and the execution management system must stay separate, how market data is layered, conflated and checked for staleness, how FIX sessions, sequence numbers, resends and execution reports work, and how to build an idempotent order aggregate, a QuickFIX/n execution-report handler, a staleness guard and an Event Hubs tick pipeline in .NET 10.
---

## In short

A trading platform looks like one button: **Buy**. Behind it sit at least five systems that each own one job, and most launch-week disasters come from two of them quietly doing each other's work.

- The **order management system (OMS)** is the system of record for *what the customer asked for*: the order, its state, its fills, the positions it creates and the checks it passed. Think of it as the restaurant's order book at the front desk.
- The **execution management system (EMS)** decides *how to get it done*: slicing a big order into small ones, choosing timing, watching the market. It's the kitchen.
- The **smart order router (SOR)** picks *where* each small order goes: which exchange, which broker, or ApexWealth's own internal crossing engine. It's the runner who knows which supplier has stock today.
- **Brokers** are members of exchanges. ApexWealth is not, so it reaches US and Indian exchanges through them. **Venues** are where buyers and sellers actually meet: exchanges such as Nasdaq, NYSE and NSE, and internal crossing engines.
- **Market data** is the stream of prices that every one of those systems reads. It comes in layers (top of book, depth by price, every single order) and it goes stale silently unless you build something that notices.
- **FIX** is the language most of them speak to each other. It has two layers: a **session layer** (logon, heartbeats, sequence numbers, resends) that makes a TCP connection behave like a reliable, ordered log, and an **application layer** (new order, cancel, replace, execution report) that carries the business.

Key facts to anchor on:

- **ExecType (150) says what just happened; OrdStatus (39) says where the order now stands.** A fill is **ExecType F (Trade)**, since FIX 4.4. **OrdStatus 5 (Replaced) is deprecated since FIX 4.3**: after a replace you get ExecType 5 with the order's real status (New or PartiallyFilled).
- **PossDupFlag (43) = Y means "you may already have this".** The receiver must check **ClOrdID** for orders and **ExecID** for executions before acting. Sequence numbers protect the pipe; IDs protect the business.
- **FIX Latest** is the only evolving FIX application version, and **FIX 4.4 is still widely used** on broker links. **QuickFIX/n is at v1.14.1** (NuGet `QuickFIXn.Core`).
- **US equities moved to 23/5 on 6 December 2026.** The SIPs now run from 9:00 p.m. ET Sunday to 8:00 p.m. ET Friday, with a one-hour maintenance gap each night. Overnight trading started that Sunday on the exchanges with SEC approval; each exchange needs its own, and not all joined at launch, so check each venue's notices.

> 🔗 **Deep dive:** this chapter is the front half of a trade. The back half, from pre-trade risk to T+1 settlement, is in [Chapter 9](#fin-risk-settlement). What happens inside a venue when two orders meet is in [Chapter 8](#fin-matching-engine). How a fill becomes ledger entries is in [Chapter 2](#fin-ledger). The cast and the crisis map are in [the ApexWealth & Trade story](#fin-story).

## The financial crisis

### Year 3, month 1: launch week

In year 3 ApexWealth & Trade launches trading: US stocks on the app, with fractional shares ("buy $50 of NorthPeak"), Indian stocks through a broker partner, and FIX connections for institutional clients, the first being ApexWealth's own **Apex Balanced Growth Fund**.

**Hrishikesh Apte**, head of trading technology, has prepared for eleven months. Load tests passed at five times expected volume. Every broker's certification script ("send this order, expect this reply") passed. On Monday **Vishwanath Kamat** buys the first share himself.

Tuesday is the day it all goes wrong, in four different ways, before lunch.

At 09:40 on Tuesday, Hrishikesh is standing behind the trading desk with a coffee he hasn't touched, watching four dashboards that are all green. Order volume is twice Monday's. The retail app's price tiles flicker like a departures board. "Boring is good," he tells you. "Boring is what we built for."

Two minutes later, one of those tiles stops flickering, and nobody notices, because a price that isn't moving looks exactly like a price that's fine.

### 09:42: four seconds of a price that wasn't there

At 09:41 ET a headline crosses the wires: the fictional **NorthPeak Industries (NPKIND)** raises its full-year guidance. NPKIND starts climbing.

At 09:42:07 the TCP connection between ApexWealth's feed handler and its market data vendor stops delivering data. It doesn't disconnect. It just goes quiet. The feed handler's heartbeat timeout is set to 30 seconds, so nothing notices. The last NPKIND quote, an ask of **$41.20**, sits in the price cache with nothing to replace it, and the app keeps showing it next to a little green "Live" dot.

The data resumes at 09:42:11. In those 4.1 seconds, 112 retail customers tap **Buy** on NPKIND with a market order, each looking at $41.20. The orders reach the market just as the data catches up. They fill at an average of **$41.95**.

| Customer view | What happened |
|---|---|
| Screen showed ask $41.20 | Real ask was moving through $41.60 to $42.10 |
| Bought $1,000 "worth", expecting 24.27 shares | Received 23.84 shares at $41.95 |
| Expected cost of 100 shares: $4,120.00 | Actual cost: $4,195.00, $75.00 more |

Nobody's order was handled wrongly by the exchange. The price was real. What was wrong was the **picture** ApexWealth painted on the screen, and the pre-trade price check, which compared each order with the same stale $41.20 and saw nothing odd.

### 10:14: the deployment that replayed the morning

At 10:14 a routine deployment restarts the institutional FIX gateway. A contractor built it in the rush to launch, and it keeps its sequence numbers **in memory**, because that was faster in the load test and nobody wrote down why it mattered.

It comes back expecting the client's next message to be number 1. The client's engine logs on with number **4,813**. Following the FIX rules exactly, the gateway sends a **ResendRequest** for the "missing" 4,812, and the client, also following the rules, resends the morning's messages marked **PossDupFlag = Y** ("you may already have this"), including 46 **NewOrderSingle** messages for orders already accepted and often filled.

The order system keys orders by its own internal ID and never checks the client's **ClOrdID**, so it creates 46 new orders. Before Hrishikesh hits the institutional kill switch at 10:19, **31** of them have executed a second time: **92,400 shares** across nine stocks, about **$3.8 million** of buying nobody asked for.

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

*Four separate failures, one root theme: the system trusted that each message meant what it looked like it meant.*

### 11:30: the parent order that took its child's status

At 11:30 **Smita Chandran**'s team sends a rebalancing order for the fund: buy **60,000 NPKIND** with a VWAP algorithm (volume-weighted average price: spread the buying in proportion to market volume so you don't push the price).

The single trading service, **TradeCore**, holds the fund's order *and* slices it into child orders, all in one table with one status column. When the first 2,000-share child fills at 11:34, a join on a shared reference updates the parent's row too: Smita's screen says **Filled**. At 11:52 a broker rejects another child, and the parent says **Rejected**. Smita's trader, reasonably, re-sends the order, while the algo keeps working the original. By the close the fund has bought **104,000 NPKIND** instead of 60,000, which also breaches the fund's single-stock concentration limit from [Chapter 6](#fin-rebalancing-risk).

### 18:30: the fills that never arrived

At 18:30 **Venkatesh Gowda**, who runs operations and reconciliation, compares positions with the brokers' **drop copies** (a second, read-only stream of every execution report, for an independent record). He finds **1,140 breaks**: shares the broker says a customer owns and ApexWealth's books don't, or the reverse.

```mermaid
pie title The 1,140 position breaks on launch Tuesday, by cause
  "Partial fill, then cancelled, never booked" : 806
  "Partial fill, then expired at the close, never booked" : 219
  "Duplicate fill booked twice from a PossDup resend" : 63
  "Fill arriving during PendingCancel, discarded" : 52
```

*Almost 90% of the breaks were the same bug: the execution-report handler only booked a trade when the order became fully filled.*

The handler looked at **OrdStatus** and booked the whole quantity when it became **Filled**. An order that filled 300 of 1,000 shares and was then cancelled ended as **Canceled**, so its 300 shares were never booked. Another 52 fills arrived while a cancel was in flight and were thrown away.

### The incident review

At 21:00 Hrishikesh opens the review. **Damodar Pai**, the Chief Risk Officer, asks: "How many customers hold positions we can't see, and what would this have cost on a volatile day?" **Sudha Kelkar**, head of compliance, asks whether the 112 NPKIND customers were treated fairly and what needs reporting. **Padmini Chitnis** has the cost: **$27,300** to unwind the duplicate institutional buying, and **$41,880** to make the 112 NPKIND customers whole on the gap between displayed and filled prices. (All amounts are illustrative.)

Padmini's make-whole figure follows the page's own arithmetic. The 112 orders bought **55,840 shares** between them (illustrative; a handful of large orders made up much of it), and each share cost $41.95 − $41.20 = **$0.75** more than the price on screen: 55,840 × $0.75 = **$41,880**. The duplicate buying is a different calculation: unwinding 92,400 unwanted shares cost about $0.30 each in adverse price moves and fees, roughly **$27,300**.

> **Mini-challenge:** the client's engine resent 46 NewOrderSingle messages, all flagged PossDupFlag = Y. Only 31 executed a second time. Which single check, in which system, would have stopped all 46?

<details><summary>Answer</summary>

A lookup in the **OMS** on the client's SenderCompID plus **ClOrdID** plus trade date, before creating anything. All 46 ClOrdIDs were already known. A durable sequence store in the gateway would have prevented the resend in the first place, but the ClOrdID check is the one that protects the money whatever the session layer does. The other 15 simply hadn't reached the market before the kill switch.

</details>

Hrishikesh says what needs saying first: "The contractor who built the gateway did what our load test rewarded. The developer who wrote the handler built what the certification script tested, and the script only had full fills. The system let all of this through. We're here to fix the system."

**You** are asked to lead the fix. Your first slide has four lines:

1. **Separate what was asked for from how it's being done.** OMS and EMS become two systems with two state machines, joined only by IDs.
2. **Book every execution, not every status.** ExecType F with LastQty and LastPx, deduplicated by ExecID, is the only thing that moves a position.
3. **Make every inbound order idempotent on ClOrdID**, and keep FIX sequence numbers on durable storage.
4. **Treat price freshness as data.** Every price carries its age. A stale price is shown as stale, and order entry knows the difference.

## How the business actually works

### Two kinds of customer, two kinds of flow

**The everyday analogy:** a city has taxis and freight trains. Taxis carry one passenger a short way, right now, and a two-minute wait is a failure. A freight train carries a thousand tonnes across the country, and what matters is arriving intact and cheaply, not leaving this second. Build one road for both and either the taxis crawl or the freight derails.

Start with who sends orders, because it decides almost everything else. A **retail** order comes from a person on the app: small, often a market order, sometimes fractional, and expecting an answer in under a second. An **institutional** order comes from a professional investor such as a fund or pension scheme: large, usually a limit order or an algorithm, and it may take hours. A good average price matters far more than speed.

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

Worked example, the same day for each:

- **A retail customer in New Jersey** buys **$500 of NPKIND** when the ask is $41.24. That's 500 ÷ 41.24 = **12.124151** shares. The whole shares (12) can go to market as an **odd lot** (fewer than 100 shares; how round lots are defined is changing under the SEC's 2024 amendments, so check the current rules). The fraction, 0.124151 shares worth $5.12, can't go to an exchange at all. ApexWealth fills it from its own inventory or crosses it against another customer's fractional sell in its **internal crossing engine**, which [Chapter 8](#fin-matching-engine) takes apart.
- **A retail customer in Pune** buys **40 shares** of a fictional NSE-listed stock, **Sahyadri Agritech**, limit **₹612.50**: at most 40 × ₹612.50 = **₹24,500.00** before charges. It goes through ApexWealth's Indian broker partner to NSE. ApexWealth neither crosses Indian orders internally nor offers fractional Indian shares; the design sends every Indian order to the exchange, and anything else would need checking against the current SEBI rules.
- **The Apex Balanced Growth Fund** buys **60,000 NPKIND** with a VWAP algorithm from 11:30 to 16:00. At an average of $41.30 that's **$2,478,000**. If the market trades 6 million NPKIND in that window, the algo aims to be about 1% of the volume in every slice.

> **Aha!** Retail flow is many small fast orders that each need one answer. Institutional flow is a few big slow orders that each need *hundreds* of answers, one per child order and one per fill. A platform built for one shape breaks on the other.

> **Boundary check:** "retail is small" is a tendency, not a rule. A wealthy retail customer can send a $400,000 market order, and a small institution can send 200 shares. Route by the order's **size and type**, not by the channel it came from, or a large retail market order will sweep the book like a fund that forgot its algorithm.

**Edge cases and exceptions:**

- **Notional orders.** "Buy $500 of NPKIND" has no quantity until a price is known. The OMS must fix the quantity at execution and record the price it used, or the customer's confirmation can't be reproduced.
- **Fractional sells.** A customer selling 0.124151 shares can only be filled internally. If no buyer exists, ApexWealth's inventory takes the other side, which makes ApexWealth a principal in that trade, with the disclosures that brings; check the current rules.

> **Mini-challenge:** the customer in New Jersey buys **$500 of NPKIND**, but by the time the order executes the ask is $41.30, not $41.24. How many shares do they get?

<details><summary>Answer</summary>

$500 ÷ $41.30 = **12.106537** shares (rounded down to six decimal places, so the cost never exceeds $500). That's 12 whole shares to market and 0.106537 crossed internally. The dollar amount was fixed; the quantity moved with the price.

</details>

### OMS, EMS, SOR, brokers and venues

Here is the restaurant analogy in full. The **front desk** (OMS) writes down what each diner ordered, checks they can pay, and tells them when it's ready. The **kitchen** (EMS) decides how to cook it: one big pot or several pans, now or in batches. The **runner** (SOR) knows which supplier has the freshest ingredients today at the best price. The **suppliers** are venues, and some only sell to trade accounts, which is what brokers are.

Where the analogy breaks: in a restaurant, a dish the kitchen burns is simply cooked again. In trading, a child order that's rejected or half done has already changed the world: some shares really traded. The kitchen can't wipe the slate; it can only report exactly what happened.

| System | Owns | Answers the question | State it keeps | Who looks at it |
|---|---|---|---|---|
| **OMS** | The customer's order, compliance checks, positions, allocations | "What did the customer ask for, and how much is done?" | Parent orders, fills booked, positions | Customers, portfolio managers, operations, compliance |
| **EMS** | Execution strategy, algorithms, child orders | "How do we work this order in the market?" | Child orders, schedules, market data snapshots | Traders, the algo engine |
| **SOR** | Venue choice per child order | "Where should these 300 shares go right now?" | Venue quotes, fees, fill rates | Nobody directly; it's automatic |
| **FIX gateway** | Sessions with brokers and clients | "Did that message arrive, once, in order?" | Sequence numbers, message store | Operations |
| **Broker** | Exchange membership, clearing, risk | "Can this firm send this order to this exchange?" | Their own OMS | ApexWealth's operations |
| **Venue** | Matching buyers and sellers | "Who trades with whom, at what price?" | The order book | Everyone, through market data |

The single rule that would have prevented the 11:30 disaster: **the OMS owns parent orders and the EMS owns child orders, and neither ever writes the other's state.** The EMS reports progress to the OMS as fills, each with its own ID. The OMS computes the parent's state from its own rules. A child's rejection is the EMS's problem to retry or escalate; it is never the parent's status.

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

*Arrows only go one way for orders. Fills flow back along the same path, each carrying an ID the OMS can deduplicate.*

**Retail orders still go through the EMS**, even though most are a single child. Treating every order the same way (one parent, one or more children) means there is exactly one code path that books fills, and it's the one institutional orders exercise heavily every day.

> **Boundary check:** separating OMS and EMS stops one system overwriting another's state. It doesn't stop a human re-sending an order the OMS still shows as working. That needs the OMS to show the parent's true progress (CumQty, LeavesQty, children working) and to warn on a near-identical order for the same account and instrument.

**Edge cases and exceptions:**

- **The algo finishes early.** A VWAP that has bought 60,000 shares by 14:00 must stop; the EMS reports done-for-day, and the OMS marks the parent Filled from CumQty, not from the EMS's word.
- **A child the OMS has never heard of.** If the EMS retries a timed-out child with a new ClOrdID, both children may fill. Every child must be registered against its parent before it's sent, and the EMS must cap the sum of open child quantities at the parent's LeavesQty.

> **Mini-challenge:** at 11:52, after the fix, a broker rejects one of the fund's 2,000-share child orders. What does Smita's screen show for the parent?

<details><summary>Answer</summary>

Exactly what it showed before: **PartiallyFilled**, with the same CumQty and LeavesQty, because a child's rejection moves neither. The EMS retries the 2,000 shares through another route or escalates to the trader. Nothing on the screen suggests "rejected", so nobody has a reason to re-send.

</details>

#### What the smart order router weighs

**In plain English:** the SOR is a sat-nav for orders. It knows every road (venue), the toll on each (fee), today's traffic (displayed size and fill rates), and the law (never drive past a better protected price).

When a child order of 300 NPKIND is ready to go, the SOR looks at every venue it can reach and asks: where is the best price, how much is available there, what does it cost to trade there, and how likely is the order to fill? In the US it must also respect the **Order Protection Rule** (Regulation NMS Rule 611), which stops trading through a better protected quote displayed elsewhere. That rule is still in force: the SEC only **proposed** rescinding it on 11 June 2026, and no final adoption has been found, so check the current rules.

Best execution is the duty behind all this. FINRA Rule 5310 requires "reasonable diligence to ascertain the best market", weighing the market's character, the order's size and type, the markets checked, the accessibility of quotes and the order's terms. The SOR is where those words become code, and where Sudha looks first when a customer complains.

| Factor | Example for 300 NPKIND buy | Weight in ApexWealth's SOR |
|---|---|---|
| Price | Venue A ask $41.24, venue B ask $41.25 | Highest: never route to a worse displayed price |
| Size available | A shows 200, B shows 1,000 | Split: 200 to A, 100 to B |
| Fee | Taker fee differs by venue (illustrative) | Tie-breaker only, never above price |
| Fill probability | A's displayed size often vanishes | Learned from history, reviewed monthly |
| Latency | Broker path to A is slower | Matters for retail market orders |
| Internal cross | A matching customer sell exists at or inside the best bid and offer | Preferred for fractions and odd lots, only at a price at least as good as the market |

> **Watch out!** An SOR that optimises fees above price fails best execution. Fees are real money to the firm, but the duty is to the customer. Keep the scoring order in code reviewable by compliance, and log every decision with the quotes it saw.

> **Boundary check:** best execution is judged across orders over time, not per order with hindsight. A routing decision that was reasonable with the quotes available is defensible even if the price moved a millisecond later; one taken on a **stale** quote is not, which is why the SOR reads status as well as price.

> **Mini-challenge:** venue A shows 200 at $41.24, venue B shows 1,000 at $41.25 with a lower fee. Compliance asks why 200 went to A. What's the answer, and what does the log need?

<details><summary>Answer</summary>

A had the better displayed price, and price outranks fees in the scoring order; routing past it to B would also trade through a protected quote. The log needs the quotes from both venues with their timestamps and statuses, the score per venue and the split chosen (200 to A, 100 to B).

</details>

### The order lifecycle across systems

Follow one retail order from tap to booked fill. The customer in New Jersey buys 20 NPKIND with a limit of $41.30. (Whole shares, so it can go to market.)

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

*Every arrow back up the chain carries the same execution ID, E-88. Every hop deduplicates on it.*

**Edge cases and exceptions:**

- **A fill before the acknowledgement.** Messages can overtake each other across hops. The state machine allows PendingNew → PartiallyFilled, so an early ExecType F is booked, not rejected.
- **The 202 that never arrived.** If the app times out before seeing "Accepted", it retries with the same idempotency key, k-7f3a, and gets P-1001's current state back instead of a second order.
- **A limit buy filled below the limit.** That's normal and good for the customer; the hold is released for the difference. A fill **above** a buy limit is a broker error: book it, flag it and raise it with the broker.

The money at each step, for that one order:

| Step | Amount | Where it lives |
|---|---|---|
| Buying power hold at order entry | 20 × $41.30 = **$826.00** | OMS hold, against wallet cash |
| Fill | 20 × $41.26 = **$825.20** | Execution, then ledger |
| Hold released | $826.00 − $825.20 = **$0.80** | Back to available cash |
| Settlement | $825.20 moves on T+1 | Ledger and broker ([Chapter 9](#fin-risk-settlement)) |

The ledger entries on trade date, simplified (the full chart of accounts is in [Chapter 2](#fin-ledger)):

| Account | Debit | Credit |
|---|---|---|
| Customer securities position, NPKIND (at cost) | $825.20 | |
| Customer cash, pending settlement | | $825.20 |

> **Boundary check:** the hold is sized from the limit price, so it always covers a limit buy. A **market** buy has no limit, so the hold comes from a collar (the latest fresh price plus a margin) and can still be too small in a fast market; [Chapter 9](#fin-risk-settlement/h-part-a-pre-trade-risk) designs the collars and what happens when a fill exceeds them.

### Where the internal crossing engine fits

Fractional shares can't go to an exchange, so ApexWealth runs an **internal crossing engine**, where one customer's fractional or odd-lot order can meet another's, with any remainder filled from ApexWealth's own inventory. It never sets its own price: it matches **at or inside the national best bid and offer**, which is why a stale NBBO is so dangerous there. Whether such an engine falls under Regulation ATS is a legal question; check the current rules for your own. [Chapter 8](#fin-matching-engine) opens it up.

**The everyday analogy:** a neighbourhood swap shelf. If you need half a bag of flour and a neighbour has half a bag spare, you swap at the supermarket's shelf price and both skip the trip. The shelf never invents a price; it borrows the supermarket's. If the supermarket's price tag is out of date, every swap is unfair to someone.

> **Boundary check:** crossing at or inside the NBBO is only fair if the NBBO is current. On a stale or delayed price, the crossing engine stops and routes out (the status table below). It also never crosses Indian orders: every one of those goes to the exchange.

> **Mini-challenge:** at 09:31:30 one customer buys 0.4 NPKIND and another sells 0.4. The NBBO is $41.20 bid, $41.24 ask, and both quotes are fresh. At what price would a midpoint cross fill, and who gains?

<details><summary>Answer</summary>

At the mid, **$41.22**. The buyer pays $0.02 a share less than the ask and the seller gets $0.02 more than the bid: on 0.4 shares that's under a cent each, but it's never worse than the market. Whether ApexWealth crosses at the mid or another price inside the spread is a policy it must disclose; [Chapter 8](#fin-matching-engine) covers it.

</details>

### Market data: the prices everyone reads

Every system above reads prices: to display, check buying power, route, cross and set collars. If prices are old, every one of those decisions is wrong, and none of them throws an exception.

#### The order book, at three levels of detail

Picture a market stall with two queues. On the left, buyers holding up cards: "I'll pay $41.20 for 200". On the right, sellers: "I'll sell 300 at $41.24". The highest buyer's price is the **bid**; the lowest seller's price is the **ask** (or offer). The gap between them is the **spread**. That's the **order book**, and market data is how you see it from outside.

Here is NPKIND's book at 09:31:30, the same book [Chapter 8](#fin-matching-engine) will match against:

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

Spread and mid, worked: spread = $41.24 − $41.20 = **$0.04**. Mid = ($41.20 + $41.24) ÷ 2 = **$41.22**. Spread in basis points of the mid = 0.04 ÷ 41.22 × 10,000 = **9.7 bps**.

> **Aha!** L1 tells you the price of the *next* share. L2 tells you the price of the *next thousand*. A retail customer buying 10 shares can live on L1. The fund buying 60,000 cannot.

> **Boundary check:** the displayed book isn't the whole market. Venues allow hidden and reserve orders, and other venues hold their own books, so the size you see is a lower bound at some prices and a mirage at others (displayed size can vanish as you route to it). Depth is an estimate of cost, never a quote.

> **Mini-challenge:** a customer sends a market order to buy **600** NPKIND into the book above, and nothing else changes. What do they pay on average?

<details><summary>Answer</summary>

They walk the book: 300 from a1 at $41.24 ($12,372.00), 200 from a2 at $41.25 ($8,250.00), then 100 from a3 at $41.25 ($4,125.00). Total **$24,747.00**, average **$41.245**, half a cent above the best ask. L1 alone would have promised $41.24 for all 600.

</details>

#### Ticks and candles

A **tick** is one change: a new quote, or a trade. On a busy news day, a liquid US stock can produce thousands of ticks a second across all venues. A **candle** (or bar) squeezes a period of trades into five numbers: **O**pen, **H**igh, **L**ow, **C**lose and **V**olume, hence **OHLCV**.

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

Three rules that stop candles lying:

1. **Bucket by exchange time, with half-open boundaries.** A trade at 09:31:59.990 that reaches you at 09:32:00.020 belongs to the 09:31 candle; one at exactly 09:32:00.000 starts the next.
2. **Not every trade moves the high and low.** Sale-condition codes in the SIP specifications say which prints update high, low or last; check the current versions rather than hard-coding a list.
3. **Candles get corrected.** Trades can be cancelled after the fact, so closed bars must be recomputable.

**The everyday analogy:** a cricket scorecard summarises an innings as runs, wickets, overs and the top score, without listing every ball. Useful, but if the umpire later reverses a decision, the scorecard must be redone from the ball-by-ball record. Candles are the scorecard; ticks are the ball-by-ball.

**Edge cases and exceptions:**

- **Out-of-order arrival.** Trades from different venues reach you in a different order from exchange time. Sort by exchange timestamp within the lateness allowance; never by arrival.
- **Empty minutes.** A quiet stock may have no trades in a minute. Decide whether to emit no candle or a flat one at the last close, document it, and tell every consumer.

> **Mini-challenge:** at 09:45 the 09:31:28.551 trade (500 at $41.25) is cancelled. What is the corrected 09:31 candle and VWAP?

<details><summary>Answer</summary>

O **$41.22**, H **$41.27**, L **$41.19**, C **$41.23**, V **1,000**. VWAP: ($61,855.00 − $20,625.00) ÷ 1,000 = **$41.23**. Only the volume and VWAP changed, which is easy to miss if you only eyeball the prices.

</details>

#### Conflation: when you can't keep up, keep the latest

During the NPKIND headline the feed delivered about 2,000 NPKIND quote updates a second. A phone can usefully draw maybe four; queuing the rest makes it fall further behind every second. **Conflation** means "for each symbol, keep only the newest value, and send it when the consumer is ready", like a station departures board that only ever shows what's true now.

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

*Two paths from one feed: a lossless one for anything that counts, and a conflated one for anything a human looks at.*

What you may conflate, and what you never may:

| Consumer | Conflate? | Why |
|---|---|---|
| App price display | Yes, latest per symbol every 250 ms | Humans can't read faster |
| Order entry collar | Yes, but read the *freshest* value with its age | It needs the current price, not history |
| Candles and volume | **Never** | Every trade counts towards V and VWAP |
| Tick store for audit | **Never** | You must be able to show what you saw |
| L2 depth for the SOR | Per level, latest size | Intermediate sizes at a level don't matter; the levels do |

> **Watch out!** Conflation hides staleness if you're not careful. A conflated stream that sends "the latest value" every 250 ms will happily send the same value forever when the feed dies. Every conflated message must carry the **age** of the value it contains, not just a fresh send time.

> **Boundary check:** conflation drops intermediate values by design. Anything that must see every change (a stop that should trigger on a brief touch, a volume counter, a surveillance check) must read the lossless stream. If a decision would differ depending on which ticks were skipped, it isn't allowed on the conflated path.

#### SIP versus direct feeds

In the US, each exchange publishes its own data. The **securities information processors (SIPs)**, run under the CTA and UTP plans, consolidate quotes and trades from every exchange into one stream and compute the **national best bid and offer (NBBO)**. Exchanges also sell their own **direct feeds**, which usually arrive sooner (one fewer hop) and can include full depth.

| | SIP | Direct feeds |
|---|---|---|
| Coverage | All exchanges, consolidated | One exchange each |
| Depth | Top of book per exchange, NBBO, trades | Often full L2 or L3 |
| Speed | An extra consolidation hop | Faster, especially when colocated |
| You build | Nothing; the NBBO is computed for you | Your own consolidated book from many feeds |
| Typical user | Retail brokers, most displays, reference prices | Market makers, high-frequency firms, venues |
| ApexWealth uses it for | App display, crossing-engine reference, collars | Not used: the latency gain is meaningless from the cloud |

**The everyday analogy:** the SIP is the morning newspaper's market page: everything in one place, a little later than the news itself. Direct feeds are phoning each source yourself: faster, more detail, and now you have to assemble the story and reconcile contradictions.

> **Boundary check:** "direct is faster" only matters if your own path is short. From a cloud region the network hop dwarfs the SIP's consolidation delay, so ApexWealth pays for complexity and gains nothing. The SIP's NBBO is also the regulatory reference many rules are written against.

India works differently: NSE is the dominant venue for most liquid stocks and ApexWealth receives its data through a licensed vendor. There is no SIP equivalent to consolidate, but the same layering (L1, depth, trades) and the same staleness problems apply.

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

*ApexWealth lives in the middle of the chart on purpose. It isn't racing anyone; it needs prices that are correct and whose age it knows.*

#### Staleness detection: making age a first-class field

On launch Tuesday the feed went silent and the cache kept serving its last value. The fix is not one timeout. It's three questions asked continuously, at three levels.

**In plain English:** a price is only useful if you know how old it is. The guard asks "is the pipe alive, is this symbol just quiet, and is the data arriving late?" and attaches the answer to every price.

**The everyday analogy:** a train driver's vigilance device. If the driver doesn't press the pedal every few seconds, the train assumes something is wrong and brakes, however normal everything looks through the window. The feed's heartbeat is that pedal press: no press, no trust, even if the last price looked perfectly reasonable.

**1. Is the feed alive?** Every feed sends a heartbeat at least once a second and numbers its messages. No message of *any* kind for 500 ms, or a sequence gap not recovered within 200 ms, makes every symbol on that feed **stale**.

**2. Is this symbol quiet or stale?** A thinly traded stock may not change for minutes. If the feed is alive, that's **quiet**, and its last price is still the price. If the feed is dead, every symbol is stale however recently it changed.

**3. Is the data late?** Each message carries the exchange's timestamp. If exchange-to-receive lag exceeds 250 ms in regular hours, the feed is **delayed**, which is as dangerous as silent in a moving market.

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

*Every price ApexWealth shows or uses now comes with one of five statuses. The app, the collar, the SOR and the crossing engine each decide what they're allowed to do with each status.*

What each status allows:

| Status | App shows | Market orders | Limit orders | Crossing engine | Stop triggers |
|---|---|---|---|---|---|
| Fresh or quiet | Price, live | Allowed | Allowed | Crosses | Active |
| Delayed | Price with age, amber | Blocked | Allowed with warning | Routes out | Suspended |
| Stale | Price greyed with "as of 09:42:07" | Blocked | Allowed with warning | Routes out | Suspended |
| Halted | "Trading paused" | Queued or rejected per venue rules | Queued or rejected per venue rules | Stops | Suspended |
| Closed | Last close | Queued for the next session, with consent | Allowed if TIF permits | Stops | Suspended |

The thresholds are ApexWealth's regular-hours choices, not industry standards; tune them per session and feed, and write down why.

> **Boundary check:** the guard tells you the data is old; it can't tell you what the price is now. Blocking market orders protects customers from a stale picture, but a fresh price can still move between check and execution, which is what collars and limit prices are for. Staleness is a gate, not a guarantee.

**Edge cases and exceptions:**

- **Clock skew.** The lag check compares the exchange's clock with yours. If your server clock drifts 300 ms, everything looks delayed (or, worse, early). Keep hosts on a disciplined time source and alarm on negative lag.
- **A live heartbeat over a dead channel.** Some vendors heartbeat per connection while a single symbol channel inside it stalls. Where the vendor offers per-channel sequence numbers, track gaps per channel, not just per connection.
- **Halts are silence too.** A halted symbol stops updating legitimately. The session calendar must hear about halts from the venue's status messages, or the guard will call a halt "stale" and the app will say the wrong thing.

> **Mini-challenge:** replay 09:42 with the new guard. The last feed message arrives at 09:42:07.000 and the feed resumes at 09:42:11.100. From when is a market order on NPKIND rejected, and what does the app show?

<details><summary>Answer</summary>

From **09:42:07.500**, when 500 ms pass with no message of any kind. Market orders get "Price is Stale" and a suggestion to use a limit order; the tile greys out with "as of 09:42:07". Taps in the first half-second still pass, which is why the collar in [Chapter 9](#fin-risk-settlement) is the second line of defence.

</details>

#### 23/5 trading: the day no longer has an end

US equity trading now runs **23 hours a day, five days a week**. Per the SEC-approved CTA and UTP plan amendments, from **Sunday 6 December 2026** the SIPs run from **9:00 p.m. ET Sunday to 8:00 p.m. ET Friday**, with a **one-hour maintenance gap from 8:00 to 9:00 p.m.** each night. This chapter was first written on 2 December, when that was still a plan; press reports from launch week say overnight trading began that Sunday evening, with Nasdaq among the first exchanges (reported in the press, not from an SEC document). Each exchange still needs its own SEC approval to trade overnight, and not every venue joined at launch, so check each venue's notices. The LULD plan adds **20% overnight price bands**, applied as static bands from 9:00 p.m. to 4:00 a.m. ET.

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

*The early and late session times shown are the traditional extended hours; exact session boundaries are set by each venue, so check the current rules. Only the 8 to 9 p.m. gap is a genuine nightly silence.*

What 23/5 changes for the platform:

- **Silence becomes legitimate at 8 p.m.**, so the staleness guard needs the session calendar.
- **Overnight is thin.** Thresholds need overnight values, and overnight market orders need a harder look ([Chapter 9](#fin-risk-settlement)).
- **The end-of-day batch has nowhere to hide.** It runs in the one-hour gap or continuously.
- **"DAY" needs a definition.** Does a DAY order placed at 22:00 Sunday expire at 16:00 or 20:00 Monday? Take it from each venue's rules, never assume.
- **FIX sessions stop resetting nightly.** Many counterparties move to weekly sessions; agree it with each one.

> **Boundary check:** "23/5" isn't "every stock, every venue, every hour". Venues joined on different dates, overnight liquidity is thin, and holidays still close the market. The platform's calendar must be per venue and per symbol, loaded from the venues' own notices.

### FIX: the language of orders

#### What FIX looks like

FIX (Financial Information eXchange) has been the common language between buy-side firms, brokers and venues since the 1990s. It's maintained by the **FIX Trading Community**. In its classic form, **tag=value**, a message is a list of numbered fields separated by an invisible SOH character (written as `|` here, and wrapped over four lines to fit the page; on the wire it's one line):

```text
8=FIX.4.4|9=176|35=D|34=215|49=APEXWT|56=BRKUS|
52=(UTC send time)|11=APX-C-1001-1|1=APX-RETAIL-01|
55=NPKIND|54=1|38=1000|40=2|44=41.30|59=0|
60=(UTC transact time)|10=128|
```

**The everyday analogy:** a customs declaration with numbered boxes. Box 11 is always "your reference", box 55 always "the goods", box 38 always "how many". The form is ugly, but every border post in the world knows where to look.

Read it as: FIX.4.4, message type **D** (NewOrderSingle), number 215 from APEXWT to BRKUS; client order ID APX-C-1001-1; buy (54=1) 1,000 NPKIND, limit (40=2) at $41.30, DAY (59=0). Tags 9 (body length) and 10 (checksum) hold illustrative values.

**FIX Latest** (FIX 5.0 SP2 plus extension packs) can run over FIXT.1.1 or the FIX4 session profile; ApexWealth's brokers offer **FIX 4.4**. The message types and tags in this chapter are the same in both.

#### The session layer: turning a socket into a ledger of messages

TCP guarantees order within one connection, but connections drop, processes restart and a message can be half-sent when they do. FIX's session layer adds what TCP can't: **every message ever sent on a session has a number, and both sides remember the numbers across reconnects.**

The analogy is numbered pages in a fax. If page 7 arrives after page 5, you ring the sender: "please resend from page 6". If page 4 arrives again with "COPY" stamped on it, you check whether you already filed page 4.

The session messages:

| MsgType | Name | What it does |
|---|---|---|
| A | Logon | Opens the session: who I am, heartbeat interval (tag 108), optionally reset sequence numbers (tag 141) |
| 0 | Heartbeat | "I'm alive", sent when nothing else has been sent for the heartbeat interval |
| 1 | TestRequest | "Are you alive?" Sent when nothing has been received; the reply is a Heartbeat echoing the TestReqID (tag 112) |
| 2 | ResendRequest | "Send me messages BeginSeqNo (7) to EndSeqNo (16) again"; EndSeqNo 0 means "to the latest" |
| 4 | SequenceReset | With GapFillFlag (123) = Y: "skip to NewSeqNo (36), there's nothing worth resending in between". Without it: an emergency reset |
| 5 | Logout | Closes the session cleanly |
| 3 | Reject | Session-level rejection of a malformed message: bad tag, wrong format, missing required field |

The sequence-number rules each side applies to every inbound message:

| Inbound MsgSeqNum (34) compared with expected | PossDupFlag (43) | What the receiver does |
|---|---|---|
| Equal | Any | Process it; expect the next number |
| Higher | Any | There's a gap: send ResendRequest for the missing range, queue this one |
| Lower | Y | A resent copy of something already received: check OrigSendingTime (122), then usually ignore it at session level |
| Lower | N or absent | Serious error: the sides disagree about history. Log out and call the counterparty |

And the rules for answering a ResendRequest:

- **Application messages** (orders, execution reports) are resent with their **original** sequence number, **PossDupFlag = Y** and **OrigSendingTime** set to the first send time.
- **Session messages** (heartbeats, test requests, logons) are never resent. They're replaced by a SequenceReset with GapFillFlag = Y.
- **Stale business messages may be gap-filled** instead of resent. An order from three hours ago probably shouldn't be re-sent; whether to resend or gap-fill old orders is agreed with each counterparty in their **rules of engagement**.

> **Boundary check:** the session layer guarantees that each side sees every message, in order, at least once. It does **not** guarantee exactly once, and it knows nothing about orders. Anything that moves money must still be idempotent on a business ID.

**Edge cases and exceptions:**

- **Two instances, one session.** If a failover starts a second gateway while the first is still alive, both send with overlapping sequence numbers and the counterparty disconnects. Fence the store with a lease and an epoch, as in [Leader election with a Blob lease, plus an epoch for fencing](#sd-coordination/h-leader-election-with-a-blob-lease-plus-an-epoch-for-fencing).
- **A ResendRequest you can't honour.** If your store lost the messages, you can only gap-fill. Agree in advance what happens to business messages that are gap-filled, so both sides reconcile orders rather than assume.

> **Mini-challenge:** after the fix, the gateway expects inbound **4,813**, and the client logs on with **4,800** and no PossDupFlag. What should the gateway do?

<details><summary>Answer</summary>

A lower sequence number **without** PossDup is the serious case: the two sides disagree about history. The gateway logs out with a reason and operations call the client. Accepting it would mean processing messages it may already have processed; asking for a resend makes no sense, because nothing is missing.

</details>

Beyond the session protocol there's **PossResend (97)**, an application-level flag. It means "I'm sending this business message again with a **new** sequence number, because I'm not sure you got it the first time", typically after a sender restart. Session rules can't catch it, because the sequence number is new. Only the business ID can.

> **Aha!** The 10:14 duplicates were not a protocol failure. Both FIX engines followed the rules. The gateway lost its memory, asked for history, got it, correctly flagged as possible duplicates, and the business layer ignored the flag. **Sequence numbers protect the pipe. ClOrdID and ExecID protect the money.**

Here is the launch-Tuesday restart as it happened, and as it should have been handled:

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

*After the fix, the gateway's store is on durable disk so the restart doesn't create a gap at all, and the OMS deduplicates anyway, because one safety net is not enough.*

#### The application messages

| MsgType | Name | Direction at ApexWealth | Meaning |
|---|---|---|---|
| D | NewOrderSingle | Client to ApexWealth; ApexWealth to broker | A new order |
| F | OrderCancelRequest | Same | Cancel the remaining quantity |
| G | OrderCancelReplaceRequest | Same | Change quantity, price or other terms |
| 8 | ExecutionReport | Broker to ApexWealth; ApexWealth to client | Anything that happened to an order: accepted, filled, cancelled, replaced, rejected |
| 9 | OrderCancelReject | Same as 8 | A cancel or replace was refused, for example because the order already filled |
| 3 | Reject | Either way | Session-level: the message itself was malformed |
| j | BusinessMessageReject | Either way | The message was valid FIX but the application can't process it, for example an unsupported message type |

Note the three different "no"s. A refused **new order** is an **ExecutionReport with ExecType 8**. A refused **cancel or replace** is an **OrderCancelReject (9)**, and the order carries on unchanged. A **Reject (3)** or **BusinessMessageReject (j)** never became a business event at all. Launch-day TradeCore treated all three as "order rejected".

> **Mini-challenge:** a customer cancels the 1,000-share order, and the broker replies **35=9 OrderCancelReject** because the order filled a millisecond earlier. What should the app tell them?

<details><summary>Answer</summary>

"Too late to cancel: your order filled", with the fill details from the ExecType F that arrived. The order is **Filled**, not "rejected". Showing "rejected" would make the customer believe they have no shares, and some would buy again.

</details>

#### The key tags

The first table is verified against the FIX Latest Orchestra repository; check the second against it before you hard-code anything.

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

This pair caused 1,025 of launch day's 1,140 breaks. **ExecType is the headline** of today's news ("order partly filled"). **OrdStatus is the state of the world** after it ("partly filled, still working"). Usually they agree. When they don't, it matters:

- A fill while a cancel is pending has **ExecType F** and **OrdStatus 6** (PendingCancel). Launch-day code saw "being cancelled" and threw away a real trade.
- A replace after a partial fill has **ExecType 5** and **OrdStatus 1**. OrdStatus 5 (Replaced) is deprecated since FIX 4.3.
- A final cancel after partial fills has **ExecType 4**, **OrdStatus 4** and a **CumQty** above zero. Those shares were booked when each ExecType F arrived.

**The everyday analogy:** a hospital ward. ExecType is the nurse's note on what just happened ("gave 5 mg at 10:02"). OrdStatus is the board above the bed ("stable, observation"). You'd never reconstruct the medication given from the board; you add up the notes.

When several statuses apply at once, FIX defines a precedence order (PendingCancel outranks PartiallyFilled, for example); use the specification's table rather than inventing one.

The values you'll meet on everyday orders:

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

ExecType has no values 1 or 2; older FIX versions used ExecType 1 and 2 for partial and full fills, and anything still sending them predates FIX 4.4.

> **Interview tip:** "We book positions only from ExecType F, using LastQty and LastPx, deduplicated by ExecID. OrdStatus drives the screen, never the ledger." That one sentence separates candidates who have run a trading system from candidates who have read about one.

#### A partially filled order, message by message

The New Jersey customer's bigger order: buy **1,000 NPKIND, limit $41.30, DAY**. During its life the customer reduces it to 800 shares, then cancels the rest.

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

*Nine execution reports, three fills. Launch-day code booked zero shares for this order, because its last status was Canceled.*

The arithmetic the OMS must reproduce exactly:

| ExecID | ExecType | LastQty | LastPx | Value | CumQty | LeavesQty | AvgPx |
|---|---|---|---|---|---|---|---|
| X3 | F | 300 | $41.24 | $12,372.00 | 300 | 700 | $41.24 |
| X5 | 5 (replace to 800) | | | | 300 | 500 | $41.24 |
| X6 | F | 200 | $41.25 | $8,250.00 | 500 | 300 | $20,622.00 ÷ 500 = $41.244 |
| X8 | F (during PendingCancel) | 100 | $41.26 | $4,126.00 | 600 | 200 | $24,748.00 ÷ 600 = $41.2467 |
| X9 | 4 Canceled | | | | 600 | 0 | $41.2467 |

Three checks ApexWealth now runs on every execution report:

1. **CumQty equals the sum of the LastQty of every ExecType F booked for that order.** If not, a fill is missing or duplicated: raise a break immediately, don't wait for 18:30.
2. **CumQty + LeavesQty = OrderQty** while the order is live; LeavesQty = 0 once it's done.
3. **AvgPx is recomputed from booked fills** with `decimal` and compared with the broker's value within a tolerance agreed with the broker (brokers round AvgPx differently).

Notice also the **ClOrdID chain**: APX-9-1, then APX-9-2 (the replace), then APX-9-3 (the cancel), each pointing back through OrigClOrdID. The broker's OrderID, B-555, stays the same throughout. ApexWealth stores the whole chain, because any execution report may quote any of those ClOrdIDs.

> **Boundary check:** the three checks catch a missing or doubled fill on one order. They can't catch an order ApexWealth doesn't know exists at all (a child the EMS sent but never registered). Only drop-copy reconciliation, comparing every execution the broker reports with every one you booked, catches that.

**Edge cases and exceptions:**

- **Trade corrections.** An **ExecType G** changes a fill's price or quantity, and **H** cancels it, quoting the original ExecID in ExecRefID. Book them as adjustments to that fill, never as new trades.
- **Busted trades hours later.** A venue can cancel trades after the close for clearly erroneous prices. Positions, the customer's statement and the ledger must all be able to reverse a booked fill.

> **Mini-challenge:** after X9, the broker sends **ExecType H** (TradeCancel) for **X6**. What are the order's new CumQty, value and AvgPx?

<details><summary>Answer</summary>

Remove 200 at $41.25: CumQty **400**, value $24,748.00 − $8,250.00 = **$16,498.00**, AvgPx $16,498.00 ÷ 400 = **$41.245**. The position falls by 200 shares, the ledger posts a reversal, and the order stays Cancelled.

</details>

#### SBE and FIXP: FIX in binary

Tag=value text is easy to read and slow to parse. For latency-sensitive links the FIX Trading Community publishes **Simple Binary Encoding (SBE)** and **FIXP**, a lightweight session layer for any encoding. **SBE 1.0** is the Technical Standard and **SBE 2.0** is still a release candidate, not wire-compatible with 1.0; **FIXP 1.0** is the Technical Standard and 1.1 a draft. Many exchanges also run native binary protocols, so check each venue's current specification.

ApexWealth's broker links stay on tag=value FIX 4.4: parse time is a rounding error next to a cloud network hop. Binary layouts earn their keep inside one low-latency system, which is why [Chapter 8](#fin-matching-engine)'s crossing engine uses them.

> **Boundary check:** a faster encoding saves microseconds of parsing. It doesn't change the session rules: sequence numbers, resends and idempotency on ClOrdID and ExecID apply just the same over FIXP. Switching encoding never fixes a duplicate-order bug.

## Boundaries, compliance and anti-patterns

### Hard domain rules

1. **Positions move only on fills.** ExecType F books a trade using LastQty and LastPx; G (TradeCorrect) and H (TradeCancel) adjust one. OrdStatus never moves a position.
2. **A fill is a fact, whatever you think the order's state is.** Fills during PendingCancel or PendingReplace are normal. A fill after you believe the order is cancelled is a venue or broker error: book it, flag it, and call the broker. Never discard it.
3. **Every execution report is idempotent on broker plus ExecID.** Every inbound client order is idempotent on SenderCompID plus ClOrdID plus trade date. The same ClOrdID with *different* contents is a rejection, not a duplicate.
4. **The OMS owns parent state; the EMS owns child state.** They share IDs and fills, never status columns.
5. **FIX sequence stores live on durable storage, and each session runs in exactly one place.** Two gateway instances on one session corrupt sequence numbers faster than any bug. Never set reset-on-logon in production unless the counterparty has agreed it.
6. **Each new order, cancel and replace gets a new ClOrdID**, unique for at least the trading day, with OrigClOrdID linking the chain.
7. **Money and quantities are `decimal`.** Fractional US share quantities carry a fixed scale (ApexWealth uses six decimal places). Never `double`; [Chapter 2](#fin-ledger) has the $14,000 reason.
8. **Every price carries its age and status.** No price is shown or used without them.
9. **No market order on a price that isn't fresh.**
10. **Keep three timestamps apart:** the exchange's event time, the time ApexWealth received the message, and TransactTime on the order. Store all three in UTC.
11. **A cancel is a request, not a fact.** The order isn't cancelled until the execution report with ExecType 4 says so.
12. **CumQty greater than OrderQty is an overfill.** Stop the order, alert a human, don't "correct" it in code.
13. **Reconcile against drop copies all day,** every five minutes, not once at 18:30.

### When to use which architecture

| Decision | Choose | When | Avoid |
|---|---|---|---|
| OMS and EMS | Two services with separate stores | Any platform with algos or child orders | One "TradeCore" with a shared status column |
| Buy or build the OMS | Buy, when you're a traditional asset manager | Standard workflows, regulatory reporting included | Building your own unless trading *is* your product, as it is for ApexWealth |
| FIX engine | A mature library (QuickFIX/n) or a commercial engine | Tag=value broker links | Hand-written parsers and session logic |
| Gateway hosting | VMs or a Kubernetes StatefulSet with a persistent disk, active-passive | Long-lived sessions with durable stores | Autoscaled stateless pods, where any pod may pick up a session |
| Execution events between services | Service Bus with sessions keyed by order ID | Per-order FIFO, duplicate detection on MessageId | Event Hubs, where ordering is per partition, not per order |
| Ticks and market data history | Event Hubs partitioned by symbol, with Capture | High volume, replay, many consumer groups | Service Bus, which is built for commands, not firehoses |
| Latest prices for the app tier | Azure Managed Redis, with age and status in every value | Shared read-mostly cache | A cache value with no timestamp |
| Order and execution store | Azure SQL Database with unique constraints and ledger tables, or PostgreSQL | Strong consistency, audit | A document store without unique constraints on ExecID |

> **Mini-challenge:** a teammate proposes Event Hubs for execution reports "because it's faster", partitioned by symbol. What goes wrong for the fund's 60,000-share order?

<details><summary>Answer</summary>

Ordering holds per partition, so per symbol, which happens to cover one order's fills. But Event Hubs has no per-message duplicate detection, the consumer must checkpoint carefully, and a hot symbol like NPKIND on a news day puts every order's fills in one partition. Service Bus sessions keyed by order ID give per-order FIFO, locking and duplicate detection, which is what fills need. Keep Event Hubs for ticks.

</details>

> 🔗 **Deep dive:** per-order ordering with Service Bus sessions is in [Per-order ordering with Service Bus sessions](#messaging-delivery/h-4-per-order-ordering-with-service-bus-sessions), and the idempotent consumer in [The idempotent consumer with an EF Core inbox](#messaging-delivery/h-2-the-idempotent-consumer-with-an-ef-core-inbox). Running exactly one gateway per session needs leader election with fencing: [Leader election with a Blob lease, plus an epoch for fencing](#sd-coordination/h-leader-election-with-a-blob-lease-plus-an-epoch-for-fencing).

### Regulatory and risk boundaries

- **Best execution.** FINRA Rule 5310 in the US; the MiFID II Article 27 duty in the EU, where the RTS 28 report has been removed. Log every routing decision with the quotes it saw, so a complaint is answered with evidence.
- **Order Protection Rule.** Regulation NMS Rule 611 is still in force (rescission only proposed, June 2026). Check the current rules.
- **Market access.** SEC Rule 15c3-5 requires pre-trade financial and regulatory controls under the broker-dealer's "direct and exclusive control". ApexWealth's brokers apply their own, and ApexWealth applies its own before sending; [Chapter 9](#fin-risk-settlement) designs them.
- **Records.** Orders, execution reports and routing decisions are books and records. Azure immutable Blob Storage with a **locked** time-based retention policy has been assessed by Cohasset Associates against SEC 17a-4(f), FINRA 4511 and CFTC 1.31(c)-(d). Order audit-trail reporting obligations (in the US, for example, the Consolidated Audit Trail) are outside this chapter; check the current rules.
- **India.** All Indian orders go to the exchange through a SEBI-registered broker partner. SEBI's rules for brokers, algorithmic orders and retail API access change often; check the current circulars before adding any automation for Indian retail customers.
- **Customer communication.** If a price is delayed, say so on the screen. If an order type is unavailable because data is stale, say why.

## Data model and state machine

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

*The primary keys are the idempotency rules. EXECUTION's key makes a duplicate ExecID impossible to store twice; INBOUND_CLIENT_ORDER's key makes a PossDup order impossible to create twice.*

Notes on the model:

- `instrument_id` is the security master's ID from [Chapter 4](#fin-security-master), never the ticker.

> **Mini-challenge:** a reviewer suggests making `exec_id` alone the primary key of `EXECUTION`: "ExecIDs are unique". What can go wrong?

<details><summary>Answer</summary>

An ExecID is unique only within the broker that issued it. Two brokers can both send "E-88", and with a key on `exec_id` alone the second broker's genuine fill would be dropped as a duplicate: a missing position, silently. The key must be broker plus ExecID.

</details>
- `EXECUTION` is an **append-only ledger table** in Azure SQL Database; the database digest proves no row was changed.
- `ORDER_EVENT` is the history Sudha reads when a customer asks "what happened to my order?". Making it the source of truth is event sourcing; the trade-offs are in [Event Sourcing](#dp-cqrs-event-sourcing/h-pattern-event-sourcing).

### The order state machine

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

*"Replaced" is an event, not a state: after ExecType 5 the order is New or PartiallyFilled again, with new terms. And FIX spells the status Canceled; ApexWealth's domain uses Cancelled and maps it explicitly.*

Two design choices make this machine safe:

- **The fill-driven part of the state is derived, not stored.** New, PartiallyFilled and Filled come from CumQty versus OrderQty. Only the pending and terminal states are set by events. A bug can't leave an order "Filled" with 300 of 1,000 shares done.
- **Transitions are a table, checked on every event.** An event that isn't allowed in the current state (a second ExecType 0, a Replaced with no pending replace) goes to a review queue instead of silently changing anything.

> **Boundary check:** the machine models ApexWealth's view of the order, built from messages that can arrive late, twice or out of order. It isn't the venue's truth. When the two disagree, the venue wins, and the drop copy is how you find out.

## C# and Azure implementation

All code targets **.NET 10 (LTS)**. Library APIs are shape only — check the current docs.

### 1. The order aggregate: a deterministic state machine

The aggregate is a pure function: state plus event gives new state. No clock, no database, no randomness, so the same events replayed always give the same order.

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

- **Corrections are not modelled yet.** The aggregate above handles fills but not ExecType G or H. Add `TradeCorrected` and `TradeCancelled` events that adjust CumQty and CumValue for the referenced ExecID, and let them move an order back from Filled to PartiallyFilled.
- **Throwing inside `Apply`.** An overfill or illegal transition throws instead of returning. The caller must catch it, park the event in the review queue and stop trading the order, not retry it forever.

Replaying the partially filled order from the FIX walkthrough proves the launch-day bug is gone:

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

The institutional gateway registers every inbound NewOrderSingle before the OMS sees it. A primary-key violation means "already known".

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

"Trade date" for an overnight order under 23/5 comes from the venue's calendar, not from the server clock. Agree it with each client in the rules of engagement.

### 3. The FIX execution-report handler with QuickFIX/n

QuickFIX/n **v1.14.1** (NuGet `QuickFIXn.Core` plus the FIX 4.4 message package; BSD-style QuickFIX Software License 1.0). The handler does one thing: write each report durably and idempotently, then return. Business logic happens downstream, per order, in order. Field accessor names below are shape only — check the current QuickFIX/n docs.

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

Exactly when QuickFIX/n advances the inbound sequence number relative to `FromApp` is an implementation detail; check the source for your version before relying on the comment above. The journal makes the design safe either way.

A forwarder reads the journal and sends each record to a Service Bus queue with **sessions**: `SessionId` = the parent order ID (per-order FIFO) and `MessageId` = broker ID plus ExecID (send-side duplicate detection, window up to 7 days). Duplicate detection is a convenience, not a guarantee; the `execution` table's primary key is the guarantee.

The session settings that matter (shape only — check the QuickFIX/n configuration reference):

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

The order-entry rule, and a test that replays 09:42 with a fake clock:

**Edge cases and exceptions:**

- **Unknown symbols.** A symbol with no quote yet returns `Unknown`, which `CheckPrice` treats like stale for market orders. That's deliberate: a first-ever quote shouldn't be trusted before the feed has proven it's alive.
- **Memory.** `_latest` keeps one quote per symbol forever. For a few thousand symbols that's trivial; for an options universe of millions, expire symbols nobody has asked for.
- **Policy per session.** `policies[session.Kind]` throws if a session kind has no policy. That's the right failure: a missing overnight threshold should stop the deploy in tests, not silently use regular-hours values.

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

`FakeTimeProvider` comes from `Microsoft.Extensions.TimeProvider.Testing`. The date in the test is arbitrary.

### 5. Ticks into Event Hubs

Every tick goes to Event Hubs, partitioned by symbol so each symbol's ticks stay in order. Capture writes them to Blob Storage for audit and replay; a candle builder and the conflated app stream read them through separate consumer groups. Event Hubs keeps data up to 7 days on Standard and 90 days on Premium or Dedicated.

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

> **Boundary check:** Event Hubs keeps each partition in order, but a buffered producer can retry a failed batch, so a tick may be stored twice. The `MessageId` of feed plus sequence number lets the candle builder drop duplicates; without it, a retried batch would count NPKIND's volume twice.

The candle builder is an `EventProcessorClient` with Blob checkpoints. It buckets by `ExchangeTime`, closes a minute only after a two-second lateness allowance, and writes candles to a PostgreSQL table partitioned by day (see [the Databases track's PostgreSQL scale chapter](#db-postgres-scale)). The consumer mechanics are in [The Event Hubs-native way: EventProcessorClient with Blob checkpoints](#messaging-kafka/h-4-the-event-hubs-native-way-eventprocessorclient-with-blob-checkpoints).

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

*The FIX gateways are the only stateful, singleton components, so they run on VMs with persistent disks and a lease, not on autoscaled pods. Broker connectivity (private links, VPN or a carrier's network) is agreed per broker.*

> **Boundary check:** this shape is about correctness, not speed. Nothing here is colocated with an exchange, and it doesn't need to be: ApexWealth's edge is getting fills booked exactly once and prices shown honestly. A firm competing on microseconds would build a very different, mostly non-cloud, platform.

Identity throughout is managed identity with local auth off on Service Bus, Event Hubs, SQL and Storage, as set up in [Chapter 4 of the Security and Identity track](#sec-managed-identity). Microsoft does not publish a reference architecture for trading platforms; this shape is ApexWealth's own.

### Production checklist

- [ ] OMS and EMS are separate services with separate stores; parent state is never written by the EMS.
- [ ] Positions are booked only from ExecType F (and adjusted by G and H), using LastQty and LastPx.
- [ ] `execution` has a primary key on broker plus ExecID; `inbound_client_order` on SenderCompID, ClOrdID and trade date.
- [ ] Fills are accepted in every state; late fills are booked and flagged.
- [ ] CumQty, LeavesQty and AvgPx are recomputed from booked fills and checked on every report.
- [ ] FIX stores are on persistent disks; each session runs in exactly one active instance with a fenced lease.
- [ ] Reset policy, session schedule and resend-or-gap-fill rules are agreed in writing with each counterparty.
- [ ] Every price carries exchange time, receive time and status; market orders are blocked unless fresh or quiet.
- [ ] Staleness thresholds exist per session (regular, extended, overnight), and the 20:00 to 21:00 gap is in the calendar.
- [ ] Drop-copy reconciliation runs every five minutes, with breaks alerting the operations queue.
- [ ] Routing decisions are logged with the quotes seen, to immutable storage with a locked retention policy.
- [ ] A per-client and global kill switch exists, is tested monthly, and is one click for the trading desk.

## War stories

> **War story:** *Forty-five minutes.* On 1 August 2012, in the first 45 minutes after the open, Knight Capital's order router sent more than 4 million orders into the market while trying to fill 212 customer orders. It traded more than 397 million shares and lost more than $460 million. In October 2013 the SEC brought its first Market Access Rule case over it, with a $12 million penalty. **Lesson:** a router that doesn't reconcile what it sent with what it was asked to do will keep going. Parent-child quantity checks and a kill switch someone can actually reach are not optional. (Source: SEC press release 2013-222.)

> **War story:** *The Monday morning reset.* A firm and its broker both reset sequence numbers to 1 every Sunday night, until the broker moved to weekly sessions and forgot to tell anyone. On Monday the firm logged on with 1, the broker expected 18,002, and the broker's engine sent a ResendRequest the firm couldn't honour because it had already wiped its store. The session sat in a logon loop through the open. **Lesson:** session schedules and reset policy are part of the contract with each counterparty. With 23/5 now live, re-check every one of them.

## Interview corner

**Q1. What's the difference between an OMS and an EMS, and why keep them apart?**

The OMS is the system of record for what the customer asked for: the parent order, compliance checks, positions and allocations. The EMS decides how to execute it: algorithms, child orders, venue choice through the SOR. Keeping them apart means a child order's rejection or partial fill can't overwrite the parent's state; the EMS reports fills with IDs and the OMS derives the parent's state itself. Blurring them is how a fund ends up buying 104,000 shares instead of 60,000. More in [Tier 2 of the interview bank](#fin-interview-tier2).

**Q2. A FIX message arrives with PossDupFlag = Y. What do you do?**

At session level, if its sequence number is one I've already processed, the engine normally discards it after checking OrigSendingTime. At business level I never trust the session layer alone: I look up ClOrdID (for orders) or ExecID (for executions) and, if I've seen it, return or keep the current state without acting again. If the ClOrdID exists with different contents, I reject it. PossResend is the harder case because the sequence number is new, so only the business ID can catch it.

**Q3. Why book fills from ExecType rather than OrdStatus?**

ExecType says what happened in this report; OrdStatus says the order's state afterwards. A fill during a pending cancel has ExecType F and OrdStatus 6; a final cancel after partial fills has OrdStatus 4 with CumQty above zero. Booking from OrdStatus loses those shares. I book each ExecType F once by ExecID using LastQty and LastPx, then check that CumQty equals the sum of booked fills.

**Q4. How do you stop customers trading on a stale price?**

Make age and status part of every price. Track feed heartbeats and sequence gaps, distinguish a quiet symbol from a dead feed, measure exchange-to-receive lag, and make the session calendar part of the check. Then decide per consumer what each status allows: no market orders unless fresh, no internal crossing, no stop triggers, and a visible "delayed" label in the app. [Tier 3 of the interview bank](#fin-interview-tier3) pushes this into the earnings-gap scenario.

## Check your understanding

**1. Which field books a position: ExecType or OrdStatus?**

<details><summary>Answer</summary>

**ExecType F**, using LastQty and LastPx, deduplicated by broker plus ExecID. OrdStatus describes the order afterwards and drives the screen.

</details>

**2. The FIX gateway restarts and its sequence store survives. Does a resend happen?**

<details><summary>Answer</summary>

No. The gateway expects exactly the number the client sends, so there's no gap and nothing to resend. A resend happens only when the store was lost, or a message really went missing.

</details>

**3. What happens if the app's price stream is conflated and the feed dies?**

<details><summary>Answer</summary>

Without an age field, the conflated stream keeps sending the last value every 250 ms and it looks live. With age and status in every message, the tile greys out and market orders are blocked once the guard declares the feed stale.

</details>

**4. A fill arrives while the order is PendingCancel. Book it or discard it?**

<details><summary>Answer</summary>

Book it. A cancel is only a request; the fill is a fact. The order stays PendingCancel until ExecType 4 or a cancel reject arrives.

</details>

**5. Ticks for 2,000 symbols: Service Bus or Event Hubs?**

<details><summary>Answer</summary>

Event Hubs, partitioned by symbol, with Capture for replay. Service Bus sessions are for per-order commands and executions, where ordering per order and duplicate detection matter more than throughput.

</details>

**6. Which would you choose for the institutional FIX gateway: autoscaled stateless pods, or active-passive VMs with persistent disks?**

<details><summary>Answer</summary>

Active-passive with persistent disks and a fenced lease. A FIX session has durable state (sequence numbers and the message store), and two live instances on one session corrupt it.

</details>

## Key takeaways

1. **OMS owns the request, EMS owns the execution.** Share IDs and fills, never state.
2. **Book ExecType F, deduplicated by ExecID.** OrdStatus is for screens; fills are for ledgers. OrdStatus 5 is deprecated, and fills during pending states are normal.
3. **Sequence numbers protect the pipe; ClOrdID and ExecID protect the money.** Keep FIX stores durable and run one instance per session.
4. **Every price carries its age.** Distinguish fresh, quiet, delayed, stale, halted and closed, and decide per consumer what each allows.
5. **Conflate for eyes, never for counting.**
6. **23/5 removes the quiet night.** It went live on 6 December 2026: re-plan staleness thresholds, batch windows, DAY orders and FIX session schedules for it.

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
