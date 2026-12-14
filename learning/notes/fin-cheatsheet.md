---
title: Finance glossary and cheat sheet
track: Finance Domain
date: 2026-12-02
summary: One page to keep open in design reviews and interviews, with a 160-term glossary by pillar, money and rounding rules, the payment lifecycle, double-entry tables, the KYC and AML flow, identifier formats, corporate action adjustments, NAV, TWR, MWR and risk formulas with worked numbers, order types, FIX tables, the order state machine, settlement timelines and rules of thumb.
---

## In short

This is the page ApexWealth's engineers keep pinned. It doesn't teach; the chapters do. It **looks things up**: a term, a rounding mode, the side of an entry, a FIX code, a settlement date. Every section links to the chapter that explains why.

Four things settle most arguments: the **money rules** (integers or `decimal`, never `double`; round once); the **double-entry table** (a customer's wallet is ApexWealth's *liability*); the **formulas with worked numbers** (NAV, TWR, MWR, VaR, Sharpe); and the **FIX and settlement tables**, verified against primary sources as of December 2026.

> **Watch out!** This page isn't investment, tax or legal advice. Amounts, securities and companies are illustrative. Tax rules such as wash sales and lot relief vary by country and change, so treat them as examples. Regulations move: check the current rules before you rely on a date or threshold. Every company, fund, ticker and identifier in this track is invented for teaching; any resemblance to a real one is coincidental.

## How to use this page

| You're asking | Go to |
|---|---|
| "What does this word mean?" | [Glossary](#fin-cheatsheet/h-glossary) |
| "How should I store and round money?" | [Money rules](#fin-cheatsheet/h-money-rules) |
| "Where's this payment, and has the money moved yet?" | [The payment lifecycle](#fin-cheatsheet/h-the-payment-lifecycle) |
| "Is this a debit or a credit?" | [Double-entry cheat table](#fin-cheatsheet/h-double-entry-cheat-table) |
| "What happens when a customer signs up?" | [The KYC and AML flow](#fin-cheatsheet/h-the-kyc-and-aml-flow) |
| "What's an ISIN made of?" | [Identifier formats](#fin-cheatsheet/h-identifier-formats) |
| "How do I apply a split or a dividend?" | [Corporate action adjustments](#fin-cheatsheet/h-corporate-action-adjustments) |
| "How is a NAV struck, and why do two returns differ?" | [NAV, TWR and MWR](#fin-cheatsheet/h-nav-twr-and-mwr) |
| "What does VaR or Sharpe mean in dollars?" | [Risk metric formulas](#fin-cheatsheet/h-risk-metric-formulas) |
| "Which order type and time-in-force?" | [Order types and time-in-force](#fin-cheatsheet/h-order-types-and-time-in-force) |
| "What's 35=8 with 150=F?" | [FIX MsgType, ExecType and OrdStatus](#fin-cheatsheet/h-fix-msgtype-exectype-and-ordstatus) |
| "Which order transitions are legal?" | [The order state machine](#fin-cheatsheet/h-the-order-state-machine) |
| "When does this trade settle?" | [Settlement timeline by market](#fin-cheatsheet/h-settlement-timeline-by-market) |
| "What stops a runaway market?" | [Market protections at a glance](#fin-cheatsheet/h-market-protections-at-a-glance) |
| "What's the one-line rule?" | [Rules of thumb](#fin-cheatsheet/h-rules-of-thumb) |

## Glossary

About 160 terms in eight groups, one plain-English line each. Each group names the chapter that teaches it.

```mermaid
mindmap
  root((Finance glossary))
    FinTech core
      Payments and rails
      Ledgers and accounting
      Compliance and fraud
    Asset management
      Instruments and reference data
      Portfolios NAV and performance
      Construction and risk
    Trading platforms
      Orders venues and FIX
      Risk clearing and settlement
```

### Payments and money movement

Taught in [Chapter 1](#fin-payments).

| Term | Meaning |
|---|---|
| **Payment rail** | A network plus a rulebook for moving money: cards, ACH, Fedwire, FedNow, UPI, SWIFT. |
| **Card network** | The scheme that connects issuers and acquirers, sets rules and fees, and runs clearing. |
| **Issuer** | The cardholder's bank. It approves authorisations and bills the cardholder. |
| **Acquirer** | The merchant's bank for card acceptance. It receives the money and pays the merchant. |
| **Payment processor** | The company that connects a merchant to acquirers and networks, often with its own API. |
| **Authorisation** | The issuer says "yes" and reserves the amount. No money has moved. |
| **Capture** | The merchant claims authorised money. Two captures mean two charges. |
| **Void** | Cancelling an authorisation before capture, so the reservation is released. |
| **Refund** | A new payment back to the customer after capture. It never "undoes" the original. |
| **Clearing** | Exchanging transaction details and calculating who owes whom. |
| **Settlement** | The final movement of funds between banks or accounts. |
| **Interchange** | The fee the acquirer pays the issuer per card transaction, set by the network. |
| **MDR** | Merchant discount rate: the total a merchant pays per card payment, including interchange. |
| **Chargeback** | The issuer reverses a payment after a cardholder dispute; the merchant can contest it. |
| **3-D Secure** | The card industry's online authentication protocol; EMV 3DS v2.3.1 is the latest published version. |
| **ACH** | The US batch network for bank transfers, used for top-ups, payroll and bill payments. |
| **ACH return** | An ACH payment sent back, for example for insufficient funds; windows are set by Nacha rules. |
| **Fedwire Funds** | The Federal Reserve's real-time gross settlement system for large US payments, on ISO 20022 since 14 July 2025. |
| **FedNow** | The Federal Reserve's instant payment service, launched 20 July 2023, with a $10 million network limit since 12 November 2025. |
| **RTGS** | Real-time gross settlement: each payment settles individually and with finality as it's processed. |
| **UPI** | India's Unified Payments Interface, run by NPCI, for real-time account-to-account payments. |
| **ISO 20022** | The XML financial messaging standard; SWIFT's MT/MX coexistence for cross-border payments ended on 22 November 2025. |
| **SWIFT** | The messaging network banks use for cross-border payment instructions. It sends messages, not money. |
| **Push and pull payments** | Push: the payer sends (UPI, wires). Pull: the payee collects (cards, ACH debits). Pull payments can be disputed. |

### Ledgers and accounting

Taught in [Chapter 2](#fin-ledger).

| Term | Meaning |
|---|---|
| **Double-entry** | Every transaction is recorded as equal debits and credits, so the books always balance. |
| **Debit and credit** | The two sides of every entry. Debits increase assets and expenses; credits increase liabilities, equity and revenue. |
| **Normal balance** | The side on which an account usually grows. |
| **Chart of accounts** | The list of every account the firm posts to, with its type and normal balance. |
| **General ledger** | Every account and every entry: the firm's books. |
| **Sub-ledger** | A detailed ledger, such as one account per customer wallet, that rolls up to one control account. |
| **Control account** | A general-ledger account whose balance must equal the total of its sub-ledger. |
| **Journal entry** | One balanced transaction of two or more lines. |
| **Trial balance** | A list of every account's balance. Total debits must equal total credits. |
| **Ledger and available balance** | Ledger balance counts everything posted; available balance subtracts holds. |
| **Hold** | Money reserved for a pending payment or order, so it can't be spent twice. |
| **Reversal** | A new entry that cancels an earlier one, line for line. The original stays. |
| **Suspense account** | A temporary account for money you can't yet attribute. It must be cleared, not left to grow. |
| **Accrual** | Recording income or expense when it's earned or incurred, not when cash moves. |
| **Effective and booking dates** | When the money economically moved, and when you recorded it. Ledgers need both. |
| **Minor units** | A currency's smallest unit: cents for USD, paise for INR. |
| **Banker's rounding** | Round half to even, so halves don't bias totals upwards. |
| **Idempotency key** | A unique key per intended operation; a retry with the same key has no second effect. |

### Compliance, fraud and security

Taught in [Chapter 3](#fin-compliance).

| Term | Meaning |
|---|---|
| **KYC** | Know Your Customer: verifying identity before and during the relationship. |
| **CDD and EDD** | Customer due diligence: knowing who the customer is and what activity to expect. Enhanced due diligence goes deeper for higher-risk customers. |
| **KYB** | Know Your Business: KYC for companies, including who owns and controls them. |
| **UBO** | Ultimate beneficial owner: the person who ultimately owns or controls a company. |
| **PEP** | Politically exposed person: someone in a prominent public role, who needs extra scrutiny. |
| **Sanctions screening** | Checking names and payments against government sanctions lists, usually with fuzzy matching. |
| **AML** | Anti-money laundering: detecting, investigating and reporting suspicious funds. |
| **Transaction monitoring** | Rules and models that flag unusual patterns, such as rapid in-and-out flows. |
| **Alert and case** | An alert is a flag; a case is the investigation that decides what it means. |
| **SAR and STR** | Suspicious activity report (US) and suspicious transaction report (India and elsewhere), filed with the financial intelligence unit. |
| **Structuring** | Splitting amounts to stay under reporting thresholds. It's a red flag in itself. |
| **PCI DSS** | The card industry's data security standard; v4.0.1 is the only active version. |
| **CDE** | Cardholder data environment: every system that stores, processes or transmits card data. |
| **Tokenisation** | Replacing sensitive data with a token that's useless elsewhere. |
| **Network token** | A token issued by the card network's token service in place of the PAN, restricted to one merchant or channel. |
| **CoFT** | Card-on-file tokenisation in India: since 30 September 2022, only issuers and networks may store card-on-file data. |
| **APP fraud** | Authorised push payment fraud: the victim is tricked into sending money themselves. |
| **WORM** | Write once, read many: storage that can't be changed or deleted during retention. |
| **Four-eyes principle** | A second person must approve a sensitive action, such as a manual ledger adjustment. |

### Instruments and reference data

Taught in [Chapter 4](#fin-security-master).

| Term | Meaning |
|---|---|
| **Asset class** | A family of instruments that behave alike: equities, bonds, cash, funds, derivatives. |
| **Bond** | A loan to an issuer that pays periodic interest (coupons) and repays the face value, or par, at maturity. |
| **Yield to maturity** | The single annual rate that makes a bond's future payments equal its price today. |
| **Accrued interest** | Interest earned since the last coupon, which the buyer pays the seller. |
| **Clean and dirty price** | A bond's quoted price without accrued interest, and the price actually paid with it. |
| **Day count convention** | The rule for counting days in an accrual period, such as 30/360 or Actual/365. |
| **Mutual fund** | A pooled fund priced once a day at its NAV. |
| **ETF** | An exchange-traded fund: a fund whose units trade on an exchange all day. |
| **Derivative** | A contract whose value depends on another asset, such as an option or a future. |
| **Security master** | The firm's single authoritative record of every instrument, its identifiers and terms. |
| **ISIN** | 12-character international securities identifier (ISO 6166). |
| **CUSIP** | 9-character identifier for US and Canadian securities. |
| **FIGI** | 12-character open instrument identifier, looked up through OpenFIGI. |
| **LEI** | 20-character legal entity identifier (ISO 17442) for companies and funds. |
| **MIC** | 4-character market identifier code (ISO 10383) for a venue or segment. |
| **CFI** | 6-letter classification code (ISO 10962) describing what kind of instrument it is. |
| **Ticker** | A short trading symbol. It isn't unique across venues and it changes, so it's never a key. |
| **Corporate action** | An issuer event that changes a security: split, dividend, merger, rename. |
| **Ex-date** | The first day a buyer no longer gets the dividend or entitlement. |
| **Record date** | The date the issuer checks its register to see who's entitled. |
| **Pay date** | The date cash or new shares are actually delivered. |
| **Stock split** | Each share becomes several; quantity rises and price falls in proportion. |
| **Bonus issue** | India's term for free extra shares in a fixed ratio, economically like a split. |
| **Rights issue** | Existing holders may buy new shares at a discount, in proportion to what they hold. |
| **Bitemporal data** | Data that records both when a fact was true and when you learned it. |

### Portfolios, NAV and performance

Taught in [Chapter 5](#fin-portfolio-nav).

| Term | Meaning |
|---|---|
| **Position** | How much of an instrument an account holds right now. |
| **Tax lot** | One purchase, with its own date, quantity and cost. |
| **Cost basis** | What you paid for a holding, used to calculate the gain when you sell. |
| **Realised P&L** | Profit or loss locked in by a sale. |
| **Unrealised P&L** | Profit or loss on paper, at today's price. |
| **NAV** | Net asset value: a fund's assets minus its liabilities. |
| **NAV per unit** | NAV divided by units outstanding: the fund's daily price. |
| **Valuation point** | The moment at which prices and FX rates are taken for the NAV. |
| **Cut-off** | The deadline for an order to receive today's NAV. |
| **Forward pricing** | Orders get the next NAV calculated after they arrive, never a past one. |
| **Subscription and redemption** | Buying units from a fund, and selling them back to it. |
| **SIP** | Systematic investment plan: a fixed amount invested at regular intervals, common in India. |
| **Expense ratio** | The fund's annual running costs as a percentage of assets, accrued daily into the NAV. |
| **Custodian** | The bank that holds a fund's securities and cash. |
| **Fund administrator** | The firm that independently calculates or checks the NAV. |
| **TWR** | Time-weighted return: the manager's performance, with cash-flow timing removed. |
| **MWR** | Money-weighted return: the investor's return, an internal rate of return on their cash flows. |
| **GIPS** | Global Investment Performance Standards from the CFA Institute; TWR is the default. |
| **FIFO** | First in, first out: the oldest lot is sold first. The US default when lots aren't identified. |
| **Specific identification** | Choosing which lots to sell, if they're adequately identified to the broker. |

### Construction and risk

Taught in [Chapter 6](#fin-rebalancing-risk).

| Term | Meaning |
|---|---|
| **Model portfolio** | A target mix, such as 60% equities and 40% bonds, followed by many accounts. |
| **Drift** | How far actual weights have moved from target as prices change. |
| **Drift band** | The tolerance, such as ±5 percentage points, before rebalancing is triggered. |
| **Rebalancing** | Trading back towards target weights. |
| **Netting** | Offsetting buys and sells across accounts so fewer shares go to market. |
| **Market impact** | The price move your own order causes. |
| **VWAP and TWAP** | Execution that tracks the volume-weighted or time-weighted average price over a period. |
| **Tax-loss harvesting** | Selling at a loss to offset gains while staying invested in something similar. |
| **Wash sale** | US rule: a loss is disallowed if substantially identical securities are bought within 30 days before or after. |
| **Concentration limit** | A cap on how much of a portfolio one issuer or sector may be. |
| **Pre-trade compliance** | Checking an order against limits and restrictions before it's sent. |
| **VaR** | Value at risk: a loss that should be exceeded only on a stated share of days. |
| **Backtesting** | Comparing a model's predictions with what actually happened. |
| **Sharpe ratio** | Excess return over the risk-free rate, divided by volatility. |
| **Beta** | How much a portfolio moves when the market moves 1%. |
| **Maximum drawdown** | The largest fall from a peak to a later trough. |

### Orders, venues and FIX

Taught in [Chapter 7](#fin-trading-anatomy) and [Chapter 8](#fin-matching-engine).

| Term | Meaning |
|---|---|
| **OMS** | Order management system: owns the order, its state, allocations and compliance. |
| **EMS** | Execution management system: decides how, when and where to work an order. |
| **Smart order router** | Software that splits and sends orders to the venues most likely to fill them well. |
| **Crossing engine** | An internal matcher that pairs a firm's own customers' orders before routing out. |
| **Bid, ask and spread** | The best price to sell to, the best price to buy from, and the gap between them. |
| **NBBO** | National best bid and offer: the best US quote across all exchanges. |
| **SIP** | Securities information processor: the US consolidated feed that publishes the NBBO and trades. |
| **Tick size** | The minimum price increment, such as $0.01. |
| **Round lot and odd lot** | A standard trading unit, and anything smaller. |
| **Fractional share** | Part of one share, held on the broker's books rather than traded on an exchange as a fraction. |
| **FIX** | Financial Information eXchange: the standard protocol for orders and executions. |
| **FIX session** | A logged-on connection with sequence numbers in each direction and gap recovery. |
| **MsgSeqNum** | The per-session sequence number that detects gaps and duplicates. |
| **PossDup** | A flag on a resent message meaning "you may already have this". |
| **ClOrdID** | The client's unique ID for an order request (tag 11), the idempotency key of trading. |
| **OrderID and ExecID** | The broker's ID for the order (tag 37) and for each execution event (tag 17). |
| **Drop copy** | A copy of every execution sent to a second system for risk and reconciliation. |
| **Limit order book** | Resting buy and sell orders for one instrument, sorted by price then time. |
| **Price-time priority** | Best price first; at the same price, earliest first. |
| **Maker and taker** | The resting order that provides liquidity, and the incoming order that removes it. |
| **Slippage** | The difference between the expected price and the price you got. |

### Risk, clearing and settlement

Taught in [Chapter 9](#fin-risk-settlement).

| Term | Meaning |
|---|---|
| **Pre-trade risk check** | Size, price, buying-power and limit checks on every order before it reaches the market. |
| **Fat-finger check** | A sanity limit on quantity, notional or price that blocks obvious keying errors. |
| **Buying power** | How much a customer can spend on new positions now. |
| **Price collar** | A worst-case price assumed for a market order, used to size the hold and cap execution. |
| **Margin** | Borrowing from the broker against holdings, with collateral requirements. |
| **LULD** | Limit Up-Limit Down: US price bands around a reference price that trigger a pause when breached. |
| **MWCB** | Market-wide circuit breakers: US halts at 7%, 13% and 20% falls in the S&P 500. |
| **Best execution** | The duty to seek the most favourable terms reasonably available for a customer's order. |
| **Trade date and settlement date** | T is the day the trade executes; the settlement date is when securities and cash change hands, T+1 for US equities. |
| **Allocation** | Splitting a block trade across the client accounts it was for. |
| **Confirmation and affirmation** | The broker sends trade details; the institutional client agrees them. |
| **CCP** | Central counterparty: becomes buyer to every seller and seller to every buyer. |
| **Netting** | Offsetting many trades into one net obligation per participant and security. |
| **NSCC and DTC** | The US equity clearing house and the central securities depository (CSD), both part of DTCC. |
| **DvP** | Delivery versus payment: securities move only if cash moves, and vice versa. |
| **Settlement fail** | A trade that doesn't settle on its intended date. |
| **Buy-in** | Buying securities in the market to complete a failed delivery, at the failing party's cost. |
| **Cover 1 and Cover 2** | CCP resource standards: survive the default of the largest one, or largest two, participants. |
| **Clearing broker** | The firm that clears and settles trades on behalf of another broker. |

## Money rules

Taught in [Chapter 2](#fin-ledger). These are the rules that would have prevented Padmini's **$14,000**.

### Never float

`double` stores numbers in binary, and most decimal fractions have no exact binary form. `0.1 + 0.2` in `double` is `0.30000000000000004`. One posting off by a fraction of a cent doesn't matter. Millions do. Padmini's $14,000.00 came from 8,110,000 operations: 410,000 fees truncated by a cent ($4,100), 6,600,000 cashback amounts rounded at every step, about a tenth of a cent each ($6,600), and 1,100,000 USD-to-INR legs computed in `double`, about 0.3 cent each ($3,300).

| Type | Use it for | Why |
|---|---|---|
| **`long` minor units** | Stored amounts, ledger lines, balances, API payloads | Exact, fast, and sums can't drift. $12.34 is `1234`; ₹1,240.50 is `124050` paise. |
| **`decimal`** | Calculations with rates: fees, interest, FX, NAV, prices | Base-10, so 0.1 is exact. 16 bytes, 28–29 significant digits, no NaN or Infinity. |
| **`double`** | Risk models and statistics where tiny errors are acceptable | Fast maths for VaR and volatility, never for amounts that post to a ledger. |

```csharp
// Minimal money type: an amount in minor units plus an ISO 4217 currency.
public readonly record struct Money(long Minor, string Currency)
{
    public static Money FromDecimal(decimal amount, string currency, int exponent) =>
        new((long)decimal.Round(amount * Pow10(exponent), 0, MidpointRounding.ToEven), currency);

    public static Money operator +(Money a, Money b) =>
        a.Currency == b.Currency ? a with { Minor = a.Minor + b.Minor }
                                 : throw new InvalidOperationException("Currency mismatch");

    private static decimal Pow10(int e) => e switch { 0 => 1m, 2 => 100m, 3 => 1000m, 4 => 10000m, _ => throw new ArgumentOutOfRangeException(nameof(e)) };
}
```

### ISO 4217 minor units

The exponent says how many decimal places a currency has. Never assume two.

| Exponent | Currencies (examples) | $ or ₹ style example |
|---|---|---|
| 0 | JPY | ¥1,500 is stored as `1500` |
| 2 | USD, EUR, INR | $12.34 is `1234`; ₹10,000.00 is `1000000` paise |
| 3 | KWD, BHD, OMR, TND, JOD, IQD, LYD | KWD 1.250 is `1250` fils |
| 4 | CLF | CLF 1.0000 is `10000` |

The list changes. Bulgaria moved to the euro on 1 January 2026, so BGN is now historic. Load exponents from the current ISO 4217 list, not a hard-coded table.

### Rounding modes

| Mode (.NET `MidpointRounding`) | 2.345 | 2.355 | −2.345 | Typical use |
|---|---|---|---|---|
| **ToEven** (banker's rounding) | 2.34 | 2.36 | −2.34 | Default for interest and fee accruals; no upward bias over many roundings |
| **AwayFromZero** (half up) | 2.35 | 2.36 | −2.35 | What most people expect on a receipt; often required for customer-facing tax amounts |
| **ToZero** (truncate) | 2.34 | 2.35 | −2.34 | Fund units issued to a subscriber, so the fund never issues more than was paid for |
| **ToNegativeInfinity** (floor) | 2.34 | 2.35 | −2.35 | Conservative valuations of what you owe the customer |
| **ToPositiveInfinity** (ceiling) | 2.35 | 2.36 | −2.34 | Conservative fees and margin requirements |

`Math.Round(decimal)` defaults to `ToEven`. If a contract, regulator or scheme names a rule, use that rule and write it in code with its name.

```mermaid
flowchart LR
  inp["Inputs<br/>amounts in minor units,<br/>rates as decimal"]
  calc["Calculate in decimal<br/>no intermediate rounding"]
  rule{"Which rule<br/>applies?"}
  even["ToEven<br/>accruals and interest"]
  away["AwayFromZero<br/>receipts and tax lines"]
  trunc["ToZero<br/>fund units issued"]
  post["Round once<br/>to minor units"]
  split["Allocate remainders<br/>largest remainder first"]
  led["Post balanced<br/>ledger entry"]
  inp --> calc --> rule
  rule --> even --> post
  rule --> away --> post
  rule --> trunc --> post
  post --> split --> led
```

### Splitting money without losing a cent

Dividing ₹100.00 three ways gives ₹33.333… each. Round each share and you get ₹99.99; a paisa vanishes. Allocate in minor units instead:

1. 10,000 paise ÷ 3 = 3,333 each, remainder 1.
2. Give the remainder to the share with the largest fractional part (ties by a fixed order, such as account ID).
3. Result: ₹33.34, ₹33.33, ₹33.33. Total ₹100.00.

The same rule splits a $0.10 rebate three ways as 4, 3 and 3 cents. Always assert that the parts add up to the whole before posting.

### FX conversion and formatting

| Rule | Example |
|---|---|
| Store the rate with its source, direction and timestamp | `USD/INR 84.0000, vendor X, 15:30:00 IST` |
| Convert in `decimal`, round once in the target currency | $250.00 at the 83.16 customer rate: $250.00 × 83.16 = ₹20,790.00 |
| Show the customer rate and the mid rate separately; the difference is revenue | ApexWealth's year-1 customer rate is 83.16 when mid is 84.00: on $100.00 that's ₹8,316.00 instead of ₹8,400.00, an ₹84.00 margin |
| Format at the edge, never in storage | Store `2079000` paise; show ₹20,790.00 |
| Use the locale's grouping for display | India groups in lakhs and crores: ₹8,40,00,000 is ₹8.4 crore; US-style grouping shows the same amount as ₹84,000,000.00 |

## The payment lifecycle

Taught in [Chapter 1](#fin-payments).

### Stages by rail

| Stage | Cards (US) | ACH (US) | UPI (India) | What ApexWealth's ledger does |
|---|---|---|---|---|
| **Initiate** | Customer enters card or uses a network token | Customer authorises a debit from their bank | Customer approves in their UPI app with a PIN | Create a payment record in `Initiated`, with an idempotency key |
| **Authorise** | Issuer approves and reserves the amount | No real-time approval; the debit is just submitted | Payer's bank debits immediately | Nothing posted yet for cards; record the auth code |
| **Capture or submit** | Merchant captures the authorised amount | Batch file sent to the bank | Not a separate step | Post: Dr receivable from processor, Cr customer wallet |
| **Clear** | Network exchanges details and calculates net positions | ACH operator sorts and forwards batches | NPCI switches and records the transaction | Await the settlement file |
| **Settle** | Acquirer pays the merchant, net of fees, per its contract | Funds move between banks in settlement windows; same-day ACH exists | Interbank settlement through NPCI cycles; customer sees the credit in seconds | Post: Dr cash at bank, Dr fees, Cr receivable |
| **Disputes and returns** | Chargebacks, commonly up to 120 days but varying by reason and network | Returns, with windows set by Nacha rules | Complaints and reversals under NPCI rules | Post a new entry; never edit the original |
| **Reconcile** | Processor file vs ledger vs bank | Bank statement vs ledger | NPCI and bank reports vs ledger | Every break gets an owner and a due date |

Treat every chargeback, return and dispute window as "per current network or scheme rules": they change often.

### A card top-up, end to end

```mermaid
sequenceDiagram
  autonumber
  participant C as Customer
  participant A as ApexWealth wallet
  participant P as Processor and acquirer
  participant N as Card network
  participant I as Issuer
  C->>A: Top up 100.00 USD, idempotency key K1
  A->>P: Authorise 100.00 USD, key K1
  P->>N: Authorisation request
  N->>I: Is 100.00 available
  I-->>N: Approved, amount reserved
  N-->>P: Approved, auth code A7
  P-->>A: Approved, auth code A7
  A->>P: Capture A7, key K1-capture
  P-->>A: Captured
  Note over A: Post Dr processor receivable 100.00, Cr customer wallet 100.00
  N->>P: Clearing, net positions calculated
  P->>A: Settlement file, 100.00 gross, 2.70 fees, 97.30 net
  Note over A: Post Dr cash 97.30, Dr fees 2.70, Cr processor receivable 100.00
```

### Payment states

```mermaid
stateDiagram-v2
  [*] --> Initiated
  Initiated --> Authorised: issuer approves
  Initiated --> Declined: issuer declines
  Initiated --> Unknown: timeout, no answer
  Unknown --> Authorised: status check finds approval
  Unknown --> Declined: status check finds failure
  Authorised --> Captured: capture confirmed
  Authorised --> Voided: cancelled before capture
  Captured --> Settled: appears in settlement file
  Settled --> Refunded: new refund payment
  Settled --> Disputed: chargeback received
  Disputed --> Won: representment accepted
  Disputed --> Lost: chargeback stands
  Declined --> [*]
  Voided --> [*]
  Refunded --> [*]
  Won --> [*]
  Lost --> [*]
```

> **Watch out!** `Unknown` is a real state, not an error. A timeout means you don't know whether the money moved. Retrying a capture without the same idempotency key is how ApexWealth charged customers twice; marking it "failed" is how UPI top-ups went missing. Resolve `Unknown` with a status check, never with a guess.

### Where the fees go on a $100.00 card top-up

ApexWealth is the merchant for a card top-up, so it pays the fees. These amounts are illustrative; real rates depend on card type, region, network and contract.

```mermaid
pie title Fees on a 100.00 USD card top-up, illustrative, total 2.70 USD
  "Interchange to the issuer 1.90" : 1.90
  "Network scheme fees 0.14" : 0.14
  "Acquirer and gateway margin 0.66" : 0.66
```

Interchange is 1.80% + $0.10, network fees 0.14% and the acquirer and gateway margin 0.36% + $0.30, so ApexWealth nets **$97.30** from a $100.00 top-up.

In India, UPI person-to-merchant payments have mostly carried no merchant fee as a matter of policy. Check the current rules before modelling UPI costs.

### Rails at a glance

| Rail | Speed | Reversible? | Key fact as of December 2026 |
|---|---|---|---|
| **Cards** | Authorised in seconds; settled in days | Yes, by chargeback | PCI DSS v4.0.1 governs card data; chargeback windows per current network rules |
| **ACH** | Batches, same day or next day | Returns within Nacha windows | Pull payments can come back after you've credited the wallet |
| **Fedwire Funds** | Real-time gross settlement | No | ISO 20022 since 14 July 2025 |
| **FedNow** | Instant | No | $10 million network limit since 12 November 2025; banks may set lower limits |
| **UPI** | Seconds | No, except by dispute | P2P collect requests stopped from 1 October 2025 per press reports of an NPCI circular; check NPCI's current rules |
| **SWIFT cross-border** | Hours to days | Recall by request only | MT/MX coexistence for payment instructions ended 22 November 2025 |

## Double-entry cheat table

Taught in [Chapter 2](#fin-ledger).

### Normal balances

| Account type | Increases with | Normal balance | ApexWealth examples |
|---|---|---|---|
| **Asset** | Debit | Debit | Cash at partner banks, receivable from the card processor, receivable from the clearing broker |
| **Expense** | Debit | Debit | Card processing fees, chargeback losses, exchange fees |
| **Liability** | Credit | Credit | **Customer wallet balances**, customer holds, payable to the clearing broker, fund subscriptions payable |
| **Equity** | Credit | Credit | Share capital, retained earnings |
| **Revenue** | Credit | Credit | FX margin, fund management fees, trading commissions |

Memory aid: **DEA-LER**. Dividends, Expenses and Assets are debit-normal; Liabilities, Equity and Revenue are credit-normal.

> **Aha!** A customer's wallet is money ApexWealth *owes* the customer, so it's a liability. Topping up a wallet *credits* it. That feels backwards until you remember the books are ApexWealth's, not the customer's. Your bank statement shows your deposits as credits for exactly the same reason.

### Worked entries

Every entry balances per currency: total debits equal total credits in dollars, and separately in rupees.

| # | Event | Debit | Credit |
|---|---|---|---|
| 1 | Card top-up of $100.00 captured | Processor receivable $100.00 | Customer wallet $100.00 |
| 2 | Processor settles net of $2.70 fees | Cash at bank $97.30; Processing fees $2.70 | Processor receivable $100.00 |
| 3 | UPI top-up of ₹10,000.00 | Cash at partner bank (India) ₹10,000.00 | Customer wallet ₹10,000.00 |
| 4 | Customer A sends $400.00 to customer B | Wallet A $400.00 | Wallet B $400.00 |
| 5 | $125.00 held for a buy order | Wallet available $125.00 | Wallet held $125.00 |
| 6 | Order executes for $125.00 | Wallet held $125.00 | Payable to clearing broker $125.00 |
| 7 | T+1 settlement | Payable to clearing broker $125.00 | Cash at bank $125.00 |
| 8 | Customer converts $100.00 to rupees at 83.16 (mid 84.00) | Wallet USD $100.00; FX position INR ₹8,316.00 | FX position USD $100.00; Wallet INR ₹8,316.00 |
| 9 | $500.00 fund subscription accepted before cut-off | Wallet $500.00 | Fund subscriptions payable $500.00 |
| 10 | Chargeback of $100.00 lost, $15.00 dispute fee, wallet already spent | Chargeback losses $100.00; Dispute fees $15.00 | Cash at bank $115.00 |
| 11 | Entry 4 was a mistake and is reversed | Wallet B $400.00 | Wallet A $400.00 |

Entry 8 is two balanced pairs: one in USD and one in INR. The ₹84.00 margin ($1.00 at the mid rate) is realised when ApexWealth's treasury closes the FX position at the mid rate. Entry 11 doesn't delete entry 4; both stay, and their net effect is zero.

### The ledger tables

```mermaid
erDiagram
  LEDGER_ACCOUNT ||--o{ ENTRY_LINE : "receives"
  JOURNAL_ENTRY ||--|{ ENTRY_LINE : "has two or more"
  JOURNAL_ENTRY ||--o| JOURNAL_ENTRY : "reverses"
  LEDGER_ACCOUNT ||--o{ HOLD : "has"
  LEDGER_ACCOUNT {
    bigint account_id PK
    string account_type
    string normal_side
    string currency
  }
  JOURNAL_ENTRY {
    uuid entry_id PK
    string idempotency_key UK
    datetime effective_at
    datetime booked_at
    uuid reverses_entry_id FK
  }
  ENTRY_LINE {
    uuid entry_id FK
    bigint account_id FK
    bigint amount_minor
    string side
  }
  HOLD {
    uuid hold_id PK
    bigint account_id FK
    bigint amount_minor
    string status
    datetime expires_at
  }
```

### The double-spend rule

The $500.00 double spend happened because two $400.00 requests, 6 ms apart, each read the balance, checked it and wrote it back. Three fixes, from simplest to most scalable:

| Fix | How it works | Trade-off |
|---|---|---|
| **Guarded debit** | `UPDATE … SET available = available - 400 WHERE account_id = @a AND available >= 400`; zero rows means "insufficient funds" | One statement, atomic; the account row becomes a hot spot under heavy load |
| **Single writer per account** | All postings for an account go through one ordered queue, such as a Service Bus session per account | No lock contention; adds latency and a queue to operate |
| **Optimistic concurrency** | Read with a version; write only if the version hasn't changed; retry on conflict | Good when conflicts are rare; retries under contention |

> 🔗 **Deep dive:** Isolation levels, locking and why `SELECT` then `UPDATE` races are covered in the Databases track's [Concurrency, locking and deadlocks](#db-concurrency). The conditional-decrement pattern is in [System Design Ch 7 · A strongly consistent conditional decrement in Azure SQL](#sd-consistency/h-drop-stock-a-strongly-consistent-conditional-decrement-in-azure-sql).

## The KYC and AML flow

Taught in [Chapter 3](#fin-compliance).

```mermaid
flowchart TB
  apply["Customer applies"]
  idv["Identity verification<br/>documents, data checks, liveness"]
  screen["Sanctions and PEP screening<br/>fuzzy name matching"]
  score{"Customer risk score"}
  std["Standard due diligence"]
  edd["Enhanced due diligence<br/>source of funds, senior approval"]
  reject["Decline or exit"]
  open["Account opened<br/>limits set by risk tier"]
  mon["Transaction monitoring<br/>rules and models"]
  rescreen["Daily rescreening<br/>against updated lists"]
  alert["Alert"]
  case["Case investigation<br/>four-eyes decision"]
  report["SAR or STR filed<br/>with the FIU"]
  close["Closed with rationale"]
  apply --> idv --> screen --> score
  score -->|"low or medium"| std --> open
  score -->|"high"| edd --> open
  score -->|"prohibited"| reject
  open --> mon --> alert
  open --> rescreen --> alert
  alert --> case
  case -->|"suspicious"| report
  case -->|"explained"| close
```

| Control | US (illustrative outline) | India (illustrative outline) | What the partner bank's auditor asks |
|---|---|---|---|
| Identity at onboarding | A Customer Identification Program under the Bank Secrecy Act | KYC under the PMLA and RBI's KYC directions, including video-based KYC | Show me every account opened without completed KYC. ApexWealth had 12,000 of 400,000, or 3%. |
| Ongoing due diligence | Risk-rate customers; beneficial ownership for companies | Periodic KYC updates by risk category | When was this high-risk customer last reviewed? |
| Sanctions | Screen against US government lists at onboarding and on every update | Screen against UN and Indian government lists | Prove the latest list was loaded, and when. ApexWealth's loader had failed silently for 23 days. |
| Monitoring and reporting | File SARs with FinCEN | File STRs with FIU-IND | How long do alerts wait? ApexWealth had 6,400 open, waiting weeks. |
| Evidence | Records kept for the required period | Records kept for the required period | Can an admin edit the audit trail? At ApexWealth, they could. |

Thresholds, filing deadlines and retention periods differ by country and change. Check the current rules with your compliance team rather than hard-coding a number from a blog.

## Identifier formats

Taught in [Chapter 4](#fin-security-master).

| Identifier | Standard | Length | Structure | Who issues it |
|---|---|---|---|---|
| **ISIN** | ISO 6166 | 12 | 2-letter country code + 9-character national number + 1 check digit | National numbering agencies; ANNA is the registration authority |
| **CUSIP** | — | 9 | 6-character issuer + 2-character issue + 1 check digit | CUSIP Global Services |
| **CINS** | — | 9 | Like CUSIP, but the first character is a letter for the country or region | CUSIP Global Services |
| **FIGI** | OMG standard; ANSI X9.145-2021 | 12 | Alphanumeric, no embedded meaning | Bloomberg as registration authority; open lookup via OpenFIGI |
| **LEI** | ISO 17442 | 20 | 4-character LOU prefix + entity part + 2 numeric check digits | GLEIF and its LOUs |
| **CFI** | ISO 10962 | 6 letters | First letter is the category, such as E for equities; X means not applicable | SIX maintains the list |
| **MIC** | ISO 10383 | 4 | Operating MIC for the venue, segment MIC for a part of it, such as XNAS | ISO 10383 registration authority |
| **Ticker** | None | Varies | Venue-specific symbol | The listing venue; changes over time |

A US ISIN contains the CUSIP in positions 3 to 11. That's why one instrument has many identifiers, and why the security master keys on its own internal ID.

**Worked check digit.** Take NorthPeak Industries' fictional CUSIP base `98NPK110`, as in Chapter 4. The CUSIP check digit comes out as **9**, giving `98NPK1109`. For the ISIN, prefix `US`, convert letters to numbers (A = 10 … Z = 35, so U = 30, S = 28, N = 23, P = 25, K = 20), giving `3028982325201109`. Double every second digit from the right, add the digits of all the results and the undoubled digits (they sum to 53), and take (10 − 53 mod 10) mod 10 = **7**. The ISIN is `US98NPK11097`. Validate check digits on every inbound identifier; a typo should fail at the door.

## Corporate action adjustments

Taught in [Chapter 4](#fin-security-master). The rule for every action: **quantity, price and cost basis move together, on the right date, or not at all.**

| Action | Quantity factor | Price factor | Cost basis | Worked example |
|---|---|---|---|---|
| **Forward split, N-for-1** | × N | ÷ N | Total unchanged; per-share cost ÷ N | NPKIND 10-for-1: 12 shares at $482.00 ($5,784.00), cost $4,800.00 ($400.00 each) → 120 shares at $48.20 ($5,784.00), cost $4,800.00 ($40.00 each) |
| **Reverse split, 1-for-N** | ÷ N | × N | Total unchanged; fractions usually paid as cash in lieu | 1-for-10: 1,005 shares → 100 shares plus cash for 0.5 of a share |
| **Bonus issue (India), 1:1** | × 2 | ÷ 2 | Total unchanged, spread over more shares | 50 shares at ₹1,240.50 → 100 shares at ₹620.25 |
| **Stock dividend, 5%** | × 1.05 | ÷ 1.05 | Total unchanged, under typical rules | 200 shares → 210 shares |
| **Cash dividend** | Unchanged | Price usually falls by about the dividend on the ex-date | Unchanged | $0.50 per share on 1,000 shares → $500.00 receivable on ex-date, cash on pay date |
| **Rights issue, 1-for-4 at $40** | New shares only if taken up | Theoretical ex-rights price (TERP) | New shares at subscription price | Cum price $50: TERP = (4 × $50 + 1 × $40) ÷ 5 = $48.00 |
| **Spin-off** | New position in the spun-off company | Parent price falls | Original basis split between parent and new shares, per the issuer's or tax authority's allocation | Check the current tax guidance for the ratio |
| **Stock merger, 0.75 new per old** | × 0.75, into the new instrument | Set by the acquirer's price | Carried over to the new shares | 400 old shares → 300 new shares |
| **Cash merger** | Position closed | — | Realised gain or loss | 400 shares × $30.00 cash → $12,000.00 proceeds |
| **Ticker or name change** | Unchanged | Unchanged | Unchanged | No economic change. If your key is the ticker, your history just broke. |

For history and performance, apply the same factor to **past prices** too. Without it, NPKIND's chart shows a 90% crash on the split date. Adjust quantity and price on different days and you get both of Chapter 4's errors: 38,000 of the 50,000 ApexWealth portfolios holding NPKIND valued the custodian's new 120 shares at the old $482.00 price, $57,840.00 instead of $5,784.00 (+900%), and 12,000 kept their old fractional quantity at the new $48.20 price (−90%).

```mermaid
flowchart LR
  ann["Announcement<br/>from vendors and the issuer"]
  val["Validate<br/>two sources agree"]
  four["Four-eyes approval"]
  ex["Ex-date<br/>adjust prices and history"]
  rec["Record date<br/>entitlements fixed"]
  pos["Adjust positions,<br/>lots and cost basis"]
  pay["Pay date<br/>cash or shares delivered"]
  recon["Reconcile with<br/>the custodian"]
  ann --> val --> four --> ex --> rec --> pos --> pay --> recon
```

Key dates: the **ex-date** is the first day a buyer doesn't get the entitlement; the **record date** fixes who's entitled; the **pay date** delivers it. With T+1 settlement, the ex-date and record date for most US cash dividends fall on the same business day; check the exchange's current rules for each action type.

## NAV, TWR and MWR

Taught in [Chapter 5](#fin-portfolio-nav).

### NAV per unit

**NAV per unit = (market value of assets − liabilities, including accrued fees) ÷ units outstanding**, struck at the valuation point.

The Apex Balanced Growth Fund on day 120, as Chapter 5 strikes it:

| Line | Amount |
|---|---|
| US equities at market value | $15,792,500.00 |
| Indian equities, ₹1,218,000,000 at the 16:00 ET fix of 87.00 | $14,000,000.00 |
| Corporate notes at clean value | $7,880,000.00 |
| Accrued interest on the notes | $100,000.00 |
| Cash | $5,140,000.00 |
| Dividends receivable | $12,500.00 |
| **Total assets** | **$42,925,000.00** |
| Accrued management fee | $26,750.00 |
| Accrued custody and administration | $3,250.00 |
| Redemptions payable | $95,000.00 |
| **Total liabilities** | **$125,000.00** |
| **Net assets** | **$42,800,000.00** |
| Units outstanding | 4,000,000 |
| **NAV per unit** | **$10.7000** |

Three things that went wrong in Chapter 5, in numbers:

| Mistake | Effect |
|---|---|
| **A missed daily fee accrual.** 0.75% a year on $42,800,000 is $42,800,000 × 0.0075 ÷ 365 = $879.45 a day. The accrual job stopped silently on day 90, so on day 120 the $26,750.00 fee liability was missing. | Net assets overstated by $26,750.00, about $0.0067 per unit. Redeeming customers are overpaid at everyone else's expense. |
| **FX at the wrong moment.** ₹1,218,000,000 of Indian equities converted at Friday 09:00's 85.70 instead of the 16:00 ET fix of 87.00. | $14,212,368.73 instead of $14,000,000.00: assets overstated by $212,368.73, about $0.0531 per unit. |
| **Cut-off ignored.** The trade date was computed in UTC, so orders placed between 16:00 and 20:00 ET still got Thursday's NAV: $1,500,000 of subscriptions arrived after Lumora Health's 16:20 earnings. | A customer could trade on information the price doesn't yet reflect. Forward pricing exists to stop exactly that. |

Together, the first two put net assets at $43,039,118.73 and the published NAV at **$10.7598** instead of $10.7000: $239,118.73, or +0.56%, above the fund's 0.50% error threshold. The NAV is struck at 16:00 ET, published by 18:00 and shown to 4 decimal places.

Subscriptions use the NAV with units rounded down: $500.00 ÷ $10.7000 = 46.728971…, issued as **46.7289** units. In India, a ₹5,000 SIP at a NAV of ₹42.1873 buys 118.518 units, to three decimal places.

**Cut-off rules, as examples to check.** In India, SEBI's rules apply the NAV of the day on which money is *realised* in the scheme before the cut-off: 1:30 p.m. for liquid and overnight funds, 3:00 p.m. for other schemes and for redemptions. The SEBI (Mutual Funds) Regulations, 2026 replaced the 1996 Regulations from 1 April 2026, so check whether cut-offs changed. UCITS funds in the EU must publish prices at least twice a month. US funds price forward to the next NAV; check the current rules for the exact cut-off your fund documents set.

### Time-weighted return (TWR)

TWR measures the manager. Split the period at every external cash flow, compute each sub-period's return, and chain them:

**TWR = (1 + r₁) × (1 + r₂) × … × (1 + rₙ) − 1**

### Money-weighted return (MWR)

MWR measures the investor's experience. It's the internal rate of return (IRR) that makes the starting value plus every cash flow, grown at that rate, equal the ending value. A quick approximation is **Modified Dietz**:

**MWR ≈ (end value − start value − net flows) ÷ (start value + Σ weightᵢ × flowᵢ)**, where weightᵢ is the fraction of the period each flow was invested.

### One customer, two honest numbers

Chapter 5's top-up customer in the Apex Balanced Growth Fund:

| Day | Event | Units | NAV | Value |
|---|---|---|---|---|
| 0 | Invests $10,000.00 | 1,000 | $10.00 | $10,000.00 |
| 60 | Fund returned −5.00% since launch | 1,000 | $9.50 | $9,500.00 |
| 60 | Tops up $7,600.00 at the low | 1,800 | $9.50 | $17,100.00 |
| 120 | Fund returned +12.63% since day 60 | 1,800 | $10.70 | $19,260.00 |

- **TWR** = 0.95 × 1.126316 − 1 = **+7.00%**, the same as $10.70 ÷ $10.00 − 1. That's the factsheet.
- **Modified Dietz** = ($19,260 − $10,000 − $7,600) ÷ ($10,000 + 0.5 × $7,600) = $1,660 ÷ $13,800 = **+12.03%**.
- **IRR over the period**: solve 10,000 × (1 + r) + 7,600 × (1 + r)^0.5 = 19,260, giving r = **+12.12%**. That's the app.

Both numbers are right. The customer added money at the low, just before the good half of the period, so her own return beat the fund's. The fix in Chapter 5 is labelling, not maths: show "Fund return (time-weighted)" and "Your return (money-weighted)" side by side. Don't annualise the 120-day figure: 12.12% compounded over a year would read as 41.6%.

**GIPS 2020** requires firms to present time-weighted returns for composites and pooled funds. A firm may present money-weighted returns only if it controls the external cash flows and the fund is closed-end, fixed-life, fixed-commitment or holds significant illiquid investments. Annualise with (1 + R)^(365 ÷ days) − 1 only for periods of a year or more; check the standard for the presentation rules.

### Tax lots on a partial sell

Buy 10 shares at $100, then 10 at $120. Sell 15 at $130, for proceeds of $1,950.

| Method | Lots relieved | Cost | Gain |
|---|---|---|---|
| **FIFO** (US default if lots aren't identified) | 10 × $100 + 5 × $120 | $1,600 | **$350** |
| **Specific identification**, highest cost first | 10 × $120 + 5 × $100 | $1,700 | **$250** |
| **Average cost** (US only for fund and DRIP shares; UK section 104 pools work this way) | 15 × $110 | $1,650 | **$300** |

The remaining 5 shares keep their own lot's cost under FIFO ($120) and specific ID ($100), or $110 under average cost. Lot relief rules differ by country and by account type. These are examples, not tax advice.

## Risk metric formulas

Taught in [Chapter 6](#fin-rebalancing-risk). All numbers are illustrative.

| Metric | Formula | Worked example | What it tells you |
|---|---|---|---|
| **Parametric VaR** | Value × σ(daily) × z | $1,000,000 × 1.2% × 2.326 = **$27,912** at 99%, 1 day | On 99 days in 100, the loss should be smaller than this |
| **VaR at 95%** | Same, z = 1.645 | $1,000,000 × 1.2% × 1.645 = **$19,740** | A lower confidence level gives a smaller number, not a safer portfolio |
| **Scaling to 10 days** | VaR(1 day) × √10 | $27,912 × 3.162 = **$88,265** | Assumes independent days, which markets often break |
| **The same in rupees** | ₹8,80,00,000 × 1.2% × 2.326 | **₹24,56,256** at 99%, 1 day | Currency doesn't change the maths |
| **Historical VaR** | The loss at the chosen percentile of real past daily P&L | With 500 days at 99%, about the 5th-worst day | No normality assumption; only as good as the history |
| **Expected shortfall** | Average loss on days worse than VaR | Mean of the worst 5 days out of 500 | Tells you how bad the bad days are |
| **Sharpe ratio** | (Return − risk-free rate) ÷ σ | (9% − 4%) ÷ 12% = **0.42** | Reward per unit of total volatility |
| **Sortino ratio** | (Return − risk-free rate) ÷ downside σ | (9% − 4%) ÷ 8% = **0.63** | Ignores upside swings |
| **Beta** | ρ × σ(portfolio) ÷ σ(market) | 0.8 × 15% ÷ 18% = **0.67** | The portfolio moves about 0.67% when the market moves 1% |
| **Maximum drawdown** | (Trough − peak) ÷ peak | ($90 − $120) ÷ $120 = **−25%** | Recovering needs +33.3%, not +25% |
| **Tracking error** | σ(portfolio return − benchmark return) | 2.0% a year | How closely a portfolio follows its benchmark |
| **Information ratio** | Active return ÷ tracking error | 1.5% ÷ 2.0% = **0.75** | Reward per unit of active risk |

**Backtesting VaR.** At 99% over 250 trading days, expect about 2.5 days worse than VaR. The traditional Basel traffic-light approach treats 0–4 exceptions as green, 5–9 as amber and 10 or more as red; check the current rules that apply to you. Ambika's model in Chapter 6 had never been counted. When Damodar asked, her one-day 99% VaR of $988,550 had been exceeded on **11** days in 250: red.

**Drift and rebalancing.** A 60/40 model with a ±5 percentage point band. A $10,000 portfolio grows to $6,900 in equities and $3,800 in bonds, a total of $10,700. Equities are now 64.5%, inside the band, so nothing trades. If equities reach $7,100 and bonds $3,700 (total $10,800), equities are 65.7%, outside the band. Target equities are 60% × $10,800 = $6,480, so sell **$620** of equities and buy $620 of bonds.

```mermaid
quadrantChart
  title ApexWealth model portfolios, illustrative risk and return
  x-axis Low volatility --> High volatility
  y-axis Low expected return --> High expected return
  quadrant-1 Growth seekers
  quadrant-2 Efficient
  quadrant-3 Capital preservation
  quadrant-4 Poor reward for risk
  Conservative 20-80: [0.2, 0.25]
  Balanced 60-40: [0.45, 0.5]
  Growth 80-20: [0.65, 0.68]
  Aggressive 100-0: [0.85, 0.8]
  Concentrated single stock: [0.95, 0.55]
```

## Order types and time-in-force

Taught in [Chapter 8](#fin-matching-engine). FIX codes are from the FIX Latest Orchestra repository; where a row has no code, check the current FIX spec and your broker's rules of engagement.

| Order type | FIX OrdType (40) | What it does | The risk |
|---|---|---|---|
| **Market** | 1 | Execute now at the best available prices | No price protection: LUMORA's +18% gap fills at whatever is there |
| **Limit** | 2 | Execute at the limit price or better | May never fill |
| **Stop** | 3 | Becomes a market order when the trigger price trades | Triggers on a bad or stale print and then has no price protection |
| **Stop limit** | 4 | Becomes a limit order when triggered | Can trigger and still not fill |
| **Pegged** | P | Price follows a reference, such as the midpoint or the best bid | Behaviour depends on the venue's peg rules |
| **Trailing stop** | Via peg instructions | The stop price follows the market by a set offset | Implementation varies by broker and venue |
| **Iceberg or reserve** | Limit with a display quantity | Shows only part of the order in the book | Hidden part may lose time priority when refreshed |
| **Notional or fractional** | ApexWealth internal | "Buy $25 of LUMORA": converted to a quantity at execution | Exchanges trade whole shares; fractions live on the broker's books and in the crossing engine |

| Time-in-force | FIX TimeInForce (59) | Lives until | Typical use |
|---|---|---|---|
| **Day** | 0 | The end of the trading day | Default for retail orders |
| **Good till cancel (GTC)** | 1 | Cancelled, or a broker-set maximum age | Long-lived limit orders |
| **Immediate or cancel (IOC)** | 3 | Fills what it can immediately; cancels the rest | Routing to several venues; sweeping liquidity |
| **Fill or kill (FOK)** | 4 | Fills entirely and immediately, or not at all | All-or-nothing executions |
| **Good till date (GTD)** | 6 | A stated date or time | Orders tied to an event |
| **At the open or close** | Check the spec | The opening or closing auction | Index tracking; end-of-day NAV-aligned trades |

**Side (54):** 1 = Buy, 2 = Sell, 5 = SellShort.

## FIX MsgType, ExecType and OrdStatus

Taught in [Chapter 7](#fin-trading-anatomy). **FIX Latest** (FIX 5.0 SP2 plus extension packs) is the only evolving version, and no new numbered versions are planned. FIX 4.4 is still widely used in production. FIX Latest can run over FIXT.1.1 or the FIX.4.4 session profile. In .NET, QuickFIX/n is at v1.14.1 (NuGet `QuickFIXn.Core`).

### MsgType (35)

| Code | Message | Level |
|---|---|---|
| D | NewOrderSingle | Application |
| 8 | ExecutionReport | Application |
| F | OrderCancelRequest | Application |
| G | OrderCancelReplaceRequest | Application |
| 9 | OrderCancelReject | Application |
| j | BusinessMessageReject | Application |
| 3 | Reject | Session |
| A | Logon | Session |
| 0 | Heartbeat | Session |
| 1 | TestRequest | Session |
| 2 | ResendRequest | Session |
| 4 | SequenceReset | Session |
| 5 | Logout | Session |

### Key tags

| Tag | Name | Tag | Name |
|---|---|---|---|
| 11 | ClOrdID | 54 | Side |
| 37 | OrderID | 38 | OrderQty |
| 17 | ExecID | 44 | Price |
| 39 | OrdStatus | 40 | OrdType |
| 150 | ExecType | 59 | TimeInForce |
| 14 | CumQty | 151 | LeavesQty |
| 6 | AvgPx | | |

Other tags you'll meet daily, from the FIX 4.4 dictionary (check the current repository): 34 MsgSeqNum, 43 PossDupFlag, 97 PossResend, 41 OrigClOrdID, 31 LastPx, 32 LastQty, 55 Symbol, 48 SecurityID, 60 TransactTime.

### ExecType (150) and OrdStatus (39)

ExecType says **what just happened**. OrdStatus says **where the order now stands**. A partial fill is ExecType F (Trade) with OrdStatus 1 (PartiallyFilled).

| Code | ExecType (150) | OrdStatus (39) |
|---|---|---|
| 0 | New | New |
| 1 | — | PartiallyFilled |
| 2 | — | Filled |
| 3 | DoneForDay | DoneForDay |
| 4 | Canceled | Canceled |
| 5 | Replaced | Replaced (deprecated since FIX 4.3) |
| 6 | PendingCancel | PendingCancel |
| 7 | Stopped | Stopped |
| 8 | Rejected | Rejected |
| 9 | Suspended | Suspended |
| A | PendingNew | PendingNew |
| B | Calculated | Calculated |
| C | Expired | Expired |
| D | Restated | AcceptedForBidding |
| E | PendingReplace | PendingReplace |
| **F** | **Trade** (fills, since FIX 4.4) | — |
| G | TradeCorrect | — |
| H | TradeCancel | — |
| I | OrderStatus | — |
| J–N | TradeInAClearingHold, TradeHasBeenReleasedToClearing, TriggeredOrActivatedBySystem, Locked, Released | — |

> **Watch out!** ExecType has no 1 or 2. Code written against FIX 4.2 examples that looks for ExecType 1 or 2 to detect fills will silently miss every fill from a FIX 4.4 or FIX Latest counterparty. After a successful replace, ExecType is 5 and OrdStatus shows the order's current state, such as New or PartiallyFilled, not the deprecated 5.

### An order on the wire

```mermaid
sequenceDiagram
  autonumber
  participant O as ApexWealth OMS
  participant G as FIX gateway
  participant B as Broker
  O->>G: Buy 1,000 LUMORA limit 50.00, ClOrdID ORD-1
  G->>B: 35=D 11=ORD-1 54=1 38=1000 40=2 44=50.00 59=0
  B-->>G: 35=8 150=0 39=0 ClOrdID ORD-1, OrderID B-77
  B-->>G: 35=8 150=F 39=1 LastQty 400 CumQty 400 LeavesQty 600
  Note over G,B: Connection drops. On reconnect the broker resends with PossDup.
  B-->>G: 35=8 150=F 39=1 ExecID E-1 again, PossDupFlag Y
  G->>G: ExecID E-1 already seen, ignore
  B-->>G: 35=8 150=F 39=2 LastQty 600 CumQty 1000 LeavesQty 0
  G-->>O: Filled 1,000 at average 49.98
```

ExecID is the idempotency key for fills; ClOrdID is the idempotency key for order requests. Chapter 7's duplicate orders came from treating a PossDup NewOrderSingle as new: 46 resent orders became new orders, and 31 of them executed again.

## The order state machine

Taught in [Chapter 7](#fin-trading-anatomy) and [Chapter 8](#fin-matching-engine). One table of legal transitions, enforced in code, prevents lost partial fills and impossible states.

```mermaid
stateDiagram-v2
  [*] --> PendingNew: order received
  PendingNew --> New: venue acknowledges
  PendingNew --> Rejected: risk or venue rejects
  New --> PartiallyFilled: ExecType F, leaves above 0
  New --> Filled: ExecType F, leaves 0
  PartiallyFilled --> PartiallyFilled: ExecType F, leaves above 0
  PartiallyFilled --> Filled: ExecType F, leaves 0
  New --> PendingCancel: cancel requested
  PartiallyFilled --> PendingCancel: cancel requested
  PendingCancel --> Canceled: cancel confirmed
  PendingCancel --> PartiallyFilled: cancel rejected
  New --> PendingReplace: amend requested
  PendingReplace --> New: replace confirmed
  New --> Expired: time-in-force ends
  PartiallyFilled --> DoneForDay: day ends with leaves
  Rejected --> [*]
  Filled --> [*]
  Canceled --> [*]
  Expired --> [*]
```

| Invariant | Why |
|---|---|
| CumQty + LeavesQty = OrderQty while the order is live | A mismatch means a lost or duplicated fill |
| CumQty never decreases, except by an explicit TradeCancel or TradeCorrect | Fills are facts; corrections are new events |
| A fill can arrive while a cancel is pending | Race with the venue: the fill wins, and the cancel applies only to what's left |
| Terminal states never change | Filled, Canceled, Rejected and Expired are final |
| Every transition is driven by an event with a unique ID | Replays and resends become no-ops |

## Settlement timeline by market

Taught in [Chapter 9](#fin-risk-settlement).

| Market | Equities settle | Since or from | Notes |
|---|---|---|---|
| **US** | T+1 | 28 May 2024 | SEC Rule 15c6-1(a). Rule 15c6-2 requires same-day allocation, confirmation and affirmation |
| **Canada** | T+1 | 27 May 2024 | One day before the US because of Memorial Day |
| **Mexico** | T+1 | 27 May 2024 | |
| **India** | T+1 | All scrips from 27 January 2023, phased in from February 2022 | Dates from exchange and press sources |
| **India, optional** | T+0 | Beta from 28 March 2024; widened to the top 500 scrips from 31 January 2025 | Runs alongside T+1, not instead of it |
| **EU** | T+1 | 11 October 2027 | Regulation (EU) 2025/2075, amending CSDR |
| **UK** | T+1 | Target 11 October 2027 | Draft instrument published; the final instrument hadn't been laid as of December 2026 |

No major market had made T+0 mandatory for cash equities as of December 2026, as far as the sources checked show.

```mermaid
timeline
  title Moves to shorter settlement
  2022 : India begins phasing in T+1
  2023 : India completes T+1 for all scrips in January
  2024 : India optional T+0 beta in March : Canada and Mexico move to T+1 on 27 May : US moves to T+1 on 28 May
  2025 : India widens optional T+0 to the top 500 scrips : EU adopts Regulation 2025/2075
  2027 : EU and UK target T+1 on 11 October
```

### A US T+1 trade day

Times are illustrative and in US Eastern Time; check DTCC's current processing schedules.

```mermaid
gantt
  title US equity trade under T+1, illustrative times ET
  dateFormat YYYY-MM-DD HH:mm
  axisFormat %H:%M
  section Trade date T
  Orders execute during the session :t1, 2027-03-01 09:30, 390m
  Block trades allocated to accounts :t2, 2027-03-01 16:00, 120m
  Confirmation and affirmation by 9 pm :t3, after t2, 180m
  section Settlement date T+1
  Clearing and netting complete :s1, 2027-03-02 07:00, 180m
  DvP settlement at the depository :s2, after s1, 300m
  Fails identified and chased :s3, after s2, 120m
```

DTCC's data shows affirmation by 9 p.m. ET on trade date rising from 88.39% before T+1 (May 2024) to 94.80% (April 2026 snapshot). The remaining few percent is where ApexWealth's Chapter 9 fails came from.

## Market protections at a glance

Taught in [Chapter 9](#fin-risk-settlement). US rules unless stated.

| Protection | What it does | Key numbers, as of December 2026 |
|---|---|---|
| **Market Access Rule (15c3-5)** | Pre-trade credit, capital and erroneous-order controls for broker-dealers with market access | In force since 2011. Knight Capital's 2012 loss of more than $460 million led to the SEC's first case under it in 2013 |
| **LULD** | Price bands around a 5-minute reference price; a Limit State that doesn't clear in 15 seconds leads to a 5-minute pause | Tier 1: 5% above $3.00; Tier 2: 10%; 20% for $0.75–$3.00; bands double in the last 25 minutes for some securities |
| **Market-wide circuit breakers** | Halts on S&P 500 falls from the prior close | Level 1 at 7% and Level 2 at 13%: 15-minute halt if before 3:25 p.m. ET. Level 3 at 20%: halt for the rest of the day |
| **Best execution (FINRA 5310)** | Reasonable diligence to get the most favourable price under prevailing conditions | Five factors, from the market's character to the order's terms |
| **Pattern day trader rule** | Replaced by intraday margin standards in FINRA Rule 4210 | The $25,000 minimum is gone: effective 4 June 2026, with compliance by 20 October 2027 |
| **Tick sizes and access fees** | Half-penny ticks for some stocks and lower access-fee caps (Rules 612 and 610(c)) | Not yet in force: compliance due the first business day of November 2027 |
| **Order Protection Rule (611)** | Prevents trade-throughs of better protected quotes | Still in force; the SEC proposed rescinding it on 11 June 2026 |
| **23/5 trading** | Overnight US equity sessions | Live since Sunday 6 December 2026 (SIPs 9:00 p.m. ET Sunday to 8:00 p.m. ET Friday, one-hour nightly gap); each exchange needs its own approval, so check which venues trade overnight |
| **India** | Stock price bands and index-based market-wide circuit breakers | Set by SEBI and the exchanges; check the current rules |

## Rules of thumb

**Money and ledgers**

1. Money is an integer in minor units with a currency, or a `decimal` while calculating. Never `float` or `double`.
2. Round once, at a named point, with a named rule. Write the rule in code.
3. When you split an amount, allocate the remainder explicitly and assert the parts sum to the whole.
4. A customer's wallet is your liability. Top-ups credit it.
5. Every journal entry balances, per currency, or it doesn't post.
6. Never update or delete a posted entry. Reverse it with a new one.
7. A balance is derived from entries. A cached balance is a convenience, never the truth.
8. Available balance = ledger balance − holds. Spend checks use available.
9. Guard every debit atomically, or give each account a single writer.

**Payments and compliance**

10. A timeout is "unknown", not "failed". Resolve it with a status check.
11. Every money-moving request carries an idempotency key that covers amount, currency and account.
12. A refund is a new payment. A chargeback is a new entry.
13. Reconcile every rail, every day, against someone else's records. A break without an owner is a loss waiting to be found.
14. Never let a PAN reach a log, a queue or an analytics table. Tokenise at the edge.
15. KYC isn't a sign-up step. Rescreen when the lists change and when the customer does.
16. An alert that waits weeks is a finding. Measure alert age.
17. Audit trails go to WORM storage with a locked policy. Admins don't get delete.

**Asset management**

18. Instruments are keyed by an internal ID. Tickers, ISINs and FIGIs are dated attributes.
19. A corporate action adjusts quantity, price and cost basis together, and history too, or it isn't applied.
20. Bonds are valued at the dirty price: clean price plus accrued interest.
21. A NAV uses one valuation point for every price and FX rate. Mixed timestamps make a wrong NAV.
22. Accrue fees and income daily. A missed accrual shifts value between investors.
23. Enforce cut-offs on when money arrives or is realised, not when the button was pressed.
24. Label returns: time-weighted for the fund, money-weighted for the customer.
25. Never rebalance every portfolio at the open. Net first, then spread execution.
26. Check wash-sale windows and concentration limits before trading, not after.
27. A VaR that's never been backtested is a guess with a confidence level.

**Trading**

28. The OMS owns the order's state. The EMS owns how it's worked. Don't blur them.
29. ClOrdID and ExecID are idempotency keys. PossDup means "check before acting".
30. Fills are ExecType F. Code that looks for ExecType 1 or 2 is broken.
31. Every displayed price carries its age. Stale prices are hidden, not shown.
32. One thread per order book, fed by a sequenced log. Time priority is the sequence number, not a wall clock.
33. Market orders get a price collar and a buying-power hold at the collar.
34. Fat-finger limits on quantity, notional and price distance run before anything leaves.
35. Check halt and LULD state before routing, and handle a halt mid-order.
36. Allocate and affirm on trade date. Under T+1, tomorrow is too late.

## Sources

- SEC: Release 34-96930 (T+1, Rules 15c6-1 and 15c6-2), Release 34-63241 (Rule 15c3-5), Release 34-101070 and its postponement orders, proposal S7-2026-20 (Rule 611), and press release 2013-222 (sec.gov).
- LULD Plan (luldplan.com); NYSE circuit breaker FAQ (nyse.com); FINRA Rule 5310 and Regulatory Notice 26-10 (finra.org); DTCC T+1 data (dtcc.com).
- Regulation (EU) 2025/2075 and the UCITS Directive (eur-lex.europa.eu); HM Treasury, accelerated settlement (gov.uk).
- SEBI optional T+0 circular and mutual fund cut-off FAQs (sebi.gov.in); RBI tokenisation and authentication directions (rbi.org.in); NPCI (npci.org.in).
- Federal Reserve Financial Services, FedNow and Fedwire (frbservices.org); SWIFT ISO 20022 FAQs (swift.com); card network dispute guides (check the current versions).
- PCI SSC, PCI DSS v4.0.1; EMVCo specifications; SIX ISO 4217 List One; ANNA, CUSIP Global Services, OpenFIGI and GLEIF.
- CFA Institute, GIPS 2020 for Firms; IRS Publication 550; HMRC Capital Gains Manual CG51555–CG51575; CPMI-IOSCO PFMI (bis.org).
- FIX Trading Community, FIX Latest Orchestra repository (fixtrading.org); QuickFIX/n (github.com/connamara/quickfixn).
- Microsoft Learn: C# `decimal` and .NET release metadata (learn.microsoft.com).
- Larry Harris, *Trading and Exchanges: Market Microstructure for Practitioners* (Oxford University Press, 2003).
