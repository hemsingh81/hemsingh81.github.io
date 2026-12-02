---
title: Interview bank · Tier 1, ledgers, payments, NAV, order types and security master
track: Finance Domain
date: 2026-12-02
summary: Sixteen foundational FinTech and capital markets questions, from debits and credits, decimal money and minor units to card authorisation and settlement, ACH vs card vs UPI, chargebacks, reconciliation, NAV, time-weighted return, order types, time-in-force, the bid-ask spread, ISIN vs ticker, corporate actions, T+1 and KYC vs AML, each with an ApexWealth answer and Chief Risk Officer follow-ups.
---

## In short

This is part 1 of the Finance Domain interview bank: **Q1–Q16**. It tests whether you speak the language of money before you design systems that move it. Every question here sounds simple. Most candidates still get at least one of them badly wrong, and the wrong answer is usually the one that later costs a company real money.

The questions cover:

- ledgers and money: debits and credits, why `float` and `double` are banned, and minor units;
- payments: authorisation, capture and settlement, ACH vs card vs UPI, chargebacks and reconciliation;
- asset management: what NAV is, and a first look at time-weighted return;
- trading: order types, time-in-force and the bid-ask spread;
- security master and post-trade: ISIN vs ticker, corporate actions and T+1;
- compliance: KYC vs AML.

The story company is **ApexWealth & Trade**, a FinTech that runs a wallet and payments app in the US and India, then a robo-advisor with its own funds, then a trading platform. Every answer uses its systems and its mistakes. The follow-ups come from **Damodar Pai**, ApexWealth's Chief Risk Officer, who has sat through enough incident reviews to know exactly where junior answers break.

> **Aha!** In finance interviews, the definition is worth one point and the **failure** is worth three. "Capture moves the money" scores little. "Capture is a separate call from authorisation, so if your retry isn't idempotent you charge the customer twice, which is exactly what ApexWealth did in week 2" scores well.

This page is not investment, tax or legal advice. Amounts are illustrative.

## How to use this tier

### How answers are scored

| What they score | What it sounds like when you get it right |
|---|---|
| **Plain-English first** | You can explain the concept to a new engineer with a real number before you use a single acronym. |
| **Money correctness** | You never lose a cent: exact types, explicit rounding, balanced entries. |
| **Lifecycle thinking** | You know a payment, an order or a trade is a **state machine**, not a single event. |
| **Failure realism** | You name what goes wrong in production: duplicates, timeouts, stale data, late files. |
| **Regulatory awareness** | You know which rules exist and when they apply, and you hedge what changes often. |

### The answer framework

Use the same five beats for every answer at this tier:

```mermaid
flowchart TB
  P["1 · Plain English<br/>An analogy and one real number"]
  M["2 · Mechanism<br/>The accounts, states or messages involved"]
  F["3 · Failure<br/>What breaks when it is done wrong"]
  C["4 · Control<br/>The design rule that prevents it"]
  E["5 · Evidence<br/>How you would prove it to an auditor"]
  P --> M --> F --> C --> E
```

### The three parts of the bank

| Part | Questions | Level |
|---|---|---|
| **Tier 1 (this page)** | Q1–Q16 | Ledgers, payments, NAV, order types, security master, T+1, KYC and AML |
| [Tier 2](#fin-interview-tier2) | Q17–Q38 | Wallets, idempotency, tax lots, rebalancing, OMS vs EMS, FIX and sanctions screening |
| [Tier 3](#fin-interview-tier3) | Q39–Q56 | Matching engines, risk latency, reconciliation at scale and settlement failures |

```mermaid
quadrantChart
  title Where ApexWealth's Tier 1 gaps sat in year 1
  x-axis Rare in practice --> Common in practice
  y-axis Low impact --> High impact
  quadrant-1 Fix first
  quadrant-2 Design out
  quadrant-3 Monitor
  quadrant-4 Hygiene
  Double maths on money: [0.80, 0.90]
  Double capture: [0.70, 0.85]
  No settlement recon: [0.75, 0.88]
  Missed split: [0.30, 0.92]
  Ticker as key: [0.55, 0.70]
  Incomplete KYC: [0.60, 0.80]
  Wrong time-in-force: [0.45, 0.40]
  Spread ignored: [0.65, 0.30]
```

Keep the [Finance glossary and cheat sheet](#fin-cheatsheet) open. For the story behind every answer, start with [the ApexWealth & Trade story](#fin-story).

> **Try this yourself:** for each question, answer Damodar's follow-ups before you read the full answer. If you can handle the follow-ups, you own the topic. If you can't, the full answer tells you which mechanism you were missing.

---

## Ledgers and money

### Q1. Explain debits and credits to an engineer who has never studied accounting.

**Short answer:** Double-entry bookkeeping records every movement of money **twice**: once where it comes from and once where it goes to. Each record is a **debit** or a **credit**, and in every transaction **total debits equal total credits**. Debit and credit don't mean "bad" and "good" or "minus" and "plus". They are just the left and right columns. Whether a debit increases or decreases an account depends on the account's type: **assets and expenses** grow with debits ("debit-normal"), while **liabilities, equity and revenue** grow with credits ("credit-normal"). The whole system rests on one equation: **Assets = Liabilities + Equity**.

**Full answer:**

The analogy: think of money like water in a set of tanks connected by pipes. Water never appears or vanishes. If one tank's level changes, another tank's level must change by the same amount. Double entry is the rule that you always write down **both** ends of the pipe.

The part that confuses engineers is the sign. Here's the trick: from ApexWealth's point of view, a customer's wallet balance is **money ApexWealth owes the customer**. That makes it a **liability**, and liabilities are credit-normal. So when a customer tops up, ApexWealth **credits** the customer's wallet account. That feels backwards until you remember whose books you are keeping.

| Account type | Examples at ApexWealth | Normal balance | Increased by |
|---|---|---|---|
| Asset | Cash at the partner bank, card settlement receivable | Debit | Debit |
| Liability | Customer wallet balances, payables to merchants | Credit | Credit |
| Equity | Founder capital, retained earnings | Credit | Credit |
| Revenue | Interchange share, FX margin, advisory fees | Credit | Credit |
| Expense | Card processing fees, chargeback losses | Debit | Debit |

**A worked example.** In week 2, a US customer tops up their wallet with **$100.00** by card. The card fees come to **$2.70** (illustrative: interchange $1.90, network fees $0.14, acquirer and gateway margin $0.66). Two journal entries are posted.

At capture, ApexWealth owes the customer $100 and expects $100 from the card network:

| Account | Debit | Credit |
|---|---|---|
| Card settlement receivable (asset) | $100.00 | |
| Customer wallet (liability) | | $100.00 |
| **Totals** | **$100.00** | **$100.00** |

Next day the acquirer settles the net amount into the bank account:

| Account | Debit | Credit |
|---|---|---|
| Cash at partner bank (asset) | $97.30 | |
| Card processing fees (expense) | $2.70 | |
| Card settlement receivable (asset) | | $100.00 |
| **Totals** | **$100.00** | **$100.00** |

The receivable went up by $100 and down by $100, so it's back to zero: the money arrived. The customer can spend $100. ApexWealth's cash is $97.30 higher and it has a $2.70 expense. Everything balances.

The same works in India. A UPI top-up of **₹5,000** debits "UPI settlement receivable" ₹5,000 and credits the customer's wallet ₹5,000. Because UPI settles through NPCI's settlement cycles rather than instantly into ApexWealth's bank account, the receivable is cleared when the bank credit arrives.

```mermaid
flowchart LR
  subgraph cap["Step 1 · Capture"]
    R1["Card settlement receivable<br/>debit 100.00"]
    W1["Customer wallet<br/>credit 100.00"]
  end
  subgraph stl["Step 2 · Settlement next day"]
    B2["Cash at partner bank<br/>debit 97.30"]
    F2["Processing fees<br/>debit 2.70"]
    R2["Card settlement receivable<br/>credit 100.00"]
  end
  R1 --> R2
  W1 --> B2
```

**Why it matters for engineers.** Double entry is the oldest error-detection code in the world. If any posting loses a cent, the debits and credits stop matching, and you find out at once. ApexWealth's first wallet stored a single mutable `Balance` column instead. When a balance was wrong, there was no second record to compare it against. [Chapter 2](#fin-ledger) tells that story.

> 🔗 **Deep dive:** the System Design track designs a full double-entry ledger with payouts, refunds and fees in [Q58 of its Tier 3 bank](#sd-interview-tier3/h-q58-design-pulsestream-s-payment-ledger-purchases-creator-payouts-refunds-and-fees-with-double-entry-accounting-and-reconciliation).

**What great candidates add:**
- The **trial balance**: summing every entry per currency must give zero (debits as positive, credits as negative). A non-zero total is a bug, never a rounding "difference" to write off.
- Entries are **immutable**. You never edit a posted entry; you post a **reversing entry** and then a correct one. The mistake stays visible, which is exactly what auditors want.
- One business event can touch more than two accounts (the settlement above touched three). "Double" means debits equal credits, not "exactly two lines".

**Red flags:**
- "A debit is money going out."
- "We store the balance and update it."
- Treating the customer's wallet as ApexWealth's asset.

**Interviewer / Chief Risk Officer follow-up:** *Damodar asks: "A customer gets a $30 refund for a top-up. Which accounts move?"*

**Answer:** If the original $100 top-up was captured and settled, the refund reverses part of it. ApexWealth debits the customer's wallet liability $30 (it now owes the customer less) and credits a "card refunds payable" or settlement account $30, which is cleared when the acquirer nets the refund from the next settlement. Whether the $2.70 fee comes back depends on the processor's contract, so it's a separate line, never netted silently. If the customer had already spent the $100, the refund would push the wallet negative, which is a business rule to check **before** posting.

**Interviewer / Chief Risk Officer follow-up:** *"How would you prove to me, at 9 a.m., that yesterday's books balance?"*

**Answer:** Three checks, all automated. First, per-currency debits equal credits for every journal and for the day (the trial balance). Second, the sum of customer wallet balances equals the customer-funds liability account in the general ledger. Third, the customer-funds liability equals the cash actually held in the safeguarding or for-benefit-of account at the partner bank, from the bank statement. The first proves the arithmetic. The second proves the sub-ledger matches the general ledger. The third proves the money is really there, which is the one that matters most.

---

### Q2. Why must you never use `float` or `double` for money?

**Short answer:** `float` and `double` are **binary** floating-point numbers. They can't represent most decimal fractions exactly: `0.1` is stored as a value very close to, but not equal to, one tenth. Small errors build up across additions, multiplications and repeated rounding, and comparisons like `total == 0.30` fail. For money, use an exact type: **`decimal`** in .NET (a 96-bit integer scaled by a power of ten, 28–29 significant digits, where `0.1` is exact) or **integer minor units** (cents, paise). Then round **explicitly**, at defined points, with a defined rounding mode.

**Full answer:**

The analogy: try writing one third as a decimal. You get 0.3333… and must stop somewhere, so it's never exact. Binary has the same problem with one tenth. A computer using `double` writes 0.1 as roughly 0.1000000000000000055511151231257827. Usually you don't notice. At scale, you do.

```csharp
double a = 0.1 + 0.2;
Console.WriteLine(a == 0.3);      // False
Console.WriteLine(a);             // 0.30000000000000004

decimal b = 0.1m + 0.2m;
Console.WriteLine(b == 0.3m);     // True
```

**ApexWealth's $14,000.** In year 1, month 2, Padmini Chitnis, the CFO, found that the general ledger and the sum of customer balances disagreed by **$14,000**. Nobody had stolen anything. Customer balances exceeded the cash held for them because Yogesh Nadkarni's wallet code used `double`, truncated fees and rounded at every step. Over **8,110,000** affected operations in months 1–2, the fractions all leaned the same way:

| Source | Operations | Error per operation | Total |
|---|---|---|---|
| Fee truncated by `(long)(fee * 100)` | 410,000 | 1 cent | $4,100.00 |
| Cashback rounded per item, then per order, then on the balance | 6,600,000 | 0.1 cent on average | $6,600.00 |
| USD to INR transfers computed in `double`, rounded on each leg | 1,100,000 | 0.3 cent on average | $3,300.00 |
| **Total** | **8,110,000** | | **$14,000.00** |

Three mechanisms combined:

1. **Representation error.** `double` can't hold most decimal fractions: `19.99 * 100` is `1998.9999999999998`, so casting it to `long` gives 1998 cents, not 1999.
2. **Truncation instead of rounding.** Truncation always moves the same way, so the lost cents never cancel out.
3. **Rounding at every step.** Rounding each intermediate value, rather than once at the end, compounds error. And 2.3449999999 rounds to 2.34, while 2.345 rounds to 2.35 (half up) or 2.34 (half even). The representation error decided the rounding.

The code review and the type system let it through: nothing in the codebase said money must be `decimal`. That's a team failure, not Yogesh's.

**The rules ApexWealth adopted:**

| Rule | Why |
|---|---|
| Money is `decimal` in code and integer minor units or `DECIMAL(19,4)`-style exact types in storage | No representation error |
| Round only at defined business points (posting, display, statement) | No compounding |
| Name the rounding mode every time | `Math.Round` in .NET defaults to **banker's rounding** (`MidpointRounding.ToEven`), which surprises people |
| When splitting, allocate the remainder | $100.00 split three ways is $33.34 + $33.33 + $33.33, never $33.33 × 3 = $99.99 |
| Ban `float` and `double` for money with an analyser rule | Make the right thing the default |

```csharp
public static decimal[] Allocate(decimal total, int parts)
{
    var share = Math.Floor(total / parts * 100m) / 100m;   // 33.33
    var result = Enumerable.Repeat(share, parts).ToArray();
    var remainder = total - share * parts;                 // 0.01
    for (var i = 0; remainder > 0m; i++, remainder -= 0.01m)
        result[i] += 0.01m;                                // first parts absorb the cents
    return result;                                         // 33.34, 33.33, 33.33
}
```

> **Watch out!** `decimal` is exact for decimal fractions, but it is **not** infinitely precise. Dividing by three still needs rounding. "Use decimal" fixes representation; it doesn't remove the need for an explicit rounding policy.

**What great candidates add:**
- `decimal` in .NET is **not** IEEE 754 decimal128, and it has no NaN or Infinity. Division by zero throws, which is what you want for money.
- Prices, FX rates and interest rates need **more** decimal places than the currency's minor unit. A share price may have four or more decimals, an FX rate six or more. Round only when the result becomes an amount of money.
- JSON is a trap: many JavaScript clients parse numbers as `double`. Send money as a **string** or as integer minor units, and say so in the API contract.

**Red flags:**
- "`double` is fine if you round to two decimals at the end." (The error happens before the end.)
- "We'll use `float` for speed." (The speed difference is irrelevant next to a reconciliation break.)
- Not knowing which rounding mode their language uses by default.

**Interviewer / Chief Risk Officer follow-up:** *Damodar asks: "Padmini says $14,000 is under 0.04% of the $38.6 million we hold for customers. Why not just write it off?"*

**Answer:** Because it's not random noise; it's a systematic bias from three known bugs, all leaning the same way, and it grows with volume. Until every balance is rebuilt, we can't say which customers were over-credited and whether any were short-changed, and in many places short-changing customers is a conduct problem regardless of size. A write-off also hides the signal: if the next bug is a real leak, we'd lose the ability to see it. The right fix is to correct the code, recompute the affected balances from source events, post adjusting entries per customer with a clear narrative, and keep the reconciliation at zero tolerance.

**Interviewer / Chief Risk Officer follow-up:** *"Banker's rounding or half-up? Which would you choose?"*

**Answer:** Whichever the contract, regulation or product terms require; that's the real answer, and it must be written down. Without a rule, banker's rounding (half to even) is often preferred for large volumes of computed amounts, like interest accruals, because it doesn't bias totals upward. Half-up is common on customer-facing prices and invoices because people expect it. The mistake is mixing them by accident, which is why every rounding call in ApexWealth's code names its mode.

---

### Q3. What are minor units, and how should you store an amount of money?

**Short answer:** A **minor unit** is the smallest unit of a currency: cents for USD, paise for INR. **ISO 4217** defines how many decimal places each currency has: **0 for JPY**, **2 for USD and EUR** (and INR), **3 for KWD and BHD**, and **4 for CLF**. Store money as a pair: an **integer amount in minor units** plus a **three-letter currency code**, for example `(123456, "INR")` for ₹1,234.56. Never store an amount without its currency, and never assume two decimal places.

**Full answer:**

The analogy: a recipe that says "add 2 of sugar" is useless. Two grams? Two cups? An amount of money without a currency and a scale is the same.

| Currency | ISO 4217 minor units | Example amount | Stored as |
|---|---|---|---|
| USD | 2 | $1,234.56 | 123456 |
| INR | 2 | ₹1,234.56 | 123456 |
| JPY | 0 | ¥1,234 | 1234 |
| KWD | 3 | KD 1.250 | 1250 |
| CLF | 4 | 1.2500 | 12500 |

Notice that 123456 means $1,234.56 **or** ₹1,234.56 depending on the currency code, which is why the code must always travel with the number.

**Why integers?** Integer addition is exact, fast, and the same in every language, database and message format. A 64-bit integer holds about 9.2 × 10^18 minor units, which is more than enough for any wallet balance. The only care point is multiplication and division (fees, FX, interest), which you do in `decimal` and then round back to minor units **once**, with a named rounding mode.

```csharp
public readonly record struct Money(long Minor, string Currency)
{
    public static Money operator +(Money a, Money b) =>
        a.Currency == b.Currency
            ? new(checked(a.Minor + b.Minor), a.Currency)
            : throw new InvalidOperationException("Currency mismatch");

    public decimal ToMajor(int exponent)
    {
        decimal value = Minor;
        for (var i = 0; i < exponent; i++) value /= 10m;   // exact: no double anywhere
        return value;
    }
}
```

The exponent comes from the currency table, never from a constant. The `checked` keyword makes overflow throw instead of silently wrapping round, and the currency check turns "added dollars to rupees" into a crash instead of a wrong balance.

**Where the exponent lives.** Don't hard-code it. Keep a currency reference table loaded from the ISO 4217 list (SIX publishes it and amends it: Bulgaria moved to the euro on 1 January 2026, for example). Validate every incoming amount against it: a JPY amount with decimals is an error, not something to round.

**Alternatives and when they fit:**

| Option | Good for | Watch out for |
|---|---|---|
| `BIGINT` minor units + `CHAR(3)` currency | Ledgers, wallets, payment amounts | Needs the exponent table to display |
| `DECIMAL(p,s)` exact column + currency | Accounting systems that need sub-cent precision, such as fund accounting | Choose the scale on purpose, and keep it consistent |
| `decimal` in .NET code | All arithmetic | Convert to minor units at the boundary |
| `double` or `float` | Nothing involving money | See Q2 |

**What great candidates add:**
- **Prices are not amounts.** A share price of $50.0325 or a fund NAV per unit to four decimals isn't money owed to anyone until you multiply it by a quantity and round. Model price, quantity and amount as different types.
- Card networks and payment APIs often take minor units already (an amount of 1000 meaning $10.00), but some APIs take major units for zero-decimal currencies. Read each provider's docs; a JPY integration that multiplies by 100 overcharges by 100 times.
- Fractional shares make **quantity** a decimal too. ApexWealth's crossing engine trades 0.125 shares, so quantity needs its own precision rule, separate from money.

**Red flags:**
- "All currencies have two decimals."
- A column named `amount` with no currency column next to it.
- Converting to `double` "just for display".

**Interviewer / Chief Risk Officer follow-up:** *Damodar asks: "A partner sends us ₹10,00,000 as the string `1000000.005`. What does your API do?"*

**Answer:** It rejects it with a validation error. INR has two minor units, so half a paisa isn't a valid amount for a payment instruction. Silently rounding would mean ApexWealth accepted an instruction different from the one the partner sent, which creates a reconciliation break and a dispute. (The Indian grouping "10,00,000" is ten lakh, which is one million rupees; the API should take plain digits and leave grouping to display.)

**Interviewer / Chief Risk Officer follow-up:** *"Why not store everything in USD so reports are simple?"*

**Answer:** Because ApexWealth owes Indian customers rupees, not dollars. Converting at storage time bakes in one FX rate forever, so balances drift from what customers are owed as the rate moves. Store each amount in its **transaction currency**, and convert for reporting at a stated rate and time, recording both. Tier 2's [multi-currency question](#fin-interview-tier2) shows the entries.

---

## Payments

### Q4. What is the difference between authorisation, capture, clearing and settlement in a card payment?

**Short answer:** **Authorisation** asks the card issuer "can this cardholder pay $100?" and, if yes, places a **hold** on their available credit; no money moves. **Capture** is the merchant saying "I'm actually taking it": the authorised amount (or less) is submitted for payment. **Clearing** is the networks exchanging the final transaction details between acquirer and issuer, usually in batches. **Settlement** is the actual movement of funds: from issuer to acquirer through the network, then from acquirer to merchant, **net of fees**, typically a day or more later. Each step can fail, time out or be repeated independently.

**Full answer:**

The analogy: a hotel. At check-in they **authorise** your card for $500 (a hold; your money hasn't gone anywhere). At checkout they **capture** $380 for what you actually used. The hotel's bank and your bank later **clear** the paperwork and **settle** the cash between them, and the hotel sees the deposit a day or two later, less the processing fee.

```mermaid
sequenceDiagram
  participant C as Customer app
  participant AW as ApexWealth payments
  participant ACQ as Acquirer or processor
  participant NET as Card network
  participant ISS as Card issuer
  C->>AW: Top up 100.00 USD
  AW->>ACQ: Authorise 100.00 with idempotency key
  ACQ->>NET: Authorisation request
  NET->>ISS: Can this card pay 100.00
  ISS-->>NET: Approved, hold placed, auth code
  NET-->>ACQ: Approved
  ACQ-->>AW: Authorised
  AW->>ACQ: Capture 100.00 for this authorisation
  ACQ-->>AW: Captured
  Note over ACQ,ISS: Overnight, clearing files are exchanged
  NET->>ACQ: Net settlement for the day
  ACQ->>AW: Deposit 97.30 to partner bank
```

| Step | What moves | Typical timing | What ApexWealth records |
|---|---|---|---|
| Authorisation | A hold on the cardholder's credit line | Seconds | Payment state `Authorised`; no ledger posting to the wallet yet in a strict design |
| Capture | A commitment to pay | Seconds to days after auth | Credit the wallet, debit settlement receivable |
| Clearing | Transaction data between banks | Overnight batches | Nothing new; the processor's report confirms it |
| Settlement | Real money, net of fees | Usually a business day or more | Debit cash and fee expense, credit receivable |

Timings vary by network, region, merchant category and processor contract. Treat these as typical and check your processor's terms.

**ApexWealth's week 2 crisis.** The top-up service called "authorise", then "capture". When the capture call timed out, the code retried with a **new** request, without an idempotency key. The processor had in fact captured the first one. The customer was charged $200 for a $100 top-up. In all, **1,180 customers** were double-charged, **$96,420** in duplicate captures. Some captures were also made with no matching wallet credit because the service crashed between the two steps.

The fix is to treat the payment as a **state machine** with each transition idempotent:

```mermaid
stateDiagram-v2
  [*] --> Created
  Created --> Authorised: issuer approves
  Created --> Declined: issuer declines
  Authorised --> Captured: capture succeeds
  Authorised --> Voided: cancelled before capture
  Authorised --> Expired: auth window lapses
  Captured --> Settled: funds arrive, reconciled
  Captured --> Refunded: refund after capture
  Settled --> Refunded: refund after settlement
  Settled --> ChargedBack: cardholder dispute
  Declined --> [*]
  Voided --> [*]
  Expired --> [*]
```

**Void vs refund.** Before capture you **void** (release the hold); no money moved, and there's usually no fee. After capture you **refund**, which is a new money movement in the other direction. Engineers who refund instead of void pay fees twice and confuse customers with two statement lines.

> 🔗 **Deep dive:** how idempotency keys make retries safe is in the Services track's [How an idempotency key works](#services-resilience/h-how-an-idempotency-key-works). [Chapter 1](#fin-payments) walks the full card lifecycle at ApexWealth.

**What great candidates add:**
- **Separate auth and capture** only when you need to: a wallet top-up can use a combined "sale" (auth and capture together). Hotels and marketplaces split them because the final amount isn't known yet.
- An authorisation **expires** if not captured. The window depends on the network and merchant type, so check current network rules. Capturing a stale auth may be declined or carry a higher fee.
- The **auth code** and the processor's transaction ID are the keys you reconcile on later (Q7). Store them on the first response, before anything else can fail.
- Card data never touches ApexWealth's servers: hosted fields or tokens from the processor keep it out of PCI DSS scope. See the Security track's [PCI scope question](#sec-interview-tier3/h-q55-the-pci-dss-assessment-is-in-five-months-vaultpay-s-whole-azure-estate-is-currently-considered-in-scope-how-do-you-reduce-pci-scope).

**Red flags:**
- "Authorisation moves the money."
- Retrying a capture with a fresh request after a timeout.
- Crediting the wallet on authorisation and never reversing it when the auth expires.

**Interviewer / Chief Risk Officer follow-up:** *Damodar asks: "The capture call times out. Did it succeed or not?"*

**Answer:** You don't know, and the design must accept that. Retry the **same** capture with the **same** idempotency key; the processor returns the original result if it already succeeded. If retries keep failing, mark the payment `CaptureUnknown`, don't credit or reverse anything, and resolve it with a status query to the processor or, failing that, the next settlement file. What you must never do is assume failure and capture again with a new key.

**Interviewer / Chief Risk Officer follow-up:** *"When should the customer's wallet show the $100: at authorisation, capture or settlement?"*

**Answer:** Show it at capture as **pending** or "available with limits", and as fully available at settlement or after a risk-based delay. Card money can still be charged back for months (Q6), and a new account topping up with a fresh card is the classic fraud pattern. ApexWealth uses holds and an "available balance" separate from the ledger balance, which is [Tier 2's holds question](#fin-interview-tier2).

---

### Q5. Compare ACH, card and UPI payments. What changes in your system design for each?

**Short answer:** **Cards** are a **pull** payment: the merchant asks the issuer for money, which is authorised in seconds but settles later and can be **charged back** for months. **ACH** (US) is a **batch** bank-to-bank network: cheap, slower, settled in windows, and debits can be **returned** days later (for example for insufficient funds), or later still if the customer says they didn't authorise it. **UPI** (India, run by **NPCI**) is a **real-time push** network: the customer approves on their phone with a PIN or biometric, and the money moves in seconds, 24/7, with no chargeback in the card sense. The design consequences are about **when money is final** and **what can reverse it**.

**Full answer:**

The analogy: a card payment is a cheque the bank pre-approved but can still bounce later; ACH is a standing order processed in the evening batch; UPI is handing over cash through the phone.

| | Card | ACH | UPI |
|---|---|---|---|
| Who initiates | Merchant pulls | Either: ACH debit pulls, ACH credit pushes | Customer pushes (collect requests are now limited, see below) |
| Speed to confirmation | Seconds (authorisation) | Batch windows; same-day ACH exists | Seconds |
| When funds are final | After settlement, but still disputable | After the return window | Effectively at completion |
| Main reversal risk | Chargebacks, often 120 days or more | Returns, including late "unauthorised" returns | Fraud and mistaken payments, handled by complaint and dispute processes, not chargebacks |
| Typical cost model | Percentage plus fixed fee | Low fixed fee | Zero or very low for most person-to-merchant flows; check current rules |
| Hours | 24/7 | Banking days and windows | 24/7 |

Fees and windows are illustrative and change often; check the current network or scheme rules.

**What it means for ApexWealth's wallet:**

| Rail | Wallet design rule |
|---|---|
| Card top-up | Credit on capture, but make funds withdrawable only after a risk-based delay, because of chargebacks |
| ACH top-up | Show as pending; release spending power gradually or after the return window, depending on customer history |
| UPI top-up | Credit on confirmed success; handle "unknown" status with status checks, never by sending a new request |

**The UPI-specific traps.** UPI payments can return a timeout or a "pending" status, especially at peak. ApexWealth's year 1 crisis had UPI collect requests that timed out with no clear result. Two changes since then matter:

- Per secondary reports of NPCI circulars, **P2P collect requests stopped from 1 October 2025**, and NPCI capped balance-enquiry and status-check style API calls per app per user per day from mid-2025. Polling a payment status in a tight loop is no longer acceptable; use backoff and the scheme's recommended check intervals. Check the current NPCI circulars.
- RBI's 2025 authentication directions (effective 1 April 2026) require two distinct factors for domestic digital payments, with one dynamic for transactions that aren't card-present. On-device biometrics are now an allowed alternative to the UPI PIN for some flows.

**The US real-time option.** FedNow, live since July 2023, now has a network limit of **$10 million** per transaction (since 12 November 2025), though banks may set lower limits. For a wallet, it behaves more like UPI: push, instant and final.

```mermaid
flowchart LR
  subgraph pull["Pull rails"]
    CARD["Card<br/>authorise now, settle later"]
    ACHD["ACH debit<br/>batch, returnable"]
  end
  subgraph push["Push rails"]
    UPI["UPI<br/>real time, 24/7"]
    FN["FedNow<br/>real time, final"]
  end
  CARD --> RISK1["Hold funds<br/>chargeback risk"]
  ACHD --> RISK2["Hold funds<br/>return risk"]
  UPI --> RISK3["Resolve unknown status<br/>by status check"]
  FN --> RISK3
```

**What great candidates add:**
- "Real-time" and "final" aren't the same. Card authorisation is real-time but not final. ACH credit isn't real-time but is hard to claw back.
- **Push** rails move fraud from chargebacks to **authorised push payment** scams, where the customer is tricked into sending money. In the UK, for example, mandatory reimbursement for APP scams over Faster Payments is capped at **£85,000** per claim. Rules differ by country.
- ApexWealth's ledger posts the same way for every rail; only the **state machine** and **funds-availability policy** differ. Don't build three ledgers.

**Red flags:**
- "ACH is instant once you submit it."
- Treating UPI timeouts as failures and re-sending.
- One availability policy for all rails.

**Interviewer / Chief Risk Officer follow-up:** *Damodar asks: "A new US customer tops up $2,000 by ACH and immediately tries to buy shares. Do we let them?"*

**Answer:** Not with the full $2,000, not on day 1. The debit can still be returned, for insufficient funds within a short window or as unauthorised much later, check the current Nacha rules for the exact windows. ApexWealth gives new customers a small instant-buying limit, say $250 (illustrative), backed by its own risk budget, and releases the rest after the return window or as the customer builds history. If shares were bought with returned money, ApexWealth has to sell them and absorb any loss, so the limit is a credit decision Damodar's team owns.

**Interviewer / Chief Risk Officer follow-up:** *"A UPI payment of ₹2,000 shows 'pending' for ten minutes. What does the customer see?"*

**Answer:** "Payment processing, no need to pay again", with the ₹2,000 not yet credited and no second payment button. Behind the scenes, ApexWealth checks status with backoff, within the call limits, and the payment either resolves to success (credit the wallet) or failure (tell the customer; if the bank debited them, the scheme's reversal process returns the money). Tier 2 has the [full "unknown outcome" design](#fin-interview-tier2).

---
### Q6. What is a chargeback, and how should a wallet business handle one?

**Short answer:** A **chargeback** is a card payment reversed **by the cardholder's bank**, not by the merchant. The cardholder disputes a transaction ("I didn't make this", "I never got the goods"), the issuer takes the money back through the card network, and the merchant (here, ApexWealth) can **contest** it with evidence, a step called **representment**. Windows vary by network and reason, with **120 days** a common baseline, and merchants often get under 30 days to respond. For a wallet the danger is that the disputed money has usually **already been spent or withdrawn**, so the loss lands on ApexWealth.

**Full answer:**

The analogy: you sell someone a bike for cash, and three months later their bank reaches into your till and takes the cash back because they say the bike never arrived. You can argue, with receipts, but the money is gone until you win.

```mermaid
sequenceDiagram
  participant CH as Cardholder
  participant ISS as Issuer
  participant NET as Card network
  participant ACQ as Acquirer
  participant AW as ApexWealth disputes
  CH->>ISS: I did not make this 400.00 top up
  ISS->>NET: Chargeback with reason code
  NET->>ACQ: Debit 400.00 plus dispute fee
  ACQ->>AW: Chargeback notice, respond by deadline
  AW->>AW: Gather evidence: 3DS result, device, IP, KYC, wallet usage
  AW->>ACQ: Representment with evidence
  ACQ->>NET: Second presentment
  NET->>ISS: Evidence forwarded
  ISS-->>NET: Accept, or escalate to pre-arbitration
  NET-->>ACQ: Outcome
  ACQ-->>AW: Funds returned, or loss confirmed
```

**ApexWealth's chargeback wave.** Customers who had been charged twice in week 2, or whose top-ups were stuck, called their card issuers and disputed the charges. In week 6 of year 1, **640 chargebacks worth $61,800** arrived in one week, each with an acquirer fee (illustrative: **$15.00**, so another $9,600). Worse, some of the disputed top-ups had already been **spent**: a customer topped up $100, sent it to a friend, then disputed the card charge, so ApexWealth lost the $100 *and* the fee. Fraud rings that top up with stolen cards and cash out at once by P2P transfer hit a wallet the same way. Each chargeback costs the top-up amount, a dispute fee and an operations hour.

**The ledger entries.** Suppose a $400 top-up is charged back with a $15 dispute fee (illustrative) and the customer's wallet has only $50 left:

| Account | Debit | Credit |
|---|---|---|
| Customer wallet (liability) | $50.00 | |
| Customer receivable, negative balance recovery (asset) | $350.00 | |
| Dispute fees (expense) | $15.00 | |
| Card settlement receivable or cash | | $415.00 |
| **Totals** | **$415.00** | **$415.00** |

The $350 is money ApexWealth will try to recover, but for a fraudster it's almost certainly a loss and gets written off to a "chargeback losses" expense later. Posting it as a receivable first keeps the trail honest.

**Controls that actually work:**

| Control | What it stops |
|---|---|
| **3-D Secure** on card top-ups | Many fraud disputes, because authenticated transactions can shift liability to the issuer, depending on network rules |
| **Funds availability delay** for new cards and new accounts | Cash-out before the dispute arrives |
| **Velocity limits**: top-ups per card, cards per account, accounts per device | Card testing and mule rings |
| **KYC before P2P and withdrawals** | Anonymous cash-out |
| **Evidence capture at the time** | Weak representment months later |
| **Dispute-ratio monitoring** | Breaching network monitoring programmes, which bring fines and can end card acceptance |

The current published EMV 3-D Secure version is **v2.3.1**; v2.4.0 is a draft. Network monitoring thresholds change, so check the current rules.

**What great candidates add:**
- **Friendly fraud**: a real customer who made the payment but disputes it anyway. Evidence that they used the funds (wallet history, device match) wins many of these.
- Chargebacks have their own **state machine** with hard deadlines: received, evidence due, represented, won, lost, pre-arbitration. Missing a deadline loses the case automatically, so the deadline is a first-class field, with alerts.
- A chargeback **is not a refund**. If ApexWealth also refunds a disputed payment, it pays twice. The dispute workflow must lock the payment against refunds.

**Red flags:**
- "We just refund anyone who complains."
- Crediting the full top-up as instantly withdrawable for a brand-new account.
- Not knowing who initiates a chargeback.

**Interviewer / Chief Risk Officer follow-up:** *Damodar asks: "Our dispute rate jumped from 0.2% to 0.9% this month. What do you look at first?"*

**Answer:** The reason codes and the cohort. If they're mostly "fraud, not authorised" and concentrated on new accounts and cards first seen in the last 30 days, it's a fraud ring, and the response is tighter velocity limits, mandatory 3-D Secure and longer holds for that cohort today. If they're "service" reasons across old customers, it's a product or messaging problem. Either way, I'd check whether we're near the network's monitoring thresholds, because crossing them is its own crisis.

**Interviewer / Chief Risk Officer follow-up:** *"Why not block all P2P transfers from card-funded balances?"*

**Answer:** It works, but it's blunt: it kills a core feature for honest customers. A tiered approach does most of the good with less harm: card-funded money becomes transferable after a delay that shrinks with account age and verified identity, while bank-funded money (ACH after its window, UPI) is transferable sooner. Measure the fraud loss and the conversion impact together, and let the numbers set the delay.

---

### Q7. What is reconciliation, and why does a payments company need it every day?

**Short answer:** **Reconciliation** is proving that two independent records of the same money agree, and investigating every difference (a **break**). For a payments company the core is a **three-way match**: ApexWealth's **internal ledger**, the processor's **settlement report**, and the **bank statement**. Every captured payment should appear in the settlement file, and every settlement total should appear as a deposit in the bank. Breaks are classified (timing, amount, missing, duplicate), owned and aged. Without it, money goes missing silently, which is what happened to ApexWealth in year 1.

**Full answer:**

The analogy: checking your own cheque book against your bank statement every month. You wrote down what you think happened; the bank wrote down what actually happened. Where they differ, one of you is wrong, and you need to know which.

```mermaid
flowchart LR
  L["Internal ledger<br/>what we think happened"]
  S["Processor settlement file<br/>what the network says"]
  B["Bank statement<br/>what actually arrived"]
  M1["Match 1<br/>transaction level"]
  M2["Match 2<br/>batch total level"]
  X["Break queue<br/>owner and age"]
  L --> M1
  S --> M1
  S --> M2
  B --> M2
  M1 --> X
  M2 --> X
```

**ApexWealth's crisis.** In week 2, settled card money arrived at the partner bank but some top-ups never reached customer wallets. The capture call had succeeded at the processor, but ApexWealth's service crashed before posting the wallet credit. Nobody compared the settlement file with the ledger, so for days the only alert was angry customers.

**A worked day.** Venkatesh Gowda, the operations and reconciliation lead, now runs this every morning:

| Source | Count | Gross | Fees | Net |
|---|---|---|---|---|
| Ledger: captured card top-ups yesterday | 25,000 | $1,250,000.00 | | |
| Settlement file from the processor | 24,980 | $1,249,000.00 | $38,719.00 | $1,210,281.00 |
| Bank statement deposit | 1 | | | $1,210,281.00 |

- **Match 2 (batch level):** the file's net $1,210,281.00 equals the bank deposit. The cash arrived.
- **Fee check:** the illustrative contract adds up to 2.30% + $0.40 per transaction (interchange 1.80% + $0.10, network 0.14%, acquirer and gateway 0.36% + $0.30, which is $2.70 on a $100 top-up). So $1,249,000 × 2.30% + 24,980 × $0.40 = $28,727.00 + $9,992.00 = $38,719.00. The processor charged what the contract says.
- **Match 1 (transaction level):** 20 ledger captures worth $1,000.00 aren't in the file. They were captured after the processor's daily cut-off, so they should appear in today's file. That's a **timing** break: expected, but tracked until it clears.

If tomorrow's file doesn't contain them, they become an **aged** break and someone investigates: perhaps the capture didn't really succeed, in which case the customers were credited for money that will never arrive.

**Break types and owners:**

| Break type | Example | Usual cause | Owner |
|---|---|---|---|
| Timing | In ledger today, in file tomorrow | Cut-off differences | Auto-clears; alert if aged |
| Missing in ledger | In file, not in ledger | Crash after capture | Engineering plus operations |
| Missing in file | In ledger, not in file | Capture failed or not sent | Operations with processor |
| Amount | $100.00 vs $10.00 | Minor-unit bug, partial capture | Engineering |
| Duplicate | Twice in file | Double capture | Operations; refund the customer |

> **War story:** reconciliation failures aren't only a start-up problem. When the BaaS middleware firm Synapse went bankrupt in 2024, its ledger did not reconcile with partner-bank records; the CFPB's 2025 stipulated judgment cites a gap of $60–90 million between bank-held funds and Synapse's ledger balances. End users waited months for their money.

> 🔗 **Deep dive:** the System Design track's flash-sale case has a compact [reconciliation after the Drop](#sd-case-flash-sale/h-deep-dive-9-reconciliation-after-the-drop) section, and the Services track treats reconciliation as [the safety net under sagas](#services-resilience/h-step-10-reconciliation-the-safety-net).

**What great candidates add:**
- **Match keys** must be designed in from day 1: store the processor's transaction ID and your own payment ID on both sides. Fuzzy matching on amount and date is a last resort.
- Reconciliation has **tolerance zero** for amounts. Any tolerance becomes the place where real losses hide.
- It's not just cards. ApexWealth reconciles UPI settlement reports, ACH return files, custodian positions and, later, broker trade confirmations the same way. [Chapter 2](#fin-ledger) builds the matcher; Tier 3 covers [reconciliation at scale](#fin-interview-tier3).

**Red flags:**
- "The processor is reliable, so we don't need to check."
- Reconciling totals only, never transactions.
- Breaks with no owner and no age.

**Interviewer / Chief Risk Officer follow-up:** *Damodar asks: "What metric would you put on my dashboard for reconciliation?"*

**Answer:** Three numbers by rail: the **count and value of open breaks**, the **age of the oldest break**, and the **auto-match rate**. Value tells you exposure, age tells you whether the team is keeping up, and a falling auto-match rate is an early warning that a processor changed its file format or our code changed its IDs. I'd add a hard alert if any break over a set value, say $10,000 (illustrative), is more than one business day old.

**Interviewer / Chief Risk Officer follow-up:** *"If the ledger and the bank disagree, which one is right?"*

**Answer:** Neither by default; the bank statement is the strongest evidence of what cash **arrived**, but it says nothing about who it belongs to. The ledger says who is owed what. A break means investigate both: the bank can make errors and reverse them; the ledger can have bugs. What you never do is "plug" the ledger to match the bank without a reason, because that hides the bug that caused the difference.

---

## Asset management

### Q8. What is NAV, and how is it calculated?

**Short answer:** **NAV (net asset value)** is what a fund is worth per unit (or share): **NAV per unit = (market value of assets − liabilities, including accrued fees) ÷ units outstanding**, struck at a fixed **valuation point** each dealing day. Investors buy and sell units at the NAV, so getting it wrong means some investors pay too much and others get too little. Orders received before the **cut-off** get that day's NAV; orders after get the next one, which stops investors trading on prices they already know.

**Full answer:**

The analogy: a group of friends own a shared pot of investments. To let someone join or leave fairly, you value everything in the pot at a fixed time, subtract any bills, and divide by the number of shares. That price per share is the NAV.

**A worked example.** At the 16:00 ET valuation point on day 120 since launch (year 2, month 5), the **Apex Balanced Growth Fund** holds:

| Item | Value |
|---|---|
| US equities at closing prices | $15,792,500 |
| Indian equities, ₹1,218,000,000 at the 16:00 ET fix of ₹87.00 | $14,000,000 |
| Corporate notes, including accrued interest | $7,980,000 |
| Cash | $5,140,000 |
| Dividends receivable | $12,500 |
| **Total assets** | **$42,925,000** |
| Accrued management fee | ($26,750) |
| Accrued custody and administration | ($3,250) |
| Redemptions payable | ($95,000) |
| **Total liabilities** | **($125,000)** |
| **Net assets** | **$42,800,000** |
| Units outstanding | 4,000,000 |
| **NAV per unit** | **$10.7000** |

A customer who invests **$10,700** that day, before the cut-off, gets $10,700 ÷ $10.7000 = **1,000 units**. ApexWealth actually published **$10.7598** that day, so subscribers like her got $10,700 ÷ $10.7598 = 994.44 units: 5.56 units, or $59.49 at the correct price, went to the existing investors instead.

```mermaid
pie title Apex Balanced Growth Fund assets at the valuation point on day 120
  "US equities" : 15792500
  "Indian equities" : 14000000
  "Corporate notes" : 7980000
  "Cash" : 5140000
  "Dividends receivable" : 12500
```

**Why accruals matter.** The fund pays its management fee monthly, but the fee is earned daily. If you ignore it until payment day, NAV is too high for 29 days and then drops on day 30, so investors who leave early escape their share of the fee. Accruing it daily (0.75% a year on $42.8 million is about $879.45 a day) spreads it fairly. ApexWealth's year 2 NAV crisis included exactly this kind of missed accrual: the fee job silently stopped for 30 days, and by day 120 the missing liability was $26,750. [Chapter 5](#fin-portfolio-nav) walks through it.

**Cut-off and forward pricing.** In India, SEBI rules tie the applicable NAV for purchases to when the money is **realised** in the scheme's account before the cut-off: **3:00 p.m.** for most schemes, **1:30 p.m.** for liquid and overnight funds, and 3:00 p.m. for redemptions. The SEBI (Mutual Funds) Regulations, 2026 replaced the 1996 regulations from 1 April 2026; check the current rules for any change to cut-offs. US mutual funds use a similar forward-pricing approach at the daily valuation point; check the current SEC rules for the detail.

**What great candidates add:**
- **The valuation point** fixes **which** prices and FX rates are used. Mixing a 4 p.m. equity price with a noon FX rate creates a NAV that never existed. One snapshot time, recorded with every price.
- NAV is a **pipeline**, not a formula: trades, corporate actions, prices, FX, accruals, fees, capital activity, checks, sign-off, publish. Tier 2's [NAV pipeline question](#fin-interview-tier2) designs it.
- **Swing pricing** and anti-dilution levies exist in some markets to charge trading costs to the investors who cause them. Mention them; don't design them unless asked.
- Publication frequency is regulated in places. UCITS funds, for example, must publish prices each time they issue or redeem units and at least twice a month.

**Red flags:**
- "NAV is the share price on the exchange." (That's an ETF's market price, which can differ from its NAV.)
- Ignoring liabilities and accruals.
- Using whatever price was latest when the job ran.

**Interviewer / Chief Risk Officer follow-up:** *Damodar asks: "We published NAV $10.7598 but it should have been $10.7000. What now?"*

**Answer:** First, size it: $0.0598 on $10.7000 is 0.56%. Most fund boards and regulators have an **error threshold policy**: below it, correct going forward; above it, compensate investors who dealt at the wrong price and possibly the fund itself. The Apex Balanced Growth Fund's threshold is 0.50%, so this error is above it; check each fund's own policy and the regulator's rules for the exact threshold. Then identify every subscription and redemption at the wrong NAV, compute each investor's difference, and pay or adjust. Finally, a root cause with a control that would have caught it, such as a tolerance check on day-on-day NAV movement against the benchmark.

**Interviewer / Chief Risk Officer follow-up:** *"Why can't customers who invest at 2:55 p.m. get that day's NAV if the money arrives at 3:10?"*

**Answer:** Because in India the rule for purchases is about when funds are **realised**, not when the order is clicked. If the money reaches the scheme after the cut-off, the next day's NAV applies. That protects existing investors from someone who sees a big market move late in the day and buys at a stale price. ApexWealth's app should say this clearly at order time, and its payment flow should start early enough that UPI money lands in time.

---

### Q9. What is a time-weighted return, and why do fund managers use it?

**Short answer:** A **time-weighted return (TWR)** measures how well the **investments** performed, ignoring when investors added or withdrew money. You split the period at each cash flow, compute the return of each sub-period, and **chain-link** them: TWR = (1 + r₁) × (1 + r₂) × … − 1. Fund managers use it because they don't control investors' deposits and withdrawals, so their skill shouldn't be judged by them. The GIPS standards require TWR for composites and pooled funds, except in specific cases where MWR is allowed.

**Full answer:**

The analogy: judging a runner. If someone else decides when the runner carries a heavy backpack, you time each leg separately and combine the legs. You don't blame the runner for the backpack.

**A worked example.** A customer invests **$10,000** in the Apex Balanced Growth Fund at launch, when the NAV is $10.00. On day 60 the NAV has dipped to $9.50 and she tops up **$7,600**. On day 120 the NAV is $10.70.

| Sub-period | Start value | End value before cash flow | Return | Cash flow |
|---|---|---|---|---|
| Day 0 to day 60 | $10,000 | $9,500 | −5.00% | Customer adds $7,600 |
| Day 60 to day 120 | $17,100 | $19,260 | +12.63% | |

TWR = (0.95 × 1.126316) − 1 = **+7.00%**, the same as the NAV's move, $10.70 ÷ $10.00 − 1.

The fund lost 5% and then gained 12.63%. That's +7.00%, no matter how much the customer added. But the customer's own experience was better: most of her money went in at the low, just before the good half. She put in $17,600 and ended with $19,260, a gain of $1,660. That personal experience is the **money-weighted return (MWR)**: about **12.03%** by Modified Dietz ($1,660 ÷ ($10,000 + $7,600 × 60/120)) and **12.12%** as an exact period IRR. Both numbers are correct; they answer different questions.

```mermaid
flowchart LR
  S1["Day 0 to 60<br/>10,000 to 9,500<br/>minus 5.00 percent"]
  CF["Cash flow<br/>plus 7,600"]
  S2["Day 60 to 120<br/>17,100 to 19,260<br/>plus 12.63 percent"]
  TWR["TWR<br/>0.95 x 1.126316 minus 1<br/>plus 7.00 percent"]
  S1 --> CF --> S2 --> TWR
```

**The engineering consequence.** To compute TWR you need a **valuation at every external cash flow**. GIPS has required daily external cash flow handling since 1 January 2020. In practice that means ApexWealth values every portfolio daily and stores daily returns, then links them for any period a customer asks about.

> **Watch out!** You can't average sub-period returns. −5.00% and +12.63% average to +3.82%, but the linked return is +7.00%. And +50% then −50% averages to 0%, but you have lost 25%.

**What great candidates add:**
- Returns over a year are usually **annualised** only if the period is longer than a year; showing an annualised figure for three weeks of performance is misleading, and GIPS doesn't allow annualising periods under a year.
- **Fees**: say whether returns are gross or net of fees. Customers should see net.
- The year 2 crisis: customers saw "+12%" while the factsheet said "+7%". Both were right: one was MWR, one TWR. Tier 2 has the [full TWR vs MWR question](#fin-interview-tier2).

**Red flags:**
- Averaging returns.
- "TWR is the return the customer got."
- Not knowing a cash flow splits the period.

**Interviewer / Chief Risk Officer follow-up:** *Damodar asks: "A customer complains the factsheet says +7.0% but they've made only $100 on $10,000. Who's right?"*

**Answer:** Both. +7.0% is how the fund performed (TWR). This customer invested $10,000 at launch and withdrew $4,750 (500 units at $9.50) on day 60, so only 500 units, worth $5,350 on day 120, rode the good half. Money in $10,000, money out $4,750 + $5,350 = $10,100: a $100 gain, about 1.3% by Modified Dietz ($100 ÷ ($10,000 − $4,750 × 0.5) = $100 ÷ $7,625). Their money-weighted outcome is low because less of their money was invested during the good sub-period. The fix is the UI, not the maths: label the numbers ("fund performance" vs "your return") and show the customer's money-weighted return and dollar gain or loss on their own page.

**Interviewer / Chief Risk Officer follow-up:** *"What if we only value portfolios monthly?"*

**Answer:** Then a cash flow in mid-month falls inside a sub-period, and you have to approximate (for example with the Modified Dietz method), which mixes in a money-weighting effect. For a robo-advisor with frequent deposits, that error can be material. Daily valuation is cheap at ApexWealth's scale and removes the approximation.

---

## Trading

### Q10. Explain market, limit, stop and stop-limit orders.

**Short answer:** A **market order** says "buy or sell now at the best available price": it fills almost certainly, but the price isn't guaranteed. A **limit order** says "only at this price or better": the price is guaranteed, but it may never fill. A **stop order** is dormant until the market trades through a **trigger price**, then becomes a market order (often used as a stop-loss). A **stop-limit** becomes a **limit** order when triggered, so it can't fill at a terrible price but may not fill at all. In FIX, OrdType (tag 40) is 1 = Market, 2 = Limit, 3 = Stop, 4 = StopLimit.

**Full answer:**

The analogy: buying a used car. "I'll take it at whatever you ask" is a market order. "I'll pay $8,000 or less" is a limit order. "If the price of this model drops below $7,000 everywhere, sell mine" is a stop. "…but not for less than $6,800" is a stop-limit.

Using the fictional stock **Lumora Health (LUMORA)**, last traded at **$50.00**:

| Order | Example | What happens | Risk |
|---|---|---|---|
| Market buy | Buy 100 LUMORA at market | Fills at the best ask, say $50.04 | In a fast market, the fill can be far worse |
| Limit buy | Buy 100 LUMORA, limit $49.50 | Rests on the book until someone sells at $49.50 or less | May never fill |
| Stop sell | Sell 100 LUMORA, stop $45.00 | When LUMORA trades at or below $45.00, becomes a market sell | Gaps: if the next trade is $41.00, the fill may be around there |
| Stop-limit sell | Sell 100, stop $45.00, limit $44.50 | When triggered, becomes a limit sell at $44.50 | If the price gaps to $41.00, it doesn't fill and the loss keeps growing |

```mermaid
stateDiagram-v2
  [*] --> Dormant: stop order accepted
  Dormant --> Triggered: last trade at or through stop price
  Dormant --> Cancelled: customer cancels
  Triggered --> WorkingMarket: plain stop becomes market
  Triggered --> WorkingLimit: stop limit becomes limit
  WorkingMarket --> Filled
  WorkingLimit --> Filled
  WorkingLimit --> Resting: price moved past the limit
  Resting --> Filled
  Resting --> Cancelled
  Filled --> [*]
  Cancelled --> [*]
```

**Where the engineering is.** The difficulty isn't the definition; it's **what triggers a stop**. Is it the last trade, the bid, the ask? On which venue? And is the price fresh? In year 3, ApexWealth's stop orders triggered on **stale** prices from a market data feed that had stopped updating, which is [Chapter 8](#fin-matching-engine)'s crisis. A stop engine must know the age and source of every price it reacts to.

**Market orders and risk.** A market order has no price protection by itself. Brokers add **collars** (price limits that turn a market order into an aggressive limit order) and buying-power checks so a sudden gap can't push a customer's account negative. Tier 3 covers this in depth with the LUMORA earnings-gap scenario: see [Tier 3](#fin-interview-tier3) and [Chapter 9](#fin-risk-settlement).

**What great candidates add:**
- **Pegged** orders (OrdType P) follow a reference price such as the midpoint. Exchanges and brokers also offer many proprietary types; check each venue's specification.
- Some exchanges don't accept market or stop orders at all in certain sessions; the **broker** simulates them. ApexWealth's crossing engine simulates stops internally, so it owns the trigger logic and its failures.
- For **fractional** shares, limit and market behaviour may differ: ApexWealth crosses fractional orders internally and only routes whole shares out.

**Red flags:**
- "A stop order guarantees the stop price."
- "Market orders are safe for retail because the price is shown on screen."
- Not knowing the difference between a stop and a stop-limit.

**Interviewer / Chief Risk Officer follow-up:** *Damodar asks: "Should we let retail customers place market orders in pre-market sessions?"*

**Answer:** I'd convert them to limit orders with a collar, or block them. Pre-market and overnight sessions usually have thin liquidity and wide spreads, so a market order can fill far from the last price. With US equities moving to 23/5 trading through overnight sessions, this question now applies to most of the clock. Many brokers only accept limit orders outside regular hours; check current venue rules for what's even allowed.

**Interviewer / Chief Risk Officer follow-up:** *"A customer's stop at $45 filled at $41. They say we failed them. Did we?"*

**Answer:** Probably not, if the price gapped: a stop becomes a market order, and the first available price after $45 may have been $41. What I'd verify is that the trigger used a fresh, valid price and that execution happened promptly after it. If the trigger was late or used stale data, that's our failure and we'd make the customer whole. The longer-term fix is customer education and offering stop-limits with clear warnings.

---

### Q11. What does time-in-force mean? Explain Day, GTC, IOC, FOK and GTD.

**Short answer:** **Time-in-force (TIF)** says how long an order stays active if it doesn't fill at once. **Day** expires at the end of the trading session. **GTC** (good till cancelled) stays until it fills or is cancelled, subject to broker maximums. **IOC** (immediate or cancel) fills whatever it can right now and cancels the rest. **FOK** (fill or kill) fills the whole quantity immediately or nothing. **GTD** (good till date) expires on a given date. In FIX, TimeInForce (tag 59) is 0 = Day, 1 = GTC, 3 = IOC, 4 = FOK, 6 = GTD.

**Full answer:**

The analogy: a note you leave at a shop. "Today only" is Day. "Until I say stop" is GTC. "If you have it on the shelf now, give me what you've got" is IOC. "All 10 or none, right now" is FOK. "Until Friday" is GTD.

A customer wants **1,000 LUMORA at a limit of $50.05**, and only **600** shares are offered at $50.05 or better right now:

| TIF | Result now | Afterwards |
|---|---|---|
| Day | 600 filled | 400 rest on the book until the session ends, then expire |
| GTC | 600 filled | 400 rest, across days, until filled or cancelled |
| IOC | 600 filled | 400 cancelled immediately |
| FOK | Nothing filled | Whole order cancelled |
| GTD (Friday) | 600 filled | 400 rest until Friday's close |

**Where it matters in design:**

| Concern | Detail |
|---|---|
| **Expiry jobs** | Day orders must be expired at session end; GTC and GTD orders need an expiry job and a cap (many brokers limit GTC to a set number of days) |
| **Corporate actions** | An open GTC buy at $470.00 for NorthPeak Industries (NPKIND), trading near $482.00, becomes nonsense after the 10-for-1 split takes the price to $48.20. Brokers either cancel or adjust open orders on the ex-date; ApexWealth's year 2 split crisis had to deal with this too |
| **Sessions** | With 23/5 trading and overnight sessions, "Day" needs a precise definition: which session, which time zone, which venue |
| **IOC for routing** | Smart order routers often send IOC orders to sweep venues without leaving orders resting where they can be picked off |
| **FOK for odd lots** | ApexWealth's crossing engine uses FOK-style semantics for some fractional crosses so a customer never gets 0.37 of an intended 0.5 share |

FIX also defines other values, such as at-the-opening and at-the-close; check the specification and each venue's supported list.

**What great candidates add:**
- TIF interacts with **order state**: an IOC that partially fills ends as `Canceled` with a non-zero `CumQty`, not `Filled`. Systems that treat "canceled" as "nothing happened" lose fills; Tier 2 covers [partial fills](#fin-interview-tier2).
- **Exchanges may not support every TIF**. GTC is often held by the broker and re-sent each day as a Day order. That's an ApexWealth OMS job, and a failure point at every open.
- **Minimum quantity** and all-or-none instructions are related but separate fields; don't overload TIF.

**Red flags:**
- "IOC and FOK are the same."
- Treating GTC as truly infinite.
- No plan for open orders across corporate actions.

**Interviewer / Chief Risk Officer follow-up:** *Damodar asks: "We hold 40,000 customer GTC orders overnight. What can go wrong at the next open?"*

**Answer:** Three things. A corporate action took effect overnight, so prices and quantities are wrong unless adjusted or cancelled. The re-send at the open floods the gateway and hits venue rate limits, so they need to be paced. And some orders are now marketable against a gapped opening price, so they fill at once, which is correct, but buying power must be re-checked before release because cash and positions changed overnight.

**Interviewer / Chief Risk Officer follow-up:** *"Why would an institution use FOK?"*

**Answer:** When a partial fill is worse than no fill. For example, one leg of a hedge or a pairs trade: getting half the shares leaves the position exposed. FOK says "either I'm fully in or I'm not in at all". The cost is a lower fill rate, so it's used deliberately, not as a default.

---
### Q12. What are the bid, the ask and the spread, and why should an engineer care?

**Short answer:** The **bid** is the highest price someone is currently willing to **pay**; the **ask** (or offer) is the lowest price someone is willing to **sell** at. The **spread** is ask − bid, and the **mid** is halfway between. If you buy at once you pay the ask; if you sell at once you get the bid. So the spread is a real trading cost, and it grows when markets are thin or volatile. Engineers care because order validation, price collars, best-execution checks, stop triggers and portfolio valuation all depend on which of these prices you use.

**Full answer:**

The analogy: a currency exchange booth at an airport. It buys dollars from you at one rate and sells them at a higher one. The gap is how the booth earns its living, and it's what you lose if you change money and change it straight back.

**A worked example.** The order book for **LUMORA** at one moment:

| Bids (buyers) | Quantity | Asks (sellers) | Quantity |
|---|---|---|---|
| $50.00 | 800 | $50.04 | 500 |
| $49.99 | 1,200 | $50.05 | 700 |
| $49.98 | 2,000 | $50.08 | 1,500 |

- Best bid $50.00, best ask $50.04, so the **spread** is $0.04 and the **mid** is $50.02.
- A **market buy of 100** fills at $50.04, which is $0.02 above mid: a cost of $2.00.
- A **market buy of 1,000** walks the book: 500 at $50.04 and 500 at $50.05. That's $25,020 + $25,025 = $50,045, an average of **$50.045**. Against the mid, that's $0.025 a share or **$25.00** in total.

```mermaid
flowchart TB
  subgraph asks["Asks, sellers"]
    A3["50.08 x 1,500"]
    A2["50.05 x 700"]
    A1["50.04 x 500 best ask"]
  end
  M["Mid 50.02, spread 0.04"]
  subgraph bids["Bids, buyers"]
    B1["50.00 x 800 best bid"]
    B2["49.99 x 1,200"]
    B3["49.98 x 2,000"]
  end
  A3 --> A2 --> A1 --> M --> B1 --> B2 --> B3
```

**Which price for what:**

| Purpose | Usual price | Why |
|---|---|---|
| Estimating the cost of a buy | Ask, plus depth for size | That's what you'll pay |
| Valuing a long position for display | Last trade or mid; for official valuations, the fund's pricing policy | Policies differ; be consistent |
| Price collar for a market buy | A percentage above the ask | Protects against walking an empty book |
| Measuring execution quality | Mid at the time of order arrival | Standard benchmark for slippage |
| Stop trigger | Last trade, or bid or ask by order type, per the published rules | Customers must know the rule in advance |

In the US, the best bid and ask across all exchanges is the **NBBO**, published by the securities information processors (SIPs). Brokers' best-execution duty, for example FINRA Rule 5310, means using "reasonable diligence" to find the best market for the customer, so ignoring the spread or routing to a worse price needs a good reason.

**What great candidates add:**
- Spreads widen at the **open**, around **news** and in **extended hours**. ApexWealth's rebalancer selling everything at 09:30 paid the widest spreads of the day (Tier 2's [rebalancing execution question](#fin-interview-tier2)).
- **Depth** matters as much as the top of book. A tight spread with 100 shares behind it is not liquidity for a 10,000-share order.
- The 2024 US tick-size and access-fee amendments (half-penny ticks for some stocks) aren't in force yet: compliance is due in November 2027. Don't hard-code one-cent ticks; make tick size a per-instrument, per-date rule.

**Red flags:**
- Valuing everything at the ask.
- "The spread doesn't matter for small orders." (It matters at every size; it's just smaller.)
- Not knowing what happens when the book is empty on one side.

**Interviewer / Chief Risk Officer follow-up:** *Damodar asks: "The book shows a bid but no asks at all. A customer sends a market buy. What happens?"*

**Answer:** With no sellers, there's nothing to fill against. A naive system would either hang or, worse, fill against the next ask that appears at any price. ApexWealth's rule is that a market order is converted into a limit with a collar based on a reference price, and if there's no valid reference (no ask, stale data, halted stock) the order is rejected with a clear reason. That's the same protection that matters in the LUMORA earnings gap in [Tier 3](#fin-interview-tier3).

**Interviewer / Chief Risk Officer follow-up:** *"How would you show a customer the cost of the spread?"*

**Answer:** On the order ticket, show the bid, the ask and an estimated cost for their size from current depth, for example "estimated price $50.045 for 1,000 shares". After execution, show the average price and the mid at the time. It's honest and it reduces complaints when a large market order fills at more than the last price.

---

## Security master and post-trade

### Q13. What is the difference between an ISIN and a ticker, and what should be the primary key for a security?

**Short answer:** A **ticker** is a short trading symbol, such as LUMORA, that a **venue** assigns. It can change (renames, mergers), be **reused** for a different company later, and differ between exchanges. An **ISIN** (ISO 6166) is a 12-character identifier for the **security itself**: a 2-letter country code, a 9-character national number and a check digit. In the US the middle nine characters are the **CUSIP**. Neither should be your primary key. Use an **internal surrogate ID** and store ISIN, CUSIP, FIGI, ticker and venue (MIC) as **time-bounded attributes**.

**Full answer:**

The analogy: a ticker is a person's nickname at one club; they might change it, another club might call them something else, and once they leave, a new member can take it. An ISIN is closer to a passport number. And your database should give everyone its own membership number that never changes.

| Identifier | What it identifies | Length | Can it change? | Notes |
|---|---|---|---|---|
| Ticker | A listing on a venue | 1–5 characters typically | Yes, and can be reused | Not unique across venues |
| ISIN | The security | 12 | Rarely, but yes (some corporate actions) | Country + 9 characters + check digit; ANNA is the registration authority |
| CUSIP | The security (US and Canada) | 9 | Rarely | 6-character issuer + 2-character issue + check digit |
| FIGI | Security, and down to the listing level | 12 | Designed not to be reused | Open data; looked up through OpenFIGI |
| MIC | The venue (market) | 4 | — | ISO 10383; operating MIC vs segment MIC, such as XNAS |
| LEI | The **issuer** or counterparty, a legal entity | 20 | No | ISO 17442; not a security identifier |

An illustrative ISIN for the fictional NorthPeak Industries: **US98NPK11097**, where `US` is the country, `98NPK1109` the national number (here the CUSIP) and `7` the check digit (computed with the standard "double-add-double" algorithm; the number itself is made up).

**ApexWealth's year 2 crisis.** The first portfolio system used the **ticker** as the primary key in the holdings, prices and transactions tables. In year 2, month 2, a fictional issuer, Vindhya Logistics, renamed itself Vindhya Global and changed its ticker from **VINDLG** to **VINDGL**. The vendor feed delivered prices for VINDGL, so the system created a new security with no history, and the old one stopped getting prices. For **3,100** customers, the app showed that they had "sold" VINDLG and "bought" VINDGL; their performance charts broke, and their tax lots were re-created with the new date, so long-term holdings looked short-term. Fixing it meant rewriting keys across every table that pointed at the ticker.

```mermaid
erDiagram
  INSTRUMENT ||--o{ INSTRUMENT_IDENTIFIER : "known as"
  INSTRUMENT ||--o{ LISTING : "trades as"
  LISTING ||--o{ PRICE : "has"
  INSTRUMENT ||--o{ HOLDING : "held in"
  INSTRUMENT {
    bigint instrument_id PK
    string asset_class
    string issuer_lei
  }
  INSTRUMENT_IDENTIFIER {
    bigint instrument_id FK
    string id_type
    string id_value
    date valid_from
    date valid_to
  }
  LISTING {
    bigint listing_id PK
    bigint instrument_id FK
    string mic
    string ticker
    date valid_from
    date valid_to
  }
  PRICE {
    bigint listing_id FK
    date price_date
    decimal close_price
  }
  HOLDING {
    bigint account_id
    bigint instrument_id FK
    decimal quantity
  }
```

With this model, the ticker change is one new row in `LISTING` with new `valid_from` and `valid_to` dates. Holdings and history don't move.

> 🔗 **Deep dive:** [Chapter 4](#fin-security-master) builds the full security master, and Tier 2 asks the harder [bitemporal question](#fin-interview-tier2): what did we **know** about a security, and when?

**What great candidates add:**
- An ISIN identifies the security, but the **same ISIN trades on many venues** in different currencies. Prices belong to the **listing** (ISIN + MIC + currency), not to the ISIN alone.
- Identifiers are licensed data in some cases (CUSIP, for example). Check the licence before you expose them in a public API.
- Validate check digits on input. A typo in an ISIN that passes validation is rare; one that fails it should be rejected at the door.

**Red flags:**
- "Ticker is unique, so it's a fine key."
- Using ISIN as the primary key "because it never changes".
- Confusing LEI (an entity) with ISIN (a security).

**Interviewer / Chief Risk Officer follow-up:** *Damodar asks: "A data vendor sends prices keyed by ticker only. How do you load them safely?"*

**Answer:** Map ticker to listing through the `LISTING` table **as of the price date** and the vendor's venue, never as of today. If the mapping is ambiguous (two listings with that ticker on that date) or missing, quarantine the price rather than guess. And push the vendor to add ISIN or FIGI plus MIC to the feed, because ticker-only feeds will break again at the next rename.

**Interviewer / Chief Risk Officer follow-up:** *"Can an ISIN change?"*

**Answer:** Yes. Some corporate actions, such as certain mergers, redenominations or share class restructurings, result in a new ISIN for what investors think of as the "same" holding. That's exactly why the internal ID exists: the corporate action links old and new identifiers, and the holding's history stays continuous.

---

### Q14. What is a corporate action? Walk me through a stock split and a cash dividend.

**Short answer:** A **corporate action** is an event decided by the issuer that changes its securities or pays holders: splits and reverse splits, cash and stock dividends, mergers, spin-offs, rights issues, name and ticker changes. A **stock split** (say 10-for-1) multiplies the number of shares by 10 and divides the price by 10, so the holding's **value doesn't change**. A **cash dividend** pays a fixed amount per share to holders on the **record date**; the share price typically drops by about the dividend on the **ex-date**. Systems must adjust positions, cost basis, open orders and historical prices, or performance numbers become nonsense.

**Full answer:**

The analogy: a 10-for-1 split is cutting a pizza into 10 slices instead of one. You have more slices, but the same amount of pizza.

**The NorthPeak Industries (NPKIND) split.** In year 2, month 2, NPKIND did a **10-for-1** split. Before it, a typical customer held **12 shares at $482.00** = $5,784.00, bought at $400.00 a share.

| | Before the split | After, done correctly | After, ApexWealth's bug (before the open) |
|---|---|---|---|
| Shares | 12 | 120 | 120 (custodian feed updated) |
| Price used | $482.00 | $48.20 | $482.00 (last close, not adjusted) |
| Value | $5,784.00 | $5,784.00 | **$57,840.00** |
| Return shown | | 0% | **+900%** |
| Cost per share | $400.00 | $40.00 | $400.00 (cost basis not adjusted) |

The custodian's position feed applied the split, but ApexWealth's own price and cost-basis tables didn't. **50,000** customer portfolios held NPKIND. Before the open, the **38,000** with whole shares at the custodian showed +900%. After the open, live prices of $48.20 arrived, and the **12,000** whose fractional shares sat on ApexWealth's own books, never split, showed **−90%** (1.5 shares at $48.20 instead of 15). The rebalancer then treated those 12,000 as badly underweight and queued buy orders. [Chapter 4](#fin-security-master) tells the story.

**A cash dividend.** LUMORA declares a dividend of **$0.50 per share**. A customer holding 200 shares receives $100.00 on the pay date.

```mermaid
timeline
  title LUMORA cash dividend, key dates
  Announcement : Company declares 0.50 per share
  Ex-date : Buyers from this day do not get the dividend : Price typically drops by about 0.50
  Record date : Holders on the register are entitled
  Pay date : Cash is paid, 200 shares receive 100.00
```

Under US T+1 settlement, the ex-date and the record date generally fall on the same business day for regular dividends; check the current exchange rules for the exact conventions. In the portfolio system, the entitlement is recorded on the ex-date as a **receivable**, and the cash arrives on the pay date, which is why the NAV in Q8 had "dividends receivable" as an asset.

**What each action touches:**

| Action | Positions | Cost basis | Historical prices | Open orders |
|---|---|---|---|---|
| Split 10-for-1 | ×10 | ÷10 per share | ÷10 before ex-date | Cancel or adjust |
| Reverse split 1-for-10 | ÷10, with cash for fractions | ×10 per share | ×10 before ex-date | Cancel or adjust |
| Cash dividend | Unchanged; cash receivable | Unchanged | Adjust for total-return series | Some venues adjust limit prices |
| Ticker change | Unchanged | Unchanged | Unchanged, re-linked | Usually cancelled and re-entered |
| Merger for shares | Old removed, new added at a ratio | Carried over by tax rules | New series starts | Cancelled |

**What great candidates add:**
- There are two kinds of adjusted price series: **split-adjusted** (for charts) and **total-return adjusted** (splits and dividends, for performance). Using the wrong one makes dividends look like losses. Tier 2's [splits and dividends question](#fin-interview-tier2) shows the factors.
- **Voluntary** actions (rights issues, tender offers) need the customer's **election** before a deadline, which is a workflow, not a calculation.
- Corporate action data comes from several sources that disagree; production systems compare at least two and route differences to an operations queue.

**Red flags:**
- "A split changes the value of the holding."
- Adjusting positions but not historical prices or cost basis.
- Not knowing what the ex-date is.

**Interviewer / Chief Risk Officer follow-up:** *Damodar asks: "How would you have caught the NPKIND bug before customers saw +900%?"*

**Answer:** A plausibility check on daily returns: any single-day position return above a threshold, say ±40% (illustrative), for a liquid large stock is held back for review rather than published. A second check: when a corporate action is known for an instrument, verify after the ex-date that quantity × price is roughly unchanged across the event. Both would have stopped the bad numbers at the first portfolio.

**Interviewer / Chief Risk Officer follow-up:** *"Who decides the cost basis after a merger?"*

**Answer:** Tax rules, which vary by country and by the type of deal, plus the issuer's published information about how basis is allocated. ApexWealth's system records the action, applies the allocation the tax team configures and keeps the original lots traceable. This is not tax advice; it's a reason to keep cost basis as a data-driven rule, not hard-coded logic.

---

### Q15. What does T+1 mean, and what changed when the US moved to it?

**Short answer:** **T+1** means a trade **settles** one business day after the **trade date** (T): the buyer's cash and the seller's securities are exchanged and ownership becomes final. The US moved from T+2 to T+1 on **28 May 2024** under amended SEC Rule 15c6-1(a). Canada and Mexico moved a day earlier. India has run T+1 for all stocks since **27 January 2023**, with an **optional T+0** for a list of large stocks. In the EU, **Regulation (EU) 2025/2075** applies T+1 from **11 October 2027**, and the UK plans the same date. The big change was the time to do everything after the trade: allocations, confirmations, affirmations, FX and funding shrank from two days to one.

**Full answer:**

The analogy: you agree to buy a car on Monday (the trade). On T+1, Tuesday, you hand over the money and get the keys (settlement). Between the two, both sides have to check the paperwork, arrange the cash and make sure the car is really there.

```mermaid
timeline
  title Settlement cycles that matter to ApexWealth
  2023 : India completes T+1 for all stocks
  2024 : India optional T+0 beta : US and Canada move to T+1 in May
  2025 : India widens optional T+0 to top 500 stocks : EU adopts T+1 law
  2027 : EU applies T+1 from 11 October : UK targets the same date
```

**What the US move changed for a broker:**

| Task | Under T+2 | Under T+1 |
|---|---|---|
| Allocate a block trade to accounts | Often next morning | Same day, under Rule 15c6-2 for in-scope trades |
| Confirm and affirm with institutional clients | Next day | As soon as practicable, by end of trade date |
| Fund a foreign investor's FX | Two days | Often overnight, tight against FX market hours |
| Fix a mismatch before settlement | A day of slack | Hours |

Rule 15c6-2 requires same-day allocation, confirmation and affirmation for the transactions it covers, or written agreements to do so. DTCC data shows the industry adapted: affirmation by 9 p.m. on trade date rose from 88.39% before the move to **94.80%** in an April 2026 snapshot, while fail rates stayed close to pre-T+1 levels (NSCC 2.00% to 2.14%, DTC 2.83% to 3.01%).

**ApexWealth's view.** When a customer sells LUMORA on Monday, the cash is **settled** on Tuesday. ApexWealth may let them use the proceeds to buy something else at once, but withdrawing cash to their bank must wait for settlement. In India, a sale settles T+1 too, unless the stock and broker are on the optional T+0 list. [Chapter 9](#fin-risk-settlement) covers ApexWealth's T+1 failures in year 3, where late allocations caused settlement fails.

**What great candidates add:**
- "Business day" depends on **both** markets' holidays for cross-border trades, which is why Canada moved on 27 May 2024, a day before the US Memorial Day holiday.
- Shorter settlement **reduces counterparty risk** and margin at the clearing house, which is the main reason regulators want it. The cost is operational: less time to fix errors.
- India's T+0 is **optional and parallel**. A system must store the settlement cycle per trade, not per market.
- EU and UK dates are law in the EU and planned in the UK: the UK's final instrument hadn't been laid at the time of writing. Check the current status.

**Red flags:**
- "Settlement is when the order fills."
- "Everyone is on T+1 now." (The EU and UK aren't until October 2027.)
- Letting customers withdraw unsettled sale proceeds.

**Interviewer / Chief Risk Officer follow-up:** *Damodar asks: "Why not just go to T+0 everywhere?"*

**Answer:** Because T+0 means the cash and securities must be ready before the trade, which removes **netting**: today, the clearing house nets millions of buys and sells so only the differences move. Without netting, firms need far more cash and inventory pre-positioned, and FX for foreign investors becomes very hard. India offers T+0 as an option for a subset of stocks; no major market has made it mandatory for cash equities, though treat that as a point to check rather than a law of nature.

**Interviewer / Chief Risk Officer follow-up:** *"What breaks first in our systems when settlement shortens?"*

**Answer:** Anything batch-based that runs overnight and assumes a second day: allocation files sent the next morning, a reconciliation that runs after settlement instead of before, and FX bought the day after a trade. The fix is to move those to intraday, event-driven processing, with alerts for any trade not affirmed by the deadline.

---

## Compliance

### Q16. What is the difference between KYC and AML?

**Short answer:** **KYC (know your customer)** is about **who** the customer is: verifying identity at onboarding (customer identification), understanding their risk (customer due diligence, and **enhanced** due diligence for higher-risk customers) and keeping that information current. **AML (anti-money laundering)** is the wider programme to detect and report **what customers do** that may be laundering or terrorist financing: transaction monitoring, alert investigation and filing suspicious activity reports with the authorities. **Sanctions screening** sits alongside both: checking customers and payments against government lists, with no threshold. KYC is the front door; AML is watching the house.

**Full answer:**

The analogy: a bank's security. KYC is checking ID at the door and noting who's a regular. AML is the cameras that notice when someone starts carrying unusual bags in and out every day. Sanctions screening is the list at the door of people who may not come in at all.

```mermaid
flowchart LR
  ON["Onboarding"]
  KYC["KYC<br/>identity, documents, risk rating"]
  SAN["Sanctions and PEP screening"]
  ACT["Account active"]
  TM["Transaction monitoring<br/>rules and models"]
  AL["Alert"]
  INV["Investigation by analyst"]
  SAR["Suspicious activity report<br/>to the authority"]
  CL["Closed, no action"]
  RK["Periodic KYC refresh"]
  ON --> KYC --> SAN --> ACT --> TM --> AL --> INV
  INV --> SAR
  INV --> CL
  ACT --> RK --> SAN
```

| | KYC | AML transaction monitoring | Sanctions screening |
|---|---|---|---|
| Question | Who is this customer? | Is this activity suspicious? | Is this person or payment prohibited? |
| When | Onboarding and periodically | Continuously | Onboarding, every relevant payment, and every list update |
| Output | Verified identity, risk rating | Alerts, investigations, reports | Hits to review; block or freeze on a true match |
| Typical failure | Accounts used before verification completes | Alert backlog | Stale lists |

**ApexWealth's year 1, month 6 audit.** A partner bank's audit found that **3%** of accounts (12,000 of 400,000) lacked completed KYC but could still transact, that **6,400 AML alerts** sat unreviewed for weeks (the oldest was 41 days old), that about 18,000 card numbers had leaked into logs, and that a **sanctions list update was never loaded**: the loader had been silently failing for 23 days. Sudha Kelkar, the head of compliance and MLRO (money laundering reporting officer), had to report the gaps and agree a remediation plan. [Chapter 3](#fin-compliance) tells the whole story.

**The engineering rules that came out of it:**

| Rule | Why |
|---|---|
| Account capabilities are gated by KYC **state**: no P2P, withdrawals or trading until `Verified` | 3% unverified accounts can't move money |
| Alerts have SLAs, queues and ageing dashboards | Backlogs become visible before an audit finds them |
| Sanctions list loads are monitored: version, timestamp, row count, and a rescreen of all customers after each load | A missed update triggers an alert, not a regulator letter |
| Every decision is logged with who, when and why, in tamper-evident storage | Auditors can reconstruct any case |

Regulators and rules differ by country: in the US, FinCEN and the Bank Secrecy Act; in India, the PMLA, with reporting to FIU-IND, and RBI and SEBI directions for their regulated entities. In the EU, the new AML Regulation applies from **10 July 2027**, and the new EU authority, AMLA, took up its powers on 1 July 2025, with direct supervision of selected firms from 2028. Check the current rules for thresholds and deadlines.

**What great candidates add:**
- KYC is **risk-based**: a customer with a $200 wallet and a customer moving $200,000 a month don't need the same checks. The risk rating drives monitoring thresholds and refresh frequency.
- **Tipping off** is an offence in many countries: the system must never tell a customer they're under investigation or that a report was filed. That affects error messages and support scripts.
- **PEPs** (politically exposed persons) aren't banned; they need enhanced due diligence.
- Tier 2 asks how to run [sanctions screening at scale](#fin-interview-tier2) without drowning in false positives.

**Red flags:**
- "KYC and AML are the same thing."
- "We do KYC once at signup."
- Letting accounts transact while verification is "in progress".

**Interviewer / Chief Risk Officer follow-up:** *Damodar asks: "We have 6,400 unreviewed AML alerts and one analyst. What do you do this week?"*

**Answer:** Triage, not heroics. First, sort by risk: alerts on high-risk customers, large values, sanctions-adjacent patterns and the typologies most likely to be laundering ("many inbound payers", "rapid in and out") go to the front. Second, look for **bad rules**: if one rule produced 2,900 of the alerts and almost none became reports, it's mis-tuned, and Sudha can approve a documented change and a bulk review of those alerts. Third, add temporary trained staff under supervision and tell the regulator or partner bank about the backlog and the plan, because hiding it is worse than having it. Fix the cause after: tuning, better data and an SLA dashboard.

**Interviewer / Chief Risk Officer follow-up:** *"Can we let customers start using the wallet while KYC runs in the background?"*

**Answer:** Only within limits that the regulator and the partner bank accept, and those vary by country and product. A common pattern is a low-limit tier: small top-ups and payments to known merchants, no P2P, no withdrawals and no trading until verification completes. The capability gate must be enforced in the ledger and payments services, not just hidden in the app, so a direct API call can't bypass it.

---

## Rapid-fire round

| Question | One-line answer |
|---|---|
| Accounting equation? | Assets = Liabilities + Equity. |
| Customer wallet balance on the company's books? | A liability, credit-normal. |
| Debits vs credits rule? | Total debits equal total credits in every entry. |
| Fix a posted entry? | Post a reversing entry and a correct one; never edit. |
| Money type in .NET? | `decimal` in code; integer minor units or exact decimals in storage. |
| `Math.Round` default in .NET? | Banker's rounding, `MidpointRounding.ToEven`. |
| JPY, USD, KWD minor units? | 0, 2 and 3. |
| Authorisation moves money? | No; it places a hold. |
| Void vs refund? | Void before capture; refund after. |
| Common chargeback window baseline? | About 120 days, varying by network and reason. |
| UPI P2P collect requests? | Stopped from 1 October 2025, per reports of NPCI circulars. |
| FedNow limit? | $10 million since 12 November 2025. |
| Three-way reconciliation? | Ledger, processor settlement file, bank statement. |
| NAV per unit? | (Assets − liabilities) ÷ units outstanding. |
| India equity fund NAV cut-off? | 3:00 p.m.; 1:30 p.m. for liquid and overnight purchases. |
| TWR formula? | Chain-link sub-period returns: (1 + r₁)(1 + r₂)… − 1. |
| GIPS default return? | Time-weighted. |
| FIX OrdType Market and Limit? | 1 and 2. |
| FIX TimeInForce IOC and FOK? | 3 and 4. |
| Spread? | Best ask − best bid. |
| ISIN length? | 12 characters, with a check digit. |
| Primary key for a security? | An internal surrogate ID. |
| 10-for-1 split, value of the holding? | Unchanged. |
| US T+1 since? | 28 May 2024. |
| EU T+1 from? | 11 October 2027. |
| KYC vs AML? | Who the customer is vs what they do. |

## Where to go next

- [Tier 2](#fin-interview-tier2): wallets and double-spend, holds, idempotent payment APIs, ledgers, tax lots, bitemporal data, NAV pipelines, TWR vs MWR, rebalancing, wash sales, OMS vs EMS, FIX sessions, partial fills, stale market data and sanctions screening.
- [Tier 3](#fin-interview-tier3): matching engines, risk latency, reconciliation at scale and settlement failures, including the LUMORA earnings-gap scenario.
- [Finance glossary and cheat sheet](#fin-cheatsheet) and [the ApexWealth & Trade story](#fin-story).
- Chapters: [payment rails](#fin-payments), [double-entry ledgers](#fin-ledger), [risk, fraud, KYC and AML](#fin-compliance), [security master](#fin-security-master), [portfolio accounting and NAV](#fin-portfolio-nav), [rebalancing and risk](#fin-rebalancing-risk), [trading platform anatomy](#fin-trading-anatomy), [matching engines](#fin-matching-engine), [pre-trade risk and settlement](#fin-risk-settlement).
- Related tracks: [Services: idempotency, retries and sagas](#services-resilience), [Messaging: delivery, ordering and idempotency](#messaging-delivery), [System Design: payment ledger design](#sd-interview-tier3/h-q58-design-pulsestream-s-payment-ledger-purchases-creator-payouts-refunds-and-fees-with-double-entry-accounting-and-reconciliation), [Security: PCI scope reduction](#sec-interview-tier3/h-q55-the-pci-dss-assessment-is-in-five-months-vaultpay-s-whole-azure-estate-is-currently-considered-in-scope-how-do-you-reduce-pci-scope), [Databases: concurrency](#db-concurrency).

## Sources

- SEC, T+1 settlement FAQ and Rule 15c6-1 / 15c6-2 adopting release 34-96930: https://www.sec.gov/exams/educationhelpguidesfaqs/t1-faq and https://www.sec.gov/rules/final/2023/34-96930.pdf
- Regulation (EU) 2025/2075 (T+1 under CSDR): https://eur-lex.europa.eu/eli/reg/2025/2075/oj/eng
- HM Treasury, accelerated settlement (T+1): https://www.gov.uk/government/publications/accelerated-settlement-t1
- SEBI circular on optional T+0 settlement (December 2024): https://www.sebi.gov.in/legal/circulars/dec-2024/enhancement-in-the-scope-of-optional-t-0-rolling-settlement-cycle-in-addition-to-the-existing-t-1-settlement-cycle-in-equity-cash-markets_89443.html
- DTCC, equity trade volume and T+1 insights: https://www.dtcc.com/equity-trade-volume-insights
- SEBI FAQ on mutual fund applicable NAV: https://www.sebi.gov.in/sebi_data/faqfiles/sep-2024/1727242783639.pdf
- AMFI, applicable NAV rule from 1 February 2021: https://www.amfiindia.com/Themes/Theme1/downloads/NewRuleonApplicableNAVeffectivefromFebruary12021.pdf
- GIPS standards for firms (2020) and handbook: https://www.gipsstandards.org/wp-content/uploads/2021/03/2020_gips_standards_firms.pdf
- ISO 4217 currency list (SIX): https://www.six-group.com/dam/download/financial-information/data-center/iso-currrency/lists/list-one.xml
- ANNA, ISIN and identifiers: https://anna-web.org/identifiers/
- OpenFIGI: https://openfigi.com/about/figi
- GLEIF, LEI code structure: https://www.gleif.org/en/about-lei/iso-17442-the-lei-code-structure
- FIX Trading Community, FIX Latest and Orchestra repository: https://fixtrading.org/packages/fix-latest-orchestra-repository/
- FINRA Rule 5310, best execution: https://www.finra.org/rules-guidance/rulebooks/finra-rules/5310
- SEC Reg NMS tick size and access fee amendments, fact sheet: https://sec.gov/files/34-101070-fact-sheet.pdf
- Visa and Mastercard dispute guides: https://usa.visa.com/dam/VCOM/global/support-legal/documents/merchants-dispute-management-guidelines.pdf and https://www.mastercard.us/content/dam/mccom/en-us/documents/rules/chargeback-guide.pdf
- EMVCo specifications (3-D Secure): https://www.emvco.com/specifications
- FedNow transaction limit increase: https://www.frbservices.org/news/communications/111225-fednow-transaction-limit-increase
- RBI, authentication mechanisms for digital payments (2025): https://www.rbi.org.in/Scripts/NotificationUser.aspx?Id=12898
- PSR, APP scams reimbursement maximum: https://www.psr.org.uk/ps24-7-app-scams-reimbursement-confirming-max-level/
- CFPB, Synapse Financial Technologies enforcement action: https://www.consumerfinance.gov/enforcement/actions/synapse-financial-technologies-inc/
- AMLA, about the authority: https://www.amla.europa.eu/about-amla_en
- Microsoft Learn, C# floating-point numeric types (`decimal`): https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/builtin-types/floating-point-numeric-types
- Larry Harris, *Trading and Exchanges: Market Microstructure for Practitioners* (Oxford University Press, 2003)
