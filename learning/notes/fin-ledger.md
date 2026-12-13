---
title: Chapter 2 · Double-entry accounting and immutable ledger architecture
track: Finance Domain
date: 2026-12-02
summary: How a $14,000 rounding gap and a $500 double-spend taught ApexWealth to keep money as balanced, append-only journal entries; debits, credits, normal balances and the chart of accounts in plain English; worked entries for top-ups, transfers, fees, refunds and FX; pending, held and available balances; integer minor units, decimal, ISO 4217 exponents, rounding modes and remainder allocation; concurrency and idempotent transfers; event-sourced vs relational ledgers; and a .NET 10 implementation on Azure SQL ledger tables, Azure confidential ledger and immutable Blob Storage.
---

## In short

A **ledger** is a company's memory of money. Get it wrong and nothing else matters: not your payments rails, not your fraud models, not your app.

Five centuries of accounting practice, and every serious FinTech since, have converged on the same design:

1. **Double-entry.** Every movement of money is recorded twice: where it came **from** and where it went **to**. In every transaction, the total of the debits equals the total of the credits. If they don't, the transaction is rejected before it's stored.
2. **Append-only.** Entries are never updated or deleted. A mistake is fixed by posting a **reversal** and then the correct entry, so the history shows both the error and the fix.
3. **Balances are derived.** A balance is the sum of an account's entries. You may cache it for speed, but the cache must always be reproducible from the entries, and you check that it is.
4. **Money is exact.** Amounts are stored as **integer minor units** (cents, paise, fils) with an ISO 4217 currency code, calculated with `decimal`, and rounded **once**, at a known point, with a named rounding mode. Never `double`.
5. **Writes are safe under concurrency and retries.** A balance check and the debit it protects happen under a lock or a version check, and every posting carries an **idempotency key**.

The one fact that surprises engineers most: **a customer's wallet balance is a liability for ApexWealth.** It's money ApexWealth owes the customer. The cash in the bank is the matching asset. If the two don't agree to the cent, something is wrong, and that's exactly what **Padmini Chitnis** finds in month 2.

Key facts to anchor on:

- .NET **`decimal`** is a 128-bit, base-10 type with 28–29 significant digits. It represents 0.1 exactly and has no NaN or Infinity. It is not IEEE 754 decimal128.
- **ISO 4217** says how many minor units each currency has: **JPY 0**, USD and EUR 2, **KWD 3**, BHD 3, CLF 4. The number `1000` means ¥1,000, $10.00 or KWD 1.000, depending on the currency.
- **Azure SQL ledger tables** come in two kinds: **updatable** (history kept) and **append-only** (INSERT only). Database digests can be stored automatically in **immutable Blob Storage** or **Azure confidential ledger**.
- **Azure Managed CCF retired** in November 2024; use **Azure confidential ledger** for tamper-evident digests.

> 🔗 **Deep dive:** where the money comes from (authorisation, capture, settlement, recon files) is [Chapter 1](#fin-payments). Locking, isolation levels and deadlocks in depth are in the Databases track's [concurrency chapter](#db-concurrency). The outbox pattern this chapter relies on is [the dual-write trap and the outbox](#messaging-outbox).

## The financial crisis

### Year 1, month 2, close day 3: Padmini's $14,000

It's 18:40 on a Monday, and the finance corner is the only lit part of the office. Padmini Chitnis turns her monitor towards you: two numbers, side by side, in a spreadsheet she has rebuilt three times since lunch.

"One of these is wrong," she says. "Tell me which before I sign off the month."

Month-end close is when a finance team proves its numbers. For a wallet company, the most important check is simple. Add up every customer's wallet balance: that's what ApexWealth owes its customers. Look at the safeguarding bank account where customer money is kept: that's what ApexWealth holds for them. The two should be equal.

On close day 3 of month 2, Padmini runs the check:

| Item | Amount |
|---|---|
| Sum of `Account.Balance` for all US wallets | $38,614,212.36 |
| Balance of the USD safeguarding bank account (after in-transit items) | $38,600,212.36 |
| **Difference: customer balances exceed cash held** | **$14,000.00** |

Customers are owed $14,000 more than ApexWealth is holding for them. Until it's explained, ApexWealth must cover the gap from its own funds. (Safeguarding rules differ by jurisdiction and licence; **Sudha Kelkar**, head of compliance, checks the current rules for each.) Padmini asks the obvious next question: "Which accounts are wrong?"

Nobody can tell her. `Account.Balance` is a single number per customer, overwritten in place every time money moves. It has been overwritten about 41 million times since launch. There is no record of what any balance was yesterday, let alone why it changed.

A diff against last week's backup would show **which** balances moved, Padmini points out, but not **why**, and every wallet moved for dozens of good reasons. That's the moment the problem stops being a bug and becomes an architecture.

### How fractions of a cent became $14,000

Over the next week, you and **Yogesh Nadkarni**, the backend developer who wrote most of the wallet service, rebuild every balance from the raw gateway, UPI and bank records. Here is the shape of the original code:

```csharp
// Simplified from the month-1 wallet service. Do not copy.
public void ApplyTopUp(Account account, double grossAmount, double feeRate)
{
    double fee = grossAmount * feeRate;                 // 1. binary floating point
    long feeCents = (long)(fee * 100);                  // 2. truncation, not rounding
    double net = grossAmount - feeCents / 100.0;        // 3. back to double
    double cashback = Math.Round(net * 0.015, 2);       // 4. rounded here...
    account.Balance = Math.Round(account.Balance + net + cashback, 2); // 5. ...and again here
}
```

Each line is the kind of code that passes review in thousands of companies. Together they leak money in three ways:

- **Binary floating point can't represent most decimal fractions.** `19.99 * 100` in `double` is `1998.9999999999998`. Cast it to `long` and you get **1998**, not 1999: a cent lost.
- **Truncating instead of rounding** always moves in one direction, so the errors never cancel out.
- **Rounding at every step** instead of once means each customer gets a slightly different answer depending on the order of the steps.

The forensic rebuild breaks the $14,000 down like this:

| Source | Operations affected (months 1–2) | Error per operation | Direction | Total |
|---|---|---|---|---|
| Fee truncated by `(long)(fee * 100)` | 410,000 | 1 cent | Fee under-collected, wallet over-credited | $4,100.00 |
| Cashback rounded per item, then per order, then on the balance | 6,600,000 | 0.1 cent on average | Wallet over-credited | $6,600.00 |
| USD to INR transfers computed in `double`, rounded on each leg | 1,100,000 | 0.3 cent on average | Wallet over-credited | $3,300.00 |
| **Total** | **8,110,000** | | | **$14,000.00** |

```mermaid
pie title Where the 14,000 dollars came from
  "Per-step cashback rounding" : 6600
  "Truncated fee calculation" : 4100
  "FX legs computed in double" : 3300
```

*No single operation was wrong by more than a cent. Eight million of them were wrong by less.*

A cashback example shows the per-step problem. A customer buys three items at $1.15 each, with 1.5% cashback:

| Method | Calculation | Cashback |
|---|---|---|
| Round per item (the month-1 code) | 3 × round(1.15 × 0.015 = 0.01725) = 3 × $0.02 | **$0.06** |
| Round once on the order total | round(3.45 × 0.015 = 0.05175) | **$0.05** |

One cent per order. Across 6.6 million cashback calculations with different baskets, the average bias was about a tenth of a cent, all in the customer's favour.

> **Aha!** Random errors cancel out; **biased** errors pile up. A gap that grows steadily with volume is a bias, not bad luck.

> **Mini-challenge:** is per-item rounding always in the customer's favour? Try three items at **$0.90** each with the same 1.5% cashback.

<details><summary>Answer</summary>

No. Per item, 0.90 × 0.015 = 0.0135 rounds to $0.01, so the basket earns **$0.03**. On the total, 2.70 × 0.015 = 0.0405 rounds to **$0.04**. This customer loses a cent. The direction depends on the prices; month 1's bias favoured customers because of ApexWealth's actual price mix. Either way, it's a bias you can't explain to an auditor. Round once, on the total.

</details>

### The same week: $500 spent twice

On the Wednesday of the same week, Venkatesh's recon flags a customer whose wallet shows **$100.00** but whose two outgoing transfers that day total **$800.00**. The customer started the day with **$500.00**.

The customer had tapped "Send $400" on their phone and, a moment later, "Send $400" on their tablet, to two different recipients. The two requests reached two API instances 6 milliseconds apart. Each one did this:

```csharp
var account = await db.Accounts.FindAsync(accountId);   // reads Balance = 500.00
if (account.Balance >= amount)                            // 500 >= 400, true
{
    account.Balance -= amount;                            // 100.00
    await db.SaveChangesAsync();                          // UPDATE Account SET Balance = 100.00
    await payouts.SendAsync(recipient, amount);
}
```

```mermaid
sequenceDiagram
  participant P as Phone request
  participant T as Tablet request
  participant DB as Azure SQL Database
  participant R as Payout rail
  P->>DB: SELECT Balance, reads 500.00
  T->>DB: SELECT Balance, reads 500.00
  P->>P: 500 is at least 400, approve
  T->>T: 500 is at least 400, approve
  P->>DB: UPDATE Balance = 100.00
  T->>DB: UPDATE Balance = 100.00, overwrites the first update
  P->>R: send 400.00
  T->>R: send 400.00
  Note over DB,R: 800 dollars left a 500 dollar balance, and the row says 100
```

*A classic lost update. Under the default READ COMMITTED isolation, both reads see 500.00, and the second write silently overwrites the first.*

The right outcome was one transfer approved, one rejected for insufficient funds, and a balance of $100.00. Instead, ApexWealth paid out $400.00 it didn't hold. The customer wasn't a fraudster; they were testing whether the app had sent the first transfer. A fraudster would have tapped twenty times.

### Why nobody could audit it

When Padmini asks how the $500 became $100, the honest answer is: "We can't show you." The `Account` table has one row per customer and one `Balance` column. The application log has the API calls, but logs are sampled, rotated after 30 days and not designed as evidence.

```mermaid
timeline
  title Year 1, month 2, the ledger crisis
  section Close day 3
    Monday : Padmini finds customer balances exceed safeguarded cash by 14,000 dollars
    Monday evening : ApexWealth covers the gap from its own funds
  section Same week
    Wednesday : A 500 dollar balance pays out 800 dollars
    Thursday : Yogesh and you start rebuilding balances from gateway and bank records
  section Week after
    Monday : Forensic breakdown explains the full 14,000 dollars
    Wednesday : Design review approves double-entry, append-only, integer minor units
    Friday : Sudha asks for an audit trail that admins cannot edit
```

### The review

You open the design review by putting the month-1 code on the screen and saying what Padmini had already told you privately: "Yogesh wrote this the way almost every tutorial writes it. `double` is the default numeric type in half the examples on the internet. The code review approved it. The type system accepted it. We had no `Money` type, no ledger and no reconciliation. The system allowed it."

Yogesh, to his credit, writes most of the replacement.

The findings:

1. **Amounts were `double`**, converted to and from cents with truncation.
2. **Rounding happened at every step**, with no stated rounding mode.
3. **The balance was the only record.** A mutable column with no history can't be audited, reconciled or corrected.
4. **The balance check and the debit were not atomic.** Two requests could pass the same check.
5. **No idempotency on transfers.** A retried request could post twice (it hadn't happened yet; it would have).
6. **Admins could run `UPDATE Account SET Balance = ...`** from a support tool, with no record of who or why.

The decision: rebuild the wallet on a **double-entry, append-only ledger** with integer minor units, before the robo-advisor launches in year 2 and the ledger starts holding fund units as well as cash.

## How the business actually works

### Debits and credits in plain English

**In plain English:** you never write "money appeared" or "money vanished". You write where it came **from** and where it went **to**, as two equal halves. If the halves don't match, you know at once.

Forget the everyday meanings of "debit" and "credit". In accounting they just mean **left column** and **right column**.

Picture every account as a page in a notebook with a line down the middle. Every transaction writes on at least two pages: something on the **left (debit)** side of one page, and the same total on the **right (credit)** side of another. Money doesn't appear or vanish; it moves from one page to another. That's why the books always balance: for every left, there's an equal right.

Whether a debit makes an account bigger or smaller depends on what kind of account it is:

| Account type | What it means | Normal balance | Increased by | ApexWealth examples |
|---|---|---|---|---|
| **Asset** | What the company owns or is owed | Debit | Debit | Safeguarding bank account, card settlement receivable |
| **Liability** | What the company owes others | Credit | Credit | **Customer wallets**, amounts owed to merchants |
| **Equity** | What's left for the owners | Credit | Credit | Share capital, retained earnings |
| **Revenue** | What the company earned | Credit | Credit | Fee revenue, FX revenue |
| **Expense** | What the company spent | Debit | Debit | Card processing fees, chargeback losses |

The whole system rests on one equation:

**Assets = Liabilities + Equity** (with revenue and expenses flowing into equity over time).

Here's the twist that confuses every engineer once. When ApexWealth receives $100 from a customer, two things happen: its **bank account (an asset) goes up**, and its **customer wallet (a liability) goes up**, because it now owes the customer $100. Asset up is a debit; liability up is a credit. Equal and opposite, so the books balance.

That's also why your own bank "credits" your account when you get paid. Your account is the bank's liability. From the bank's side of the notebook, owing you more is a credit.

> **Aha!** A wallet company that thinks of customer balances as "our money" will make bad decisions about safeguarding, interest and risk. They're debts. The asset that backs them is the cash in the safeguarding account, and the two should match every day.

**The everyday analogy:** a coat-check desk at a wedding. Each coat taken adds a coat to the rail (something held) and a ticket to a guest's pocket (something owed). At midnight, coats must equal tickets; one ticket too many and somebody goes home cold. That's Padmini's check, with coats instead of dollars. Where the analogy breaks: a missing coat has an owner. Money is fungible, so a shortfall belongs to nobody until a ledger lets you trace every movement.

> **Boundary check:** balanced books aren't **correct** books. Double-entry catches mistakes that make one side bigger. It can't catch one made identically on both sides: $40 posted instead of $400 on both lines, the wrong customer credited, a transaction forgotten. None of those shows in a trial balance, which is why the ledger is paired with [reconciliation](#fin-payments/h-reconciliation-proving-the-money-actually-moved) against outside records.

**Edge cases and exceptions:**

- **Contra accounts** carry the opposite normal balance to their family (an allowance for doubtful receivables is an asset with a credit balance). Store `normal_side` per account, as the data model does; never infer it from the GL code.
- **A wallet with a debit balance** means the customer owes ApexWealth, after a chargeback on spent money, say. Finance reports it as a receivable. Flag it; don't hide it.

> **Mini-challenge:** B receives $40.00 from A. A first draft posts "debit B, credit A", because "receiving is a debit". What's wrong, and what does the trial balance say?

<details><summary>Answer</summary>

The sides are swapped. Wallets are liabilities: ApexWealth owes B **more** (a credit to B) and A **less** (a debit to A). The trial balance says nothing, because debits still equal credits; the first anyone hears is two support tickets. That's why postings come from named, unit-tested templates per transaction kind, not from each caller's choice of sides.

</details>

### The chart of accounts

The **chart of accounts** is the list of every account the ledger can post to, each with a number, a type and a normal balance. Customer wallets are a single account in the general ledger, with a **sub-ledger** holding one account per customer underneath.

| Code | Account | Type | Normal | Currency |
|---|---|---|---|---|
| 1010 | Bank: safeguarding USD | Asset | Debit | USD |
| 1015 | Bank: safeguarding INR | Asset | Debit | INR |
| 1100 | Card settlement receivable | Asset | Debit | USD |
| 1110 | UPI settlement receivable | Asset | Debit | INR |
| 1200 | FX position USD | Asset (clearing) | Debit | USD |
| 1210 | FX position INR | Asset (clearing) | Debit | INR |
| 2010 | Customer wallets USD: available (sub-ledger per customer) | Liability | Credit | USD |
| 2011 | Customer wallets USD: pending | Liability | Credit | USD |
| 2020 | Customer wallets INR: available (sub-ledger per customer) | Liability | Credit | INR |
| 2900 | Suspense (unreconciled items) | Liability | Credit | Each currency |
| 3000 | Equity | Equity | Credit | USD |
| 4010 | Fee revenue | Revenue | Credit | Each currency |
| 4020 | FX revenue | Revenue | Credit | Each currency |
| 5010 | Card processing expense | Expense | Debit | USD |
| 5020 | Chargeback losses and fees | Expense | Debit | USD |

Two design rules come with it:

- **An account holds one currency.** "FX position USD" and "FX position INR" are separate accounts. A transaction balances **per currency**, never across currencies.
- **Account codes are stable.** Reports, recon and auditors depend on them. You add accounts; you don't renumber them.

**In plain English:** the chart is the menu of places money may sit. A posting to anything not on the menu is rejected, so "where did the money go?" becomes a lookup, not an investigation.

**The everyday analogy:** a post office sorting frame with one labelled pigeonhole per street. Labels never change, so Tuesday's sorter finds Monday's post where Monday left it; a new street gets a new hole. The **sub-ledger** is a frame within a frame: one hole for 2010, with a small hole per customer inside.

```mermaid
mindmap
  root((ApexWealth chart of accounts))
    Assets
      1010 Bank safeguarding USD
      1015 Bank safeguarding INR
      1100 Card settlement receivable
      1110 UPI settlement receivable
      1200 and 1210 FX positions
    Liabilities
      2010 Customer wallets USD available
      2011 Customer wallets USD pending
      2020 Customer wallets INR available
      2900 Suspense
    Equity
      3000 Equity
    Revenue
      4010 Fee revenue
      4020 FX revenue
    Expenses
      5010 Card processing
      5020 Chargebacks
```

*Every posting in this chapter uses only these accounts. A new product means new accounts, not new columns.*

**A worked example: cashback gets its own account.** In month 1, cashback went straight into `Balance`, so nobody knew what it cost. In the rebuild, you ask Padmini what cashback **is** (a marketing expense), add one account (say **5030 Cashback expense**, an illustrative code), and write one template: debit 5030, credit the customer's 2010 account, rounded once on the order total. A quarter later, one query on 5030 tells Vishwanath what the programme cost.

> **Boundary check:** the chart is a contract with finance and the auditors. Adding an account is cheap; changing what an existing one **means** silently changes every historical report. Whether cashback is an expense or a revenue reduction is accounting policy: you implement it, you don't invent it.

**Edge cases and exceptions:**

- **Suspense (2900) is a parking bay, not a home.** Every item needs an owner and an age; a suspense balance that only grows is a slow-motion $14,000.
- **Sub-ledger and control account must tie.** If the customers' accounts don't sum to the 2010 total, something posted to the control account directly. Forbid that in code.

### Journal vs ledger

Two words that sound the same and aren't:

- The **journal** is the diary. It records each **transaction** in time order: "at 14:02, Customer A sent $40 to Customer B", with all its lines (debit this, credit that).
- The **ledger** is the filing cabinet. It holds the **same lines**, sorted by **account**, so you can see every movement on Customer A's account, or on fee revenue, in one place.

**Posting** is the act of writing a journal transaction's lines to their ledger accounts. In a database, the journal and ledger are usually one table of entries viewed two ways: grouped by transaction, or grouped by account. A **trial balance** lists every account's balance and checks that total debits equal total credits.

```mermaid
flowchart LR
  EV["Business event<br/>P2P transfer of 40 dollars"] --> JT["Journal transaction<br/>one id, kind, time"]
  JT --> L1["Line 1<br/>debit 2010 Customer A, 40.00"]
  JT --> L2["Line 2<br/>credit 2010 Customer B, 40.00"]
  L1 --> LA["Ledger account<br/>Customer A"]
  L2 --> LB["Ledger account<br/>Customer B"]
  LA --> TB["Trial balance<br/>debits equal credits"]
  LB --> TB
  LA --> BAL["Balance projection<br/>Customer A available"]
```

*One event, one journal transaction, two or more lines, each landing in one ledger account.*

**In plain English:** the journal answers "what happened, in order?"; the ledger answers "what happened to **this** account?" Same facts, two indexes.

**The everyday analogy:** a cricket scorebook. The ball-by-ball log is the journal; the batting card is the ledger. At every interval the scorers check that runs off the bat plus extras equal the team total: a trial balance. Where it breaks: a ball touches one batter, but a journal transaction can touch four accounts in two currencies and must balance in **each**.

**A worked example.** A sends B $40.00 (T1), then withdraws $200.00 with the $1.50 fee (T2), as in entries 3 and 4 below. The journal shows T1's two lines, then T2's three. The ledger regroups the same five lines: A has two debits ($40.00 and $201.50), B one credit ($40.00), the bank one credit ($200.00), fee revenue one credit ($1.50). Debits $241.50, credits $241.50. In the database it's one `ledger_entry` table, viewed `GROUP BY transaction_id` or `GROUP BY account_id`.

> **Boundary check:** journal and ledger are **views**, not two stores. Two tables written by two code paths are two truths that can disagree. The legitimate exception is an ERP general ledger fed **summarised** daily postings from your sub-ledger; that hand-off needs its own daily reconciliation.

**Edge cases and exceptions:**

- **"In order" has three meanings:** `posted_at`, `value_date` and `entry_seq`. A top-up posted at 00:03 can carry yesterday's value date, so every report must say which it uses.
- **"One debit, one credit" is a myth.** A fee-bearing withdrawal has three lines, FX four. Code that assumes two breaks on the first fee.

### Every money movement as balanced entries

**In plain English:** every money feature is, underneath, a small recipe of debits and credits. Write each recipe once, test it, and the ledger stays right however often the feature runs.

Here are the movements ApexWealth handles, each as a journal transaction. Read each table as "debits on the left, credits on the right; the totals must match per currency".

#### 1. Card top-up: $100.00, with a $2.70 fee absorbed

The numbers match [Chapter 1](#fin-payments): the customer is charged $100.00, the acquirer settles $97.30 and keeps $2.70 in fees.

| Step | Account | Debit | Credit |
|---|---|---|---|
| Capture | 1100 Card settlement receivable | $100.00 | |
| | 2011 Customer A: pending | | $100.00 |
| Settlement | 1010 Bank: safeguarding USD | $97.30 | |
| | 5010 Card processing expense | $2.70 | |
| | 1100 Card settlement receivable | | $100.00 |
| Release after risk window | 2011 Customer A: pending | $100.00 | |
| | 2010 Customer A: available | | $100.00 |

After all three, the receivable is zero, the customer has $100.00 available, the bank holds $97.30 more, and ApexWealth's expense shows the $2.70 it chose to absorb. Customer balances ($100.00) now exceed the bank increase ($97.30) by $2.70, and ApexWealth must top up the safeguarding account from its own funds by $2.70. That's the cost of absorbing the fee, made visible.

#### 2. UPI top-up: ₹5,000.00

| Step | Account | Debit | Credit |
|---|---|---|---|
| UPI success confirmed | 1110 UPI settlement receivable | ₹5,000.00 | |
| | 2020 Customer C: available | | ₹5,000.00 |
| NPCI settlement cycle | 1015 Bank: safeguarding INR | ₹5,000.00 | |
| | 1110 UPI settlement receivable | | ₹5,000.00 |

UPI is final once it's successful, so the money is available straight away. No fee, assuming zero MDR applies (check the current rules and your PSP contract).

#### 3. Wallet-to-wallet transfer: $40.00 from Customer A to Customer B

| Account | Debit | Credit |
|---|---|---|
| 2010 Customer A: available | $40.00 | |
| 2010 Customer B: available | | $40.00 |

No cash moves. ApexWealth owes A $40 less and B $40 more; total liabilities are unchanged. This is why internal transfers are instant and free: they're just a change in who ApexWealth owes.

#### 4. Withdrawal with a fee: $200.00 out by instant payment, $1.50 fee

| Account | Debit | Credit |
|---|---|---|
| 2010 Customer A: available | $201.50 | |
| 1010 Bank: safeguarding USD | | $200.00 |
| 4010 Fee revenue | | $1.50 |

Three lines, still balanced: $201.50 = $200.00 + $1.50. The fee is revenue the moment the customer's liability is reduced by it.

#### 5. Refund of an unused card top-up: $100.00

The customer asks for their $100 top-up back before spending any of it. ApexWealth refunds the card; the acquirer debits ApexWealth.

| Account | Debit | Credit |
|---|---|---|
| 2010 Customer A: available | $100.00 | |
| 1010 Bank: safeguarding USD | | $100.00 |

The original $2.70 processing fee is usually **not** returned by the acquirer (check your contract), so it stays in 5010 as an expense. The refund is a **new** transaction referencing the original top-up. The original is untouched.

#### 6. Cross-currency transfer: $200.00 from Customer A in the US to Customer C in India

Illustrative rates: mid-market **$1 = ₹84.00**; ApexWealth's customer rate is 1% worse, **₹83.16**. Customer C receives $200.00 × 83.16 = **₹16,632.00**. (Cross-border remittances carry their own licensing, limits and reporting; check the current rules.)

Each currency must balance on its own, so the transaction uses the two FX position accounts as the bridge:

| Currency | Account | Debit | Credit |
|---|---|---|---|
| USD | 2010 Customer A: available | $200.00 | |
| USD | 1200 FX position USD | | $200.00 |
| INR | 1210 FX position INR | ₹16,632.00 | |
| INR | 2020 Customer C: available | | ₹16,632.00 |

USD debits ($200.00) equal USD credits ($200.00). INR debits (₹16,632.00) equal INR credits (₹16,632.00). Balanced.

At the end of the day, ApexWealth's treasury squares the position: it converts $200.00 into rupees at the mid rate, receiving ₹16,800.00, and books the difference as revenue.

| Currency | Account | Debit | Credit |
|---|---|---|---|
| USD | 1200 FX position USD | $200.00 | |
| USD | 1010 Bank: safeguarding USD | | $200.00 |
| INR | 1015 Bank: safeguarding INR | ₹16,800.00 | |
| INR | 1210 FX position INR | | ₹16,800.00 |
| INR | 1210 FX position INR | ₹168.00 | |
| INR | 4020 FX revenue | | ₹168.00 |

Now both FX position accounts are back to zero (USD: $200 credit, $200 debit; INR: ₹16,632 + ₹168 debit, ₹16,800 credit). The spread, **₹168.00** (worth **$2.00** at mid), sits in FX revenue. In real treasury operations the conversion happens at a market rate that differs from the morning's mid, and the difference is an FX gain or loss; the principle is the same.

```mermaid
sequenceDiagram
  participant App as Customer app
  participant API as Transfer API
  participant L as Ledger service
  participant DB as Azure SQL Database
  participant OB as Outbox relay
  App->>API: POST transfer 40.00 USD to Customer B, Idempotency-Key t-19ab
  API->>L: TransferCommand
  L->>DB: begin transaction
  L->>DB: lock both balance rows in account id order
  L->>DB: check A available is at least 40.00
  L->>DB: insert journal transaction and two entries
  L->>DB: update both balance projections, version plus 1
  L->>DB: insert outbox message TransferPosted
  L->>DB: commit
  L-->>API: posted, transaction id
  API-->>App: 201 created
  OB->>DB: read unsent outbox rows
  OB->>OB: publish to Service Bus, MessageId is the transaction id
```

*Check, entries, projections and the outgoing message commit together, or not at all.*

**The everyday analogy:** a restaurant's recipe cards. A new cook doesn't improvise the biryani; product teams order dishes, they don't write recipes.

> **Boundary check:** each recipe holds only under its stated assumptions (fee absorbed, zero MDR, one end-of-day FX square-off). Change an assumption and the recipe changes. The accounting treatment is finance's decision; your job is to make it a named, tested template.

**Edge cases and exceptions:**

- **Chargeback after the money is spent.** A tops up $100.00, sends it all to B, then disputes the card payment. B did nothing wrong and A's wallet is empty, so post **debit 5020, credit 1010** (or a receivable from A, if finance prefers) and open a recovery case. The chargeback can't fail for lack of balance: the money has gone ([Chapter 1](#fin-payments/h-chargebacks-the-customer-s-bank-takes-the-money-back)).
- **Partial refunds** are new transactions referencing the original. Track "refunded so far"; the ledger alone won't stop refunds exceeding the original.
- **The rate moved after the quote.** C must receive the quoted ₹16,632.00. Store the quote (rate, expiry, ID) and post at it; if it expired, re-quote.

### Pending, held and available balances

"What's my balance?" has at least three honest answers, and customers, support staff and regulators each mean a different one:

**In plain English:** some money is on its way in and isn't safe to spend yet; some is promised to a payment on its way out and mustn't be spent twice. Keep both visible, and separate from the money that's truly free.

- **Posted balance:** the sum of all posted entries on the customer's **available** account.
- **Pending:** money on its way **in** that isn't spendable yet, such as a card top-up awaiting settlement. ApexWealth keeps it in a separate **pending** account (2011), so it's never mixed with spendable money.
- **Holds:** money **reserved** for something in flight, such as an outbound instant payment that hasn't been confirmed yet. A hold doesn't move money; it reduces what can be spent.
- **Available to spend** = posted balance − active holds.

A worked example for Customer A, who starts the day with $500.00:

| Time | Event | Posted (2010) | Pending (2011) | Active holds | Available to spend |
|---|---|---|---|---|---|
| 09:00 | Start of day | $500.00 | $0.00 | $0.00 | $500.00 |
| 09:05 | Card top-up of $100 captured | $500.00 | $100.00 | $0.00 | $500.00 |
| 10:30 | Instant withdrawal of $300 requested; hold placed | $500.00 | $100.00 | $300.00 | $200.00 |
| 10:30 | Second request for $300 from another device | $500.00 | $100.00 | $300.00 | $200.00, **rejected** |
| 10:31 | Rail confirms the $300 payment; hold captured into an entry | $200.00 | $100.00 | $0.00 | $200.00 |
| Next day | Top-up settled and released after the risk window | $300.00 | $0.00 | $0.00 | $300.00 |

The second $300 request is rejected because the **hold** from the first one already reduced available funds. That's how holds prevent the double-spend for operations that take seconds or minutes to complete.

```mermaid
stateDiagram-v2
  [*] --> Active: hold placed, available reduced
  Active --> Captured: outcome confirmed, entries posted for the final amount
  Active --> Released: operation cancelled or failed
  Active --> Expired: no outcome before expiry, released automatically
  Active --> Active: amount reduced by partial release
  Captured --> [*]
  Released --> [*]
  Expired --> [*]
```

*A hold always ends one of three ways. "Expired" needs care: if the rail later reports success for an expired hold, the entry is still posted, so set expiries longer than the rail's worst-case confirmation time.*

**The everyday analogy:** hotel check-in. The receptionist blocks an amount on your card: your limit drops at once, but nothing is charged. At checkout they capture the minibar bill and release the rest; if you vanish, the block lapses. Where it breaks: the hotel's block lives at your card issuer, outside its books. ApexWealth's hold lives in the same database as the balance, so the funds check and the hold happen in one transaction. That's what makes it a double-spend defence.

> **Boundary check:** a hold reduces what can be **spent**; it isn't an entry, so the trial balance never sees it and safeguarding uses **posted** balances. It protects only code that checks it: a batch job that ignores holds can still overdraw a wallet. When the rail goes quiet with a hold active, keep it active: the transfer waits in `OutcomeUnknown` (see the state machine below) until a status check gives a definite answer.

**Edge cases and exceptions:**

- **Partial capture.** A $300.00 hold may be captured for less. Post the final amount and release the remainder in the same transaction, so the customer is never charged by both.
- **Many small holds.** Ten in-flight $30.00 payments reduce available funds by $300.00. The check sums **all** active holds; `held_minor` on the balance row keeps that cheap.

### Append-only: reversals, not edits

**In plain English:** once money is written down, it stays written down. A mistake gets a line that cancels it and a line that does it right, so later readers see the whole story.

The rule is absolute: **no UPDATE and no DELETE on journal transactions or entries, ever.** Not by the application, not by support, not by a DBA fixing a bug.

Why so strict? An edit destroys evidence. If an entry can change, the ledger can't prove what was true yesterday, an auditor can't trust it, and a bug that corrupts one entry can corrupt history silently. An accountant with a pen crossed out mistakes and wrote the correction beside them; they never used correcting fluid.

A worked example. A support agent sends $40.00 from Customer A to Customer B. It should have gone to Customer D.

| Txn | Kind | Account | Debit | Credit | Links |
|---|---|---|---|---|---|
| T1 | P2P transfer | 2010 Customer A | $40.00 | | |
| | | 2010 Customer B | | $40.00 | |
| T2 | Reversal | 2010 Customer B | $40.00 | | `reverses = T1` |
| | | 2010 Customer A | | $40.00 | |
| T3 | P2P transfer | 2010 Customer A | $40.00 | | `corrects = T1` |
| | | 2010 Customer D | | $40.00 | |

The net effect: A down $40, B unchanged, D up $40. The history shows the mistake, the reversal and the fix, each with who did it and why. If B had already spent the $40, the reversal can't take B below zero; instead the $40 becomes a **receivable from B** (a recovery case) and ApexWealth credits D from its own funds while it recovers. The ledger records exactly that, too.

Closed accounting periods follow the same idea: once a month is closed, a mistake found later is corrected by entries in the **current** period that reference the old ones. You never reopen a closed month.

> **Watch out!** "Soft delete" (an `is_deleted` flag) is an edit in disguise. So is a "status" column on an entry that can flip from `posted` to `cancelled`. If a value on a posted entry can change, the ledger is mutable.

Where the pen-and-paper analogy breaks: the crossed-out ink is physically still there. In a database, "append-only" is only a promise until something enforces it, which is why ApexWealth uses **append-only ledger tables** (the engine rejects UPDATE and DELETE) and keeps digests outside the database.

```mermaid
flowchart LR
  T1["T1 P2P transfer<br/>A to B, 40.00"] --> T2["T2 Reversal<br/>reverses T1"]
  T2 --> T3["T3 P2P transfer<br/>A to D, 40.00<br/>corrects T1"]
  T1 -.->|"never edited,<br/>never deleted"| KEEP["Audit trail keeps<br/>all three"]
  T2 -.-> KEEP
  T3 -.-> KEEP
```

*The mistake, the undo and the fix: three transactions, each with its own actor and reason.*

> **Boundary check:** append-only stops history being **rewritten**; it doesn't make it **right**. The table also only grows (1.5 million entries a day in year 1, 11 million in year 3, in the story's illustrative figures), so plan date partitioning and archiving from day one. And it's the wrong home for anything that must be erasable, which is why personal data stays out of entries.

**Edge cases and exceptions:**

- **Reversing a reversal.** Support reverses T1 by mistake. Don't delete T2; post T4 reversing T2. Ugly, honest, auditable.
- **Closed periods.** A March error found in May is fixed with May entries that reference March. Restating March, if the error is material, is finance's reporting decision, not a database edit.

### Balance as a projection, and snapshots

**In plain English:** entries are the truth; a stored balance is a running total kept for speed. You keep it, and you regularly re-add the page to prove it hasn't drifted.

If balances are derived from entries, computing one means summing an account's entries. For a customer with 300 entries, that's trivial. For the **fee revenue** account, which gets an entry on every fee, it's millions of rows.

The answer is two kinds of **projection**, both derived, both checkable:

1. **The live balance row** (`account_balance`): one row per account with `posted_minor`, `available_minor` and a `version`, updated **in the same database transaction** as the entries that change it. The transfer handler reads and locks this row to check funds. It's fast, and it's a cache: it must always equal the sum of the entries.
2. **Snapshots** (`balance_snapshot`): the balance as of a given entry sequence number, written at the end of each day. To compute a balance as of any point, start from the last snapshot and add the entries since.

A worked example for Customer A (normal balance: credit):

| Item | Entry seq | Side | Amount | Running balance |
|---|---|---|---|---|
| Snapshot at end of day 14 | 1,000,000 | | | $412.50 |
| Wallet transfer received | 1,000,451 | Credit | $100.00 | $512.50 |
| P2P transfer sent | 1,002,980 | Debit | $40.00 | $472.50 |
| Instant withdrawal fee | 1,003,114 | Debit | $1.50 | $471.00 |
| **Balance now** | | | | **$471.00** |

Every night, a control job recomputes each account as `snapshot + entries since` and compares it with `account_balance`. Any difference is a **P1 incident**: either a bug wrote to the projection without an entry, or someone edited it. With an Azure SQL **updatable ledger table** for `account_balance`, even that edit leaves a tamper-evident history (see the data model section).

**The everyday analogy:** a bank passbook. Each line carries a running balance; when the book fills, the new one opens with "balance brought forward", which is a **snapshot**. Where it breaks: one clerk writes a passbook in obvious order, but a database has many writers, and numbering order isn't always commit order.

> **Boundary check:** a projection is only as trustworthy as the check that compares it with the entries. Switch the nightly job off, or let its alerts be acknowledged rather than closed, and the projection quietly becomes the truth again.

**Edge cases and exceptions:**

- **Sequence order isn't commit order.** `entry_seq` is assigned at **insert**. Transaction Y takes seq 1,000,449 but commits just after midnight; X takes 1,000,450 and commits just before. A midnight snapshot "as of seq 1,000,450" misses Y forever. Start snapshots after a safety lag, and set the boundary below the oldest transaction still open.
- **Sequences have gaps.** `CACHE 1000` skips numbers after a restart, and rollbacks burn numbers. Never assume `entry_seq` is contiguous.

### Money in code: integer minor units and `decimal`

**In plain English:** count money in whole cents (or paise, or yen). Do rate maths in a decimal type that thinks in tens, and turn the answer back into whole units once, with a rounding rule someone chose on purpose.

**The everyday analogy:** a cashier's till holds whole coins only. When a bill works out at $10.004, the cashier applies the shop's rule once and prints a receipt in whole cents. `double` is a cashier who **weighs** the coins instead of counting them: close enough for most customers, a hair out for some. Where it breaks: a till has one currency; a ledger has yen, dollars and dinars, each with a different smallest coin.

#### Why `double` fails

`double` stores numbers in **binary**. Just as 1/3 can't be written exactly in decimal (0.3333...), 1/10 can't be written exactly in binary. So most prices are stored as the nearest binary fraction, and the small errors surface when you multiply, sum or truncate:

| Expression | `double` result | Exact answer | Problem |
|---|---|---|---|
| `0.1 + 0.2` | 0.30000000000000004 | 0.3 | Equality checks fail |
| `(long)(19.99 * 100)` | 1998 | 1999 | Truncation loses a cent |
| `Math.Round(2.675, 2)` | 2.67 | 2.68 (half away from zero) | 2.675 is stored as 2.67499999... |
| `Math.Round(2.675m, 2)` with `decimal` | 2.68 | 2.68 | Correct: `decimal` stores 2.675 exactly |
| Sum of 0.1 ten times | 0.9999999999999999 | 1.0 | Errors accumulate |

#### What to use instead

- **Store** amounts as **integer minor units** (`bigint` in SQL, `long` in C#) plus an **ISO 4217 currency code**. $12.34 is `1234 USD`; ¥1,234 is `1234 JPY`; KWD 1.234 is `1234 KWD`. Integers add, compare and sum exactly, and a `bigint` holds up to about 9.2 quintillion minor units (2^63 − 1), roughly $92 quadrillion in cents.
- **Calculate** with **`decimal`** when you need fractions: fee rates, FX rates, interest. .NET `decimal` is a 128-bit type that stores a 96-bit integer scaled by a power of ten, with **28–29 significant digits**. It represents 0.1 exactly. It has **no NaN or Infinity**, so a division by zero throws instead of quietly producing garbage.
- **Convert** from `decimal` back to minor units **once**, with an explicit rounding mode.

In APIs and messages, send amounts either as integer minor units with the currency, or as a decimal **string** with exactly the currency's number of decimal places (as ISO 20022 does). Never as a JSON number that a client might parse into a float.

#### ISO 4217: how many minor units?

| Currency | Code | Minor units (exponent) | `1000` minor units means |
|---|---|---|---|
| Japanese yen | JPY | **0** | ¥1,000 |
| US dollar | USD | 2 | $10.00 |
| Euro | EUR | 2 | €10.00 |
| Indian rupee | INR | 2 | ₹10.00 |
| Kuwaiti dinar | KWD | **3** | KWD 1.000 |
| Bahraini dinar | BHD | 3 | BHD 1.000 |
| Unidad de Fomento (Chile) | CLF | 4 | CLF 0.1000 |

Take the exponent from the ISO 4217 list (maintained by SIX), not from a hard-coded `* 100`. The list changes: Bulgaria moved to the euro on 1 January 2026, so BGN is now historic. A system that assumes two decimals everywhere will one day credit a yen customer 100 times too much, or a dinar customer 10 times too little.

#### Rounding modes

When an exact result has more decimal places than the currency allows, you must round, and **how** you round is a business decision. The common modes, with the names .NET uses in `MidpointRounding`, applied at two decimal places:

| Mode | .NET name | 2.345 | 2.355 | −2.345 | 2.3451 |
|---|---|---|---|---|---|
| Half away from zero ("school rounding") | `AwayFromZero` | 2.35 | 2.36 | −2.35 | 2.35 |
| Half to even ("banker's rounding") | `ToEven` (the default) | 2.34 | 2.36 | −2.34 | 2.35 |
| Toward zero (truncate) | `ToZero` | 2.34 | 2.35 | −2.34 | 2.34 |
| Down (floor) | `ToNegativeInfinity` | 2.34 | 2.35 | −2.35 | 2.34 |
| Up (ceiling) | `ToPositiveInfinity` | 2.35 | 2.36 | −2.34 | 2.35 |

**Why banker's rounding exists:** half-up always pushes exact halves up, so over many values it adds a bias. Round the ten values 0.005, 0.015, ..., 0.095 (exact sum **$0.50**) to cents:

| Mode | Rounded values | Sum | Bias |
|---|---|---|---|
| Half away from zero | 0.01, 0.02, 0.03, 0.04, 0.05, 0.06, 0.07, 0.08, 0.09, 0.10 | $0.55 | +$0.05 |
| Half to even | 0.00, 0.02, 0.02, 0.04, 0.04, 0.06, 0.06, 0.08, 0.08, 0.10 | $0.50 | $0.00 |

Which mode is "right" depends on the contract, the regulator and the product. Customer-facing fees are often half-up because customers expect it; interest accruals and fund calculations often use half-even to avoid systematic bias; tax rules sometimes specify their own. ApexWealth's rule: **every rounding call names its mode explicitly**, and the mode for each calculation is written in the product specification. `Math.Round(x, 2)` without a mode is a lint error.

#### Where to round

**Round once, at the boundary where an amount becomes a posting.** Calculate everything before that in `decimal` at full precision.

| Calculation | Round where? | Why |
|---|---|---|
| Fee on a top-up | When the fee entry is created | The fee is a posting |
| Cashback on a basket | On the basket total, not per item | One posting per order |
| FX conversion | Once, on the converted amount, after applying the customer rate | Rounding the rate first changes the result |
| Interest accrual | Accrue daily at full precision; round when interest is **paid** | Rounding daily leaks fractions |
| Splitting an amount | Allocate the remainder explicitly | Rounding each share separately loses or invents cents |

```mermaid
flowchart TB
  IN["Inputs as minor units<br/>and decimal rates"] --> CALC["Calculate in decimal<br/>full precision"]
  CALC --> Q1{"Does this amount<br/>become a posting now?"}
  Q1 -->|"no"| CALC
  Q1 -->|"yes"| Q2{"Is it one amount<br/>or a split?"}
  Q2 -->|"one amount"| RND["Round once<br/>with the named mode"]
  Q2 -->|"split"| ALLOC["Allocate with<br/>largest remainder"]
  RND --> POST["Post as integer<br/>minor units"]
  ALLOC --> POST
  POST --> CHK["Check the transaction<br/>balances per currency"]
```

*Rounding is a step with an owner and a mode, not something that happens inside every arithmetic line.*

#### Allocating remainders

Splitting $100.00 three ways gives $33.333... each. Round each share and you post $33.33 three times: **$99.99**. A cent has vanished, and the transaction won't balance. Round up and you invent a cent.

The fix is **allocation by largest remainder**: give everyone the rounded-down share, then hand out the leftover minor units, one each, to the shares with the largest fractional parts (ties broken by a fixed rule, such as list order).

| Amount | Split | Floor shares | Left over | Final shares | Sum |
|---|---|---|---|---|---|
| $100.00 | 3 equal | $33.33, $33.33, $33.33 | 1 cent | **$33.34**, $33.33, $33.33 | $100.00 |
| ₹1,000.00 | 3 equal | ₹333.33 × 3 | 1 paisa | **₹333.34**, ₹333.33, ₹333.33 | ₹1,000.00 |
| ¥1,000 | 3 equal | ¥333 × 3 | ¥1 | **¥334**, ¥333, ¥333 | ¥1,000 |
| KWD 10.000 | 3 equal | KWD 3.333 × 3 | 1 fils | **KWD 3.334**, KWD 3.333, KWD 3.333 | KWD 10.000 |
| $10.00 | 47.5% / 31.25% / 21.25% | $4.75, $3.12, $2.12 (exact $3.125, $2.125) | 1 cent | $4.75, **$3.13**, $2.12 | $10.00 |

In the last row, the second and third shares tie on the fraction (0.5 of a cent each); the tie goes to the earlier share by list order. Whatever tie rule you pick, make it deterministic and document it, because someone will ask why their share got the extra cent. The same method splits a fund's fees across share classes in year 2 ([Chapter 5](#fin-portfolio-nav)).

> **Boundary check:** integer minor units make **storage and addition** exact, not **multiplication by a rate**; that still needs `decimal` and one rounding step. And `decimal` is exact only within 28–29 significant digits: 1 ÷ 3 is still cut off. Exactness comes from rounding in the right place with the right mode, not from a type.

**Edge cases and exceptions:**

- **JSON numbers above 2^53.** JavaScript parses JSON numbers as `double`, exact only up to 9,007,199,254,740,991. Wallets won't get near it in cents, but aggregates and fund units can. Send large totals as strings.
- **SQL Server's `money` type** has four fixed decimal places and can lose precision in multiplication and division. Prefer `bigint` minor units and `decimal(p, s)` rates; check the current docs if you inherit it.
- **Providers don't always follow ISO 4217.** Some processors use a different exponent for a few currencies. Convert at the adapter into your own `Money`, test per currency, and check each provider's current currency table.

### Concurrency: why two $400 transfers can't both pass

The $500 double-spend was a **lost update**: two transactions read the same balance, both decided it was enough, and the second write overwrote the first. There are four standard fixes, and the Databases track explains the locking behind each in its [concurrency chapter](#db-concurrency).

**In plain English:** "is there enough?" and "take it" must be one step nobody can squeeze between. If two requests can both ask before either takes, both hear "yes".

**The everyday analogy:** a library with one copy of a popular book. Two readers see "available" in the catalogue and one is disappointed at the shelf. A sensible library makes you reserve at the desk, where the librarian checks the shelf and writes your name in one motion. The desk is the row lock; the queue behind you is the waiting request. Where it breaks: if two readers each hold one book while waiting for the other's, a library just gets grumpy; a database detects the **deadlock** and kills one, which is what the ordering rule below prevents.

| Approach | How it works | Strengths | Weaknesses | ApexWealth use |
|---|---|---|---|---|
| **Optimistic version check** | Read balance and `version`; write with `WHERE version = @read`; zero rows means retry | No locks held while thinking; great when conflicts are rare | Retries under contention; every writer must check the version | Projections updated by background jobs |
| **Pessimistic row lock** | `SELECT ... WITH (UPDLOCK, ROWLOCK)` inside the transaction, then check and write | The second request waits, then sees the new balance; no retries | Lock wait under contention; deadlock risk if lock order varies | **The transfer handler** |
| **Atomic conditional update** | `UPDATE ... SET available = available - @amt WHERE id = @id AND available >= @amt`; zero rows means insufficient funds | One statement, one round trip | Awkward when the decision needs more than one row or a rule engine | Simple single-account debits |
| **SERIALIZABLE isolation** | The database prevents any anomaly as if transactions ran one at a time | Strongest guarantee | Range locks, more blocking and deadlocks; easy to over-apply | Rarely, for small critical sections |

ApexWealth's transfer handler uses the **pessimistic row lock**, with one rule that prevents deadlocks: **always lock accounts in ascending account-ID order**. If transfer X locks A then B, and transfer Y locks B then A, they can deadlock; if both lock the lower ID first, one simply waits for the other.

```mermaid
sequenceDiagram
  participant P as Phone request, 400.00
  participant T as Tablet request, 400.00
  participant DB as Azure SQL Database
  P->>DB: begin, SELECT balance row WITH UPDLOCK
  DB-->>P: available 500.00, row locked
  T->>DB: begin, SELECT balance row WITH UPDLOCK
  Note over T,DB: waits, the row is locked by the phone request
  P->>DB: insert entries, available becomes 100.00, commit
  DB-->>T: lock granted, available 100.00
  T->>T: 100.00 is less than 400.00, reject
  T->>DB: record rejection with its idempotency key, commit
```

*Same two requests, same 6 ms apart. The lock turns a race into a queue.*

**Hot accounts** need a different answer. Every fee posts a credit to 4010 Fee revenue. If each transfer had to lock fee revenue's balance row, every transfer in the company would queue behind one row. ApexWealth's rules:

- **House accounts** (fee revenue, FX revenue, processing expense) are **append-only with no synchronous balance row**. Nothing checks their balance before posting, so nothing needs to lock it. Their balances are computed from snapshots and entries.
- If a house account does need a live balance (an operating float, say), split it into **N sub-accounts** (`4010-00` to `4010-15`) and pick one by hash, then sum them for reporting.
- **Customer accounts** keep the locked balance row, because a customer's own transfers are rarely concurrent, and when they are, waiting is the correct behaviour.

The general problem of hot rows under bursts is the subject of the [flash-sale case study](#sd-case-flash-sale) in the System Design track.

> **Boundary check:** a row lock protects rows in **one database**, against code that takes it. Shard wallets across databases and one transaction can't cover both sides; you need a hold on the sender's shard, a credit on the recipient's and idempotent saga steps between. Keep locked sections free of network calls: never call the payout rail while holding a balance lock.

**Edge cases and exceptions:**

- **`ORDER BY` doesn't order locks.** `ORDER BY account_id` sorts the **result**; the order locks are taken depends on the plan. That's why the handler below locks the lower ID and then the higher ID in two separate statements ([eliminating deadlocks](#db-concurrency/h-a-systematic-method-for-eliminating-deadlocks)).
- **Row versioning.** Azure SQL Database enables read committed snapshot isolation by default, so a plain `SELECT` returns the last committed version without waiting. The month-1 race needed no help, but this makes it easier; `UPDLOCK` makes the funds check lock and read the current row ([RCSI](#db-concurrency/h-rcsi-and-snapshot-isolation-reading-old-versions)).
- **Every writer follows the order**, including nightly jobs, or they deadlock with live transfers.

> **Mini-challenge:** to "make it faster", a teammate reads the balance without a hint, checks it in C#, then opens a transaction that locks the row and posts. Replay the phone-and-tablet race.

<details><summary>Answer</summary>

Both read $500.00 outside the transaction, both pass, then each locks and posts in turn. The lock serialises the **writes** but not the **decision**, so $800 leaves a $500 balance again (or the `version` check throws a confusing error instead of a clean "insufficient funds"). The check must run against the locked row, inside the transaction; speed comes from keeping that transaction short.

</details>

### Idempotent transfers

**In plain English:** every "move money" request carries a ticket number chosen by the client. Show the ledger the same ticket twice and you get the first answer back, not a second payment.

A client that times out will retry. Without protection, the retry posts a second transfer. The fix from [Chapter 1](#fin-payments) applies inside the ledger too:

1. The client sends an **idempotency key** with the transfer (`t-19ab`).
2. The handler looks up (`customer_id`, `idem_key`) in a `transfer_request` table **with an update lock**, inside the same transaction as the posting. If two retries arrive together, one waits.
3. If a row exists with the same request hash, return the stored result (the same transaction ID, or the same rejection). A different hash is a client error.
4. If not, post the journal transaction and insert the `transfer_request` row **in the same commit**. Either both exist or neither does.

Because the key and the entries commit together, there's no window in which the money moved but the key wasn't recorded. For the general pattern, see [How an idempotency key works](#services-resilience/h-how-an-idempotency-key-works). Downstream, the outbox message carries the journal transaction ID as its `MessageId`, so consumers can de-duplicate too ([Idempotency: making repeats harmless](#messaging-delivery/h-idempotency-making-repeats-harmless)).

**The everyday analogy:** registered post. Come back unsure whether your parcel went, show the receipt, and the clerk says "already sent" instead of taking a second fee. A new parcel without a receipt is a second send, which is right: it's a second intent. Where it breaks: in an app, the key must be created **before** the first attempt and survive retries and restarts, or the retry looks like a new parcel.

**A worked example.** On a train, A's app creates key `t-19ab`, saves it and sends "$40.00 to B". The handler posts T-9001 and records the key in the same commit. The response dies in a tunnel; five seconds later the app retries with `t-19ab`, the handler finds it, the hash matches, and it returns T-9001. One transfer, however often the train forces a retry. (IDs illustrative.)

> **Boundary check:** a key de-duplicates **retries of one intent**, not **two intents**. The phone-and-tablet double-spend was two taps with two keys; only the funds check under a lock stopped it. Keys are also kept for a limited time, so retention must comfortably exceed any client's retry horizon.

**Edge cases and exceptions:**

- **Same key, different body.** The hash differs, so the handler throws `IdempotencyConflictException`. Never return the old result for a new request.
- **Retry while the first is still running.** The `UPDLOCK, HOLDLOCK` read makes the second wait, then find the committed row. Without it, the unique key on `journal_transaction` would be the only, noisy, backstop.
- **Keys are scoped per customer**, which is why the lookup is on (`customer_id`, `idem_key`).

### Event-sourced vs relational ACID ledgers

There are two serious ways to build the ledger store.

**In plain English:** both keep permanent history. A relational ledger keeps the history **of money** in tables one transaction can lock across accounts. Event sourcing keeps a stream of facts **per thing** and replays it. The question is which history must be atomic across accounts.

**The everyday analogy:** a hospital. The controlled-drugs register is strict and columnar: dose out, stock down, signed together. A patient's case notes are a running narrative. Money is the register; each transfer's and dispute's life story is the case notes.

**Relational double-entry with ACID transactions.** Tables for accounts, journal transactions and entries; balance projections updated in the same transaction; constraints and locks enforce the rules. The entries table **is** an immutable event log of money, without calling it one.

**Event sourcing.** Every change is stored as a domain event in a stream per aggregate (per account, or per transfer). State is rebuilt by replaying events; read models are projections built asynchronously. The ledger entries become events such as `FundsHeld`, `TransferPosted`, `TransferReversed`.

| Concern | Relational ACID ledger | Event-sourced ledger |
|---|---|---|
| Balance check before debit | Lock or version-check the balance row in the same transaction | Optimistic concurrency on the account's stream version |
| Multi-account atomicity (A debit and B credit together) | One database transaction | Hard: two streams; needs a single "transaction" stream or a saga with compensation |
| Audit trail | Entries are append-only; plus ledger tables for tamper evidence | Native: the events are the history |
| Ad hoc queries (trial balance, "all fees in March") | SQL over entries | Needs projections built for each question |
| Schema changes | Migrations on entry tables, carefully ([zero-downtime migrations](#db-schema-migrations)) | Event versioning and upcasting |
| Team familiarity | High | Lower; easy to get subtly wrong |
| Best fit | The core money ledger | Workflows around it: transfer lifecycle, disputes, KYC case history |

```mermaid
quadrantChart
  title Ledger designs by audit strength and operational complexity
  x-axis Simple to run --> Complex to run
  y-axis Weak audit trail --> Strong audit trail
  quadrant-1 Strong but costly
  quadrant-2 Sweet spot
  quadrant-3 Avoid for money
  quadrant-4 Costly and weak
  Mutable balance column: [0.1, 0.08]
  Relational append-only entries: [0.35, 0.72]
  Plus Azure SQL ledger tables: [0.42, 0.88]
  Full event sourcing: [0.82, 0.8]
  Balances in a cache only: [0.3, 0.05]
  Private blockchain ledger: [0.92, 0.7]
```

*Month 1's design was bottom-left. The target is top-left: append-only relational entries, made tamper-evident.*

ApexWealth's choice: a **relational, append-only double-entry ledger in Azure SQL Database**, with the transfer **workflow** state (requested, held, posted, reversed) kept as an event history beside it. The two meet in one transaction. That's the pattern most regulated ledgers converge on, and it's what the Design Patterns track's principal interview question about event-sourcing a regulated domain argues ([Q43](#dp-interview-principal/h-q43-himani-needs-a-tamper-evident-history-of-every-credit-limit-change-would-you-event-source-the-credit-domain-in-a-regulated-setting)). The full pattern is in [Pattern: Event Sourcing](#dp-cqrs-event-sourcing/h-pattern-event-sourcing).

**A worked example: one $40 transfer each way.** Relationally: lock both balance rows, check, insert the journal and two entries, update both projections, commit; all or nothing. Event-sourced with a stream per account: append `FundsDebited` to A's stream (expecting version 41), then `FundsCredited` to B's (expecting 17). If the second append fails after the first succeeded, A is debited and B isn't, and you need a compensating event that every consumer understands. That half-done state is the whole trade.

> **Boundary check:** "relational for the ledger" doesn't mean "no events"; ApexWealth still publishes `TransferPosted` through the outbox. Large event-sourced ledgers exist, but they pay with careful stream design and heavy projection engineering. If your team hasn't run one in production, the core ledger is the wrong place to learn.

**Edge cases and exceptions:**

- **Funds checks on a lagging read model.** A projection two seconds behind will approve two $400 transfers from $500. Check against the stream's own version, never a read model.
- **Erasure.** Personal data in immutable events needs crypto-shredding. ApexWealth sidesteps it: entries and events carry IDs only.

## Boundaries, compliance and anti-patterns

### Hard domain rules

**In plain English:** break any one of these and ApexWealth is back in month 2. Each maps to a way money has already been lost, on this page or in the war stories.

1. **Every journal transaction balances per currency**: total debits equal total credits, checked before insert and again nightly.
2. **Entries are immutable.** No UPDATE, no DELETE, no soft delete. Corrections are reversals plus new entries, linked by ID.
3. **An account has one currency and one normal balance.** Cross-currency movements go through FX position accounts.
4. **Amounts are positive integers in minor units**, with the side (debit or credit) carrying the direction. The currency's exponent comes from ISO 4217 data, not code.
5. **Calculate in `decimal`; round once, with a named mode; allocate remainders explicitly.**
6. **Balances are projections.** Any stored balance must equal snapshot plus entries; a mismatch is an incident.
7. **The funds check and the debit are atomic**, under a row lock or version check, with accounts locked in a fixed order.
8. **Every posting has an idempotency key** committed in the same transaction.
9. **Customer liability accounts can't go negative** unless a credit product explicitly allows it.
10. **Every entry records who, why and when**: actor, reason code, posted time and value date.

> **Boundary check:** rule 9 has deliberate exceptions. A credit product allows a negative balance by design (`allow_negative = 1`, approved by risk), and a chargeback on spent money can push a wallet negative because the money has gone. Both are recorded honestly and flagged; what's forbidden is a funds check letting an ordinary wallet go negative.

> **Mini-challenge:** which rule does each proposal break? (a) "Store the fee as a negative credit line." (b) "Add a `corrected_amount` column to `ledger_entry` for support fixes." (c) "Post both FX legs as one transaction that balances at today's rate." (d) "Skip idempotency records for internal transfers; they never time out."

<details><summary>Answer</summary>

(a) Rule 4: amounts are positive and the side carries the direction. (b) Rule 2: a changeable column makes posted entries mutable. (c) Rules 1 and 3: balance **per currency**, through FX position accounts. (d) Rule 8: everything times out eventually, including internal calls during a failover.

</details>

### When to use which architecture

| Situation | Choose | Why |
|---|---|---|
| Core customer money ledger | Relational append-only entries in Azure SQL Database, append-only ledger tables | ACID across accounts, SQL for finance, tamper evidence |
| Live balances for funds checks | `account_balance` projection in the same transaction, as an updatable ledger table | Fast, consistent, with history |
| Very high write volume on house accounts | Append-only entries, balance computed asynchronously, or sharded sub-accounts | Avoids hot rows |
| Transfer, dispute or KYC lifecycle | Event history or a state machine table beside the ledger | Workflow audit without complicating the money model |
| Wallet profiles or read-heavy balance views | A read model, for example in Cosmos DB ([partitioning](#db-cosmos-partitioning)), fed by the outbox | Scale reads; never the source of truth |
| Fast "show balance" in the app | Azure Managed Redis cache of the projection, short TTL | Speed; funds checks always go to SQL |
| External proof the history wasn't altered | Database digests in Azure confidential ledger or immutable Blob | Evidence outside the database's own trust boundary |
| Daily evidence exports for auditors | Immutable Blob Storage with a locked retention policy | WORM records |

> **Boundary check:** every row after the first two is a **copy** or **evidence**, never the truth: decisions that move money read SQL under a lock. And this is sized for millions of entries a day; a small internal ledger needs only the first two rows until a measured problem asks for more.

### Regulatory and risk boundaries

This is not legal, tax or accounting advice; check the current rules with compliance and your auditors.

**In plain English:** regulators care that customer money is kept apart and fully covered, that every movement can be proved years later, and that nobody, your own staff included, can quietly change the record.

- **Safeguarding customer funds.** Wallet and e-money licences in most jurisdictions require customer money to be kept separate from company money and reconciled frequently. The exact rules (frequency, which accounts qualify, what happens to a shortfall) differ between US state licences, India's prepaid instrument rules and others; Sudha owns the mapping. The ledger's job is to make the daily "customer liabilities vs safeguarded cash" check exact and explainable.
- **Audit trail.** Auditors and regulators expect a complete, unalterable record of every movement, with who and why. Append-only entries plus Azure SQL ledger digests stored outside the database give **tamper evidence**: you can prove history wasn't changed, not merely promise it.
- **Record retention.** In year 3, broker-dealer records fall under rules such as SEC 17a-4. Azure immutable Blob Storage has been assessed by Cohasset Associates for **SEC 17a-4(f), FINRA 4511 and CFTC 1.31(c)-(d)**, but only with a **locked** time-based retention policy. Retention periods themselves come from the rules that apply to you; check them.
- **Personal data in an immutable store.** Keep names, addresses and free-text notes **out** of ledger entries. Entries reference a customer ID; personal data lives in a profile store where it can be corrected or erased under data-protection law. Never put a card number or account number in an entry's memo (the subject of [Chapter 3](#fin-compliance)'s audit findings).
- **Admin access.** No human has write access to ledger tables. Corrections go through a maker-checker workflow that posts reversal entries through the same API as everything else.
- **What failure looks like.** The public 2024 collapse of a banking-as-a-service middleware firm, whose ledger didn't reconcile with its partner banks' records (a $60–90 million gap, per the CFPB), is covered in [Chapter 1](#fin-payments)'s war stories. An unreconcilable ledger freezes customers' money.

**The everyday analogy:** a solicitor's client account, kept strictly apart from the firm's own money. "Borrowing" from it until Friday isn't a cash-flow trick; it's a breach, however fast it's repaid.

> **Boundary check:** tamper **evidence** isn't tamper **prevention**. Digests prove after the fact whether history changed, and only if they live where the attacker can't reach. If one administrator controls both the database and the digest store, the proof is circular.

**Edge cases and exceptions:**

- **A locked retention policy can't be shortened**, only extended. Test unlocked; lock when compliance signs off the period (check the current docs).
- **Erasure requests.** Entries stay, because they hold only a customer ID; the profile store handles the person's data, within record-keeping duties Sudha interprets field by field.

## Data model and state machine

### The tables

**In plain English:** two tables hold the truth, and the database refuses to change them. Everything else is a summary of that truth, a reservation, a memory of answered requests or a message waiting to go out.

| Table | One row per | Kind | Rule |
|---|---|---|---|
| `account` | Ledger account (GL code plus, for wallets, a customer) | Reference | One currency, one normal side |
| `journal_transaction` | Business transaction | **Append-only ledger table** | Unique `idempotency_key`; `reverses_id` links corrections |
| `ledger_entry` | Debit or credit line | **Append-only ledger table** | Positive `amount_minor`; per-currency balance checked before insert |
| `account_balance` | Account | **Updatable ledger table** (history kept) | Projection: `posted_minor`, `held_minor`, `version`, `last_entry_seq` |
| `balance_snapshot` | Account per business day | Append-only | Balance as of an entry sequence number |
| `hold` | Reservation | State table with history | Active, captured, released or expired |
| `transfer_request` | Client idempotency key | Insert-only | Stores request hash and outcome |
| `outbox_message` | Event to publish | Insert, then marked sent | Same transaction as the posting |

The core DDL, as a sketch for Azure SQL Database. The `LEDGER = ON` options are the documented shape; check the current docs for ledger-table limitations (some data types and features aren't supported) before you copy it.

```sql
CREATE SCHEMA ledger;
GO
CREATE SEQUENCE ledger.entry_seq AS bigint START WITH 1 INCREMENT BY 1 CACHE 1000;
GO
CREATE TABLE ledger.account (
    account_id      varchar(40)  NOT NULL PRIMARY KEY,   -- e.g. 2010-C000184223
    gl_code         char(4)      NOT NULL,               -- 2010
    customer_id     varchar(32)  NULL,                   -- an ID only, never a name
    currency        char(3)      NOT NULL,               -- ISO 4217
    normal_side     char(1)      NOT NULL CHECK (normal_side IN ('D', 'C')),
    allow_negative  bit          NOT NULL DEFAULT 0,
    opened_at       datetime2(3) NOT NULL
);

CREATE TABLE ledger.journal_transaction (
    transaction_id  uniqueidentifier NOT NULL PRIMARY KEY,
    kind            varchar(40)  NOT NULL,               -- P2P_TRANSFER, CARD_TOPUP_CAPTURE, REVERSAL
    idempotency_key varchar(200) NOT NULL UNIQUE,
    reverses_id     uniqueidentifier NULL,
    actor           varchar(64)  NOT NULL,               -- service or approved maker-checker pair
    reason_code     varchar(40)  NOT NULL,
    value_date      date         NOT NULL,
    posted_at       datetime2(3) NOT NULL
) WITH (LEDGER = ON (APPEND_ONLY = ON));

CREATE TABLE ledger.ledger_entry (
    entry_id        uniqueidentifier NOT NULL PRIMARY KEY,
    transaction_id  uniqueidentifier NOT NULL,
    line_no         smallint     NOT NULL,
    account_id      varchar(40)  NOT NULL,
    side            char(1)      NOT NULL CHECK (side IN ('D', 'C')),
    amount_minor    bigint       NOT NULL CHECK (amount_minor > 0),
    currency        char(3)      NOT NULL,
    entry_seq       bigint       NOT NULL,
    CONSTRAINT uq_entry_line UNIQUE (transaction_id, line_no)
) WITH (LEDGER = ON (APPEND_ONLY = ON));

CREATE TABLE ledger.account_balance (
    account_id      varchar(40)  NOT NULL PRIMARY KEY,
    currency        char(3)      NOT NULL,
    posted_minor    bigint       NOT NULL,   -- in the account's normal direction
    held_minor      bigint       NOT NULL,
    last_entry_seq  bigint       NOT NULL,
    version         int          NOT NULL
) WITH (SYSTEM_VERSIONING = ON (HISTORY_TABLE = ledger.account_balance_history), LEDGER = ON);
```

An append-only ledger table rejects UPDATE and DELETE outright. The updatable ledger table for `account_balance` allows updates, but every old version lands in the history table and in the ledger's hash chain, so even a privileged edit is detectable.

```mermaid
erDiagram
  ACCOUNT ||--o{ LEDGER_ENTRY : "receives"
  JOURNAL_TRANSACTION ||--|{ LEDGER_ENTRY : "has two or more"
  JOURNAL_TRANSACTION |o--o| JOURNAL_TRANSACTION : "reverses"
  ACCOUNT ||--|| ACCOUNT_BALANCE : "projected into"
  ACCOUNT ||--o{ BALANCE_SNAPSHOT : "snapshotted daily"
  ACCOUNT ||--o{ HOLD : "reserved by"
  TRANSFER_REQUEST |o--o| JOURNAL_TRANSACTION : "resulted in"
  JOURNAL_TRANSACTION ||--o{ OUTBOX_MESSAGE : "announced by"
  ACCOUNT {
    string account_id PK
    string gl_code
    string currency
    string normal_side
  }
  JOURNAL_TRANSACTION {
    uuid transaction_id PK
    string kind
    string idempotency_key UK
    uuid reverses_id
    date value_date
  }
  LEDGER_ENTRY {
    uuid entry_id PK
    uuid transaction_id FK
    string account_id FK
    string side
    bigint amount_minor
    bigint entry_seq
  }
  ACCOUNT_BALANCE {
    string account_id PK
    bigint posted_minor
    bigint held_minor
    int version
  }
  HOLD {
    uuid hold_id PK
    string account_id FK
    bigint amount_minor
    string state
    datetime expires_at
  }
```

*Entries are the truth. Everything with a `version` or a `state` is a projection or a workflow, and can be rebuilt or audited from the truth.*

**The everyday analogy:** a railway. The record of what actually departed is never changed: the entries. Departure boards are projections, seat reservations are holds, "you already bought this ticket" is `transfer_request`, and the platform announcement is the outbox. Where it breaks: a wrong board makes you miss a train; a wrong `account_balance` approves money that isn't there, so it lives in the same transaction as the entries.

**A worked example.** One $40.00 transfer with key `t-19ab` writes, in one commit: one `journal_transaction` row (T-9001), two `ledger_entry` rows (debit A and credit B, 4,000 USD minor units each), two `account_balance` updates (each `version` + 1, with the engine adding the old versions to the history table), one `outbox_message` and one `transfer_request`. If any statement fails, none of it exists.

> **Boundary check:** ledger tables make tampering **detectable**, not impossible, and they have limits. You can't convert an existing table into a ledger table in place (create a new one and copy), you can't switch ledger off once on, some data types and features aren't supported, and hashing adds write overhead. Read the current limitations before committing.

**Edge cases and exceptions:**

- **Dropping a ledger table doesn't erase it**; dropped ledger tables are kept for verification (check the current docs). Change schemas by add, migrate, retire ([zero-downtime migrations](#db-schema-migrations)).
- **The unique key is the last line of defence.** If the handler's lock were bypassed, `journal_transaction.idempotency_key` would still reject a duplicate.

> **Mini-challenge:** a DBA with `db_owner` rights runs `UPDATE ledger.account_balance SET posted_minor = posted_minor + 10000` for one customer. It succeeds. What notices?

<details><summary>Answer</summary>

The nightly **projection check** (control query 2) finds the balance no longer equals its entries. Because `account_balance` is an **updatable ledger table**, the old version and the change are in the history and the hash chain. If the DBA also tampered with that, **digest verification** (query 4) against Azure confidential ledger fails. The ledger can't stop the update, but it can't be hidden; removing the write access is what stops it.

</details>

### The transfer state machine

An internal wallet-to-wallet transfer posts in one step. A withdrawal to a bank goes through a hold first, because the rail's answer takes time ([Chapter 1](#fin-payments)).

```mermaid
stateDiagram-v2
  [*] --> Received: command with idempotency key
  Received --> Rejected: validation failed or insufficient funds
  Received --> Posted: internal transfer, entries committed
  Received --> FundsHeld: external withdrawal, hold placed
  FundsHeld --> SentToRail: payment instruction sent
  SentToRail --> Posted: rail confirms, hold captured into entries
  SentToRail --> OutcomeUnknown: rail times out
  OutcomeUnknown --> Posted: status check confirms success
  OutcomeUnknown --> Released: status check confirms failure
  SentToRail --> Released: rail rejects, hold released
  Posted --> Reversed: reversal transaction posted
  Rejected --> [*]
  Released --> [*]
  Posted --> [*]
  Reversed --> [*]
```

*`Posted` is the only state with ledger entries. `Reversed` adds a second transaction; it never removes the first.*

**In plain English:** naming every state means each transfer is always somewhere known, including "we asked the bank and it hasn't answered".

**The everyday analogy:** a patient's hospital journey: admitted, in theatre, in recovery, discharged. Nobody is "sort of in theatre"; if the scanner breaks, the patient is "awaiting rescan", not lost between wards. `OutcomeUnknown` is that named state for money.

**A worked example.** The $300.00 withdrawal from the holds table: at 10:30:00 it's held (available drops to $200.00); at 10:30:01 it's `SentToRail`; at 10:30:31 the rail times out and it's `OutcomeUnknown`, with no entries; at 10:40 a status check confirms success, entries post and the hold is captured. (Illustrative times; real rails differ, see [Chapter 1](#fin-payments/h-bank-rails-how-money-moves-without-a-card).)

> **Boundary check:** the machine says **which** transitions are legal, not **when**. Without timers a transfer sits in `OutcomeUnknown` forever; each waiting state needs a status-check job, a maximum age and an escalation path.

**Edge cases and exceptions:**

- **Success after Released.** `Released → Posted` is missing on purpose: a human handles it. Post the entries (the money left), raise a recon break, contact the rail.
- **Never expire a hold mid-flight.** The expiry job skips holds whose transfer is still in `SentToRail` or `OutcomeUnknown`.

## C# and Azure implementation

The target is **.NET 10 (LTS)**. Azure SDK shapes are shape only; check the current docs.

```mermaid
flowchart LR
  App["Customer app"] --> API["Azure Container Apps<br/>ledger and transfer API"]
  API --> SQL["Azure SQL Database<br/>append-only ledger tables"]
  API --> REDIS["Azure Managed Redis<br/>balance display cache"]
  API --> ENTRA["Microsoft Entra ID<br/>managed identity"]
  SQL -->|"outbox relay"| SB["Service Bus<br/>ledger events"]
  SB --> RM["Read models and<br/>downstream services"]
  SQL -->|"automatic digests"| ACL["Azure confidential ledger"]
  CLOSE["Azure Container Apps job<br/>daily close"] --> SQL
  CLOSE --> ACL
  CLOSE --> BLOB["Storage Account<br/>immutable daily exports"]
  KV["Key Vault<br/>only what cannot be removed"] --> API
  API --> LA["Log Analytics"]
```

*The money lives in one place. Redis, Service Bus and the read models are copies. The confidential ledger and the immutable exports are evidence that the one place wasn't altered.*

### 1. `Currency` and `Money`

```csharp
using System.Collections.Frozen;
using System.Globalization;

namespace ApexWealth.Ledger;

public sealed record Currency
{
    public string Code { get; }
    public int Exponent { get; }
    public long Factor { get; }

    private Currency(string code, int exponent)
    {
        Code = code;
        Exponent = exponent;
        Factor = exponent switch { 0 => 1, 1 => 10, 2 => 100, 3 => 1_000, 4 => 10_000,
                                   _ => throw new ArgumentOutOfRangeException(nameof(exponent)) };
    }

    // Loaded from the ISO 4217 list at start-up in production; a few shown here.
    private static readonly FrozenDictionary<string, Currency> Known = new[]
    {
        new Currency("USD", 2), new Currency("EUR", 2), new Currency("INR", 2),
        new Currency("JPY", 0), new Currency("KWD", 3), new Currency("BHD", 3), new Currency("CLF", 4),
    }.ToFrozenDictionary(c => c.Code, StringComparer.Ordinal);

    public static Currency Of(string code) =>
        Known.TryGetValue(code, out var c) ? c : throw new ArgumentException($"Unknown or historic currency {code}.");

    public static Currency USD => Of("USD");
    public static Currency INR => Of("INR");
}

public readonly record struct Money
{
    public long MinorUnits { get; }
    public Currency Currency { get; }

    public Money(long minorUnits, Currency currency)
    {
        MinorUnits = minorUnits;
        Currency = currency ?? throw new ArgumentNullException(nameof(currency));
    }

    public static Money Zero(Currency c) => new(0, c);

    // The only way in from a decimal amount: the caller must say how to round.
    public static Money FromMajor(decimal amount, Currency currency, MidpointRounding mode) =>
        new(checked((long)Math.Round(amount * currency.Factor, 0, mode)), currency);

    public decimal ToMajor() => (decimal)MinorUnits / Currency.Factor;

    public static Money operator +(Money a, Money b) => new(checked(a.MinorUnits + SameCurrency(a, b).MinorUnits), a.Currency);
    public static Money operator -(Money a, Money b) => new(checked(a.MinorUnits - SameCurrency(a, b).MinorUnits), a.Currency);

    // Fees, cashback, interest: multiply at full precision, round once.
    public Money Times(decimal rate, MidpointRounding mode) =>
        new(checked((long)Math.Round(MinorUnits * rate, 0, mode)), Currency);

    // FX: convert to another currency at a rate, rounding once in the target currency's exponent.
    public Money ConvertTo(Currency target, decimal rate, MidpointRounding mode) =>
        FromMajor(ToMajor() * rate, target, mode);

    // Largest-remainder allocation: the shares always sum to exactly this amount.
    public IReadOnlyList<Money> Allocate(IReadOnlyList<decimal> weights)
    {
        if (MinorUnits < 0) throw new InvalidOperationException("Allocate a positive amount, then negate.");
        if (weights.Count == 0 || weights.Any(w => w < 0)) throw new ArgumentException("Weights must be non-negative.");
        decimal total = weights.Sum();
        if (total == 0) throw new ArgumentException("Weights must not all be zero.");

        var shares = new long[weights.Count];
        var fractions = new (int Index, decimal Fraction)[weights.Count];
        long allocated = 0;
        for (var i = 0; i < weights.Count; i++)
        {
            decimal exact = MinorUnits * weights[i] / total;
            long floor = (long)decimal.Floor(exact);
            shares[i] = floor;
            allocated += floor;
            fractions[i] = (i, exact - floor);
        }

        long leftover = MinorUnits - allocated;
        foreach (var (index, _) in fractions.OrderByDescending(f => f.Fraction).ThenBy(f => f.Index).Take((int)leftover))
            shares[index]++;

        return shares.Select(s => new Money(s, Currency)).ToArray();
    }

    private static Money SameCurrency(Money a, Money b) =>
        a.Currency == b.Currency ? b : throw new InvalidOperationException($"Cannot combine {a.Currency.Code} and {b.Currency.Code}.");

    public override string ToString() =>
        ToMajor().ToString("F" + Currency.Exponent, CultureInfo.InvariantCulture) + " " + Currency.Code;
}
```

A few tests pin the behaviour this chapter promised:

```csharp
[Fact] public void Truncation_bug_is_gone() =>
    Assert.Equal(1999, Money.FromMajor(19.99m, Currency.USD, MidpointRounding.AwayFromZero).MinorUnits);

[Fact] public void Hundred_dollars_three_ways_keeps_every_cent()
{
    var parts = new Money(10_000, Currency.USD).Allocate([1m, 1m, 1m]);
    Assert.Equal(new long[] { 3334, 3333, 3333 }, parts.Select(p => p.MinorUnits));
}

[Fact] public void Weighted_split_breaks_ties_by_order()
{
    var parts = new Money(1_000, Currency.USD).Allocate([47.5m, 31.25m, 21.25m]);
    Assert.Equal(new long[] { 475, 313, 212 }, parts.Select(p => p.MinorUnits));
}

[Fact] public void Fx_transfer_matches_the_worked_example() =>
    Assert.Equal(1_663_200, new Money(20_000, Currency.USD)
        .ConvertTo(Currency.INR, 83.16m, MidpointRounding.ToEven).MinorUnits);   // INR 16,632.00

[Fact] public void Yen_has_no_minor_units() =>
    Assert.Equal("1000 JPY", new Money(1_000, Currency.Of("JPY")).ToString());
```

> **Watch out!** `Money` is a struct, so `default(Money)` (or a deserialiser that bypasses the constructor) has `Currency == null`. Validate wherever `Money` enters the system, such as API binding and database mapping.

### 2. Immutable `LedgerEntry` and a journal transaction that can't be unbalanced

```csharp
using System.Collections.Immutable;

namespace ApexWealth.Ledger;

public enum Side { Debit, Credit }

public sealed record LedgerEntry(
    Guid EntryId,
    Guid TransactionId,
    short LineNo,
    string AccountId,
    Side Side,
    Money Amount);

public sealed class UnbalancedTransactionException(Guid id, string currency, long debits, long credits)
    : InvalidOperationException($"Transaction {id} is unbalanced in {currency}: debits {debits}, credits {credits}.");

public sealed record JournalTransaction
{
    public Guid TransactionId { get; }
    public string Kind { get; }
    public string IdempotencyKey { get; }
    public Guid? ReversesId { get; }
    public string Actor { get; }
    public string ReasonCode { get; }
    public DateOnly ValueDate { get; }
    public DateTimeOffset PostedAt { get; }
    public ImmutableArray<LedgerEntry> Entries { get; }

    private JournalTransaction(Guid id, string kind, string key, Guid? reverses, string actor, string reason,
                               DateOnly valueDate, DateTimeOffset postedAt, ImmutableArray<LedgerEntry> entries)
        => (TransactionId, Kind, IdempotencyKey, ReversesId, Actor, ReasonCode, ValueDate, PostedAt, Entries)
         = (id, kind, key, reverses, actor, reason, valueDate, postedAt, entries);

    public static JournalTransaction Create(
        Guid id, string kind, string idempotencyKey, string actor, string reasonCode,
        DateOnly valueDate, DateTimeOffset postedAt,
        IEnumerable<(string AccountId, Side Side, Money Amount)> lines, Guid? reverses = null)
    {
        var entries = lines
            .Select((l, i) => new LedgerEntry(Guid.CreateVersion7(), id, checked((short)(i + 1)), l.AccountId, l.Side, l.Amount))
            .ToImmutableArray();

        if (entries.Length < 2)
            throw new InvalidOperationException("A journal transaction needs at least two lines.");
        if (entries.Any(e => e.Amount.MinorUnits <= 0))
            throw new InvalidOperationException("Amounts are positive; the side carries the direction.");

        foreach (var byCurrency in entries.GroupBy(e => e.Amount.Currency.Code))
        {
            long debits = byCurrency.Where(e => e.Side == Side.Debit).Sum(e => e.Amount.MinorUnits);
            long credits = byCurrency.Where(e => e.Side == Side.Credit).Sum(e => e.Amount.MinorUnits);
            if (debits != credits)
                throw new UnbalancedTransactionException(id, byCurrency.Key, debits, credits);
        }

        return new JournalTransaction(id, kind, idempotencyKey, reverses, actor, reasonCode, valueDate, postedAt, entries);
    }

    // A reversal swaps every side and links back. The original is never touched.
    public JournalTransaction Reverse(Guid reversalId, string actor, string reasonCode, DateOnly valueDate, DateTimeOffset at) =>
        Create(reversalId, "REVERSAL", $"rev-{TransactionId:N}", actor, reasonCode, valueDate, at,
               Entries.Select(e => (e.AccountId, e.Side == Side.Debit ? Side.Credit : Side.Debit, e.Amount)),
               reverses: TransactionId);
}
```

The constructor is private, so the only way to get a `JournalTransaction` is through `Create`, and `Create` refuses to build one that doesn't balance per currency. The reversal's idempotency key is derived from the original's ID, so reversing the same transaction twice is impossible: the second insert hits the unique key.
Reversing a reversal still works, because its key is derived from the reversal's own ID; partial corrections don't use `Reverse` at all, but `Create` with a link to the original.

### 3. The transfer command handler

This handler uses `Microsoft.Data.SqlClient` and Dapper for brevity. It's the fixed version of the $500 race: idempotency check, locks in account-ID order, funds check, balanced entries, projections, outbox, one commit.

```csharp
using System.Data;
using System.Security.Cryptography;
using System.Text;
using Dapper;
using Microsoft.Data.SqlClient;

namespace ApexWealth.Ledger;

public sealed record TransferCommand(
    string CustomerId, string IdempotencyKey, string FromAccountId, string ToAccountId, Money Amount, string Memo);

public enum TransferOutcome { Posted, InsufficientFunds, Rejected }

public sealed record TransferResult(Guid? TransactionId, TransferOutcome Outcome);

public sealed class IdempotencyConflictException()
    : InvalidOperationException("The same idempotency key was used with a different request.");

public sealed class TransferHandler(Func<Task<SqlConnection>> openConnection, TimeProvider clock)
{
    private sealed record BalanceRow(string AccountId, string Currency, long PostedMinor, long HeldMinor, int Version);
    private sealed record PriorRequest(byte[] RequestHash, Guid? TransactionId, string Outcome);

    public async Task<TransferResult> HandleAsync(TransferCommand cmd, CancellationToken ct)
    {
        if (cmd.Amount.MinorUnits <= 0 || cmd.FromAccountId == cmd.ToAccountId)
            return new(null, TransferOutcome.Rejected);

        byte[] requestHash = SHA256.HashData(Encoding.UTF8.GetBytes(
            $"{cmd.FromAccountId}|{cmd.ToAccountId}|{cmd.Amount.MinorUnits}|{cmd.Amount.Currency.Code}"));

        await using var conn = await openConnection();
        await using var tx = (SqlTransaction)await conn.BeginTransactionAsync(IsolationLevel.ReadCommitted, ct);

        // 1. Idempotency, first writer wins. UPDLOCK plus HOLDLOCK locks the key even if no row exists yet,
        //    so a concurrent retry with the same key waits here instead of racing.
        var prior = await conn.QuerySingleOrDefaultAsync<PriorRequest>(new CommandDefinition(
            """
            SELECT request_hash AS RequestHash, transaction_id AS TransactionId, outcome AS Outcome
            FROM ledger.transfer_request WITH (UPDLOCK, HOLDLOCK)
            WHERE customer_id = @CustomerId AND idem_key = @IdempotencyKey
            """, new { cmd.CustomerId, cmd.IdempotencyKey }, tx, cancellationToken: ct));
        if (prior is not null)
        {
            if (!prior.RequestHash.AsSpan().SequenceEqual(requestHash)) throw new IdempotencyConflictException();
            await tx.CommitAsync(ct);
            return new(prior.TransactionId, Enum.Parse<TransferOutcome>(prior.Outcome));
        }

        // 2. Lock both balance rows in ascending account-ID order to avoid deadlocks.
        //    One statement per row: ORDER BY sorts results, it does not fix the order locks are taken.
        const string lockOne = """
            SELECT account_id AS AccountId, currency AS Currency, posted_minor AS PostedMinor,
                   held_minor AS HeldMinor, version AS Version
            FROM ledger.account_balance WITH (UPDLOCK, ROWLOCK)
            WHERE account_id = @Id
            """;
        var rows = new Dictionary<string, BalanceRow>();
        foreach (var id in new[] { cmd.FromAccountId, cmd.ToAccountId }.Order(StringComparer.Ordinal))
        {
            var row = await conn.QuerySingleOrDefaultAsync<BalanceRow>(new CommandDefinition(
                lockOne, new { Id = id }, tx, cancellationToken: ct));
            if (row is not null) rows[row.AccountId] = row;
        }

        if (rows.Count != 2 ||
            rows[cmd.FromAccountId].Currency != cmd.Amount.Currency.Code ||
            rows[cmd.ToAccountId].Currency != cmd.Amount.Currency.Code)
            return await RecordAsync(conn, tx, cmd, requestHash, null, TransferOutcome.Rejected, ct);

        var from = rows[cmd.FromAccountId];
        var to = rows[cmd.ToAccountId];

        // 3. The funds check, under the lock. The second $400 request waits above, then fails here.
        if (from.PostedMinor - from.HeldMinor < cmd.Amount.MinorUnits)
            return await RecordAsync(conn, tx, cmd, requestHash, null, TransferOutcome.InsufficientFunds, ct);

        // 4. Build a balanced journal transaction. Create() throws if it isn't.
        var now = clock.GetUtcNow();
        var journal = JournalTransaction.Create(
            Guid.CreateVersion7(), "P2P_TRANSFER", $"{cmd.CustomerId}:{cmd.IdempotencyKey}",
            actor: "transfer-api", reasonCode: "CUSTOMER_P2P",
            valueDate: DateOnly.FromDateTime(now.UtcDateTime), postedAt: now,
            lines: [(cmd.FromAccountId, Side.Debit, cmd.Amount), (cmd.ToAccountId, Side.Credit, cmd.Amount)]);

        // 5. Write the journal and its entries.
        await conn.ExecuteAsync(new CommandDefinition(
            """
            INSERT ledger.journal_transaction (transaction_id, kind, idempotency_key, reverses_id, actor, reason_code, value_date, posted_at)
            VALUES (@TransactionId, @Kind, @IdempotencyKey, @ReversesId, @Actor, @ReasonCode, @ValueDate, @PostedAt)
            """, new { journal.TransactionId, journal.Kind, journal.IdempotencyKey, journal.ReversesId,
                       journal.Actor, journal.ReasonCode, ValueDate = journal.ValueDate.ToDateTime(TimeOnly.MinValue),
                       journal.PostedAt }, tx, cancellationToken: ct));

        foreach (var e in journal.Entries)
            await conn.ExecuteAsync(new CommandDefinition(
                """
                INSERT ledger.ledger_entry (entry_id, transaction_id, line_no, account_id, side, amount_minor, currency, entry_seq)
                VALUES (@EntryId, @TransactionId, @LineNo, @AccountId, @Side, @AmountMinor, @Currency, NEXT VALUE FOR ledger.entry_seq)
                """, new { e.EntryId, e.TransactionId, e.LineNo, e.AccountId,
                           Side = e.Side == Side.Debit ? "D" : "C",
                           AmountMinor = e.Amount.MinorUnits, Currency = e.Amount.Currency.Code }, tx, cancellationToken: ct));

        // 6. Update both projections. Customer wallets are liabilities: a debit lowers, a credit raises.
        await UpdateBalanceAsync(conn, tx, from, -cmd.Amount.MinorUnits, ct);
        await UpdateBalanceAsync(conn, tx, to, +cmd.Amount.MinorUnits, ct);

        // 7. The outbox row commits with the money. The relay publishes it later.
        await conn.ExecuteAsync(new CommandDefinition(
            """
            INSERT ledger.outbox_message (message_id, type, payload, created_at)
            VALUES (@MessageId, 'TransferPosted', @Payload, @CreatedAt)
            """, new { MessageId = journal.TransactionId,
                       Payload = System.Text.Json.JsonSerializer.Serialize(new
                       {
                           journal.TransactionId, cmd.FromAccountId, cmd.ToAccountId,
                           AmountMinor = cmd.Amount.MinorUnits, Currency = cmd.Amount.Currency.Code
                       }),
                       CreatedAt = now }, tx, cancellationToken: ct));

        return await RecordAsync(conn, tx, cmd, requestHash, journal.TransactionId, TransferOutcome.Posted, ct);
    }

    private static async Task UpdateBalanceAsync(SqlConnection conn, SqlTransaction tx, BalanceRow row, long delta, CancellationToken ct)
    {
        int updated = await conn.ExecuteAsync(new CommandDefinition(
            """
            UPDATE ledger.account_balance
            SET posted_minor = posted_minor + @Delta, version = version + 1,
                last_entry_seq = (SELECT MAX(entry_seq) FROM ledger.ledger_entry WHERE account_id = @AccountId)
            WHERE account_id = @AccountId AND version = @Version
            """, new { Delta = delta, row.AccountId, row.Version }, tx, cancellationToken: ct));
        if (updated != 1) throw new DBConcurrencyException($"Balance row {row.AccountId} changed under a held lock.");
    }

    private static async Task<TransferResult> RecordAsync(SqlConnection conn, SqlTransaction tx, TransferCommand cmd,
        byte[] hash, Guid? transactionId, TransferOutcome outcome, CancellationToken ct)
    {
        // Rejections are recorded too, so a retry gets the same answer instead of a second attempt.
        await conn.ExecuteAsync(new CommandDefinition(
            """
            INSERT ledger.transfer_request (customer_id, idem_key, request_hash, transaction_id, outcome, created_at)
            VALUES (@CustomerId, @IdempotencyKey, @Hash, @TransactionId, @Outcome, SYSUTCDATETIME())
            """, new { cmd.CustomerId, cmd.IdempotencyKey, Hash = hash, TransactionId = transactionId,
                       Outcome = outcome.ToString() }, tx, cancellationToken: ct));
        await tx.CommitAsync(ct);
        return new(transactionId, outcome);
    }
}
```

Things worth noticing:

- **The version check is a belt with the braces.** The row is already locked with `UPDLOCK`, so the `version` match should always succeed. If it doesn't, something wrote to the projection outside this code path, and the transaction fails loudly.
- **`posted_minor` is stored in each account's normal direction**, so for a customer wallet (normal side: credit) a debit subtracts. For an asset account the sign would flip; production code reads `normal_side` from `account`.
- **Rejections are idempotent too.** A retried "insufficient funds" returns the same answer, even if the customer has topped up in between. The client must send a **new** key to try again, which is the correct semantics for a new intent.
- **Simpler single-account debits** can use the atomic conditional update instead: `UPDATE ... SET posted_minor = posted_minor - @amt WHERE account_id = @id AND posted_minor - held_minor >= @amt`, and treat zero rows as insufficient funds.

> **Boundary check:** this handler covers **internal, same-currency, two-account** transfers in one database. Withdrawals, FX and sharded accounts are sibling handlers built from the same parts, not flags on this one.

**Edge cases and exceptions:**

- **A deadlock victim is retryable.** SQL Server error 1205 means nothing committed; retry the handler once or twice with the same key and a short jittered delay. Other SQL errors fail.
- **Cancellation during commit** leaves the handler unsure of the outcome; the client's retry with the same key resolves it.

> **Mini-challenge:** spot the bug. A teammate publishes `TransferPosted` straight to Service Bus after building the journal, then writes the rows and commits. Most days it works. What goes wrong, and when?

<details><summary>Answer</summary>

The event goes out **before** the money commits. When the commit fails (a deadlock victim, a failover), B is told about $40.00 that never arrived; on retry, the event goes out **again**. That's the dual-write trap; the outbox row inside the transaction means the event exists if and only if the money moved ([the outbox](#messaging-outbox)).

</details>

### 4. The outbox relay

The relay reads unsent `outbox_message` rows in order and publishes each to a Service Bus topic with `MessageId` set to the journal transaction ID, so Service Bus duplicate detection (default window 10 minutes, configurable up to 7 days) drops a resend inside the window. Consumers still keep an inbox, because duplicate detection works on the send side only. The relay design (single leader, batching, ordering, marking rows sent) is in [the outbox chapter's relay section](#messaging-outbox/h-3-the-relay-a-single-leader-backgroundservice) and [the outbox table design](#messaging-outbox/h-1-design-the-outbox-table); it isn't repeated here.

> **Boundary check:** duplicate detection only works **inside its window**. A relay down longer than that, resending a partly sent batch, produces duplicates Service Bus accepts, which is why consumers keep their own inbox.

### 5. Daily controls: trial balance, projections, digests and exports

**In plain English:** every night the ledger marks its own homework: debits equal credits, caches equal entries, nothing changed since the last fingerprint, liabilities match cash. Each is a query with a defined pass.

**The everyday analogy:** the controlled-drugs count at a ward handover. Two nurses count against the register and both sign; one missing tablet and nobody goes home.

Every night, a Container Apps job runs the controls that let Padmini sign off the books:

```sql
-- 1. Trial balance per currency. Must return zero rows.
SELECT currency,
       SUM(CASE WHEN side = 'D' THEN amount_minor ELSE 0 END) AS debits_minor,
       SUM(CASE WHEN side = 'C' THEN amount_minor ELSE 0 END) AS credits_minor
FROM ledger.ledger_entry
GROUP BY currency
HAVING SUM(CASE WHEN side = 'D' THEN amount_minor ELSE -amount_minor END) <> 0;

-- 2. Every balance projection equals the sum of its entries. Must return zero rows.
WITH computed AS (
    SELECT e.account_id,
           SUM(CASE WHEN e.side = a.normal_side THEN e.amount_minor ELSE -e.amount_minor END) AS balance_minor
    FROM ledger.ledger_entry e
    JOIN ledger.account a ON a.account_id = e.account_id
    GROUP BY e.account_id)
SELECT b.account_id, b.posted_minor, c.balance_minor
FROM ledger.account_balance b
JOIN computed c ON c.account_id = b.account_id
WHERE b.posted_minor <> c.balance_minor;

-- 3. Safeguarding: customer liabilities vs safeguarded cash, per currency (reported, then reconciled to the bank statement).
SELECT a.currency, SUM(b.posted_minor) AS customer_liabilities_minor
FROM ledger.account_balance b
JOIN ledger.account a ON a.account_id = b.account_id
WHERE a.gl_code IN ('2010', '2011', '2020')
GROUP BY a.currency;

-- 4. Verify the database ledger against the stored digests (shape only, check the current docs).
DECLARE @locations nvarchar(max) =
    (SELECT * FROM sys.database_ledger_digest_locations FOR JSON AUTO, INCLUDE_NULL_VALUES);
EXECUTE sys.sp_verify_database_ledger_from_digest_storage @locations;
```

In production, query 2 runs incrementally from the last snapshot rather than over all history.

Azure SQL Database writes **database digests** (the hash of the latest block in the ledger's hash chain) automatically to the configured destination: **immutable Blob Storage** or **Azure confidential ledger**. ApexWealth sends them to a confidential ledger instance, and the close job also writes its own signed summary of the day: the trial-balance totals, the safeguarding figure and the recon result from [Chapter 1](#fin-payments).

```csharp
using Azure;
using Azure.Core;
using Azure.Security.ConfidentialLedger;

public sealed class CloseEvidenceWriter(ConfidentialLedgerClient ledger)
{
    // Shape only: check the current Azure.Security.ConfidentialLedger docs for method and collection parameters.
    public async Task<string> WriteAsync(DailyCloseSummary summary, CancellationToken ct)
    {
        var content = RequestContent.Create(new
        {
            contents = System.Text.Json.JsonSerializer.Serialize(summary)
        });
        Operation op = await ledger.PostLedgerEntryAsync(WaitUntil.Completed, content, collectionId: "daily-close",
                                                          context: new RequestContext { CancellationToken = ct });
        return op.Id;   // keep the transaction ID; its Merkle receipt is the proof
    }
}

public sealed record DailyCloseSummary(
    DateOnly BusinessDate,
    IReadOnlyDictionary<string, long> DebitsMinorByCurrency,
    IReadOnlyDictionary<string, long> CustomerLiabilitiesMinorByCurrency,
    string ExportSha256,
    int OpenReconBreaks);
```

Azure confidential ledger runs inside hardware trusted execution environments, is append-only and tamper-evident, and returns a **Merkle-tree receipt** for each transaction. Choose a **private** (encrypted) or **public** ledger at creation, because it can't be changed later, and note that deleting a ledger is a hard delete. (Azure Managed CCF, the older related service, retired in November 2024.)

Finally, the job exports the day's journal (transactions and entries) as files to a Storage Account container with a **locked time-based retention policy**, records each file's SHA-256 in the close summary, and keeps the files WORM for the retention period the rules require. That export is what an auditor or regulator receives, and its hash in the confidential ledger proves it hasn't changed since the night it was written.

```mermaid
gantt
  title ApexWealth nightly close, illustrative times in ET
  dateFormat YYYY-MM-DD HH:mm
  axisFormat %H:%M
  section Ledger
  Business-day cut-off :milestone, m1, 2026-04-01 00:00, 0m
  Write balance snapshots :a1, 2026-04-01 00:05, 25m
  Trial balance and projection checks :a2, after a1, 30m
  Ledger digest verification :a3, after a2, 20m
  section Evidence
  Export journal to immutable Blob :a4, after a3, 40m
  Post close summary to confidential ledger :a5, after a4, 10m
  section Reconciliation
  Settlement files and bank statements arrive :a6, 2026-04-01 05:30, 60m
  Three-way recon from Chapter 1 :a7, after a6, 90m
  section Finance
  Safeguarding check and top-up decision :a8, 2026-04-01 08:30, 45m
  Padmini signs off the day :milestone, m2, 2026-04-01 09:30, 0m
```

*The ledger proves itself overnight; recon proves the outside world agrees by morning; finance signs off before the business day is two hours old.*

> **Boundary check:** the controls prove the ledger is **internally** consistent and untampered, not that it agrees with the bank or NPCI; that's the morning [reconciliation](#fin-payments/h-reconciliation-proving-the-money-actually-moved). Four green controls and a recon break on the same day is entirely possible.

**Edge cases and exceptions:**

- **"Couldn't verify" is a failure.** If the confidential ledger is unreachable, digest verification fails the control; it doesn't pass by default.
- **Late postings.** The close job waits a safety lag past the cut-off, for the same reason snapshots do.

### Production checklist

- [ ] No `double` or `float` for money anywhere: an analyser rule bans them in money-carrying types, and `Math.Round` without a `MidpointRounding` argument fails the build.
- [ ] Amounts stored as `bigint` minor units with an ISO 4217 code; exponents loaded from the ISO 4217 list, with historic codes rejected.
- [ ] `JournalTransaction.Create` is the only way to build a posting, and it enforces per-currency balance.
- [ ] `journal_transaction` and `ledger_entry` are **append-only ledger tables**; `account_balance` is an **updatable ledger table**.
- [ ] No human has write access to ledger tables; corrections go through a maker-checker flow that posts reversals.
- [ ] Funds checks run under `UPDLOCK` (or a version check), with accounts locked in ascending ID order; house accounts have no synchronous balance row.
- [ ] Every posting commits its idempotency record, its entries, its projections and its outbox row in one transaction.
- [ ] Nightly: trial balance per currency, projection vs entries, ledger digest verification, safeguarding figure, all alerting on any non-zero result.
- [ ] Digests go to Azure confidential ledger; daily exports go to immutable Blob Storage with a **locked** retention policy and their hashes are recorded.
- [ ] No personal data, card numbers or account numbers in entries or memos.
- [ ] Schema changes to ledger tables follow the expand-and-contract process in [zero-downtime migrations](#db-schema-migrations).
- [ ] Ledger health (unbalanced attempts, lock waits, projection mismatches) is on a dashboard; the deeper monitoring design is in the [Observability and SRE track](#sre-story).

## War stories

> **War story:** *The yen customer who got rich.* A payments team (not at ApexWealth) added Japanese yen to a system that stored amounts as minor units but had `* 100` and `/ 100` written in a dozen places. A ¥10,000 top-up was stored as `10000`, displayed as ¥100.00, and, after a "fix" in one service, converted back as ¥1,000,000 in another. The ledger balanced perfectly in each service; the services disagreed by a factor of 100. **Lesson:** the exponent belongs to the currency, in one place (`Currency.Factor` above), loaded from ISO 4217 data. Every `* 100` in a codebase is a future incident.

> **War story:** *The fix that was an UPDATE.* During an incident, an engineer with production database access corrected a customer's balance with a direct `UPDATE`, intending to "post the proper entries tomorrow". Tomorrow became a week. The nightly projection check flagged the account every night, and on-call engineers kept acknowledging the alert as "known". When the auditor sampled the account, nobody could produce entries for the change. **Lesson:** take away write access, route every correction through reversal entries, and make projection mismatches page someone who has to close them, not acknowledge them.

> **War story:** *The fee account that throttled everything.* A wallet posted every fee to one revenue account and updated that account's balance row in the same transaction as each customer transfer. At a few hundred transfers per second, every transaction queued on one row lock; p99 latency went from 30 ms to several seconds during a promotion, and the retry storm made it worse. **Lesson:** house accounts are append-only with balances computed asynchronously, or sharded into sub-accounts. Only accounts whose balance gates a decision need a locked balance row.

## Interview corner

Short versions here; the full answers with Chief Risk Officer follow-ups from **Damodar Pai** are in the [Tier 1](#fin-interview-tier1), [Tier 2](#fin-interview-tier2) and [Tier 3](#fin-interview-tier3) interview banks.

**Q1. Why use double-entry for a simple wallet? Isn't a balance column enough?**

A balance column tells you the current number and nothing else. It can't say why it changed, can't be reconciled line by line against the bank or the processor, and can be edited without trace. Double-entry records every movement as balanced debits and credits across accounts, so the books always sum to zero per currency, every balance is derivable from history, and customer wallets show up correctly as liabilities that must match safeguarded cash. At ApexWealth a balance column hid a $14,000 gap that nobody could attribute to accounts; the rebuilt ledger attributed every cent.

**Q2. Two $400 transfers hit a $500 balance at the same moment. How do you make sure only one succeeds?**

Make the check and the debit atomic. Inside one transaction, lock the balance row (`UPDLOCK` in SQL Server, `SELECT ... FOR UPDATE` in PostgreSQL), check available funds, insert the entries, update the projection and commit. The second request waits on the lock, then sees $100 and is rejected. Lock multiple accounts in a fixed order to avoid deadlocks. Alternatives are an atomic conditional update or an optimistic version check with retries. For operations that take time, like an outbound payment, place a hold first so available funds drop immediately. And use idempotency keys so a retried request isn't a third transfer.

**Q3. How should a system store and round money?**

Store integer minor units with an ISO 4217 currency code, taking the exponent from the currency (JPY 0, USD 2, KWD 3). Calculate in `decimal`, never binary floating point. Round once, where an amount becomes a posting, with an explicitly named mode chosen by the product or regulation (half-up for many customer fees, half-even for accruals). When splitting, allocate remainders by largest remainder so shares always sum to the original. In ApexWealth's case, truncation, per-step rounding and `double` FX legs added up to $14,000 over 8 million operations.

**Q4. Would you event-source the ledger?**

I'd keep the money ledger relational: append-only journal and entry tables, balance projections updated in the same ACID transaction, and tamper evidence from ledger tables with digests stored outside the database. The entries already are an immutable event log of money, and one transaction can debit A and credit B atomically, which is awkward across event streams. I'd use event history for workflows around the ledger (transfer lifecycle, disputes, KYC cases) and publish ledger events through an outbox for read models. The System Design track asks the whole-system version of this in [Q58, a payment ledger with double-entry and reconciliation](#sd-interview-tier3/h-q58-design-pulsestream-s-payment-ledger-purchases-creator-payouts-refunds-and-fees-with-double-entry-accounting-and-reconciliation).

## Check your understanding

**1. ApexWealth receives $100.00 into its safeguarding account for Customer A. Which side is each line on?**

<details><summary>Answer</summary>

**Debit** the bank (asset up) and **credit** A's wallet (liability up: ApexWealth now owes A $100.00).

</details>

**2. The trial balance balances, yet a transfer went to the wrong customer. How?**

<details><summary>Answer</summary>

Crediting the wrong customer leaves debits equal to credits. Reconciliation, customer reports and maker-checker catch it; the fix is a reversal plus a correct posting.

</details>

**3. What happens if you split ₹1,000.00 three ways by rounding each share?**

<details><summary>Answer</summary>

₹333.33 × 3 = ₹999.99, and the transaction won't balance. Largest remainder gives ₹333.34, ₹333.33, ₹333.33.

</details>

**4. "Send $400" is tapped on two devices, each with an idempotency key. Is the double-spend prevented?**

<details><summary>Answer</summary>

Not by the keys: two intents, two keys. The funds check under a row lock prevents it; the second request waits, sees $100.00 and is rejected.

</details>

**5. A cached balance is $1.50 below snapshot plus entries. Which do you trust?**

<details><summary>Answer</summary>

The entries. Find the change in the `account_balance` history, fix the code path, and rebuild the projection from entries with a controlled job, never by hand.

</details>

**6. Event streams per account, or relational append-only entries with ledger tables, for the core money ledger?**

<details><summary>Answer</summary>

Relational: one ACID transaction debits one account and credits another, SQL serves finance, and ledger tables with external digests make tampering detectable. Use events for the workflows around it, published through an outbox.

</details>

## Key takeaways

1. **Double-entry is a correctness tool, not bookkeeping ceremony.** Balanced debits and credits per currency catch errors at write time.
2. **Customer balances are liabilities.** They must equal safeguarded cash every day, and the ledger must prove it.
3. **Append-only, always.** Reversals and new entries fix mistakes; history shows both.
4. **Balances are projections** of entries, cached for speed, checked nightly.
5. **Integer minor units, `decimal` maths, ISO 4217 exponents, one named rounding step and explicit remainder allocation.** That's how $14,000 of fractions never happens again.
6. **Check and debit under one lock, in a fixed order**, with holds for slow operations and idempotency keys committed with the money.
7. **Relational ACID for the ledger; events around it.** Publish through an outbox.
8. **Make tampering detectable**: Azure SQL ledger tables, digests in Azure confidential ledger, and locked immutable Blob exports.

## Sources

This chapter is not legal, tax or accounting advice.

- Microsoft Learn: [Floating-point numeric types in C# (`decimal`, `double`)](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/builtin-types/floating-point-numeric-types) and [`MidpointRounding` enum](https://learn.microsoft.com/en-us/dotnet/api/system.midpointrounding)
- SIX Group: [ISO 4217 currency list one](https://www.six-group.com/dam/download/financial-information/data-center/iso-currrency/lists/list-one.xml) and [Amendment 180 (Bulgaria to the euro)](https://www.six-group.com/dam/download/financial-information/data-center/iso-currrency/amendments/dl-currency-iso-amendment-180.pdf)
- Microsoft Learn: [Ledger overview for Azure SQL and SQL Server](https://learn.microsoft.com/en-us/sql/relational-databases/security/ledger/ledger-overview) and [Enable automatic digest storage](https://learn.microsoft.com/en-us/sql/relational-databases/security/ledger/ledger-how-to-enable-automatic-digest-storage)
- Microsoft Learn: [Azure confidential ledger overview](https://learn.microsoft.com/en-us/azure/confidential-ledger/overview) and [Azure Managed CCF overview (retired)](https://learn.microsoft.com/en-us/azure/managed-ccf/overview)
- Microsoft Learn: [Immutable storage for Azure Blob Storage](https://learn.microsoft.com/en-us/azure/storage/blobs/immutable-storage-overview) and [SEC 17a-4 compliance offering](https://learn.microsoft.com/en-us/compliance/regulatory/offering-sec-docs)
- Microsoft Learn: [Service Bus duplicate detection](https://learn.microsoft.com/en-us/azure/service-bus-messaging/duplicate-detection)
- Microsoft Learn: [Azure Managed Redis](https://techcommunity.microsoft.com/blog/azure-managed-redis/azure-managed-redis-is-now-generally-available-enterprise-grade-performance-and-/4414357) (general availability announcement) and [Azure Cache for Redis retirement FAQ](https://learn.microsoft.com/azure/azure-cache-for-redis/retirement-faq)
- CFPB: [Synapse Financial Technologies enforcement action](https://www.consumerfinance.gov/enforcement/actions/synapse-financial-technologies-inc/)
- Luca Pacioli, *Summa de arithmetica* (1494), the first printed description of double-entry bookkeeping, in general terms
- Martin Fowler, *Analysis Patterns* (Addison-Wesley, 1996), for the account, entry and posting-rule patterns
- Martin Kleppmann, "Accounting for Computer Scientists" (2011), a short plain-English introduction to double-entry for engineers
