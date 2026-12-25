---
title: Chapter 2 · Double-entry accounting and immutable ledger architecture
track: Finance Domain
date: 2026-12-02
summary: How a $14,000 rounding gap and a $500 double-spend taught ApexWealth to keep money as balanced, append-only journal entries; debits, credits, normal balances and the chart of accounts in plain English; worked entries for top-ups, transfers, fees, refunds and FX; pending, held and available balances; integer minor units, decimal, ISO 4217 exponents, rounding modes and remainder allocation; concurrency and idempotent transfers; event-sourced vs relational ledgers; and a .NET 10 implementation on Azure SQL ledger tables, Azure confidential ledger and immutable Blob Storage.
---

Two numbers stand next to each other on a screen. One comes from the app, the other from the bank. They should be the same, and only one can be right. After this chapter, you can build a **ledger**, a book of all money movements that can answer the question "which one, and why?"

## Learning objectives

After reading this page, you'll be able to:

- Explain debits, credits and why a customer's wallet is a liability
- Write balanced entries for top-ups, transfers, fees, refunds and currency exchange
- Store money safely with whole minor units, `decimal` maths and one rounding step
- Fix the race that lets the same money be spent twice
- Compare event-sourced and relational ledgers

## In short

A **ledger** is a company's record of all its money movements. If it is wrong, nothing else matters: not your payment rails, not your fraud models, not your app.

Accountants have used the same design for five centuries, and every serious FinTech uses it too:

1. **Double-entry.** Every money movement is recorded twice: where it came **from** and where it went **to**. In every transaction, total debits equal total credits. If not, the transaction is rejected before it is saved.
2. **Append-only.** Entries are never changed or deleted. To fix a mistake, you record a **reversal** (opposite entry) and then the correct entry. So the history shows both the error and the fix.
3. **Balances are calculated.** A balance is the total of an account's entries. You may keep a saved copy (cache) for speed. But you must be able to rebuild it from the entries, and you check that it matches.
4. **Money is exact.** Amounts are stored as **integer minor units** (cents, paise, fils) with an ISO 4217 currency code. Calculate with `decimal`. Round **once**, at a known step, with a named rounding mode. Never use `double`.
5. **Writes are safe with many requests and retries.** The balance check and the debit happen together under a lock or a version check. Every record carries an **idempotency key**.

This fact surprises engineers most: **a customer's wallet balance is a liability (debt) for ApexWealth.** It is money ApexWealth owes the customer. The cash in the bank is the matching asset (thing owned). If the two differ by even one cent, something is wrong. That is exactly what **Seema** finds in month 2.

Key facts to remember:

- .NET **`decimal`** is a 128-bit, base-10 type with 28–29 significant digits. It stores 0.1 exactly and has no NaN or Infinity. It is not IEEE 754 decimal128.
- **ISO 4217** says how many minor units each currency has: **JPY 0**, USD and EUR 2, **KWD 3**, BHD 3, CLF 4. The number `1000` means ¥1,000, $10.00 or KWD 1.000, depending on the currency.
- **Azure SQL ledger tables** have two types: **updatable** (history is kept) and **append-only** (only INSERT). Database digests (fingerprints) can be saved automatically in **immutable Blob Storage** or **Azure confidential ledger**.
- **Azure Managed CCF was retired** (closed) in November 2024. Use **Azure confidential ledger** for digests that show if data was changed.

> 🔗 **Deep dive:** where the money comes from (authorisation, capture, settlement, recon files) is in [Chapter 1](#fin-payments). The Databases track's [concurrency chapter](#db-concurrency) explains locking, isolation levels and deadlocks in detail. This chapter also uses the outbox pattern: [the dual-write trap and the outbox](#messaging-outbox).

## Words you need

| Word | Simple meaning |
|---|---|
| Ledger | The full record of every money movement |
| Entry | One line in the ledger |
| Debit | The left column of an entry |
| Credit | The right column of an entry |
| Liability | Money you owe to someone |
| Asset | Something you own or are owed |
| Balance | The total for one account |
| Reversal | A new entry that cancels an old one |
| Hold | Money kept aside so it cannot be spent twice |
| Minor units | The smallest money unit, such as cents |
| Concurrency | Many requests working at the same time |
| Lock | "I am changing this row. Others must wait." |
| Idempotency key | A unique ID that makes a retry safe |
| Reconciliation | Comparing your records with other records |

## The financial crisis

It starts with a simple sum at the end of the month. Every rule on this page comes from the week that follows.

### Year 1, month 2, close day 3: Seema's $14,000

It is 18:40 on a Monday. Only the finance corner of the office still has its lights on. Seema turns her screen towards you. It shows two numbers next to each other, in a spreadsheet she has rebuilt three times since lunch.

"One of these is wrong," she says. "Tell me which one before I approve the month."

At month-end close, a finance team proves that its numbers are right. For a wallet company, the most important check is simple:

1. Add up every customer's wallet balance. This is what ApexWealth owes its customers.
2. Look at the safeguarding bank account, where customer money is kept. This is what ApexWealth holds for them.

The two should be equal.

On close day 3 of month 2, Seema runs the check:

| Item | Amount |
|---|---|
| Sum of `Account.Balance` for all US wallets | $38,614,212.36 |
| Balance of the USD safeguarding bank account (after in-transit items) | $38,600,212.36 |
| **Difference: customer balances exceed cash held** | **$14,000.00** |

Customers are owed $14,000 more than ApexWealth holds for them. Until someone explains it, ApexWealth must cover the gap with its own money. Safeguarding rules differ by country and licence; **Rekha**, head of compliance, checks the current rules for each. Seema asks the next question: "Which accounts are wrong?"

Nobody can tell her. `Account.Balance` is one number per customer. It is overwritten every time money moves. It has been overwritten about 41 million times since launch. There is no record of what any balance was yesterday, or why it changed.

Seema points out that you could compare with last week's backup. That would show **which** balances changed, but not **why**. Every wallet changed for many good reasons. At this moment, the problem is no longer just a bug. The design itself must change.

### How fractions of a cent became $14,000

In the next week, you work with **Amit**, the backend developer who wrote most of the wallet service. You rebuild every balance from the original gateway, UPI and bank records. The original code looked like this:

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

Thousands of companies would approve each of these lines in code review. Together they lose money in three ways:

- **Binary floating point cannot store most decimal fractions exactly.** `19.99 * 100` in `double` is `1998.9999999999998`. Turn it into `long` and you get **1998**, not 1999. One cent is lost.
- **Cutting off instead of rounding** always moves the number in the same direction. So the errors never cancel each other.
- **Rounding at every step** instead of once means each customer gets a slightly different answer, depending on the order of the steps.

The detailed rebuild splits the $14,000 like this:

| Source | Operations affected (months 1–2) | Error per operation | Direction | Total |
|---|---|---|---|---|
| Fee cut off by `(long)(fee * 100)` | 410,000 | 1 cent | Fee too small, wallet given too much | $4,100.00 |
| Cashback rounded per item, then per order, then on the balance | 6,600,000 | 0.1 cent on average | Wallet given too much | $6,600.00 |
| USD to INR transfers calculated in `double`, rounded on each half | 1,100,000 | 0.3 cent on average | Wallet given too much | $3,300.00 |
| **Total** | **8,110,000** | | | **$14,000.00** |

```mermaid
pie title Where the 14,000 dollars came from
  "Per-step cashback rounding" : 6600
  "Truncated fee calculation" : 4100
  "FX legs computed in double" : 3300
```

*No single operation was wrong by more than one cent. Eight million operations were wrong by less than that.*

This cashback example shows the problem of rounding at each step. A customer buys three items at $1.15 each, with 1.5% cashback:

| Method | Calculation | Cashback |
|---|---|---|
| Round per item (the month-1 code) | 3 × round(1.15 × 0.015 = 0.01725) = 3 × $0.02 | **$0.06** |
| Round once on the order total | round(3.45 × 0.015 = 0.05175) | **$0.05** |

That is one cent per order. Across 6.6 million cashback calculations with different shopping baskets, the average error was about a tenth of a cent, always to the customer's benefit.

"One cent," Amit says. "Nobody will ever call us about one cent."

"That's the problem," Seema says. "If it were ten dollars, somebody would have called on the first day."

> **Aha!** Random errors cancel each other. **One-sided** errors add up. If a gap grows steadily with the number of operations, it is a one-sided error, not bad luck.

> **Mini-challenge:** does per-item rounding always help the customer? Try three items at **$0.90** each with the same 1.5% cashback.

<details><summary>Answer</summary>

No.

- Per item: 0.90 × 0.015 = 0.0135 rounds to $0.01, so the basket earns **$0.03**.
- On the total: 2.70 × 0.015 = 0.0405 rounds to **$0.04**.

This customer loses a cent. The direction depends on the prices. In month 1, the error helped customers because of ApexWealth's real mix of prices. Either way, it is an error you cannot explain to an auditor. Round once, on the total.

</details>

### The same week: $500 spent twice

On the Wednesday of the same week, Pankaj's recon marks one customer. The wallet shows **$100.00**, but the two transfers sent that day total **$800.00**. The customer started the day with **$500.00**.

The customer tapped "Send $400" on their phone. A moment later, they tapped "Send $400" on their tablet, to a different person. The two requests reached two API servers 6 milliseconds apart. Each server did this:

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

*This is a classic lost update. With the default READ COMMITTED isolation level, both reads see 500.00, and the second write silently replaces the first.*

The correct result was: one transfer approved, one rejected for not enough money, and a balance of $100.00. Instead, ApexWealth paid out $400.00 that it did not hold. The customer was not cheating. They were checking if the app had sent the first transfer. A cheater would have tapped twenty times.

### Why nobody could audit it

Seema asks how the $500 became $100. The honest answer is: "We cannot show you." The `Account` table has one row per customer and one `Balance` column. The application log has the API calls. But logs keep only some events, are deleted after 30 days and are not made to be proof.

```mermaid
timeline
  title Year 1, month 2, the ledger crisis
  section Close day 3
    Monday : Seema finds customer balances exceed safeguarded cash by 14,000 dollars
    Monday evening : ApexWealth covers the gap from its own funds
  section Same week
    Wednesday : A 500 dollar balance pays out 800 dollars
    Thursday : Amit and you start rebuilding balances from gateway and bank records
  section Week after
    Monday : Forensic breakdown explains the full 14,000 dollars
    Wednesday : Design review approves double-entry, append-only, integer minor units
    Friday : Rekha asks for an audit trail that admins cannot edit
```

### The review

You start the design review with the month-1 code on the screen. You say what Seema had already told you in private: "Amit wrote this the way almost every tutorial writes it. `double` is the default number type in half the examples on the internet. The code review approved it. The type system accepted it. We had no `Money` type, no ledger and no reconciliation. The system allowed it."

Amit, to his credit, writes most of the new version.

The findings:

1. **Amounts were `double`**, and changing to and from cents cut digits off.
2. **Rounding happened at every step**, with no named rounding mode.
3. **The balance was the only record.** A column that can change, with no history, cannot be checked, reconciled or corrected.
4. **The balance check and the debit were not one step (atomic).** Two requests could pass the same check.
5. **No idempotency on transfers.** A retried request could be recorded twice. It had not happened yet, but it would have.
6. **Admins could run `UPDATE Account SET Balance = ...`** from a support tool, with no record of who did it or why.

The decision: rebuild the wallet on a **double-entry, append-only ledger** with integer minor units. Do it before the robo-advisor starts in year 2, when the ledger will hold fund units as well as cash.

## How the business actually works

First comes the accountant's way of writing, in small steps. Then money in code, and the lock that stops two requests from spending it twice.

### Debits and credits in plain English

**In plain English:** you never write "money appeared" or "money disappeared". You write where it came **from** and where it went **to**, as two equal halves. If the halves do not match, you know at once.

Forget the everyday meanings of "debit" and "credit". In accounting, they only mean **left column** and **right column**.

Imagine each account is a page in a notebook with a line down the middle.

- Every transaction writes on at least two pages.
- It writes something on the **left (debit)** side of one page.
- It writes the same total on the **right (credit)** side of another page.

Money does not appear or disappear. It moves from one page to another. So the books always balance: for every left, there is an equal right.

Whether a debit makes an account bigger or smaller depends on the type of account:

| Account type | What it means | Normal balance | Increased by | ApexWealth examples |
|---|---|---|---|---|
| **Asset** | What the company owns or is owed | Debit | Debit | Safeguarding bank account, card settlement receivable |
| **Liability** | What the company owes others | Credit | Credit | **Customer wallets**, money owed to merchants |
| **Equity** | What's left for the owners | Credit | Credit | Share capital, retained earnings |
| **Revenue** | What the company earned | Credit | Credit | Fee revenue, FX revenue |
| **Expense** | What the company spent | Debit | Debit | Card processing fees, chargeback losses |

The whole system depends on one equation:

**Assets = Liabilities + Equity** (equity is the owners' share; over time, revenue and expenses move into equity).

This part confuses every engineer once. ApexWealth receives $100 from a customer. Two things happen:

- Its **bank account (an asset) goes up**. Asset up is a debit.
- Its **customer wallet (a liability) goes up**, because it now owes the customer $100. Liability up is a credit.

They are equal and opposite, so the books balance.

This is also why your own bank "credits" your account when you get paid. Your account is the bank's liability. In the bank's books, owing you more is a credit.

> **Aha!** A wallet company that thinks customer balances are "our money" will make bad decisions about safeguarding, interest and risk. They are debts. The cash in the safeguarding account backs them, and the two should match every day.

**The everyday example:** a coat desk at a wedding. Each coat taken in adds a coat to the rail (something held) and a ticket to a guest's pocket (something owed). At midnight, coats must equal tickets.

If there is one ticket too many, somebody goes home cold. That is Seema's check, with coats instead of dollars. But a missing coat has an owner.

Money has no name on it. So a shortage belongs to nobody until a ledger lets you follow every movement.

> **Boundary check:** books that balance are not always **correct**. Double-entry catches mistakes that make one side bigger. It cannot catch a mistake made the same way on both sides. Examples: $40 recorded instead of $400 on both lines, the wrong customer credited, a forgotten transaction. A trial balance (check of totals) shows none of these. So the ledger is used together with [reconciliation](#fin-payments/h-reconciliation-proving-the-money-actually-moved) against outside records.

**Edge cases and exceptions:**

- **Contra accounts** have the opposite normal balance to their group. For example, an allowance for doubtful receivables (money you may never collect) is an asset with a credit balance. Save `normal_side` for each account, as the data model does. Never guess it from the GL (general ledger) code.
- **A wallet with a debit balance** means the customer owes ApexWealth, for example after a chargeback on money already spent. Finance reports it as a receivable. Mark it clearly; do not hide it.

> **Mini-challenge:** B receives $40.00 from A. A first draft records "debit B, credit A", because "receiving is a debit". What is wrong, and what does the trial balance say?

<details><summary>Answer</summary>

The sides are the wrong way round. Wallets are liabilities. ApexWealth owes B **more** (a credit to B) and A **less** (a debit to A).

The trial balance shows nothing, because debits still equal credits. The first sign is two support tickets. So records should come from named, tested templates for each transaction type, not from each caller choosing the sides.

</details>

### The chart of accounts

The **chart of accounts** is the list of every account the ledger can record to. Each has a number, a type and a normal balance. Customer wallets are one account in the general ledger. Under it, a **sub-ledger** holds one account per customer.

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
| 2900 | Suspense (items not yet reconciled) | Liability | Credit | Each currency |
| 3000 | Equity | Equity | Credit | USD |
| 4010 | Fee revenue | Revenue | Credit | Each currency |
| 4020 | FX revenue | Revenue | Credit | Each currency |
| 5010 | Card processing expense | Expense | Debit | USD |
| 5020 | Chargeback losses and fees | Expense | Debit | USD |

Two design rules go with it:

- **One account holds one currency.** "FX position USD" and "FX position INR" are separate accounts. A transaction balances **in each currency**, never across currencies.
- **Account codes do not change.** Reports, recon and auditors depend on them. You add accounts; you do not renumber them.

**In plain English:** the chart is a menu of places where money can be. A record to anything not on the menu is rejected. For example, a developer who writes to an account called "other" gets an error, not a new account. So "where did the money go?" is a simple search, not an investigation.

**The everyday example:** in a post office, there is a shelf with one labelled box for each street. Labels never change, so Tuesday's worker finds Monday's post where it was left. A new street gets a new box.

The **sub-ledger** is a shelf inside a box: box 2010 has a small box inside for each customer.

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

*Every record in this chapter uses only these accounts. A new product means new accounts, not new columns.*

**A worked example: cashback gets its own account.** In month 1, cashback went straight into `Balance`, so nobody knew what it cost. In the rebuild:

1. You ask Seema what cashback **is**: a marketing cost.
2. You add one account, for example **5030 Cashback expense** (an illustrative code).
3. You write one template: debit 5030, credit the customer's 2010 account, rounded once on the order total.

Three months later, one query on 5030 tells Rajesh what cashback cost.

> **Boundary check:** the chart is an agreement with finance and the auditors. Adding an account is cheap. Changing what an existing account **means** silently changes every old report. Whether cashback is a cost or a reduction of revenue is an accounting decision. You build it; you do not decide it.

**Edge cases and exceptions:**

- **Suspense (2900) is only a waiting place.** Every item needs an owner and an age. A suspense balance that only grows will slowly become another $14,000.
- **Sub-ledger and control account (the total account) must match.** If the customer accounts do not add up to the 2010 total, someone recorded something directly in the control account. Block this in code.

### Journal vs ledger

Two words that seem the same but are not:

- The **journal** is the diary. It records each **transaction** in time order: "at 14:02, Customer A sent $40 to Customer B", with all its lines (debit this, credit that).
- The **ledger** is the filing cabinet. It holds the **same lines**, sorted by **account**. So you can see every movement on Customer A's account, or on fee revenue, in one place.

**Posting** means writing the lines of a journal transaction to their ledger accounts. In a database, the journal and ledger are usually one table of entries seen in two ways: grouped by transaction, or grouped by account. A **trial balance** lists every account's balance and checks that total debits equal total credits.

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

*One event becomes one journal transaction with two or more lines. Each line goes to one ledger account.*

**In plain English:** the journal answers "what happened, in order?" The ledger answers "what happened to **this** account?" The facts are the same; only the sorting is different.

**The everyday example:** a cricket score book. The ball-by-ball list is the journal. The batting card for each player is the ledger.

At breaks, the scorers check that runs by batters plus extra runs equal the team total: a trial balance. But a ball touches one batter. One journal transaction can touch four accounts in two currencies, and it must balance in **each**.

**A worked example.** A sends B $40.00 (T1), then takes out $200.00 with the $1.50 fee (T2), as in movements 3 and 4 below.

- The journal shows T1's two lines, then T2's three.
- The ledger groups the same five lines by account. A has two debits ($40.00 and $201.50) and B has one credit ($40.00). The bank has one credit ($200.00), and fee revenue has one credit ($1.50).
- Debits are $241.50 and credits are $241.50.

In the database it is one `ledger_entry` table, seen with `GROUP BY transaction_id` or `GROUP BY account_id`.

> **Boundary check:** journal and ledger are **views** (ways of looking), not two data stores. Two tables written by two pieces of code are two versions of the truth, and they can disagree. One valid exception: an ERP (company accounting system) general ledger that receives **daily totals** from your sub-ledger. That handover needs its own daily reconciliation.

**Edge cases and exceptions:**

- **"In order" can mean three things:** `posted_at`, `value_date` and `entry_seq`. A top-up recorded at 00:03 can have yesterday's value date (the date the money counts). So every report must say which one it uses.
- **"One debit, one credit" is not true.** A withdrawal with a fee has three lines, and an FX transfer has four. Code that expects two lines breaks on the first fee.

### Every money movement as balanced entries

**In plain English:** every money feature is really a small recipe of debits and credits. Write each recipe once and test it. Then the ledger stays correct, however often the feature runs.

Six recipes follow. In each table, debits are in one column and credits in the other. The totals must match in each currency.

#### 1. Card top-up: $100.00, with a $2.70 fee absorbed

The numbers match [Chapter 1](#fin-payments): the customer pays $100.00, the acquirer settles $97.30 and keeps $2.70 in fees.

| Step | Account | Debit | Credit |
|---|---|---|---|
| Capture | 1100 Card settlement receivable | $100.00 | |
| | 2011 Customer A: pending | | $100.00 |
| Settlement | 1010 Bank: safeguarding USD | $97.30 | |
| | 5010 Card processing expense | $2.70 | |
| | 1100 Card settlement receivable | | $100.00 |
| Release after risk window | 2011 Customer A: pending | $100.00 | |
| | 2010 Customer A: available | | $100.00 |

After all three steps:

- the receivable is zero;
- the customer has $100.00 available;
- the bank holds $97.30 more;
- ApexWealth's expense shows the $2.70 it chose to pay.

Customer balances went up by $100.00, but the bank only by $97.30. So ApexWealth must add $2.70 of its own money to the safeguarding account. This shows the cost of paying the fee yourself.

#### 2. UPI top-up: ₹5,000.00

| Step | Account | Debit | Credit |
|---|---|---|---|
| UPI success confirmed | 1110 UPI settlement receivable | ₹5,000.00 | |
| | 2020 Customer C: available | | ₹5,000.00 |
| NPCI settlement cycle | 1015 Bank: safeguarding INR | ₹5,000.00 | |
| | 1110 UPI settlement receivable | | ₹5,000.00 |

A successful UPI payment is final, so the money is available at once. There is no fee, if zero MDR applies (check the current rules and your PSP contract).

#### 3. Wallet-to-wallet transfer: $40.00 from Customer A to Customer B

| Account | Debit | Credit |
|---|---|---|
| 2010 Customer A: available | $40.00 | |
| 2010 Customer B: available | | $40.00 |

No cash moves. ApexWealth owes A $40 less and B $40 more. Total liabilities do not change. This is why transfers inside the company are instant and free: only the person ApexWealth owes changes.

#### 4. Withdrawal with a fee: $200.00 out by instant payment, $1.50 fee

| Account | Debit | Credit |
|---|---|---|
| 2010 Customer A: available | $201.50 | |
| 1010 Bank: safeguarding USD | | $200.00 |
| 4010 Fee revenue | | $1.50 |

There are three lines, and they still balance: $201.50 = $200.00 + $1.50. The fee becomes revenue at the moment it reduces what you owe the customer.

#### 5. Refund of an unused card top-up: $100.00

The customer asks for their $100 top-up back before spending any of it. ApexWealth refunds the card, and the acquirer takes the money from ApexWealth.

| Account | Debit | Credit |
|---|---|---|
| 2010 Customer A: available | $100.00 | |
| 1010 Bank: safeguarding USD | | $100.00 |

The acquirer usually does **not** return the first $2.70 processing fee (check your contract). So it stays in 5010 as a cost. The refund is a **new** transaction that points to the first top-up. The first one is not changed.

#### 6. Cross-currency transfer: $200.00 from Customer A in the US to Customer C in India

Illustrative rates: the mid-market (middle) rate is **$1 = ₹84.00**. ApexWealth's customer rate is 1% worse, **₹83.16**. Customer C receives $200.00 × 83.16 = **₹16,632.00**. Sending money across borders has its own licences, limits and reporting; check the current rules.

Each currency must balance on its own. So the transaction uses the two FX position accounts as a bridge:

| Currency | Account | Debit | Credit |
|---|---|---|---|
| USD | 2010 Customer A: available | $200.00 | |
| USD | 1200 FX position USD | | $200.00 |
| INR | 1210 FX position INR | ₹16,632.00 | |
| INR | 2020 Customer C: available | | ₹16,632.00 |

USD debits ($200.00) equal USD credits ($200.00). INR debits (₹16,632.00) equal INR credits (₹16,632.00). Balanced.

At the end of the day, ApexWealth's treasury (money team) closes the position. It changes $200.00 into rupees at the mid rate, receives ₹16,800.00, and records the difference as revenue.

| Currency | Account | Debit | Credit |
|---|---|---|---|
| USD | 1200 FX position USD | $200.00 | |
| USD | 1010 Bank: safeguarding USD | | $200.00 |
| INR | 1015 Bank: safeguarding INR | ₹16,800.00 | |
| INR | 1210 FX position INR | | ₹16,800.00 |
| INR | 1210 FX position INR | ₹168.00 | |
| INR | 4020 FX revenue | | ₹168.00 |

Now both FX position accounts are zero again (USD: $200 credit, $200 debit; INR: ₹16,632 + ₹168 debit, ₹16,800 credit). The spread (price difference), **₹168.00** (worth **$2.00** at mid), is in FX revenue. In real treasury work, the exchange happens at a market rate that differs from the morning's mid rate.

The difference is an FX gain or loss. The principle is the same.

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

*The check, entries, projections (saved totals) and outgoing message are all saved together, or nothing is saved.*

**The everyday example:** a restaurant's recipe cards. A new cook does not invent the biryani. Product teams order dishes; they do not write recipes.

> **Boundary check:** each recipe is right only under its stated conditions (fee absorbed, zero MDR, one FX closing at the end of the day). If a condition changes, the recipe changes. Finance decides the accounting treatment. Your job is to turn it into a named, tested template.

**Edge cases and exceptions:**

- **Chargeback after the money is spent.** A adds $100.00, sends it all to B, then disputes the card payment. B did nothing wrong, and A's wallet is empty. So record **debit 5020, credit 1010** (or a receivable from A, if finance prefers) and open a case to get the money back. The chargeback cannot fail for lack of balance, because the money is already gone ([Chapter 1](#fin-payments/h-chargebacks-the-customer-s-bank-takes-the-money-back)).
- **Partial refunds** are new transactions that point to the first one. Keep a "refunded so far" total. The ledger alone will not stop refunds from being bigger than the first payment.
- **The rate changed after the quote.** C must receive the quoted ₹16,632.00. Save the quote (rate, expiry, ID) and record at that rate. If it has expired, give a new quote.

### Pending, held and available balances

"What's my balance?" has at least three honest answers. Customers, support staff and regulators each mean a different one:

**In plain English:** some money is on its way in and is not safe to spend yet. Some is promised to a payment going out and must not be spent twice. Show both, and keep them apart from the money that is really free.

- **Posted balance:** the total of all recorded entries on the customer's **available** account.
- **Pending:** money on its way **in** that cannot be spent yet, such as a card top-up waiting for settlement. ApexWealth keeps it in a separate **pending** account (2011), so it never mixes with money you can spend.
- **Holds:** money **reserved** for something not yet finished, such as an outgoing instant payment that is not confirmed yet. A hold does not move money. It reduces what can be spent.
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

The second $300 request is rejected because the **hold** from the first one already reduced the available money. This is how holds stop a double spend for actions that take seconds or minutes.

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

*A hold always ends in one of three ways. Take care with "Expired". The rail may report success later for an expired hold, and then the entry is still recorded. So make expiry times longer than the rail's slowest confirmation.*

**The everyday example:** hotel check-in. The receptionist blocks an amount on your card. Your spending limit goes down at once, but nothing is charged.

When you leave, they take the minibar bill and free the rest. If you disappear, the block expires. But your card bank holds the hotel's block, outside the hotel's books.

ApexWealth's hold is in the same database as the balance. So the money check and the hold happen in one transaction. That is why it stops a double spend.

> **Boundary check:** a hold reduces what can be **spent**. It is not an entry. So the trial balance never sees it, and safeguarding uses **posted** balances. A hold protects only code that checks it. A batch job that ignores holds can still make a wallet negative. If the rail gives no answer while a hold is active, keep the hold. The transfer waits in `OutcomeUnknown` (see the state machine below) until a status check gives a clear answer.

**Edge cases and exceptions:**

- **Partial capture.** You may capture less than a $300.00 hold. Record the final amount and free the rest in the same transaction, so the customer is never charged by both.
- **Many small holds.** Ten unfinished $30.00 payments reduce the available money by $300.00. The check adds up **all** active holds. `held_minor` on the balance row makes this cheap.

### Append-only: reversals, not edits

**In plain English:** once money is written down, it stays written down. To fix a mistake, add one line that cancels it and one line that does it right. Later readers can see the whole story.

The rule has no exceptions: **never UPDATE and never DELETE journal transactions or entries.** The application must not do it. Support must not do it. A DBA (database administrator) fixing a bug must not do it.

"It's one wrong digit," Pankaj says. "Can't support just correct it?"

"Then the customer asks why the number is different today," Seema says. "What do we show them?"

An edit destroys proof. If an entry can change, the ledger cannot show what was true yesterday.

An auditor cannot trust it. A bug that damages one entry can silently damage history. A careful accountant with a pen crossed out a mistake and wrote the fix next to it. They never used white correction fluid.

A worked example. A support agent sends $40.00 from Customer A to Customer B. It should have gone to Customer D.

| Txn | Kind | Account | Debit | Credit | Links |
|---|---|---|---|---|---|
| T1 | P2P transfer | 2010 Customer A | $40.00 | | |
| | | 2010 Customer B | | $40.00 | |
| T2 | Reversal | 2010 Customer B | $40.00 | | `reverses = T1` |
| | | 2010 Customer A | | $40.00 | |
| T3 | P2P transfer | 2010 Customer A | $40.00 | | `corrects = T1` |
| | | 2010 Customer D | | $40.00 | |

The result: A is down $40, B has no change, D is up $40. The history shows the mistake, the reversal and the fix, each with who did it and why.

If B had already spent the $40, the reversal cannot make B's balance negative. Instead, the $40 becomes a **receivable from B** (a case to get it back). ApexWealth gives D the money from its own funds while it collects. The ledger records exactly that too.

Closed accounting periods follow the same idea. After a month is closed, you fix a later-found mistake with entries in the **current** period that point to the old ones. You never open a closed month again.

> **Watch out!** "Soft delete" (an `is_deleted` flag) is an edit in another form. So is a "status" column on an entry that can change from `posted` to `cancelled`. If any value on a recorded entry can change, the ledger can be changed.

But on paper, the crossed-out ink is still there. In a database, "append-only" is only a promise until something enforces it. So ApexWealth uses **append-only ledger tables** (the database rejects UPDATE and DELETE) and keeps digests outside the database.

```mermaid
flowchart LR
  T1["T1 P2P transfer<br/>A to B, 40.00"] --> T2["T2 Reversal<br/>reverses T1"]
  T2 --> T3["T3 P2P transfer<br/>A to D, 40.00<br/>corrects T1"]
  T1 -.->|"never edited,<br/>never deleted"| KEEP["Audit trail keeps<br/>all three"]
  T2 -.-> KEEP
  T3 -.-> KEEP
```

*The mistake, the undo and the fix: three transactions, each with its own person and reason.*

> **Boundary check:** append-only stops history from being **rewritten**. It does not make history **correct**. The table also only grows: 1.5 million entries a day in year 1 and 11 million in year 3 (the story's illustrative figures). So plan date partitioning and archiving (moving old data out) from the first day. It is also the wrong place for anything that must be deletable. So personal data stays out of entries.

**Edge cases and exceptions:**

- **Reversing a reversal.** Support reverses T1 by mistake. Do not delete T2. Record T4 that reverses T2. It looks untidy, but it is honest and can be audited.
- **Closed periods.** A March error found in May is fixed with May entries that point to March. If the error is large, finance decides whether to publish new March figures. It is not a database edit.

### Balance as a projection, and snapshots

**In plain English:** entries are the truth. A saved balance is a running total kept for speed. You keep it, and you regularly add up the entries again to prove it is still right.

If balances come from entries, you calculate one by adding up an account's entries. For a customer with 300 entries, this is easy. The **fee revenue** account gets an entry for every fee, so it has millions of rows.

The answer is two kinds of **projection** (saved results). Both are calculated from entries, and both can be checked:

1. **The live balance row** (`account_balance`): one row per account with `posted_minor`, `available_minor` and a `version`. It is updated **in the same database transaction** as the entries that change it. The transfer code reads and locks this row to check the money. It is fast, and it is a cache: it must always equal the total of the entries.
2. **Snapshots** (`balance_snapshot`): the balance at a given entry sequence number, written at the end of each day. To calculate the balance at any time, start from the last snapshot and add the entries after it.

A worked example for Customer A (normal balance: credit):

| Item | Entry seq | Side | Amount | Running balance |
|---|---|---|---|---|
| Snapshot at end of day 14 | 1,000,000 | | | $412.50 |
| Wallet transfer received | 1,000,451 | Credit | $100.00 | $512.50 |
| P2P transfer sent | 1,002,980 | Debit | $40.00 | $472.50 |
| Instant withdrawal fee | 1,003,114 | Debit | $1.50 | $471.00 |
| **Balance now** | | | | **$471.00** |

Every night, a control job calculates each account again as `snapshot + entries since`. It compares this with `account_balance`. Any difference is a **P1 incident** (top priority).

Either a bug changed the saved value without an entry, or someone edited it. With an Azure SQL **updatable ledger table** for `account_balance`, even that edit leaves a history that shows tampering (see the data model section).

**The everyday example:** a bank passbook (small account book). Each line shows the balance so far. When the book is full, the new one starts with "balance brought forward".

That is a **snapshot**. But one clerk writes a passbook in a clear order, and a database has many writers. So the number order is not always the order of saving (commit).

> **Boundary check:** you can trust a saved total only as much as the check that compares it with the entries. If someone turns off the nightly job, or only marks its alerts as seen and never solves them, the saved total slowly becomes the truth again.

**Edge cases and exceptions:**

- **Sequence order is not commit order.** `entry_seq` is given when the row is **inserted**. Transaction Y takes seq 1,000,449 but saves just after midnight. X takes 1,000,450 and saves just before. A midnight snapshot "as of seq 1,000,450" then misses Y for ever. Start snapshots after a safety delay, and set the limit below the oldest transaction still open.
- **Sequences have gaps.** `CACHE 1000` skips numbers after a restart, and rollbacks (cancelled transactions) use up numbers. Never assume `entry_seq` has no gaps.

### Money in code: integer minor units and `decimal`

**In plain English:** count money in whole cents (or paise, or yen). Do rate maths in a decimal type that works in base 10. Change the answer back to whole units once, with a rounding rule that someone chose on purpose.

**The everyday example:** a shop's cash box holds only whole coins. When a bill comes to $10.004, the cashier applies the shop's rule once and prints a receipt in whole cents. `double` is a cashier who **weighs** the coins instead of counting them: nearly right for most customers, slightly wrong for some.

But a cash box has one currency. A ledger has yen, dollars and dinars, each with a different smallest coin.

#### Why `double` fails

`double` stores numbers in **binary**. You cannot write 1/3 exactly in decimal (0.3333...). In the same way, you cannot write 1/10 exactly in binary. So most prices are stored as the nearest binary fraction. The small errors appear when you multiply, add or cut off:

| Expression | `double` result | Exact answer | Problem |
|---|---|---|---|
| `0.1 + 0.2` | 0.30000000000000004 | 0.3 | Equality checks fail |
| `(long)(19.99 * 100)` | 1998 | 1999 | Truncation loses a cent |
| `Math.Round(2.675, 2)` | 2.67 | 2.68 (half away from zero) | 2.675 is stored as 2.67499999... |
| `Math.Round(2.675m, 2)` with `decimal` | 2.68 | 2.68 | Correct: `decimal` stores 2.675 exactly |
| Sum of 0.1 ten times | 0.9999999999999999 | 1.0 | Errors accumulate |

#### What to use instead

- **Store** amounts as **integer minor units** (`bigint` in SQL, `long` in C#) plus an **ISO 4217 currency code**. $12.34 is `1234 USD`; ¥1,234 is `1234 JPY`; KWD 1.234 is `1234 KWD`. Integers add, compare and total exactly. A `bigint` holds up to about 9.2 quintillion minor units (2^63 − 1), about $92 quadrillion in cents.
- **Calculate** with **`decimal`** when you need fractions: fee rates, FX rates, interest. .NET `decimal` is a 128-bit type. It stores a 96-bit integer scaled by a power of ten, with **28–29 significant digits**. It stores 0.1 exactly. It has **no NaN or Infinity**, so dividing by zero throws an error instead of silently giving a bad value.
- **Change** from `decimal` back to minor units **once**, with a named rounding mode.

In APIs and messages, send amounts in one of two ways. Use integer minor units with the currency. Or use a decimal **text** with exactly the currency's number of decimal places (as ISO 20022 does). Never send a JSON number that a client might read as a float.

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

Take the exponent from the ISO 4217 list (kept by SIX), not from `* 100` written in your code. The list changes: Bulgaria moved to the euro on 1 January 2026, so BGN is now an old, unused code.

A system that assumes two decimals everywhere will one day give a yen customer 100 times too much, or a dinar customer 10 times too little.

#### Rounding modes

Sometimes an exact result has more decimal places than the currency allows. Then you must round, and **how** you round is a business decision. These are the common modes, with the .NET names in `MidpointRounding`, at two decimal places:

| Mode | .NET name | 2.345 | 2.355 | −2.345 | 2.3451 |
|---|---|---|---|---|---|
| Half away from zero ("school rounding") | `AwayFromZero` | 2.35 | 2.36 | −2.35 | 2.35 |
| Half to even ("banker's rounding") | `ToEven` (the default) | 2.34 | 2.36 | −2.34 | 2.35 |
| Toward zero (truncate) | `ToZero` | 2.34 | 2.35 | −2.34 | 2.34 |
| Down (floor) | `ToNegativeInfinity` | 2.34 | 2.35 | −2.35 | 2.34 |
| Up (ceiling) | `ToPositiveInfinity` | 2.35 | 2.36 | −2.34 | 2.35 |

**Why banker's rounding exists:** half-up always pushes exact halves up. Over many values, this adds a bias (steady error in one direction). Round the ten values 0.005, 0.015, ..., 0.095 (exact total **$0.50**) to cents:

| Mode | Rounded values | Sum | Bias |
|---|---|---|---|
| Half away from zero | 0.01, 0.02, 0.03, 0.04, 0.05, 0.06, 0.07, 0.08, 0.09, 0.10 | $0.55 | +$0.05 |
| Half to even | 0.00, 0.02, 0.02, 0.04, 0.04, 0.06, 0.06, 0.08, 0.08, 0.10 | $0.50 | $0.00 |

"Five cents too much," Amit says. "On ten tiny values."

"And always in the same direction," Seema says. "We know how that ends."

The "right" mode depends on the contract, the regulator and the product.

- Fees shown to customers are often half-up, because customers expect it.
- Interest and fund calculations often use half-even, to avoid a steady bias.
- Tax rules sometimes set their own mode.

ApexWealth's rule: **every rounding call names its mode**, and the product specification states the mode for each calculation. `Math.Round(x, 2)` without a mode is an error in the code checker (lint).

#### Where to round

**Round once, at the moment an amount becomes a ledger record.** Before that, calculate everything in `decimal` at full precision.

| Calculation | Round where? | Why |
|---|---|---|
| Fee on a top-up | When the fee entry is created | The fee is a posting |
| Cashback on a basket | On the basket total, not per item | One posting per order |
| FX conversion | Once, on the converted amount, after applying the customer rate | Rounding the rate first changes the result |
| Interest accrual | Add interest daily at full precision; round when interest is **paid** | Rounding every day loses fractions |
| Splitting an amount | Give out the leftover clearly | Rounding each share alone loses or creates cents |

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

*Rounding is a step with an owner and a mode. It does not happen inside every line of arithmetic.*

#### Allocating remainders

Splitting $100.00 three ways gives $33.333... each. If you round each share, you record $33.33 three times: **$99.99**. A cent has disappeared, and the transaction will not balance. If you round up, you create a cent.

The fix is **allocation by largest remainder**:

1. Give everyone the share rounded down.
2. Give out the leftover minor units, one each, to the shares with the largest fraction parts.
3. If two are equal, use a fixed rule, such as list order.

| Amount | Split | Floor shares | Left over | Final shares | Sum |
|---|---|---|---|---|---|
| $100.00 | 3 equal | $33.33, $33.33, $33.33 | 1 cent | **$33.34**, $33.33, $33.33 | $100.00 |
| ₹1,000.00 | 3 equal | ₹333.33 × 3 | 1 paisa | **₹333.34**, ₹333.33, ₹333.33 | ₹1,000.00 |
| ¥1,000 | 3 equal | ¥333 × 3 | ¥1 | **¥334**, ¥333, ¥333 | ¥1,000 |
| KWD 10.000 | 3 equal | KWD 3.333 × 3 | 1 fils | **KWD 3.334**, KWD 3.333, KWD 3.333 | KWD 10.000 |
| $10.00 | 47.5% / 31.25% / 21.25% | $4.75, $3.12, $2.12 (exact $3.125, $2.125) | 1 cent | $4.75, **$3.13**, $2.12 | $10.00 |

In the last row, the second and third shares have the same fraction (0.5 of a cent each). The extra cent goes to the earlier share by list order. Whatever tie rule you choose, make it always give the same result and write it down, because someone will ask why their share got the extra cent.

In year 2, the same method splits a fund's fees across share classes ([Chapter 5](#fin-portfolio-nav)).

> **Boundary check:** integer minor units make **storing and adding** exact, but not **multiplying by a rate**. That still needs `decimal` and one rounding step. And `decimal` is exact only within 28–29 significant digits: 1 ÷ 3 is still cut off. You get exact results by rounding at the right place with the right mode, not just from a type.

**Edge cases and exceptions:**

- **JSON numbers above 2^53.** JavaScript reads JSON numbers as `double`, which is exact only up to 9,007,199,254,740,991. Wallets will not come near this in cents, but totals and fund units can. Send large totals as text.
- **SQL Server's `money` type** has four fixed decimal places and can lose precision when multiplying and dividing. Use `bigint` minor units and `decimal(p, s)` rates. If you already have `money` columns, check the current docs.
- **Providers do not always follow ISO 4217.** Some processors use a different exponent for a few currencies. Convert at the adapter (the boundary code) into your own `Money`, test each currency, and check each provider's current currency table.

### Concurrency: why two $400 transfers can't both pass

The $500 double spend was a **lost update**: two transactions read the same balance, both decided it was enough, and the second write replaced the first. There are four standard fixes. The Databases track explains the locking behind each one in its [concurrency chapter](#db-concurrency).

**In plain English:** "is there enough?" and "take it" must be one step, with nothing possible between them. If two requests can both ask before either takes the money, both hear "yes".

**The everyday example:** a library has one copy of a popular book. Two readers see "available" online, and one finds the shelf empty. A good library makes you reserve at the desk, where the librarian checks the shelf and writes your name in one step.

The desk is the row lock. The people waiting behind you are the waiting requests. But two readers may each hold one book and wait for the other's.

A library only gets annoyed. A database finds this **deadlock** and stops one of them. The ordering rule below prevents it.

| Approach | How it works | Strengths | Weaknesses | ApexWealth use |
|---|---|---|---|---|
| **Optimistic version check** | Read balance and `version`; write with `WHERE version = @read`; zero rows means retry | No locks held while thinking. Very good when clashes are rare | Retries when many requests clash. Every writer must check the version | Saved totals updated by background jobs |
| **Pessimistic row lock** | `SELECT ... WITH (UPDLOCK, ROWLOCK)` inside the transaction, then check and write | The second request waits, then sees the new balance. No retries | Waiting when busy. Deadlock risk if the lock order changes | **The transfer handler** |
| **Atomic conditional update** | `UPDATE ... SET available = available - @amt WHERE id = @id AND available >= @amt`; zero rows means insufficient funds | One statement, one trip to the database | Hard when the decision needs more than one row or a set of rules | Simple debits on one account |
| **SERIALIZABLE isolation** | The database behaves as if transactions ran one at a time | Strongest guarantee | Locks on ranges of rows, more waiting and deadlocks. Easy to overuse | Rarely, for small critical parts |

"Why don't we take the strongest one everywhere?" Rajesh asks.

"Because then too many people wait," you say. "For one transfer, we lock two rows, not the whole shop."

ApexWealth's transfer handler uses the **pessimistic row lock**, with one rule that prevents deadlocks: **always lock accounts in ascending account-ID order** (lowest ID first). Suppose transfer X locks A then B, and transfer Y locks B then A. They can deadlock. If both lock the lower ID first, one simply waits for the other.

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

*The same two requests, 6 ms apart. The lock makes them wait in a line instead of racing.*

**Hot accounts** (very busy accounts) need a different answer. Every fee adds a credit to 4010 Fee revenue. If every transfer had to lock the fee revenue balance row, every transfer in the company would wait for one row. ApexWealth's rules:

- **House accounts** (the company's own: fee revenue, FX revenue, processing expense) are **append-only with no live balance row**. Nothing checks their balance before recording, so nothing needs to lock them. Their balances come from snapshots and entries.
- If a house account does need a live balance (for example, operating money), split it into **N sub-accounts** (`4010-00` to `4010-15`). Pick one by hash (a fixed calculation on the ID), and add them up for reports.
- **Customer accounts** keep the locked balance row. A customer rarely makes transfers at the same moment, and when they do, waiting is the correct behaviour.

The [flash-sale case study](#sd-case-flash-sale) in the System Design track covers the general problem of busy rows during sudden bursts.

> **Boundary check:** a row lock protects rows in **one database**, against code that uses the lock. If you shard wallets (split them across databases), one transaction cannot cover both sides. You need a hold on the sender's shard, a credit on the receiver's and idempotent saga steps between them. Keep network calls out of locked sections: never call the payout rail while holding a balance lock.

**Edge cases and exceptions:**

- **`ORDER BY` does not order locks.** `ORDER BY account_id` sorts the **result**. The order of locks depends on the database's query plan. So the handler below locks the lower ID and then the higher ID in two separate statements ([eliminating deadlocks](#db-concurrency/h-a-systematic-method-for-eliminating-deadlocks)).
- **Row versioning.** Azure SQL Database turns on read committed snapshot isolation by default. So a plain `SELECT` returns the last saved version without waiting. The month-1 race did not need this, but it makes the race easier. `UPDLOCK` makes the money check lock and read the current row ([RCSI](#db-concurrency/h-rcsi-and-snapshot-isolation-reading-old-versions)).
- **Every writer follows the order**, including nightly jobs. If not, they deadlock with live transfers.

> **Mini-challenge:** to "make it faster", a teammate reads the balance without a lock hint and checks it in C#. Then they open a transaction that locks the row and records. Play the phone-and-tablet race again.

<details><summary>Answer</summary>

Both requests read $500.00 outside the transaction, and both pass. Then each one locks and records, one after the other. The lock puts the **writes** in a line, but not the **decision**.

So again $800 goes out from a $500 balance (or the `version` check throws a confusing error instead of a clear "insufficient funds"). The check must use the locked row, inside the transaction. Get speed by keeping that transaction short.

</details>

### Idempotent transfers

**In plain English:** every "move money" request has a ticket number chosen by the client. If the ledger sees the same ticket twice, it returns the first answer. It does not pay again.

A client that gets no answer in time will retry. Without protection, the retry records a second transfer. The fix from [Chapter 1](#fin-payments) works inside the ledger too:

1. The client sends an **idempotency key** with the transfer (`t-19ab`).
2. Inside the same transaction as the record, the handler looks up (`customer_id`, `idem_key`) in a `transfer_request` table **with an update lock**. If two retries arrive together, one waits.
3. If a row exists with the same request hash, return the saved result (the same transaction ID, or the same rejection). A different hash is a client error.
4. If not, record the journal transaction and insert the `transfer_request` row **in the same commit**. Either both exist or neither does.

The key and the entries are saved together. So the money can never move without the key being recorded. For the general pattern, see [How an idempotency key works](#services-resilience/h-how-an-idempotency-key-works). The outbox message carries the journal transaction ID as its `MessageId`, so the receivers can remove repeats too ([Idempotency: making repeats harmless](#messaging-delivery/h-idempotency-making-repeats-harmless)).

**The everyday example:** registered post. You are not sure your parcel was sent, so you show the receipt. The clerk says "already sent" and does not charge again.

A new parcel without a receipt is a second send, which is right, because you wanted a second one. But in an app, the key must be created **before** the first try and survive retries and restarts. If not, the retry looks like a new parcel.

**A worked example** (IDs illustrative). A customer is on a train.

1. A's app creates the key `t-19ab`, saves it and sends "$40.00 to B".
2. The handler records T-9001 and saves the key in the same commit.
3. The answer is lost in a tunnel.
4. Five seconds later, the app retries with `t-19ab`. The handler finds it, the hash matches, and it returns T-9001.

There is one transfer, however often the train forces a retry.

> **Boundary check:** a key removes **retries of one intent**, not **two intents**. The phone-and-tablet double spend was two taps with two keys. Only the money check under a lock stopped it. Keys are also kept for a limited time. So keep them much longer than any client keeps retrying.

**Edge cases and exceptions:**

- **Same key, different request body.** The hash is different, so the handler throws `IdempotencyConflictException`. Never return the old result for a new request.
- **Retry while the first is still running.** The `UPDLOCK, HOLDLOCK` read makes the second request wait, then find the saved row. Without it, the only last protection is the unique key on `journal_transaction`, which fails with an error.
- **Keys belong to one customer**, so the lookup is on (`customer_id`, `idem_key`).

### Event-sourced vs relational ACID ledgers

There are two serious ways to build the ledger storage.

**In plain English:** both keep a permanent history. A relational (table-based) ledger keeps the history **of money** in tables, and one transaction can lock several accounts. Event sourcing keeps a list of facts **for each thing** and replays it. The question is: which history must change together across accounts?

**The everyday example:** a hospital. The register for controlled drugs is strict, in columns: dose given, stock reduced, both signed together. A patient's notes are a story that grows. Money is like the register. The life story of each transfer and dispute is like the patient notes.

**Relational double-entry with ACID transactions** (all-or-nothing database changes). There are tables for accounts, journal transactions and entries. Saved balances are updated in the same transaction. Constraints and locks enforce the rules. The entries table **is** an unchangeable log of money events, even if nobody calls it that.

**Event sourcing.** Every change is saved as a domain event in a stream per aggregate (per account, or per transfer). You rebuild the state by replaying events. Read models (views for queries) are built later, in the background. The ledger entries become events such as `FundsHeld`, `TransferPosted`, `TransferReversed`.

| Concern | Relational ACID ledger | Event-sourced ledger |
|---|---|---|
| Balance check before debit | Lock or version-check the balance row in the same transaction | Optimistic concurrency on the version of the account's stream |
| Changing several accounts together (A debit and B credit) | One database transaction | Hard: there are two streams. It needs one "transaction" stream or a saga with compensation (undo steps) |
| Audit trail | Entries are append-only, plus ledger tables to show tampering | Built in: the events are the history |
| One-off queries (trial balance, "all fees in March") | SQL over entries | Needs a read model built for each question |
| Schema changes | Careful migrations on entry tables ([zero-downtime migrations](#db-schema-migrations)) | Event versions and upcasting (converting old events to new shapes) |
| Team experience | High | Lower; easy to get wrong in small ways |
| Best use | The main money ledger | Processes around it: transfer lifecycle, disputes, KYC case history |

"I like the column on the right," Amit says. "It never forgets anything."

"Look at the second row," you say. "A pays and B receives. In one database, that's one step. With two streams, it can stop in the middle."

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

*Month 1's design was in the bottom left. The target is the top left: append-only relational entries that show tampering.*

ApexWealth chooses a **relational, append-only double-entry ledger in Azure SQL Database**. The transfer **process** state (requested, held, posted, reversed) is kept as an event history next to it. The two are saved in one transaction.

Most regulated ledgers end up with this pattern. The Design Patterns track's principal interview question about event sourcing in a regulated area argues the same ([Q43](#dp-interview-principal/h-q43-seema-needs-a-tamper-evident-history-of-every-credit-limit-change-would-you-event-source-the-credit-domain-in-a-regulated-setting)). The full pattern is in [Pattern: Event Sourcing](#dp-cqrs-event-sourcing/h-pattern-event-sourcing).

**A worked example: one $40 transfer, both ways.**

- **Relational:** lock both balance rows, check, insert the journal and two entries, update both saved balances, commit. All happens or nothing happens.
- **Event sourcing with a stream per account:** add `FundsDebited` to A's stream (expecting version 41), then `FundsCredited` to B's (expecting 17). If the second add fails after the first worked, A is debited and B is not. Then you need a compensating (undo) event that every receiver understands.

That half-finished state is the main cost.

> **Boundary check:** "relational for the ledger" does not mean "no events". ApexWealth still publishes `TransferPosted` through the outbox. Large event-sourced ledgers exist, but they need careful stream design and a lot of work on read models. If your team has never run one in production, do not learn on the main ledger.

**Edge cases and exceptions:**

- **Money checks on a slow read model.** A read model two seconds behind will approve two $400 transfers from $500. Check against the stream's own version, never a read model.
- **Deleting personal data.** Personal data in unchangeable events needs crypto-shredding (delete the encryption key, so the data cannot be read). ApexWealth avoids the problem: entries and events carry only IDs.

## Boundaries, compliance and anti-patterns

Ten hard rules come first, then the design choices, then what a regulator wants to see.

> [!IMPORTANT]
> Never edit or delete a ledger entry. To fix a mistake, add a new entry that reverses it.

### Hard domain rules

**In plain English:** if you break any of these, ApexWealth goes back to month 2. Each rule matches a way that money has already been lost, on this page or in the war stories.

1. **Every journal transaction balances in each currency**: total debits equal total credits, checked before insert and again every night.
2. **Entries cannot change.** No UPDATE, no DELETE, no soft delete. Fix mistakes with reversals plus new entries, linked by ID.
3. **An account has one currency and one normal balance.** Movements between currencies go through FX position accounts.
4. **Amounts are positive integers in minor units.** The side (debit or credit) shows the direction. The currency's exponent comes from ISO 4217 data, not from code.
5. **Calculate in `decimal`; round once, with a named mode; give out leftovers clearly.**
6. **Balances are calculated results.** Any saved balance must equal snapshot plus entries. A mismatch is an incident.
7. **The money check and the debit are one step**, under a row lock or version check, with accounts locked in a fixed order.
8. **Every ledger record has an idempotency key**, saved in the same transaction.
9. **Customer liability accounts cannot go negative**, unless a credit product clearly allows it.
10. **Every entry records who, why and when**: the person or system, reason code, recorded time and value date.

Rule 10 looks like paperwork until somebody asks. For example, "support, wrong receiver, 14:20" explains a line in the book. "Fixed" explains nothing.

> **Boundary check:** rule 9 has planned exceptions. A credit product allows a negative balance on purpose (`allow_negative = 1`, approved by risk). A chargeback on spent money can make a wallet negative, because the money is gone. Both are recorded honestly and marked. What is not allowed: a money check that lets a normal wallet go negative.

> **Mini-challenge:** which rule does each idea break?
>
> - (a) "Store the fee as a negative credit line."
> - (b) "Add a `corrected_amount` column to `ledger_entry` for support fixes."
> - (c) "Record both FX sides as one transaction that balances at today's rate."
> - (d) "Skip idempotency records for internal transfers; they never time out."

<details><summary>Answer</summary>

- (a) Rule 4: amounts are positive, and the side shows the direction.
- (b) Rule 2: a column that can change means recorded entries can change.
- (c) Rules 1 and 3: balance **per currency**, through FX position accounts.
- (d) Rule 8: every call times out sometimes, including internal calls during a failover (switch to a backup).

</details>

### When to use which architecture

The first two rows hold the money. For every other row, ask what you would lose without it.

| Situation | Choose | Why |
|---|---|---|
| Main customer money ledger | Relational append-only entries in Azure SQL Database, append-only ledger tables | All-or-nothing changes across accounts, SQL for finance, shows tampering |
| Live balances for money checks | `account_balance` saved total in the same transaction, as an updatable ledger table | Fast, matches the entries, keeps history |
| Very many writes on house accounts | Append-only entries, balance calculated later, or split sub-accounts | Avoids busy rows |
| Transfer, dispute or KYC lifecycle | Event history or a state machine table next to the ledger | Records the process without making the money model harder |
| Wallet profiles or balance views with many reads | A read model, for example in Cosmos DB ([partitioning](#db-cosmos-partitioning)), fed by the outbox | Handle more reads; never the source of truth |
| Fast "show balance" in the app | Azure Managed Redis cache of the saved total, short TTL (lifetime) | Speed; money checks always go to SQL |
| Outside proof that history was not changed | Database digests in Azure confidential ledger or immutable Blob | Proof kept outside the database's own control |
| Daily proof files for auditors | Immutable Blob Storage with a locked retention policy | WORM records |

> **Why Azure SQL for the money, and not Cosmos DB?** A transfer takes money from A and gives it to B. Both rows must change together, or neither. In Azure SQL, one transaction covers both accounts. In Cosmos DB, a normal transaction ends at one partition key value, and two accounts have two keys. Cosmos DB is strong for views with many reads. **I'd change when** the data is only such a copy, never the truth. [Duel in detail](#why-sql/h-sql-or-nosql)

> **Boundary check:** every row after the first two is a **copy** or **proof**, never the truth. Decisions that move money read SQL under a lock. This design is for millions of entries a day. A small internal ledger needs only the first two rows until a measured problem needs more.

### Regulatory and risk boundaries

This is not legal, tax or accounting advice. Check the current rules with compliance and your auditors.

**In plain English:** regulators care about three things. Customer money is kept separate and fully covered. Every movement can be proved years later. And nobody, including your own staff, can secretly change the record.

- **Safeguarding customer money.** Wallet and e-money licences in most countries require customer money to be kept separate from company money and reconciled often. The exact rules (how often, which accounts count, what happens if money is missing) differ between US state licences, India's prepaid instrument rules and others. Rekha is responsible for matching each rule. The ledger's job is to make the daily "customer liabilities vs safeguarded cash" check exact and easy to explain.
- **Audit trail.** Auditors and regulators expect a full record of every movement that cannot be changed, with who and why. Append-only entries plus Azure SQL ledger digests stored outside the database give **tamper evidence**: you can prove history was not changed, not only promise it.
- **Record retention** (how long to keep records). In year 3, broker-dealer records follow rules such as SEC 17a-4. Cohasset Associates has assessed Azure immutable Blob Storage for **SEC 17a-4(f), FINRA 4511 and CFTC 1.31(c)-(d)**, but only with a **locked** time-based retention policy. How long to keep records comes from the rules that apply to you; check them.
- **Personal data in a store that cannot change.** Keep names, addresses and free-text notes **out** of ledger entries. Entries point to a customer ID. Personal data lives in a profile store, where it can be corrected or deleted under data-protection law. Never put a card number or account number in an entry's memo ([Chapter 3](#fin-compliance)'s audit is about this).
- **Admin access.** No person can write to ledger tables. Fixes go through a maker-checker process (one person creates, another approves). It records reversal entries through the same API as everything else.
- **What failure looks like.** In 2024, a banking-as-a-service middleware company collapsed. Its ledger did not match its partner banks' records (a $60–90 million gap, per the CFPB). [Chapter 1](#fin-payments)'s war stories cover it. A ledger that cannot be reconciled leaves customers' money frozen.

**The everyday example:** a lawyer's client account, kept strictly apart from the law firm's own money. "Borrowing" from it until Friday is not a way to manage cash. It breaks the rules, however fast you pay it back.

> **Boundary check:** tamper **evidence** (proof of a change) is not tamper **prevention** (stopping a change). Digests show afterwards whether history changed, and only if they are kept where the attacker cannot reach them. For example, a change made at noon is found when the digests are checked at night, not at noon. If one administrator controls both the database and the digest store, the proof is worthless.

**Edge cases and exceptions:**

- **A locked retention policy cannot be made shorter**, only longer. Test while it is unlocked. Lock it when compliance approves the period (check the current docs).
- **Requests to delete data.** Entries stay, because they hold only a customer ID. The profile store handles the person's data, within the record-keeping duties that Rekha decides field by field.

## Data model and state machine

Now the accounting rules become eight tables, and a transfer gets a fixed list of states.

### The tables

**In plain English:** two tables hold the truth, and the database refuses to change them. Everything else is a summary of that truth, a reservation, a memory of answered requests or a message waiting to be sent.

| Table | One row per | Kind | Rule |
|---|---|---|---|
| `account` | Ledger account (GL code plus, for wallets, a customer) | Reference | One currency, one normal side |
| `journal_transaction` | Business transaction | **Append-only ledger table** | Unique `idempotency_key`; `reverses_id` links corrections |
| `ledger_entry` | Debit or credit line | **Append-only ledger table** | Positive `amount_minor`; per-currency balance checked before insert |
| `account_balance` | Account | **Updatable ledger table** (history kept) | Saved total: `posted_minor`, `held_minor`, `version`, `last_entry_seq` |
| `balance_snapshot` | Account per business day | Append-only | Balance as of an entry sequence number |
| `hold` | Reservation | State table with history | Active, captured, released or expired |
| `transfer_request` | Client idempotency key | Only insert | Saves request hash and result |
| `outbox_message` | Event to publish | Insert, then marked as sent | Same transaction as the ledger record |

This is a sketch of the core DDL (table definitions) for Azure SQL Database. The `LEDGER = ON` options are the documented shape. Before you copy it, check the current docs for ledger-table limits (some data types and features are not supported).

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

An append-only ledger table rejects UPDATE and DELETE completely. The updatable ledger table for `account_balance` allows updates. But every old version goes into the history table and into the ledger's hash chain (linked fingerprints). So even an edit by a powerful user can be found.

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

*Entries are the truth. Everything with a `version` or a `state` is a saved result or a process, and can be rebuilt or checked from the truth.*

**The everyday example:** a railway. The record of which trains really left is never changed: these are the entries. Departure boards are saved views, seat reservations are holds, "you already bought this ticket" is `transfer_request`, and the platform announcement is the outbox.

But a wrong board only makes you miss a train. A wrong `account_balance` approves money that is not there, so it is changed in the same transaction as the entries.

**A worked example.** One $40.00 transfer with key `t-19ab` writes all of this in one commit:

- one `journal_transaction` row (T-9001);
- two `ledger_entry` rows (debit A and credit B, 4,000 USD minor units each);
- two `account_balance` updates (each `version` + 1; the database adds the old versions to the history table);
- one `outbox_message` and one `transfer_request`.

If any statement fails, none of this exists.

> **Boundary check:** ledger tables make tampering **possible to find**, not impossible. They also have limits:
>
> - You cannot turn an existing table into a ledger table (create a new one and copy the data).
> - You cannot turn ledger off after you turn it on.
> - Some data types and features are not supported.
> - Hashing makes writes slower.
>
> Read the current limits before you decide.

**Edge cases and exceptions:**

- **Dropping a ledger table does not erase it.** Dropped ledger tables are kept for checking (see the current docs). Change schemas in three steps: add, migrate, retire ([zero-downtime migrations](#db-schema-migrations)).
- **The unique key is the last protection.** If someone got around the handler's lock, `journal_transaction.idempotency_key` would still reject a repeat.

> **Mini-challenge:** a DBA with `db_owner` rights (full control) runs `UPDATE ledger.account_balance SET posted_minor = posted_minor + 10000` for one customer. It succeeds. What notices it?

<details><summary>Answer</summary>

The nightly **projection check** (control query 2) finds that the balance no longer equals its entries. `account_balance` is an **updatable ledger table**, so the old version and the change are in the history and the hash chain.

If the DBA also changed those, the **digest check** (query 4) against Azure confidential ledger fails. The ledger cannot stop the update, but the update cannot be hidden. To stop it, remove the write access.

</details>

### The transfer state machine

An internal wallet-to-wallet transfer is recorded in one step. A withdrawal to a bank uses a hold first, because the rail's answer takes time ([Chapter 1](#fin-payments)).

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

*Only `Posted` has ledger entries. `Reversed` adds a second transaction; it never removes the first.*

**In plain English:** every state has a name. So each transfer is always in a known place, including "we asked the bank and it has not answered".

**The everyday example:** a patient in hospital: admitted, in surgery, in recovery, discharged. Nobody is "a bit in surgery". If the scanner breaks, the patient is "waiting for a new scan", not lost between rooms. `OutcomeUnknown` is this named state for money.

**A worked example.** The $300.00 withdrawal from the holds table (times are illustrative):

- 10:30:00: it is held (available money drops to $200.00).
- 10:30:01: it is `SentToRail`.
- 10:30:31: the rail times out, and it is `OutcomeUnknown`, with no entries.
- 10:40: a status check confirms success. The entries are recorded and the hold is captured.

Real rails differ; see [Chapter 1](#fin-payments/h-bank-rails-how-money-moves-without-a-card).

> **Boundary check:** the state machine says **which** moves are allowed, not **when**. Without timers, a transfer stays in `OutcomeUnknown` for ever. Each waiting state needs a status-check job, a maximum age and a way to pass it to a person.

**Edge cases and exceptions:**

- **Success after Released.** There is no `Released → Posted` move, on purpose: a person handles it. Record the entries (the money left), raise a recon break and contact the rail.
- **Never expire a hold while the payment is in progress.** The expiry job skips holds whose transfer is still in `SentToRail` or `OutcomeUnknown`.

## C# and Azure implementation

Now you see the rules as .NET code on Azure. The goal is simple: code that can't save an unbalanced transaction, plus daily checks that prove nothing changed.

> [!CAUTION]
> Don't use `double` or `float` for money. They store numbers in binary, so amounts such as one tenth aren't exact.

The target is **.NET 10 (LTS)**. Azure SDK code here shows only the general shape; check the current docs.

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

*The money lives in one place. Redis, Service Bus and the read models are copies. The confidential ledger and the unchangeable exports prove that this one place was not changed.*

For example, if Redis is empty for a minute, the app shows a balance more slowly. No transfer goes wrong, because the money check reads SQL.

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

A few tests fix the behaviour that this chapter promised:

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

> **Watch out!** `Money` is a struct (a value type). So `default(Money)`, or a JSON reader that skips the constructor, has `Currency == null`. Check `Money` wherever it enters the system, such as API input and database mapping.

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

The constructor is private. So the only way to get a `JournalTransaction` is through `Create`. `Create` refuses to build one that does not balance in each currency. The reversal's idempotency key is built from the first transaction's ID. So you cannot reverse the same transaction twice: the second insert hits the unique key.
You can still reverse a reversal, because its key comes from the reversal's own ID. Partial fixes do not use `Reverse` at all. They use `Create` with a link to the first transaction.

### 3. The transfer command handler

This handler uses `Microsoft.Data.SqlClient` and Dapper to keep it short. It is the fixed version of the $500 race. In one commit it does: idempotency check, locks in account-ID order, money check, balanced entries, saved balances and outbox.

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

Points to notice:

- **The version check is a second safety.** The row is already locked with `UPDLOCK`, so the `version` should always match. If it does not, some other code changed the saved balance, and the transaction fails with a clear error.
- **`posted_minor` is stored in each account's normal direction.** So for a customer wallet (normal side: credit), a debit subtracts. For an asset account, the sign would be the opposite. Real code reads `normal_side` from `account`.
- **Rejections are idempotent too.** A retried "insufficient funds" returns the same answer, even if the customer added money in between. To try again, the client must send a **new** key. This is correct, because it is a new intent.
- **Simpler debits on one account** can use the atomic conditional update instead: `UPDATE ... SET posted_minor = posted_minor - @amt WHERE account_id = @id AND posted_minor - held_minor >= @amt`. Zero rows changed means not enough money.

> **Boundary check:** this handler covers only transfers that are **internal, in one currency, between two accounts**, in one database. Withdrawals, FX and sharded accounts need their own handlers built from the same parts. Do not add flags to this one.

**Edge cases and exceptions:**

- **A deadlock victim can be retried.** SQL Server error 1205 means nothing was saved. Retry the handler once or twice with the same key and a short random delay. Other SQL errors fail.
- **Cancellation during commit** leaves the handler not knowing the result. The client's retry with the same key finds it.

> **Mini-challenge:** find the bug. A teammate sends `TransferPosted` straight to Service Bus after building the journal, then writes the rows and commits. Most days it works. What goes wrong, and when?

<details><summary>Answer</summary>

The event is sent **before** the money is saved. Sometimes the commit fails (a deadlock victim, a failover). Then B hears about $40.00 that never arrived.

On retry, the event is sent **again**. This is the dual-write trap (two separate writes that can disagree). With the outbox row inside the transaction, the event exists only if the money moved ([the outbox](#messaging-outbox)).

</details>

### 4. The outbox relay

The relay reads unsent `outbox_message` rows in order. It sends each one to a Service Bus topic with `MessageId` set to the journal transaction ID. So Service Bus duplicate detection drops a repeat inside its window (default 10 minutes, can be set up to 7 days). For example, the relay sends T-9001, stops before it marks the row as sent, and sends T-9001 again.

Receivers still keep an inbox, because duplicate detection works only on the sending side. The relay design (single leader, batching, ordering, marking rows sent) is in [the outbox chapter's relay section](#messaging-outbox/h-3-the-relay-a-single-leader-backgroundservice) and [the outbox table design](#messaging-outbox/h-1-design-the-outbox-table). It is not repeated here.

> **Boundary check:** duplicate detection works only **inside its window**. Suppose the relay is down longer than that, and then sends a partly sent batch again. Service Bus accepts these repeats. That is why receivers keep their own inbox.

### 5. Daily controls: trial balance, projections, digests and exports

**In plain English:** every night, the ledger checks itself. Debits equal credits, saved totals equal entries, nothing changed since the last fingerprint, and liabilities match cash. Each check is a query with a clear pass result.

**The everyday example:** counting controlled drugs when hospital shifts change. Two nurses count against the register and both sign. If one tablet is missing, nobody goes home.

Every night, a Container Apps job runs the checks that let Seema approve the books:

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

In production, query 2 starts from the last snapshot and does not read all history.

A **database digest** is the hash of the latest block in the ledger's hash chain. Azure SQL Database writes digests automatically to the place you set: **immutable Blob Storage** or **Azure confidential ledger**. ApexWealth sends them to a confidential ledger.

The close job also writes its own signed summary of the day: the trial-balance totals, the safeguarding figure and the recon result from [Chapter 1](#fin-payments).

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

Azure confidential ledger runs inside hardware trusted execution environments (protected areas of the chip). It is append-only and shows tampering. It returns a **Merkle-tree receipt** (proof) for each transaction.

When you create it, choose a **private** (encrypted) or **public** ledger, because you cannot change this later. Deleting a ledger deletes it permanently. (Azure Managed CCF, the older related service, retired in November 2024.)

Last, the job does this:

1. Exports the day's journal (transactions and entries) as files to a Storage Account container with a **locked time-based retention policy**.
2. Records each file's SHA-256 in the close summary.
3. Keeps the files WORM for as long as the rules require.

An auditor or regulator receives this export. Its hash in the confidential ledger proves it has not changed since the night it was written.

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
  Seema signs off the day :milestone, m2, 2026-04-01 09:30, 0m
```

*The ledger checks itself at night. Recon proves by morning that the outside world agrees. Finance approves before the business day is two hours old.*

> **Boundary check:** these checks prove the ledger is **consistent inside itself** and not tampered with. They do not prove it agrees with the bank or NPCI. That is the morning [reconciliation](#fin-payments/h-reconciliation-proving-the-money-actually-moved). Four passing checks and a recon break on the same day is quite possible.

**Edge cases and exceptions:**

- **"Could not verify" is a failure.** If the confidential ledger cannot be reached, the digest check fails. It does not pass by default.
- **Late records.** The close job waits a safety delay after the cut-off, for the same reason as snapshots.

### Production checklist

"And if a check fails at night?" Pankaj asks.

"Then the alert goes to a person who has to solve it," you say. "Not to a list where somebody marks it as seen."

- [ ] No `double` or `float` for money anywhere. A code analyser rule bans them in types that hold money, and `Math.Round` without a `MidpointRounding` argument fails the build.
- [ ] Amounts stored as `bigint` minor units with an ISO 4217 code. Exponents loaded from the ISO 4217 list, and old codes rejected.
- [ ] `JournalTransaction.Create` is the only way to build a ledger record, and it enforces balance in each currency.
- [ ] `journal_transaction` and `ledger_entry` are **append-only ledger tables**. `account_balance` is an **updatable ledger table**.
- [ ] No person can write to ledger tables. Fixes go through a maker-checker process that records reversals.
- [ ] Money checks run under `UPDLOCK` (or a version check), with accounts locked in ascending ID order. House accounts have no live balance row.
- [ ] Every ledger record saves its idempotency record, entries, saved balances and outbox row in one transaction.
- [ ] Every night: trial balance per currency, saved balances vs entries, ledger digest check, safeguarding figure. All raise an alert on any result that is not zero.
- [ ] Digests go to Azure confidential ledger. Daily exports go to immutable Blob Storage with a **locked** retention policy, and their hashes are recorded.
- [ ] No personal data, card numbers or account numbers in entries or memos.
- [ ] Changes to ledger table schemas follow the expand-and-contract method (add new, move, remove old) in [zero-downtime migrations](#db-schema-migrations).
- [ ] Ledger health (rejected unbalanced records, lock waits, saved-balance mismatches) is on a dashboard. The deeper monitoring design is in the [Observability and SRE track](#sre-story).

## War stories

Before you read each lesson, guess which hard rule was missing.

> **War story:** *The yen customer who got rich.* A payments team (not at ApexWealth) added Japanese yen to a system. It stored amounts as minor units but had `* 100` and `/ 100` written in many places. A ¥10,000 top-up was stored as `10000` and shown as ¥100.00. After a "fix" in one service, another service changed it back as ¥1,000,000. The ledger balanced perfectly inside each service, but each one was wrong by a factor of 100, in opposite directions. **Lesson:** the exponent belongs to the currency, in one place (`Currency.Factor` above), loaded from ISO 4217 data. Every `* 100` in code is a future incident.

> **War story:** *The fix that was an UPDATE.* During an incident, an engineer with access to the production database fixed a customer's balance with a direct `UPDATE`. The plan was to "post the proper entries tomorrow". Tomorrow became a week. The nightly saved-balance check flagged the account every night. On-call engineers kept marking the alert as "known". The auditor picked this account, and nobody could show entries for the change. **Lesson:** remove write access. Send every fix through reversal entries. A mismatch must alert someone who has to solve it, not only mark it as seen.

> **War story:** *The fee account that slowed everything.* A wallet recorded every fee to one revenue account. It updated that account's balance row in the same transaction as each customer transfer. At a few hundred transfers per second, every transaction waited for one row lock. During a promotion, p99 latency (99 of 100 requests are faster) went from 30 ms to several seconds, and many retries made it worse. **Lesson:** house accounts are append-only, with balances calculated later, or split into sub-accounts. Only an account whose balance decides something needs a locked balance row.

## Interview corner

Say your own answer first, then compare. The full answers, with follow-ups from Chief Risk Officer **Prakash**, are in the [Tier 1](#fin-interview-tier1), [Tier 2](#fin-interview-tier2) and [Tier 3](#fin-interview-tier3) interview banks.

**Q1. Why use double-entry for a simple wallet? Isn't a balance column enough?**

A balance column tells you only the current number. It cannot say why it changed. You cannot check it line by line against the bank or processor. Someone can edit it without a trace.

Double-entry records every movement as balanced debits and credits across accounts. So the books always add to zero in each currency. Every balance can be rebuilt from history.

Customer wallets show correctly as liabilities that must match the safeguarded cash. At ApexWealth, a balance column hid a $14,000 gap that nobody could trace to accounts. The new ledger traced every cent.

**Q2. Two $400 transfers hit a $500 balance at the same moment. How do you make sure only one succeeds?**

Make the check and the debit one step. Inside one transaction:

1. Lock the balance row (`UPDLOCK` in SQL Server, `SELECT ... FOR UPDATE` in PostgreSQL).
2. Check the available money.
3. Insert the entries, update the saved balance and commit.

The second request waits for the lock, then sees $100 and is rejected. When you lock several accounts, use a fixed order to avoid deadlocks. Other options are an atomic conditional update, or an optimistic version check with retries.

For slow actions, such as an outgoing payment, place a hold first, so the available money goes down at once. Use idempotency keys so a retried request does not become a third transfer.

**Q3. How should a system store and round money?**

Store integer minor units with an ISO 4217 currency code, and take the exponent from the currency (JPY 0, USD 2, KWD 3). Calculate in `decimal`, never binary floating point. Round once, when an amount becomes a ledger record.

The product or the rules choose a named mode (half-up for many customer fees, half-even for interest). When you split, give out leftovers by largest remainder, so the shares always add up to the first amount.

At ApexWealth, cutting off, rounding at each step and `double` FX sums added up to $14,000 over 8 million operations.

**Q4. Would you event-source the ledger?**

I would keep the money ledger relational. It has append-only journal and entry tables, saved balances updated in the same ACID transaction, and ledger tables with digests stored outside the database to show tampering. The entries are already an unchangeable log of money events.

One transaction can debit A and credit B together, which is hard across event streams. I would use event history for processes around the ledger (transfer lifecycle, disputes, KYC cases). I would publish ledger events through an outbox for read models.

The System Design track asks the whole-system version in [Q58, a payment ledger with double-entry and reconciliation](#sd-interview-tier3/h-q58-design-pulsestream-s-payment-ledger-purchases-creator-payouts-refunds-and-fees-with-double-entry-accounting-and-reconciliation).

## Check your understanding

**1. ApexWealth receives $100.00 into its safeguarding account for Customer A. Which side is each line on?**

<details><summary>Answer</summary>

**Debit** the bank (asset up) and **credit** A's wallet (liability up: ApexWealth now owes A $100.00).

</details>

**2. The trial balance is correct, but a transfer went to the wrong customer. How?**

<details><summary>Answer</summary>

If you credit the wrong customer, debits still equal credits. Reconciliation, customer reports and maker-checker find it. The fix is a reversal plus a correct record.

</details>

**3. What happens if you split ₹1,000.00 three ways by rounding each share?**

<details><summary>Answer</summary>

₹333.33 × 3 = ₹999.99, and the transaction will not balance. Largest remainder gives ₹333.34, ₹333.33, ₹333.33.

</details>

**4. "Send $400" is tapped on two devices, each with an idempotency key. Is the double-spend prevented?**

<details><summary>Answer</summary>

The keys do not stop it: two intents have two keys. The money check under a row lock stops it. The second request waits, sees $100.00 and is rejected.

</details>

**5. A cached balance is $1.50 below snapshot plus entries. Which do you trust?**

<details><summary>Answer</summary>

The entries. Find the change in the `account_balance` history, fix the code, and rebuild the saved balance from entries with a controlled job, never by hand.

</details>

**6. Event streams per account, or relational append-only entries with ledger tables, for the core money ledger?**

<details><summary>Answer</summary>

Relational. One ACID transaction debits one account and credits another. SQL serves finance. Ledger tables with outside digests make tampering possible to find. Use events for the processes around it, sent through an outbox.

</details>

## Key takeaways

1. **Double-entry is a tool for correctness, not just paperwork.** Balanced debits and credits in each currency catch errors at the time of writing.
2. **Customer balances are liabilities.** They must equal the safeguarded cash every day, and the ledger must prove it.
3. **Append-only, always.** Reversals and new entries fix mistakes, and history shows both.
4. **Balances are calculated from entries**, saved for speed and checked every night.
5. **Use integer minor units, `decimal` maths, ISO 4217 exponents, one named rounding step and clear handling of leftovers.** Then $14,000 of fractions never happens again.
6. **Check and debit under one lock, in a fixed order**, with holds for slow actions and idempotency keys saved with the money.
7. **Relational ACID for the ledger; events around it.** Publish through an outbox.
8. **Make tampering possible to find**: Azure SQL ledger tables, digests in Azure confidential ledger, and locked immutable Blob exports.

## Next steps

- [Chapter 3 · Risk, fraud, KYC, AML and regulatory guardrails](#fin-compliance)
- [Chapter 1 · How money actually moves: payment rails, clearing and settlement](#fin-payments)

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
