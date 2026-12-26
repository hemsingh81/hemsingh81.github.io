---
title: Interview bank · Tier 1, ledgers, payments, NAV, order types and security master
track: Finance Domain
date: 2026-12-02
summary: Sixteen basic FinTech and capital markets questions, from debits and credits, decimal money and minor units to card authorisation and settlement, ACH vs card vs UPI, chargebacks, reconciliation, NAV, time-weighted return, order types, time-in-force, the bid-ask spread, ISIN vs ticker, corporate actions, T+1 and KYC vs AML, each with an ApexWealth answer and Chief Risk Officer follow-ups.
---

A customer gives a company 100 dollars to keep. There is more in the drawer now, but is the company richer? And whose money is it?

After this page, you can answer sixteen questions like this one, with a number and with the thing that goes wrong. Try each one aloud before you read the answer.

## Learning objectives

After reading this page, you'll be able to:

- Explain debits, credits and why money needs exact number types
- Describe how a card payment moves from approval to settlement
- Explain NAV and fund returns in plain words
- Compare order types and time-in-force choices
- Identify securities and handle company events safely

## In short

This is part 1 of the Finance Domain interview bank: **Q1–Q16**. It tests whether you know the language of money before you design systems that move it. Most candidates get at least one of them badly wrong. The wrong answer is often the one that later costs a company real money.

The questions cover:

- ledgers and money: debits and credits, why `float` and `double` are banned, and minor units;
- payments: authorisation, capture and settlement, ACH vs card vs UPI, chargebacks and reconciliation;
- asset management: what NAV (the value of a fund) is, and a first look at time-weighted return;
- trading: order types, time-in-force and the bid-ask spread;
- security master (the reference list of instruments) and post-trade: ISIN vs ticker, corporate actions and T+1;
- compliance: KYC (checking who a customer is) vs AML (stopping money laundering).

The story company is **ApexWealth & Trade**. It is a FinTech that runs a wallet and payments app in the US and India. Then it adds a robo-advisor (automatic investing service) with its own funds, then a trading platform.

Every answer uses its systems and its mistakes. **Prakash**, ApexWealth's Chief Risk Officer, asks the follow-up questions. He has attended enough incident reviews to know exactly where junior answers fail.

> **Aha!** In finance interviews, the definition is worth one point and the **failure** is worth three. "Capture moves the money" scores little. This answer scores well: "Capture is a separate call from authorisation. If your retry is not idempotent (safe to repeat), you charge the customer twice. That is exactly what ApexWealth did in week 2."

This page is not investment, tax or legal advice. Amounts are illustrative.

## How to use this tier

### How answers are scored

| What they score | What it sounds like when you get it right |
|---|---|
| **Plain English first** | You can explain the idea to a new engineer with a real number before you use any short form. |
| **Money correctness** | You never lose a cent: exact data types, clear rounding, balanced entries. |
| **Lifecycle thinking** | You know a payment, an order or a trade is a **state machine** (a set of steps), not one event. |
| **Failure realism** | You name what goes wrong in production: duplicates, timeouts, old data, late files. |
| **Regulatory awareness** | You know which rules exist and when they apply, and you say "check this" for things that change often. |

### The answer framework

Use the same five steps for every answer at this level:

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

> **Try this yourself:** answer Prakash's follow-up questions before you read the full answer. If you can handle them, you know the topic. If you cannot, the full answer shows which mechanism you were missing.

---

## Ledgers and money

"A customer adds $100 to her wallet," says Prakash. "What changes for us?"

"We have $100 more in the bank," says the candidate.

"True. And what else?"

"We also owe her $100 more."

The first answer is true, but it shows only one side. Look for the second side in every question about money.

### Q1. Explain debits and credits to an engineer who has never studied accounting.

> **The idea:** Every money movement has two ends: where it came from and where it went. Debit and credit are only the two columns that record those ends.

**Short answer:**
- Double-entry bookkeeping records every movement of money **twice**: where it comes from and where it goes.
- Each record is a **debit** or a **credit**. In every transaction **total debits equal total credits**.
- Debit and credit do not mean "bad" and "good", or "minus" and "plus". They are only the left and right columns.
- Whether a debit increases or decreases an account depends on the account's type. **Assets and expenses** grow with debits ("debit-normal"). **Liabilities, equity and revenue** grow with credits ("credit-normal").
- The whole system depends on one equation: **Assets = Liabilities + Equity**.

**Full answer:**

Think of money like water in tanks joined by pipes. Water never appears or disappears. If the level in one tank changes, the level in another tank must change by the same amount. Double entry is the rule that you always write down **both** ends of the pipe.

Engineers often find the direction confusing. The key is this. For ApexWealth, a customer's wallet balance is **money ApexWealth owes the customer**.

That makes it a **liability** (a debt), and liabilities are credit-normal. So when a customer adds money, ApexWealth **credits** the customer's wallet account. This feels backwards until you remember whose books you are keeping.

| Account type | Examples at ApexWealth | Normal balance | Increased by |
|---|---|---|---|
| Asset | Cash at the partner bank, card settlement receivable | Debit | Debit |
| Liability | Customer wallet balances, payables to merchants | Credit | Credit |
| Equity | Founder capital, retained earnings | Credit | Credit |
| Revenue | Interchange share, FX margin, advisory fees | Credit | Credit |
| Expense | Card processing fees, chargeback losses | Debit | Debit |

**An example with numbers.** In week 2, a US customer adds **$100.00** to their wallet by card. The card fees are **$2.70** (illustrative: interchange $1.90, network fees $0.14, acquirer and gateway share $0.66). Interchange is the fee paid to the card issuer. The acquirer is the merchant's card processor. Two journal entries are recorded.

At capture (when the payment is taken), ApexWealth owes the customer $100 and expects $100 from the card network:

| Account | Debit | Credit |
|---|---|---|
| Card settlement receivable (asset) | $100.00 | |
| Customer wallet (liability) | | $100.00 |
| **Totals** | **$100.00** | **$100.00** |

The next day the acquirer pays the amount after fees into the bank account:

| Account | Debit | Credit |
|---|---|---|
| Cash at partner bank (asset) | $97.30 | |
| Card processing fees (expense) | $2.70 | |
| Card settlement receivable (asset) | | $100.00 |
| **Totals** | **$100.00** | **$100.00** |

The receivable (money owed to ApexWealth) went up by $100 and down by $100, so it is back to zero: the money arrived. The customer can spend $100. ApexWealth has $97.30 more cash and a $2.70 expense. Everything balances.

India works the same way. A UPI (India's instant payment system) top-up of **₹5,000** debits "UPI settlement receivable" by ₹5,000 and credits the customer's wallet by ₹5,000. UPI settles in NPCI's settlement cycles (NPCI is the company that runs UPI), not instantly into ApexWealth's bank account.

So the receivable is cleared when the money reaches the bank.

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

**Why it matters for engineers.** Double entry is the oldest error-checking method in the world. If any posting loses a cent, debits and credits no longer match, and you find out at once. ApexWealth's first wallet stored one `Balance` column that was changed in place.

When a balance was wrong, there was no second record to compare with. [Chapter 2](#fin-ledger) tells that story.

> 🔗 **Deep dive:** the System Design track designs a full double-entry ledger with payouts, refunds and fees, in [Q58 of its Tier 3 bank](#sd-interview-tier3/h-q58-design-pulsestream-s-payment-ledger-purchases-creator-payouts-refunds-and-fees-with-double-entry-accounting-and-reconciliation).

**What great candidates add:**
- The **trial balance**: add every entry for each currency (debits as positive, credits as negative). The result must be zero. A different total is a bug, never a rounding "difference" to remove.
- Entries are **immutable** (never changed). You never edit a posted entry. You post a **reversing entry** (the opposite entry) and then a correct one. The mistake stays visible, and auditors want exactly that.
- One business event can change more than two accounts (the settlement above changed three). "Double" means debits equal credits, not "exactly two lines".

**Red flags:**
- "A debit is money going out."
- "We store the balance and update it."
- Treating the customer's wallet as ApexWealth's asset.

**Interviewer / Chief Risk Officer follow-up:** *Prakash asks: "A customer gets a $30 refund for a top-up. Which accounts move?"*

**Answer:** The original $100 top-up was captured and settled, so the refund reverses part of it. ApexWealth debits the customer's wallet liability by $30 (it now owes the customer less). It credits a "card refunds payable" or settlement account by $30.

That is cleared when the acquirer subtracts the refund from the next payment. Whether the $2.70 fee comes back depends on the processor's contract. So it is a separate line and is never hidden inside another amount.

If the customer had already spent the $100, the refund would make the wallet negative. Your business rule must check this **before** posting.

**Interviewer / Chief Risk Officer follow-up:** *"How would you prove to me, at 9 a.m., that yesterday's books balance?"*

**Answer:** Three checks, all automatic.
1. For each currency, debits equal credits for every journal and for the whole day (the trial balance).
2. The sum of customer wallet balances equals the customer-funds liability account in the general ledger (the company's main books).
3. The customer-funds liability equals the cash really held in the safeguarding or for-benefit-of account (a bank account kept for customers) at the partner bank. Use the bank statement to check.

The first proves the arithmetic. The second proves the detailed ledger matches the general ledger. The third proves the money is really there, and it matters most.

---

### Q2. Why must you never use `float` or `double` for money?

> **The idea:** Computers store `float` and `double` in binary, so most decimal fractions are only close, not exact. Money needs an exact type and rounding that you choose on purpose.

**Short answer:**
- `float` and `double` are **binary** floating-point numbers. They cannot hold most decimal fractions exactly. `0.1` is stored as a value very close to one tenth, but not equal to it.
- Small errors grow across additions, multiplications and repeated rounding. Checks like `total == 0.30` fail.
- For money, use an exact type: **`decimal`** in .NET, or **whole numbers of minor units** (cents, paise). `decimal` is a 96-bit whole number scaled by a power of ten, with 28–29 significant digits, so `0.1` is exact.
- Then round **on purpose**, at fixed points, with a named rounding method.

**Full answer:**

Try to write one third as a decimal. You get 0.3333… and must stop somewhere, so it is never exact. Binary has the same problem with one tenth. A computer using `double` stores 0.1 as about 0.1000000000000000055511151231257827. Usually you do not notice. With many operations, you do.

```csharp
double a = 0.1 + 0.2;
Console.WriteLine(a == 0.3);      // False
Console.WriteLine(a);             // 0.30000000000000004

decimal b = 0.1m + 0.2m;
Console.WriteLine(b == 0.3m);     // True
```

**ApexWealth's $14,000.** In year 1, month 2, the CFO, Seema, found that the general ledger and the sum of customer balances differed by **$14,000**. Nobody had stolen anything. Customer balances were higher than the cash held for customers.

Amit's wallet code used `double`, cut off fees and rounded at every step. There were **8,110,000** affected operations in months 1–2, and the small errors all went in the same direction:

| Source | Operations | Error per operation | Total |
|---|---|---|---|
| Fee truncated by `(long)(fee * 100)` | 410,000 | 1 cent | $4,100.00 |
| Cashback rounded per item, then per order, then on the balance | 6,600,000 | 0.1 cent on average | $6,600.00 |
| USD to INR transfers computed in `double`, rounded on each leg | 1,100,000 | 0.3 cent on average | $3,300.00 |
| **Total** | **8,110,000** | | **$14,000.00** |

Three causes worked together:

1. **Storage error.** `double` cannot hold most decimal fractions. `19.99 * 100` is `1998.9999999999998`, so turning it into a `long` gives 1998 cents, not 1999.
2. **Cutting off instead of rounding.** Cutting off always goes the same way, so the lost cents never cancel each other.
3. **Rounding at every step.** Rounding each middle value, instead of once at the end, adds up the errors. Also, 2.3449999999 rounds to 2.34, while 2.345 rounds to 2.35 (half up) or 2.34 (half even). So the storage error decided the rounding.

The code review and the type system let it pass, because nothing in the code said that money must be `decimal`. That is a failure of the team, not of Amit.

**The rules ApexWealth then adopted:**

| Rule | Why |
|---|---|
| Money is `decimal` in code, and whole minor units or exact types like `DECIMAL(19,4)` in storage | No storage error |
| Round only at set business points (posting, display, statement) | Errors do not add up |
| Name the rounding method every time | `Math.Round` in .NET uses **banker's rounding** (`MidpointRounding.ToEven`) by default, which surprises people |
| When splitting, give out the leftover | $100.00 split three ways is $33.34 + $33.33 + $33.33, never $33.33 × 3 = $99.99 |
| Block `float` and `double` for money with a code analyser rule | The right way becomes the default |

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

> **Watch out!** `decimal` is exact for decimal fractions, but it is **not** precise without limit. Dividing by three still needs rounding. "Use decimal" fixes the storage problem. You still need a clear rounding policy.

**What great candidates add:**
- `decimal` in .NET is **not** the IEEE 754 decimal128 type, and it has no NaN or Infinity. Dividing by zero throws an error, which is what you want for money.
- Prices, exchange (FX) rates and interest rates need **more** decimal places than the currency's minor unit. A share price may have four or more decimals, and an FX rate six or more. Round only when the result becomes an amount of money.
- JSON is a trap: many JavaScript clients read numbers as `double`. Send money as a **string** or as whole minor units, and say so in the API contract.

**Red flags:**
- "`double` is fine if you round to two decimals at the end." (The error happens before the end.)
- "We'll use `float` for speed." (The speed difference does not matter compared with books that do not match.)
- Not knowing which rounding method their language uses by default.

**Interviewer / Chief Risk Officer follow-up:** *Prakash asks: "Seema says $14,000 is under 0.04% of the $38.6 million we hold for customers. Why not just write it off?"*

**Answer:** Because it is not random noise. It is a steady error from three known bugs, all in the same direction, and it grows with volume. Until every balance is rebuilt, we cannot say which customers got too much credit and whether any got too little.

In many places, giving customers too little is a conduct problem (unfair treatment) however small. A write-off also hides the signal: if the next bug is a real leak, we could not see it. The right fix is to correct the code, calculate the affected balances again from the source events.

Then post a correction for each customer with a clear explanation. Keep reconciliation (matching the records) at zero tolerance.

**Interviewer / Chief Risk Officer follow-up:** *"Banker's rounding or half-up? Which would you choose?"*

**Answer:** Whatever the contract, regulation or product terms require. That is the real answer, and it must be written down. If no rule says, banker's rounding (half to even) is often chosen for large numbers of calculated amounts, such as interest.

The reason is that it does not push totals upward. Half-up is common on prices and invoices that customers see, because people expect it. The mistake is to mix them by accident.

That is why every rounding call in ApexWealth's code names its method.

---

### Q3. What are minor units, and how should you store an amount of money?

> **The idea:** Each currency has a smallest unit, such as cents or paise. Store a whole number of those units together with the currency code, because not every currency has two decimals.

**Short answer:**
- A **minor unit** is the smallest unit of a currency: cents for USD, paise for INR.
- **ISO 4217** (the world standard for currency codes) says how many decimal places each currency has. For example: **0 for JPY**, **2 for USD and EUR** (and INR), **3 for KWD and BHD**, and **4 for CLF**.
- Store money as a pair: a **whole number of minor units** and a **three-letter currency code**, for example `(123456, "INR")` for ₹1,234.56.
- Never store an amount without its currency, and never assume two decimal places.

**Full answer:**

A recipe that says "add 2 of sugar" is useless. Two grams? Two cups? An amount of money without a currency and a scale has the same problem.

| Currency | ISO 4217 minor units | Example amount | Stored as |
|---|---|---|---|
| USD | 2 | $1,234.56 | 123456 |
| INR | 2 | ₹1,234.56 | 123456 |
| JPY | 0 | ¥1,234 | 1234 |
| KWD | 3 | KD 1.250 | 1250 |
| CLF | 4 | 1.2500 | 12500 |

123456 means $1,234.56 **or** ₹1,234.56, depending on the currency code. So the code must always travel with the number.

**Why whole numbers?** Adding whole numbers is exact, fast and the same in every language, database and message format. A 64-bit whole number holds about 9.2 × 10^18 minor units, which is far more than any wallet needs.

Take care only with multiplication and division (fees, FX, interest). Do these in `decimal` and then round back to minor units **once**, with a named rounding method.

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

The number of decimals comes from the currency table, never from a fixed value. For example, a stored 1234 is 12.34 in dollars, but 1,234 in yen. The `checked` keyword makes an overflow (number too big) throw an error instead of silently wrapping round. The currency check turns "added dollars to rupees" into a crash instead of a wrong balance.

**Where the number of decimals lives.** Do not write it into the code. Keep a currency reference table loaded from the ISO 4217 list. SIX publishes and changes this list; for example, Bulgaria moved to the euro on 1 January 2026.

Check every incoming amount against it. A JPY amount with decimals is an error, not something to round.

**Other options and when they fit:**

| Option | Good for | Watch out for |
|---|---|---|
| `BIGINT` minor units + `CHAR(3)` currency | Ledgers, wallets, payment amounts | Needs the exponent table to display |
| `DECIMAL(p,s)` exact column + currency | Accounting systems that need parts of a cent, such as fund accounting | Choose the number of decimals on purpose, and use it everywhere |
| `decimal` in .NET code | All arithmetic | Convert to minor units at the boundary |
| `double` or `float` | Nothing involving money | See Q2 |

**What great candidates add:**
- **Prices are not amounts.** A share price of $50.0325, or a fund NAV per unit with four decimals, is not yet money owed. That happens only when you multiply it by a quantity and round. Make price, quantity and amount different types in code.
- Card networks and payment APIs often take minor units already (an amount of 1000 means $10.00). But some APIs take whole units for currencies with no decimals. Read each provider's documents. A JPY integration that multiplies by 100 charges 100 times too much.
- Fractional shares (parts of a share) make **quantity** a decimal too. ApexWealth's crossing engine trades 0.125 shares, so quantity needs its own precision rule, separate from money.

**Red flags:**
- "All currencies have two decimals."
- A column named `amount` with no currency column next to it.
- Converting to `double` "just for display".

**Interviewer / Chief Risk Officer follow-up:** *Prakash asks: "A partner sends us ₹10,00,000 as the string `1000000.005`. What does your API do?"*

**Answer:** It rejects it with a validation error. INR has two minor units, so half a paisa is not a valid amount for a payment instruction. Rounding it silently would mean ApexWealth accepted a different instruction from the one the partner sent.

That makes the books not match and leads to a dispute. (The Indian grouping "10,00,000" is ten lakh, which is one million rupees. The API should take plain digits and leave the grouping to the screen.)

**Interviewer / Chief Risk Officer follow-up:** *"Why not store everything in USD so reports are simple?"*

**Answer:** Because ApexWealth owes Indian customers rupees, not dollars. If you convert when you store, you fix one exchange rate for ever. Then balances move away from what customers are owed when the rate changes. For example, somebody who put in ₹5,000 wants ₹5,000 back, whatever the dollar did.

Store each amount in its **transaction currency**. Convert for reports at a stated rate and time, and record both. The [multi-currency question](#fin-interview-tier2) in Tier 2 shows the entries.

---

## Payments

"What does a hotel do with your card at check-in?" asks Prakash.

"It takes the money," says a candidate.

"And if you leave a day earlier?"

"Then it takes less. So at check-in, it only reserves the money."

A thin answer names the step. A good one also says where the money is at that moment.

### Q4. What is the difference between authorisation, capture, clearing and settlement in a card payment?

> **The idea:** A card payment is a chain of separate steps. First the money is only reserved, and it really moves only at settlement.

**Short answer:**
- **Authorisation** asks the card issuer (the customer's bank) "can this cardholder pay $100?". If yes, it places a **hold** on their available credit. No money moves.
- **Capture** is the merchant saying "I am really taking it". The authorised amount (or less) is sent for payment.
- **Clearing** is when the card networks exchange the final transaction details between acquirer and issuer, usually in batches.
- **Settlement** is the real movement of money: from the issuer to the acquirer through the network. Then from the acquirer to the merchant, **after fees**, usually a day or more later.
- Each step can fail, time out or be repeated on its own.

**Full answer:**

Think of a hotel. At check-in they **authorise** your card for $500 (a hold; your money has not gone anywhere). At checkout they **capture** $380 for what you really used.

The hotel's bank and your bank later **clear** the paperwork and **settle** the money between them. The hotel sees the deposit a day or two later, minus the fee.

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

Times differ by network, region, merchant type and processor contract. Treat these as usual times and check your processor's terms.

**ApexWealth's week 2 crisis.** The top-up service called "authorise", then "capture". When the capture call timed out, the code tried again with a **new** request, without an idempotency key (an ID that lets the processor spot a repeat).

The processor had in fact captured the first one. So the customer was charged $200 for a $100 top-up. In all, **1,180 customers** were charged twice, with **$96,420** of duplicate captures.

Some captures also had no matching wallet credit, because the service crashed between the two steps.

The fix is to treat the payment as a **state machine** where every step is safe to repeat:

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

**Void vs refund.** Before capture you **void** (release the hold). No money moved, and there is usually no fee. After capture you **refund**, which is a new money movement in the other direction. For example, a customer cancels after one minute. With a void, the hold simply disappears. Engineers who refund instead of void pay fees twice and confuse customers with two lines on their statement.

> 🔗 **Deep dive:** the Services track explains how idempotency keys make retries safe in [How an idempotency key works](#services-resilience/h-how-an-idempotency-key-works). [Chapter 1](#fin-payments) goes through the full card lifecycle at ApexWealth.

**What great candidates add:**
- **Separate authorisation and capture** only when you need to. A wallet top-up can use a combined "sale" (both together). Hotels and marketplaces separate them because the final amount is not known yet.
- An authorisation **expires** if it is not captured. The time limit depends on the network and merchant type, so check current network rules. Capturing an old authorisation may be declined or cost a higher fee.
- The **auth code** and the processor's transaction ID are the keys you match on later (Q7). Save them from the first response, before anything else can fail.
- Card data never touches ApexWealth's servers. The processor's hosted fields or tokens (safe stand-ins) keep it outside PCI DSS scope (the card security rules). See the Security track's [PCI scope question](#sec-interview-tier3/h-q55-the-pci-dss-assessment-is-in-five-months-vaultpay-s-whole-azure-estate-is-currently-considered-in-scope-how-do-you-reduce-pci-scope).

**Red flags:**
- "Authorisation moves the money."
- Retrying a capture with a fresh request after a timeout.
- Crediting the wallet on authorisation and never reversing it when the auth expires.

**Interviewer / Chief Risk Officer follow-up:** *Prakash asks: "The capture call times out. Did it succeed or not?"*

**Answer:** You do not know, and the design must accept that. Retry the **same** capture with the **same** idempotency key. If it already succeeded, the processor returns the first result.

If retries keep failing, mark the payment `CaptureUnknown`. Do not add or reverse anything. Find out with a status query to the processor or, if that fails, from the next settlement file.

Never assume it failed and capture again with a new key.

**Interviewer / Chief Risk Officer follow-up:** *"When should the customer's wallet show the $100: at authorisation, capture or settlement?"*

**Answer:** At capture, show it as **pending** or "available with limits". Show it as fully available at settlement or after a delay based on risk. Card money can still be charged back for months (Q6).

A new account that adds money with a new card is the classic fraud pattern. ApexWealth uses holds and an "available balance" that is separate from the ledger balance. This is [Tier 2's question about holds](#fin-interview-tier2).

---

### Q5. Compare ACH, card and UPI payments. What changes in your system design for each?

> **The idea:** The three methods differ in who starts the payment, how fast money moves and whether it can come back. Those differences shape your design.

**Short answer:**
- **Cards** are a **pull** payment: the merchant asks the issuer for money. It is authorised in seconds but settles later, and it can be **charged back** for months.
- **ACH** (US) is a **batch** bank-to-bank network: cheap, slower, settled at set times. Debits can be **returned** days later (for example if there is not enough money), or even later if the customer says they did not allow it.
- **UPI** (India, run by **NPCI**) is a **real-time push** network: the customer approves on their phone with a PIN or fingerprint/face check. The money moves in seconds, all day and all week. It has no chargeback like cards do.
- The design question is **when money is final** and **what can reverse it**.

**Full answer:**

A card payment is like a cheque that the bank approved in advance but can still bounce later. ACH is like a bank instruction processed in the evening batch. UPI is like handing over cash through the phone.

| | Card | ACH | UPI |
|---|---|---|---|
| Who initiates | Merchant pulls | Either: ACH debit pulls, ACH credit pushes | Customer pushes (collect requests are now limited, see below) |
| Speed to confirmation | Seconds (authorisation) | Batch windows; same-day ACH exists | Seconds |
| When funds are final | After settlement, but still disputable | After the return window | Effectively at completion |
| Main reversal risk | Chargebacks, often 120 days or more | Returns, including late "unauthorised" returns | Fraud and mistaken payments, handled by complaint and dispute processes, not chargebacks |
| Typical cost model | Percentage plus fixed fee | Low fixed fee | Zero or very low for most person-to-merchant flows; check current rules |
| Hours | 24/7 | Banking days and windows | 24/7 |

Fees and time windows are illustrative and change often; check the current network or scheme rules.

**What it means for ApexWealth's wallet:**

| Rail | Wallet design rule |
|---|---|
| Card top-up | Add the money on capture, but allow withdrawal only after a delay based on risk, because of chargebacks |
| ACH top-up | Show as pending. Release spending power slowly, or after the return window, depending on the customer's history |
| UPI top-up | Add the money on confirmed success. For an "unknown" status, check the status; never send a new request |

**The UPI traps.** UPI payments can time out or show "pending", especially at busy times. In ApexWealth's year 1 crisis, UPI collect requests (requests for money) timed out with no clear result. Two changes since then matter:

- Secondary reports of NPCI circulars say **person-to-person (P2P) collect requests stopped from 1 October 2025**. From mid-2025, NPCI also limited balance checks and status-check API calls per app, per user, per day. Checking a payment status again and again without pause is no longer acceptable. Wait longer between checks (backoff) and use the scheme's recommended times. Check the current NPCI circulars.
- RBI's 2025 rules on authentication (from 1 April 2026) require two different proofs of identity for domestic digital payments. For payments where the card is not present, one must be dynamic (new each time). A phone's fingerprint or face check is now allowed instead of the UPI PIN for some flows.

**The US real-time option.** FedNow has worked since July 2023. Its network limit is now **$10 million** per payment (since 12 November 2025), but banks may set lower limits. For a wallet, it behaves like UPI: push, instant and final.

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
- "Real-time" and "final" are not the same. Card authorisation is real-time but not final. ACH credit is not real-time but is hard to take back.
- **Push** payments move fraud from chargebacks to **authorised push payment (APP)** scams, where a customer is tricked into sending money. In the UK, for example, firms must refund APP scams over Faster Payments, up to **£85,000** per claim. Rules differ by country.
- ApexWealth's ledger posts in the same way for every payment type. Only the **state machine** and the rules for **when money can be used** differ. Do not build three ledgers.

**Red flags:**
- "ACH is instant once you submit it."
- Treating UPI timeouts as failures and re-sending.
- One availability policy for all rails.

**Interviewer / Chief Risk Officer follow-up:** *Prakash asks: "A new US customer tops up $2,000 by ACH and immediately tries to buy shares. Do we let them?"*

**Answer:** Not the full $2,000 on day 1. The bank can still return the debit. This can be soon, for lack of funds, or much later, as unauthorised. Check the current Nacha rules (the ACH rules) for the exact times.

ApexWealth gives new customers a small instant buying limit, for example $250 (illustrative), covered by its own risk budget. It releases the rest after the return window, or as the customer builds history. If shares are bought with money that is later returned, ApexWealth must sell them and take any loss.

So the limit is a lending decision that Prakash's team owns.

**Interviewer / Chief Risk Officer follow-up:** *"A UPI payment of ₹2,000 shows 'pending' for ten minutes. What does the customer see?"*

**Answer:** "Payment processing, no need to pay again". The ₹2,000 is not added yet, and there is no second pay button. In the background, ApexWealth checks the status with growing waits, within the call limits.

In the end it is either a success or a failure. For success, add the money to the wallet. For failure, tell the customer; if the bank took the money, the scheme's reversal process returns it. Tier 2 has the [full design for an unknown result](#fin-interview-tier2).

---
### Q6. What is a chargeback, and how should a wallet business handle one?

> **The idea:** A chargeback means the customer's bank takes a card payment back. The risk for a wallet is that the money may already be gone.

**Short answer:**
- A **chargeback** is a card payment reversed **by the cardholder's bank**, not by the merchant.
- The cardholder disputes a payment ("I didn't make this", "I never got the goods"). The issuer takes the money back through the card network.
- The merchant (here, ApexWealth) can **contest** it with proof. This step is called **representment**.
- Time limits differ by network and reason. **120 days** is a common starting point, and merchants often get less than 30 days to reply.
- For a wallet, the danger is that the disputed money has usually **already been spent or taken out**, so ApexWealth takes the loss.

**Full answer:**

You sell someone a bike for cash. Three months later, their bank reaches into your cash box and takes the money back, because they say the bike never arrived. You can argue with your receipts, but the money is gone until you win.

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

**ApexWealth's chargeback wave.** Customers who were charged twice in week 2, or whose top-ups were stuck, asked their card banks to dispute the charges. In week 6 of year 1, **640 chargebacks worth $61,800** arrived in one week.

Each had an acquirer fee (illustrative: **$15.00**, so another $9,600). Even worse, some disputed money had already been **spent**. A customer added $100, sent it to a friend and then disputed the card charge.

ApexWealth lost the $100 *and* the fee. Fraud groups that add money with stolen cards and cash it out at once by P2P transfer hit a wallet in the same way. Each chargeback costs the top-up amount, a dispute fee and an hour of operations work.

**The ledger entries.** Suppose a $400 top-up is charged back with a $15 dispute fee (illustrative), and the customer's wallet has only $50 left:

| Account | Debit | Credit |
|---|---|---|
| Customer wallet (liability) | $50.00 | |
| Customer receivable, negative balance recovery (asset) | $350.00 | |
| Dispute fees (expense) | $15.00 | |
| Card settlement receivable or cash | | $415.00 |
| **Totals** | **$415.00** | **$415.00** |

ApexWealth will try to recover the $350. For a fraudster it is almost certainly lost, and later it is written off to a "chargeback losses" expense. Recording it first as a receivable keeps the history honest.

**Controls that really work:**

| Control | What it stops |
|---|---|
| **3-D Secure** (an extra bank check) on card top-ups | Many fraud disputes, because checked payments can move the loss to the issuer, depending on network rules |
| **Delay before funds can be used** for new cards and new accounts | Cashing out before the dispute arrives |
| **Velocity limits** (limits on how often): top-ups per card, cards per account, accounts per device | Card testing and mule rings (groups that move stolen money) |
| **KYC before P2P and withdrawals** | Cashing out without a name |
| **Saving proof at the time** | A weak reply months later |
| **Watching the dispute rate** | Breaking network monitoring programmes, which bring fines and can end card acceptance |

The current published EMV 3-D Secure version is **v2.3.1**; v2.4.0 is a draft. Network monitoring limits change, so check the current rules.

**What great candidates add:**
- **Friendly fraud**: a real customer made the payment but disputes it anyway. Proof that they used the money (wallet history, same device) wins many of these.
- Chargebacks have their own **state machine** with strict deadlines: received, proof due, represented, won, lost, pre-arbitration (the next level of dispute). If you miss a deadline, you lose the case automatically. So the deadline is its own field, with alerts.
- A chargeback **is not a refund**. If ApexWealth also refunds a disputed payment, it pays twice. The dispute process must block refunds on that payment.

**Red flags:**
- "We just refund anyone who complains."
- Allowing a brand-new account to withdraw a full top-up at once.
- Not knowing who initiates a chargeback.

**Interviewer / Chief Risk Officer follow-up:** *Prakash asks: "Our dispute rate jumped from 0.2% to 0.9% this month. What do you look at first?"*

**Answer:** The reason codes and the group of customers. Suppose most are "fraud, not authorised" and come from new accounts and cards first seen in the last 30 days. Then it is a fraud ring.

The response today is tighter velocity limits, 3-D Secure for all of them and longer holds for that group. If the reasons are about "service" from old customers, it is a product or communication problem.

In both cases, I would check how close we are to the network's monitoring limits, because passing them is a crisis of its own.

**Interviewer / Chief Risk Officer follow-up:** *"Why not block all P2P transfers from card-funded balances?"*

**Answer:** It works, but it is crude: it removes a key feature for honest customers. A step-by-step approach gets most of the benefit with less harm. Card money can be transferred after a delay that gets shorter as the account gets older and identity is checked.

Bank money (ACH after its window, UPI) can be transferred sooner. Measure fraud losses and the effect on sign-ups together, and let the numbers set the delay.

---

### Q7. What is reconciliation, and why does a payments company need it every day?

> **The idea:** Your records and other companies' records describe the same money. Reconciliation checks that they agree and follows up every difference.

**Short answer:**
- **Reconciliation** is proving that two separate records of the same money agree, and checking every difference (a **break**).
- For a payments company the core is a **three-way match**: ApexWealth's **own ledger**, the processor's **settlement report** and the **bank statement**.
- Every captured payment should be in the settlement file, and every settlement total should appear as a deposit in the bank.
- Breaks are sorted by type (timing, amount, missing, duplicate), given an owner and tracked by age.
- Without it, money disappears without anyone noticing. That happened to ApexWealth in year 1.

**Full answer:**

It is like checking your own chequebook against your bank statement every month. You wrote what you think happened; the bank wrote what really happened. Where they differ, one of you is wrong, and you need to know which.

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

**ApexWealth's crisis.** In week 2, card money arrived at the partner bank, but some top-ups never reached customer wallets. The capture had succeeded at the processor, but ApexWealth's service crashed before adding the wallet credit. Nobody compared the settlement file with the ledger. So for days the only warning was angry customers.

**One day, worked through.** Pankaj, the operations and reconciliation lead, now runs this every morning:

| Source | Count | Gross | Fees | Net |
|---|---|---|---|---|
| Ledger: captured card top-ups yesterday | 25,000 | $1,250,000.00 | | |
| Settlement file from the processor | 24,980 | $1,249,000.00 | $38,719.00 | $1,210,281.00 |
| Bank statement deposit | 1 | | | $1,210,281.00 |

- **Match 2 (batch level):** the file's net $1,210,281.00 equals the bank deposit. The money arrived.
- **Fee check:** the illustrative contract adds up to 2.30% + $0.40 per payment. The parts are interchange 1.80% + $0.10, network 0.14%, and acquirer and gateway 0.36% + $0.30. That is $2.70 on a $100 top-up. So $1,249,000 × 2.30% + 24,980 × $0.40 = $28,727.00 + $9,992.00 = $38,719.00. The processor charged what the contract says.
- **Match 1 (payment level):** 20 captures in our ledger, worth $1,000.00, are not in the file. They were captured after the processor's daily cut-off time, so they should be in today's file. This is a **timing** break: expected, but tracked until it clears.

If tomorrow's file does not contain them, they become an **old** break and someone investigates. Maybe the capture did not really succeed. Then customers were given money that will never arrive.

**Break types and owners:**

| Break type | Example | Usual cause | Owner |
|---|---|---|---|
| Timing | In ledger today, in file tomorrow | Cut-off differences | Auto-clears; alert if aged |
| Missing in ledger | In file, not in ledger | Crash after capture | Engineering plus operations |
| Missing in file | In ledger, not in file | Capture failed or not sent | Operations with processor |
| Amount | $100.00 vs $10.00 | Minor-unit bug, partial capture | Engineering |
| Duplicate | Twice in file | Double capture | Operations; refund the customer |

> **War story:** reconciliation failures are not only a small-company problem. Synapse was a banking-as-a-service (BaaS) middleman firm. When it went bankrupt in 2024, its ledger did not match the partner banks' records. The CFPB's 2025 court judgment cites a gap of $60–90 million between money held at banks and Synapse's ledger balances. Users waited months for their money.

> 🔗 **Deep dive:** the System Design track's flash-sale case has a short [reconciliation after the Drop](#sd-case-flash-sale/h-deep-dive-9-reconciliation-after-the-drop) section. The Services track treats reconciliation as [the safety net under sagas](#services-resilience/h-step-10-reconciliation-the-safety-net).

**What great candidates add:**
- **Match keys** (the IDs used to match) must be designed from day 1: store the processor's transaction ID and your own payment ID on both sides. Guessing matches by amount and date is a last resort.
- Reconciliation has **zero tolerance** for amounts. Any allowed gap becomes the place where real losses hide.
- It is not only cards. ApexWealth also reconciles UPI settlement reports, ACH return files, custodian positions and, later, broker trade confirmations in the same way. [Chapter 2](#fin-ledger) builds the matching program. Tier 3 covers [reconciliation at scale](#fin-interview-tier3).

**Red flags:**
- "The processor is reliable, so we don't need to check."
- Reconciling totals only, never transactions.
- Breaks with no owner and no age.

**Interviewer / Chief Risk Officer follow-up:** *Prakash asks: "What metric would you put on my dashboard for reconciliation?"*

**Answer:** Three numbers for each payment type. They are the **count and value of open breaks**, the **age of the oldest break**, and the **auto-match rate** (the share matched by software). Value shows the money at risk.

Age shows whether the team is keeping up. A falling auto-match rate is an early warning that a processor changed its file format or our code changed its IDs. For example, yesterday software matched 99 payments of 100, and today only 80. I would add a firm alert if any break above a set value, for example $10,000 (illustrative), is more than one business day old.

**Interviewer / Chief Risk Officer follow-up:** *"If the ledger and the bank disagree, which one is right?"*

**Answer:** Neither one by default. The bank statement is the strongest proof of what money **arrived**, but it does not say who it belongs to. The ledger says who is owed what.

A break means you investigate both: the bank can make errors and reverse them, and the ledger can have bugs. Never force the ledger to match the bank without a reason, because that hides the bug that caused the difference.

---

## Asset management

"What the fund owns, minus what it owes, divided by the units," says a candidate.

"Correct," says Prakash. "And if we forget one fee for a month?"

"Then our price is too high. Everybody who buys in that month pays too much."

A strong answer adds who loses if one number is wrong.

### Q8. What is NAV, and how is it calculated?

> **The idea:** A fund is a shared pot, and NAV is the price of one slice. It's what the fund owns, minus what it owes, divided by the number of units.

**Short answer:**
- **NAV (net asset value)** is what one unit (share) of a fund is worth.
- **NAV per unit = (market value of assets − liabilities, including fees built up so far) ÷ units in issue**. It is calculated at a fixed **valuation point** (time) each dealing day.
- Investors buy and sell units at the NAV. So if it is wrong, some investors pay too much and others get too little.
- Orders received before the **cut-off** get that day's NAV. Later orders get the next day's. This stops people trading on prices they already know.

**Full answer:**

A group of friends own a shared pot of investments. To let someone join or leave fairly, you value everything in the pot at a fixed time, subtract the bills and divide by the number of shares. That price per share is the NAV.

**An example with numbers.** At the 16:00 ET valuation point on day 120 since launch (year 2, month 5), the **Apex Balanced Growth Fund** holds:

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

A customer invests **$10,700** that day before the cut-off. She gets $10,700 ÷ $10.7000 = **1,000 units**. But ApexWealth actually published **$10.7598** that day. So buyers like her got $10,700 ÷ $10.7598 = 994.44 units. The 5.56 missing units, worth $59.49 at the correct price, went to the existing investors.

```mermaid
pie title Apex Balanced Growth Fund assets at the valuation point on day 120
  "US equities" : 15792500
  "Indian equities" : 14000000
  "Corporate notes" : 7980000
  "Cash" : 5140000
  "Dividends receivable" : 12500
```

**Why accruals (fees building up daily) matter.** The fund pays its management fee monthly, but the fee is earned every day. If you ignore it until payment day, NAV is too high for 29 days and then falls on day 30.

So investors who leave early avoid their share of the fee. Adding it daily (0.75% a year on $42.8 million is about $879.45 a day) shares it fairly. ApexWealth's year 2 NAV crisis included exactly this kind of missed accrual.

The fee job stopped silently for 30 days, and by day 120 the missing liability was $26,750. [Chapter 5](#fin-portfolio-nav) goes through it.

**Cut-off and forward pricing** (your order gets a price not yet known). In India, SEBI rules link the NAV for a purchase to a time. It is when the money is **received** in the scheme's account before the cut-off. The cut-off is **3:00 p.m.** for most schemes and **1:30 p.m.** for liquid and overnight funds. It is 3:00 p.m. for redemptions (money taken out).

The SEBI (Mutual Funds) Regulations, 2026 replaced the 1996 rules from 1 April 2026; check the current rules for any change to cut-off times. US mutual funds use a similar forward pricing at the daily valuation point; check the current SEC rules for details.

**What great candidates add:**
- **The valuation point** fixes **which** prices and FX rates are used. If you mix a 4 p.m. share price with a noon FX rate, you create a NAV that never existed. Use one snapshot time and record it with every price.
- NAV is a **pipeline** (a chain of steps), not one formula: trades, corporate actions, prices, FX, accruals, fees, money in and out, checks, approval, publish. Tier 2's [NAV pipeline question](#fin-interview-tier2) designs it.
- **Swing pricing** and anti-dilution levies exist in some markets. They charge trading costs to the investors who cause them. Mention them, but do not design them unless asked.
- In some places the law sets how often to publish. UCITS funds (EU retail funds), for example, must publish prices each time they issue or buy back units, and at least twice a month.

**Red flags:**
- "NAV is the share price on the exchange." (That's an ETF's market price, which can differ from its NAV.)
- Ignoring liabilities and fees built up.
- Using whatever price was newest when the job ran.

**Interviewer / Chief Risk Officer follow-up:** *Prakash asks: "We published NAV $10.7598 but it should have been $10.7000. What now?"*

**Answer:** First measure it: $0.0598 on $10.7000 is 0.56%. Most fund boards and regulators have an **error threshold policy**. Below the threshold, you correct from now on.

Above it, you pay back investors who traded at the wrong price, and possibly the fund itself. The Apex Balanced Growth Fund's threshold is 0.50%, so this error is above it; check each fund's own policy and the regulator's rules for the exact threshold.

Then find every buy and sell at the wrong NAV, calculate each investor's difference, and pay or adjust. Finally, find the root cause and add a control that would have caught it. One example is a check on the daily NAV change against the benchmark (the comparison index).

**Interviewer / Chief Risk Officer follow-up:** *"Why can't customers who invest at 2:55 p.m. get that day's NAV if the money arrives at 3:10?"*

**Answer:** Because in India the rule for purchases depends on when the money is **received**, not when the order is clicked. If the money reaches the scheme after the cut-off, the next day's NAV applies.

This protects existing investors from someone who sees a big market move late in the day and buys at an old price. ApexWealth's app should say this clearly when the customer orders. Its payment flow should also start early enough for UPI money to arrive in time.

---

### Q9. What is a time-weighted return, and why do fund managers use it?

> **The idea:** Customers add and remove money at different times. TWR removes the effect of that timing, so it shows how well the investments did.

**Short answer:**
- A **time-weighted return (TWR)** measures how well the **investments** did. It ignores when investors added or took out money.
- You split the period at each cash movement, and calculate the return of each part. Then **chain-link** (multiply) them: TWR = (1 + r₁) × (1 + r₂) × … − 1.
- Fund managers use it because they do not control when investors add or withdraw money, so those choices should not affect the score for their skill.
- The GIPS standards (global rules for reporting performance) require TWR for composites and pooled funds, except in some cases where MWR is allowed.

**Full answer:**

Think of judging a runner. If someone else decides when the runner carries a heavy bag, you time each part of the race separately and then combine them. You do not blame the runner for the bag.

**An example with numbers.** A customer invests **$10,000** in the Apex Balanced Growth Fund at launch, when the NAV is $10.00. On day 60 the NAV has fallen to $9.50, and she adds **$7,600**. On day 120 the NAV is $10.70.

| Sub-period | Start value | End value before cash flow | Return | Cash flow |
|---|---|---|---|---|
| Day 0 to day 60 | $10,000 | $9,500 | −5.00% | Customer adds $7,600 |
| Day 60 to day 120 | $17,100 | $19,260 | +12.63% | |

TWR = (0.95 × 1.126316) − 1 = **+7.00%**, the same as the NAV's move, $10.70 ÷ $10.00 − 1.

The fund lost 5% and then gained 12.63%. That is +7.00%, however much the customer added. For example, somebody else who adds nothing on day 60 sees the same +7.00%. But her own experience was better, because most of her money went in at the low point, just before the good half.

She put in $17,600 and ended with $19,260, a gain of $1,660. Her personal result is the **money-weighted return (MWR)**: about **12.03%** by Modified Dietz (a simple estimate: $1,660 ÷ ($10,000 + $7,600 × 60/120)).

It is **12.12%** as an exact period IRR (internal rate of return). Both numbers are correct. They answer different questions.

```mermaid
flowchart LR
  S1["Day 0 to 60<br/>10,000 to 9,500<br/>minus 5.00 percent"]
  CF["Cash flow<br/>plus 7,600"]
  S2["Day 60 to 120<br/>17,100 to 19,260<br/>plus 12.63 percent"]
  TWR["TWR<br/>0.95 x 1.126316 minus 1<br/>plus 7.00 percent"]
  S1 --> CF --> S2 --> TWR
```

**What this means for engineers.** To calculate TWR you need the **portfolio's value at every cash movement from outside**. GIPS has required daily handling of these since 1 January 2020. So ApexWealth values every portfolio every day, stores daily returns, and links them for any period a customer asks about.

> **Watch out!** You cannot average the returns of the parts. −5.00% and +12.63% average to +3.82%, but the linked return is +7.00%. And +50% then −50% averages to 0%, but you have lost 25%.

**What great candidates add:**
- Returns are usually **annualised** (restated as a yearly rate) only if the period is longer than a year. A yearly figure for three weeks of results is misleading, and GIPS does not allow it for periods under a year.
- **Fees**: say whether returns are before or after fees. Customers should see returns after fees.
- In the year 2 crisis, customers saw "+12%" while the factsheet said "+7%". Both were right: one was MWR and one was TWR. Tier 2 has the [full TWR vs MWR question](#fin-interview-tier2).

**Red flags:**
- Averaging returns.
- "TWR is the return the customer got."
- Not knowing that a cash movement splits the period.

**Interviewer / Chief Risk Officer follow-up:** *Prakash asks: "A customer complains the factsheet says +7.0% but they've made only $100 on $10,000. Who's right?"*

**Answer:** Both are right. +7.0% is how the fund performed (TWR). This customer invested $10,000 at launch and took out $4,750 (500 units at $9.50) on day 60. So only 500 units, worth $5,350 on day 120, were in the fund for the good half.

Money in was $10,000. Money out was $4,750 + $5,350 = $10,100. That is a $100 gain, about 1.3% by Modified Dietz ($100 ÷ ($10,000 − $4,750 × 0.5) = $100 ÷ $7,625).

Their money-weighted result is low because less of their money was invested in the good period. The fix is the screen, not the maths. Label the numbers ("fund performance" and "your return") and show the customer's money-weighted return and dollar gain or loss on their own page.

**Interviewer / Chief Risk Officer follow-up:** *"What if we only value portfolios monthly?"*

**Answer:** Then a cash movement in the middle of a month falls inside one period, and you must estimate (for example with the Modified Dietz method). The estimate mixes in a money-weighting effect. For a robo-advisor with frequent deposits, that error can be large. Daily valuation is cheap at ApexWealth's size and removes the estimate.

---

## Trading

"A stop at $45 sells my shares at exactly that price," says a candidate.

"And if nobody wants to pay that much?" asks Prakash.

"Then they're sold for less. So the stop promises a start, not a price."

For each order type, say what it promises, and what it doesn't.

### Q10. Explain market, limit, stop and stop-limit orders.

> **The idea:** Each order type trades certainty of filling against certainty of price. A stop order also waits for a trigger before it starts.

**Short answer:**
- A **market order** says "buy or sell now at the best available price". It almost always fills, but the price is not promised.
- A **limit order** says "only at this price or better". The price is promised, but it may never fill.
- A **stop order** waits until the market trades past a **trigger price**, then becomes a market order (often used to limit losses, a stop-loss).
- A **stop-limit** becomes a **limit** order when triggered. So it cannot fill at a very bad price, but it may not fill at all.
- In FIX, OrdType (tag 40) is 1 = Market, 2 = Limit, 3 = Stop, 4 = StopLimit.

**Full answer:**

Think of selling or buying a used car. "I'll take it at whatever you ask" is a market order. "I'll pay $8,000 or less" is a limit order. "If the price of this model falls below $7,000 everywhere, sell mine" is a stop. "…but not for less than $6,800" is a stop-limit.

Use the fictional stock **Lumora Health (LUMORA)**, last traded at **$50.00**:

| Order | Example | What happens | Risk |
|---|---|---|---|
| Market buy | Buy 100 LUMORA at market | Fills at the best ask, for example $50.04 | In a fast market, the price can be far worse |
| Limit buy | Buy 100 LUMORA, limit $49.50 | Waits in the book until someone sells at $49.50 or less | May never fill |
| Stop sell | Sell 100 LUMORA, stop $45.00 | When LUMORA trades at or below $45.00, becomes a market sell | Price jumps: if the next trade is $41.00, the fill may be near that |
| Stop-limit sell | Sell 100, stop $45.00, limit $44.50 | When triggered, becomes a limit sell at $44.50 | If the price jumps to $41.00, it does not fill and the loss keeps growing |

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

**Where the engineering problem is.** The definition is easy. The hard part is **what triggers a stop**. Is it the last trade, the bid or the ask?

On which venue? And is the price fresh? In year 3, ApexWealth's stop orders fired on **old** prices. The engine looked at a saved copy of the last price, and only twice a second.

That is the crisis in [Chapter 8](#fin-matching-engine). A stop engine must know the age and source of every price it reacts to.

**Market orders and risk.** A market order has no price protection by itself. Brokers add **collars** (price limits that turn a market order into a limit order that can still trade at once). They also check buying power, so that a sudden price jump cannot make a customer's account negative.

Tier 3 covers this in detail with the LUMORA earnings jump: see [Tier 3](#fin-interview-tier3) and [Chapter 9](#fin-risk-settlement).

**What great candidates add:**
- **Pegged** orders (OrdType P) follow a reference price such as the midpoint. Exchanges and brokers also offer many special types of their own; check each venue's specification.
- Some exchanges do not accept market or stop orders in some sessions; the **broker** imitates them. ApexWealth's crossing engine handles stops itself, so it owns the trigger logic and its failures.
- For **fractional** shares, limit and market orders may behave differently. ApexWealth matches fractional orders internally and sends only whole shares outside.

**Red flags:**
- "A stop order guarantees the stop price."
- "Market orders are safe for retail because the price is shown on screen."
- Not knowing the difference between a stop and a stop-limit.

**Interviewer / Chief Risk Officer follow-up:** *Prakash asks: "Should we let retail customers place market orders in pre-market sessions?"*

**Answer:** I would turn them into limit orders with a collar, or block them. Pre-market and overnight sessions usually have few orders and wide spreads, so a market order can fill far from the last price.

US shares are moving to 23/5 trading with overnight sessions, so this question now applies to most hours of the day. Many brokers accept only limit orders outside normal hours; check current venue rules for what is allowed.

**Interviewer / Chief Risk Officer follow-up:** *"A customer's stop at $45 filled at $41. They say we failed them. Did we?"*

**Answer:** Probably not, if the price jumped. A stop becomes a market order, and the first price available after $45 may have been $41. I would check that the trigger used a fresh, valid price and that the trade happened quickly after it.

If the trigger was late or used old data, it is our failure and we would pay the customer the difference. In the long term, the fix is to teach customers and to offer stop-limit orders with clear warnings.

---

### Q11. What does time-in-force mean? Explain Day, GTC, IOC, FOK and GTD.

> **The idea:** Time-in-force answers one question: how long should this order stay alive if it can't fill at once?

**Short answer:**
- **Time-in-force (TIF)** says how long an order stays active if it does not fill at once.
- **Day** ends at the end of the trading session.
- **GTC** (good till cancelled) stays until it fills or is cancelled, up to the broker's maximum.
- **IOC** (immediate or cancel) fills what it can right now and cancels the rest.
- **FOK** (fill or kill) fills the whole quantity at once or nothing.
- **GTD** (good till date) ends on a given date.
- In FIX, TimeInForce (tag 59) is 0 = Day, 1 = GTC, 3 = IOC, 4 = FOK, 6 = GTD.

**Full answer:**

Think of a note you leave at a shop. "Today only" is Day. "Until I say stop" is GTC. "If you have it on the shelf now, give me what you have" is IOC. "All 10 or none, right now" is FOK. "Until Friday" is GTD.

A customer wants **1,000 LUMORA at a limit of $50.05**, and only **600** shares are offered at $50.05 or better right now:

| TIF | Result now | Afterwards |
|---|---|---|
| Day | 600 filled | 400 wait in the book until the session ends, then end |
| GTC | 600 filled | 400 wait, over many days, until filled or cancelled |
| IOC | 600 filled | 400 cancelled immediately |
| FOK | Nothing filled | Whole order cancelled |
| GTD (Friday) | 600 filled | 400 wait until Friday's close |

**Where it matters in design:**

| Concern | Detail |
|---|---|
| **Ending jobs** | Day orders must be ended at the close of the session. GTC and GTD orders need a job to end them and a maximum (many brokers limit GTC to a set number of days) |
| **Corporate actions** | An open GTC buy at $470.00 for NorthPeak Industries (NPKIND), trading near $482.00, makes no sense after a 10-for-1 split moves the price to $48.20. Brokers cancel or adjust open orders on the ex-date (the first day without the old rights). ApexWealth's year 2 split crisis had to handle this too |
| **Sessions** | With 23/5 trading and overnight sessions, "Day" needs an exact definition: which session, which time zone, which venue |
| **IOC for routing** | Smart order routers often send IOC orders to take prices at many venues without leaving orders waiting where others can take advantage of them |
| **FOK for odd lots** | ApexWealth's crossing engine uses FOK-like rules for some fractional matches, so a customer never gets 0.37 when they wanted 0.5 of a share |

FIX also defines other values, such as at-the-opening and at-the-close; check the specification and the list each venue supports.

**What great candidates add:**
- TIF affects **order state**. An IOC that partly fills ends as `Canceled` with a `CumQty` (filled quantity) above zero, not as `Filled`. Systems that read "canceled" as "nothing happened" lose fills. Tier 2 covers [partial fills](#fin-interview-tier2).
- **Exchanges may not support every TIF**. The broker often holds GTC orders and sends them again each day as Day orders. That is a job for the ApexWealth OMS, and it can fail at every market open.
- **Minimum quantity** and all-or-none are related but separate fields. Do not use TIF for them.

**Red flags:**
- "IOC and FOK are the same."
- Treating GTC as lasting for ever.
- No plan for open orders across corporate actions.

**Interviewer / Chief Risk Officer follow-up:** *Prakash asks: "We hold 40,000 customer GTC orders overnight. What can go wrong at the next open?"*

**Answer:** Three things. A corporate action may have taken effect overnight, so prices and quantities are wrong unless you adjust or cancel. Sending them all again at the open floods the gateway and hits the venue's rate limits, so you must send them at a controlled pace.

And some orders can now trade at once because the opening price jumped, so they fill immediately. That is correct, but you must check buying power again before sending, because cash and positions changed overnight.

**Interviewer / Chief Risk Officer follow-up:** *"Why would an institution use FOK?"*

**Answer:** When a partial fill is worse than no fill. An example is one side of a hedge (a protective trade) or of a pairs trade (buy one, sell another). Getting only half the shares leaves you exposed to risk.

FOK says "either I am fully in or not at all". The cost is that fewer orders fill, so it is used on purpose, not by default.

---
### Q12. What are the bid, the ask and the spread, and why should an engineer care?

> **The idea:** There's always a price for buying now and a lower price for selling now. The gap between them is a real cost, and your code must pick the right one.

**Short answer:**
- The **bid** is the highest price someone is willing to **pay** now.
- The **ask** (or offer) is the lowest price someone is willing to **sell** at.
- The **spread** is ask − bid, and the **mid** is halfway between them.
- If you buy at once you pay the ask; if you sell at once you get the bid. So the spread is a real trading cost. It grows when there are few orders or prices move a lot.
- Engineers care because order checks, price collars, best-execution checks, stop triggers and portfolio values all depend on which of these prices you use.

**Full answer:**

Think of a money exchange counter at an airport. It buys your dollars at one rate and sells them at a higher one. The gap is how the counter earns money. It is what you lose if you change money and change it straight back.

**An example with numbers.** The order book for **LUMORA** at one moment:

| Bids (buyers) | Quantity | Asks (sellers) | Quantity |
|---|---|---|---|
| $50.00 | 800 | $50.04 | 500 |
| $49.99 | 1,200 | $50.05 | 700 |
| $49.98 | 2,000 | $50.08 | 1,500 |

- Best bid $50.00, best ask $50.04, so the **spread** is $0.04 and the **mid** is $50.02.
- A **market buy of 100** fills at $50.04, which is $0.02 above mid: a cost of $2.00.
- A **market buy of 1,000** takes more than one level: 500 at $50.04 and 500 at $50.05. That is $25,020 + $25,025 = $50,045, an average of **$50.045**. Compared with the mid, that is $0.025 a share, or **$25.00** in total.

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
| Price collar for a market buy | A percentage above the ask | Protects against moving through an almost empty book |
| Measuring how good the trade was | Mid at the time the order arrived | The usual benchmark for slippage (expected price minus actual price) |
| Stop trigger | Last trade, or bid or ask by order type, following the published rules | Customers must know the rule in advance |

In the US, the best bid and ask across all exchanges is the **NBBO**, published by the securities information processors (SIPs). A broker has a best-execution duty, for example under FINRA Rule 5310. It must use "reasonable diligence" (sensible effort) to find the best market for the customer.

So ignoring the spread or sending to a worse price needs a good reason.

**What great candidates add:**
- Spreads get wider at the **market open**, around **news** and in **extended hours**. ApexWealth's rebalancer sold everything at 09:30 and paid the widest spreads of the day (Tier 2's [rebalancing execution question](#fin-interview-tier2)).
- **Depth** matters as much as the best price. A small spread with only 100 shares behind it is not enough for an order of 10,000 shares.
- The 2024 US changes to tick sizes and access fees (half-penny ticks for some stocks) have not started yet; they are due in November 2027. Do not write one-cent ticks into the code. Make tick size a rule for each instrument and date.

**Red flags:**
- Valuing everything at the ask.
- "The spread doesn't matter for small orders." (It matters at every size; it is just smaller.)
- Not knowing what happens when the book is empty on one side.

**Interviewer / Chief Risk Officer follow-up:** *Prakash asks: "The book shows a bid but no asks at all. A customer sends a market buy. What happens?"*

**Answer:** With no sellers, there is nothing to trade with. A simple system would either hang or, worse, trade with the next ask that appears at any price. ApexWealth's rule is that a market order becomes a limit order with a collar based on a reference price.

If there is no valid reference (no ask, old data, halted stock), the order is rejected with a clear reason. The same protection matters in the LUMORA earnings jump in [Tier 3](#fin-interview-tier3).

**Interviewer / Chief Risk Officer follow-up:** *"How would you show a customer the cost of the spread?"*

**Answer:** On the order screen, show the bid, the ask and an estimated cost for their size from the current book. An example is "estimated price $50.045 for 1,000 shares". After the trade, show the average price and the mid at that time.

It is honest, and it reduces complaints when a large market order fills above the last price.

---

## Security master and post-trade

"How does your system find a share?" asks Prakash.

"By its ticker," says a candidate.

"And on the morning when the company gets a new name?"

"Then I need an ID that is ours and never changes. The ticker is only a label with a start and an end date."

### Q13. What is the difference between an ISIN and a ticker, and what should be the primary key for a security?

> **The idea:** A ticker is a nickname that can change or be reused. An ISIN identifies the security, but your own internal ID should be the primary key.

**Short answer:**
- A **ticker** is a short trading symbol, such as LUMORA, that a **venue** gives. It can change (renames, mergers), be **used again** for a different company later, and differ between exchanges.
- An **ISIN** (ISO 6166) is a 12-character ID for the **security itself**. It has a 2-letter country code, a 9-character national number and a check digit (used to catch typing errors). In the US the middle nine characters are the **CUSIP**.
- Neither should be your primary key. Use your **own internal ID** and store ISIN, CUSIP, FIGI, ticker and venue (MIC) as **attributes with start and end dates**.

**Full answer:**

A ticker is like a person's nickname at one club. They may change it, another club may call them something else, and after they leave, a new member can take it. An ISIN is more like a passport number. And your database should give everyone its own membership number that never changes.

| Identifier | What it identifies | Length | Can it change? | Notes |
|---|---|---|---|---|
| Ticker | A listing on a venue | 1–5 characters typically | Yes, and can be reused | Not unique across venues |
| ISIN | The security | 12 | Rarely, but yes (some corporate actions) | Country + 9 characters + check digit; ANNA is the registration authority |
| CUSIP | The security (US and Canada) | 9 | Rarely | 6-character issuer + 2-character issue + check digit |
| FIGI | Security, and down to the listing level | 12 | Designed not to be reused | Open data; looked up through OpenFIGI |
| MIC | The venue (market) | 4 | — | ISO 10383; operating MIC vs segment MIC, such as XNAS |
| LEI | The **issuer** or counterparty, a legal entity | 20 | No | ISO 17442; not a security identifier |

Here is an illustrative ISIN for the fictional NorthPeak Industries: **US98NPK11097**. `US` is the country and `98NPK1109` is the national number (here the CUSIP). `7` is the check digit, calculated with the standard "double-add-double" method. The number itself is made up.

**ApexWealth's year 2 crisis.** The first portfolio system used the **ticker** as the primary key in the holdings, prices and transactions tables. In year 2, month 2, a fictional company, Vindhya Logistics, renamed itself Vindhya Global and changed its ticker from **VINDLG** to **VINDGL**.

The vendor sent prices for VINDGL. So the system created a new security with no history, and the old one stopped getting prices. For **3,100** customers, the app showed that they had "sold" VINDLG and "bought" VINDGL.

Their performance charts broke. Their tax lots (records of each purchase) were created again with the new date, so long-term holdings looked short-term. The fix meant rewriting keys in every table that used the ticker.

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

With this model, a ticker change is one new row in `LISTING` with new `valid_from` and `valid_to` dates. Holdings and history do not move.

> 🔗 **Deep dive:** [Chapter 4](#fin-security-master) builds the full security master. Tier 2 asks the harder [bitemporal question](#fin-interview-tier2) (two kinds of time): what did we **know** about a security, and when?

**What great candidates add:**
- An ISIN identifies the security, but the **same ISIN trades on many venues** in different currencies. Prices belong to the **listing** (ISIN + MIC + currency), not to the ISIN alone.
- Some identifiers are licensed data (CUSIP, for example). Check the licence before you show them in a public API.
- Check the check digits of input. A typing error that still passes the check is rare. One that fails it should be rejected at once.

**Red flags:**
- "Ticker is unique, so it's a fine key."
- Using ISIN as the primary key "because it never changes".
- Confusing LEI (an entity) with ISIN (a security).

**Interviewer / Chief Risk Officer follow-up:** *Prakash asks: "A data vendor sends prices keyed by ticker only. How do you load them safely?"*

**Answer:** Map the ticker to a listing through the `LISTING` table **as it was on the price date**, for the vendor's venue, never as it is today. If the match is unclear (two listings had that ticker on that date) or missing, put the price aside; do not guess.

And ask the vendor to add ISIN or FIGI plus MIC to the feed, because ticker-only feeds will break again at the next rename.

**Interviewer / Chief Risk Officer follow-up:** *"Can an ISIN change?"*

**Answer:** Yes. Some corporate actions, such as some mergers, changes of currency (redenominations) or changes to share classes, create a new ISIN. This happens even for what investors think of as the "same" holding.

That is exactly why the internal ID exists: the corporate action links the old and new identifiers, and the holding's history continues.

---

### Q14. What is a corporate action? Walk me through a stock split and a cash dividend.

> **The idea:** A corporate action is something the company does to its own securities. A split changes the number of shares and the price together, so the value stays the same.

**Short answer:**
- A **corporate action** is an event decided by the company that changes its securities or pays holders. Examples: splits and reverse splits, cash and share dividends, mergers, spin-offs, rights issues, name and ticker changes.
- A **stock split** (for example 10-for-1) multiplies the number of shares by 10 and divides the price by 10, so the holding's **value does not change**.
- A **cash dividend** pays a fixed amount per share to holders on the **record date**. The share price usually falls by about the dividend on the **ex-date**.
- Systems must adjust positions, cost basis (what you paid), open orders and old prices. If not, performance numbers become nonsense.

**Full answer:**

A 10-for-1 split is like cutting a pizza into 10 slices instead of one. You have more slices, but the same amount of pizza.

**The NorthPeak Industries (NPKIND) split.** In year 2, month 2, NPKIND did a **10-for-1** split. Before it, a typical customer held **12 shares at $482.00** = $5,784.00, bought at $400.00 a share.

| | Before the split | After, done correctly | After, ApexWealth's bug (before the open) |
|---|---|---|---|
| Shares | 12 | 120 | 120 (custodian feed updated) |
| Price used | $482.00 | $48.20 | $482.00 (last close, not adjusted) |
| Value | $5,784.00 | $5,784.00 | **$57,840.00** |
| Return shown | | 0% | **+900%** |
| Cost per share | $400.00 | $40.00 | $400.00 (cost basis not adjusted) |

The custodian's position feed applied the split, but ApexWealth's own price and cost-basis tables did not. **50,000** customer portfolios held NPKIND. Before the market opened, the **38,000** with whole shares at the custodian showed +900%.

After it opened, live prices of $48.20 arrived. The **12,000** whose fractional shares were in ApexWealth's own books, never split, showed **−90%** (1.5 shares at $48.20 instead of 15). The rebalancer then treated those 12,000 as much too low in NPKIND and queued buy orders. [Chapter 4](#fin-security-master) tells the story.

**A cash dividend.** LUMORA declares a dividend of **$0.50 per share**. A customer holding 200 shares receives $100.00 on the pay date.

```mermaid
timeline
  title LUMORA cash dividend, key dates
  Announcement : Company declares 0.50 per share
  Ex-date : Buyers from this day do not get the dividend : Price typically drops by about 0.50
  Record date : Holders on the register are entitled
  Pay date : Cash is paid, 200 shares receive 100.00
```

Under US T+1 settlement, the ex-date and the record date usually fall on the same business day for regular dividends. Check the current exchange rules for the exact rules. In the portfolio system, you record the right to the dividend on the ex-date as money **receivable**.

The cash arrives on the pay date. That is why the NAV in Q8 had "dividends receivable" as an asset.

**What each action changes:**

| Action | Positions | Cost basis | Historical prices | Open orders |
|---|---|---|---|---|
| Split 10-for-1 | ×10 | ÷10 per share | ÷10 before ex-date | Cancel or adjust |
| Reverse split 1-for-10 | ÷10, with cash for fractions | ×10 per share | ×10 before ex-date | Cancel or adjust |
| Cash dividend | Unchanged; cash receivable | Unchanged | Adjust for total-return series | Some venues adjust limit prices |
| Ticker change | Unchanged | Unchanged | Unchanged, re-linked | Usually cancelled and re-entered |
| Merger for shares | Old removed, new added at a ratio | Carried over by tax rules | New series starts | Cancelled |

**What great candidates add:**
- There are two kinds of adjusted price history: **split-adjusted** (for charts) and **total-return adjusted** (splits and dividends, for performance). If you use the wrong one, dividends look like losses. Tier 2's [splits and dividends question](#fin-interview-tier2) shows the factors.
- **Voluntary** actions (rights issues, tender offers) need the customer's **choice** before a deadline. That is a workflow, not a calculation.
- Corporate action data comes from several sources that disagree. Production systems compare at least two and send differences to an operations queue.

**Red flags:**
- "A split changes the value of the holding."
- Adjusting positions but not historical prices or cost basis.
- Not knowing what the ex-date is.

**Interviewer / Chief Risk Officer follow-up:** *Prakash asks: "How would you have caught the NPKIND bug before customers saw +900%?"*

**Answer:** A common-sense check on daily returns. Any one-day return of a position above a limit, for example ±40% (illustrative), for a large and often-traded stock is held for review, not published. A second check: when a corporate action is known for an instrument, confirm after the ex-date that quantity × price is about the same before and after.

Both would have stopped the bad numbers at the first portfolio.

**Interviewer / Chief Risk Officer follow-up:** *"Who decides the cost basis after a merger?"*

**Answer:** Tax rules, which differ by country and by type of deal, plus the company's published information on how to divide the cost. ApexWealth's system records the action, applies the split of cost that the tax team sets up, and keeps the original lots traceable.

This is not tax advice. It is a reason to keep cost basis as a rule driven by data, not fixed in code.

---

### Q15. What does T+1 mean, and what changed when the US moved to it?

> **The idea:** A trade is agreed on one day and completed later. With T+1 there is only one business day for all the work in between.

**Short answer:**
- **T+1** means a trade **settles** one business day after the **trade date** (T): the buyer's cash and the seller's securities change hands and ownership becomes final.
- The US moved from T+2 to T+1 on **28 May 2024**, under the changed SEC Rule 15c6-1(a). Canada and Mexico moved one day earlier.
- India has used T+1 for all stocks since **27 January 2023**, with an **optional T+0** for a list of large stocks.
- In the EU, **Regulation (EU) 2025/2075** applies T+1 from **11 October 2027**, and the UK plans the same date.
- The big change was less time for everything after the trade. Allocations, confirmations, affirmations, FX and funding went from two days to one.

**Full answer:**

You agree to buy a car on Monday (the trade). On T+1, Tuesday, you hand over the money and get the keys (settlement). Between the two, both sides must check the papers, arrange the money and make sure the car is really there.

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
| Split a block trade between accounts | Often the next morning | Same day, under Rule 15c6-2 for the trades it covers |
| Confirm and affirm with institutional clients | Next day | As soon as possible, by the end of the trade date |
| Arrange FX for a foreign investor | Two days | Often overnight, with little time in FX market hours |
| Fix a mismatch before settlement | A spare day | Hours |

Rule 15c6-2 requires allocation, confirmation and affirmation on the same day for the trades it covers, or written agreements to do so. DTCC data shows the industry adapted. Affirmation by 9 p.m. on the trade date rose from 88.39% before the move to **94.80%** in April 2026 figures.

Fail rates stayed close to the levels before T+1 (NSCC 2.00% to 2.14%, DTC 2.83% to 3.01%).

**What ApexWealth does.** When a customer sells LUMORA on Monday, the money is **settled** on Tuesday. ApexWealth may let them use it to buy something else at once. But taking the cash out to their bank must wait for settlement.

In India, a sale also settles T+1, unless the stock and broker are on the optional T+0 list. [Chapter 9](#fin-risk-settlement) covers ApexWealth's T+1 failures in year 3, when late allocations caused settlement fails.

**What great candidates add:**
- For cross-border trades, a "business day" depends on holidays in **both** markets. That is why Canada moved on 27 May 2024, a day before the US Memorial Day holiday.
- Faster settlement **reduces the risk that the other side fails** and reduces margin at the clearing house. This is the main reason regulators want it. The cost is in operations: less time to fix errors.
- India's T+0 is **optional and runs alongside T+1**. A system must store the settlement cycle for each trade, not for each market.
- The EU date is law. The UK date is planned: the final UK legal text had not been presented when this was written. Check the current status.

**Red flags:**
- "Settlement is when the order fills."
- "Everyone is on T+1 now." (The EU and UK aren't until October 2027.)
- Letting customers withdraw unsettled sale proceeds.

**Interviewer / Chief Risk Officer follow-up:** *Prakash asks: "Why not just go to T+0 everywhere?"*

**Answer:** Because T+0 means the cash and shares must be ready before the trade. That removes **netting**. Today the clearing house adds up millions of buys and sells, so only the differences move.

Without netting, firms need far more cash and shares set aside in advance, and FX for foreign investors becomes very hard. India offers T+0 as an option for some stocks. No major market has made it required for cash equities, but treat that as something to check, not a fixed law.

**Interviewer / Chief Risk Officer follow-up:** *"What breaks first in our systems when settlement shortens?"*

**Answer:** Anything that runs in batches overnight and expects a second day. Examples are allocation files sent the next morning, a reconciliation that runs after settlement instead of before it, and FX bought the day after a trade.

The fix is to move these to processing during the day, driven by events, with alerts for any trade not affirmed by the deadline.

---

## Compliance

"We've checked the customer's ID, and it's real," says Prakash. "Are we finished?"

"With the first half," says a candidate. "We know who it is. We don't know yet what they'll do with the money."

### Q16. What is the difference between KYC and AML?

> **The idea:** KYC asks who the customer is. AML watches what the customer does with money.

**Short answer:**
- **KYC (know your customer)** is about **who** the customer is. It checks identity when they join (customer identification), and judges their risk (customer due diligence, and **enhanced** due diligence for higher risk). It also keeps that information up to date.
- **AML (anti-money laundering)** is the wider programme to find and report **what customers do** that may be money laundering or funding terrorism. It covers watching transactions, investigating alerts and sending suspicious activity reports to the authorities.
- **Sanctions screening** works next to both: checking customers and payments against government lists, with no minimum amount.
- KYC is the front door. AML is watching the house.

**Full answer:**

Think of security at a bank. KYC is checking ID at the door and noting who the regular visitors are. AML is the cameras that notice when someone starts carrying unusual bags in and out every day. Sanctions screening is the list at the door of people who must not come in at all.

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
| Output | Verified identity, risk rating | Alerts, investigations, reports | Possible matches to review; block or freeze on a true match |
| Typical failure | Accounts used before checks are finished | Too many alerts waiting | Old lists |

**ApexWealth's year 1, month 6 audit.** A partner bank audited ApexWealth and found:
- **3%** of accounts (12,000 of 400,000) had not finished KYC but could still make payments;
- **6,400 AML alerts** had not been reviewed for weeks (the oldest was 41 days old);
- about 18,000 card numbers had leaked into logs;
- a **sanctions list update was never loaded**, because the loading job had been failing silently for 23 days.

Rekha, the head of compliance and MLRO (money laundering reporting officer), had to report the gaps and agree a plan to fix them. [Chapter 3](#fin-compliance) tells the whole story.

**The engineering rules that came from it:**

| Rule | Why |
|---|---|
| What an account may do depends on its KYC **state**: no P2P, withdrawals or trading until `Verified` | The 3% of unchecked accounts cannot move money |
| Alerts have time targets (SLAs), queues and age dashboards | Waiting work is visible before an audit finds it |
| Sanctions list loads are watched: version, time, row count, and all customers checked again after each load | A missed update causes an alert, not a letter from the regulator |
| Every decision is recorded with who, when and why, in storage that shows any change | Auditors can rebuild any case |

Regulators and rules differ by country:
- **US:** FinCEN and the Bank Secrecy Act.
- **India:** the PMLA, with reports to FIU-IND, plus RBI and SEBI directions for the firms they regulate.
- **EU:** the new AML Regulation applies from **10 July 2027**. The new EU authority, AMLA, started its powers on 1 July 2025, and will supervise selected firms directly from 2028.

Check the current rules for limits and deadlines.

**What great candidates add:**
- KYC depends on **risk**. A customer with a $200 wallet and a customer moving $200,000 a month do not need the same checks. The risk rating decides the monitoring limits and how often to check again.
- **Tipping off** (warning a suspect) is a crime in many countries. The system must never tell a customer that they are under investigation or that a report was sent. This affects error messages and support scripts.
- **PEPs** (politically exposed persons, people with public power) are not banned. They need enhanced due diligence.
- Tier 2 asks how to run [sanctions screening at large volume](#fin-interview-tier2) without too many false alarms.

**Red flags:**
- "KYC and AML are the same thing."
- "We do KYC once at signup."
- Letting accounts transact while verification is "in progress".

**Interviewer / Chief Risk Officer follow-up:** *Prakash asks: "We have 6,400 unreviewed AML alerts and one analyst. What do you do this week?"*

**Answer:** Sort by priority. Do not try to do everything alone.
1. Sort by risk. Alerts about high-risk customers, large values, patterns close to sanctions and the most likely laundering patterns ("many people paying in", "money in and out quickly") go first.
2. Look for **bad rules**. If one rule made 2,900 of the alerts and almost none became reports, it is set wrongly. Rekha can approve a documented change and a bulk review of those alerts.
3. Add temporary trained staff with supervision. Tell the regulator or partner bank about the backlog and the plan, because hiding it is worse than having it.

Then fix the cause: better rule settings, better data and a time-target dashboard.

**Interviewer / Chief Risk Officer follow-up:** *"Can we let customers start using the wallet while KYC runs in the background?"*

**Answer:** Only within limits that the regulator and the partner bank accept, and these differ by country and product. A common design is a low-limit level: small top-ups and payments to known merchants, but no P2P, no withdrawals and no trading until checks are done.

The limit must be enforced in the ledger and payment services, not only hidden in the app, so that a direct API call cannot get round it.

---

## Rapid-fire round

Cover the right column with your hand. Say your answer first, then look.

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

- [Tier 2](#fin-interview-tier2): wallets and double-spend, holds, idempotent payment APIs, ledgers, tax lots and bitemporal data. Also NAV pipelines, TWR vs MWR, rebalancing and wash sales. Also OMS vs EMS, FIX sessions, partial fills, stale market data and sanctions screening.
- [Tier 3](#fin-interview-tier3): matching engines, risk latency, reconciliation at scale and settlement failures, including the LUMORA earnings-gap scenario.
- [Finance glossary and cheat sheet](#fin-cheatsheet) and [the ApexWealth & Trade story](#fin-story).
- Chapters: [payment rails](#fin-payments), [double-entry ledgers](#fin-ledger), [risk, fraud, KYC and AML](#fin-compliance) and [security master](#fin-security-master). Also [portfolio accounting and NAV](#fin-portfolio-nav), [rebalancing and risk](#fin-rebalancing-risk) and [trading platform anatomy](#fin-trading-anatomy). Also [matching engines](#fin-matching-engine) and [pre-trade risk and settlement](#fin-risk-settlement).
- Related tracks: [Services: idempotency, retries and sagas](#services-resilience), [Messaging: delivery, ordering and idempotency](#messaging-delivery), [System Design: payment ledger design](#sd-interview-tier3/h-q58-design-pulsestream-s-payment-ledger-purchases-creator-payouts-refunds-and-fees-with-double-entry-accounting-and-reconciliation), [Security: PCI scope reduction](#sec-interview-tier3/h-q55-the-pci-dss-assessment-is-in-five-months-vaultpay-s-whole-azure-estate-is-currently-considered-in-scope-how-do-you-reduce-pci-scope), [Databases: concurrency](#db-concurrency).

## Summary

- Debits equal credits in every transaction, and a customer's wallet is money you owe.
- Use exact number types or minor units, and always keep the currency with the amount.
- Authorisation and capture come before settlement, which is when money moves.
- Reconcile your records with outside records every day.
- Use your own ID for securities, and change quantity and price together in a split.

## Sources

- SEC, T+1 settlement FAQ and Rule 15c6-1 / 15c6-2 adopting release 34-96930: https://www.sec.gov/exams/educationhelpguidesfaqs/t1-faq and https://www.sec.gov/rules/final/2023/34-96930.pdf
- Regulation (EU) 2025/2075 (T+1 under CSDR): https://eur-lex.europa.eu/eli/reg/2025/2075/oj/eng
- HM Treasury, accelerated settlement (T+1): https://www.gov.uk/government/publications/accelerated-settlement-t1
- SEBI circular on optional T+0 settlement (December 2024): https://www.sebi.gov.in/legal/circulars/dec-2024/enhancement-in-the-scope-of-optional-t-0-rolling-settlement-cycle-in-addition-to-the-existing-t-1-settlement-cycle-in-equity-cash-markets_89443.html
- DTCC, comments on T+1 progress (30 May 2024): https://www.dtcc.com/press-releases/2024/dtcc-comments-on-industrys-t1-progress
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
- FedNow transaction limit increase: https://www.frbservices.org/news/press-releases/090525-fednow-transaction-limit-increase
- RBI, authentication mechanisms for digital payments (2025): https://www.rbi.org.in/Scripts/NotificationUser.aspx?Id=12898
- PSR, APP scams reimbursement maximum: https://www.psr.org.uk/ps24-7-app-scams-reimbursement-confirming-max-level/
- CFPB, Synapse Financial Technologies enforcement action: https://www.consumerfinance.gov/enforcement/actions/synapse-financial-technologies-inc/
- AMLA, about the authority: https://www.amla.europa.eu/about-amla_en
- Microsoft Learn, C# floating-point numeric types (`decimal`): https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/builtin-types/floating-point-numeric-types
- Larry Harris, *Trading and Exchanges: Market Microstructure for Practitioners* (Oxford University Press, 2003)
