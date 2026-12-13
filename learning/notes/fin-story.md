---
title: The ApexWealth & Trade story and cross-link map
track: Finance Domain
date: 2026-12-02
summary: The premise, cast, crisis map and three-pillar platform behind a story-driven finance domain masterclass covering payments and ledgers, asset management and trading, plus a map of every sibling-track link, reading paths and a 60-term vocabulary.
---

## In short

This track teaches the **finance domain** to engineers who have never worked in a bank. It covers three pillars and nothing else:

1. **FinTech core:** payment rails, double-entry ledgers, wallets, and the compliance around them.
2. **Asset management:** the security master, portfolio accounting, NAV, rebalancing and risk.
3. **Trading platforms:** the OMS and EMS, FIX, matching engines, pre-trade risk and settlement.

It's taught through one company. You're the new principal FinTech architect at **ApexWealth & Trade**, a start-up that runs in the **US and India**. In year 1 it's a digital wallet. In year 2 it launches a robo-advisor and its own mutual funds. In year 3 it opens a low-latency trading platform with its own crossing engine. Each stage breaks something expensive, and each break becomes a chapter.

Every chapter explains the money first, in plain English, with real arithmetic in **$** and **₹**. Only then does it show the tables, state machines and .NET 10 code. You'll finish able to post a balanced journal entry in your head, spot a wrong NAV before the fund administrator does, and walk an interviewer from "Buy" to "Settled".

> **Watch out!** Nothing in this track is investment, tax or legal advice. The company, its customers, its securities and every amount are illustrative. Regulations are quoted as of December 2026, and they move, so check the current rules before you build on them. Every company, fund, ticker and identifier in this track is invented for teaching; any resemblance to a real one is coincidental.

## Year 1: three slides, a wallet and a missing $14,000

### Monday, week 1, 09:10: the founder's three slides

Vishwanath Kamat, the CEO and founder, doesn't do onboarding decks. He does three slides.

**Pay.** The wallet launches on Thursday. US customers top it up by card or ACH bank transfer; Indian customers use UPI. They pay friends and merchants and keep a balance.

**Grow.** In year 2, the wallet balance becomes the on-ramp to a robo-advisor that invests customers in model portfolios, partly through ApexWealth's own funds, starting with the **Apex Balanced Growth Fund**.

**Trade.** In year 3, customers and institutions buy and sell shares directly. Small and fractional orders cross inside ApexWealth's own engine. Everything else goes to exchanges through brokers.

"Same customer, same money, three businesses," Vishwanath says. "If the plumbing is right in year 1, years 2 and 3 are features. If it's wrong, they're rewrites."

You ask where the source of truth for a customer's balance lives. Yogesh Nadkarni, the backend developer who built most of the wallet, pulls up the schema: a table called `Account` with a column called `Balance`, of type `float`. You write that down and say nothing yet.

### Monday, week 2, 08:10: "Why was I charged twice?"

Four days after launch, the support queue fills with the same message. US customers see two charges for one card top-up. A $100.00 top-up appears twice on the card statement; the wallet shows $100.00.

The cause takes an hour to find. The payment gateway slowed down on Friday evening. The capture job asked it to **capture** the authorised money, timed out after 10 seconds and asked again. Both requests succeeded. By the time it's fixed, **1,180 customers** have been double-charged, **$96,420** in duplicate captures.

```mermaid
sequenceDiagram
  autonumber
  participant App as Wallet app
  participant W as Wallet service
  participant P as Card processor
  participant L as Balance table
  App->>W: Top up 100.00 USD by card
  W->>P: Authorise 100.00 USD
  P-->>W: Approved, auth code A1
  W->>P: Capture auth A1 for 100.00 USD
  Note over W,P: The processor is slow. The capture job times out after 10 seconds.
  W->>P: Capture auth A1 for 100.00 USD again, no idempotency key
  P-->>W: Captured, first request
  P-->>W: Captured, second request
  W->>L: UPDATE Balance = Balance + 100.00
  Note over P,L: Charged twice, credited once. Nothing compares the two.
```

Nobody noticed until the tickets arrived, because nothing compared what the processor collected with what the wallets held. The acquirer's settlement file arrived every morning, and nobody read it, so 4,300 settled top-ups worth $412,000 sat in "Processing". In India, on Wednesday evening, 1,870 UPI collect requests worth ₹3,140,000 timed out with no answer at all: the app called them failures, and nobody knew whether the money had left the customers' accounts.

Venkatesh Gowda, who runs operations, starts a spreadsheet with three tabs: "charged twice", "settled but never credited" and "status unknown". That spreadsheet is [Chapter 1](#fin-payments).

### Month 2, close day 3: Padmini's number

Padmini Chitnis, the CFO, has added up every US wallet balance ($38,614,212.36) and the safeguarding bank account that holds customer money ($38,600,212.36). The two should match to the cent. They're **$14,000.00** apart.

"There's no single bad transaction," she says. "It's fractions of a cent, everywhere."

Fees were truncated to the cent instead of rounded ($4,100), cashback was rounded at every step instead of once ($6,600), and USD-to-INR transfers were computed in `double` and rounded on each leg ($3,300). Each operation was off by less than a cent; 8,110,000 operations later, the error was $14,000. Yogesh is mortified. You stop him before he apologises twice. "The type system let it through, the code review didn't catch it, and there was no ledger to show it. You were the last person to touch it, not the cause."

The same week, a customer sends two **$400.00** transfers from a **$500.00** balance, from a phone and a tablet, 6 milliseconds apart. Both read $500.00, both pass the "enough money?" check, and both write back $100.00. The customer has spent $800.00, and nobody can say what the balance was an hour ago, because `Balance` is a column anyone can overwrite. That's [Chapter 2](#fin-ledger).

### Friday, month 2: what you write on the whiteboard

You get Vishwanath, Padmini, Yogesh, Venkatesh, Hrishikesh Apte, who'll later run trading technology, and Sudha Kelkar, the head of compliance, into one room, draw the wallet as it is, and write five rules under it.

> 1. **Money is an integer with a currency.** Store amounts in minor units (cents, paise) or `decimal`, never `float` or `double`. Round once, at a defined point, with a named rule.
> 2. **Nothing is edited. Everything is appended.** A balance is the sum of ledger entries. Corrections are new entries that reverse old ones.
> 3. **Every message arrives twice.** Every request that moves money carries an idempotency key, and every handler expects the duplicate.
> 4. **Reconcile against someone else's records, every day.** The processor, bank, custodian and broker each keep their own books. Yours are right only when they agree.
> 5. **Every number has a source and a time.** A price, an FX rate or a NAV means nothing without "according to whom, as of when".

Sudha adds a sixth in the corner: **If you can't prove it, it didn't happen.** Damodar Pai, who joins as Chief Risk Officer in month 4, later adds the seventh: **When money or risk is unknown, fail closed.**

> **Aha!** Every year-1 incident was a *bookkeeping* failure, not a coding failure. The processor did exactly what it was asked, twice. The `double` arithmetic did exactly what IEEE 754 says. What was missing was a way of recording money that makes every mistake visible: double-entry bookkeeping, which Venetian merchants used five centuries before C#.

## The premise

### What ApexWealth & Trade is

| Stage | What customers get | US | India | Pillar |
|---|---|---|---|---|
| **Year 1 · Pay** | A wallet: top up, hold, pay, withdraw | Cards and ACH, via a processor and a partner bank | UPI, via a partner bank on NPCI's rails | FinTech core |
| **Year 2 · Grow** | A robo-advisor investing in model portfolios, partly through ApexWealth's own funds | Stocks, bonds and funds | SIPs (monthly investment plans) into mutual fund schemes | Asset management |
| **Year 3 · Trade** | Direct trading for retail and institutional clients, including fractional shares | Routed through brokers to venues such as Nasdaq and NYSE | Routed through brokers to venues such as NSE | Trading platforms |

The year-3 platform has one unusual feature: an **internal crossing engine**. A customer buying 0.4 of a share and another selling 0.4 of the same share meet inside ApexWealth without paying exchange fees. Everything else is routed out.

ApexWealth's scale, all illustrative:

| Measure | Year 1 | Year 2 | Year 3 |
|---|---|---|---|
| Customers with a wallet | 400,000 | 850,000 | 1.2 million |
| Money held for customers | $60 million and ₹420 crore | $210 million and ₹1,150 crore | $480 million and ₹2,300 crore |
| Ledger entries per day | 1.5 million | 4 million | 11 million |
| Assets in managed portfolios | — | $900 million | $2.1 billion |
| Orders per day | — | Rebalancing only | 2.5 million |

Indian amounts use the Indian numbering system: **1 lakh = 1,00,000** and **1 crore = 1,00,00,000**. So ₹420 crore is ₹4,20,00,00,000, or $50 million at the illustrative year-1 rate of ₹84.00 to the dollar.

### Why one story across three pillars

Most finance training splits these worlds apart. The money doesn't. A customer in Pune tops up ₹10,000 by UPI in year 1, puts ₹5,000 a month into a SIP in year 2, and buys a quarter of a share through the crossing engine in year 3. One sum of money touches a payment rail, a ledger, a fund, a portfolio, an order book and a settlement system. If any of them keeps its own idea of the balance, the others drift.

So the spine of the platform is the **ledger** from [Chapter 2](#fin-ledger). Payments, fund subscriptions and trades all post to it. Each pillar adds vocabulary; the bookkeeping underneath is the same.

### What this track is not

- **Not financial advice.** You'll calculate Sharpe ratios and rebalance portfolios. You won't be told what to buy.
- **Not a regulation manual.** Rules appear because they force design decisions: T+1, the Market Access Rule, PCI DSS, SEBI's NAV cut-offs.
- **Not quant finance.** Ambika's models appear as formulas with worked numbers, so you can build the systems that run them.
- **Not a security or database course.** Where a sibling track already teaches a topic, this one recaps it in two lines and links to it. The [cross-link map](#fin-story/h-the-cross-link-map) lists every one.

## Meet the cast

Each person has one fixed role on every page of this track.

| Who | Role | Where they shine |
|---|---|---|
| **Vishwanath Kamat** | CEO and founder | The three slides; the board updates after each crisis |
| **Padmini Chitnis** | CFO and financial controller | Finds the **$14,000** discrepancy ([Ch 2](#fin-ledger)); signs off every reconciliation |
| **Yogesh Nadkarni** | Backend developer | The `double` rounding bug ([Ch 2](#fin-ledger)); later the loudest advocate of minor units and append-only entries |
| **Damodar Pai** | Chief Risk Officer | The risk register; the follow-up questions in every interview bank |
| **Sudha Kelkar** | Head of compliance and MLRO | The partner bank audit ([Ch 3](#fin-compliance)); KYC, AML, sanctions and regulators |
| **Venkatesh Gowda** | Operations and reconciliation lead | The unread settlement file ([Ch 1](#fin-payments)); breaks and settlement fails ([Ch 9](#fin-risk-settlement)) |
| **Smita Chandran** | Head of asset management and portfolio manager | The fund launch and the NAV crisis ([Ch 5](#fin-portfolio-nav)) |
| **Ambika Sawant** | Quant and risk analyst | VaR, Sharpe and the rebalancing models ([Ch 6](#fin-rebalancing-risk)) |
| **Hrishikesh Apte** | Head of trading technology | The OMS, FIX gateways and crossing engine ([Ch 7](#fin-trading-anatomy), [Ch 8](#fin-matching-engine)) |
| **You** | Principal FinTech architect | Every chapter |

People outside ApexWealth appear by role only: **the partner bank's auditor** (year 1, month 6), **the card processor**, **the custodian** that holds the fund's securities, **the fund administrator** who checks Smita's NAV, **the executing brokers** that receive orders over FIX, **a retail customer** who places a market order in LUMORA at exactly the wrong moment, and **an institutional client** whose fills come out of order.

> **Watch out!** Yogesh appears in year 1 because he wrote the code, not because he's the villain. When a post-incident review produces a name instead of a control, the same incident comes back with a different name.

## The crisis map

Every chapter opens with a financial crisis: money lost, money duplicated, a number published wrong, or a regulator asking a question nobody can answer.

| Ch | Stage | The crisis | What it forces you to learn |
|---|---|---|---|
| [1](#fin-payments) | Year 1, week 2 | Card authorisations captured twice. Settled card money never reaches wallets because nobody reconciles the settlement file. A chargeback wave. UPI collect requests time out with the status unknown. | Authorisation, capture, clearing and settlement; cards, ACH and UPI; idempotent payment calls; reconciliation; chargebacks |
| [2](#fin-ledger) | Year 1, month 2 | Padmini's **$14,000** discrepancy from fractions of a cent. Two **$400.00** transfers spend one **$500.00** balance twice. `Account.Balance` is a mutable column nobody can audit. | Double-entry, normal balances, append-only journals, holds, `decimal` and minor units, concurrency |
| [3](#fin-compliance) | Year 1, month 6 | The partner bank's audit: 3% of accounts lack completed KYC, AML alerts sit unreviewed for weeks, card numbers in logs, an audit table admins can edit, a sanctions-list update never loaded. | KYC and KYB, AML monitoring, sanctions screening, PCI DSS v4.0.1 and tokenisation, WORM audit trails |
| [4](#fin-security-master) | Year 2, month 2 | A missed **10-for-1 split** in **NorthPeak Industries (NPKIND)** corrupts **50,000** portfolios and returns spike 900%. A ticker change breaks history because the ticker is the primary key. Clean and dirty bond prices confused. | Asset classes, identifiers (ISIN, CUSIP, FIGI, LEI, MIC), the security master, corporate actions, accrued interest |
| [5](#fin-portfolio-nav) | Year 2, month 5 | The **Apex Balanced Growth Fund** NAV is late and wrong: FX snapshotted at the wrong time, a missed accrual, an ignored cut-off. Customers see "+12%" (MWR); the factsheet says "+7%" (TWR). Tax lots wrong after partial sells. | Positions and tax lots, P&L, the NAV pipeline, valuation points and cut-offs, TWR vs MWR, GIPS |
| [6](#fin-rebalancing-risk) | Year 2, month 9 | The rebalancer sells every portfolio at 09:30 and moves the price. Tax-loss harvesting triggers wash sales. A concentration limit is breached. VaR never backtested. | Model portfolios, drift, netting and scheduling, tax-loss harvesting, pre-trade compliance, VaR, Sharpe, beta, drawdown |
| [7](#fin-trading-anatomy) | Year 3, month 1 | A FIX resend with PossDup creates duplicate orders. Market data goes stale for 4.1 seconds while prices still display. OMS and EMS blurred. Partial fills lost. | OMS, EMS and smart order routing, market data, FIX sessions and messages, the order lifecycle |
| [8](#fin-matching-engine) | Year 3, month 3 | The multi-threaded crossing engine breaks price-time priority under lock contention; fills come out of order and a client complains. p99 latency is 40 ms. Stops trigger on stale prices. | Order types, time-in-force, the limit order book, single-threaded deterministic matching, latency budgets |
| [9](#fin-risk-settlement) | Year 3, month 6 | **Lumora Health (LUMORA)** gaps up 18% in 50 ms on earnings while a market order is in flight. A fat-finger order for 1,000,000 shares instead of 1,000. An LULD halt mid-order. T+1 fails from late allocations and affirmations. | Pre-trade risk and the Market Access Rule, buying-power collars, LULD and circuit breakers, clearing, T+1, settlement fails |
| [I–III](#fin-interview-tier1) | Any time | The interview loop for ApexWealth's next senior hires | 56 questions in three tiers, with Damodar's follow-ups |

The same crises across three years:

```mermaid
timeline
  title ApexWealth and Trade, three years of crises
  section Year 1 · Pay
    Week 2 : Double captures on card top-ups : Settlement file never read : UPI status unknown
    Month 2 : The 14,000 dollar discrepancy : The 500 dollar double spend
    Month 6 : Partner bank audit finds KYC, AML and logging gaps
  section Year 2 · Grow
    Month 2 : The missed NPKIND 10-for-1 split : Ticker used as a primary key
    Month 5 : Late and wrong NAV : TWR and MWR confusion
    Month 9 : Rebalancer moves the market : Wash sales and an untested VaR
  section Year 3 · Trade
    Month 1 : FIX PossDup duplicates : 4.1 seconds of stale prices
    Month 3 : Fills out of order : p99 of 40 ms
    Month 6 : LUMORA gaps 18 percent : Fat finger : LULD halt : T+1 fails
```

Damodar keeps a risk register from the day he joins. In year 1, month 4, he plots every known issue by how often it's likely to happen and how much it costs when it does. Everything top-right is fixed before the next stage launches.

```mermaid
quadrantChart
  title Damodar's first risk register, illustrative
  x-axis Rare --> Frequent
  y-axis Small loss --> Large loss
  quadrant-1 Fix before the next launch
  quadrant-2 Control and monitor
  quadrant-3 Accept with evidence
  quadrant-4 Automate away
  Double capture on retry: [0.8, 0.55]
  Mutable balance column: [0.7, 0.85]
  Float rounding drift: [0.95, 0.6]
  No daily reconciliation: [0.85, 0.8]
  Unreviewed AML alerts: [0.6, 0.9]
  Stale sanctions list: [0.3, 0.95]
  Card numbers in logs: [0.5, 0.7]
  Chargeback disputes: [0.65, 0.3]
  UPI unknown status: [0.55, 0.25]
  Ticker as primary key: [0.2, 0.6]
```

> **Interview tip:** When asked "what's the biggest risk in this design?", answer in Damodar's two dimensions: how often, and how much money. "Double capture happens on every processor slowdown and costs the refund plus a chargeback fee" beats "idempotency is important".

## Following one dollar and one rupee

The quickest way to understand the platform is to follow money through it. Here's one US customer over three years. Every step posts to the same ledger.

| Step | What happens | Ledger effect |
|---|---|---|
| 1 | Tops up $1,000.00 by card; the processor settles a day or two later, minus fees | Wallet +$1,000.00; a receivable from the processor, later cash at the bank |
| 2 | Sends $400.00 to a friend inside ApexWealth | One wallet −$400.00, the other +$400.00, in one balanced entry |
| 3 | Invests $500.00 in the Apex Balanced Growth Fund on day 120, at a NAV of $10.7000 | Wallet −$500.00; 46.7289 fund units ($500.00 ÷ $10.7000 = 46.728971…, rounded down to 4 decimal places) |
| 4 | NPKIND splits 10-for-1 inside the fund: 6,000 shares at $482.00 become 60,000 at $48.20 | No money moves. Quantity and price change together; value stays $2,892,000.00 |
| 5 | Buys 2.5 LUMORA at market with the offer at $50.00: 0.5 crosses internally, 2 go to a broker, all at $50.00 | A 5% collar makes it a limit at $52.50, so 2.5 × $52.50 + a $5.00 fee buffer = $136.25 is held at order time; at execution $125.00 becomes a payable and $11.25 is released; the payable is paid to the clearing broker at T+1 |

The Indian path uses different rails. A customer tops up ₹10,000 by UPI, which settles in seconds. Her ₹5,000 SIP reaches the scheme before the 3:00 p.m. cut-off, so she gets that day's NAV of, say, ₹42.1873, and 118.518 units. In year 3 she buys 3 shares of a fictional NSE-listed stock at ₹1,240.50, which settles T+1.

```mermaid
sequenceDiagram
  autonumber
  participant C as Customer
  participant W as Wallet and ledger
  participant F as Fund and NAV pipeline
  participant O as OMS and crossing engine
  participant B as Broker and exchange
  participant S as Clearing and settlement
  C->>W: Top up 1,000.00 USD by card
  C->>F: Invest 500.00 USD in the fund
  F->>W: Hold 500.00 USD until the cut-off
  F-->>C: 46.7289 units at NAV 10.7000
  C->>O: Buy 2.5 LUMORA at market
  O->>W: Hold 136.25 USD at the 52.50 collar limit plus a fee buffer
  O->>O: Cross 0.5 share against another customer
  O->>B: Route 2 shares over FIX
  B-->>O: ExecutionReport, ExecType F, 2 at 50.00
  O->>W: Convert 125.00 USD of the hold into a payable, release 11.25
  S->>W: T+1 settlement, pay the clearing broker
```

Each arrow is a place where money can be duplicated, lost or delayed. The chapters are a tour of those arrows. The same money also moves through states; a customer's dollar is never just "in the wallet":

```mermaid
stateDiagram-v2
  [*] --> Authorised: card approved
  Authorised --> Captured: capture request
  Authorised --> Voided: auth expires or is cancelled
  Captured --> Available: credited to wallet
  Available --> Held: order, transfer or investment pending
  Held --> Available: released or cancelled
  Held --> Invested: fund units or shares bought
  Invested --> PendingSettlement: trade executed
  PendingSettlement --> Settled: T+1 settlement
  Settled --> Available: sale proceeds credited
  Captured --> ChargedBack: customer disputes
  Available --> Withdrawn: payout to bank
  Voided --> [*]
  Withdrawn --> [*]
  ChargedBack --> [*]
```

> **Aha!** "Available", "held", "invested" and "pending settlement" aren't four columns on an account. They're four ledger accounts, and moving money between them is a journal entry like any other. That one idea from [Chapter 2](#fin-ledger) lets the same ledger serve the wallet, the funds and the trading platform.

## The platform before and after

Here's ApexWealth before each stage's crisis and after the fix. Every red flag on a "before" becomes a chapter. Microsoft doesn't publish an official reference architecture for a trading platform, and this track doesn't claim one: these designs are ApexWealth's, built from general Azure building blocks.

### Pillar 1: FinTech core

Before, in year 1, week 2:

```mermaid
flowchart LR
  app["Wallet app<br/>US and India"]
  api["Wallet API<br/>one service"]
  bal["Account table<br/>Balance as float"]
  proc["Card processor"]
  ach["ACH via partner bank"]
  upi["UPI via partner bank"]
  csv["Settlement CSV<br/>never read"]
  logs["App logs<br/>card numbers inside"]
  app --> api
  api -->|"capture, retried blindly"| proc
  api --> ach
  api -->|"waits for a callback"| upi
  api -->|"UPDATE Balance"| bal
  proc -.-> csv
  api -.-> logs
```

After, by year 1, month 9:

```mermaid
flowchart LR
  fd["Azure Front Door"]
  aca["Azure Container Apps<br/>payments, wallet, compliance APIs"]
  redis["Azure Managed Redis<br/>idempotency fast path"]
  sql["Azure SQL Database<br/>append-only ledger tables"]
  sb["Service Bus<br/>sessions per account"]
  eh["Event Hubs<br/>ledger and payment events"]
  kv["Key Vault"]
  acl["Azure confidential ledger<br/>ledger digests"]
  st["Storage Account<br/>immutable WORM audit"]
  recon["Reconciliation jobs<br/>processor, bank, NPCI files"]
  fd --> aca
  aca --> redis
  aca --> sql
  aca --> sb
  sql -->|"outbox relay"| eh
  sql -.->|"digests"| acl
  eh --> st
  eh --> recon
  aca -.-> kv
```

| Before | After | Chapter |
|---|---|---|
| Captures retried without an idempotency key; payment status "unknown" ignored | Idempotency keys end to end; every external call has a state machine with an explicit unknown state that a status job resolves | [Ch 1](#fin-payments) |
| Settlement file never read | Daily reconciliation of ledger, processor file, bank statement and NPCI reports; every break has an owner | [Ch 1](#fin-payments) |
| `Balance` as an overwritten `float` | Balanced, append-only entries in Azure SQL Database ledger tables; balances derived; holds for pending money; guarded debits | [Ch 2](#fin-ledger) |
| No tamper evidence | Database digests stored in Azure confidential ledger or immutable Blob Storage | [Ch 2](#fin-ledger) |
| KYC, AML and sanctions bolted on; card numbers in logs | Compliance services with case management; card data tokenised and kept out of ApexWealth's systems | [Ch 3](#fin-compliance) |

### Pillar 2: Asset management

Before, in year 2, month 2, the asset management stack was a set of scripts around a spreadsheet of tickers. After, by year 2, month 12:

```mermaid
flowchart TB
  vend["Market and reference data vendors"]
  smaster["Security master<br/>internal IDs, ISIN, FIGI, MIC"]
  ca["Corporate actions pipeline<br/>announce, validate, apply"]
  pg["Azure Database for PostgreSQL<br/>prices and FX, partitioned by day"]
  pos["Azure SQL Database<br/>positions and tax lots"]
  nav["NAV pipeline<br/>valuation point snapshots"]
  admin["Fund administrator check"]
  reb["Rebalancer<br/>drift bands and netting"]
  comp["Pre-trade compliance<br/>limits and restricted lists"]
  eh["Event Hubs"]
  st["Storage Account<br/>published NAV history"]
  vend --> smaster
  vend --> pg
  smaster --> ca
  ca -->|"adjust quantity and price together"| pos
  pg --> nav
  pos --> nav
  nav --> admin
  admin --> st
  pos --> reb
  reb --> comp
  comp -->|"orders to the OMS"| eh
```

| Before | After | Chapter |
|---|---|---|
| Ticker as the instrument's primary key | A permanent internal ID; tickers, ISINs and FIGIs are attributes with validity dates | [Ch 4](#fin-security-master) |
| No corporate actions pipeline | Corporate actions as events that adjust quantity, price and cost basis together, with a four-eyes check | [Ch 4](#fin-security-master) |
| Bonds priced like stocks | Clean price plus accrued interest gives the dirty price used for valuation | [Ch 4](#fin-security-master) |
| NAV from whatever was in the cache | One valuation point for prices and FX, daily accruals, cut-offs enforced, administrator check before publishing | [Ch 5](#fin-portfolio-nav) |
| Positions without tax lots; one return figure | Lots per purchase; TWR for the fund and MWR for the customer, both labelled | [Ch 5](#fin-portfolio-nav) |
| All rebalancing orders at the open; VaR never tested | Netted orders spread through the day; wash-sale and concentration checks before trading; backtested risk models | [Ch 6](#fin-rebalancing-risk) |

### Pillar 3: Trading platforms

Before, at the year-3 launch, the OMS and routing were one service, and the crossing engine took a lock per order book. After, by year 3, month 9:

```mermaid
flowchart LR
  clients["Retail apps and<br/>institutional FIX clients"]
  oms["OMS<br/>order state, the source of truth"]
  risk["Pre-trade risk<br/>buying power, collars, limits"]
  xeng["Crossing engine<br/>single-threaded, event-sourced"]
  ems["EMS and smart order router"]
  fixgw["FIX gateways<br/>sequence numbers, PossDup checks"]
  brokers["Brokers and exchanges"]
  md["Market data handlers<br/>staleness and LULD state"]
  redis["Azure Managed Redis<br/>last price and status"]
  eh["Event Hubs<br/>orders, fills, drop copy"]
  sql["Azure SQL Database<br/>orders, fills, allocations"]
  post["Post-trade<br/>allocation, affirmation, T+1"]
  clients --> oms
  oms --> risk
  risk --> xeng
  risk --> ems
  ems --> fixgw
  fixgw --> brokers
  md --> redis
  redis --> risk
  xeng --> eh
  fixgw --> eh
  eh --> sql
  sql --> post
```

| Before | After | Chapter |
|---|---|---|
| FIX resends treated as new orders | Sequence numbers checked; PossDup messages matched against known ClOrdIDs, never treated as new | [Ch 7](#fin-trading-anatomy) |
| No staleness check on market data; OMS and EMS blurred | Prices carry an age and are suppressed when stale; the OMS owns the order, the EMS owns how it's worked; fills arrive as ExecType F (Trade) | [Ch 7](#fin-trading-anatomy) |
| Multi-threaded matching with locks; stops on any print | One thread per book, fed by a sequenced log, so price-time priority holds by construction and the book can be rebuilt by replay | [Ch 8](#fin-matching-engine) |
| Market orders with no collar; no size or notional limits | Buying power with a price collar, size and notional limits and halt status checked before anything leaves, as SEC Rule 15c3-5 requires of broker-dealers with market access | [Ch 9](#fin-risk-settlement) |
| Allocations and affirmations by hand | Allocation and affirmation on trade date, so T+1 doesn't fail for want of paperwork | [Ch 9](#fin-risk-settlement) |

### The data model that ties the pillars together

All three pillars share one spine: accounts and balanced journal entries. Instruments, positions and orders hang off it.

```mermaid
erDiagram
  CUSTOMER ||--o{ LEDGER_ACCOUNT : owns
  LEDGER_ACCOUNT ||--o{ ENTRY_LINE : "is posted by"
  JOURNAL_ENTRY ||--|{ ENTRY_LINE : contains
  INSTRUMENT ||--o{ INSTRUMENT_IDENTIFIER : "is known as"
  INSTRUMENT ||--o{ CORPORATE_ACTION : undergoes
  LEDGER_ACCOUNT ||--o{ POSITION : holds
  INSTRUMENT ||--o{ POSITION : "is held in"
  POSITION ||--o{ TAX_LOT : "is made of"
  CUSTOMER ||--o{ ORDER : places
  ORDER ||--o{ EXECUTION : "is filled by"
  EXECUTION ||--|| JOURNAL_ENTRY : "posts"
  CUSTOMER {
    bigint customer_id PK
    string country
    string kyc_status
  }
  LEDGER_ACCOUNT {
    bigint account_id PK
    string currency
    string account_type
  }
  JOURNAL_ENTRY {
    uuid entry_id PK
    string idempotency_key
    datetime effective_at
  }
  ENTRY_LINE {
    uuid entry_id FK
    bigint account_id FK
    bigint amount_minor
    string direction
  }
  INSTRUMENT {
    bigint instrument_id PK
    string asset_class
  }
  INSTRUMENT_IDENTIFIER {
    bigint instrument_id FK
    string scheme
    string value
    date valid_from
  }
  ORDER {
    uuid order_id PK
    string cl_ord_id
    string ord_status
  }
  EXECUTION {
    string exec_id PK
    decimal last_qty
    decimal last_px
  }
```

Notice what's missing: no `balance` column anywhere. A balance is a query over `ENTRY_LINE`, cached for speed but never the source of truth. And `INSTRUMENT` has no ticker; tickers live in `INSTRUMENT_IDENTIFIER` with a validity date, beside ISINs and FIGIs.

By year 3, ApexWealth earns from all three pillars, which tells Damodar where an outage hurts most:

```mermaid
pie title ApexWealth revenue mix in year 3, illustrative
  "Fund management fees" : 41
  "Trading commissions and spreads" : 27
  "Wallet card and FX margins" : 22
  "Interest on customer cash" : 10
```

## The 5-step loop

Every chapter is taught with the same five steps, in the same order:

```mermaid
flowchart LR
  s1["1 · The financial crisis<br/>what broke, in dollars and rupees"]
  s2["2 · How the business works<br/>plain English and worked maths"]
  s3["3 · Boundaries and anti-patterns<br/>hard rules, choices, regulation"]
  s4["4 · Data model and state machine<br/>tables, entries, states"]
  s5["5 · Code and Azure<br/>.NET 10 and Azure services"]
  s1 --> s2 --> s3 --> s4 --> s5
  s5 -.->|"the next stage's crisis"| s1
```

| Step | Section in each chapter | The question it answers |
|---|---|---|
| **1** | The financial crisis | Why would anyone need this? An ApexWealth incident with times, amounts and people. |
| **2** | How the business actually works | What is the money doing? Plain English, worked $ and ₹ tables, sequence diagrams. |
| **3** | Boundaries, compliance and anti-patterns | What must never happen, which design fits, and what does the regulator require? |
| **4** | Data model and state machine | How do I store it so it can't drift? Tables, ledger entries, an `erDiagram` and a `stateDiagram-v2`. |
| **5** | C# and Azure implementation | How do I build it? .NET 10 with `decimal` and minor units, immutable records, deterministic state machines and idempotency, on Azure SQL Database ledger tables or PostgreSQL, Service Bus or Event Hubs, Azure Managed Redis, Azure confidential ledger or immutable Blob Storage, and Key Vault. |

Each chapter closes with a production checklist, war stories, an interview corner, key takeaways and sources. Callouts are consistent across the track: **🔗 Deep dive** links to a sibling track, **Aha!** marks the moment an idea clicks, **Watch out!** marks a costly trap, **Interview tip**, **Try this yourself** and **Mini-challenge** are for practice, and **War story** is a short incident, fictional or public. The ApexWealth incidents are illustrative; the rails, standards, regulations and Azure services are real as of December 2026.

## The cross-link map

This track explains the money and links to the engineering other tracks already teach. When a chapter touches isolation levels, the outbox or managed identity, it gives a short recap and a link like this:

> 🔗 **Deep dive:** Why two concurrent $400.00 transfers can both pass a balance check is an isolation and locking question, covered in the Databases track's [Concurrency, locking and deadlocks](#db-concurrency).

```mermaid
flowchart LR
  subgraph fin["Finance Domain track"]
    p1["Chapters 1 to 3<br/>payments, ledger, compliance"]
    p2["Chapters 4 to 6<br/>instruments, NAV, risk"]
    p3["Chapters 7 to 9<br/>OMS, matching, settlement"]
  end
  db["Databases track<br/>concurrency, migrations, partitioning"]
  msg["Messaging track<br/>outbox, idempotency, Event Hubs"]
  sd["System Design track<br/>consistency, clocks, hot spots"]
  sec["Security and Identity track<br/>OAuth, PCI scope, threat models"]
  dp["Design Patterns track<br/>event sourcing, CQRS, sagas"]
  az["Azure Infrastructure track<br/>private endpoints, BCDR"]
  ea["Enterprise Architecture track<br/>data and AI governance"]
  db -.->|"ledger storage"| p1
  msg -.->|"money in motion"| p1
  sec -.->|"card data and identity"| p1
  ea -.->|"reference data ownership"| p2
  db -.->|"price time series"| p2
  sd -.->|"ordering and clocks"| p3
  dp -.->|"event-sourced engines"| p3
  az -.->|"network and recovery"| p3
```

### Data and databases

The Databases track is being written alongside this one, so these links go to its pages.

| Topic | Where it's taught | What this track adds |
|---|---|---|
| **Isolation, locking, optimistic concurrency** | [Databases · Concurrency, locking and deadlocks](#db-concurrency); [System Design Ch 7 · Optimistic concurrency with ETags](#sd-consistency/h-optimistic-concurrency-with-etags-no-lost-updates) | The $500.00 double spend, and why a guarded debit beats a lock around a mutable balance ([Ch 2](#fin-ledger)) |
| **Conditional decrement** | [System Design Ch 7 · A strongly consistent conditional decrement in Azure SQL](#sd-consistency/h-drop-stock-a-strongly-consistent-conditional-decrement-in-azure-sql) | The same pattern applied to available balance and holds ([Ch 2](#fin-ledger)) |
| **Zero-downtime schema changes** | [Databases · Schema migrations](#db-schema-migrations) | Changing append-only, audited ledger tables without stopping postings ([Ch 2](#fin-ledger)) |
| **PostgreSQL partitioning** | [Databases · PostgreSQL at scale](#db-postgres-scale) | Prices, FX and ticks partitioned by day, with as-of queries ([Ch 5](#fin-portfolio-nav), [Ch 7](#fin-trading-anatomy)) |
| **Cosmos DB partitioning** | [Databases · Cosmos DB partitioning](#db-cosmos-partitioning) | Profiles and preferences in Cosmos DB, and why the ledger stays relational ([Ch 2](#fin-ledger)) |

### Messaging and events

| Topic | Where it's taught | What this track adds |
|---|---|---|
| **Transactional outbox** | [Messaging Ch 3 · The insight: make it one write](#messaging-outbox/h-the-insight-make-it-one-write); [Design the outbox table](#messaging-outbox/h-1-design-the-outbox-table) | A journal entry and its event committed together, so no posting goes unannounced ([Ch 2](#fin-ledger)) |
| **Delivery and idempotency** | [Messaging Ch 2 · Idempotency: making repeats harmless](#messaging-delivery/h-idempotency-making-repeats-harmless); [The rules for idempotency keys](#messaging-delivery/h-the-rules-for-idempotency-keys); [Services Ch 5 · How an idempotency key works](#services-resilience/h-how-an-idempotency-key-works); [Services Q29 · Idempotency keys for a payments API](#services-interview-senior/h-q29-design-idempotency-keys-for-a-payments-api-that-must-handle-concurrent-duplicates) | Keys on captures, payouts and transfers that cover amount, currency and account; ClOrdID and ExecID as FIX's own keys ([Ch 1](#fin-payments), [Ch 7](#fin-trading-anatomy)) |
| **Kafka and Event Hubs** | [Messaging Ch 5 · Topics, partitions and offsets](#messaging-kafka/h-topics-partitions-and-offsets-the-logbook-has-many-volumes); [Replay: moving the bookmark](#messaging-kafka/h-replay-moving-the-bookmark) | Fills partitioned by instrument; replaying the order log to rebuild a book ([Ch 7](#fin-trading-anatomy), [Ch 8](#fin-matching-engine)) |
| **Service Bus sessions** | [Messaging Ch 4 · Sessions: a personal banker per customer](#messaging-service-bus/h-sessions-a-personal-banker-per-customer); [Duplicate detection](#messaging-service-bus/h-duplicate-detection-a-bouncer-with-a-short-memory) | One session per wallet account, so its postings are processed in order ([Ch 2](#fin-ledger)) |
| **Sagas and compensation** | [Services Ch 5 · The Saga pattern](#services-resilience/h-the-saga-pattern); [Messaging Ch 8 · Sagas](#messaging-failures/h-sagas-when-one-business-action-spans-many-services); [The compensation that failed](#messaging-failures/h-the-compensation-that-failed); [Design Patterns Ch 3 · Compensating transaction](#dp-saga/h-pattern-compensating-transaction) | A refund is a new payment, and a reversal is a new journal entry, never a delete ([Ch 1](#fin-payments), [Ch 2](#fin-ledger)) |

### Distributed systems

| Topic | Where it's taught | What this track adds |
|---|---|---|
| **Consistency models** | [System Design Ch 7 · The consistency spectrum](#sd-consistency/h-the-consistency-spectrum); [How to choose: the rule](#sd-consistency/h-how-to-choose-the-rule) | Balances and order books need linearisable writes; statements and analytics can be eventual ([Ch 2](#fin-ledger), [Ch 8](#fin-matching-engine)) |
| **Clocks, IDs, single writers** | [System Design Ch 9 · Clocks you can't trust](#sd-coordination/h-part-e-clocks-you-can-t-trust); [A Snowflake ID generator in C#](#sd-coordination/h-a-snowflake-id-generator-in-c); [A single writer per key](#sd-coordination/h-a-single-writer-per-key-with-service-bus-sessions) | The engine's sequence number, not a wall clock, defines time priority; one writer per account and one thread per book ([Ch 8](#fin-matching-engine)) |
| **Hot spots and herds** | [System Design Case 2 · The thundering herd at 18:00:00](#sd-case-flash-sale/h-deep-dive-6-the-thundering-herd-at-18-00-00); [Reconciliation after the drop](#sd-case-flash-sale/h-deep-dive-9-reconciliation-after-the-drop) | The 09:30 rebalance and the market open as a flash sale you can't queue ([Ch 6](#fin-rebalancing-risk), [Ch 8](#fin-matching-engine)) |

### Security and compliance

| Topic | Where it's taught | What this track adds |
|---|---|---|
| **OAuth and managed identity** | [Security Ch 2 · OAuth 2.0 and OIDC flows](#sec-oauth-flows); [Security Ch 4 · Managed identities and Key Vault](#sec-managed-identity) | Which identities may post to the ledger, release a hold or approve a payout ([Ch 2](#fin-ledger), [Ch 3](#fin-compliance)) |
| **PCI DSS scope** | [Security Q55 · Reduce PCI scope](#sec-interview-tier3/h-q55-the-pci-dss-assessment-is-in-five-months-vaultpay-s-whole-azure-estate-is-currently-considered-in-scope-how-do-you-reduce-pci-scope); [EA Ch 7 · PCI scope reduction](#ea-governance/h-pci-scope-reduction-don-t-protect-card-numbers-you-never-touch) | Card numbers in logs; tokenisation and RBI card-on-file rules for India ([Ch 3](#fin-compliance)) |
| **Threat modelling** | [Security Ch 6 · Threat modelling with STRIDE](#sec-threat-modeling); [The complete threat model for instant payouts](#sec-threat-modeling/h-the-complete-threat-model-vaultpay-instant-payouts) | Money-specific threats: double spend, replayed captures, manipulated FX rates, insider ledger edits ([Ch 3](#fin-compliance)) |
| **OWASP for APIs** | [Security Ch 7 · BOLA and IDOR](#sec-owasp-web-api/h-1-bola-and-idor-is-this-object-yours); [Rate limiting and business flows](#sec-owasp-web-api/h-11-rate-limiting-resource-consumption-and-business-flows) | "Is this account yours?" on every wallet, portfolio and order endpoint ([Ch 3](#fin-compliance)) |
| **Compliance evidence** | [EA Ch 7 · Compliance frameworks in plain English](#ea-governance/h-compliance-frameworks-in-plain-english); [Continuous compliance and evidence](#ea-governance/h-continuous-compliance-and-evidence) | KYC records, AML case files and WORM audit trails as testable evidence ([Ch 3](#fin-compliance)) |

### Patterns, Azure and governance

| Topic | Where it's taught | What this track adds |
|---|---|---|
| **Event sourcing and CQRS** | [Design Patterns Ch 4 · Event Sourcing](#dp-cqrs-event-sourcing/h-pattern-event-sourcing); [CQRS](#dp-cqrs-event-sourcing/h-pattern-cqrs) | A ledger is event sourcing that accountants invented first; the crossing engine as an event-sourced state machine ([Ch 2](#fin-ledger), [Ch 8](#fin-matching-engine)) |
| **Anti-corruption layer** | [Design Patterns Ch 6 · Anti-corruption layer](#dp-strangler-acl/h-pattern-anti-corruption-layer) | Translating each broker's FIX dialect and each vendor's reference data ([Ch 4](#fin-security-master), [Ch 7](#fin-trading-anatomy)) |
| **Timeouts and circuit breakers** | [Design Patterns Ch 9 · Timeout](#dp-resilience/h-pattern-timeout); [Circuit breaker](#dp-resilience/h-pattern-circuit-breaker) | A payment timeout means "unknown", not "failed"; a market circuit breaker is a different thing entirely ([Ch 1](#fin-payments), [Ch 9](#fin-risk-settlement)) |
| **Private endpoints and BCDR** | [Azure Infrastructure Ch 4 · Private endpoints](#az-private-endpoints-dns); [Ch 7 · RPO and RTO](#az-bcdr/h-rpo-and-rto-two-numbers-that-design-everything) | No public endpoint on ledger, KYC or order databases; why a ledger's RPO must be zero ([Ch 2](#fin-ledger), [Ch 3](#fin-compliance)) |
| **Data governance** | [EA Ch 8 · Master and reference data](#ea-data-ai/h-master-and-reference-data-the-customer-with-six-definitions); [Classification and lineage](#ea-data-ai/h-classification-and-lineage-labels-and-the-family-tree) | The security master as the textbook case of reference data; lineage from vendor price to published NAV ([Ch 4](#fin-security-master), [Ch 5](#fin-portfolio-nav)) |

Latency monitoring, alerting on reconciliation breaks and on-call practice belong to the [Observability and SRE track](#sre-story). Until it lands, each chapter's production checklist names the signals to watch.

## Master table of contents

| # | Page | One line |
|---|---|---|
| — | [The ApexWealth & Trade story and cross-link map](#fin-story) | Premise, cast, crisis map, platform and links (you are here) |
| — | [Finance glossary and cheat sheet](#fin-cheatsheet) | 120+ terms, money rules, formulas, FIX tables and settlement timelines |
| 1 | [How money actually moves](#fin-payments) | Authorisation, capture, clearing and settlement on cards, ACH and UPI; reconciliation; chargebacks |
| 2 | [Double-entry accounting and immutable ledgers](#fin-ledger) | Normal balances, append-only entries, holds, `decimal` money, idempotent transfers |
| 3 | [Risk, fraud, KYC, AML and regulatory guardrails](#fin-compliance) | KYC and KYB, AML, sanctions, PCI DSS and tokenisation, WORM audit logs |
| 4 | [Asset classes, instruments and security master data](#fin-security-master) | Identifiers, corporate actions, clean and dirty prices |
| 5 | [Portfolio accounting, NAV and performance](#fin-portfolio-nav) | Tax lots, P&L, the NAV pipeline, TWR vs MWR |
| 6 | [Portfolio construction, rebalancing and risk](#fin-rebalancing-risk) | Drift, tax-loss harvesting, pre-trade compliance, VaR and Sharpe |
| 7 | [Anatomy of a trading platform](#fin-trading-anatomy) | OMS vs EMS, routing, market data, FIX and the order lifecycle |
| 8 | [Order types, limit order books and matching engines](#fin-matching-engine) | Order types, price-time priority, deterministic matching |
| 9 | [Pre-trade risk, post-trade settlement and market protections](#fin-risk-settlement) | Fat-finger and buying-power checks, LULD, clearing, T+1, fails |
| I | [Interview bank · Tier 1](#fin-interview-tier1) | Ledgers, payments, NAV, order types, security master (Q1–Q16) |
| II | [Interview bank · Tier 2](#fin-interview-tier2) | Wallets, tax lots, rebalancing, OMS vs EMS, FIX (Q17–Q38) |
| III | [Interview bank · Tier 3](#fin-interview-tier3) | Matching, risk latency, reconciliation, settlement failures (Q39–Q56) |

```mermaid
mindmap
  root((Finance Domain))
    FinTech core
      Payment rails
      Clearing and settlement
      Double-entry ledger
      Wallets and holds
      KYC AML sanctions
      PCI DSS
    Asset management
      Security master
      Corporate actions
      NAV and cut-offs
      TWR and MWR
      Rebalancing
      VaR and Sharpe
    Trading platforms
      OMS and EMS
      FIX protocol
      Order book
      Matching engine
      Pre-trade risk
      T+1 settlement
```

## Choose your reading path

```mermaid
flowchart TB
  q{"Which system do you build?"}
  p1["Payments engineer<br/>1, 2, 3, cheat sheet,<br/>then 9 for settlement"]
  p2["Asset management engineer<br/>2, 4, 5, 6,<br/>then cheat sheet formulas"]
  p3["Trading engineer<br/>7, 8, 9,<br/>then 4 and 2 for depth"]
  p4["Interview soon<br/>cheat sheet, then<br/>the three banks"]
  q -->|"wallets, cards, UPI"| p1
  q -->|"funds, portfolios, NAV"| p2
  q -->|"orders, FIX, matching"| p3
  q -->|"I have an interview"| p4
```

| You are | Read in this order | Why |
|---|---|---|
| **A payments engineer** | This page → [1](#fin-payments) → [2](#fin-ledger) → [3](#fin-compliance) → [cheat sheet](#fin-cheatsheet) → [9](#fin-risk-settlement) | Rails first, then the ledger that records them, then the controls a partner bank audits. Chapter 9 shows securities settlement is the same problem with different deadlines. |
| **An asset management engineer** | This page → [2](#fin-ledger) → [4](#fin-security-master) → [5](#fin-portfolio-nav) → [6](#fin-rebalancing-risk) → [cheat sheet](#fin-cheatsheet) → [7](#fin-trading-anatomy) | Portfolio accounting is double-entry with instruments. Get the ledger and security master right, and NAV and performance follow. |
| **A trading engineer** | This page → [7](#fin-trading-anatomy) → [8](#fin-matching-engine) → [9](#fin-risk-settlement) → [4](#fin-security-master) → [2](#fin-ledger) → [Tier 3](#fin-interview-tier3) | You know latency. Learn the order lifecycle, matching and risk, then the reference data and books every fill posts to. |
| **Preparing for an interview** | [Cheat sheet](#fin-cheatsheet) → [Tier 1](#fin-interview-tier1) → [Tier 2](#fin-interview-tier2) → [Tier 3](#fin-interview-tier3) | Interviewers probe the pairs people confuse: authorisation vs capture, clearing vs settlement, TWR vs MWR, OMS vs EMS, OrdStatus vs ExecType. |

**A ten-day interview plan**, about an hour a day:

| Day | Read | Practise out loud |
|---|---|---|
| 1 | This page and the cheat sheet's money rules | Why `double` is wrong for money; post a $100.00 card top-up as a balanced entry |
| 2 | Chapter 1 | A card payment from authorisation to settlement, then a UPI payment |
| 3 | Chapter 2 | Fix the $500.00 double spend two ways; why a reversal is a new entry |
| 4 | Chapter 3 | The KYC and AML flow; how tokenisation shrinks PCI DSS scope |
| 5 | Tier 1 bank | Every answer in under two minutes |
| 6 | Chapters 4 and 5 | Apply the NPKIND split to a position and its cost basis; strike a NAV per unit |
| 7 | Chapter 6 | Drift on a 60/40 portfolio and the trade that fixes it; VaR and its backtest |
| 8 | Tier 2 bank | Three minutes per answer, boundaries first |
| 9 | Chapters 7, 8 and 9 | A FIX order from NewOrderSingle to Filled; price-time priority; a buying-power collar |
| 10 | Tier 3 bank | The LUMORA earnings gap end to end, as if Damodar were asking |

How one customer felt about the three years, as ApexWealth's research team scored it:

```mermaid
journey
  title A customer's three years with ApexWealth, illustrative scores
  section Year 1 Pay
    Top up by card or UPI: 4: Customer
    Charged twice in week 2: 1: Customer
    Instant transfers to friends: 5: Customer
  section Year 2 Grow
    Robo-advisor onboarding: 4: Customer
    Portfolio shows plus 900 percent: 1: Customer
    Monthly SIP runs itself: 5: Customer
  section Year 3 Trade
    Fractional shares in one tap: 5: Customer
    Market order fills after a gap: 2: Customer
    Statement matches to the cent: 5: Customer
```

## Vocabulary

Sixty-plus terms you'll meet in week 1. The [cheat sheet](#fin-cheatsheet) has the full glossary.

| Term | Plain meaning | Taught in |
|---|---|---|
| **Payment rail** | A network and rulebook for moving money: cards, ACH, UPI, Fedwire, FedNow | [Ch 1](#fin-payments) |
| **Authorisation** | The issuer approves and reserves the money; nothing moves yet | [Ch 1](#fin-payments) |
| **Capture** | The merchant claims the authorised money; capture twice, charge twice | [Ch 1](#fin-payments) |
| **Clearing** | Agreeing transaction details and working out who owes whom | [Ch 1](#fin-payments), [Ch 9](#fin-risk-settlement) |
| **Settlement** | The final movement of money or securities | [Ch 1](#fin-payments), [Ch 9](#fin-risk-settlement) |
| **Issuer** | The cardholder's bank | [Ch 1](#fin-payments) |
| **Acquirer** | The merchant's bank for card acceptance | [Ch 1](#fin-payments) |
| **Interchange** | The fee the acquirer pays the issuer on each card payment | [Ch 1](#fin-payments) |
| **Chargeback** | A card payment reversed by the issuer after a dispute | [Ch 1](#fin-payments) |
| **ACH** | The US batch network for bank-to-bank transfers | [Ch 1](#fin-payments) |
| **UPI** | India's real-time payment system, run by NPCI | [Ch 1](#fin-payments) |
| **ISO 20022** | The XML message standard now used by SWIFT and Fedwire | [Ch 1](#fin-payments) |
| **Reconciliation** | Comparing your records with someone else's and explaining every difference | [Ch 1](#fin-payments) |
| **Break** | A reconciliation difference nobody has explained yet | [Ch 1](#fin-payments) |
| **Double-entry** | Every transaction recorded as equal debits and credits | [Ch 2](#fin-ledger) |
| **Debit and credit** | The two sides of an entry; which one increases an account depends on its type | [Ch 2](#fin-ledger) |
| **Normal balance** | Whether an account grows by debits (assets, expenses) or credits (liabilities, equity, revenue) | [Ch 2](#fin-ledger) |
| **Journal entry** | One balanced transaction of two or more lines | [Ch 2](#fin-ledger) |
| **General ledger** | Every account and every entry posted to it | [Ch 2](#fin-ledger) |
| **Append-only ledger** | Entries are never updated or deleted; mistakes are reversed by new entries | [Ch 2](#fin-ledger) |
| **Hold** | Money set aside for a pending payment or order so it can't be spent twice | [Ch 2](#fin-ledger) |
| **Minor units** | A currency's smallest unit: cents, paise | [Ch 2](#fin-ledger) |
| **Banker's rounding** | Round half to even: 2.345 → 2.34, 2.355 → 2.36 | [Ch 2](#fin-ledger) |
| **Idempotency key** | A unique key per intended operation, so a retry has no second effect | [Ch 1](#fin-payments), [Ch 2](#fin-ledger) |
| **KYC** | Know Your Customer: verifying who a customer is | [Ch 3](#fin-compliance) |
| **AML** | Anti-money laundering: detecting and reporting suspicious money | [Ch 3](#fin-compliance) |
| **Sanctions screening** | Checking people and payments against government lists | [Ch 3](#fin-compliance) |
| **MLRO** | Money Laundering Reporting Officer; Sudha at ApexWealth | [Ch 3](#fin-compliance) |
| **PCI DSS** | The card industry's security standard; v4.0.1 is the only active version | [Ch 3](#fin-compliance) |
| **Tokenisation** | Replacing a card number with a token useless outside one merchant or channel | [Ch 3](#fin-compliance) |
| **WORM** | Write once, read many: storage that can't be changed during retention | [Ch 3](#fin-compliance) |
| **Security master** | The authoritative record of every instrument the firm can hold or trade | [Ch 4](#fin-security-master) |
| **ISIN** | A 12-character security identifier, ISO 6166 | [Ch 4](#fin-security-master) |
| **FIGI** | A 12-character open instrument identifier, looked up through OpenFIGI | [Ch 4](#fin-security-master) |
| **Corporate action** | An issuer event that changes a security: split, dividend, merger, name change | [Ch 4](#fin-security-master) |
| **Stock split** | Each share becomes several; price falls in proportion; value unchanged | [Ch 4](#fin-security-master) |
| **Clean and dirty price** | A bond's price without and with accrued interest | [Ch 4](#fin-security-master) |
| **Position** | How much of an instrument an account holds now | [Ch 5](#fin-portfolio-nav) |
| **Tax lot** | One purchase, with its own date, quantity and cost | [Ch 5](#fin-portfolio-nav) |
| **Realised and unrealised P&L** | Gain or loss locked in by a sale, versus on paper | [Ch 5](#fin-portfolio-nav) |
| **NAV** | Net asset value: assets minus liabilities; per unit, divided by units outstanding | [Ch 5](#fin-portfolio-nav) |
| **Valuation point** | The moment a fund's prices and FX rates are taken | [Ch 5](#fin-portfolio-nav) |
| **Cut-off** | The deadline to get today's NAV rather than the next | [Ch 5](#fin-portfolio-nav) |
| **TWR** | Time-weighted return: the manager's performance, cash-flow effects removed | [Ch 5](#fin-portfolio-nav) |
| **MWR** | Money-weighted return: the customer's own return, shaped by when they added money | [Ch 5](#fin-portfolio-nav) |
| **Model portfolio** | A target mix, such as 60/40, that many portfolios follow | [Ch 6](#fin-rebalancing-risk) |
| **Drift** | How far a portfolio has moved from its target weights | [Ch 6](#fin-rebalancing-risk) |
| **Rebalancing** | Trading back towards target weights | [Ch 6](#fin-rebalancing-risk) |
| **Tax-loss harvesting** | Selling at a loss to offset gains while staying invested | [Ch 6](#fin-rebalancing-risk) |
| **Wash sale** | US rule disallowing a loss if a substantially identical security is bought within 30 days either side | [Ch 6](#fin-rebalancing-risk) |
| **VaR** | A loss that should be exceeded only on a stated share of days | [Ch 6](#fin-rebalancing-risk) |
| **Sharpe ratio** | Return above the risk-free rate per unit of volatility | [Ch 6](#fin-rebalancing-risk) |
| **OMS** | Order management system: owns the order and its state | [Ch 7](#fin-trading-anatomy) |
| **EMS** | Execution management system: decides how and where an order is worked | [Ch 7](#fin-trading-anatomy) |
| **FIX** | The Financial Information eXchange protocol for electronic trading | [Ch 7](#fin-trading-anatomy) |
| **ExecutionReport** | FIX MsgType 8: what happened to an order, including fills | [Ch 7](#fin-trading-anatomy) |
| **PossDup** | A FIX flag meaning "you may have seen this message already" | [Ch 7](#fin-trading-anatomy) |
| **Limit order book** | Resting buy and sell orders for one instrument, by price then time | [Ch 8](#fin-matching-engine) |
| **Price-time priority** | Best price first; at the same price, earliest first | [Ch 8](#fin-matching-engine) |
| **Matching engine** | The program that pairs buy and sell orders by the book's rules | [Ch 8](#fin-matching-engine) |
| **Time-in-force** | How long an order stays live: Day, GTC, IOC, FOK, GTD | [Ch 8](#fin-matching-engine) |
| **Pre-trade risk check** | Size, price, buying-power and limit checks before an order reaches the market | [Ch 9](#fin-risk-settlement) |
| **Buying-power collar** | Treating a market order as having a worst-case price and holding enough to cover it | [Ch 9](#fin-risk-settlement) |
| **LULD** | Limit Up-Limit Down: US price bands that pause a stock that moves too far, too fast | [Ch 9](#fin-risk-settlement) |
| **T+1** | Settlement one business day after trade date; the US standard since 28 May 2024 | [Ch 9](#fin-risk-settlement) |
| **Affirmation** | The institutional client confirming trade details so settlement can proceed | [Ch 9](#fin-risk-settlement) |
| **Settlement fail** | A trade that doesn't settle on its intended date | [Ch 9](#fin-risk-settlement) |
| **CCP** | Central counterparty: buyer to every seller and seller to every buyer | [Ch 9](#fin-risk-settlement) |

## A promise before you begin

This track won't hide the finance behind the code. If you can't explain a design to Padmini in words, you haven't understood it yet. Nor will it pretend ApexWealth gets everything right: Smita's first NAV pipeline publishes on time and wrong, Hrishikesh's first crossing engine is fast and unfair, and Damodar accepts two risks on paper, with expiry dates, so the trading launch isn't delayed a quarter.

The goal isn't to memorise FIX tags. It's to look at any design that touches money and ask, for each arrow: what moves, who records it, what happens if it happens twice, and whose books must agree?

**Next:** [Chapter 1 · How money actually moves: payment rails, clearing and settlement](#fin-payments)

## Sources

- SEC, Release No. 34-96930 (T+1, Rules 15c6-1 and 15c6-2) and the T+1 FAQ (sec.gov).
- SEC, Release No. 34-63241, Market Access Rule (Rule 15c3-5) (sec.gov).
- Regulation (EU) 2025/2075 amending CSDR Article 5(2) (eur-lex.europa.eu/eli/reg/2025/2075/oj/eng).
- HM Treasury, "Accelerated settlement: T+1" (gov.uk/government/publications/accelerated-settlement-t1).
- SEBI, circular on the optional T+0 settlement cycle, December 2024 (sebi.gov.in); NSE T+0 page (nseindia.com).
- LULD Plan (luldplan.com); NYSE market-wide circuit breaker FAQ (nyse.com).
- FINRA, Rule 5310 and Regulatory Notice 26-10 (finra.org).
- PCI Security Standards Council, PCI DSS v4.0.1 (pcisecuritystandards.org).
- Reserve Bank of India, card-on-file tokenisation circulars and the Authentication Mechanisms for Digital Payment Transactions Directions, 2025 (rbi.org.in).
- NPCI, Unified Payments Interface (npci.org.in). Recent UPI circulars were checked through secondary reporting; check NPCI's current circulars.
- Federal Reserve Financial Services, FedNow and Fedwire Funds ISO 20022 (frbservices.org); SWIFT ISO 20022 FAQs (swift.com).
- CFA Institute, GIPS 2020 for Firms (gipsstandards.org).
- IRS, Publication 550 (irs.gov/publications/p550).
- FIX Trading Community, FIX Latest and the Orchestra repository (fixtrading.org).
- Microsoft Learn: Azure SQL Database ledger, Azure confidential ledger, immutable Blob Storage, Azure Managed Redis, Service Bus, Event Hubs, and the C# `decimal` type (learn.microsoft.com).
- SEC press release 2013-222 (Knight Capital) and the joint CFTC-SEC report on 6 May 2010 (sec.gov).
- Larry Harris, *Trading and Exchanges: Market Microstructure for Practitioners* (Oxford University Press, 2003).
