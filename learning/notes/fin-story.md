---
title: The ApexWealth & Trade story and cross-link map
track: Finance Domain
date: 2026-12-02
summary: The premise, cast, crisis map and three-pillar platform behind a story-driven finance domain masterclass covering payments and ledgers, asset management and trading, plus a map of every sibling-track link, reading paths and a 60-term vocabulary.
---

Monday, 09:10. Three slides: pay, grow, trade. Everybody looks at the plans, and nobody asks the plain question: where is a customer's true balance written down? You're new here, so you'll have to ask it. After this page, you know the company, its people and its problems, and you can choose your own way through the chapters.

## Learning objectives

After reading this page, you'll be able to:

- Name the three pillars of the finance track
- Explain how each ApexWealth problem leads to a chapter
- Follow one customer's money through the platform
- Choose a reading path that fits your job

## In short

This track teaches the **finance domain** (how money businesses work) to engineers who have never worked in a bank. It covers three pillars (main areas) and nothing else:

1. **FinTech core:** payment rails (networks that move money), double-entry ledgers (books where every move is recorded twice), wallets, and the compliance (legal rules) around them.
2. **Asset management:** the security master (the main list of investments), portfolio accounting, NAV (the value of a fund), rebalancing and risk.
3. **Trading platforms:** the OMS (order system) and EMS (execution system), FIX (a trading message language), matching engines, pre-trade risk and settlement.

You learn it through one company. You are the new principal FinTech architect at **ApexWealth & Trade**. It is a start-up (young company) that runs in the **US and India**.

- In year 1, it is a digital wallet.
- In year 2, it starts a robo-advisor (software that invests for you) and its own mutual funds (shared investment pots).
- In year 3, it opens a fast trading platform with its own crossing engine (it matches buyers with sellers inside the company).

Each stage breaks something expensive. Each break becomes a chapter.

Every chapter first explains the money in plain English, with real sums in **$** and **₹**. Only after that, it shows the tables, state machines (lists of allowed states and moves) and .NET 10 code.

When you finish, you will be able to:

- work out a balanced journal entry (one ledger record) in your head;
- find a wrong NAV before the fund administrator (an outside checker) does;
- explain to an interviewer every step from "Buy" to "Settled".

> **Watch out!** Nothing in this track is investment, tax or legal advice. The company, its customers, its securities (investments such as shares) and every amount are illustrative. Rules are quoted as of December 2026. Rules change, so check the current rules before you build on them. Every company, fund, ticker (short stock code) and identifier in this track is invented for teaching. Any match with a real one is by chance.

## Words you need

| Word | Simple meaning |
|---|---|
| Wallet | Money a customer keeps inside an app |
| Ledger | The full record of every money movement |
| Entry | One record in the ledger |
| Balance | How much money an account has now |
| Capture | Actually taking money that the card bank approved |
| Settlement | The money or shares really move |
| Reconciliation | Comparing your records with another company's records |
| Idempotency key | A unique ID that stops a repeat from doing the work twice |
| NAV | Net asset value: what a fund is worth |
| Portfolio | The set of investments one customer owns |
| Order | A request to buy or sell |
| T+1 | One business day after the trade |
| KYC | Know Your Customer: checking who the customer is |
| AML | Anti-money laundering: finding illegal money |

## Year 1: three slides, a wallet and a missing $14,000

The wallet goes live on a Thursday. Here are its first two months.

### Monday, week 1, 09:10: the founder's three slides

Rajesh is the CEO (chief executive) and founder. He does not make welcome presentations for new staff. He shows three slides.

**Pay.** The wallet goes live on Thursday. US customers add money by card or by ACH (a US bank transfer). Indian customers use UPI (India's instant payment system). They pay friends and shops and keep a balance.

**Grow.** In year 2, the wallet balance becomes the way into a robo-advisor. It invests customers' money in model portfolios (ready-made mixes of investments). Some of this goes into ApexWealth's own funds. The first is the **Apex Balanced Growth Fund**.

**Trade.** In year 3, customers and institutions (big organisations) buy and sell shares directly. Small and fractional (part of a share) orders cross inside ApexWealth's own engine. All other orders go to exchanges (stock markets) through brokers (firms that place trades).

"Same customer, same money, three businesses," Rajesh says. "If we build the base correctly in year 1, years 2 and 3 are just new features. If the base is wrong, we must rewrite everything."

You ask where the true record of a customer's balance is kept. Amit is the backend developer who built most of the wallet. He shows the database design. It has a table called `Account` with a column called `Balance`, of type `float` (an inexact number type). You write that down and say nothing yet.

### Monday, week 2, 08:10: "Why was I charged twice?"

Four days after the launch, the support queue fills with the same message. US customers see two charges for one card top-up. A $100.00 top-up appears twice on the card statement. The wallet shows $100.00.

It takes an hour to find the cause:

1. The payment gateway (the service that sends card requests) became slow on Friday evening.
2. A background job asked it to **capture** (take) the approved money.
3. The job got no answer in 10 seconds, so it asked again.
4. Both requests succeeded.

When it is fixed, **1,180 customers** have been charged twice. The extra captures total **$96,420**.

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

Nobody noticed until customers complained. Nothing compared the money the processor (card payment company) collected with the money in the wallets.

- The acquirer (the shop's card bank) sent a settlement file (a list of money paid) every morning. Nobody read it. So 4,300 paid top-ups worth $412,000 stayed as "Processing".
- In India, on Wednesday evening, 1,870 UPI collect requests (requests asking a user to pay) got no answer in time. They were worth ₹3,140,000. The app called them failures. Nobody knew if the money had left the customers' accounts.

Pankaj runs operations. He starts a spreadsheet with three tabs: "charged twice", "settled but never credited" and "status unknown". That spreadsheet is [Chapter 1](#fin-payments).

### Month 2, close day 3: Seema's number

Seema is the CFO (head of finance). She adds up every US wallet balance: $38,614,212.36. She also checks the safeguarding account (a separate bank account for customer money): $38,600,212.36. The two should match to the cent. They differ by **$14,000.00**.

"There is no single bad transaction," she says. "It is tiny parts of a cent, everywhere."

There were three causes:

- Fees were cut off at the cent instead of rounded ($4,100).
- Cashback (money given back to the customer) was rounded at every step instead of once ($6,600).
- USD-to-INR transfers were calculated in `double` (an inexact number type) and rounded on each half ($3,300).

Each operation was wrong by one cent or less. After 8,110,000 operations, the error was $14,000.

Amit feels very bad. You stop him before he says sorry a second time. "The type system allowed it. The code review did not catch it. There was no ledger to show it. You were only the last person to touch it. You are not the cause."

In the same week, a customer has a **$500.00** balance. The customer sends two **$400.00** transfers, from a phone and a tablet, 6 milliseconds apart. Both requests read $500.00. Both pass the "enough money?" check. Both save $100.00.

The customer has spent $800.00. Nobody can say what the balance was an hour ago, because anyone can overwrite the `Balance` column. That is [Chapter 2](#fin-ledger).

### Friday, month 2: what you write on the whiteboard

You bring these people into one room: Rajesh, Seema, Amit and Pankaj. Also Vikram, who will later run trading technology, and Rekha, the head of compliance. You draw the wallet as it is today. Under it, you write five rules.

> 1. **Money is an integer with a currency.** Store amounts in minor units (cents, paise) or `decimal` (an exact number type), never `float` or `double`. Round once, at a known step, with a named rule.
> 2. **Nothing is edited. Everything is appended** (added at the end). A balance is the total of the ledger entries. To correct a mistake, add a new entry that reverses the old one.
> 3. **Every message arrives twice.** Every request that moves money carries an idempotency key (a unique ID for that action). Every handler expects the repeat.
> 4. **Reconcile (compare) with someone else's records, every day.** The processor, bank, custodian (firm that holds investments) and broker each keep their own books. Yours are right only when they agree.
> 5. **Every number has a source and a time.** A price, an FX rate (exchange rate) or a NAV means nothing unless you know who said it, and when.

Rekha adds a sixth rule in the corner: **If you can't prove it, it didn't happen.** Prakash joins as Chief Risk Officer in month 4. He later adds the seventh: **When money or risk is unknown, fail closed** (stop and do not allow it).

Pankaj reads rule 4 twice. "Every day?"

"Every day," Seema says. "After one day, the gap is small. After two months, it was $14,000."

> **Aha!** Every year-1 problem was a *bookkeeping* (record keeping) failure, not a coding failure. The processor did exactly what it was asked, twice. The `double` sums did exactly what IEEE 754 (the computer number standard) says. The missing part was a way to record money so that every mistake can be seen. That way is double-entry bookkeeping. Traders in Venice used it five centuries before C#.

## The premise

A wallet, a fund and a trading platform sound like three companies. Here they're one, and the same customer can use all three.

### What ApexWealth & Trade is

| Stage | What customers get | US | India | Pillar |
|---|---|---|---|---|
| **Year 1 · Pay** | A wallet: top up, hold, pay, withdraw | Cards and ACH, via a processor and a partner bank | UPI, via a partner bank on NPCI's rails | FinTech core |
| **Year 2 · Grow** | A robo-advisor investing in model portfolios, partly through ApexWealth's own funds | Stocks, bonds and funds | SIPs (monthly investment plans) into mutual fund schemes | Asset management |
| **Year 3 · Trade** | Direct trading for retail and institutional clients, including fractional shares | Routed through brokers to venues such as Nasdaq and NYSE | Routed through brokers to venues such as NSE | Trading platforms |

The year-3 platform has one unusual feature: an **internal crossing engine**. One customer buys 0.4 of a share. Another sells 0.4 of the same share. They trade with each other inside ApexWealth, and pay no exchange fees. All other orders are sent outside.

"Who wants 0.4 of a share?" Pankaj asks.

"For example, a customer who doesn't want to pay for a whole share," Vikram says. "They buy a part of it. Our engine looks for somebody who sells the same part."

ApexWealth's scale, all illustrative:

| Measure | Year 1 | Year 2 | Year 3 |
|---|---|---|---|
| Customers with a wallet | 400,000 | 850,000 | 1.2 million |
| Money held for customers | $60 million and ₹420 crore | $210 million and ₹1,150 crore | $480 million and ₹2,300 crore |
| Ledger entries per day | 1.5 million | 4 million | 11 million |
| Assets in managed portfolios | — | $900 million | $2.1 billion |
| Orders per day | — | Rebalancing only | 2.5 million |

Indian amounts use the Indian numbering system: **1 lakh = 1,00,000** and **1 crore = 1,00,00,000**. So ₹420 crore is ₹4,20,00,00,000. That is $50 million at the illustrative year-1 rate of ₹84.00 to the dollar.

### Why one story across three pillars

Most finance training teaches these three areas separately. But the money is not separate. Take one customer in Pune:

- In year 1, she adds ₹10,000 by UPI.
- In year 2, she puts ₹5,000 a month into a SIP (monthly investment plan).
- In year 3, she buys a quarter of a share through the crossing engine.

The same money touches a payment rail, a ledger, a fund, a portfolio, an order book (list of waiting orders) and a settlement system. If any of them keeps its own copy of the balance, the others stop matching.

So the **ledger** from [Chapter 2](#fin-ledger) is the backbone (central part) of the platform. Payments, fund purchases and trades are all recorded in it. Each pillar adds new words. The bookkeeping under them is the same.

### What this track is not

- **Not financial advice.** You will calculate Sharpe ratios (return compared with risk) and rebalance portfolios. You will not be told what to buy.
- **Not a rule book for regulations.** Rules appear only because they force design decisions: T+1, the Market Access Rule, PCI DSS, SEBI's NAV cut-offs (daily time limits).
- **Not quant (heavy maths) finance.** Nisha's models appear as formulas with worked numbers, so you can build the systems that run them.
- **Not a security or database course.** Sometimes a sibling (related) track already teaches a topic. Then this track explains it in two lines and links to it. The [cross-link map](#fin-story/h-the-cross-link-map) lists every one.

## Meet the cast

Each person has one fixed role on every page of this track, so you always know who is speaking and why. An MLRO is the officer who reports money laundering.

| Who | Role | Where they shine |
|---|---|---|
| **Rajesh** | CEO and founder | The three slides; the board updates after each crisis |
| **Seema** | CFO and financial controller | Finds the **$14,000** discrepancy ([Ch 2](#fin-ledger)); signs off every reconciliation |
| **Amit** | Backend developer | The `double` rounding bug ([Ch 2](#fin-ledger)); later the loudest advocate of minor units and append-only entries |
| **Prakash** | Chief Risk Officer | The risk register; the follow-up questions in every interview bank |
| **Rekha** | Head of compliance and MLRO | The partner bank audit ([Ch 3](#fin-compliance)); KYC, AML, sanctions and regulators |
| **Pankaj** | Operations and reconciliation lead | The unread settlement file ([Ch 1](#fin-payments)); breaks and settlement fails ([Ch 9](#fin-risk-settlement)) |
| **Anita** | Head of asset management and portfolio manager | The fund launch and the NAV crisis ([Ch 5](#fin-portfolio-nav)) |
| **Nisha** | Quant and risk analyst | VaR, Sharpe and the rebalancing models ([Ch 6](#fin-rebalancing-risk)) |
| **Vikram** | Head of trading technology | The OMS, FIX gateways and crossing engine ([Ch 7](#fin-trading-anatomy), [Ch 8](#fin-matching-engine)) |
| **You** | Principal FinTech architect | Every chapter |

People outside ApexWealth are named by role only:

- **the partner bank's auditor** (checker), in year 1, month 6;
- **the card processor**;
- **the custodian** that holds the fund's securities;
- **the fund administrator** who checks Anita's NAV;
- **the executing brokers** that receive orders over FIX;
- **a retail (ordinary) customer** who places a market order (buy now at any price) in LUMORA at exactly the wrong moment;
- **an institutional client** whose fills (completed trades) arrive in the wrong order.

> **Watch out!** Amit appears in year 1 because he wrote the code. He is not the bad person in the story. A review after an incident should find a missing safety check. If it only finds a person to blame, the same incident happens again with a different name.

## The crisis map

Every chapter starts with a money problem. Money is lost or copied, a wrong number is published, or a regulator (government checker) asks a question nobody can answer. Read the third column first, and look for a problem that you know from your own work.

| Ch | Stage | The crisis | What it forces you to learn |
|---|---|---|---|
| [1](#fin-payments) | Year 1, week 2 | Approved card payments are captured twice. Paid card money never reaches wallets, because nobody compares the settlement file. Many chargebacks (disputed payments reversed) arrive. UPI collect requests time out, and the status is unknown. | Authorisation, capture, clearing and settlement. Cards, ACH and UPI. Payment calls that are safe to repeat. Reconciliation. Chargebacks |
| [2](#fin-ledger) | Year 1, month 2 | Seema's **$14,000** gap, from parts of a cent. Two **$400.00** transfers spend one **$500.00** balance twice. `Account.Balance` is a column that anyone can change, and nobody can check it. | Double-entry, normal balances, append-only journals, holds, `decimal` and minor units, concurrency (many requests at once) |
| [3](#fin-compliance) | Year 1, month 6 | The partner bank's audit (check). 3% of accounts have no completed KYC. AML alerts wait for weeks. Card numbers are in logs. Admins can edit an audit table. A sanctions (banned persons) list update was never loaded. | KYC and KYB (checking businesses), AML monitoring, sanctions screening, PCI DSS v4.0.1 and tokenisation (replacing card numbers), WORM (cannot be changed) audit trails |
| [4](#fin-security-master) | Year 2, month 2 | A **10-for-1 split** in **NorthPeak Industries (NPKIND)** is missed. It damages **50,000** portfolios, and returns jump by 900%. A ticker change breaks history, because the ticker is the primary key. Clean and dirty bond prices are mixed up. | Asset classes, identifiers (ISIN, CUSIP, FIGI, LEI, MIC), the security master, corporate actions (company events), accrued interest (interest built up so far) |
| [5](#fin-portfolio-nav) | Year 2, month 5 | The NAV of the **Apex Balanced Growth Fund** is late and wrong. The FX rate was taken at the wrong time, one accrual was missed, and a cut-off was ignored. Customers see "+12%" (MWR). The factsheet says "+7%" (TWR). Tax lots are wrong after part of a holding is sold. | Positions and tax lots, P&L (profit and loss), the NAV pipeline, valuation points and cut-offs, TWR vs MWR, GIPS |
| [6](#fin-rebalancing-risk) | Year 2, month 9 | The rebalancer sells in every portfolio at 09:30 and moves the price. Tax-loss harvesting causes wash sales (a tax rule problem). A limit on how much to hold in one stock is broken. VaR (possible loss estimate) was never tested against real results. | Model portfolios, drift, netting and scheduling, tax-loss harvesting, pre-trade compliance, VaR, Sharpe, beta, drawdown |
| [7](#fin-trading-anatomy) | Year 3, month 1 | A FIX resend with PossDup (maybe a repeat) creates duplicate orders. Market data is 4.1 seconds old, but the prices still show. People confuse the OMS and EMS. Partial fills are lost. | OMS, EMS and smart order routing (choosing where to send), market data, FIX sessions and messages, the order lifecycle |
| [8](#fin-matching-engine) | Year 3, month 3 | The multi-threaded crossing engine breaks price-time priority when threads wait for locks. Fills come out of order, and a client complains. p99 latency (99 of 100 are faster) is 40 ms. Stop orders start on old prices. | Order types, time-in-force, the limit order book, single-threaded matching with repeatable results, latency (delay) budgets |
| [9](#fin-risk-settlement) | Year 3, month 6 | **Lumora Health (LUMORA)** jumps up 18% in 50 ms on company results while a market order is on its way. A fat-finger (typing mistake) order asks for 1,000,000 shares instead of 1,000. An LULD (price band) halt happens during an order. T+1 fails because of late allocations and affirmations (trade confirmations). | Pre-trade risk and the Market Access Rule, buying-power collars (price safety limits), LULD and circuit breakers, clearing, T+1, settlement fails |
| [I–III](#fin-interview-tier1) | Any time | The interviews for ApexWealth's next senior staff | 56 questions in three tiers, with Prakash's follow-ups |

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

Prakash keeps a risk register (a list of risks) from the day he joins. In year 1, month 4, he places every known issue on a chart. One side shows how often it may happen. The other shows how much money it costs. Everything in the top-right is fixed before the next stage starts. For example, the balance column that anyone can change is there: it causes trouble often, and the trouble is expensive.

```mermaid
quadrantChart
  title Prakash's first risk register, illustrative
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

> **Interview tip:** Someone may ask, "What is the biggest risk in this design?" Answer with Prakash's two measures: how often, and how much money. For example: "Double capture happens every time the processor is slow. It costs the refund plus a chargeback fee." This is better than only saying "idempotency is important".

## Following one dollar and one rupee

The easiest way to understand a money system is to follow the money. Here you watch it move, step by step.

**Think of it like this:** you're tracking a parcel. At each stop you ask where it is, who holds it and what was written down.

> [!IMPORTANT]
> Money can be copied, lost or delayed each time it moves from one system to another. The chapters study those moves.

Here is one US customer over three years. Every step is recorded in the same ledger. A receivable is money someone owes to you. A payable is money you owe to someone.

| Step | What happens | Ledger effect |
|---|---|---|
| 1 | Adds $1,000.00 by card. The processor pays a day or two later, minus fees | Wallet +$1,000.00. The processor owes this money, which later becomes cash at the bank |
| 2 | Sends $400.00 to a friend inside ApexWealth | One wallet −$400.00, the other +$400.00, in one balanced entry |
| 3 | Invests $500.00 in the Apex Balanced Growth Fund on day 120, at a NAV of $10.7000 | Wallet −$500.00. The customer gets 46.7289 fund units. $500.00 ÷ $10.7000 = 46.728971…, rounded down to 4 decimal places |
| 4 | NPKIND splits 10-for-1 inside the fund: 6,000 shares at $482.00 become 60,000 at $48.20 | No money moves. Quantity and price change together. Value stays $2,892,000.00 |
| 5 | Buys 2.5 LUMORA at market, and the offer (selling price) is $50.00. 0.5 matches inside the company, 2 go to a broker, all at $50.00 | A 5% collar turns it into a limit of $52.50. At order time, $136.25 is held: 2.5 × $52.50 + a $5.00 fee buffer (spare amount). At execution, $125.00 becomes a payable and $11.25 is freed. The payable is paid to the clearing broker at T+1 |

The Indian path uses different rails. A customer adds ₹10,000 by UPI, which settles in seconds. Her ₹5,000 SIP reaches the fund scheme before the 3:00 p.m. cut-off.

So she gets that day's NAV of, say, ₹42.1873, and 118.518 units. In year 3, she buys 3 shares of a made-up NSE stock (NSE is an Indian stock exchange) at ₹1,240.50. It settles T+1.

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

At each arrow, money can be copied, lost or delayed. The chapters take you through those arrows. The same money also moves through states. A customer's dollar is never just "in the wallet":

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

> **Aha!** "Available", "held", "invested" and "pending settlement" are not four columns on one account. They are four ledger accounts. Moving money between them is a normal journal entry. This one idea from [Chapter 2](#fin-ledger) lets the same ledger serve the wallet, the funds and the trading platform.

## The platform before and after

Here is ApexWealth before each stage's problem and after the fix. Every warning sign in a "before" picture becomes a chapter. Microsoft does not publish an official reference design for a trading platform, and this track does not claim one. These designs are ApexWealth's own, built from general Azure parts.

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
| Captures are retried without an idempotency key. The "unknown" payment status is ignored | Idempotency keys from start to end. Every outside call has a list of states, including "unknown". A status job finds the real result | [Ch 1](#fin-payments) |
| Nobody reads the settlement file | Every day, compare the ledger, processor file, bank statement and NPCI reports. Every break (difference) has an owner | [Ch 1](#fin-payments) |
| `Balance` is a `float` that gets overwritten | Balanced, append-only entries in Azure SQL Database ledger tables. Balances are calculated from them. Holds cover pending money. Debits are checked before they happen | [Ch 2](#fin-ledger) |
| No proof that data was not changed | Database digests (short fingerprints of the data) stored in Azure confidential ledger or immutable (cannot change) Blob Storage | [Ch 2](#fin-ledger) |
| KYC, AML and sanctions added late. Card numbers in logs | Compliance services that manage cases. Card data is tokenised and never enters ApexWealth's systems | [Ch 3](#fin-compliance) |

### Pillar 2: Asset management

In year 2, month 2, the asset management system was only some scripts around a spreadsheet of tickers. This is the design by year 2, month 12:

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
| The ticker is the instrument's primary key | A permanent internal ID. Tickers, ISINs and FIGIs are extra fields with start and end dates | [Ch 4](#fin-security-master) |
| No process for corporate actions | Each corporate action is an event. It changes quantity, price and cost basis (what you paid) together. A second person checks it (four eyes) | [Ch 4](#fin-security-master) |
| Bonds priced like shares | Clean price plus accrued interest gives the dirty price. The dirty price is used to value the bond | [Ch 4](#fin-security-master) |
| NAV uses whatever is in the cache (quick copy) | One valuation point (fixed moment) for prices and FX. Daily accruals (costs and income added each day). Cut-offs are enforced. The administrator checks before publishing | [Ch 5](#fin-portfolio-nav) |
| Positions without tax lots. Only one return figure | One lot per purchase. TWR for the fund and MWR for the customer, both labelled | [Ch 5](#fin-portfolio-nav) |
| All rebalancing orders sent when the market opens. VaR never tested | Orders are netted (buys and sells cancel out) and spread through the day. Wash-sale and concentration checks happen before trading. Risk models are tested on past data | [Ch 6](#fin-rebalancing-risk) |

"Two returns for one fund?" Rajesh asks. "Customers will think that one of them is wrong."

"Both are right," Anita says. "TWR says how the fund did. MWR says how this customer did, and that depends on the day they added money."

### Pillar 3: Trading platforms

At the year-3 launch, the OMS and order routing were one service. The crossing engine used one lock for each order book. This is the design by year 3, month 9:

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
| A resent FIX message is treated as a new order | Sequence numbers (message counters) are checked. PossDup messages are matched with known ClOrdIDs (order IDs), and never treated as new | [Ch 7](#fin-trading-anatomy) |
| No check for old market data. OMS and EMS mixed together | Every price has an age, and old prices are hidden. The OMS owns the order. The EMS decides how to execute it. Fills arrive as ExecType F (Trade) | [Ch 7](#fin-trading-anatomy) |
| Many threads match orders using locks. Stop orders react to any trade price | One thread per book, fed by a numbered log. So price-time priority is always kept, and the book can be rebuilt by replaying the log | [Ch 8](#fin-matching-engine) |
| Market orders have no price limit. No limits on size or total value | Before any order leaves, check buying power with a price collar, size and value limits and halt status. SEC Rule 15c3-5 requires this of broker-dealers with market access | [Ch 9](#fin-risk-settlement) |
| Allocations (splitting a trade between accounts) and affirmations done by hand | Both are done on the trade date, so T+1 does not fail because of late paperwork | [Ch 9](#fin-risk-settlement) |

"We have the price," Rajesh says. "Why do we hide it?"

"Because it's 4.1 seconds old," Vikram says. "It looks like a price, but it's only a memory of one."

### The data model that ties the pillars together

All three pillars share one backbone: accounts and balanced journal entries. Instruments (things you can trade), positions and orders connect to it. For example, a card top-up, a fund purchase and a share trade all end as lines in the same journal.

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

Amit looks for one word in the picture. "Where's the balance?"

"There is no such column," you say. "You add up the lines."

So a balance is a query over `ENTRY_LINE`. It is cached for speed, but the cache is never the true record. Also, `INSTRUMENT` has no ticker. Tickers are in `INSTRUMENT_IDENTIFIER` with a start date, next to ISINs and FIGIs.

By year 3, ApexWealth earns money from all three pillars. This tells Prakash where an outage (system down) costs the most:

```mermaid
pie title ApexWealth revenue mix in year 3, illustrative
  "Fund management fees" : 41
  "Trading commissions and spreads" : 27
  "Wallet card and FX margins" : 22
  "Interest on customer cash" : 10
```

## The 5-step loop

Every chapter follows the same five steps, in the same order. Once you know them, you can find your way on any page.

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
| **3** | Boundaries, compliance and anti-patterns (bad designs) | What must never happen? Which design fits? What does the regulator require? |
| **4** | Data model and state machine | How do I store it so it stays correct? Tables, ledger entries, an `erDiagram` and a `stateDiagram-v2`. |
| **5** | C# and Azure implementation | How do I build it? .NET 10 with `decimal` and minor units, records that cannot change, state machines with repeatable results, and idempotency. On Azure SQL Database ledger tables or PostgreSQL, Service Bus or Event Hubs, Azure Managed Redis, Azure confidential ledger or immutable Blob Storage, and Key Vault. |

"I only want the code," Amit says. "Can I start at step 5?"

"You can," you say. "Go back to step 1 when you find a line and don't know why it's there."

Each chapter ends with a production checklist, war stories, an interview corner, key takeaways and sources. The callout boxes mean the same thing across the track:

- **🔗 Deep dive** links to a sibling track.
- **Aha!** marks the moment an idea becomes clear.
- **Watch out!** marks an expensive trap.
- **Interview tip**, **Try this yourself** and **Mini-challenge** are for practice.
- **War story** is a short incident, invented or public.

The ApexWealth incidents are illustrative. The rails, standards, regulations and Azure services are real as of December 2026.

## The cross-link map

This track explains the money. For the engineering, it links to what other tracks already teach. When a chapter uses isolation levels, the outbox or managed identity, it gives a short summary and a link like this:

> 🔗 **Deep dive:** Why can two $400.00 transfers at the same time both pass a balance check? This is a question of isolation and locking. The Databases track explains it in [Concurrency, locking and deadlocks](#db-concurrency).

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

These links go to the Databases track and to System Design.

| Topic | Where it's taught | What this track adds |
|---|---|---|
| **Isolation, locking, optimistic concurrency** | [Databases · Concurrency, locking and deadlocks](#db-concurrency); [System Design Ch 7 · Optimistic concurrency with ETags](#sd-consistency/h-optimistic-concurrency-with-etags-no-lost-updates) | The $500.00 double spend. Why a checked debit is better than a lock around a balance you overwrite ([Ch 2](#fin-ledger)) |
| **Conditional decrement** (subtract only if enough) | [System Design Ch 7 · A strongly consistent conditional decrement in Azure SQL](#sd-consistency/h-drop-stock-a-strongly-consistent-conditional-decrement-in-azure-sql) | The same pattern used for available balance and holds ([Ch 2](#fin-ledger)) |
| **Schema changes with no downtime** | [Databases · Schema migrations](#db-schema-migrations) | How to change append-only, audited ledger tables without stopping new records ([Ch 2](#fin-ledger)) |
| **PostgreSQL partitioning** (splitting a big table) | [Databases · PostgreSQL at scale](#db-postgres-scale) | Prices, FX and ticks (price changes) split by day, with "as of a date" queries ([Ch 5](#fin-portfolio-nav), [Ch 7](#fin-trading-anatomy)) |
| **Cosmos DB partitioning** | [Databases · Cosmos DB partitioning](#db-cosmos-partitioning) | Profiles and settings go in Cosmos DB. Why the ledger stays in a relational (table) database ([Ch 2](#fin-ledger)) |

### Messaging and events

| Topic | Where it's taught | What this track adds |
|---|---|---|
| **Transactional outbox** (save data and message together) | [Messaging Ch 3 · The insight: make it one write](#messaging-outbox/h-the-insight-make-it-one-write); [Design the outbox table](#messaging-outbox/h-1-design-the-outbox-table) | A journal entry and its event are saved together, so no record goes unannounced ([Ch 2](#fin-ledger)) |
| **Delivery and idempotency** | [Messaging Ch 2 · Idempotency: making repeats harmless](#messaging-delivery/h-idempotency-making-repeats-harmless); [The rules for idempotency keys](#messaging-delivery/h-the-rules-for-idempotency-keys); [Services Ch 5 · How an idempotency key works](#services-resilience/h-how-an-idempotency-key-works); [Services Q29 · Idempotency keys for a payments API](#services-interview-senior/h-q29-design-idempotency-keys-for-a-payments-api-that-must-handle-concurrent-duplicates) | Keys for captures, payouts and transfers that include amount, currency and account. ClOrdID and ExecID are FIX's own keys ([Ch 1](#fin-payments), [Ch 7](#fin-trading-anatomy)) |
| **Kafka and Event Hubs** | [Messaging Ch 5 · Topics, partitions and offsets](#messaging-kafka/h-topics-partitions-and-offsets-the-logbook-has-many-volumes); [Replay: moving the bookmark](#messaging-kafka/h-replay-moving-the-bookmark) | Fills are split by instrument. Replaying the order log rebuilds a book ([Ch 7](#fin-trading-anatomy), [Ch 8](#fin-matching-engine)) |
| **Service Bus sessions** | [Messaging Ch 4 · Sessions: a personal banker per customer](#messaging-service-bus/h-sessions-a-personal-banker-per-customer); [Duplicate detection](#messaging-service-bus/h-duplicate-detection-a-bouncer-with-a-short-memory) | One session per wallet account, so its records are processed in order ([Ch 2](#fin-ledger)) |
| **Sagas and compensation** (multi-step work with undo steps) | [Services Ch 5 · The Saga pattern](#services-resilience/h-the-saga-pattern); [Messaging Ch 8 · Sagas](#messaging-failures/h-sagas-when-one-business-action-spans-many-services); [The compensation that failed](#messaging-failures/h-the-compensation-that-failed); [Design Patterns Ch 3 · Compensating transaction](#dp-saga/h-pattern-compensating-transaction) | A refund is a new payment. A reversal is a new journal entry, never a delete ([Ch 1](#fin-payments), [Ch 2](#fin-ledger)) |

### Distributed systems

| Topic | Where it's taught | What this track adds |
|---|---|---|
| **Consistency models** | [System Design Ch 7 · The consistency spectrum](#sd-consistency/h-the-consistency-spectrum); [How to choose: the rule](#sd-consistency/h-how-to-choose-the-rule) | Balances and order books need linearisable writes (everyone sees the latest value at once). Statements and reports can be eventual (correct a little later) ([Ch 2](#fin-ledger), [Ch 8](#fin-matching-engine)) |
| **Clocks, IDs, single writers** | [System Design Ch 9 · Clocks you can't trust](#sd-coordination/h-part-e-clocks-you-can-t-trust); [A Snowflake ID generator in C#](#sd-coordination/h-a-snowflake-id-generator-in-c); [A single writer per key](#sd-coordination/h-a-single-writer-per-key-with-service-bus-sessions) | Time priority comes from the engine's sequence number, not the clock. One writer per account and one thread per book ([Ch 8](#fin-matching-engine)) |
| **Hot spots and herds** (too many requests in one place) | [System Design Case 2 · The thundering herd at 18:00:00](#sd-case-flash-sale/h-deep-dive-6-the-thundering-herd-at-18-00-00); [Reconciliation after the drop](#sd-case-flash-sale/h-deep-dive-9-reconciliation-after-the-drop) | The 09:30 rebalance and the market opening are like a flash sale with no queue ([Ch 6](#fin-rebalancing-risk), [Ch 8](#fin-matching-engine)) |

### Security and compliance

| Topic | Where it's taught | What this track adds |
|---|---|---|
| **OAuth and managed identity** | [Security Ch 2 · OAuth 2.0 and OIDC flows](#sec-oauth-flows); [Security Ch 4 · Managed identities and Key Vault](#sec-managed-identity) | Which identities may write to the ledger, release a hold or approve a payout ([Ch 2](#fin-ledger), [Ch 3](#fin-compliance)) |
| **PCI DSS scope** (which systems the audit covers) | [Security Q55 · Reduce PCI scope](#sec-interview-tier3/h-q55-the-pci-dss-assessment-is-in-five-months-vaultpay-s-whole-azure-estate-is-currently-considered-in-scope-how-do-you-reduce-pci-scope); [EA Ch 7 · PCI scope reduction](#ea-governance/h-pci-scope-reduction-don-t-protect-card-numbers-you-never-touch) | Card numbers in logs. Tokenisation and RBI (India's central bank) card-on-file rules for India ([Ch 3](#fin-compliance)) |
| **Threat modelling** (listing possible attacks) | [Security Ch 6 · Threat modelling with STRIDE](#sec-threat-modeling); [The complete threat model for instant payouts](#sec-threat-modeling/h-the-complete-threat-model-vaultpay-instant-payouts) | Threats about money: double spend, repeated captures, changed FX rates, staff editing the ledger ([Ch 3](#fin-compliance)) |
| **OWASP for APIs** (common API security risks) | [Security Ch 7 · BOLA and IDOR](#sec-owasp-web-api/h-1-bola-and-idor-is-this-object-yours); [Rate limiting and business flows](#sec-owasp-web-api/h-11-rate-limiting-resource-consumption-and-business-flows) | "Is this account yours?" on every wallet, portfolio and order endpoint ([Ch 3](#fin-compliance)) |
| **Compliance evidence** | [EA Ch 7 · Compliance frameworks in plain English](#ea-governance/h-compliance-frameworks-in-plain-english); [Continuous compliance and evidence](#ea-governance/h-continuous-compliance-and-evidence) | KYC records, AML case files and WORM audit trails as proof you can test ([Ch 3](#fin-compliance)) |

### Patterns, Azure and governance

| Topic | Where it's taught | What this track adds |
|---|---|---|
| **Event sourcing and CQRS** | [Design Patterns Ch 4 · Event Sourcing](#dp-cqrs-event-sourcing/h-pattern-event-sourcing); [CQRS](#dp-cqrs-event-sourcing/h-pattern-cqrs) | Event sourcing means storing every change. Accountants invented this first with ledgers. The crossing engine works the same way ([Ch 2](#fin-ledger), [Ch 8](#fin-matching-engine)) |
| **Anti-corruption layer** (a translator between systems) | [Design Patterns Ch 6 · Anti-corruption layer](#dp-strangler-acl/h-pattern-anti-corruption-layer) | Translating each broker's version of FIX and each vendor's reference data ([Ch 4](#fin-security-master), [Ch 7](#fin-trading-anatomy)) |
| **Timeouts and circuit breakers** | [Design Patterns Ch 9 · Timeout](#dp-resilience/h-pattern-timeout); [Circuit breaker](#dp-resilience/h-pattern-circuit-breaker) | A payment timeout means "unknown", not "failed". A market circuit breaker (a trading pause) is a completely different thing ([Ch 1](#fin-payments), [Ch 9](#fin-risk-settlement)) |
| **Private endpoints and BCDR** (disaster recovery) | [Azure Infrastructure Ch 4 · Private endpoints](#az-private-endpoints-dns); [Ch 7 · RPO and RTO](#az-bcdr/h-rpo-and-rto-two-numbers-that-design-everything) | No public endpoint on ledger, KYC or order databases. Why a ledger's RPO (data you can lose) must be zero ([Ch 2](#fin-ledger), [Ch 3](#fin-compliance)) |
| **Data governance** (rules for owning data) | [EA Ch 8 · Master and reference data](#ea-data-ai/h-master-and-reference-data-the-customer-with-six-definitions); [Classification and lineage](#ea-data-ai/h-classification-and-lineage-labels-and-the-family-tree) | The security master is the best example of reference data. Lineage (the path of data) from vendor price to published NAV ([Ch 4](#fin-security-master), [Ch 5](#fin-portfolio-nav)) |

The [Observability and SRE track](#sre-story) covers delay monitoring, alerts on reconciliation breaks and on-call work. Each chapter's production checklist also names the signals to watch.

## Master table of contents

Nine chapters, three interview banks and one cheat sheet. Chapters 1 to 3 belong to year 1, chapters 4 to 6 to year 2, and chapters 7 to 9 to year 3.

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

You don't have to read in number order. Pick the row that matches your job. For example, if you build a wallet, take the first row, and leave the matching engine for later.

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
| **A payments engineer** | This page → [1](#fin-payments) → [2](#fin-ledger) → [3](#fin-compliance) → [cheat sheet](#fin-cheatsheet) → [9](#fin-risk-settlement) | First the rails. Then the ledger that records them. Then the controls a partner bank checks. Chapter 9 shows that settling shares is the same problem with different deadlines. |
| **An asset management engineer** | This page → [2](#fin-ledger) → [4](#fin-security-master) → [5](#fin-portfolio-nav) → [6](#fin-rebalancing-risk) → [cheat sheet](#fin-cheatsheet) → [7](#fin-trading-anatomy) | Portfolio accounting is double-entry with instruments. Get the ledger and security master right first. Then NAV and performance are easier. |
| **A trading engineer** | This page → [7](#fin-trading-anatomy) → [8](#fin-matching-engine) → [9](#fin-risk-settlement) → [4](#fin-security-master) → [2](#fin-ledger) → [Tier 3](#fin-interview-tier3) | You already know about speed. Learn the order lifecycle, matching and risk. Then learn the reference data and the books that every fill is recorded in. |
| **Preparing for an interview** | [Cheat sheet](#fin-cheatsheet) → [Tier 1](#fin-interview-tier1) → [Tier 2](#fin-interview-tier2) → [Tier 3](#fin-interview-tier3) | Interviewers test pairs that people mix up: authorisation vs capture, clearing vs settlement, TWR vs MWR, OMS vs EMS, OrdStatus vs ExecType. |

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
| 10 | Tier 3 bank | The LUMORA earnings gap end to end, as if Prakash were asking |

ApexWealth's research team scored how one customer felt during the three years:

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

More than sixty terms that you will meet in week 1. The [cheat sheet](#fin-cheatsheet) has the full list.

| Term | Plain meaning | Taught in |
|---|---|---|
| **Payment rail** | A network and its rules for moving money: cards, ACH, UPI, Fedwire, FedNow | [Ch 1](#fin-payments) |
| **Authorisation** | The customer's card bank approves and reserves the money. Nothing moves yet | [Ch 1](#fin-payments) |
| **Capture** | The merchant (seller) claims the approved money. Capture twice means charge twice | [Ch 1](#fin-payments) |
| **Clearing** | Agreeing the payment details and working out who owes whom | [Ch 1](#fin-payments), [Ch 9](#fin-risk-settlement) |
| **Settlement** | The final movement of money or securities | [Ch 1](#fin-payments), [Ch 9](#fin-risk-settlement) |
| **Issuer** | The cardholder's bank | [Ch 1](#fin-payments) |
| **Acquirer** | The merchant's bank for card acceptance | [Ch 1](#fin-payments) |
| **Interchange** | The fee the acquirer pays the issuer on each card payment | [Ch 1](#fin-payments) |
| **Chargeback** | The issuer reverses a card payment after a complaint | [Ch 1](#fin-payments) |
| **ACH** | The US network that moves money between banks in groups (batches) | [Ch 1](#fin-payments) |
| **UPI** | India's real-time payment system, run by NPCI | [Ch 1](#fin-payments) |
| **ISO 20022** | The XML message standard now used by SWIFT and Fedwire | [Ch 1](#fin-payments) |
| **Reconciliation** | Comparing your records with someone else's and explaining every difference | [Ch 1](#fin-payments) |
| **Break** | A difference found in reconciliation that nobody has explained yet | [Ch 1](#fin-payments) |
| **Double-entry** | Every transaction recorded as equal debits and credits | [Ch 2](#fin-ledger) |
| **Debit and credit** | The two sides of an entry; which one increases an account depends on its type | [Ch 2](#fin-ledger) |
| **Normal balance** | The side that makes an account grow. Debits for assets and expenses. Credits for liabilities (money you owe), equity (owners' share) and revenue | [Ch 2](#fin-ledger) |
| **Journal entry** | One balanced transaction of two or more lines | [Ch 2](#fin-ledger) |
| **General ledger** | Every account and every entry posted to it | [Ch 2](#fin-ledger) |
| **Append-only ledger** | Entries are never changed or deleted. New entries reverse mistakes | [Ch 2](#fin-ledger) |
| **Hold** | Money set aside for a pending payment or order so it can't be spent twice | [Ch 2](#fin-ledger) |
| **Minor units** | A currency's smallest unit: cents, paise | [Ch 2](#fin-ledger) |
| **Banker's rounding** | Round half to even: 2.345 → 2.34, 2.355 → 2.36 | [Ch 2](#fin-ledger) |
| **Idempotency key** | A unique key for each planned action, so a retry has no second effect | [Ch 1](#fin-payments), [Ch 2](#fin-ledger) |
| **KYC** | Know Your Customer: verifying who a customer is | [Ch 3](#fin-compliance) |
| **AML** | Anti-money laundering: detecting and reporting suspicious money | [Ch 3](#fin-compliance) |
| **Sanctions screening** | Checking people and payments against government lists | [Ch 3](#fin-compliance) |
| **MLRO** | Money Laundering Reporting Officer; Rekha at ApexWealth | [Ch 3](#fin-compliance) |
| **PCI DSS** | The card industry's security standard; v4.0.1 is the only active version | [Ch 3](#fin-compliance) |
| **Tokenisation** | Replacing a card number with a token. The token is useless outside one merchant or channel | [Ch 3](#fin-compliance) |
| **WORM** | Write once, read many: storage that cannot be changed for a fixed period | [Ch 3](#fin-compliance) |
| **Security master** | The authoritative record of every instrument the firm can hold or trade | [Ch 4](#fin-security-master) |
| **ISIN** | A 12-character security identifier, ISO 6166 | [Ch 4](#fin-security-master) |
| **FIGI** | A 12-character open instrument identifier, looked up through OpenFIGI | [Ch 4](#fin-security-master) |
| **Corporate action** | An event by the company that issued a security, which changes it: split, dividend (profit payment), merger, name change | [Ch 4](#fin-security-master) |
| **Stock split** | Each share becomes several. The price falls to match. Total value does not change | [Ch 4](#fin-security-master) |
| **Clean and dirty price** | A bond's price without and with accrued interest | [Ch 4](#fin-security-master) |
| **Position** | How much of an instrument an account holds now | [Ch 5](#fin-portfolio-nav) |
| **Tax lot** | One purchase, with its own date, quantity and cost | [Ch 5](#fin-portfolio-nav) |
| **Realised and unrealised P&L** | Realised means fixed by a sale. Unrealised means a gain or loss only on paper | [Ch 5](#fin-portfolio-nav) |
| **NAV** | Net asset value: assets (what you own) minus liabilities (what you owe). NAV per unit is this divided by the number of units | [Ch 5](#fin-portfolio-nav) |
| **Valuation point** | The moment a fund's prices and FX rates are taken | [Ch 5](#fin-portfolio-nav) |
| **Cut-off** | The deadline to get today's NAV rather than the next | [Ch 5](#fin-portfolio-nav) |
| **TWR** | Time-weighted return: the fund manager's results, without the effect of money going in or out | [Ch 5](#fin-portfolio-nav) |
| **MWR** | Money-weighted return: the customer's own return. It depends on when they added money | [Ch 5](#fin-portfolio-nav) |
| **Model portfolio** | A target mix, such as 60/40, that many portfolios follow | [Ch 6](#fin-rebalancing-risk) |
| **Drift** | How far a portfolio has moved away from its target mix | [Ch 6](#fin-rebalancing-risk) |
| **Rebalancing** | Trading back towards target weights | [Ch 6](#fin-rebalancing-risk) |
| **Tax-loss harvesting** | Selling at a loss to reduce tax on gains, while staying invested | [Ch 6](#fin-rebalancing-risk) |
| **Wash sale** | A US rule. You cannot claim the loss if you buy a nearly identical security within 30 days before or after | [Ch 6](#fin-rebalancing-risk) |
| **VaR** | A loss amount that should be passed only on a stated share of days | [Ch 6](#fin-rebalancing-risk) |
| **Sharpe ratio** | Extra return above the risk-free rate, for each unit of volatility (price movement) | [Ch 6](#fin-rebalancing-risk) |
| **OMS** | Order management system: owns the order and its state | [Ch 7](#fin-trading-anatomy) |
| **EMS** | Execution management system: decides how and where to fill an order | [Ch 7](#fin-trading-anatomy) |
| **FIX** | The Financial Information eXchange protocol for electronic trading | [Ch 7](#fin-trading-anatomy) |
| **ExecutionReport** | FIX MsgType 8: what happened to an order, including fills | [Ch 7](#fin-trading-anatomy) |
| **PossDup** | A FIX flag meaning "you may have seen this message already" | [Ch 7](#fin-trading-anatomy) |
| **Limit order book** | Waiting buy and sell orders for one instrument, sorted by price, then time | [Ch 8](#fin-matching-engine) |
| **Price-time priority** | Best price first; at the same price, earliest first | [Ch 8](#fin-matching-engine) |
| **Matching engine** | The program that pairs buy and sell orders by the book's rules | [Ch 8](#fin-matching-engine) |
| **Time-in-force** | How long an order stays active: Day, GTC, IOC, FOK, GTD | [Ch 8](#fin-matching-engine) |
| **Pre-trade risk check** | Size, price, buying-power and limit checks before an order reaches the market | [Ch 9](#fin-risk-settlement) |
| **Buying-power collar** | Giving a market order a worst-case price, and holding enough money to cover it | [Ch 9](#fin-risk-settlement) |
| **LULD** | Limit Up-Limit Down: US price limits that pause a stock that moves too far, too fast | [Ch 9](#fin-risk-settlement) |
| **T+1** | Settlement one business day after the trade date. The US standard since 28 May 2024 | [Ch 9](#fin-risk-settlement) |
| **Affirmation** | The institutional client confirms the trade details so settlement can happen | [Ch 9](#fin-risk-settlement) |
| **Settlement fail** | A trade that does not settle on its planned date | [Ch 9](#fin-risk-settlement) |
| **CCP** | Central counterparty: it becomes the buyer for every seller and the seller for every buyer | [Ch 9](#fin-risk-settlement) |

## A promise before you begin

This track will not hide the finance behind the code. If you cannot explain a design to Seema in words, you do not understand it yet. It also will not pretend that ApexWealth gets everything right:

- Anita's first NAV pipeline publishes on time, but the number is wrong.
- Vikram's first crossing engine is fast, but unfair.
- Prakash accepts two risks in writing, with end dates, so the trading launch is not delayed by three months.

The goal is not to memorise FIX tags (field numbers). The goal is to look at any design that touches money and ask these questions for each arrow:

- What moves?
- Who records it?
- What happens if it happens twice?
- Whose books must agree?

For example, take the capture in week 2. $100.00 moved, and then it moved again. The wallet recorded it once, and nobody compared the books.

**Next:** [Chapter 1 · How money actually moves: payment rails, clearing and settlement](#fin-payments)

## Check your knowledge

**1. What are the three pillars of this track?**

<details><summary>Show answer</summary>

FinTech core, asset management and trading platforms. All three use the same customer money.

</details>

**2. Why is the ledger the backbone of the platform?**

<details><summary>Show answer</summary>

Payments, fund purchases and trades are all recorded in it. If each part kept its own copy of a balance, the copies would stop matching.

</details>

**3. A customer's money is "held" or "invested". Are these columns on one account?**

<details><summary>Show answer</summary>

No. They are separate ledger accounts. Moving money between them is a normal journal entry.

</details>

## Summary

- The track covers payments and ledgers, asset management and trading, through one company.
- Every chapter starts with a money problem and then explains the fix.
- One ledger records payments, fund purchases and trades.
- Money is stored exactly, entries are only added, and records are compared with other companies every day.
- Everything about the company is invented for teaching, and nothing here is advice.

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
