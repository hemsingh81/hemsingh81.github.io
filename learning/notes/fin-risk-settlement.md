---
title: Chapter 9 · Pre-trade risk, post-trade settlement and market protections
track: Finance Domain
date: 2026-12-02
summary: How a broker stops bad orders before they leave (the SEC Market Access Rule, fat-finger collars, buying power and margin, the intraday margin rules that replaced the pattern day trader rule, marketable limits, locates and kill switches, inside a microsecond budget), how LULD bands, circuit breakers and auctions protect the market, and how a trade becomes settled ownership through allocation, affirmation, CCP clearing, custody, DvP and T+1, with fails and reconciliation, in .NET 10 and Azure.
---

## In short

A trade has two dangerous moments. The first is the **microsecond before the order leaves your building**: once it reaches a market it can fill, and a fill is an obligation you can't take back. The second is the **day after the trade**, when securities and cash must actually change hands. In between, the market has its own seatbelts, which can stop trading in a stock, or in everything, while your order is half done.

This chapter covers all three:

1. **Pre-trade risk.** In the US, **SEC Rule 15c3-5 (the Market Access Rule)** requires a broker with market access to have pre-set credit thresholds, blocks on erroneous orders and regulatory checks, under its "direct and exclusive control". In practice: price and size **collars**, **buying power** reservation, **margin**, short-sale **locates**, **kill switches**, and turning **market orders into marketable limit orders**, all in a few microseconds.
2. **Market protections.** **Limit Up-Limit Down (LULD)** bands stop a stock trading outside a band and pause it for 5 minutes if the band holds for 15 seconds. **Market-wide circuit breakers** halt everything at 7%, 13% and 20% falls. **Auctions** reopen trading at one fair price.
3. **Post-trade.** A fill becomes a **trade**, which is enriched, **allocated**, **confirmed** and **affirmed**, **cleared** through a central counterparty (CCP) that nets it, and **settled** delivery-versus-payment (DvP). The US has settled on **T+1** since 28 May 2024. The EU and UK move to T+1 on **11 October 2027**. India runs T+1 with an optional T+0. When settlement doesn't happen, you have a **fail**, and fails cost money.

The engineering ideas that hold it together:

- **Checks are ordered and short-circuit.** Cheap, absolute checks run first; the one check that changes state, the reservation, runs last.
- **Reserve against the worst price you allow, not the last price you saw.**
- **Only the market can end an order.** A local timeout never releases money.
- **Settlement is a state machine with deadlines,** and every deadline has an owner.

> 🔗 **Deep dive:** this chapter assumes you know the OMS, EMS and FIX from [Chapter 7](#fin-trading-anatomy) and the crossing engine from [Chapter 8](#fin-matching-engine). Settlement postings build on [Chapter 2](#fin-ledger). The cast is on the [story page](#fin-story) and the formulas are in the [cheat sheet](#fin-cheatsheet).

## The financial crisis

### Year 3, month 6, Thursday 10:12: one sticky toggle

ApexWealth & Trade has been trading for six months. Retail customers trade US and Indian stocks from the app, and Smita Chandran's asset management desk sends fund trades through the same platform as **block** orders, split across accounts afterwards.

At 10:12:04 a junior execution trader on Smita's desk enters a routine order for the **Apex Balanced Growth Fund**: buy **1,000** shares of **Lumora Health (LUMORA)**, last traded at **$50.00**. The new blotter has a quantity-unit toggle, **Shares** or **Thousands**, because the same screen books bonds. The toggle remembers its last setting, and his last ticket was a bond. He types `1,000`. The order that leaves is a VWAP algorithm order for **1,000,000 shares**.

What the platform checked:

| Check | What happened |
|---|---|
| Buying power | Skipped: institutional accounts settle DvP through a custodian |
| Per-client credit threshold | Set to $250,000,000 "temporarily" at onboarding; the $50,000,000 order passed |
| Size, notional and ADV collars | None. LUMORA trades about 2,400,000 shares a day, so this was 41.7% of a day |

The trader did exactly what the screen let him do.

### 10:30:00.000: Lumora Health gaps 18% in 50 milliseconds

At 10:30 Lumora publishes results with a surprise trial outcome. The algorithm has bought 86,400 shares at an average of $50.08 so far. Within **50 milliseconds** the best offer jumps from $50.02 to **$59.03**, up 18%. Push notifications go out, and **1,840 retail market buy orders** arrive in three seconds.

Follow one. A retail customer, a schoolteacher, has **$10,000.00** of settled cash. She taps "Buy 190 LUMORA at market". The OMS reserves 190 × $50.02 = **$9,503.80**, the last offer, and routes.

```mermaid
sequenceDiagram
  participant C as Customer app
  participant O as ApexWealth OMS
  participant B as Executing broker
  participant X as Primary listing exchange
  C->>O: Buy 190 LUMORA, market
  O->>O: reserve 190 x 50.02 = 9,503.80
  O->>B: NewOrderSingle, OrdType 1 Market
  B->>X: route
  X-->>B: 60 filled at 54.97 avg
  B-->>O: ExecutionReport, ExecType F, CumQty 60
  Note over X: best bid hits the 55.00 upper band, Limit State
  X->>X: 15 seconds pass, 5-minute trading pause
  O->>O: 30-second timeout, marks order Done, releases 6,205.60
  C->>O: Buy 6,600 of another stock, approved
  X-->>B: reopening auction at 58.40
  B-->>O: ExecutionReport, ExecType F, 130 at 58.40
  O->>O: fill arrives on an order it thinks is finished
```

*A market order has no worst price, so the reservation was a guess. Then a local timer released the guess.*

### 10:30:15: the pause in the middle of an order

LUMORA is a Tier 2 stock under the LULD plan: its band is 10% either side of a $50.00 reference, so trades can print only between **$45.00 and $55.00**. Her order took 60 shares at an average of $54.97; the other 130 waited at the band. At 10:30:00.180 LUMORA entered a **Limit State**, and 15 seconds later the listing exchange declared a **5-minute trading pause**.

ApexWealth's OMS had never seen a pause mid-order. Its 30-second "no response" timer fired, it marked the order **Done** and released the unused reservation. Her app showed $6,701.80 free, and she spent $6,600.00 on another stock. At 10:35:40 LUMORA reopened through an auction at **$58.40**, and the executing broker filled the remaining 130 shares, as its rules said it would.

| Item | Amount |
|---|---|
| Settled cash at 10:30 | $10,000.00 |
| 60 shares at $54.97 | −$3,298.20 |
| Second purchase during the pause | −$6,600.00 |
| 130 shares at $58.40 in the auction | −$7,592.00 |
| **Cash after the reopen** | **−$7,490.20** |

By the close, **312 retail accounts** were negative by **$412,600** in total: debts the brokerage must collect or write off. Padmini Chitnis, the CFO, writes the number on the whiteboard.

The fat-finger algorithm came out of the pause "behind" its VWAP schedule and caught up, buying 151,600 more shares at an average of $58.71 between 10:35:40 and 10:47:10. A desk head spotted it at 10:36, but stopping one parent order meant cancelling child orders by hand in the EMS console. It took **11 minutes 30 seconds**. In total the order bought **238,000 shares for $13,227,348.00**; the fund wanted 1,000, and 237,000 went to ApexWealth's error account. LUMORA closed at $57.10, a paper **gain** of about $355,000. Damodar Pai, the Chief Risk Officer, won't call it good news: "We held $13 million of a stock nobody wanted, with $50 million of unchecked buying behind it. The direction of the price was luck." At 13:00 the clearing firm made an **intraday margin call of $4.2 million** on the concentrated position.

### 21:00: the affirmations that never came

US institutional trades must be **allocated, confirmed and affirmed on trade date** to settle smoothly on T+1, and the industry measures affirmation at **9 p.m. ET**. Smita's desk spent the evening unpicking the fat-finger block, and allocations for **47 other blocks** went out at 22:40. On Friday morning, Venkatesh Gowda's operations team finds **19 settlement fails** worth **$31.6 million**.

```mermaid
pie title The 19 settlement fails on T+1, by root cause
  "Allocation or affirmation after the cut-off" : 11
  "Standing settlement instructions mismatched" : 3
  "Securities on loan, recall too late" : 2
  "Cash leg not funded, FX not done" : 2
  "Error-account trade booked to the wrong account" : 1
```

*Eleven of nineteen fails came from one evening of late paperwork. Fails are mostly a process problem.*

```mermaid
timeline
  title Year 3, month 6, the LUMORA Thursday and Friday
  section Thursday, trade date
    10.12.04 : Fat-finger VWAP order for 1,000,000 LUMORA accepted
    10.30.00.000 : Results published, offer jumps 18% in 50 ms
    10.30.00.180 : LUMORA enters a LULD Limit State at 55.00
    10.30.15 : Five-minute pause, OMS marks orders Done
    10.35.40 : Reopening auction at 58.40, orphan fills arrive
    10.47.10 : Runaway algorithm cancelled by hand
    13.00 : Clearing firm calls 4.2 million of intraday margin
    16.00 : Close, 312 accounts negative by 412,600 dollars
    22.40 : 47 block allocations sent after the 21.00 measure
  section Friday, T+1
    08.00 : 19 settlement fails worth 31.6 million found
    11.00 : Blameless review opens
```

*Four failures, one day. Each was a missing state, a missing limit or a missing deadline.*

### What the incident review found

Damodar opens the review before anyone else can speak: "The trader typed what the screen asked for. The customer spent money the app said she had. Operations did the most urgent thing first. The system let every one of them down, so we're fixing the system."

You've been ApexWealth's principal architect for three weeks. Sudha Kelkar, head of compliance, frames the quarter: "Which controls would we show the SEC as our Rule 15c3-5 controls, and which of them fired yesterday?" The answer is one: a credit threshold set 10 times higher than the fund's whole $25 million daily limit should have been. The findings:

1. **No erroneous-order controls:** no size, notional or volume collars.
2. **Credit thresholds that weren't thresholds,** with no expiry on "temporary" values.
3. **Market orders reserved at the last price,** so an 18% gap made reservations 18% wrong.
4. **Local timeouts ended orders** and released money. Only the market can do that.
5. **No halt-aware order state:** the OMS ignored LULD and halt status.
6. **No kill switch** for a parent order, an account or a strategy.
7. **Allocation was an end-of-day button,** and nobody watched the 21:00 measure.
8. **Fails were discovered, not predicted,** from the depository's morning report.

The goal you write on the whiteboard: **every order has a worst price and a worst size before it leaves; only the market can finish an order; every settlement obligation has a clock, and every clock has an owner.**

## How the business actually works

### Part A: pre-trade risk

#### Why a broker checks orders at all: the Market Access Rule

A broker is like a car-rental desk that lends its insurance to every driver. Orders that reach an exchange through a broker are the **broker's** obligation: if the customer can't pay, the broker must.

Before 2010 some brokers gave clients "unfiltered" access, with orders flowing to exchanges under the broker's name with few checks. The SEC's answer was **Rule 15c3-5**, adopted in November 2010 (Release 34-63241), with most provisions effective from **14 July 2011**. A broker-dealer with market access must have controls that include:

- **Financial controls:** pre-set credit or capital thresholds, per customer and for the firm, that **block orders before entry** if they'd breach the threshold, and controls that **prevent erroneous orders**, such as orders outside price or size parameters or duplicates.
- **Regulatory controls:** pre-order checks for regulatory requirements, and access only for authorised people and systems.
- **Direct and exclusive control:** the broker controls the checks itself, rather than trusting a client's or vendor's system.

The firm must also review its controls regularly; check the rule text for the review and certification duties. A June 2026 SEC proposal would, per one law firm's summary, also amend 15c3-5, so check the current rules.

The case that made the rule famous is **Knight Capital, 1 August 2012**: in 45 minutes its router sent more than 4 million orders while trying to fill 212 customer orders, traded more than 397 million shares and lost more than $460 million. In October 2013 the SEC brought its first Market Access Rule case against the firm, with a $12 million penalty.

ApexWealth routes most orders through **executing brokers**, which run their own 15c3-5 controls, and also runs an **internal crossing engine**. Which firm must run which control is a legal question for Sudha's team. Her rule is simple: ApexWealth runs the full set itself, as the first and fastest layer, and treats the brokers' checks as a second net.

> **Interview tip:** for "what does 15c3-5 require?", give the three parts (thresholds that block before entry, erroneous-order blocks, regulatory checks) and the phrase "direct and exclusive control". Then translate: in-process checks, before the order leaves, that the firm owns and can change in seconds.

#### Fat-finger collars: price, size and notional

A **fat-finger** error is a typing error: an extra zero, the wrong unit. The defence is a **collar**, a band around "normal" outside which an order is rejected or held for approval.

**Price collars** compare a limit price with a reference: the best offer for a buy, the best bid for a sell. ApexWealth's illustrative bands:

| Reference price | Retail collar | Institutional collar |
|---|---|---|
| Below $1.00 | 20% | 15% |
| $1.00 to $10.00 | 10% | 7% |
| Above $10.00 | 5% | 3% |

A buy limit at $90.00 when the offer is $50.02 is almost certainly a typo, and it's rejected. Ambika Sawant, the quant, wants bands scaled by each stock's volatility; fine, as long as they're computed off the hot path and published as plain numbers.

**Size**, **notional** (price × quantity) and **volume** collars (percentage of average daily volume, ADV) would each have stopped the fat finger:

| Collar (illustrative institutional values) | Limit | Fat-finger order | Verdict |
|---|---|---|---|
| Max shares per order | 100,000 | 1,000,000 | Reject |
| Max notional per order | $5,000,000 | $50,000,000 | Reject |
| Max % of ADV | 10%, so 240,000 | 41.7% | Reject |
| Unusual for this client | 20 × the 90-day median of $48,000 = $960,000 | $50,000,000 | Hold for approval |
| Per-client daily credit threshold | $25,000,000 | $50,000,000 | Reject |

Several collars matter because they fail differently: a size collar ignores price, a notional collar catches a right quantity at a wrong price, and an ADV collar catches an order that's small in dollars but huge for a thin stock. **Duplicate checks** (same account, symbol, side, quantity and price within a second) usually hold rather than reject, and never block cancels.

> **Watch out!** A collar needs a **fresh** reference price. A collar against a quote that's 4 seconds stale (the [Chapter 7](#fin-trading-anatomy) problem) protects the wrong number. When market data is stale, reject orders that need a reference price.

#### Buying power: what a customer can spend right now

**Buying power** is the cash balance minus everything already promised. For a **cash account**:

> buying power = settled cash + unsettled sale proceeds usable for purchases − reservations for open buys − pending withdrawals − fee buffer

The schoolteacher's order, before and after the fix:

| Line | Old design | New design |
|---|---|---|
| Order | Buy 190 LUMORA at market | Buy 190 LUMORA, marketable limit $52.52 |
| Reservation price | Last offer, $50.02 | Limit price, $52.52 |
| Reservation, with a $5.00 fee buffer in the new design | $9,503.80 | $9,983.80 |
| Remaining buying power | $496.20 | $16.20 |
| Worst possible debit | Unbounded | $9,983.80 |

With the new design the worst case is known before the order leaves. If LUMORA gaps to $59, the order fills up to $52.52 or rests as a limit order she can cancel. Her balance can't go negative.

> **Aha!** Buying power is a **reservation system**, like airline seats. The seat is held from booking, and released only when the airline confirms boarding (a fill) or cancellation (the venue's cancel), never when your own clock gets bored.

Cash accounts have one more subtlety: buying with unsettled proceeds and selling the new shares before paying for them can be a "good faith" or "free-riding" violation under Regulation T. T+1 shortens the window but doesn't remove the rule; check the current rules before coding it.

#### Margin accounts, with numbers

A **margin account** lets the customer borrow from the broker against their securities. In the US, **initial margin** (how much of a purchase the customer funds) has long been 50% under Regulation T, and FINRA Rule 4210 sets a **maintenance** floor (25% for most long positions), which brokers raise with a "house" level. ApexWealth uses 30%. Check the current rules for the exact figures.

A margin customer deposits **$20,000.00**:

| Step | Calculation | Result |
|---|---|---|
| Buying power at 50% initial margin | $20,000.00 ÷ 0.50 | $40,000.00 |
| Buys 600 LUMORA at $50.00 | 600 × $50.00 | $30,000.00 position |
| Loan from the broker | $30,000.00 − $20,000.00 | $10,000.00 |
| Equity | $30,000.00 − $10,000.00 | $20,000.00, 66.7% of the position |
| Remaining buying power | ($20,000.00 − $30,000.00 × 0.50) ÷ 0.50 | $10,000.00 |

A **margin call** comes when equity falls to 30% of the position: (V − $10,000) ÷ V = 0.30, so V = **$14,285.71**, or **$23.81 a share**, a 52% fall. An 18% fall to $41.00 leaves equity at 59.3%. The danger isn't the call; it's a margin order reserved at the last price, which can push the account past its initial margin in a gap, a regulatory breach as well as a credit loss.

In India, SEBI's upfront margin regime requires brokers to collect margin before or at the time of the trade, with exchange-set margin components that change often; check the current SEBI rules. The consequence is the same: the margin check runs before the order leaves.

#### Intraday margin replaces the pattern day trader rule

Most material on US day trading describes the **pattern day trader (PDT)** rule: four day trades in five business days, then **$25,000** minimum equity. That rule is gone. On **14 April 2026** the SEC approved FINRA's change to **Rule 4210** (SR-FINRA-2025-017), replacing the day-trading margin rules with **intraday margin standards** and removing the PDT definition, the four-in-five test and the $25,000 minimum. It took effect on **4 June 2026**, and firms may phase in compliance until **20 October 2027** (FINRA Regulatory Notice 26-10). Check the rule text for the calculation itself.

For a system, the old rule was a **counting** problem: count trades nightly, set a flag. The new one is an **exposure** problem: margin applies to the positions a customer builds and unwinds during the day, so it must be computed on every fill and checked on every order. ApexWealth runs both models side by side until its cut-over, logging where they disagree so Sudha's team can see the customer impact.

> **Watch out!** Candidates and blog posts trained on older material still quote the $25,000 rule as current. Treat any margin rule you learned before 2026 as "check the current rules".

#### Market orders become marketable limit orders

A **marketable limit order** is a limit order priced to execute immediately against the current quote, with a ceiling. Converting every market order into one gives every order a **worst price**:

> buy limit = best offer × (1 + collar), rounded **down** to the tick; sell limit = best bid × (1 − collar), rounded **up**

For LUMORA at 10:30:00.040, with a 5% collar and a $0.01 tick: $50.02 × 1.05 = $52.521, rounded down to **$52.52**. The order goes out as a Day limit at $52.52, and the reservation is 190 × $52.52 + $5.00 = **$9,983.80**. Rounding a buy ceiling up would let her pay a cent more than she was told while reserving a cent less than the worst case, so round towards safety.

In a calm market the order fills at the best available price, well below the ceiling. In a gap it fills up to $52.52 and rests, and the app says plainly: "Your order is waiting at $52.52 because the price moved more than 5%." Raising the limit runs the full pipeline again. Disclose the collar, let customers set their own limit, and remember that best execution duties (FINRA Rule 5310) still apply: a collar protects against unbounded prices, it isn't a licence to fill worse.

#### Short sales and locates

A **short sale** sells borrowed shares. If you can't borrow them, you can't deliver, and the trade fails. Under US **Regulation SHO**, before accepting a short sale a broker must have borrowed the security, arranged to borrow it, or have reasonable grounds to believe it can be borrowed in time: the **locate**. Reg SHO also has close-out rules for fails and a price test after a large intraday fall. India allows retail short selling in the cash market only in limited forms, with delivery enforced by the clearing corporation. The details and exceptions matter, so check the current rules.

For the system, a locate is a lookup against an **easy-to-borrow (ETB) list** or a **locate inventory** from the stock-loan desk. Two traps: **marking** (selling 100 shares when you hold 60 is 60 long and 40 short, needing a locate for 40), and **consumption** (two orders can't use the same located shares). That makes locates stateful, like buying power, so they're reserved at the end of the pipeline.

#### Kill switches

A **kill switch** stops trading at a chosen scope, immediately, without anyone needing to understand the code. Knight Capital's 45 minutes and ApexWealth's 11 minutes 30 seconds both measure a missing one. ApexWealth's design has six scopes: **parent order or algo, account, strategy, symbol, FIX session or route, and the whole firm**, each with named people allowed to press it. The rules:

1. **Kill means block new orders and cancel open ones, never flatten.** Closing positions is a trading decision.
2. **It's check number one,** an in-memory flag read in nanoseconds, in the risk engine, router and crossing engine alike.
3. **Idempotent, effective everywhere in under a second, and audited** in an append-only record.
4. **Tested weekly** in production on a test account. A switch that's never pressed doesn't work.
5. **Automatic triggers** too: message-rate, fill-rate and loss limits can press it before a human notices.

#### Where each check sits, and the latency budget

Controls live in layers. The app warns; the risk engine decides; every later layer is a second net.

```mermaid
flowchart LR
  App["Customer app<br/>soft warnings only"] --> GW["Order gateway<br/>auth, schema, throttle"]
  GW --> Risk["Pre-trade risk engine<br/>hard checks, in-process"]
  Risk --> OMS["OMS<br/>order state, journal"]
  OMS --> Cross["Internal crossing engine<br/>fractional and odd lots"]
  OMS --> SOR["EMS and smart router<br/>venue rules, halt state"]
  SOR --> Brk["Executing broker<br/>its own 15c3-5 controls"]
  Brk --> Venue["Exchange<br/>LULD, price bands"]
  Kill["Kill switch flags"] --> Risk
  Kill --> Cross
  Kill --> SOR
  Halt["Halt and LULD feed"] --> Risk
  Halt --> Cross
  Halt --> SOR
```

*The kill switch and halt state feed every component that can trade, from the same source.*

ApexWealth's illustrative budget for an institutional order, gateway in to wire out, on a tuned .NET 10 service with dedicated cores. These are targets, not guarantees:

| Stage | p50 target | p99 target |
|---|---|---|
| Gateway: parse FIX, session, throttle | 8 µs | 20 µs |
| Risk: all stateless checks | 1.5 µs | 4 µs |
| Risk: buying-power and locate reservation | 0.5 µs | 2 µs |
| OMS: order ID and state transition | 1 µs | 3 µs |
| Journal write to local NVMe, batched | 10 µs | 40 µs |
| Router: venue selection and encoding | 6 µs | 15 µs |
| **Total** | **about 27 µs** | **about 84 µs** |

The risk checks are this cheap because their data (limits, positions, quotes, halt flags, ETB list) is in memory in the same process, each check is a few integer comparisons with no allocation, and each account is owned by one thread, so the reservation needs no lock. A retail order from a phone has tens of milliseconds of network in front of it, but the engine stays at microseconds: 1,840 orders in three seconds turn a slow engine into a queue, and a queue in a fast market means stale reference prices.

```mermaid
quadrantChart
  title Pre-trade checks, latency cost vs loss prevented
  x-axis Cheap to run --> Expensive to run
  y-axis Prevents small losses --> Prevents large losses
  quadrant-1 Run late, keep fast
  quadrant-2 Run first, always
  quadrant-3 Run early, cheap hygiene
  quadrant-4 Move off the hot path
  Kill switch flag: [0.05, 0.95]
  Halt and LULD state: [0.1, 0.8]
  Size and notional collar: [0.12, 0.9]
  Price collar: [0.18, 0.85]
  Restricted list: [0.2, 0.5]
  Message rate throttle: [0.08, 0.4]
  Duplicate order check: [0.35, 0.45]
  Credit threshold: [0.4, 0.9]
  Buying power reservation: [0.55, 0.95]
  Locate reservation: [0.6, 0.6]
  Best execution review: [0.9, 0.3]
```

*Cheap and absolute first, stateful last, and anything slow, like best-execution review, off the hot path.*

### Part B: market protections

#### LULD: the speed bumps on every stock

**Limit Up-Limit Down (LULD)** puts a moving band around every US-listed stock: guard rails on a mountain road. You can drive anywhere between them, and if you hit one for long enough, everyone stops for five minutes to look at the map. Per the LULD Plan:

- **Reference price:** the mean price of eligible trades over the prior 5 minutes, computed by the securities information processors (SIPs), updated only when it moves at least 1%.
- **Bands:** Tier 1 (S&P 500, Russell 1000, selected ETPs) above $3.00 gets **5%**; Tier 2 above $3.00 gets **10%**; both use **20%** from $0.75 to $3.00; below $0.75 the band is the lesser of **$0.15 or 75%**. Bands **double** in the last 25 minutes of regular trading for Tier 1 and for Tier 2 stocks below $3.00.
- **Limit State:** when the national best bid reaches the upper band (or the best offer the lower band). Trades can still print at or inside the band.
- **Trading pause:** if the Limit State doesn't clear within **15 seconds**, the primary listing exchange declares a **5-minute pause**, and trading resumes through its reopening auction.
- **Overnight:** plan amendments add **20% overnight bands** for both tiers, static from 9 p.m. to 4 a.m. ET, for 23/5 trading. The SIPs plan to run overnight from 6 December 2026; that's scheduled, not live, as of 2 December 2026, so check the status.

LUMORA on the Thursday:

| Item | Value |
|---|---|
| Tier and band | Tier 2, above $3.00, so 10% |
| Reference, lower and upper band | $50.00, $45.00, $55.00 |
| Limit State | 10:30:00.180, best bid at $55.00 |
| Pause | 10:30:15.180 |
| Reopened | 10:35:40 at $58.40, after an extended auction |
| New bands | $52.56 to $64.24 |

So "LUMORA gapped 18% in 50 ms" means the **quotes** moved 18%. The **trades** couldn't follow, because LULD held them at $55.00 until the pause, and the auction then found one fair price. The protection worked. ApexWealth just didn't know it was happening.

```mermaid
stateDiagram-v2
  [*] --> Normal
  Normal --> LimitState: NBB at upper band or NBO at lower band
  LimitState --> Normal: back inside the band within 15 seconds
  LimitState --> Paused: 15 seconds without clearing
  Paused --> ReopeningAuction: 5 minutes elapse
  ReopeningAuction --> Normal: auction prints, new reference and bands
  ReopeningAuction --> ReopeningAuction: imbalance, auction extended
  Normal --> Halted: regulatory or news halt
  Halted --> ReopeningAuction: halt lifted
```

*The risk engine, OMS, router and crossing engine need this state per symbol, from the same feed, at the same moment.*

| Component | Limit State | Paused or halted |
|---|---|---|
| Risk engine | Cap buy limits at the upper band | Reject new orders by policy; never release reservations |
| OMS | Keep orders working | Mark orders paused; no timeouts |
| Router | Price inside the band | Hold or send to the auction, per the broker's rules |
| Crossing engine | Cross only inside the band | Stop crossing the symbol |
| Customer app | "Price limit reached" | "Trading paused in LUMORA, your order is waiting" |

#### Market-wide circuit breakers

LULD protects one stock. **Market-wide circuit breakers** protect the whole US market, measured against the **prior day's S&P 500 close**:

| Level | Fall | Effect |
|---|---|---|
| 1 | 7% | 15-minute halt if triggered after 9:30 a.m. and before 3:25 p.m. ET; no halt at or after 3:25 p.m. |
| 2 | 13% | 15-minute halt, same window |
| 3 | 20% | Halt for the rest of the day, at any time |

Levels 1 and 2 can each trigger once a day. With a prior close of 6,000, the triggers are 5,580, 5,220 and 4,800. Resuming after a Level 3 halt under 23/5 trading is the subject of 2026 exchange filings that are still proposals; check the current rules.

```mermaid
flowchart TB
  Start["S and P 500 falls vs prior close"] --> L3{"Down 20% or more?"}
  L3 -->|"yes"| Halt3["Level 3<br/>halt for the rest of the day"]
  L3 -->|"no"| L2{"Down 13% or more,<br/>Level 2 not yet used?"}
  L2 -->|"yes"| T2{"Before 3.25 p.m. ET?"}
  T2 -->|"yes"| Halt2["Level 2<br/>15-minute halt"]
  T2 -->|"no"| Cont["Trading continues"]
  L2 -->|"no"| L1{"Down 7% or more,<br/>Level 1 not yet used?"}
  L1 -->|"yes"| T1{"Before 3.25 p.m. ET?"}
  T1 -->|"yes"| Halt1["Level 1<br/>15-minute halt"]
  T1 -->|"no"| Cont
  L1 -->|"no"| Cont
```

*A market-wide halt is a halt on every symbol at once. If you handle one pause correctly, you handle this, provided you can process thousands of state changes in one burst.*

> **War story:** On 6 May 2010, the Flash Crash, a fund complex's automated programme to sell 75,000 E-mini futures contracts (about $4.1 billion) ran at 9% of volume with no regard to price or time, and interacted with high-frequency traders pulling liquidity. The CME's Stop Logic paused the E-mini for 5 seconds at 2:45:28 p.m. and the market recovered. The joint CFTC-SEC staff report led to single-stock circuit breakers and later LULD. A sell programme with a size but no price limit is the institutional twin of a retail market order.

#### Volatility auctions and reopening

An **auction** collects orders for a short period without matching them, then finds the single price at which the most shares can trade. It's a shop that collects everyone's bids for five minutes at the start of a sale, instead of opening the doors to a scrum. Opening and closing auctions run daily; **volatility auctions** run when a price moves too far, too fast.

- **US:** the primary listing exchange runs a reopening auction after a LULD pause or a halt, and can extend it when there's a big imbalance.
- **EU and UK venues** commonly use **volatility interruptions**: a trade outside a static or dynamic range stops continuous trading and starts a short auction. Ranges and durations are set per venue and instrument.
- **India** uses static per-stock **price bands** (the price can't leave the band for the day; there's no auction) and **index-based market-wide circuit breakers** at different thresholds from the US.

Check each venue's rulebook for the numbers. For your systems, an auction is a different **matching phase** with different valid order types, so the router must know the phase and the app must explain why "buy now" became "your order joins the reopening auction".

### Part C: post-trade

The execution report with **ExecType F (Trade)** is the moment of the trade. Everything after it turns that message into legal ownership on the right account, with the right cash, on the right day.

#### Trade capture and enrichment

A FIX fill has symbol, side, quantity, price and execution ID. Settlement needs more, so **enrichment** adds it:

| Field | Source |
|---|---|
| ISIN, CUSIP, settlement currency | Security master ([Chapter 4](#fin-security-master)) |
| Trade and settlement date | Venue clock plus the market's holiday calendar |
| Commission and fees | Fee schedule per account and venue |
| Clearing route | Net settlement at the CCP, or trade-for-trade |
| Standing settlement instructions (SSIs) | The client's custodian and depository accounts |
| Account, or block awaiting allocation | The OMS order |

Trade records are **immutable**. A correction is a new record referring to the original (or a FIX ExecType G TradeCorrect or H TradeCancel), and the **execution ID** is the idempotency key, because resends and drop copies deliver the same fill twice ([Chapter 7](#fin-trading-anatomy)). Settlement dates hide quiet bugs: T+1 means one **business day** in the settlement market's calendar, so a Friday trade settles on Monday, or Tuesday after a holiday, and an Indian customer's US trade settles on the US calendar while the rupees move on Indian banking days.

#### Allocation, affirmation and confirmation

Retail trades are booked to one account at order time. Institutional trades usually aren't: Smita's desk sends one **block** for many accounts, which is cheaper and fairer, and splits it afterwards.

- **Allocation:** the manager tells the broker how to split the block.
- **Confirmation:** the broker sends each allocated trade's details to the manager and custodian.
- **Affirmation:** the manager or custodian agrees they're right, and the trade can flow into automated settlement.

The SEC release that moved the US to T+1 also added **Rule 15c6-2**, requiring same-day allocation, confirmation and affirmation; check the rule text for exactly what a broker must have in place. DTCC tracks the share of trades **affirmed by 9 p.m. ET on trade date**: **94.80%** in its April 2026 snapshot, up from 88.39% in May 2024.

A block that went right that Thursday: 30,000 shares of the fictional **Corvane Logistics (CRVNLG)** in three fills of 12,000 at $24.10, 10,000 at $24.16 and 8,000 at $24.22, for $724,560.00 in total, an average of **$24.152**. Every account gets the average price, so none is favoured with the cheapest fill:

| Account | Shares | Value at $24.152 |
|---|---|---|
| Apex Balanced Growth Fund | 18,000 | $434,736.00 |
| Model portfolio, growth | 7,500 | $181,140.00 |
| Model portfolio, income | 4,500 | $108,684.00 |
| **Total** | **30,000** | **$724,560.00** |

When the average doesn't divide neatly, a written policy says how prices are rounded and where leftover fractions go. Allocation intent must be recorded **before** the order is sent, because choosing the split after seeing the prices can favour one client over another.

```mermaid
sequenceDiagram
  participant PM as Smita's desk, investment manager
  participant BD as ApexWealth broker-dealer
  participant M as Institutional matching service
  participant CU as Fund custodian
  participant D as DTC, depository
  PM->>BD: block order, buy 30,000 CRVNLG, allocation intent recorded
  BD-->>PM: fills, average 24.152
  PM->>M: allocation, 18,000 fund, 7,500 growth, 4,500 income
  BD->>M: confirmations per account
  M->>M: match allocation against confirmation
  M-->>CU: matched confirmation for the fund account
  CU->>M: affirm, SSIs agree
  Note over PM,CU: target all affirmed before 21.00 ET on T
  M->>D: affirmed trades eligible for automated settlement
  D-->>CU: settlement on T+1, shares against cash
```

*Three letters crossing in the post, and T+1 gives them one evening.*

#### Clearing through a CCP: novation, netting and margin

**Clearing** is working out who owes what to whom, and making sure they can pay. In US equities a **central counterparty (CCP)**, NSCC (part of DTCC), does it; in India, the exchanges' clearing corporations. A CCP does three things.

**Novation.** When A buys from B, the CCP becomes the buyer to B and the seller to A, so neither cares whether the other can pay: an escrow agent who guarantees both sides of every house sale in the country.

**Netting.** With every trade facing the CCP, each member's trades in a stock collapse to **one** net obligation. ApexWealth's LUMORA trades on the Thursday, illustratively: gross buys of 400,000 shares ($22,000,000.00) and gross sells of 360,000 ($19,620,000.00) net to **receive 40,000 shares and pay $2,380,000.00**. Instead of 760,000 shares moving, 40,000 do: 95% fewer.

```mermaid
flowchart LR
  subgraph before["Bilateral, before novation"]
    A1["ApexWealth"] -->|"buys 100"| B1["Broker B"]
    A1 -->|"sells 60"| C1["Broker C"]
    B1 -->|"buys 40"| C1
  end
  subgraph after["Through a CCP, after novation and netting"]
    B2["Broker B<br/>net deliver 60"] --> CCP["CCP<br/>buyer to every seller,<br/>seller to every buyer"]
    CCP --> A2["ApexWealth<br/>net receive 40"]
    CCP --> C2["Broker C<br/>net receive 20"]
  end
```

*Three bilateral exposures become exposures to one well-capitalised counterparty, and many movements become one per member per security.*

**Margin.** A CCP collects **margin** (clearing fund deposits at NSCC) sized to each member's unsettled risk, and calls more **intraday** when risk jumps. The CPMI-IOSCO **Principles for Financial Market Infrastructures** require resources to cover the default of the largest participant (**Cover 1**), or the two largest (**Cover 2**) for CCPs that are systemically important in several jurisdictions or have a more complex risk profile. On 27 January 2021, during the GameStop volatility, NSCC made intraday margin calls of **$6.9 billion** from 36 clearing members. ApexWealth's $4.2 million call was the same mechanism at a smaller scale. Padmini's lesson: concentration in one volatile stock is a **liquidity** event, because margin cash is due today.

#### Custody and DvP settlement

**Custody** is safekeeping. Shares are records at a **central securities depository (CSD)**: DTC in the US, and India's two depositories. Brokers and custodians hold accounts there, customers' holdings sit in their books underneath, and custodians also handle corporate actions and income.

**Settlement** is when ownership and cash change hands, and the rule that makes it safe is **delivery versus payment (DvP)**: securities move if and only if cash moves, at the same moment, in the same system. Without it, one side could deliver and never be paid, which is **principal risk** on the whole trade value. The BIS's classic models do DvP gross for both legs, gross securities with net cash, or net for both; NSCC's continuous net settlement is close to the last for members' equity obligations, while affirmed institutional trades settle trade-for-trade at DTC. Check DTCC's documentation for current cycles.

#### T+1 market by market

```mermaid
timeline
  title Settlement cycles for cash equities
  2023 : India completes T+1 for all stocks, 27 January
  2024 : India optional T+0 beta starts, 28 March
       : Canada and Mexico move to T+1, 27 May
       : US moves to T+1, compliance date 28 May
  2025 : India widens optional T+0 to the top 500 stocks from 31 January
       : EU adopts Regulation 2025/2075, in force 3 November
  2027 : EU and UK target T+1 on 11 October
```

*The US, Canada, Mexico and India are on T+1. Europe follows in October 2027. No major market runs mandatory T+0.*

| Market | Today | What's changing |
|---|---|---|
| US | T+1 since **28 May 2024** (amended Rule 15c6-1) | 23/5 trading; tick-size and access-fee rules (612 and 610(c)) due November 2027 |
| EU | T+2 | **T+1 from 11 October 2027** under Regulation (EU) 2025/2075, amending CSDR; settlement-discipline rules (Delegated Regulation (EU) 2026/1536) phase in, so check the dates |
| UK | T+2 | **T+1 targeted for 11 October 2027**; HM Treasury published a draft instrument in November 2025, and the final one hasn't been laid yet |
| India | T+1 for all stocks since 27 January 2023 | **Optional T+0** for the top 500 stocks alongside T+1, from 31 January 2025; some later deadlines were extended, so check SEBI's circulars |

In rupees: a customer in Pune buys 50 shares of the fictional **Narmada Cement Works (XNRMCW)** at ₹2,340.50 on a Tuesday. The consideration is ₹117,025.00, plus illustrative charges and taxes of ₹142.00 (check the current schedule), and the broker collects the full ₹117,167.00 upfront. On T+1, Wednesday, funds are paid in and the shares are credited to her depository account; if XNRMCW is on the eligible list and both she and the broker opt in, T+0 settles the same day.

US T+1 has a sting for foreign investors: someone in India or Europe buying US stocks must fund dollars on T, often after their own FX market has closed. Two of ApexWealth's 19 fails were exactly that.

#### The T+1 settlement day

```mermaid
gantt
  title US T+1 settlement day for ApexWealth, illustrative ET times
  dateFormat YYYY-MM-DD HH:mm
  axisFormat %H:%M
  section Trade date T
  Regular trading session :t1, 2027-01-07 09:30, 390m
  Trade capture and enrichment, continuous :t2, 2027-01-07 09:30, 420m
  Allocations from the asset management desk :crit, t3, 2027-01-07 16:00, 180m
  Confirmations and affirmations :crit, t4, 2027-01-07 16:15, 285m
  Affirmation measured at 21.00 :milestone, m1, 2027-01-07 21:00, 0m
  CCP netting and settlement projections :t5, 2027-01-07 19:00, 240m
  Treasury funding plan for T+1 :t6, 2027-01-07 20:00, 120m
  section Settlement date T+1
  Overnight settlement processing at the depository :t7, 2027-01-07 23:30, 420m
  FX and cash funding for foreign clients :t8, 2027-01-08 06:00, 180m
  Daytime settlement and fail detection :crit, t9, 2027-01-08 08:00, 420m
  Fail management and buy-in decisions :t10, 2027-01-08 10:00, 360m
  Three-way reconciliation :t11, 2027-01-08 15:00, 180m
```

*Times are illustrative; check DTCC's and your clearing firm's schedules. Under T+1 the critical path runs through the evening of trade date.*

Under T+2 there was a whole business day for allocations and affirmations. Under T+1 there are about five evening hours between the close and the affirmation measure, and every manual step in them is a fail risk.

#### Settlement fails: causes, penalties and buy-ins

A **fail** is a settlement that doesn't happen on the intended date because securities or cash weren't delivered. Fails are normal at low rates: in DTCC's April 2026 snapshot the **NSCC fail rate was 2.14%** (2.00% before T+1) and the **DTC rate 3.01%** (2.83% before). The usual causes, roughly by frequency at ApexWealth:

1. **Late or mismatched allocation and affirmation.**
2. **Wrong standing settlement instructions** after a custodian account changed.
3. **Securities not available:** a short without a good locate, a stock-loan recall too late, or a chain where your delivery depends on someone else's receipt.
4. **Cash not available:** funding or FX not done.
5. **Corporate actions** between trade and settlement ([Chapter 4](#fin-security-master) has the split story).
6. **Operational outages:** a batch or file that didn't arrive.

What a fail costs depends on the market. In the **EU**, CSDR makes CSDs charge the failing participant a daily **cash penalty**, a rate times the value of the failed instruction, passed to the receiver; the rates vary by asset type and the discipline rules are changing with T+1, so check the current Delegated Regulation. CSDR's **mandatory buy-in** regime has been reformed into a last resort; check its status. In the **US**, Reg SHO requires close-outs of certain fails to deliver, and NSCC's rules let a receiving member initiate a **buy-in**. In **India**, the clearing corporation **auctions** undelivered shares at the defaulting seller's cost. Check the current rules for every deadline.

A **buy-in** means the receiver buys the shares in the market and charges the failing side the difference. A fail on 1,000 LUMORA sold at $50.00 and bought in at $57.10 costs 1,000 × $7.10 = **$7,100.00** plus costs. Fails in a rising stock are expensive.

```mermaid
flowchart TB
  Detect["Pending instruction<br/>at a cut-off"] --> Classify{"Cause known?"}
  Classify -->|"SSI or data error"| Fix["Correct and resubmit<br/>same day"]
  Classify -->|"securities short"| Short{"Can we borrow<br/>or recall in time?"}
  Short -->|"yes"| Borrow["Borrow, deliver,<br/>partial settle if allowed"]
  Short -->|"no"| Comms["Tell counterparty,<br/>agree a new date"]
  Classify -->|"cash short"| Fund["Treasury funds,<br/>FX same day"]
  Classify -->|"counterparty failing"| Chase["Chase, then claim<br/>or initiate buy-in"]
  Comms --> Age["Age the fail daily<br/>penalties accrue"]
  Age --> BuyIn{"Close-out deadline<br/>reached?"}
  BuyIn -->|"yes"| Close["Buy-in or close-out<br/>cost to the failing side"]
  BuyIn -->|"no"| Age
  Fix --> RCA["Root cause logged<br/>in the fails register"]
  Close --> RCA
```

*Venkatesh's fail workflow: every fail gets a cause, an owner, an age and a cost, and every cause feeds a weekly fix list.*

#### Reconciliation: Venkatesh's three-way match

**Reconciliation** proves every morning that three sets of books agree: what **ApexWealth** thinks happened, what the **clearing firm or CCP** says, and what the **depository, custodian and bank** say ApexWealth holds. It's Padmini's ledger reconciliation from [Chapter 2](#fin-ledger), extended to positions.

| Reconciliation | ApexWealth side | External side | Typical break |
|---|---|---|---|
| **Trade** | Trade store, by execution ID | Clearing firm's trade report | Fill booked twice; orphan fill after a timeout |
| **Position** | Positions per account and security | Depository and custodian statements | Split not applied; error-account shares on a customer |
| **Cash** | Cash ledger per account and settlement bank | Bank statement and CCP money report | Margin call funded but not booked |

Every **break** gets a type, owner, age and value. Breaks older than a day go to Damodar's weekly risk report; breaks over $100,000 or three days old go to him the same day. The LUMORA Thursday produced 412 trade breaks, almost all orphan fills, and the fix wasn't "reconcile harder" but the order state machine that stops orphan fills existing. Reconciliation is the safety net, not the trapeze.

> 🔗 **Deep dive:** reconciliation as the net behind idempotency and sagas is in [Step 10: reconciliation, the safety net](#services-resilience/h-step-10-reconciliation-the-safety-net) in the Services track.

## Boundaries, compliance and anti-patterns

### Hard domain rules

1. **Every order has a worst price and a worst size before it leaves.** Market orders are converted to marketable limits with a collar, and the reservation uses the limit price.
2. **Only the market ends an order.** Filled, cancelled, expired and rejected states come from execution reports (ExecType F, 4, C, 8), never from a local timer. A timeout moves an order to `StatusUnknown`, keeps the reservation, and triggers a status request.
3. **Reserve before routing; release only on a terminal report.** A fill converts reserved buying power into a debit; a confirmed cancel releases the rest.
4. **Stateless checks first, stateful checks last.** A rejected order must never leave a reservation behind.
5. **The kill switch is check number one** and is read from memory.
6. **Halt and LULD state is shared truth.** The risk engine, OMS, router and crossing engine read the same per-symbol state from the same feed.
7. **Execution ID is the idempotency key for fills; instruction ID for settlement events.** Duplicates are expected and harmless.
8. **Trades are immutable.** Corrections are new records that point at the old one.
9. **Money is `decimal` at the edges and integer minor units in the hot path.** Prices are integer ticks (1/10,000 of a dollar for US equities, so sub-penny prices fit). No `double`, ever ([Chapter 2](#fin-ledger) has the $14,000 reason).
10. **Every settlement obligation has a deadline and an owner.** Allocation by 19:00, affirmation by 21:00 ET on T, funding plan by 22:00, fails triaged by 10:00 on T+1 (ApexWealth's internal targets).

### When to use which architecture

| Need | Use | Not |
|---|---|---|
| Microsecond pre-trade checks | In-process risk engine, one thread per account shard, all data in memory | A call to Redis, SQL or another service per order |
| Buying power shared with the app and other services | Single-writer engine as truth, projected to Azure Managed Redis for reads | Redis as the only copy, with read-modify-write from many services |
| Ordered per-account post-trade work | Service Bus **sessions** with the account ID as session ID | A plain queue with competing consumers |
| High-volume trade and market-data streams | Event Hubs, partitioned by account or symbol | Service Bus for millions of ticks per second |
| Durable trade and settlement records | Azure SQL Database with append-only ledger tables | Mutable rows with `UPDATE status` and no history |
| Regulatory record retention | Immutable Blob Storage with a **locked** time-based retention policy | Ordinary blobs with a "please don't delete" note |
| Tamper-evident audit of limit changes and kill-switch presses | Azure confidential ledger, or ledger tables with digests | Application logs |
| Settlement workflow over hours and days | A deterministic state machine per instruction, driven by events | A nightly batch that "fixes up" statuses |

> **How to choose:** put anything on the order path that must take microseconds in one process, with no network hop. Put anything that takes seconds to days (allocation, affirmation, settlement, fails) on durable messaging with per-account ordering. Never let the slow world's tools leak into the fast path, and never let the fast path's in-memory state be the only record.

### Regulatory and risk boundaries

- **US Market Access Rule (15c3-5):** credit and capital thresholds, erroneous-order blocks and regulatory checks, pre-order, under the firm's direct and exclusive control. Limit changes must be controlled, audited and reviewed.
- **Margin:** Regulation T for initial margin; FINRA Rule 4210 for maintenance and, from 4 June 2026, intraday margin standards in place of the pattern day trader rule. Firms may phase in until 20 October 2027.
- **Short sales:** Regulation SHO locates, marking, close-outs and the price test. Check the current rules.
- **Market protections:** the LULD Plan and circuit breaker rules complement your collars; they don't replace them.
- **Settlement:** SEC Rules 15c6-1 (T+1) and 15c6-2 (same-day allocation, confirmation and affirmation); EU CSDR as amended for T+1 from 11 October 2027, with its settlement-discipline penalties; the UK's planned T+1 on the same date; SEBI's T+1 and optional T+0.
- **Records:** broker-dealer records must be kept in a compliant non-rewriteable form; Azure immutable Blob Storage with a locked policy has been assessed against SEC 17a-4(f), FINRA 4511 and CFTC 1.31(c)-(d).
- **Best execution:** FINRA Rule 5310 in the US, MiFID II Article 27 in the EU. Collars protect customers; they must not be used to fill them worse.
- **India:** SEBI's upfront margin and broker risk-control requirements, plus exchange-level checks. Check the current circulars.

This is a map, not legal advice. Sudha's team owns the interpretation, and every threshold in this chapter is illustrative.

The anti-patterns the review named:

| Anti-pattern | Why it hurts | Fix |
|---|---|---|
| "Temporary" limits | They become permanent | Limits with an expiry date and an owner |
| Kill switch as a runbook | Takes minutes; Knight Capital had 45 | One call, all scopes, tested weekly |
| Buying power read from a cache, then written back | Two orders read the same balance and both spend it | Single writer per account, or an atomic reserve |
| Allocation as an end-of-day button | T+1 leaves an evening, not a day | Allocation intent before the order; allocations streamed as fills arrive |

## Data model and state machine

### Tables

The core tables, in Azure SQL Database. Money is `decimal(19,4)`; prices in the hot path are `bigint` ticks and are stored as both.

```sql
CREATE TABLE risk.RiskLimit (
    LimitId          bigint IDENTITY PRIMARY KEY,
    Scope            varchar(16)   NOT NULL,  -- FIRM, ACCOUNT, STRATEGY, SYMBOL
    ScopeKey         varchar(64)   NOT NULL,
    LimitType        varchar(32)   NOT NULL,  -- MAX_QTY, MAX_NOTIONAL, MAX_ADV_PCT, PRICE_COLLAR_BPS, DAILY_GROSS
    Value            decimal(19,4) NOT NULL,
    ValidFrom        datetime2(6)  NOT NULL,
    ValidTo          datetime2(6)  NOT NULL,   -- every limit expires
    ApprovedBy       varchar(64)   NOT NULL,
    Reason           nvarchar(400) NOT NULL
);

CREATE TABLE risk.BuyingPowerReservation (
    ReservationId    uniqueidentifier PRIMARY KEY,
    AccountId        varchar(32)   NOT NULL,
    ClOrdId          varchar(64)   NOT NULL UNIQUE,
    ReservedMinor    bigint        NOT NULL,   -- cents
    ConsumedMinor    bigint        NOT NULL DEFAULT 0,
    ReleasedMinor    bigint        NOT NULL DEFAULT 0,
    Status           varchar(16)   NOT NULL,   -- OPEN, CLOSED
    CreatedAt        datetime2(6)  NOT NULL
);

CREATE TABLE trade.Execution (               -- append-only ledger table
    ExecId           varchar(64)   NOT NULL PRIMARY KEY,  -- idempotency key
    ClOrdId          varchar(64)   NOT NULL,
    AccountOrBlockId varchar(32)   NOT NULL,
    Isin             char(12)      NOT NULL,
    Side             char(1)       NOT NULL,
    Qty              bigint        NOT NULL,
    PriceTicks       bigint        NOT NULL,   -- 1/10,000 dollar
    Price            decimal(19,4) NOT NULL,
    TradeDate        date          NOT NULL,
    SettleDate       date          NOT NULL,
    ExecType         char(1)       NOT NULL,   -- F, G, H
    RefExecId        varchar(64)   NULL,
    ReceivedAt       datetime2(6)  NOT NULL
) WITH (LEDGER = ON (APPEND_ONLY = ON));

CREATE TABLE settle.SettlementInstruction (
    InstructionId    varchar(64)   NOT NULL PRIMARY KEY,
    AllocationId     varchar(64)   NOT NULL,
    AccountId        varchar(32)   NOT NULL,
    Isin             char(12)      NOT NULL,
    Qty              bigint        NOT NULL,
    CashAmount       decimal(19,4) NOT NULL,
    Currency         char(3)       NOT NULL,
    IntendedSettle   date          NOT NULL,
    State            varchar(24)   NOT NULL,
    Version          int           NOT NULL,   -- optimistic concurrency
    UpdatedAt        datetime2(6)  NOT NULL
);
```

`settle.SettlementEvent` is an append-only ledger table keyed by `EventId`, the idempotency key for settlement events. The `Version` column on the instruction is for optimistic concurrency when two workers race; the theory is in the [concurrency chapter](#db-concurrency) of the Databases track. Settlement state is a projection of the append-only events, so it can always be rebuilt.

```mermaid
erDiagram
  ACCOUNT ||--o{ ORDER : places
  ACCOUNT ||--o{ BUYING_POWER_RESERVATION : holds
  ORDER ||--|| BUYING_POWER_RESERVATION : reserves
  ORDER ||--o{ EXECUTION : "filled by"
  ORDER ||--o{ RISK_CHECK_RESULT : "checked by"
  RISK_LIMIT ||--o{ RISK_CHECK_RESULT : applies
  BLOCK ||--o{ EXECUTION : aggregates
  BLOCK ||--o{ ALLOCATION : "split into"
  ALLOCATION ||--|| CONFIRMATION : confirmed
  CONFIRMATION ||--o| AFFIRMATION : affirmed
  ALLOCATION ||--|| SETTLEMENT_INSTRUCTION : generates
  SETTLEMENT_INSTRUCTION ||--o{ SETTLEMENT_EVENT : "history of"
  SETTLEMENT_INSTRUCTION ||--o| FAIL_CASE : "may become"
  FAIL_CASE ||--o{ RECON_BREAK : "explains"
  KILL_SWITCH_EVENT }o--|| ACCOUNT : "may target"
```

*Orders reserve; executions consume; allocations generate instructions; instructions accumulate events; fails explain breaks.*

### Ledger entries for a buy, from trade date to settlement

Take the schoolteacher's corrected order on an ordinary day. It fills 190 LUMORA at an average of $50.31, which is $9,558.90, plus no commission and a $0.02 regulatory fee (illustrative). ApexWealth uses **trade-date accounting** for positions and separates the cash that's committed from the cash that's settled.

| When | Debit | Credit | Amount |
|---|---|---|---|
| Order accepted | Customer cash: reserved | Customer cash: available | $9,983.80 |
| Fill, trade date | Customer cash: pending settlement | Customer cash: reserved | $9,558.92 |
| Fill, trade date | Customer cash: available | Customer cash: reserved | $424.88 (release) |
| Fill, trade date | Due from CCP: 190 LUMORA (where the shares are) | Customer position: 190 LUMORA (who owns them) | 190 shares |
| Settlement, T+1 | Customer cash: pending settlement | Payable to CCP | $9,558.92 |
| Settlement, T+1 | Payable to CCP | Settlement bank | $9,558.92 |
| Settlement, T+1 | Depository account: 190 LUMORA (where the shares are) | Due from CCP: 190 LUMORA | 190 shares, now settled |

Each row balances in its own unit, dollars or shares. The securities rows follow the stock-record convention: one side says who owns the shares, the other says where they are. The **reservation is visible in the ledger**, so Padmini can see committed-but-unsettled money at any moment, and so a reconciliation can prove that no reservation was released without a matching fill or cancel.

### The order state machine, with halts and unknowns

```mermaid
stateDiagram-v2
  [*] --> RiskChecking
  RiskChecking --> Rejected: any check fails, nothing reserved
  RiskChecking --> PendingNew: all checks pass, reservation made
  PendingNew --> New: ExecType 0
  PendingNew --> Rejected: ExecType 8, reservation released
  New --> PartiallyFilled: ExecType F
  PartiallyFilled --> PartiallyFilled: ExecType F
  New --> Filled: ExecType F, leaves 0
  PartiallyFilled --> Filled: ExecType F, leaves 0
  New --> Paused: halt or LULD pause
  PartiallyFilled --> Paused: halt or LULD pause
  Paused --> PartiallyFilled: reopening fill
  Paused --> New: trading resumes, no fill
  New --> StatusUnknown: local timeout, reservation kept
  PartiallyFilled --> StatusUnknown: local timeout, reservation kept
  Paused --> StatusUnknown: local timeout, reservation kept
  StatusUnknown --> PartiallyFilled: status reply or late fill
  StatusUnknown --> Canceled: venue confirms cancel
  New --> PendingCancel: cancel requested
  PartiallyFilled --> PendingCancel: cancel requested
  PendingCancel --> Canceled: ExecType 4, remainder released
  PendingCancel --> Filled: fill raced the cancel
  Filled --> [*]
  Canceled --> [*]
  Rejected --> [*]
```

*Every arrow that releases money is driven by a message from the market. The two new states, Paused and StatusUnknown, are the ones the LUMORA Thursday was missing.*

`Paused` is an ApexWealth state, not a FIX OrdStatus; on the wire the order is still New or PartiallyFilled. `StatusUnknown` triggers a FIX order status request (MsgType H in FIX 4.4; check your counterparty's specification) and, if no answer comes, a phone call from trading support. Note that the replace flow uses ExecType 5 (Replaced) on the execution report; OrdStatus 5 is deprecated.

### The settlement instruction state machine

```mermaid
stateDiagram-v2
  [*] --> Created: allocation accepted
  Created --> Confirmed: confirmation sent
  Confirmed --> Affirmed: custodian affirms
  Confirmed --> Unaffirmed: 21.00 ET on T passes
  Unaffirmed --> Affirmed: late affirmation, manual path
  Affirmed --> Instructed: sent to depository
  Instructed --> Matched: counterparty instruction matches
  Matched --> Settled: DvP completes on intended date
  Matched --> PartiallySettled: partial delivery
  PartiallySettled --> Settled: remainder delivered
  Matched --> Failed: not settled by end of intended date
  Instructed --> Failed: unmatched at end of intended date
  Failed --> Settled: late settlement
  Failed --> BoughtIn: close-out deadline, buy-in executed
  BoughtIn --> Closed: costs claimed
  Settled --> Closed: reconciled
  Created --> Cancelled: trade cancelled
  Confirmed --> Cancelled: trade cancelled
  Closed --> [*]
  Cancelled --> [*]
```

*Each state has a deadline. `Unaffirmed` at 21:00 is the early warning; `Failed` at the end of T+1 is the cost.*

## C# and Azure implementation

The code targets **.NET 10 (LTS)**. Hot-path money is integer cents and prices are integer ticks of $0.0001; `decimal` appears only at the edges. Azure API shapes are shape only — check the current docs.

### 1. The pre-trade risk pipeline: ordered, short-circuiting, allocation-free

The pipeline is an array of checks built once at start-up. Each check reads a mutable `OrderWork` struct by reference and returns a reject code; the first non-zero code stops the run. No check allocates, throws, formats a string or makes a network call, and each account shard runs on one thread, so the final reservation needs no lock.

```csharp
public enum Side : byte { Buy = 1, Sell = 2, SellShort = 5 }      // FIX tag 54 values

public enum RejectCode : byte
{
    None, KillSwitch, SymbolHalted, StaleReference, PriceCollar, MaxQty,
    MaxNotional, MaxAdvPct, Duplicate, CreditThreshold, NoLocate, InsufficientBuyingPower
}

public readonly record struct OrderRequest(
    ulong ClOrdIdHash, int AccountIx, int SymbolIx, Side Side,
    long Qty, long LimitTicks, bool IsMarket);

public struct OrderWork                    // scratch on the stack
{
    public OrderRequest Req;
    public long LimitTicks;                 // set by conversion for market orders
    public long NotionalMinor;              // cents, rounded up
    public long ReserveMinor;
}

public interface IRiskCheck
{
    RejectCode Check(ref OrderWork w, RiskContext ctx);
}

public sealed class RiskPipeline(IRiskCheck[] checks)
{
    public RejectCode Run(ref OrderWork w, RiskContext ctx)
    {
        var c = checks;                     // array, not List<T>: no enumerator
        for (int i = 0; i < c.Length; i++)
        {
            var code = c[i].Check(ref w, ctx);
            if (code != RejectCode.None) return code;   // short-circuit
        }
        return RejectCode.None;
    }

    public static RiskPipeline CreateDefault() => new(
    [
        new KillSwitchCheck(),              // 1. absolute, cheapest
        new HaltCheck(),                    // 2. LULD pause or regulatory halt
        new FreshReferenceCheck(),          // 3. no collar against a stale quote
        new MarketToLimitConversion(),      // 4. every order gets a worst price
        new PriceCollarCheck(),             // 5.
        new SizeCheck(),                    // 6. shares, notional, % of ADV
        new DuplicateCheck(),               // 7.
        new CreditThresholdCheck(),         // 8. 15c3-5 per-client threshold
        new LocateCheck(),                  // 9. availability only
        new ReservationStep(),              // 10. the only check that changes state
    ]);
}
```

`RiskContext` holds arrays of `SymbolState` (quotes, tick size, ADV, LULD bands, halt state) and `AccountBook` indexed by integer, plus the kill-switch flags, all loaded at start-up and updated by their own threads. Four of the checks:

```csharp
public sealed class KillSwitchCheck : IRiskCheck
{
    public RejectCode Check(ref OrderWork w, RiskContext ctx) =>
        ctx.Kill.IsBlocked(w.Req.AccountIx, w.Req.SymbolIx) ? RejectCode.KillSwitch : RejectCode.None;
}

public sealed class MarketToLimitConversion : IRiskCheck
{
    public RejectCode Check(ref OrderWork w, RiskContext ctx)
    {
        if (!w.Req.IsMarket) { w.LimitTicks = w.Req.LimitTicks; return RejectCode.None; }
        var s = ctx.Symbols[w.Req.SymbolIx];
        long bps = ctx.Accounts[w.Req.AccountIx].Limits.PriceCollarBps(s.AskTicks);  // 500 = 5%

        if (w.Req.Side == Side.Buy)
        {
            long raw = s.AskTicks * (10_000 + bps) / 10_000;       // 500,200 -> 525,210
            long capped = Math.Min(raw, s.LuldUpperTicks);          // never above the band
            w.LimitTicks = capped - capped % s.TickSizeTicks;       // round DOWN: 525,200
        }
        else
        {
            long floored = Math.Max(s.BidTicks * (10_000 - bps) / 10_000, s.LuldLowerTicks);
            long rem = floored % s.TickSizeTicks;
            w.LimitTicks = rem == 0 ? floored : floored + s.TickSizeTicks - rem;  // round UP
        }
        return RejectCode.None;
    }
}

public sealed class SizeCheck : IRiskCheck
{
    public RejectCode Check(ref OrderWork w, RiskContext ctx)
    {
        var lim = ctx.Accounts[w.Req.AccountIx].Limits;
        if (w.Req.Qty > lim.MaxQty) return RejectCode.MaxQty;

        w.NotionalMinor = (w.Req.Qty * w.LimitTicks + 99) / 100;   // ticks to cents, round up
        if (w.NotionalMinor > lim.MaxNotionalMinor) return RejectCode.MaxNotional;

        if (w.Req.Qty * 10_000 > ctx.Symbols[w.Req.SymbolIx].AdvShares * lim.MaxAdvBps)
            return RejectCode.MaxAdvPct;
        return RejectCode.None;
    }
}

public sealed class ReservationStep : IRiskCheck
{
    public RejectCode Check(ref OrderWork w, RiskContext ctx)
    {
        var book = ctx.Accounts[w.Req.AccountIx];
        if (w.Req.Side == Side.Sell) return RejectCode.None;       // long sale: position checked earlier
        if (w.Req.Side == Side.SellShort)
            return book.TryReserveLocate(w.Req.SymbolIx, w.Req.Qty) ? RejectCode.None : RejectCode.NoLocate;

        w.ReserveMinor = w.NotionalMinor + book.Limits.FeeBufferMinor;
        return book.TryReserve(w.Req.ClOrdIdHash, w.ReserveMinor)
            ? RejectCode.None : RejectCode.InsufficientBuyingPower;
    }
}
```

With LUMORA's ask at 500,200 ticks ($50.02), a 500 basis-point collar and a 100-tick ($0.01) tick, the market buy becomes a limit of 525,200 ticks ($52.52); the notional is 190 × 525,200 ÷ 100 = 997,880 cents, and with a $5.00 buffer the reservation is **$9,983.80**, as in the worked example. The fat-finger order stops at `SizeCheck` with `MaxQty` before any state changes.

> **Try this yourself:** benchmark `RiskPipeline.Run` with BenchmarkDotNet and `[MemoryDiagnoser]`. "Allocated" must read "-". If it doesn't, look for boxing, a `params` array, LINQ or a closure.

### 2. The buying-power calculator

`AccountBook` is owned by its shard's thread, holds integer cents and exposes `decimal` only at the edge.

```csharp
using System.Runtime.CompilerServices;
using System.Runtime.InteropServices;

public sealed class AccountBook(AccountLimits limits, bool isMargin, int symbolCount)
{
    public AccountLimits Limits { get; } = limits;
    public long SettledCash, UsableUnsettledProceeds, OpenBuyReservations, PendingWithdrawals;
    public long LongMarketValue, MarginLoan;                        // margin accounts

    private readonly Dictionary<ulong, long> _reservations = new(capacity: 256);
    private readonly long[] _locates = new long[symbolCount];

    public long BuyingPowerMinor()
    {
        if (!isMargin)
            return SettledCash + UsableUnsettledProceeds - OpenBuyReservations - PendingWithdrawals;

        long equity = SettledCash + LongMarketValue - MarginLoan - PendingWithdrawals;
        long required = (LongMarketValue + OpenBuyReservations) * Limits.InitialMarginBps / 10_000;
        long excess = equity - required;
        return excess <= 0 ? 0 : excess * 10_000 / Limits.InitialMarginBps;
    }

    public decimal BuyingPower => BuyingPowerMinor() / 100m;      // edge only

    public bool TryReserve(ulong clOrdIdHash, long amountMinor)
    {
        if (_reservations.ContainsKey(clOrdIdHash)) return true;   // idempotent retry
        if (amountMinor > BuyingPowerMinor()) return false;
        _reservations[clOrdIdHash] = amountMinor;
        OpenBuyReservations += amountMinor;
        return true;
    }

    // A fill turns reserved money into a debit. It never releases the remainder.
    public void OnFill(ulong clOrdIdHash, long fillCostMinor)
    {
        ref long held = ref CollectionsMarshal.GetValueRefOrNullRef(_reservations, clOrdIdHash);
        if (!Unsafe.IsNullRef(ref held))
        {
            long consumed = Math.Min(held, fillCostMinor);
            held -= consumed;
            OpenBuyReservations -= consumed;
        }                                   // else: orphan fill, still booked, and alerted
        SettledCash -= fillCostMinor;       // margin accounts also move LongMarketValue and MarginLoan
    }

    // Only a terminal execution report (Filled, Canceled, Expired, Rejected) calls this.
    public void OnTerminal(ulong clOrdIdHash)
    {
        if (_reservations.Remove(clOrdIdHash, out long remaining))
            OpenBuyReservations -= remaining;
    }

    public bool TryReserveLocate(int symbolIx, long qty)
    {
        if (_locates[symbolIx] < qty) return false;
        _locates[symbolIx] -= qty;
        return true;
    }
}
```

Check it against the margin example. After the purchase, `SettledCash` is $0.00 (the deposit and the loan both paid for the shares), `LongMarketValue` is $30,000.00 and `MarginLoan` $10,000.00. Equity is $20,000.00, the requirement $15,000.00, the excess $5,000.00, and buying power $5,000.00 ÷ 0.50 = **$10,000.00**. Make that a unit test with exact integers. The intraday margin rules will change the margin branch, so keep it behind an interface with one implementation per regime and run both during the phase-in.

### 3. The settlement state machine

Transitions are a pure function, events are idempotent by `EventId`, and the instruction row uses optimistic concurrency on `Version`.

```csharp
public enum SettlementState
{
    Created, Confirmed, Unaffirmed, Affirmed, Instructed, Matched,
    PartiallySettled, Settled, Failed, BoughtIn, Closed, Cancelled
}

public enum SettlementEventType
{
    ConfirmationSent, Affirmed, AffirmationDeadlinePassed, Instructed, Matched,
    PartialDelivery, Settled, EndOfIntendedDate, BuyInExecuted, Reconciled, TradeCancelled
}

public sealed record SettlementEvent(string EventId, string InstructionId,
    SettlementEventType Type, long QtyDelivered, DateTimeOffset OccurredAt);

public sealed record SettlementInstruction(string InstructionId, long Qty, long QtySettled,
    SettlementState State, int Version)
{
    public static SettlementState? Next(SettlementState s, SettlementEventType e) => (s, e) switch
    {
        (SettlementState.Created, SettlementEventType.ConfirmationSent) => SettlementState.Confirmed,
        (SettlementState.Confirmed, SettlementEventType.Affirmed) => SettlementState.Affirmed,
        (SettlementState.Confirmed, SettlementEventType.AffirmationDeadlinePassed) => SettlementState.Unaffirmed,
        (SettlementState.Unaffirmed, SettlementEventType.Affirmed) => SettlementState.Affirmed,
        (SettlementState.Affirmed, SettlementEventType.Instructed) => SettlementState.Instructed,
        (SettlementState.Instructed, SettlementEventType.Matched) => SettlementState.Matched,
        (SettlementState.Matched, SettlementEventType.Settled) => SettlementState.Settled,
        (SettlementState.Matched, SettlementEventType.PartialDelivery) => SettlementState.PartiallySettled,
        (SettlementState.PartiallySettled, SettlementEventType.Settled) => SettlementState.Settled,
        (SettlementState.Instructed or SettlementState.Matched or SettlementState.PartiallySettled,
            SettlementEventType.EndOfIntendedDate) => SettlementState.Failed,
        (SettlementState.Failed, SettlementEventType.Settled) => SettlementState.Settled,
        (SettlementState.Failed, SettlementEventType.BuyInExecuted) => SettlementState.BoughtIn,
        (SettlementState.Settled or SettlementState.BoughtIn, SettlementEventType.Reconciled) => SettlementState.Closed,
        (SettlementState.Created or SettlementState.Confirmed, SettlementEventType.TradeCancelled)
            => SettlementState.Cancelled,
        _ => null                           // invalid: park the event and alert operations
    };

    public SettlementInstruction Apply(SettlementEvent e) =>
        Next(State, e.Type) is { } next
            ? this with
            {
                State = next,
                QtySettled = e.Type is SettlementEventType.PartialDelivery or SettlementEventType.Settled
                    ? Math.Min(Qty, QtySettled + e.QtyDelivered) : QtySettled,
                Version = Version + 1
            }
            : throw new InvalidSettlementTransitionException(State, e.Type);
}
```

The handler stores the event, the new state and an outbox row in one transaction. A duplicate event hits the `SettlementEvent` primary key and becomes a no-op; a racing writer fails the `Version` check, and the message is redelivered and retried from a fresh read.

```csharp
public async Task HandleAsync(SettlementEvent e, CancellationToken ct)
{
    await using var tx = await _db.BeginTransactionAsync(ct);
    if (!await _events.TryInsertAsync(e, tx, ct)) { await tx.RollbackAsync(ct); return; }  // seen before

    var current = await _instructions.GetAsync(e.InstructionId, tx, ct);
    var next = current.Apply(e);
    if (await _instructions.UpdateAsync(next, expectedVersion: current.Version, tx, ct) == 0)
        throw new ConcurrencyRetryException(e.InstructionId);

    await _outbox.AddAsync(new SettlementStateChanged(next.InstructionId, next.State), tx, ct);
    await tx.CommitAsync(ct);
}
```

The outbox means the fails dashboard never sees a state the database doesn't have; the pattern is in the Messaging track's [outbox chapter](#messaging-outbox).

### 4. Service Bus sessions per account

Post-trade work for one account must happen in order: a fill before its cancel, an allocation before its confirmation. **Service Bus sessions** deliver messages with the same `SessionId` in order to one receiver at a time, which holds an exclusive lock on the session. Sessions must be enabled when the entity is created, aren't available on Basic, and hold up to 256 KB of state on Standard and 100 MB on Premium.

```csharp
// shape only: check Azure.Messaging.ServiceBus for current option names
var processor = client.CreateSessionProcessor("post-trade", new ServiceBusSessionProcessorOptions
{
    MaxConcurrentSessions = 64,
    MaxConcurrentCallsPerSession = 1,        // strict order within an account
    AutoCompleteMessages = false
});

processor.ProcessMessageAsync += async args =>
{
    var evt = args.Message.Body.ToObjectFromJson<SettlementEvent>()!;
    await handler.HandleAsync(evt, args.CancellationToken);    // idempotent by EventId
    await args.CompleteMessageAsync(args.Message, args.CancellationToken);
};

await sender.SendMessageAsync(new ServiceBusMessage(BinaryData.FromObjectAsJson(evt))
{
    SessionId = accountId,                   // one account, one ordered stream
    MessageId = evt.EventId                  // duplicate detection on send
}, ct);
```

Duplicate detection on `MessageId` (a 10-minute window by default, up to 7 days) works on the send side only, so the consumer must still be idempotent. Smita's fund on a rebalancing day is a whale account that can make one session hot; split its work by block where order only matters within a block. The Messaging track covers [sessions](#messaging-service-bus/h-sessions-a-personal-banker-per-customer) and [the whale customer problem](#messaging-delivery/h-the-whale-customer-problem), and the System Design track the [single writer per key](#sd-coordination/h-a-single-writer-per-key-with-service-bus-sessions). Service Bus belongs to the milliseconds-to-days world, never to the microsecond order path.

### 5. Azure Managed Redis for buying power, with care for consistency

The app, the withdrawal service and the support console all want to read buying power, but they can't call into the engine's thread and mustn't hit the SQL ledger on every screen refresh. **Azure Managed Redis** (GA since May 2025, clustered and zone-redundant by default; it replaces the retiring Azure Cache for Redis) holds a **projection**. The rules:

1. **Redis never authorises a reservation.** Replication is asynchronous, so a failover can lose acknowledged writes, and a Redis-only balance can be spent twice. The engine is the single writer; the SQL ledger is the record.
2. **Writes are versioned.** The engine publishes `(balance, version)`, and Redis accepts it only if the version is newer, so late or duplicate updates can't move a balance backwards.
3. **One account, one hash slot,** using a hash tag such as `bp:{acct-1042}`.
4. **Readers show; spenders ask the engine.**
5. **After a failover, rebuild** from the engine and ledger, and show "updating" rather than a possibly wrong number.

```csharp
// set-if-newer, atomic on the shard that owns the key (shape only)
const string SetIfNewer = """
    local v = tonumber(redis.call('HGET', KEYS[1], 'ver') or '-1')
    if tonumber(ARGV[2]) > v then
      redis.call('HSET', KEYS[1], 'bp', ARGV[1], 'ver', ARGV[2])
      return 1
    end
    return 0
    """;

public Task<RedisResult> PublishAsync(string accountId, long buyingPowerMinor, long version) =>
    _redis.ScriptEvaluateAsync(SetIfNewer,
        keys: [ (RedisKey)$"bp:{{{accountId}}}" ],
        values: [ buyingPowerMinor, version ]);
```

> 🔗 **Deep dive:** why a cache is only as consistent as you design it is in [Azure Managed Redis: fast, and only as consistent as you design it](#sd-consistency/h-azure-managed-redis-fast-and-only-as-consistent-as-you-design-it). Lost updates and optimistic concurrency, which the settlement handler relies on, are in the Databases track's [concurrency chapter](#db-concurrency).

### 6. The platform on Azure

Microsoft publishes no official reference architecture for trading platforms, so this is ApexWealth's design.

```mermaid
flowchart LR
  subgraph hot["Microsecond path, dedicated cores"]
    GW["FIX and API gateway"] --> RE["Risk engine and OMS<br/>on Azure Kubernetes Service<br/>pinned node pool"]
    RE --> RT["Router to brokers<br/>and crossing engine"]
  end
  RE --> EH["Event Hubs<br/>executions and drop copy"]
  RE --> AMR["Azure Managed Redis<br/>buying power projection"]
  EH --> SB["Service Bus<br/>sessions per account"]
  SB --> PT["Post-trade workers<br/>allocation and settlement"]
  PT --> SQL["Azure SQL Database<br/>ledger tables"]
  SQL --> ST["Storage Account<br/>immutable, locked retention"]
  RE --> ACL["Azure confidential ledger<br/>limit changes and kill switch"]
  KV["Key Vault<br/>FIX session secrets"] --> GW
  PT --> MON["Azure Monitor"]
```

*Two speeds in one platform: nothing inside the hot box waits on anything outside it.*

- **Hosting the risk engine:** a pinned AKS node pool or dedicated VMs both work; measure p99 under load, because jitter hurts more than the average.
- **Records:** ledger tables make history tamper-evident, with digests in immutable Blob Storage or Azure confidential ledger. Immutable Blob Storage needs a **locked** time-based policy to meet SEC 17a-4(f).
- **Identity and recovery:** services reach Key Vault and data with managed identities ([Security track](#sec-managed-identity)), and the engine's in-memory state must be rebuildable from its journal in another zone ([Azure BCDR](#az-bcdr)).

### Production checklist

- [ ] Market orders become marketable limits, rounded towards safety and capped at the LULD band.
- [ ] Size, notional, ADV and "unusual for this client" collars on every account type, institutional included.
- [ ] Credit thresholds have an owner, a reason and an **expiry date**; changes go to an append-only audit.
- [ ] The pipeline runs cheap checks first and stateful ones last, with zero allocation and p99 inside budget.
- [ ] Kill switches at six scopes, one call each, tested weekly in production.
- [ ] One halt and LULD feed drives the risk engine, OMS, router, crossing engine and app.
- [ ] No local timeout ends an order; `StatusUnknown` keeps reservations and asks.
- [ ] The intraday margin model runs in parallel, with cut-over before 20 October 2027.
- [ ] Allocation intent is recorded before block orders; an alert fires at 19:00 for unallocated blocks and a predicted-fail report at 21:00 ET.
- [ ] The settlement state machine is pure, events are idempotent, and rows use optimistic concurrency.
- [ ] Trade, position and cash reconciliations run every morning, with ageing and escalation.
- [ ] EU settlement discipline (penalties, buy-ins) is designed for 11 October 2027 against the current rules.
- [ ] Redis is a versioned projection, rebuilt after failover.

## War stories

> **War story:** *The Redis failover that printed money.* A retail broker (not ApexWealth) kept buying power only in a cache, updated with read-modify-write from three services. During a failover, the promoted replica was a few hundred milliseconds behind. Customers who'd just bought saw their old balance and bought again, and the brokerage spent a week collecting negative balances. **Lesson:** a cache can show a balance; only a single writer with a durable journal can spend one.

> **War story:** *The SSI that changed on a Friday.* A custodian moved a fund client to a new depository account and announced it by email. The broker's SSI table was updated on Tuesday. Every trade for that fund failed for three days, and the fails looked like the counterparty's fault until someone read the rejection codes. **Lesson:** SSIs are reference data with an owner and a change process, just like the security master.

> **War story:** *The kill switch nobody had pressed.* A trading firm's kill switch existed, was documented, and had never been used in production. On the day it mattered, it blocked new orders but didn't cancel resting ones, because the cancel path called a venue adapter that had been renamed. **Lesson:** test the switch weekly, end to end, on a real session, and check that open orders are gone afterwards.

## Interview corner

**Q1. "Your retail trading platform routes a customer's Market Order right as a major earnings surprise hits, causing the stock price to gap up 18% in 50 milliseconds. How do pre-trade buying-power collars and order state transitions protect both the customer and your brokerage from negative account balances?"**

Convert the market order to a marketable limit at the offer plus a collar (5% here), rounded down to the tick and capped at the LULD band, and reserve buying power at that limit plus a fee buffer. The worst debit is known before routing: $9,983.80 for 190 LUMORA against $10,000.00 of cash. In a gap the order fills up to $52.52 or rests; it can't overspend. On state, only execution reports from the market end an order: a LULD pause moves it to a paused state and a timeout to `StatusUnknown`, both keeping the reservation, so the customer can't spend money a reopening fill will need. The full answer with follow-ups is in [Tier 3](#fin-interview-tier3).

**Q2. What does SEC Rule 15c3-5 require, and how would you implement it?**

Pre-set credit and capital thresholds that block orders before entry, erroneous-order controls on price, size and duplicates, and regulatory pre-order checks, under the broker's direct and exclusive control, with regular review. In software: an in-process ordered pipeline in front of every route, audited limits that expire, and kill switches at several scopes. More in [Tier 3](#fin-interview-tier3).

**Q3. What happens between a fill and settlement for an institutional block?**

Capture and enrich the fill, allocate at the average price, confirm each allocation, get affirmation on trade date, clear through the CCP with novation and netting, then settle DvP on T+1. Fails get a cause, owner, age and cost, and reconciliation proves the books agree. The basics are in [Tier 1](#fin-interview-tier1) and [Tier 2](#fin-interview-tier2).

**Q4. Is the pattern day trader rule still current?**

No. The SEC approved FINRA's Rule 4210 amendment on 14 April 2026, replacing the day-trading margin rules (the $25,000 minimum and the four-in-five test) with intraday margin standards from 4 June 2026, with phase-in to 20 October 2027. Systems move from counting trades to measuring intraday exposure.

## Key takeaways

1. **Give every order a worst price and a worst size** before it leaves.
2. **15c3-5 is a software requirement:** thresholds that block before entry, erroneous-order controls and regulatory checks, under your direct and exclusive control.
3. **Order the pipeline:** kill switch first, reservations last, zero allocation, microseconds end to end.
4. **Only the market ends an order.** Pauses and timeouts are states that keep reservations.
5. **LULD, circuit breakers and auctions protect the market, not your customers' balances.** Your systems must understand them.
6. **The pattern day trader rule is gone;** intraday margin applies from 4 June 2026, with compliance by 20 October 2027.
7. **T+1 moves the critical path to the evening of trade date.**
8. **CCPs net, guarantee and call margin intraday,** so concentration is a liquidity risk.
9. **Fails cost money and have causes.** Track each one and reconcile trades, positions and cash daily.

## Sources

- SEC: [Rule 15c3-5, Release 34-63241](https://www.sec.gov/files/rules/final/2010/34-63241.pdf) and [17 CFR 240.15c3-5](https://www.law.cornell.edu/cfr/text/17/240.15c3-5)
- SEC: [Knight Capital press release 2013-222](https://www.sec.gov/newsroom/press-releases/2013-222) and [order 34-70694](https://www.sec.gov/files/litigation/admin/2013/34-70694.pdf)
- SEC: [T+1 FAQ](https://www.sec.gov/exams/educationhelpguidesfaqs/t1-faq), [Release 34-96930](https://www.sec.gov/rules/final/2023/34-96930.pdf) and the [compliance guide for Rules 15c6-1 and 15c6-2](https://www.sec.gov/investment/settlement-cycle-small-entity-compliance-guide-15c6-1-15c6-2-204-2)
- FINRA: [Regulatory Notice 26-10](https://www.finra.org/rules-guidance/notices/26-10) and [Rule 5310](https://www.finra.org/rules-guidance/rulebooks/finra-rules/5310)
- LULD Plan: [luldplan.com](https://www.luldplan.com/), the [2024 annual report](https://cdn.luldplan.com/reports/LULD-2024-Annual-Report.pdf) and the [overnight amendment](https://cdn.luldplan.com/plan-amendments/LULD_Overnight_Amendment_Final.pdf)
- NYSE: [market-wide circuit breakers FAQ](https://www.nyse.com/publicdocs/nyse/NYSE_MWCB_FAQ.pdf)
- CFTC and SEC staff: [report on the market events of 6 May 2010](https://www.sec.gov/news/studies/2010/marketevents-report.pdf)
- SEC staff: [equity and options market structure conditions in early 2021](https://www.sec.gov/files/staff-report-equity-options-market-struction-conditions-early-2021.pdf)
- DTCC: [equity trade volume insights](https://www.dtcc.com/equity-trade-volume-insights) and [comments on T+1 progress](https://www.dtcc.com/press-releases/2024/dtcc-comments-on-industrys-t1-progress)
- EU: [Regulation (EU) 2025/2075](https://eur-lex.europa.eu/eli/reg/2025/2075/oj/eng) and [Delegated Regulation (EU) 2026/1536](https://eur-lex.europa.eu/eli/reg_del/2026/1536/oj/eng)
- UK: [HM Treasury, accelerated settlement T+1](https://www.gov.uk/government/publications/accelerated-settlement-t1) and [FCA, about T+1](https://www.fca.org.uk/markets/about-t1-settlement)
- SEBI: [optional T+0 enhancement, December 2024](https://www.sebi.gov.in/legal/circulars/dec-2024/enhancement-in-the-scope-of-optional-t-0-rolling-settlement-cycle-in-addition-to-the-existing-t-1-settlement-cycle-in-equity-cash-markets_89443.html) and [NSE, T+0 settlement](https://www.nseindia.com/products-services/t0-settlement-cycle)
- CPMI-IOSCO: [Principles for Financial Market Infrastructures](https://www.bis.org/cpmi/info_pfmi.htm)
- FIX Trading Community: [FIX Latest](https://fixtrading.org/packages/fix-latest-orchestra-repository/)
- Microsoft Learn: [Service Bus sessions](https://learn.microsoft.com/en-us/azure/service-bus-messaging/message-sessions), [duplicate detection](https://learn.microsoft.com/en-us/azure/service-bus-messaging/duplicate-detection), [Event Hubs](https://learn.microsoft.com/en-us/azure/event-hubs/event-hubs-about), [Azure Cache for Redis retirement FAQ](https://learn.microsoft.com/azure/azure-cache-for-redis/retirement-faq), [ledger overview](https://learn.microsoft.com/en-us/sql/relational-databases/security/ledger/ledger-overview), [immutable Blob Storage](https://learn.microsoft.com/en-us/azure/storage/blobs/immutable-storage-overview) and [Azure confidential ledger](https://learn.microsoft.com/en-us/azure/confidential-ledger/overview)
- Books, in general terms: Larry Harris, *Trading and Exchanges: Market Microstructure for Practitioners*, and standard texts on clearing, settlement and custody.
