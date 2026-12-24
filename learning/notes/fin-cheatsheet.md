---
title: Finance glossary and cheat sheet
track: Finance Domain
date: 2026-12-02
summary: One page to keep open in design reviews and interviews, with a 160-term glossary by pillar, money and rounding rules, the payment lifecycle, double-entry tables, the KYC and AML flow, identifier formats, corporate action adjustments, NAV, TWR, MWR and risk formulas with worked numbers, order types, FIX tables, the order state machine, settlement timelines and rules of thumb.
---

A hundred divided by three is 33.33. Three times 33.33 is 99.99. Where is the last cent?

The rule for it is on this page, next to the words, formulas, codes and dates that nobody can keep in their head. Come here when you need one answer in one minute. Each section points to the chapter that explains why.

## Learning objectives

After reading this page, you'll be able to:

- Find the plain meaning of a finance word
- Apply the money rules for storing and rounding amounts
- Check which side of a ledger entry an account goes on
- Look up formulas, order types, FIX codes and settlement dates

## In short

ApexWealth's engineers keep this page open all the time. The chapters teach. This page helps you **look things up**: a term, a rounding mode (rounding rule), the side of an entry, a FIX code, a settlement date. Every section links to the chapter that explains why.

Four things answer most questions:

- The **money rules**: use integers (whole numbers) or `decimal`, never `double`. Round only once.
- The **double-entry table**: a customer's wallet is ApexWealth's *liability* (money it owes).
- The **formulas with worked numbers**: NAV, TWR, MWR, VaR, Sharpe.
- The **FIX and settlement tables**. They were checked against primary (official) sources as of December 2026.

> **Watch out!** This page is not investment, tax or legal advice. Amounts, securities and companies are illustrative. Tax rules such as wash sales and lot relief (which shares count as sold) differ by country and change. So treat them as examples. Rules change: check the current rules before you rely on a date or limit. Every company, fund, ticker and identifier in this track is invented for teaching. Any match with a real one is by chance.

## How to use this page

| You're asking | Go to |
|---|---|
| "What does this word mean?" | [Glossary](#fin-cheatsheet/h-glossary) |
| "How should I store and round money?" | [Money rules](#fin-cheatsheet/h-money-rules) |
| "Where is this payment, and has the money moved yet?" | [The payment lifecycle](#fin-cheatsheet/h-the-payment-lifecycle) |
| "Is this a debit or a credit?" | [Double-entry cheat table](#fin-cheatsheet/h-double-entry-cheat-table) |
| "What happens when a customer signs up?" | [The KYC and AML flow](#fin-cheatsheet/h-the-kyc-and-aml-flow) |
| "What's an ISIN made of?" | [Identifier formats](#fin-cheatsheet/h-identifier-formats) |
| "How do I apply a split or a dividend?" | [Corporate action adjustments](#fin-cheatsheet/h-corporate-action-adjustments) |
| "How is a NAV calculated, and why are two returns different?" | [NAV, TWR and MWR](#fin-cheatsheet/h-nav-twr-and-mwr) |
| "What does VaR or Sharpe mean in dollars?" | [Risk metric formulas](#fin-cheatsheet/h-risk-metric-formulas) |
| "Which order type and time-in-force?" | [Order types and time-in-force](#fin-cheatsheet/h-order-types-and-time-in-force) |
| "What's 35=8 with 150=F?" | [FIX MsgType, ExecType and OrdStatus](#fin-cheatsheet/h-fix-msgtype-exectype-and-ordstatus) |
| "Which order state changes are allowed?" | [The order state machine](#fin-cheatsheet/h-the-order-state-machine) |
| "When does this trade settle?" | [Settlement timeline by market](#fin-cheatsheet/h-settlement-timeline-by-market) |
| "What stops a market that moves out of control?" | [Market protections at a glance](#fin-cheatsheet/h-market-protections-at-a-glance) |
| "What's the one-line rule?" | [Rules of thumb](#fin-cheatsheet/h-rules-of-thumb) |

## Glossary

About 160 terms in eight groups. Each term has one short line in plain English. Each group names the chapter that teaches it.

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
| **Payment rail** | A network and its rules for moving money: cards, ACH, Fedwire, FedNow, UPI, SWIFT. |
| **Card network** | The company system that connects card banks. It sets rules and fees, and runs clearing. |
| **Issuer** | The cardholder's bank. It approves authorisations and sends the bill to the cardholder. |
| **Acquirer** | The merchant's bank for card acceptance. It receives the money and pays the merchant. |
| **Payment processor** | The company that connects a merchant (seller) to acquirers and networks. It often has its own API. |
| **Authorisation** | The issuer says "yes" and reserves the amount. No money has moved yet. |
| **Capture** | The merchant takes the approved money. Two captures mean two charges. |
| **Void** | Cancelling an authorisation before capture, so the reserved money is freed. |
| **Refund** | A new payment back to the customer after capture. It never "undoes" the first payment. |
| **Clearing** | Exchanging payment details and calculating who owes whom. |
| **Settlement** | The final movement of funds between banks or accounts. |
| **Interchange** | The fee the acquirer pays the issuer per card transaction, set by the network. |
| **MDR** | Merchant discount rate: the total fee a merchant pays on each card payment. It includes interchange. |
| **Chargeback** | The issuer reverses a payment after the cardholder complains. The merchant can argue against it. |
| **3-D Secure** | The card industry's method to check the buyer's identity online. EMV 3DS v2.3.1 is the latest published version. |
| **ACH** | The US batch network for bank transfers, used for top-ups, payroll and bill payments. |
| **ACH return** | An ACH payment sent back, for example because there is not enough money. Nacha rules set the time limits. |
| **Fedwire Funds** | The Federal Reserve's system for large US payments. Each payment settles at once. It uses ISO 20022 since 14 July 2025. |
| **FedNow** | The Federal Reserve's instant payment service. It started on 20 July 2023. The network limit is $10 million since 12 November 2025. |
| **RTGS** | Real-time gross settlement: each payment settles alone and finally, at the time it is processed. |
| **UPI** | India's Unified Payments Interface, run by NPCI, for real-time account-to-account payments. |
| **ISO 20022** | The XML message standard for finance. SWIFT stopped running old (MT) and new (MX) formats together for cross-border payments on 22 November 2025. |
| **SWIFT** | The messaging network banks use for cross-border payment instructions. It sends messages, not money. |
| **Push and pull payments** | Push: the payer sends the money (UPI, wires). Pull: the receiver takes it (cards, ACH debits). Customers can dispute pull payments. |

### Ledgers and accounting

Taught in [Chapter 2](#fin-ledger).

| Term | Meaning |
|---|---|
| **Double-entry** | Every transaction is recorded as equal debits and credits. So the books always balance. |
| **Debit and credit** | The two sides of every entry. Debits increase assets (what you own) and expenses. Credits increase liabilities (what you owe), equity (owners' share) and revenue. |
| **Normal balance** | The side on which an account usually grows. |
| **Chart of accounts** | The list of every account the company records to, with its type and normal balance. |
| **General ledger** | Every account and every entry: the company's books. |
| **Sub-ledger** | A detailed ledger, such as one account per customer wallet. Its total goes into one control account. |
| **Control account** | A general-ledger account whose balance must equal the total of its sub-ledger. |
| **Journal entry** | One balanced transaction of two or more lines. |
| **Trial balance** | A list of every account's balance. Total debits must be equal to total credits. |
| **Ledger and available balance** | Ledger balance counts everything recorded. Available balance is the ledger balance minus holds. |
| **Hold** | Money reserved for a pending payment or order, so it can't be spent twice. |
| **Reversal** | A new entry that cancels an earlier one, line by line. The first entry stays. |
| **Suspense account** | A temporary account for money when you do not yet know the owner. You must empty it, not let it grow. |
| **Accrual** | Recording income or cost when you earn or owe it, not when cash moves. |
| **Effective and booking dates** | When the money really moved, and when you recorded it. Ledgers need both. |
| **Minor units** | A currency's smallest unit: cents for USD, paise for INR. |
| **Banker's rounding** | Round a half to the nearest even digit, so halves do not push totals upwards. |
| **Idempotency key** | A unique key for each planned action. A retry with the same key has no second effect. |

### Compliance, fraud and security

Taught in [Chapter 3](#fin-compliance).

| Term | Meaning |
|---|---|
| **KYC** | Know Your Customer: checking identity before and during the time they are a customer. |
| **CDD and EDD** | Customer due diligence (checking): knowing who the customer is and what activity to expect. Enhanced due diligence checks high-risk customers more deeply. |
| **KYB** | Know Your Business: KYC for companies, including who owns and controls them. |
| **UBO** | Ultimate beneficial owner: the person who ultimately owns or controls a company. |
| **PEP** | Politically exposed person: someone with an important public job, who needs extra checks. |
| **Sanctions screening** | Checking names and payments against government lists of banned parties. It usually uses fuzzy matching (close spellings also match). |
| **AML** | Anti-money laundering: detecting, investigating and reporting suspicious funds. |
| **Transaction monitoring** | Rules and models that mark unusual patterns, such as money coming in and going out very fast. |
| **Alert and case** | An alert is a warning mark. A case is the investigation that decides what it means. |
| **SAR and STR** | Suspicious activity report (US) and suspicious transaction report (India and other places). They are sent to the financial intelligence unit (government agency). |
| **Structuring** | Splitting amounts to stay under reporting limits. This is itself a warning sign. |
| **PCI DSS** | The card industry's data security standard; v4.0.1 is the only active version. |
| **CDE** | Cardholder data environment: every system that stores, processes or transmits card data. |
| **Tokenisation** | Replacing sensitive data with a token (a stand-in value) that is useless anywhere else. |
| **Network token** | A token from the card network's token service, used in place of the PAN (card number). It works with only one merchant or channel. |
| **CoFT** | Card-on-file (saved card) tokenisation in India. Since 30 September 2022, only issuers and networks may store saved card data. |
| **APP fraud** | Authorised push payment fraud: a criminal tricks the victim into sending the money. |
| **WORM** | Write once, read many: storage that cannot be changed or deleted during a fixed period. |
| **Four-eyes principle** | A second person must approve a sensitive action, such as a manual ledger adjustment. |

### Instruments and reference data

Taught in [Chapter 4](#fin-security-master).

| Term | Meaning |
|---|---|
| **Asset class** | A group of instruments that behave in a similar way: equities (shares), bonds, cash, funds, derivatives. |
| **Bond** | A loan to an issuer. It pays regular interest (coupons). At the end date (maturity), it repays the face value, or par. |
| **Yield to maturity** | The one yearly rate that makes the bond's future payments equal to its price today. |
| **Accrued interest** | Interest earned since the last coupon. The buyer pays it to the seller. |
| **Clean and dirty price** | Clean: the shown bond price without accrued interest. Dirty: the price you actually pay, with it. |
| **Day count convention** | The rule for counting days in an accrual period, such as 30/360 or Actual/365. |
| **Mutual fund** | A pooled fund priced once a day at its NAV. |
| **ETF** | An exchange-traded fund: a fund whose units trade on an exchange all day. |
| **Derivative** | A contract whose value depends on another asset, such as an option or a future (deals about a later trade). |
| **Security master** | The company's one trusted record of every instrument, its identifiers and terms. |
| **ISIN** | 12-character international securities identifier (ISO 6166). |
| **CUSIP** | 9-character identifier for US and Canadian securities. |
| **FIGI** | 12-character open instrument identifier, looked up through OpenFIGI. |
| **LEI** | 20-character legal entity identifier (ISO 17442) for companies and funds. |
| **MIC** | 4-character market identifier code (ISO 10383) for a venue or segment. |
| **CFI** | 6-letter classification code (ISO 10962) describing what kind of instrument it is. |
| **Ticker** | A short trading code. Different venues (markets) can reuse it, and it changes. So never use it as a key. |
| **Corporate action** | An event by the issuer that changes a security: split, dividend, merger, rename. |
| **Ex-date** | The first day a new buyer no longer gets the dividend or other right. |
| **Record date** | The date the issuer checks its owner list to see who gets it. |
| **Pay date** | The date cash or new shares are actually delivered. |
| **Stock split** | Each share becomes several. The quantity goes up and the price goes down to match. |
| **Bonus issue** | India's name for free extra shares in a fixed ratio. In money terms, it is like a split. |
| **Rights issue** | Current owners may buy new shares at a lower price, based on how many they hold. |
| **Bitemporal data** | Data that records two times: when a fact was true, and when you learned it. |

### Portfolios, NAV and performance

Taught in [Chapter 5](#fin-portfolio-nav).

| Term | Meaning |
|---|---|
| **Position** | How much of an instrument an account holds right now. |
| **Tax lot** | One purchase, with its own date, quantity and cost. |
| **Cost basis** | What you paid for a holding. It is used to calculate the gain when you sell. |
| **Realised P&L** | Profit or loss fixed by a sale. P&L means profit and loss. |
| **Unrealised P&L** | Profit or loss on paper, at today's price. |
| **NAV** | Net asset value: a fund's assets minus its liabilities. |
| **NAV per unit** | NAV divided by units outstanding: the fund's daily price. |
| **Valuation point** | The moment at which prices and FX rates are taken for the NAV. |
| **Cut-off** | The deadline for an order to receive today's NAV. |
| **Forward pricing** | An order gets the next NAV calculated after it arrives, never an old one. |
| **Subscription and redemption** | Buying units from a fund, and selling them back to it. |
| **SIP** | Systematic investment plan: a fixed amount invested at regular intervals, common in India. |
| **Expense ratio** | The fund's yearly running costs as a percentage of assets. A small part is added to the NAV costs each day. |
| **Custodian** | The bank that keeps a fund's securities and cash safe. |
| **Fund administrator** | A separate company that calculates or checks the NAV. |
| **TWR** | Time-weighted return: the fund manager's results, with the timing of money in and out removed. |
| **MWR** | Money-weighted return: the investor's own return. It is the internal rate of return on their cash flows (money in and out). |
| **GIPS** | Global Investment Performance Standards from the CFA Institute; TWR is the default. |
| **FIFO** | First in, first out: the oldest lot (purchase) is sold first. This is the US default when you do not choose lots. |
| **Specific identification** | You choose which lots to sell, if you name them clearly enough to the broker. |

### Construction and risk

Taught in [Chapter 6](#fin-rebalancing-risk).

| Term | Meaning |
|---|---|
| **Model portfolio** | A target mix, such as 60% equities and 40% bonds, followed by many accounts. |
| **Drift** | How far the real weights have moved from the target as prices change. |
| **Drift band** | The allowed gap, such as ±5 percentage points, before rebalancing starts. |
| **Rebalancing** | Trading back towards target weights. |
| **Netting** | Cancelling buys against sells across accounts, so fewer shares go to the market. |
| **Market impact** | The price move that your own order causes. |
| **VWAP and TWAP** | Ways to trade so your price stays close to the average price over a period. VWAP weights by volume. TWAP weights by time. |
| **Tax-loss harvesting** | Selling at a loss to reduce tax on gains, while staying invested in something similar. |
| **Wash sale** | A US rule: you cannot claim a loss if you buy substantially identical (nearly the same) securities within 30 days before or after. |
| **Concentration limit** | A maximum share of a portfolio for one issuer or sector (industry group). |
| **Pre-trade compliance** | Checking an order against limits and restrictions before it's sent. |
| **VaR** | Value at risk: a loss that should be exceeded only on a stated share of days. |
| **Backtesting** | Comparing a model's predictions with what actually happened. |
| **Sharpe ratio** | Return above the risk-free rate, divided by volatility (how much the value moves). |
| **Beta** | How much a portfolio moves when the market moves 1%. |
| **Maximum drawdown** | The largest fall from a high point to a later low point. |

### Orders, venues and FIX

Taught in [Chapter 7](#fin-trading-anatomy) and [Chapter 8](#fin-matching-engine).

| Term | Meaning |
|---|---|
| **OMS** | Order management system: owns the order, its state, allocations and compliance. |
| **EMS** | Execution management system: decides how, when and where to fill an order. |
| **Smart order router** | Software that splits an order and sends it to the venues most likely to fill it well. |
| **Crossing engine** | Internal software that matches orders from the company's own customers before sending them outside. |
| **Bid, ask and spread** | Bid: the best price you can sell at. Ask: the best price you can buy at. Spread: the gap between them. |
| **NBBO** | National best bid and offer: the best US quote across all exchanges. |
| **SIP** | Securities information processor: the US consolidated feed that publishes the NBBO and trades. |
| **Tick size** | The smallest allowed price step, such as $0.01. |
| **Round lot and odd lot** | A standard trading amount, and anything smaller than it. |
| **Fractional share** | Part of one share. The broker records it in its own books. The exchange does not trade the fraction. |
| **FIX** | Financial Information eXchange: the standard protocol for orders and executions. |
| **FIX session** | A logged-in connection. It numbers messages in each direction and can recover missing ones. |
| **MsgSeqNum** | The message number inside a session. It shows missing and repeated messages. |
| **PossDup** | A flag on a resent message meaning "you may already have this". |
| **ClOrdID** | The client's unique ID for an order request (tag 11). It works as the idempotency key of trading. |
| **OrderID and ExecID** | The broker's ID for the order (tag 37) and for each execution event (tag 17). |
| **Drop copy** | A copy of every execution (completed trade) sent to a second system for risk checks and reconciliation. |
| **Limit order book** | Waiting buy and sell orders for one instrument, sorted by price, then time. |
| **Price-time priority** | Best price first; at the same price, earliest first. |
| **Maker and taker** | Maker: the waiting order that offers liquidity (something to trade with). Taker: the new order that uses it. |
| **Slippage** | The difference between the expected price and the price you got. |

### Risk, clearing and settlement

Taught in [Chapter 9](#fin-risk-settlement).

| Term | Meaning |
|---|---|
| **Pre-trade risk check** | Size, price, buying-power and limit checks on every order before it reaches the market. |
| **Fat-finger check** | A simple limit on quantity, total value or price that blocks clear typing mistakes. |
| **Buying power** | How much a customer can spend on new positions now. |
| **Price collar** | A worst-case price assumed for a market order. It sets the hold amount and limits the execution price. |
| **Margin** | Borrowing from the broker using your holdings. You must keep enough collateral (security for the loan). |
| **LULD** | Limit Up-Limit Down: US price limits around a reference price. Crossing them causes a pause. |
| **MWCB** | Market-wide circuit breakers: US halts at 7%, 13% and 20% falls in the S&P 500. |
| **Best execution** | The duty to try to get the best terms reasonably possible for a customer's order. |
| **Trade date and settlement date** | T is the day the trade happens. The settlement date is when securities and cash change owners: T+1 for US equities. |
| **Allocation** | Splitting one large trade across the client accounts it was for. |
| **Confirmation and affirmation** | The broker sends trade details; the institutional client agrees them. |
| **CCP** | Central counterparty: becomes the buyer for every seller and the seller for every buyer. |
| **Netting** | Combining many trades into one final amount owed, per member and security. |
| **NSCC and DTC** | The US share clearing house and the central securities depository (CSD, the main record keeper). Both are part of DTCC. |
| **DvP** | Delivery versus payment: securities move only if cash moves, and cash only if securities move. |
| **Settlement fail** | A trade that does not settle on its planned date. |
| **Buy-in** | Buying the securities in the market to finish a failed delivery. The side that failed pays the cost. |
| **Cover 1 and Cover 2** | Money standards for a CCP: it must survive the failure of its largest member, or its largest two members. |
| **Clearing broker** | The firm that clears and settles trades on behalf of another broker. |

## Money rules

Taught in [Chapter 2](#fin-ledger). These rules would have stopped Seema's **$14,000** gap.

"Open this part before you save the first amount," Seema says. "Not on the evening when the books don't close."

### Never float

`double` stores numbers in binary (only 0s and 1s). Most decimal fractions cannot be stored exactly in binary. In `double`, `0.1 + 0.2` gives `0.30000000000000004`. One record that is wrong by part of a cent does not matter. Millions of them do.

Seema's $14,000.00 came from 8,110,000 operations:

- 410,000 fees were cut short by a cent ($4,100).
- 6,600,000 cashback amounts were rounded at every step, about a tenth of a cent each ($6,600).
- 1,100,000 USD-to-INR transfer halves were calculated in `double`, about 0.3 cent each ($3,300).

| Type | Use it for | Why |
|---|---|---|
| **`long` minor units** | Stored amounts, ledger lines, balances, API data | Exact and fast, and totals cannot slowly go wrong. $12.34 is `1234`. ₹1,240.50 is `124050` paise. |
| **`decimal`** | Calculations with rates: fees, interest, FX, NAV, prices | Base-10, so 0.1 is exact. 16 bytes, 28–29 significant digits, no NaN (not a number) or Infinity. |
| **`double`** | Risk models and statistics where tiny errors are acceptable | Fast maths for VaR and volatility. Never for amounts recorded in a ledger. |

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

The exponent is the number of decimal places a currency has. Never assume it is two. For example, the stored number `1500` is 1,500 yen, but only 15 dollars.

| Exponent | Currencies (examples) | $ or ₹ style example |
|---|---|---|
| 0 | JPY | ¥1,500 is stored as `1500` |
| 2 | USD, EUR, INR | $12.34 is `1234`; ₹10,000.00 is `1000000` paise |
| 3 | KWD, BHD, OMR, TND, JOD, IQD, LYD | KWD 1.250 is `1250` fils |
| 4 | CLF | CLF 1.0000 is `10000` |

The list changes. Bulgaria moved to the euro on 1 January 2026, so BGN is now an old, unused code. Load exponents from the current ISO 4217 list, not from a table written in your code.

### Rounding modes

| Mode (.NET `MidpointRounding`) | 2.345 | 2.355 | −2.345 | Typical use |
|---|---|---|---|---|
| **ToEven** (banker's rounding) | 2.34 | 2.36 | −2.34 | Default for adding up interest and fees. Many roundings do not push the total up |
| **AwayFromZero** (half up) | 2.35 | 2.36 | −2.35 | What most people expect on a receipt. Often required for tax amounts shown to customers |
| **ToZero** (truncate, cut off) | 2.34 | 2.35 | −2.34 | Fund units given to a buyer, so the fund never gives more than was paid for |
| **ToNegativeInfinity** (floor) | 2.34 | 2.35 | −2.35 | Careful values for what you owe the customer |
| **ToPositiveInfinity** (ceiling) | 2.35 | 2.36 | −2.34 | Careful values for fees and margin requirements |

`Math.Round(decimal)` uses `ToEven` by default. For example, 2.345 becomes 2.34, but 2.355 becomes 2.36. If a contract, regulator or payment scheme names a rule, use that rule. Write it in code with its name.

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

Split ₹100.00 into three parts. Each part is ₹33.333… If you round each part, the total is ₹99.99. One paisa is lost. Split in minor units (paise) instead:

1. 10,000 paise ÷ 3 = 3,333 each, with 1 left over.
2. Give the leftover to the share with the largest fraction part. If equal, use a fixed order, such as account ID.
3. Result: ₹33.34, ₹33.33, ₹33.33. Total ₹100.00.

The same rule splits a $0.10 rebate (money back) three ways as 4, 3 and 3 cents. Before recording, always check that the parts add up to the whole.

### FX conversion and formatting

| Rule | Example |
|---|---|
| Store the rate with its source, direction and time | `USD/INR 84.0000, vendor X, 15:30:00 IST` |
| Convert in `decimal`, round once in the target currency | $250.00 at the 83.16 customer rate: $250.00 × 83.16 = ₹20,790.00 |
| Show the customer rate and the mid (middle market) rate separately. The difference is your income | ApexWealth's year-1 customer rate is 83.16 when mid is 84.00. On $100.00 that is ₹8,316.00 instead of ₹8,400.00, so ApexWealth keeps ₹84.00 |
| Format only when you show it, never when you store it | Store `2079000` paise. Show ₹20,790.00 |
| Group digits the local way on screen | India groups in lakhs and crores: ₹8,40,00,000 is ₹8.4 crore. US-style grouping shows the same amount as ₹84,000,000.00 |

## The payment lifecycle

Taught in [Chapter 1](#fin-payments).

"Somebody calls and asks where the money is," Amit says. "Before I answer, I look here and find the stage."

### Stages by rail

| Stage | Cards (US) | ACH (US) | UPI (India) | What ApexWealth's ledger does |
|---|---|---|---|---|
| **Initiate** | Customer enters card or uses a network token | Customer authorises a debit from their bank | Customer approves in their UPI app with a PIN | Create a payment record in `Initiated`, with an idempotency key |
| **Authorise** | Issuer approves and reserves the amount | No instant approval. The debit is only sent in | Payer's bank takes the money at once | For cards, nothing recorded yet. Save the auth code |
| **Capture or submit** | Merchant captures the approved amount | A batch (group) file is sent to the bank | Not a separate step | Record: Dr (debit) receivable from processor, Cr (credit) customer wallet |
| **Clear** | Network exchanges details and calculates net (final) amounts | ACH operator sorts and forwards batches | NPCI passes on and records the payment | Wait for the settlement file |
| **Settle** | Acquirer pays the merchant, minus fees, as its contract says | Money moves between banks at set times. Same-day ACH exists | Banks settle with each other in NPCI rounds. The customer sees the money in seconds | Record: Dr cash at bank, Dr fees, Cr receivable |
| **Disputes and returns** | Chargebacks, often up to 120 days, but it differs by reason and network | Returns, with time limits set by Nacha rules | Complaints and reversals under NPCI rules | Record a new entry. Never edit the old one |
| **Reconcile** | Compare processor file, ledger and bank | Compare bank statement and ledger | Compare NPCI and bank reports with ledger | Every break (difference) gets an owner and a due date |

For every chargeback, return and dispute time limit, write "per current network or scheme rules". These limits change often.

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

> **Watch out!** `Unknown` is a real state, not an error. A timeout (no answer in time) means you do not know if the money moved. ApexWealth charged customers twice because it retried a capture without the same idempotency key. UPI top-ups went missing because the app marked them "failed". To fix an `Unknown`, check the status. Never guess. For example, a top-up of 100 dollars gets no answer. First ask the processor what happened to it, and only then decide.

### Where the fees go on a $100.00 card top-up

In a card top-up, ApexWealth is the merchant, so it pays the fees. These amounts are illustrative. Real rates depend on card type, region, network and contract.

```mermaid
pie title Fees on a 100.00 USD card top-up, illustrative, total 2.70 USD
  "Interchange to the issuer 1.90" : 1.90
  "Network scheme fees 0.14" : 0.14
  "Acquirer and gateway margin 0.66" : 0.66
```

The fees are:

- Interchange: 1.80% + $0.10.
- Network fees: 0.14%.
- Acquirer and gateway margin (their share): 0.36% + $0.30.

So ApexWealth receives **$97.30** from a $100.00 top-up.

In India, government policy has mostly kept UPI payments from a person to a shop free of merchant fees. Check the current rules before you estimate UPI costs.

### Rails at a glance

| Rail | Speed | Reversible? | Key fact as of December 2026 |
|---|---|---|---|
| **Cards** | Approved in seconds. Settled in days | Yes, by chargeback | PCI DSS v4.0.1 sets the rules for card data. Chargeback time limits follow current network rules |
| **ACH** | In batches, same day or next day | Returns within Nacha time limits | Pull payments can come back after you have added the money to the wallet |
| **Fedwire Funds** | Real-time gross settlement | No | ISO 20022 since 14 July 2025 |
| **FedNow** | Instant | No | $10 million network limit since 12 November 2025; banks may set lower limits |
| **UPI** | Seconds | No, except by dispute | P2P (person to person) collect requests stopped from 1 October 2025, per press reports of an NPCI circular. Check NPCI's current rules |
| **SWIFT cross-border** | Hours to days | You can only request the money back | Old (MT) and new (MX) formats stopped running together for payment instructions on 22 November 2025 |

## Double-entry cheat table

Taught in [Chapter 2](#fin-ledger).

"I come here when debit and credit feel the wrong way round," Amit says. "So, every time there's a wallet in it."

### Normal balances

| Account type | Increases with | Normal balance | ApexWealth examples |
|---|---|---|---|
| **Asset** | Debit | Debit | Cash at partner banks, receivable from the card processor, receivable from the clearing broker |
| **Expense** | Debit | Debit | Card processing fees, chargeback losses, exchange fees |
| **Liability** | Credit | Credit | **Customer wallet balances**, customer holds, payable to the clearing broker, fund subscriptions payable |
| **Equity** | Credit | Credit | Share capital, retained earnings |
| **Revenue** | Credit | Credit | FX margin, fund management fees, trading commissions |

Memory tip: **DEA-LER**. Dividends, Expenses and Assets grow by debit. Liabilities, Equity and Revenue grow by credit.

> **Aha!** A customer's wallet is money ApexWealth *owes* the customer. So it is a liability. Adding money to a wallet *credits* it. This feels backwards. But remember: the books belong to ApexWealth, not the customer. Your bank statement shows your deposits as credits for the same reason.

### Worked entries

Every entry balances in each currency. Total debits equal total credits in dollars, and separately in rupees.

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

Notes on the table:

- Entry 8 is two balanced pairs: one in USD and one in INR.
- The ₹84.00 margin ($1.00 at the mid rate) becomes real profit later. This happens when ApexWealth's treasury (money team) closes the FX position at the mid rate.
- Entry 11 does not delete entry 4. Both stay, and together they add up to zero.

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

Two $400.00 requests arrived 6 ms apart. Each read the balance, checked it and wrote it back. This caused the $500.00 double spend. Here are three fixes, from the simplest to the one that handles the most load:

| Fix | How it works | Trade-off |
|---|---|---|
| **Guarded debit** (check and subtract together) | `UPDATE … SET available = available - 400 WHERE account_id = @a AND available >= 400`. Zero rows changed means "not enough money" | One statement that fully happens or not at all. Under heavy load, many requests wait on that one row |
| **Single writer per account** | All records for one account go through one ordered queue, such as a Service Bus session per account | No waiting for locks. It adds delay and a queue to look after |
| **Optimistic concurrency** | Read with a version number. Write only if the version is the same. If not, try again | Good when clashes are rare. With many clashes, many retries |

> 🔗 **Deep dive:** The Databases track's [Concurrency, locking and deadlocks](#db-concurrency) explains isolation levels, locking, and why `SELECT` then `UPDATE` can clash. The conditional decrement (subtract only if enough) pattern is in [System Design Ch 7 · A strongly consistent conditional decrement in Azure SQL](#sd-consistency/h-drop-stock-a-strongly-consistent-conditional-decrement-in-azure-sql).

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
| Identity check at sign-up | A Customer Identification Program under the Bank Secrecy Act | KYC under the PMLA and RBI's KYC directions, including video-based KYC | Show me every account opened without completed KYC. ApexWealth had 12,000 of 400,000, or 3%. |
| Continuing checks | Give each customer a risk level. Find the real owners of companies | Update KYC regularly, based on risk level | When was this high-risk customer last reviewed? |
| Sanctions | Check against US government lists at sign-up and at every list update | Check against UN and Indian government lists | Prove the latest list was loaded, and when. ApexWealth's loader had failed for 23 days and nobody was told. |
| Monitoring and reporting | File SARs with FinCEN | File STRs with FIU-IND | How long do alerts wait? ApexWealth had 6,400 open, waiting weeks. |
| Evidence | Keep records for the required period | Keep records for the required period | Can an admin edit the audit trail (history of actions)? At ApexWealth, they could. |

Limits, filing deadlines and record-keeping periods differ by country and change. Check the current rules with your compliance team. Do not write a number from a blog into your code.

## Identifier formats

Taught in [Chapter 4](#fin-security-master).

| Identifier | Standard | Length | Structure | Who issues it |
|---|---|---|---|---|
| **ISIN** | ISO 6166 | 12 | 2-letter country code + 9-character national number + 1 check digit | National numbering agencies; ANNA is the registration authority |
| **CUSIP** | — | 9 | 6-character issuer + 2-character issue + 1 check digit | CUSIP Global Services |
| **CINS** | — | 9 | Like CUSIP, but the first character is a letter for the country or region | CUSIP Global Services |
| **FIGI** | OMG standard; ANSI X9.145-2021 | 12 | Letters and numbers, with no hidden meaning | Bloomberg is the registration authority. Free lookup through OpenFIGI |
| **LEI** | ISO 17442 | 20 | 4-character LOU prefix + entity part + 2 numeric check digits | GLEIF and its LOUs |
| **CFI** | ISO 10962 | 6 letters | First letter is the category, such as E for equities; X means not applicable | SIX maintains the list |
| **MIC** | ISO 10383 | 4 | Operating MIC for the venue, segment MIC for a part of it, such as XNAS | ISO 10383 registration authority |
| **Ticker** | None | Varies | Venue-specific symbol | The listing venue; changes over time |

A US ISIN contains the CUSIP in positions 3 to 11. So one instrument has many identifiers. That is why the security master uses its own internal ID as the key.

**Worked check digit** (the last digit, used to catch typing errors). Take NorthPeak Industries' invented CUSIP base `98NPK110`, as in Chapter 4.

1. The CUSIP check digit is **9**, giving `98NPK1109`.
2. For the ISIN, add `US` in front.
3. Change letters to numbers (A = 10 … Z = 35, so U = 30, S = 28, N = 23, P = 25, K = 20). This gives `3028982325201109`.
4. Double every second digit from the right.
5. Add the digits of all the results and the digits you did not double. The sum is 53.
6. Calculate (10 − 53 mod 10) mod 10 = **7**.

The ISIN is `US98NPK11097`. Check the check digit of every identifier that comes in. A typing error should be rejected at once.

## Corporate action adjustments

Taught in [Chapter 4](#fin-security-master). The rule for every action: **change quantity, price and cost basis together, on the right date, or change nothing.**

| Action | Quantity factor | Price factor | Cost basis | Worked example |
|---|---|---|---|---|
| **Forward split, N-for-1** | × N | ÷ N | Total unchanged; per-share cost ÷ N | NPKIND 10-for-1: 12 shares at $482.00 ($5,784.00), cost $4,800.00 ($400.00 each) → 120 shares at $48.20 ($5,784.00), cost $4,800.00 ($40.00 each) |
| **Reverse split, 1-for-N** | ÷ N | × N | Total unchanged. Leftover fractions are usually paid in cash | 1-for-10: 1,005 shares → 100 shares plus cash for 0.5 of a share |
| **Bonus issue (India), 1:1** | × 2 | ÷ 2 | Total unchanged, spread over more shares | 50 shares at ₹1,240.50 → 100 shares at ₹620.25 |
| **Stock dividend, 5%** | × 1.05 | ÷ 1.05 | Total unchanged, under typical rules | 200 shares → 210 shares |
| **Cash dividend** | Unchanged | Price usually falls by about the dividend on the ex-date | Unchanged | $0.50 per share on 1,000 shares → $500.00 receivable on ex-date, cash on pay date |
| **Rights issue, 1-for-4 at $40** | New shares only if taken up | Theoretical ex-rights price (TERP) | New shares at subscription price | Cum price $50: TERP = (4 × $50 + 1 × $40) ÷ 5 = $48.00 |
| **Spin-off** (part becomes a new company) | New position in the new company | Parent price falls | The first cost is split between parent and new shares, as the issuer or tax authority says | Check the current tax guidance for the ratio |
| **Stock merger, 0.75 new per old** | × 0.75, into the new instrument | Set by the acquirer's price | Carried over to the new shares | 400 old shares → 300 new shares |
| **Cash merger** | Position closed | — | Realised gain or loss | 400 shares × $30.00 cash → $12,000.00 proceeds |
| **Ticker or name change** | Unchanged | Unchanged | Unchanged | No economic change. If your key is the ticker, your history just broke. |

For history and performance, change **past prices** by the same factor too. If you do not, NPKIND's chart shows a 90% crash on the split date.

If you change quantity and price on different days, you get both of Chapter 4's errors. 50,000 ApexWealth portfolios held NPKIND:

- 38,000 of them valued the custodian's new 120 shares at the old $482.00 price. That gave $57,840.00 instead of $5,784.00 (+900%).
- 12,000 kept their old fractional quantity at the new $48.20 price (−90%).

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

Key dates:

- **Ex-date:** the first day a new buyer does not get the right.
- **Record date:** fixes who gets it.
- **Pay date:** delivers it.

For example, somebody who buys one day before the ex-date gets the dividend. Somebody who buys on the ex-date doesn't.

With T+1 settlement, the ex-date and record date of most US cash dividends are the same business day. Check the exchange's current rules for each action type.

## NAV, TWR and MWR

Taught in [Chapter 5](#fin-portfolio-nav).

### NAV per unit

**NAV per unit = (market value of assets − liabilities, including accrued fees) ÷ units outstanding**. It is calculated at the valuation point (the fixed pricing time). "Accrued fees" are fees owed but not yet paid. "Units outstanding" are units that investors hold now.

This is the Apex Balanced Growth Fund on day 120, as Chapter 5 calculates it:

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
| **One daily fee was not added.** 0.75% a year on $42,800,000 is $42,800,000 × 0.0075 ÷ 365 = $879.45 a day. The fee job stopped on day 90 without any error. So on day 120, the $26,750.00 fee debt was missing. | Net assets were too high by $26,750.00, about $0.0067 per unit. Customers who sell get too much, and the others pay for it. |
| **Exchange rate taken at the wrong time.** ₹1,218,000,000 of Indian shares was converted at Friday 09:00's 85.70. It should use the 16:00 ET fixed rate of 87.00. | $14,212,368.73 instead of $14,000,000.00. Assets were too high by $212,368.73, about $0.0531 per unit. |
| **Cut-off ignored.** The trade date was calculated in UTC time. So orders placed between 16:00 and 20:00 ET still got Thursday's NAV. $1,500,000 of purchases arrived after Lumora Health's 16:20 company results. | A customer could trade on news that the price did not yet include. Forward pricing exists to stop exactly this. |

The first two mistakes together gave net assets of $43,039,118.73. The published NAV was **$10.7598** instead of $10.7000. The error was $239,118.73, or +0.56%. This is above the fund's 0.50% error limit. The NAV is calculated at 16:00 ET, published by 18:00 and shown with 4 decimal places.

Subscriptions (purchases) use the NAV, and units are rounded down. $500.00 ÷ $10.7000 = 46.728971…, so the customer gets **46.7289** units. In India, a ₹5,000 SIP at a NAV of ₹42.1873 buys 118.518 units, with three decimal places.

**Cut-off rules, as examples to check.**

- **India:** SEBI's rules give the NAV of the day when the money *actually arrives* (is realised) in the fund before the cut-off. The cut-off is 1:30 p.m. for liquid and overnight funds. It is 3:00 p.m. for other funds and for redemptions (selling back).
- The SEBI (Mutual Funds) Regulations, 2026 replaced the 1996 Regulations from 1 April 2026. So check if cut-offs changed.
- **EU:** UCITS funds must publish prices at least twice a month.
- **US:** funds use the next NAV. Check the current rules for the exact cut-off in your fund documents.

### Time-weighted return (TWR)

TWR measures the fund manager. Cut the period at every time money goes in or out. Calculate the return of each part. Then multiply them together:

**TWR = (1 + r₁) × (1 + r₂) × … × (1 + rₙ) − 1**

### Money-weighted return (MWR)

MWR measures what the investor actually got. It is the internal rate of return (IRR). This is the growth rate that makes the start value plus every cash flow equal to the end value. A quick estimate is **Modified Dietz**:

**MWR ≈ (end value − start value − net flows) ÷ (start value + Σ weightᵢ × flowᵢ)**

Here weightᵢ is the part of the period for which each flow was invested.

### One customer, two honest numbers

This is Chapter 5's customer who added more money to the Apex Balanced Growth Fund:

| Day | Event | Units | NAV | Value |
|---|---|---|---|---|
| 0 | Invests $10,000.00 | 1,000 | $10.00 | $10,000.00 |
| 60 | Fund returned −5.00% since launch | 1,000 | $9.50 | $9,500.00 |
| 60 | Tops up $7,600.00 at the low | 1,800 | $9.50 | $17,100.00 |
| 120 | Fund returned +12.63% since day 60 | 1,800 | $10.70 | $19,260.00 |

- **TWR** = 0.95 × 1.126316 − 1 = **+7.00%**, the same as $10.70 ÷ $10.00 − 1. That's the factsheet.
- **Modified Dietz** = ($19,260 − $10,000 − $7,600) ÷ ($10,000 + 0.5 × $7,600) = $1,660 ÷ $13,800 = **+12.03%**.
- **IRR over the period**: solve 10,000 × (1 + r) + 7,600 × (1 + r)^0.5 = 19,260, giving r = **+12.12%**. That's the app.

Both numbers are right. The customer added money when the price was low, just before the good half of the period. So her own return was better than the fund's.

The fix in Chapter 5 is clear labels, not different maths. Show "Fund return (time-weighted)" and "Your return (money-weighted)" next to each other. Do not turn the 120-day figure into a yearly figure: 12.12% compounded over a year would look like 41.6%.

**GIPS 2020** (performance reporting standards) requires time-weighted returns for composites (grouped accounts) and pooled funds. A firm may show money-weighted returns only if:

- it controls when outside money goes in or out, and
- the fund is closed-end, fixed-life or fixed-commitment, or holds many investments that are hard to sell.

Turn a return into a yearly one with (1 + R)^(365 ÷ days) − 1 only for periods of a year or more. Check the standard for the rules on showing results.

### Tax lots on a partial sell

Buy 10 shares at $100, then 10 at $120. Sell 15 at $130, for proceeds of $1,950.

| Method | Lots relieved | Cost | Gain |
|---|---|---|---|
| **FIFO** (US default if lots aren't identified) | 10 × $100 + 5 × $120 | $1,600 | **$350** |
| **Specific identification**, highest cost first | 10 × $120 + 5 × $100 | $1,700 | **$250** |
| **Average cost** (US only for fund and DRIP shares; UK section 104 pools work this way) | 15 × $110 | $1,650 | **$300** |

The 5 shares left keep their own lot's cost: $120 under FIFO and $100 under specific ID. Under average cost, it is $110. Rules on which lot is sold differ by country and account type. These are examples, not tax advice.

## Risk metric formulas

Taught in [Chapter 6](#fin-rebalancing-risk). All numbers are illustrative.

"Look here before you put a risk number into a report," Prakash says. "I'll ask you how often it was wrong."

| Metric | Formula | Worked example | What it tells you |
|---|---|---|---|
| **Parametric VaR** (from a formula) | Value × σ(daily) × z | $1,000,000 × 1.2% × 2.326 = **$27,912** at 99%, 1 day | On 99 days in 100, the loss should be smaller than this |
| **VaR at 95%** | Same, z = 1.645 | $1,000,000 × 1.2% × 1.645 = **$19,740** | A lower confidence level gives a smaller number, not a safer portfolio |
| **Scaling to 10 days** | VaR(1 day) × √10 | $27,912 × 3.162 = **$88,265** | It assumes each day is separate from the others. In markets this is often not true |
| **The same in rupees** | ₹8,80,00,000 × 1.2% × 2.326 | **₹24,56,256** at 99%, 1 day | Currency doesn't change the maths |
| **Historical VaR** | The loss at the chosen percentile of real past daily P&L | With 500 days at 99%, about the 5th-worst day | No assumption of a normal (bell) curve. It is only as good as the past data |
| **Expected shortfall** | Average loss on days worse than VaR | Mean of the worst 5 days out of 500 | Tells you how bad the bad days are |
| **Sharpe ratio** | (Return − risk-free rate) ÷ σ | (9% − 4%) ÷ 12% = **0.42** | Reward per unit of total volatility |
| **Sortino ratio** | (Return − risk-free rate) ÷ downside σ | (9% − 4%) ÷ 8% = **0.63** | Counts only downward movement, not upward |
| **Beta** | ρ × σ(portfolio) ÷ σ(market) | 0.8 × 15% ÷ 18% = **0.67** | The portfolio moves about 0.67% when the market moves 1% |
| **Maximum drawdown** | (Trough − peak) ÷ peak | ($90 − $120) ÷ $120 = **−25%** | Recovering needs +33.3%, not +25% |
| **Tracking error** | σ(portfolio return − benchmark return) | 2.0% a year | How closely a portfolio follows its benchmark |
| **Information ratio** | Active return ÷ tracking error | 1.5% ÷ 2.0% = **0.75** | Reward per unit of active risk |

**Backtesting VaR** (testing it against real results). At 99% over 250 trading days, expect about 2.5 days with a loss bigger than VaR. The traditional Basel traffic-light method says 0–4 such days is green, 5–9 is amber and 10 or more is red. Check the current rules that apply to you.

Nisha's model in Chapter 6 had never been counted. Then Prakash asked. Her one-day 99% VaR of $988,550 had been passed on **11** days in 250. That is red.

**Drift and rebalancing.** A 60/40 model allows a band of ±5 percentage points.

- A $10,000 portfolio grows to $6,900 in shares and $3,800 in bonds. The total is $10,700. Shares are now 64.5%, inside the band, so nothing is traded.
- If shares reach $7,100 and bonds $3,700 (total $10,800), shares are 65.7%. This is outside the band.
- The target for shares is 60% × $10,800 = $6,480. So sell **$620** of shares and buy $620 of bonds.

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

Taught in [Chapter 8](#fin-matching-engine). The FIX codes come from the FIX Latest Orchestra repository (official code list). If a row has no code, check the current FIX spec and your broker's rules of engagement (connection rules).

| Order type | FIX OrdType (40) | What it does | The risk |
|---|---|---|---|
| **Market** | 1 | Buy or sell now at the best prices available | No price protection. After LUMORA's +18% jump, it fills at whatever price is there |
| **Limit** | 2 | Trade at the limit price or better | It may never fill |
| **Stop** | 3 | Becomes a market order when the trigger price is traded | A wrong or old price can trigger it, and then there is no price protection |
| **Stop limit** | 4 | Becomes a limit order when triggered | It can trigger and still not fill |
| **Pegged** | P | The price follows a reference, such as the midpoint or the best bid | It behaves as the venue's peg rules say |
| **Trailing stop** | Via peg instructions | The stop price follows the market at a fixed gap | Brokers and venues do it in different ways |
| **Iceberg or reserve** | Limit with a display quantity | Shows only part of the order in the book | The hidden part may lose its place in the queue when it is shown again |
| **Notional or fractional** | ApexWealth internal | "Buy $25 of LUMORA": changed to a quantity at execution | Exchanges trade only whole shares. Fractions are kept in the broker's books and in the crossing engine |

| Time-in-force | FIX TimeInForce (59) | Lives until | Typical use |
|---|---|---|---|
| **Day** | 0 | The end of the trading day | Default for retail orders |
| **Good till cancel (GTC)** | 1 | Cancelled, or a broker-set maximum age | Long-lived limit orders |
| **Immediate or cancel (IOC)** | 3 | Fills what it can at once. Cancels the rest | Sending to several venues. Taking all available offers |
| **Fill or kill (FOK)** | 4 | Fills fully and at once, or not at all | All-or-nothing trades |
| **Good till date (GTD)** | 6 | A stated date or time | Orders tied to an event |
| **At the open or close** | Check the spec | The opening or closing auction | Following an index. Trades that match the end-of-day NAV |

**Side (54):** 1 = Buy, 2 = Sell, 5 = SellShort.

## FIX MsgType, ExecType and OrdStatus

Taught in [Chapter 7](#fin-trading-anatomy). **FIX Latest** (FIX 5.0 SP2 plus extension packs) is the only version that is still changing. No new numbered versions are planned.

FIX 4.4 is still widely used in real systems. FIX Latest can run over FIXT.1.1 or the FIX.4.4 session profile (connection rules). In .NET, QuickFIX/n is at v1.14.1 (NuGet `QuickFIXn.Core`).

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

You will see other tags every day. These are from the FIX 4.4 dictionary (check the current repository). They are: 34 MsgSeqNum, 43 PossDupFlag, 97 PossResend and 41 OrigClOrdID. Also 31 LastPx, 32 LastQty, 55 Symbol, 48 SecurityID and 60 TransactTime.

### ExecType (150) and OrdStatus (39)

ExecType says **what just happened**. OrdStatus says **where the order is now**. A partial fill (only part is traded) is ExecType F (Trade) with OrdStatus 1 (PartiallyFilled). For example, 400 of 1,000 shares are bought: a trade has happened, and the order is still open.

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

> **Watch out!** ExecType has no 1 or 2. Some code was written from FIX 4.2 examples and looks for ExecType 1 or 2 to find fills. With a FIX 4.4 or FIX Latest partner, it misses every fill and shows no error. After a successful replace (order change), ExecType is 5. OrdStatus shows the order's current state, such as New or PartiallyFilled, not the old value 5.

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

ExecID is the idempotency key for fills. ClOrdID is the idempotency key for order requests. In Chapter 7, a NewOrderSingle marked PossDup was treated as new. So 46 resent orders became new orders, and 31 of them executed again.

## The order state machine

Taught in [Chapter 7](#fin-trading-anatomy) and [Chapter 8](#fin-matching-engine). Keep one table of allowed state changes and enforce it in code. This stops lost partial fills and impossible states.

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
| CumQty + LeavesQty = OrderQty while the order is active | If not equal, a fill was lost or counted twice |
| CumQty never goes down, except by a clear TradeCancel or TradeCorrect | Fills are facts. Corrections are new events |
| A fill can arrive while a cancel is waiting | The venue may trade first. The fill counts, and the cancel applies only to what is left |
| Terminal (final) states never change | Filled, Canceled, Rejected and Expired are final |
| Every state change comes from an event with a unique ID | Replayed and resent messages then do nothing |

## Settlement timeline by market

Taught in [Chapter 9](#fin-risk-settlement).

T+1 means one business day after the trade. For example, a US share bought on Monday settles on Tuesday.

| Market | Equities settle | Since or from | Notes |
|---|---|---|---|
| **US** | T+1 | 28 May 2024 | SEC Rule 15c6-1(a). Rule 15c6-2 requires same-day allocation, confirmation and affirmation |
| **Canada** | T+1 | 27 May 2024 | One day before the US, because of the US Memorial Day holiday |
| **Mexico** | T+1 | 27 May 2024 | |
| **India** | T+1 | All scrips (shares) from 27 January 2023, added in steps from February 2022 | Dates from exchange and press sources |
| **India, optional** | T+0 | Beta (trial) from 28 March 2024. Widened to the top 500 scrips from 31 January 2025 | Runs next to T+1, not in place of it |
| **EU** | T+1 | 11 October 2027 | Regulation (EU) 2025/2075, amending CSDR |
| **UK** | T+1 | Target 11 October 2027 | A draft law is published. The final law had not been presented to Parliament as of December 2026 |

As of December 2026, the checked sources show that no major market had made T+0 compulsory for normal share trades.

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

Times are illustrative and in US Eastern Time. Check DTCC's current processing schedules.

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

DTCC's data is about affirmation by 9 p.m. ET on the trade date. It rose from 88.39% before T+1 (May 2024) to 94.80% (April 2026 snapshot). ApexWealth's Chapter 9 fails came from the few percent that remain.

## Market protections at a glance

Taught in [Chapter 9](#fin-risk-settlement). US rules unless stated.

| Protection | What it does | Key numbers, as of December 2026 |
|---|---|---|
| **Market Access Rule (15c3-5)** | Broker-dealers with market access must check credit, capital and wrong orders before trading | In force since 2011. Knight Capital lost more than $460 million in 2012. This led to the SEC's first case under the rule, in 2013 |
| **LULD** | Price limits around a 5-minute reference price. A Limit State (price stuck at the limit) that does not clear in 15 seconds leads to a 5-minute pause | Tier 1: 5% above $3.00. Tier 2: 10%. 20% for $0.75–$3.00. Limits double in the last 25 minutes for some securities |
| **Market-wide circuit breakers** | Trading stops when the S&P 500 falls a lot from the last close | Level 1 at 7% and Level 2 at 13%: 15-minute stop if before 3:25 p.m. ET. Level 3 at 20%: stop for the rest of the day |
| **Best execution (FINRA 5310)** | Make a reasonable effort to get the best price in current conditions | Five factors, from the type of market to the terms of the order |
| **Pattern day trader rule** | Replaced by margin rules during the day (intraday) in FINRA Rule 4210 | The $25,000 minimum is gone: effective 4 June 2026, and firms must comply by 20 October 2027 |
| **Tick sizes and access fees** | Half-cent price steps for some shares, and lower limits on access fees (Rules 612 and 610(c)) | Not yet active: firms must comply from the first business day of November 2027 |
| **Order Protection Rule (611)** | Stops a trade at a worse price when a better protected price exists | Still active. The SEC proposed removing it on 11 June 2026 |
| **23/5 trading** | US share trading also at night | Live since Sunday 6 December 2026. SIPs run from 9:00 p.m. ET Sunday to 8:00 p.m. ET Friday, with a one-hour break each night. Each exchange needs its own approval, so check which venues trade at night |
| **India** | Price limits for shares, and market-wide circuit breakers based on the index | Set by SEBI and the exchanges. Check the current rules |

## Rules of thumb

**Money and ledgers**

1. Money is an integer in minor units with a currency, or a `decimal` while calculating. Never `float` or `double`.
2. Round once, at a known step, with a named rule. Write the rule in code.
3. When you split an amount, decide clearly who gets the leftover. Check that the parts add up to the whole.
4. A customer's wallet is your liability (money you owe). Top-ups credit it.
5. Every journal entry must balance in each currency, or it is not recorded.
6. Never change or delete a recorded entry. Reverse it with a new one.
7. A balance is calculated from entries. A cached (saved copy) balance is only for speed, never the truth.
8. Available balance = ledger balance − holds. Spend checks use available.
9. Check and subtract money in one step, or give each account only one writer.

**Payments and compliance**

10. A timeout means "unknown", not "failed". Find the answer with a status check.
11. Every money-moving request carries an idempotency key that covers amount, currency and account.
12. A refund is a new payment. A chargeback is a new entry.
13. Every day, compare every rail with someone else's records. A difference with no owner is a loss that nobody has found yet.
14. Never let a PAN (card number) reach a log, a queue or a reporting table. Replace it with a token as soon as it enters.
15. KYC is not only a sign-up step. Check again when the lists change and when the customer changes.
16. An auditor will report alerts that wait for weeks. Measure how old each alert is.
17. Store audit trails in WORM storage with a locked policy. Admins cannot delete them.

**Asset management**

18. Identify instruments by an internal ID. Tickers, ISINs and FIGIs are extra fields with dates.
19. A corporate action changes quantity, price and cost basis together, and history too. If not, do not apply it.
20. Bonds are valued at the dirty price: clean price plus accrued interest.
21. A NAV uses one pricing time for every price and FX rate. Mixed times give a wrong NAV.
22. Add fees and income every day. A missed day moves value from some investors to others.
23. Apply cut-offs to the time the money arrives, not the time the button was pressed.
24. Label returns: time-weighted for the fund, money-weighted for the customer.
25. Never rebalance every portfolio at market opening. First cancel buys against sells, then spread the trades over time.
26. Check wash-sale windows and concentration limits before trading, not after.
27. A VaR that was never tested against real results is only a guess.

**Trading**

28. The OMS owns the order's state. The EMS owns how the order is filled. Do not mix them.
29. ClOrdID and ExecID are idempotency keys. PossDup means "check before you act".
30. Fills are ExecType F. Code that looks for ExecType 1 or 2 is broken.
31. Every price on screen has an age. Hide old prices.
32. Use one thread per order book, fed by a numbered log. Time priority comes from the sequence number, not from the clock.
33. Market orders get a price collar and a buying-power hold at the collar.
34. Before any order leaves, check fat-finger limits on quantity, total value and distance from the current price.
35. Check halt (trading stop) and LULD state before sending an order. Also handle a halt that happens during an order.
36. Allocate and affirm on the trade date. With T+1, the next day is too late.

## Next steps

- [The ApexWealth & Trade story and cross-link map](#fin-story)
- [Chapter 1 · How money actually moves: payment rails, clearing and settlement](#fin-payments)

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
